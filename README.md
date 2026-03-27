# News Digest

A locally-hosted web app that aggregates news from 35 RSS feeds across 7 categories, groups related stories together, and uses a local Ollama model to generate AI-powered summaries, bias analysis, and credibility scores. Includes a Tools tab with interactive visualisations — no cloud, no API keys.

## Features

- **11 tabs**: Tech, US News, World News, Finance, Science, Pakistan, Entertainment, Iran, Russia, China, and Tools — each with a shareable URL
- Pulls from 5 RSS feeds per category (50 sources total)
- Groups articles covering the same story across multiple sources into one card
- Displays the article's lead image after the headline
- **Key topics**: 3–5 AI-extracted tags per story
- **AI summary**: 3-bullet summary streamed token-by-token from Ollama
- **Bias analysis**: political leaning on a Far Left → Far Right spectrum, tone rating, and specific indicators
- **Credibility score**: 1–10 score with verdict badge and sourcing reasons
- URL-based tab navigation — bookmarkable, shareable, browser back/forward support
- Keyboard shortcuts for tab switching, refresh, and search
- Real-time search bar and sort options (date, source count, source name)
- Lazy AI analysis — Ollama only runs on cards as they scroll into view
- 3-layer SQLite cache — content, feeds, and Ollama outputs all persist across restarts
- Clickable topic tags — click any tag to hide non-matching articles instantly
- 2-column card layout
- **Tools tab** with seven cross-tab intelligence views (see below)
- Runs entirely on your machine using Ollama + (phi4 or gemma3:12b)

## News Sources

| Tab | Sources |
|-----|---------|
| Tech | TechCrunch, The Verge, Ars Technica, MIT Tech Review, Engadget |
| US News | NPR, Washington Post, NBC News, CBS News, The Hill |
| World News | BBC World, Reuters, Al Jazeera, The Guardian, France 24 |
| Finance | Forbes, CNBC, Reuters Business, Yahoo Finance, Bloomberg Mkts |
| Pakistan | Dawn, The News International, Express Tribune, Geo News, ARY News |
| Science | NASA, Scientific American, Phys.org, Science Daily, EurekAlert |
| Entertainment | Variety, Hollywood Reporter, Deadline, Rolling Stone, IndieWire |
| Iran | Iran International, Tehran Times, IRNA, BBC Persian, Radio Farda |
| Russia | Meduza (EN), Moscow Times, TASS, Russia Beyond, Meduza (RU) |
| China | SCMP, Hong Kong Free Press, Xinhua, Global Times, People's Daily |

## Requirements

- Python 3.9+
- psutil (installed automatically via requirements.txt)
- [Ollama](https://ollama.com) installed and running with `gemma3:12b` pulled
- [Redis](https://redis.io) installed and running

## Setup

**1. Install and start Ollama**
```bash
brew install ollama
brew services start ollama
ollama pull gemma3:12b
```

**2. Install and start Redis**
```bash
brew install redis
brew services start redis
```

**3. Run the app**
```bash
cd news_app
./run.sh
```

The script creates a virtual environment, installs dependencies, checks that Redis is running, and starts the server.

**3. Open in browser**
```
http://localhost:8000
```

## URL Navigation

| URL | Tab |
|-----|-----|
| `/tech` | Tech News |
| `/us` | US News |
| `/world` | World News |
| `/finance` | Financial News |
| `/pakistan` | Pakistan News |
| `/science` | Science |
| `/entertainment` | Entertainment |
| `/china` | China News |
| `/iran` | Iran News |
| `/russia` | Russia News |
| `/tools` | News Intelligence Tools |

Tabs update the browser URL on click, support browser back/forward, and can be bookmarked or shared directly.

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `T` | Tech tab |
| `U` | US News |
| `W` | World News |
| `F` | Finance |
| `P` | Pakistan |
| `S` | Science |
| `E` | Entertainment |
| `I` | Iran |
| `N` | Russia |
| `C` | China |
| `R` | Refresh |
| `/` | Focus search bar |

## Tools Tab

Accessible at `/tools` — fetches all 7 categories simultaneously and renders seven visualisations:

| Tool | Description |
|------|-------------|
| **Topic Bubble Cloud** | Top 60 keywords across all tabs, sized by frequency, coloured by dominant tab — click to jump and filter |
| **Coverage Heat Map** | 7 tabs × top 15 keywords grid — cell darkness shows article density, click to jump to that tab |
| **Topic Network** | D3 force-directed graph of co-occurring keywords — drag nodes, click to filter |
| **Source Bias Comparison** | Each source plotted on a Far Left → Far Right spectrum based on averaged cached bias analyses |
| **Named Entity Cloud** | People, organisations, and places extracted from all headlines — sized by frequency, click to filter |
| **Feed Health Monitor** | Status (fresh / ok / stale / not fetched) and last-fetch age for all 35 RSS feeds |
| **Headline Comparison** | Same story covered by 3+ different sources — headlines shown side-by-side to compare framing |
| **System & Ollama Stats** | Live Ollama model info (VRAM, quantization, context), CPU/RAM bars, Redis cache counts, per-endpoint cache hit rates — with a Refresh button |

The first three visualisations are fully client-side. Source Bias reads `/api/bias-stats` (requires bias panels to have been opened first); Feed Health reads `/api/feed-health`.

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /api/news?category=<tab>` | Fetch and group top 15 topics — `tech`, `us`, `world`, `finance`, `pakistan`, `science`, `entertainment` |
| `GET /api/analyze?url=...` | Single Ollama call returning topics, summary, bias, and credibility as JSON |
| `GET /api/topics?url=...` | Extract 3–5 key topic tags for an article (legacy — superseded by `/api/analyze`) |
| `GET /api/summarize?url=...` | Stream a 3-point AI summary for an article (legacy — superseded by `/api/analyze`) |
| `GET /api/bias?url=...` | Stream bias analysis: leaning, tone, and indicators (legacy — superseded by `/api/analyze`) |
| `GET /api/credibility?url=...` | Stream credibility score, verdict, and reasons (legacy — superseded by `/api/analyze`) |
| `GET /api/bias-stats` | Aggregate cached bias analyses into per-source political leaning scores |
| `GET /api/feed-health` | Return fetch status and age for all 45 RSS feeds |
| `GET /api/system-stats` | Ollama model info, CPU/RAM usage, Redis cache counts, per-endpoint hit/miss counters |

All analysis endpoints accept optional `extra_urls`, `title`, and `description` parameters for multi-source groups.

## Performance & Caching

Three layers of Redis caching survive server restarts:

| Cache | Redis key | TTL | What it stores |
|-------|-----------|-----|----------------|
| Content | `content:{url}` | 2 hours | Extracted article text per URL — shared across all analysis endpoints |
| Feed | `feed:{url}` | 24 h key · 15 min freshness | Parsed RSS entries + `ETag`/`Last-Modified` — sends conditional headers on re-fetch; skips re-parsing on `304 Not Modified` |
| Ollama | `ollama:{endpoint}:{urls}` | 4 hours | Ollama outputs (analyze, topics, summary, bias, credibility) — cache hits return instantly with no Ollama call |

Other optimisations:
- **Shared HTTP client**: a single `httpx.AsyncClient` reused across all Ollama requests
- **20-thread executor**: RSS feeds and content extraction run fully in parallel
- **Keyword precomputation**: title keywords computed once before grouping, not per comparison
- **Lazy analysis**: Ollama analysis triggered by `IntersectionObserver` as cards scroll into view — max 2 concurrent requests, extras queued automatically
- **Single combined analysis call**: topics, summary, bias, and credibility are all extracted in one Ollama request per card via `/api/analyze`, reducing LLM calls by 75% compared to separate endpoints
- **Keyword stemming**: plurals and verb forms merged before counting (trumps→trump, sanctions→sanction, funding→fund) so the same concept isn't split across multiple entries in the Tools visualisations

## Stack

| Layer     | Technology                              |
|-----------|-----------------------------------------|
| Backend   | Python · FastAPI · uvicorn              |
| AI        | Ollama · gemma3:12b (local)             |
| Cache     | Redis                                   |
| News      | RSS feeds · feedparser                  |
| Scraping  | trafilatura                             |
| Frontend  | HTML · Tailwind CSS · Vanilla JS · D3.js |

## Project Structure

```
news_app/
├── app.py              # FastAPI backend — RSS fetching, grouping, Redis caching, AI endpoints
├── requirements.txt    # Python dependencies
├── run.sh              # One-command startup script (checks Redis, creates venv, installs deps, starts server)
└── static/
    └── index.html      # Frontend — tabs, search, sort, tag filter, keyboard shortcuts, lazy AI analysis, Tools visualisations
```
