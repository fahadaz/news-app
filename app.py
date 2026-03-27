import asyncio
import calendar
import json
import re
import time
from contextlib import asynccontextmanager
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate
from urllib.parse import urlparse

import feedparser
import httpx
import psutil
import redis
import redis.asyncio as aioredis
import trafilatura
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

executor = ThreadPoolExecutor(max_workers=20)
http_client:       httpx.AsyncClient
redis_client:      aioredis.Redis
redis_sync_client: redis.Redis

CACHE_TTL        = 7200       # content cache TTL: 2 hours
FEED_CACHE_TTL   = 900        # RSS freshness window: 15 min
FEED_KEY_TTL     = 86400      # Redis key lifetime for feed data: 24 h (preserves ETag)
OLLAMA_CACHE_TTL = 3600 * 4   # Ollama output TTL: 4 hours

REDIS_URL  = "redis://localhost:6379/0"
OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL      = "phi4"


# ── Redis cache helpers ──────────────────────────────────────────────────────

def _ollama_key(endpoint: str, url: str, extra_urls: str) -> str:
    urls = sorted([url] + [u.strip() for u in extra_urls.split(",") if u.strip()])
    return f"{endpoint}:{','.join(urls)}"


async def _get_ollama_cache(key: str) -> str | None:
    val = await redis_client.get(f"ollama:{key}")
    endpoint = key.split(":")[0]
    if val:
        await redis_client.incr(f"stats:hit:{endpoint}")
        return val.decode()
    await redis_client.incr(f"stats:miss:{endpoint}")
    return None


async def _set_ollama_cache(key: str, content: str):
    await redis_client.setex(f"ollama:{key}", OLLAMA_CACHE_TTL, content)
    await redis_client.incr("stats:total_ollama_calls")


# ── Background refresh ───────────────────────────────────────────────────────

async def _background_refresh():
    while True:
        await asyncio.sleep(FEED_CACHE_TTL)
        for category, feeds in RSS_FEEDS.items():
            tasks = [
                asyncio.get_running_loop().run_in_executor(executor, _parse_feed, source, url)
                for source, url in feeds
            ]
            await asyncio.gather(*tasks, return_exceptions=True)


# ── App lifespan ─────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    global http_client, redis_client, redis_sync_client
    http_client       = httpx.AsyncClient(timeout=90)
    redis_client      = aioredis.from_url(REDIS_URL, decode_responses=False)
    redis_sync_client = redis.from_url(REDIS_URL, decode_responses=False)
    asyncio.create_task(_background_refresh())
    yield
    await http_client.aclose()
    await redis_client.aclose()
    redis_sync_client.close()


app = FastAPI(lifespan=lifespan)

# ── RSS feeds ────────────────────────────────────────────────────────────────

RSS_FEEDS = {
    "tech": [
        ("TechCrunch",   "https://techcrunch.com/feed/"),
        ("The Verge",    "https://www.theverge.com/rss/index.xml"),
        ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/index"),
        ("MIT Tech Review", "https://www.technologyreview.com/feed/"),
        ("Engadget",     "https://www.engadget.com/rss.xml"),
    ],
    "us": [
        ("NPR",             "https://feeds.npr.org/1001/rss.xml"),
        ("Washington Post", "https://feeds.washingtonpost.com/rss/politics"),
        ("NBC News",        "https://feeds.nbcnews.com/nbcnews/public/news"),
        ("CBS News",        "https://www.cbsnews.com/latest/rss/main"),
        ("The Hill",        "https://thehill.com/news/feed/"),
    ],
    "world": [
        ("BBC World",    "http://feeds.bbci.co.uk/news/world/rss.xml"),
        ("Reuters",      "https://feeds.reuters.com/reuters/worldNews"),
        ("Al Jazeera",   "https://www.aljazeera.com/xml/rss/all.xml"),
        ("The Guardian", "https://www.theguardian.com/world/rss"),
        ("France 24",    "https://www.france24.com/en/rss"),
    ],
    "pakistan": [
        ("Dawn",             "https://www.dawn.com/feeds/home"),
        ("Express Tribune",  "https://tribune.com.pk/feed"),
        ("Geo News",         "https://www.geo.tv/rss/1/1"),
        ("ARY News",         "https://arynews.tv/feed/"),
    ],
    "science": [
        ("NASA",                "https://www.nasa.gov/rss/dyn/breaking_news.rss"),
        ("Scientific American", "https://rss.sciam.com/ScientificAmerican-Global"),
        ("Phys.org",            "https://phys.org/rss-feed/"),
        ("Science Daily",       "https://www.sciencedaily.com/rss/all.xml"),
        ("EurekAlert",          "https://www.eurekalert.org/rss/technology.xml"),
    ],
    "entertainment": [
        ("Variety",              "https://variety.com/feed/"),
        ("Hollywood Reporter",   "https://www.hollywoodreporter.com/feed/"),
        ("Deadline",             "https://deadline.com/feed/"),
        ("Rolling Stone",        "https://www.rollingstone.com/feed/"),
        ("IndieWire",            "https://www.indiewire.com/feed/"),
    ],
    "finance": [
        ("Forbes",          "https://www.forbes.com/money/feed/"),
        ("CNBC",            "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
        ("Reuters Biz",     "https://feeds.reuters.com/reuters/businessNews"),
        ("Yahoo Finance",   "https://finance.yahoo.com/news/rssindex"),
        ("Bloomberg Mkts",  "https://feeds.bloomberg.com/markets/news.rss"),
    ],
    "iran": [
        ("Iran International", "https://www.iranintl.com/en/rss"),
        ("Tehran Times",       "https://www.tehrantimes.com/rss"),
        ("IRNA",               "https://en.irna.ir/rss"),
        ("BBC Persian",        "https://feeds.bbci.co.uk/persian/rss.xml"),
        ("Radio Farda",        "https://www.radiofarda.com/api/zrqmzpeqiqp"),
    ],
    "russia": [
        ("Meduza",         "https://meduza.io/en/rss/all"),
        ("Moscow Times",   "https://www.themoscowtimes.com/rss"),
        ("TASS",           "https://tass.com/rss/v2.xml"),
        ("Russia Beyond",  "https://www.rbth.com/rss"),
        ("Meduza RU",      "https://meduza.io/rss/all"),
    ],
    "china": [
        ("SCMP",            "https://www.scmp.com/rss/91/feed/"),
        ("HKFP",            "https://hongkongfp.com/feed/"),
        ("Xinhua",          "http://www.xinhuanet.com/english/rss/chinarss.xml"),
        ("Global Times",    "https://www.globaltimes.cn/rss/outbrain.xml"),
        ("People's Daily",  "http://www.people.com.cn/rss/politics.xml"),
    ],
}

# ── Source / bias helpers ────────────────────────────────────────────────────

DOMAIN_SOURCE = {
    'techcrunch.com': 'TechCrunch',       'theverge.com': 'The Verge',
    'arstechnica.com': 'Ars Technica',    'wired.com': 'Wired',
    'engadget.com': 'Engadget',
    'npr.org': 'NPR',                     'washingtonpost.com': 'Washington Post',
    'nbcnews.com': 'NBC News',            'cbsnews.com': 'CBS News',
    'theatlantic.com': 'The Atlantic',
    'bbc.co.uk': 'BBC World',             'bbc.com': 'BBC World',
    'reuters.com': 'Reuters',             'aljazeera.com': 'Al Jazeera',
    'theguardian.com': 'The Guardian',    'france24.com': 'France 24',
    'dawn.com': 'Dawn',                   'thenews.com.pk': 'The News International',
    'tribune.com.pk': 'Express Tribune',  'geo.tv': 'Geo News',
    'arynews.tv': 'ARY News',
    'nasa.gov': 'NASA',                   'scientificamerican.com': 'Scientific American',
    'newscientist.com': 'New Scientist',  'sciencedaily.com': 'Science Daily',
    'nature.com': 'Nature',
    'variety.com': 'Variety',             'hollywoodreporter.com': 'Hollywood Reporter',
    'deadline.com': 'Deadline',           'rollingstone.com': 'Rolling Stone',
    'ew.com': 'Entertainment Weekly',
    'ft.com': 'Financial Times',          'cnbc.com': 'CNBC',
    'yahoo.com': 'Yahoo Finance',         'economist.com': 'The Economist',
}

LEANING_SCORE = {
    'far left': -3, 'left': -2, 'center-left': -1, 'center': 0,
    'center-right': 1, 'right': 2, 'far right': 3,
}


def _score_to_leaning(score: float) -> str:
    if score <= -2.5: return 'Far Left'
    if score <= -1.5: return 'Left'
    if score <= -0.5: return 'Center-Left'
    if score <=  0.5: return 'Center'
    if score <=  1.5: return 'Center-Right'
    if score <=  2.5: return 'Right'
    return 'Far Right'


def _url_to_source(url: str) -> str:
    try:
        host = (urlparse(url).hostname or '').replace('www.', '')
        for domain, name in DOMAIN_SOURCE.items():
            if host == domain or host.endswith('.' + domain):
                return name
    except Exception:
        pass
    return ''


# ── Article helpers ──────────────────────────────────────────────────────────

STOPWORDS = {
    "a","an","the","in","on","at","to","for","of","and","or","but","is","are",
    "was","were","be","been","has","have","had","do","does","did","will","would",
    "could","should","may","might","with","from","by","as","it","its","that",
    "this","these","those","how","what","why","when","who","which","new","says",
    "say","said","report","reports","after","over","about","up","out","get",
    "gets","into","than","more","their","there","here","just","now","can","us",
    "after","amid","ahead","back","set","first","two","three","one","i","s",
}


def _title_keywords(title: str) -> set:
    words = re.sub(r"[^a-z0-9 ]", "", title.lower()).split()
    return {w for w in words if w not in STOPWORDS and len(w) > 2}


def _parse_published(published_str: str) -> float:
    try:
        t = parsedate(published_str)
        if t:
            return float(calendar.timegm(t))
    except Exception:
        pass
    return 0.0


def _group_articles(articles: list) -> list:
    groups: list[list] = []
    used: set = set()
    keywords = [_title_keywords(art["title"]) for art in articles]
    for i, art in enumerate(articles):
        if i in used:
            continue
        group = [art]
        kw_i = keywords[i]
        for j in range(i + 1, len(articles)):
            if j in used:
                continue
            kw_j = keywords[j]
            inter = kw_i & kw_j
            union = kw_i | kw_j
            if len(inter) >= 2 and len(inter) / max(len(union), 1) >= 0.25:
                group.append(articles[j])
                used.add(j)
        used.add(i)
        groups.append(group)
    return groups


def _get_image(entry) -> str:
    if hasattr(entry, "media_thumbnail") and entry.media_thumbnail:
        return entry.media_thumbnail[0].get("url", "")
    if hasattr(entry, "media_content") and entry.media_content:
        for m in entry.media_content:
            if m.get("url") and m.get("type", "").startswith("image"):
                return m["url"]
        if entry.media_content[0].get("url"):
            return entry.media_content[0]["url"]
    if hasattr(entry, "enclosures") and entry.enclosures:
        for enc in entry.enclosures:
            if enc.get("type", "").startswith("image") and enc.get("href"):
                return enc["href"]
    summary = getattr(entry, "summary", "") or ""
    match = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', summary)
    if match:
        return match.group(1)
    return ""


# ── Feed parsing (sync — runs in thread executor) ────────────────────────────

def _parse_feed(source: str, url: str) -> list:
    raw = redis_sync_client.get(f"feed:{url}")
    cached = json.loads(raw) if raw else None

    if cached and time.time() - cached["fetched_at"] < FEED_CACHE_TTL:
        return cached["entries"]

    etag          = cached.get("etag")          if cached else None
    last_modified = cached.get("last_modified") if cached else None

    try:
        kwargs = {}
        if etag:          kwargs["etag"]     = etag
        if last_modified: kwargs["modified"] = last_modified
        feed = feedparser.parse(url, **kwargs)

        if getattr(feed, "status", 200) == 304:
            if cached:
                cached["fetched_at"] = time.time()
                redis_sync_client.setex(f"feed:{url}", FEED_KEY_TTL, json.dumps(cached))
                return cached["entries"]
            return []

        articles = [
            {
                "title":       entry.get("title", "Untitled"),
                "url":         entry.get("link", ""),
                "description": entry.get("summary", "")[:300],
                "source":      source,
                "published":   entry.get("published", ""),
                "image":       _get_image(entry),
            }
            for entry in feed.entries[:6]
        ]

        data = {
            "entries":       articles,
            "etag":          getattr(feed, "etag", None),
            "last_modified": getattr(feed, "modified", None),
            "fetched_at":    time.time(),
        }
        redis_sync_client.setex(f"feed:{url}", FEED_KEY_TTL, json.dumps(data))
        return articles

    except Exception:
        return cached["entries"] if cached else []


# ── Content extraction (sync — runs in thread executor) ──────────────────────

def _extract_content(url: str) -> str:
    raw = redis_sync_client.get(f"content:{url}")
    if raw:
        return raw.decode()
    result = ""
    try:
        downloaded = trafilatura.fetch_url(url)
        if downloaded:
            text = trafilatura.extract(downloaded, include_comments=False, include_tables=False)
            result = text[:3000] if text else ""
    except Exception:
        pass
    redis_sync_client.setex(f"content:{url}", CACHE_TTL, result)
    return result


async def _get_combined_content(url: str, extra_urls: str, title: str, description: str) -> str:
    loop = asyncio.get_running_loop()
    all_urls = [url] + [u.strip() for u in extra_urls.split(",") if u.strip()]
    contents = await asyncio.gather(
        *[loop.run_in_executor(executor, _extract_content, u) for u in all_urls]
    )
    combined = "\n\n---\n\n".join(c for c in contents if c)
    return combined or f"{title}. {description}"


# ── API endpoints ────────────────────────────────────────────────────────────

@app.get("/api/news")
async def get_news(category: str = "tech"):
    feeds = RSS_FEEDS.get(category, RSS_FEEDS["tech"])
    loop  = asyncio.get_running_loop()
    tasks = [loop.run_in_executor(executor, _parse_feed, source, url) for source, url in feeds]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    articles = []
    for result in results:
        if result and not isinstance(result, Exception):
            articles.extend(result)

    # Drop articles older than 7 days
    week_ago = time.time() - 7 * 24 * 3600
    articles = [a for a in articles if _parse_published(a.get("published", "")) >= week_ago]

    # Sort latest first
    articles.sort(key=lambda a: _parse_published(a.get("published", "")), reverse=True)

    groups = _group_articles(articles)

    # Deduplicate: max 2 groups per primary source for variety
    source_counts: dict = {}
    deduped = []
    for group in groups:
        src = group[0]["source"]
        if source_counts.get(src, 0) < 2:
            source_counts[src] = source_counts.get(src, 0) + 1
            deduped.append(group)

    return [{"title": g[0]["title"], "articles": g} for g in deduped[:8]]


@app.get("/api/topics")
async def topics(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("topics", url, extra_urls)
    cached    = await _get_ollama_cache(cache_key)
    if cached:
        return JSONResponse({"topics": json.loads(cached)})

    combined = await _get_combined_content(url, extra_urls, title, description)
    content  = combined[:2000] if combined else f"{title}. {description}"

    prompt = (
        "Extract 3 to 5 key topics from the following news article. "
        "Return only a comma-separated list of short tags (1–3 words each). "
        "Focus on named entities, subjects, and themes. "
        "No numbering, no bullets, no explanation — just the comma-separated tags. "
        "Respond in English regardless of the source language.\n\n"
        f"Article:\n{content}\n\nTopics:"
    )

    try:
        resp = await http_client.post(OLLAMA_URL, json={
            "model": MODEL, "prompt": prompt,
            "stream": False, "options": {"temperature": 0.1},
        })
        raw = resp.json().get("response", "").strip()
    except Exception:
        raw = ""

    tags = [t.strip().strip("•-*.'\"") for t in re.split(r"[,\n]", raw) if t.strip()]
    tags = [t for t in tags if t and len(t) <= 40][:5]

    if len(tags) < 3:
        kw = sorted(_title_keywords(title), key=len, reverse=True)
        for k in kw:
            if k.capitalize() not in tags:
                tags.append(k.capitalize())
            if len(tags) >= 3:
                break

    tags = tags[:5]
    await _set_ollama_cache(cache_key, json.dumps(tags))
    return JSONResponse({"topics": tags})


@app.get("/api/summarize")
async def summarize(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("summarize", url, extra_urls)
    cached    = await _get_ollama_cache(cache_key)
    if cached:
        async def from_cache():
            yield cached
        return StreamingResponse(from_cache(), media_type="text/plain")

    combined = await _get_combined_content(url, extra_urls, title, description)

    if not combined.strip():
        async def fallback():
            yield "• Could not retrieve article content.\n• Please visit the article directly.\n• No summary available."
        return StreamingResponse(fallback(), media_type="text/plain")

    n = len([url] + [u for u in extra_urls.split(",") if u.strip()])
    source_note = f" from {n} sources" if n > 1 else ""
    prompt = (
        f"Summarize the following article{source_note} in exactly 3 bullet points. "
        "Each bullet point must start with '•' on its own line. "
        "Be concise, specific, and informative. No intro text — just the 3 bullets. "
        "Respond in English regardless of the source language.\n\n"
        f"Article content:\n{combined}\n\nSummary:"
    )

    async def stream():
        full = ""
        try:
            async with http_client.stream("POST", OLLAMA_URL, json={
                "model": MODEL, "prompt": prompt, "stream": True,
                "options": {"temperature": 0.2},
            }) as response:
                async for line in response.aiter_lines():
                    if line:
                        data = json.loads(line)
                        if token := data.get("response"):
                            full += token
                            yield token
                        if data.get("done"):
                            await _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"• Error contacting Ollama: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/bias")
async def bias(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("bias", url, extra_urls)
    cached    = await _get_ollama_cache(cache_key)
    if cached:
        async def from_cache():
            yield cached
        return StreamingResponse(from_cache(), media_type="text/plain")

    combined = await _get_combined_content(url, extra_urls, title, description)

    if not combined.strip():
        async def fallback():
            yield "Leaning: Unknown\nTone: Unknown\nIndicators:\n• Not enough content to analyze bias."
        return StreamingResponse(fallback(), media_type="text/plain")

    prompt = (
        "Analyze the following news article for media bias. "
        "Reply using this exact format with no extra text or preamble. "
        "Respond in English regardless of the source language.\n\n"
        "Leaning: [one of: Far Left | Left | Center-Left | Center | Center-Right | Right | Far Right]\n"
        "Tone: [one of: Neutral | Slightly Charged | Highly Charged]\n"
        "Indicators:\n"
        "• [bias indicator 1 — be specific, e.g. loaded word, omitted perspective, framing choice]\n"
        "• [bias indicator 2]\n"
        "• [bias indicator 3]\n\n"
        f"Article:\n{combined}"
    )

    async def stream():
        full = ""
        try:
            async with http_client.stream("POST", OLLAMA_URL, json={
                "model": MODEL, "prompt": prompt, "stream": True,
                "options": {"temperature": 0.1},
            }) as response:
                async for line in response.aiter_lines():
                    if line:
                        data = json.loads(line)
                        if token := data.get("response"):
                            full += token
                            yield token
                        if data.get("done"):
                            await _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"Leaning: Unknown\nTone: Unknown\nIndicators:\n• Error: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/credibility")
async def credibility(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("credibility", url, extra_urls)
    cached    = await _get_ollama_cache(cache_key)
    if cached:
        async def from_cache():
            yield cached
        return StreamingResponse(from_cache(), media_type="text/plain")

    combined = await _get_combined_content(url, extra_urls, title, description)

    if not combined.strip():
        async def fallback():
            yield "Score: 0\nVerdict: Unreliable\nReasons:\n• Not enough content to assess credibility."
        return StreamingResponse(fallback(), media_type="text/plain")

    prompt = (
        "Assess the credibility of the following news article. "
        "Reply using this exact format with no extra text or preamble. "
        "Respond in English regardless of the source language.\n\n"
        "Score: [number from 1 to 10]\n"
        "Verdict: [one of: Unreliable | Low | Moderate | High | Very High]\n"
        "Reasons:\n"
        "• [reason 1 — specific observation, e.g. 'Cites named expert sources']\n"
        "• [reason 2]\n"
        "• [reason 3]\n\n"
        "Scoring guide:\n"
        "1–3: No sources, emotional language, unverified claims\n"
        "4–5: Vague or anonymous sources, missing context\n"
        "6–7: Named sources, mostly factual, minor gaps\n"
        "8–9: Multiple named sources, evidence-based, balanced\n"
        "10: Primary sources, transparent methodology, full context\n\n"
        f"Article:\n{combined}"
    )

    async def stream():
        full = ""
        try:
            async with http_client.stream("POST", OLLAMA_URL, json={
                "model": MODEL, "prompt": prompt, "stream": True,
                "options": {"temperature": 0.1},
            }) as response:
                async for line in response.aiter_lines():
                    if line:
                        data = json.loads(line)
                        if token := data.get("response"):
                            full += token
                            yield token
                        if data.get("done"):
                            await _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"Score: 0\nVerdict: Unreliable\nReasons:\n• Error: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/analyze")
async def analyze(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("analyze", url, extra_urls)
    cached    = await _get_ollama_cache(cache_key)
    if cached:
        return JSONResponse(json.loads(cached))

    combined = await _get_combined_content(url, extra_urls, title, description)
    if not combined.strip():
        combined = f"{title}. {description}"

    n = len([url] + [u for u in extra_urls.split(",") if u.strip()])
    source_note = f" from {n} sources" if n > 1 else ""

    prompt = (
        f"Analyze the following news article{source_note} and respond using this exact format with no extra text:\n\n"
        "[TOPICS]\n"
        "[3 to 5 comma-separated tags, 1-3 words each, focus on named entities and themes]\n\n"
        "[SUMMARY]\n"
        "• [bullet 1 — concise and specific]\n"
        "• [bullet 2]\n"
        "• [bullet 3]\n\n"
        "[BIAS]\n"
        "Leaning: [Far Left | Left | Center-Left | Center | Center-Right | Right | Far Right]\n"
        "Tone: [Neutral | Slightly Charged | Highly Charged]\n"
        "Indicators:\n"
        "• [specific bias indicator, e.g. loaded word, omitted perspective, framing choice]\n"
        "• [indicator 2]\n"
        "• [indicator 3]\n\n"
        "[CREDIBILITY]\n"
        "Score: [1-10]\n"
        "Verdict: [Unreliable | Low | Moderate | High | Very High]\n"
        "Reasons:\n"
        "• [specific observation, e.g. 'Cites named expert sources']\n"
        "• [reason 2]\n"
        "• [reason 3]\n\n"
        "Scoring guide: 1-3: No sources, emotional language; 4-5: Vague or anonymous sources; "
        "6-7: Named sources, mostly factual; 8-9: Multiple named sources, evidence-based; "
        "10: Primary sources, full context\n\n"
        f"Article:\n{combined[:3000]}\n\n"
        "Respond in English regardless of the source language."
    )

    try:
        resp = await http_client.post(OLLAMA_URL, json={
            "model": MODEL, "prompt": prompt,
            "stream": False, "options": {"temperature": 0.1},
        })
        raw = resp.json().get("response", "").strip()
    except Exception as e:
        return JSONResponse({
            "summary":     "• Error contacting Ollama.",
            "bias":        f"Leaning: Unknown\nTone: Unknown\nIndicators:\n• Error: {e}",
            "credibility": f"Score: 0\nVerdict: Unreliable\nReasons:\n• Error: {e}",
        })

    def _extract(text: str, marker: str) -> str:
        m = re.search(rf'\[{marker}\]\s*(.*?)(?=\[(?:TOPICS|SUMMARY|BIAS|CREDIBILITY)\]|$)', text, re.DOTALL | re.IGNORECASE)
        return m.group(1).strip() if m else ""

    topics_raw       = _extract(raw, "TOPICS")
    summary_text     = _extract(raw, "SUMMARY")     or "• Could not generate summary."
    bias_text        = _extract(raw, "BIAS")        or "Leaning: Unknown\nTone: Unknown\nIndicators:\n• Could not analyze bias."
    credibility_text = _extract(raw, "CREDIBILITY") or "Score: 0\nVerdict: Unreliable\nReasons:\n• Could not assess credibility."

    tags = [t.strip().strip("•-*.'\"") for t in re.split(r"[,\n]", topics_raw) if t.strip()]
    tags = [t for t in tags if t and len(t) <= 40][:5]
    if len(tags) < 3:
        kw = sorted(_title_keywords(title), key=len, reverse=True)
        for k in kw:
            if k.capitalize() not in tags:
                tags.append(k.capitalize())
            if len(tags) >= 3:
                break

    result = {"topics": tags, "summary": summary_text, "bias": bias_text, "credibility": credibility_text}
    await _set_ollama_cache(cache_key, json.dumps(result))

    # Write to individual bias key so /api/bias-stats continues to work
    bias_key = _ollama_key("bias", url, extra_urls)
    await redis_client.setex(f"ollama:{bias_key}", OLLAMA_CACHE_TTL, bias_text)

    return JSONResponse(result)


@app.get("/api/bias-stats")
async def bias_stats():
    """Aggregate cached bias analyses into per-source leaning scores."""
    source_scores: dict[str, list[int]] = {}
    async for key in redis_client.scan_iter("ollama:bias:*"):
        val = await redis_client.get(key)
        if not val:
            continue
        content  = val.decode()
        key_str  = key.decode() if isinstance(key, bytes) else key
        urls     = key_str[len("ollama:bias:"):].split(",")
        source   = next((s for u in urls for s in [_url_to_source(u)] if s), "")
        if not source:
            continue
        m = re.search(r"Leaning:\s*(.+)", content, re.IGNORECASE)
        if not m:
            continue
        score = LEANING_SCORE.get(m.group(1).strip().lower())
        if score is None:
            continue
        source_scores.setdefault(source, []).append(score)

    result = []
    for source, scores in sorted(source_scores.items(), key=lambda x: sum(x[1]) / len(x[1])):
        avg = sum(scores) / len(scores)
        result.append({
            "source":  source,
            "score":   round(avg, 2),
            "count":   len(scores),
            "leaning": _score_to_leaning(avg),
        })
    return JSONResponse(result)


@app.get("/api/feed-health")
async def feed_health():
    """Return fetch status and age for all 35 RSS feeds."""
    now    = time.time()
    result = {}
    for category, feeds in RSS_FEEDS.items():
        result[category] = []
        for source, url in feeds:
            raw = await redis_client.get(f"feed:{url}")
            if raw:
                data = json.loads(raw)
                age  = int(now - data["fetched_at"])
                status = "fresh" if age < 300 else "ok" if age < 900 else "stale"
            else:
                age    = None
                status = "not_fetched"
            result[category].append({"source": source, "status": status, "age_seconds": age})
    return JSONResponse(result)


@app.get("/api/system-stats")
async def system_stats():
    # ── Ollama model info ─────────────────────────────────────────────────────
    ollama_models = []
    try:
        resp = await http_client.get("http://localhost:11434/api/ps", timeout=5)
        for m in resp.json().get("models", []):
            ollama_models.append({
                "name":          m.get("name", ""),
                "parameter_size": m.get("details", {}).get("parameter_size", ""),
                "quantization":  m.get("details", {}).get("quantization_level", ""),
                "size_gb":       round(m.get("size", 0) / 1e9, 2),
                "vram_gb":       round(m.get("size_vram", 0) / 1e9, 2),
                "context_length": m.get("context_length", 0),
                "expires_at":    m.get("expires_at", ""),
            })
    except Exception:
        pass

    # ── System resources ──────────────────────────────────────────────────────
    loop = asyncio.get_running_loop()
    vm   = psutil.virtual_memory()
    cpu  = await loop.run_in_executor(executor, psutil.cpu_percent, 0.2)
    system = {
        "cpu_pct":    cpu,
        "ram_used_gb":  round(vm.used  / 1e9, 2),
        "ram_total_gb": round(vm.total / 1e9, 2),
        "ram_pct":    vm.percent,
    }

    # ── Redis cache stats ─────────────────────────────────────────────────────
    ollama_count  = sum([1 async for _ in redis_client.scan_iter("ollama:*")])
    feed_count    = sum([1 async for _ in redis_client.scan_iter("feed:*")])
    content_count = sum([1 async for _ in redis_client.scan_iter("content:*")])
    redis_info    = await redis_client.info("memory")
    redis_mem_mb  = round(redis_info.get("used_memory", 0) / 1e6, 1)

    cache = {
        "ollama_entries":  ollama_count,
        "feed_entries":    feed_count,
        "content_entries": content_count,
        "redis_mem_mb":    redis_mem_mb,
    }

    # ── Request counters ──────────────────────────────────────────────────────
    endpoints = ["topics", "summarize", "bias", "credibility"]
    counters  = {}
    for ep in endpoints:
        hit  = await redis_client.get(f"stats:hit:{ep}")
        miss = await redis_client.get(f"stats:miss:{ep}")
        counters[ep] = {
            "hits":   int(hit  or 0),
            "misses": int(miss or 0),
        }
    total_calls = await redis_client.get("stats:total_ollama_calls")

    return JSONResponse({
        "ollama":  ollama_models,
        "system":  system,
        "cache":   cache,
        "counters": counters,
        "total_ollama_calls": int(total_calls or 0),
    })


app.mount("/", StaticFiles(directory="static", html=True), name="static")
