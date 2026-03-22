import asyncio
import json
import re
import sqlite3
import time
from contextlib import asynccontextmanager
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

import feedparser
import httpx
import trafilatura
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

executor = ThreadPoolExecutor(max_workers=20)
http_client: httpx.AsyncClient

CACHE_TTL = 300  # seconds
DB_PATH = "cache.db"


FEED_CACHE_TTL   = 900        # 15 minutes
OLLAMA_CACHE_TTL = 3600 * 4  # 4 hours


def _init_cache():
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        con.execute(
            "CREATE TABLE IF NOT EXISTS content_cache "
            "(url TEXT PRIMARY KEY, content TEXT, fetched_at REAL)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS feed_cache "
            "(url TEXT PRIMARY KEY, entries TEXT, etag TEXT, last_modified TEXT, fetched_at REAL)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS ollama_cache "
            "(key TEXT PRIMARY KEY, content TEXT, fetched_at REAL)"
        )
        con.commit()


def _ollama_key(endpoint: str, url: str, extra_urls: str) -> str:
    urls = sorted([url] + [u.strip() for u in extra_urls.split(",") if u.strip()])
    return f"{endpoint}:{','.join(urls)}"


def _get_ollama_cache(key: str) -> str | None:
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        row = con.execute(
            "SELECT content, fetched_at FROM ollama_cache WHERE key = ?", (key,)
        ).fetchone()
    if row and time.time() - row[1] < OLLAMA_CACHE_TTL:
        return row[0]
    return None


def _set_ollama_cache(key: str, content: str):
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        con.execute(
            "INSERT OR REPLACE INTO ollama_cache VALUES (?, ?, ?)",
            (key, content, time.time())
        )
        con.commit()


async def _background_refresh():
    while True:
        await asyncio.sleep(FEED_CACHE_TTL)
        for category, feeds in RSS_FEEDS.items():
            tasks = [
                asyncio.get_running_loop().run_in_executor(executor, _parse_feed, source, url)
                for source, url in feeds
            ]
            await asyncio.gather(*tasks, return_exceptions=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    _init_cache()
    global http_client
    http_client = httpx.AsyncClient(timeout=90)
    asyncio.create_task(_background_refresh())
    yield
    await http_client.aclose()


app = FastAPI(lifespan=lifespan)

RSS_FEEDS = {
    "tech": [
        ("TechCrunch",   "https://techcrunch.com/feed/"),
        ("The Verge",    "https://www.theverge.com/rss/index.xml"),
        ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/index"),
        ("Wired",        "https://www.wired.com/feed/rss"),
        ("Engadget",     "https://www.engadget.com/rss.xml"),
    ],
    "us": [
        ("NPR",               "https://feeds.npr.org/1001/rss.xml"),
        ("Washington Post",   "https://feeds.washingtonpost.com/rss/politics"),
        ("NBC News",          "https://feeds.nbcnews.com/nbcnews/public/news"),
        ("CBS News",          "https://www.cbsnews.com/latest/rss/main"),
        ("The Atlantic",      "https://www.theatlantic.com/feed/all/"),
    ],
    "world": [
        ("BBC World",    "http://feeds.bbci.co.uk/news/world/rss.xml"),
        ("Reuters",      "https://feeds.reuters.com/reuters/worldNews"),
        ("Al Jazeera",   "https://www.aljazeera.com/xml/rss/all.xml"),
        ("The Guardian", "https://www.theguardian.com/world/rss"),
        ("France 24",    "https://www.france24.com/en/rss"),
    ],
    "pakistan": [
        ("Dawn",                "https://www.dawn.com/feeds/home"),
        ("The News International", "https://www.thenews.com.pk/rss/1/1"),
        ("Express Tribune",     "https://tribune.com.pk/feed"),
        ("Geo News",            "https://www.geo.tv/rss/1/1"),
        ("ARY News",            "https://arynews.tv/feed/"),
    ],
    "science": [
        ("NASA",                 "https://www.nasa.gov/rss/dyn/breaking_news.rss"),
        ("Scientific American",  "https://rss.sciam.com/ScientificAmerican-Global"),
        ("New Scientist",        "https://www.newscientist.com/feed/home/"),
        ("Science Daily",        "https://www.sciencedaily.com/rss/all.xml"),
        ("Nature",               "https://www.nature.com/nature.rss"),
    ],
    "entertainment": [
        ("Variety",               "https://variety.com/feed/"),
        ("Hollywood Reporter",    "https://www.hollywoodreporter.com/feed/"),
        ("Deadline",              "https://deadline.com/feed/"),
        ("Rolling Stone",         "https://www.rollingstone.com/feed/"),
        ("Entertainment Weekly",  "https://ew.com/feed/"),
    ],
    "finance": [
        ("Financial Times", "https://www.ft.com/rss/home"),
        ("CNBC",          "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
        ("Reuters Biz",   "https://feeds.reuters.com/reuters/businessNews"),
        ("Yahoo Finance", "https://finance.yahoo.com/news/rssindex"),
        ("The Economist", "https://www.economist.com/finance-and-economics/rss.xml"),
    ],
}

DOMAIN_SOURCE = {
    'techcrunch.com': 'TechCrunch', 'theverge.com': 'The Verge',
    'arstechnica.com': 'Ars Technica', 'wired.com': 'Wired', 'engadget.com': 'Engadget',
    'npr.org': 'NPR', 'washingtonpost.com': 'Washington Post', 'nbcnews.com': 'NBC News',
    'cbsnews.com': 'CBS News', 'theatlantic.com': 'The Atlantic',
    'bbc.co.uk': 'BBC World', 'bbc.com': 'BBC World', 'reuters.com': 'Reuters',
    'aljazeera.com': 'Al Jazeera', 'theguardian.com': 'The Guardian', 'france24.com': 'France 24',
    'dawn.com': 'Dawn', 'thenews.com.pk': 'The News International',
    'tribune.com.pk': 'Express Tribune', 'geo.tv': 'Geo News', 'arynews.tv': 'ARY News',
    'nasa.gov': 'NASA', 'scientificamerican.com': 'Scientific American',
    'newscientist.com': 'New Scientist', 'sciencedaily.com': 'Science Daily', 'nature.com': 'Nature',
    'variety.com': 'Variety', 'hollywoodreporter.com': 'Hollywood Reporter',
    'deadline.com': 'Deadline', 'rollingstone.com': 'Rolling Stone', 'ew.com': 'Entertainment Weekly',
    'ft.com': 'Financial Times', 'cnbc.com': 'CNBC', 'yahoo.com': 'Yahoo Finance',
    'economist.com': 'The Economist',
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


OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "qwen2.5:14b"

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


def _parse_feed(source: str, url: str) -> list:
    now = time.time()
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        row = con.execute(
            "SELECT entries, etag, last_modified, fetched_at FROM feed_cache WHERE url = ?", (url,)
        ).fetchone()

    cached_entries = etag = last_modified = None
    if row:
        cached_entries, etag, last_modified, fetched_at = row
        if now - fetched_at < FEED_CACHE_TTL:
            return json.loads(cached_entries)

    try:
        kwargs = {}
        if etag:          kwargs["etag"]     = etag
        if last_modified: kwargs["modified"] = last_modified
        feed = feedparser.parse(url, **kwargs)

        if getattr(feed, "status", 200) == 304:
            with sqlite3.connect(DB_PATH) as con:
                con.execute("PRAGMA journal_mode=WAL")
                con.execute("UPDATE feed_cache SET fetched_at = ? WHERE url = ?", (now, url))
                con.commit()
            return json.loads(cached_entries) if cached_entries else []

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

        with sqlite3.connect(DB_PATH) as con:
            con.execute("PRAGMA journal_mode=WAL")
            con.execute(
                "INSERT OR REPLACE INTO feed_cache VALUES (?, ?, ?, ?, ?)",
                (url, json.dumps(articles),
                 getattr(feed, "etag", None), getattr(feed, "modified", None), now)
            )
            con.commit()
        return articles
    except Exception:
        return json.loads(cached_entries) if cached_entries else []


def _extract_content(url: str) -> str:
    now = time.time()
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        row = con.execute(
            "SELECT content, fetched_at FROM content_cache WHERE url = ?", (url,)
        ).fetchone()
    if row and now - row[1] < CACHE_TTL:
        return row[0]
    result = ""
    try:
        downloaded = trafilatura.fetch_url(url)
        if downloaded:
            text = trafilatura.extract(downloaded, include_comments=False, include_tables=False)
            result = text[:3000] if text else ""
    except Exception:
        pass
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA journal_mode=WAL")
        con.execute(
            "INSERT OR REPLACE INTO content_cache VALUES (?, ?, ?)", (url, result, now)
        )
        con.commit()
    return result


async def _get_combined_content(url: str, extra_urls: str, title: str, description: str) -> str:
    loop = asyncio.get_running_loop()
    all_urls = [url] + [u.strip() for u in extra_urls.split(",") if u.strip()]
    contents = await asyncio.gather(
        *[loop.run_in_executor(executor, _extract_content, u) for u in all_urls]
    )
    combined = "\n\n---\n\n".join(c for c in contents if c)
    return combined or f"{title}. {description}"


@app.get("/api/news")
async def get_news(category: str = "tech"):
    feeds = RSS_FEEDS.get(category, RSS_FEEDS["tech"])
    loop = asyncio.get_running_loop()
    tasks = [loop.run_in_executor(executor, _parse_feed, source, url) for source, url in feeds]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    articles = []
    for result in results:
        if result and not isinstance(result, Exception):
            articles.extend(result)

    groups = _group_articles(articles)
    return [{"title": g[0]["title"], "articles": g} for g in groups[:15]]


@app.get("/api/topics")
async def topics(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("topics", url, extra_urls)
    cached = _get_ollama_cache(cache_key)
    if cached:
        return JSONResponse({"topics": json.loads(cached)})

    combined = await _get_combined_content(url, extra_urls, title, description)
    content  = combined[:2000] if combined else f"{title}. {description}"

    prompt = (
        "Extract 3 to 5 key topics from the following news article. "
        "Return only a comma-separated list of short tags (1–3 words each). "
        "Focus on named entities, subjects, and themes. "
        "No numbering, no bullets, no explanation — just the comma-separated tags.\n\n"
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
    _set_ollama_cache(cache_key, json.dumps(tags))
    return JSONResponse({"topics": tags})


@app.get("/api/summarize")
async def summarize(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("summarize", url, extra_urls)
    cached = _get_ollama_cache(cache_key)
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
        "Be concise, specific, and informative. No intro text — just the 3 bullets.\n\n"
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
                            _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"• Error contacting Ollama: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/bias")
async def bias(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("bias", url, extra_urls)
    cached = _get_ollama_cache(cache_key)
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
        "Reply using this exact format with no extra text or preamble:\n\n"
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
                            _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"Leaning: Unknown\nTone: Unknown\nIndicators:\n• Error: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/credibility")
async def credibility(url: str, extra_urls: str = "", title: str = "", description: str = ""):
    cache_key = _ollama_key("credibility", url, extra_urls)
    cached = _get_ollama_cache(cache_key)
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
        "Reply using this exact format with no extra text or preamble:\n\n"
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
                            _set_ollama_cache(cache_key, full)
                            break
        except Exception as e:
            yield f"Score: 0\nVerdict: Unreliable\nReasons:\n• Error: {e}"

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/api/bias-stats")
async def bias_stats():
    """Aggregate cached bias analyses into per-source leaning scores."""
    with sqlite3.connect(DB_PATH) as con:
        rows = con.execute(
            "SELECT key, content FROM ollama_cache WHERE key LIKE 'bias:%'"
        ).fetchall()

    source_scores: dict[str, list[int]] = {}
    for key, content in rows:
        urls = key[5:].split(',')
        source = next((s for u in urls for s in [_url_to_source(u)] if s), '')
        if not source:
            continue
        m = re.search(r'Leaning:\s*(.+)', content, re.IGNORECASE)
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
            'source': source,
            'score': round(avg, 2),
            'count': len(scores),
            'leaning': _score_to_leaning(avg),
        })
    return JSONResponse(result)


@app.get("/api/feed-health")
async def feed_health():
    """Return fetch status and age for all 35 RSS feeds."""
    now = time.time()
    with sqlite3.connect(DB_PATH) as con:
        rows = con.execute("SELECT url, fetched_at FROM feed_cache").fetchall()
    fetched = {url: fa for url, fa in rows}

    result = {}
    for category, feeds in RSS_FEEDS.items():
        result[category] = []
        for source, url in feeds:
            age = int(now - fetched[url]) if url in fetched else None
            if age is None:
                status = 'not_fetched'
            elif age < 300:
                status = 'fresh'
            elif age < 900:
                status = 'ok'
            else:
                status = 'stale'
            result[category].append({'source': source, 'status': status, 'age_seconds': age})
    return JSONResponse(result)


app.mount("/", StaticFiles(directory="static", html=True), name="static")
