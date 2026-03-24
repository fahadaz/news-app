function getTabFromPath() {
  const seg = window.location.pathname.split('/').filter(Boolean)[0] || '';
  return ['tech', 'us', 'world', 'finance', 'entertainment', 'science', 'pakistan', 'china', 'iran', 'russia', 'tools'].includes(seg) ? seg : 'tech';
}

function activateTab(tab) {
  activeTab = tab;
  ['tech','us','world','finance','entertainment','science','pakistan','china','iran','russia','tools'].forEach(t => {
    const btn = document.getElementById(`tab-${t}`);
    if (t === tab) { btn.classList.add('active','text-slate-700'); btn.classList.remove('text-slate-500'); }
    else           { btn.classList.remove('active','text-slate-700'); btn.classList.add('text-slate-500'); }
  });
  document.getElementById('heroTitle').textContent = TAB_META[tab];
  const isTools = tab === 'tools';
  document.getElementById('newsGrid').classList.toggle('hidden', isTools);
  document.getElementById('toolsPanel').classList.toggle('hidden', !isTools);
  document.getElementById('newsControls').classList.toggle('hidden', isTools);
  document.getElementById('tagFilterBar').classList.toggle('hidden', isTools || !activeTagFilter);
  document.getElementById('heroSubtitle').textContent = isTools
    ? 'Cross-tab intelligence — keyword trends, coverage heat map, topic network and story clusters'
    : 'Top 15 topics · grouped by story · AI summary, bias & credibility analysis';
}

function switchTab(tab) {
  if (tab === activeTab) return;
  activateTab(tab);
  resetControls();
  history.pushState({ tab }, '', `/${tab}`);
  loadNews();
}

function filterByTag(tag) {
  if (activeTagFilter === tag) { clearTagFilter(); return; }
  activeTagFilter = tag;
  document.getElementById('activeTagPill').textContent = tag;
  document.getElementById('tagFilterBar').classList.remove('hidden');
  let count = 0;
  document.querySelectorAll('#newsGrid > div[data-search]').forEach(card => {
    const cardTags = [...card.querySelectorAll('button.tag-pop')].map(b => b.textContent.trim().toLowerCase());
    const match = cardTags.includes(tag.toLowerCase());
    card.style.display = match ? '' : 'none';
    if (match) count++;
  });
  document.getElementById('tagMatchCount').textContent = `${count} article${count !== 1 ? 's' : ''}`;
}

function clearTagFilter() {
  activeTagFilter = null;
  document.getElementById('tagFilterBar').classList.add('hidden');
  document.querySelectorAll('#newsGrid > div[data-search]').forEach(card => {
    card.style.display = '';
  });
}

function filterCards() {
  const q = document.getElementById('searchInput').value.toLowerCase().trim();
  document.querySelectorAll('#newsGrid > div[data-search]').forEach(card => {
    const match = !q || card.dataset.search.includes(q);
    card.style.display = match ? '' : 'none';
  });
}

function sortCards() {
  const method = document.getElementById('sortSelect').value;
  const grid = document.getElementById('newsGrid');
  const cards = [...grid.querySelectorAll(':scope > div[data-search]')];
  cards.sort((a, b) => {
    if (method === 'date')    return parseInt(b.dataset.date)    - parseInt(a.dataset.date);
    if (method === 'sources') return parseInt(b.dataset.sources) - parseInt(a.dataset.sources);
    if (method === 'source')  return a.dataset.source.localeCompare(b.dataset.source);
    return parseInt(a.dataset.idx) - parseInt(b.dataset.idx);
  });
  cards.forEach(card => grid.appendChild(card));
}

function resetControls() {
  const s = document.getElementById('searchInput');
  const r = document.getElementById('sortSelect');
  if (s) s.value = '';
  if (r) r.value = 'default';
  clearTagFilter();
}

function setStatus(text, loading = false) {
  const pill = document.getElementById('statusPill');
  pill.classList.remove('hidden'); pill.classList.add('flex');
  document.getElementById('statusText').textContent = text;
  const dot = document.getElementById('statusDot');
  dot.className = `w-2 h-2 rounded-full flex-shrink-0 ${loading ? 'bg-indigo-500 animate-pulse' : 'bg-emerald-500'}`;
}

function spinnerHtml(label) {
  return `<div class="flex items-center gap-2 text-slate-400">
    <svg class="w-3.5 h-3.5 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
    </svg>
    <span class="text-xs">${label}</span>
  </div>`;
}

function skeletonCard() {
  return `<div class="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 flex flex-col gap-4">
    <div class="flex gap-2">
      <div class="skeleton h-5 w-24 rounded-full"></div>
      <div class="skeleton h-5 w-20 rounded-full"></div>
    </div>
    <div class="flex flex-col gap-2.5">
      <div class="skeleton h-4 w-full"></div>
      <div class="skeleton h-4 w-5/6"></div>
      <div class="skeleton h-4 w-4/6"></div>
    </div>
    <div class="flex gap-1.5">
      <div class="skeleton h-5 w-16 rounded-full"></div>
      <div class="skeleton h-5 w-20 rounded-full"></div>
      <div class="skeleton h-5 w-14 rounded-full"></div>
    </div>
    <div class="border-t border-slate-100 pt-4 flex flex-col gap-2">
      <div class="skeleton h-3 w-full"></div>
      <div class="skeleton h-3 w-full"></div>
      <div class="skeleton h-3 w-3/4"></div>
    </div>
    <div class="border-t border-slate-100 pt-4 flex flex-col gap-2">
      <div class="skeleton h-3 w-1/2 rounded-full"></div>
      <div class="skeleton h-2 w-full rounded-full mt-1"></div>
      <div class="skeleton h-3 w-full"></div>
      <div class="skeleton h-3 w-5/6"></div>
    </div>
    <div class="border-t border-slate-100 pt-4 flex flex-col gap-2">
      <div class="skeleton h-3 w-1/3 rounded-full"></div>
      <div class="skeleton h-3 w-full rounded-full mt-1"></div>
      <div class="skeleton h-3 w-full"></div>
      <div class="skeleton h-3 w-4/5"></div>
    </div>
  </div>`;
}

function sectionHeader(iconBg, iconColor, iconPath, label) {
  return `<div class="flex items-center gap-2 mb-3">
    <span class="inline-flex items-center justify-center w-5 h-5 rounded-lg ${iconBg} flex-shrink-0">
      <svg class="w-3 h-3 ${iconColor}" viewBox="0 0 20 20" fill="currentColor">${iconPath}</svg>
    </span>
    <span class="text-[0.68rem] font-bold tracking-widest ${iconColor} uppercase">${label}</span>
  </div>`;
}

function groupCard(group, i) {
  const articles  = group.articles;
  const primary   = articles[0];
  const extra     = articles.slice(1);
  const isGrouped = extra.length > 0;

  const pub = primary.published
    ? new Date(primary.published).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : `#${i + 1}`;

  const badges = articles.slice(0, 3).map(a =>
    `<span class="text-[0.68rem] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full ${SOURCE_STYLES[a.source] || DEFAULT_BADGE}">
      ${a.source}
    </span>`
  ).join('');

  const mergedBadge = isGrouped
    ? `<span class="flex items-center gap-1 text-[0.68rem] font-semibold text-indigo-500 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
        <svg class="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20">
          <path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zm0 8a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zm6-6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zm0 8a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>
        </svg>
        ${articles.length} sources
      </span>`
    : '';

  const extraLinks = extra.length > 0
    ? `<div class="mt-3 flex flex-col gap-1.5">
        ${extra.map(a => `
          <a href="${a.url}" target="_blank" rel="noopener"
             class="flex items-start gap-1.5 text-xs text-slate-400 hover:text-indigo-500 transition-colors line-clamp-1">
            <svg class="w-3 h-3 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
            </svg>
            <span>${a.source}: ${a.title}</span>
          </a>`).join('')}
      </div>`
    : '';

  const searchText = [primary.title, ...articles.map(a => a.source)].join(' ').toLowerCase();
  const dateTs = primary.published ? new Date(primary.published).getTime() : 0;

  return `
    <div class="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 card fade-in flex flex-col"
      data-idx="${i}"
      data-search="${searchText.replace(/"/g, ' ')}"
      data-sources="${articles.length}"
      data-source="${primary.source}"
      data-date="${dateTs}">

      <!-- Source badges -->
      <div class="flex flex-wrap items-center gap-1.5 mb-3">
        ${badges} ${mergedBadge}
        <span class="ml-auto text-xs text-slate-400 flex-shrink-0">${pub}</span>
      </div>

      <!-- Headline -->
      <a href="${primary.url}" target="_blank" rel="noopener"
         class="text-slate-900 font-semibold text-[0.93rem] leading-snug hover:text-indigo-600 transition-colors line-clamp-3">
        ${primary.title}
      </a>

      ${primary.image ? `
      <a href="${primary.url}" target="_blank" rel="noopener" class="block mt-3 rounded-xl overflow-hidden">
        <img src="${primary.image}" alt="" loading="lazy"
          class="w-full h-44 object-cover rounded-xl"
          onerror="this.closest('a').remove()">
      </a>` : ''}

      ${extraLinks}

      <!-- Key Topics -->
      <div id="topics-${i}" class="flex flex-wrap gap-1.5 mt-3">
        <div class="skeleton h-5 w-16 rounded-full"></div>
        <div class="skeleton h-5 w-20 rounded-full"></div>
        <div class="skeleton h-5 w-14 rounded-full"></div>
      </div>

      <!-- AI Summary -->
      <div class="mt-4 border-t border-slate-100 pt-4">
        ${sectionHeader('bg-indigo-100','text-indigo-500',
          '<path d="M10 3a7 7 0 100 14A7 7 0 0010 3zm.75 10.5h-1.5v-5h1.5v5zm0-6.5h-1.5V5.5h1.5V7z"/>',
          `AI Summary${isGrouped ? ' · Combined' : ''}`)}
        <div id="summary-${i}" class="text-sm text-slate-500 leading-relaxed">
          ${spinnerHtml('Generating with Ollama…')}
        </div>
      </div>

      <!-- Bias Analysis -->
      <div class="mt-4 border-t border-slate-100 pt-4">
        ${sectionHeader('bg-amber-100','text-amber-600',
          '<path fill-rule="evenodd" d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z" clip-rule="evenodd"/>',
          'Bias Analysis')}
        <div id="bias-${i}" class="text-sm leading-relaxed">
          ${spinnerHtml('Analysing with Ollama…')}
        </div>
      </div>

      <!-- Credibility Score -->
      <div class="mt-4 border-t border-slate-100 pt-4">
        ${sectionHeader('bg-emerald-100','text-emerald-600',
          '<path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>',
          'Credibility Score')}
        <div id="credibility-${i}" class="text-sm leading-relaxed">
          ${spinnerHtml('Scoring with Ollama…')}
        </div>
      </div>

    </div>`;
}

/* ── Render helpers ── */

function renderFinalSummary(text, el) {
  const lines   = text.split('\n').map(l => l.trim()).filter(Boolean);
  const bullets = lines.filter(l => /^[•\-*]/.test(l) || /^\d[\.\)]/.test(l));
  const src     = bullets.length >= 2 ? bullets : lines;
  el.innerHTML  = src.slice(0, 3).map(line => {
    const content = line.replace(/^[•\-\*\d\.\)]\s*/, '').trim();
    return `<div class="flex gap-2 mb-2">
      <span class="text-indigo-400 flex-shrink-0 font-bold mt-0.5">•</span>
      <span class="text-slate-600">${content}</span>
    </div>`;
  }).join('');
}

function renderTopics(tags, el) {
  el.innerHTML = tags.map((tag, idx) => {
    const color = TAG_COLORS[idx % TAG_COLORS.length];
    const safe  = tag.replace(/'/g, "\\'");
    return `<button onclick="filterByTag('${safe}')"
              class="tag-pop text-[0.7rem] font-semibold px-2.5 py-1 rounded-full border ${color}
                     cursor-pointer hover:ring-2 hover:ring-offset-1 hover:ring-current transition-all"
              style="animation-delay:${idx * 60}ms">
      ${tag}
    </button>`;
  }).join('');
}

function renderBiasResult(text, el) {
  const lines   = text.split('\n').map(l => l.trim()).filter(Boolean);
  const leaning = (lines.find(l => /^leaning:/i.test(l)) || '').replace(/^leaning:\s*/i, '').trim();
  const tone    = (lines.find(l => /^tone:/i.test(l))    || '').replace(/^tone:\s*/i,    '').trim();
  const bullets = lines.filter(l => /^[•\-*]/.test(l));

  const leanKey = leaning.toLowerCase();
  const pos     = LEANING_POS[leanKey]         ?? 50;
  const lColor  = LEANING_LABEL_COLOR[leanKey] ?? 'text-slate-600';
  const tStyle  = TONE_STYLE[tone.toLowerCase()] ?? 'bg-slate-100 text-slate-600 border border-slate-300';

  const indicatorHtml = bullets.slice(0, 3).map(line => {
    const content = line.replace(/^[•\-\*]\s*/, '').trim();
    return `<div class="flex gap-2 mb-1.5">
      <span class="text-amber-400 flex-shrink-0 font-bold mt-0.5">•</span>
      <span class="text-slate-600 text-xs">${content}</span>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="section-fade">
      <div class="flex items-center gap-2 mb-3 flex-wrap">
        <span class="text-xs font-semibold ${lColor}">${leaning || 'Unknown'}</span>
        ${tone ? `<span class="text-[0.68rem] font-bold uppercase px-2 py-0.5 rounded-full ${tStyle}">${tone}</span>` : ''}
      </div>
      <div class="bias-bar mb-3"><div class="bias-needle" style="left:${pos}%"></div></div>
      <div class="flex justify-between text-[0.6rem] text-slate-400 font-medium mb-3">
        <span>Far Left</span><span>Center</span><span>Far Right</span>
      </div>
      ${indicatorHtml ? `<div>${indicatorHtml}</div>` : ''}
    </div>`;
}

function renderCredibility(text, el) {
  const lines   = text.split('\n').map(l => l.trim()).filter(Boolean);
  const rawScore = (lines.find(l => /^score:/i.test(l)) || '').replace(/^score:\s*/i, '').trim();
  const verdict  = (lines.find(l => /^verdict:/i.test(l)) || '').replace(/^verdict:\s*/i, '').trim();
  const bullets  = lines.filter(l => /^[•\-*]/.test(l));

  const score  = Math.min(10, Math.max(0, parseInt(rawScore) || 0));
  const pct    = score * 10;
  const colors = SCORE_COLOR(score);

  const reasonHtml = bullets.slice(0, 3).map(line => {
    const content = line.replace(/^[•\-\*]\s*/, '').trim();
    return `<div class="flex gap-2 mb-1.5">
      <span class="text-emerald-400 flex-shrink-0 font-bold mt-0.5">•</span>
      <span class="text-slate-600 text-xs">${content}</span>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="section-fade">
      <div class="flex items-center gap-3 mb-3">
        <span class="text-2xl font-extrabold ${colors.text} leading-none">${score}<span class="text-sm font-semibold text-slate-400">/10</span></span>
        ${verdict ? `<span class="text-[0.68rem] font-bold uppercase px-2 py-0.5 rounded-full ${colors.verdict}">${verdict}</span>` : ''}
      </div>
      <div class="score-bar-track mb-4">
        <div class="score-bar-fill ${colors.bar}" style="width:${pct}%"></div>
      </div>
      ${reasonHtml ? `<div>${reasonHtml}</div>` : ''}
      <p class="text-[0.65rem] text-slate-400 mt-3 leading-snug">
        AI estimate based on sourcing signals — not independent fact-checking.
      </p>
    </div>`;
}

/* ── API helpers ── */

function buildParams(group) {
  const articles  = group.articles;
  const extraUrls = articles.slice(1).map(a => a.url).join(',');
  return new URLSearchParams({
    url:         articles[0].url,
    title:       articles[0].title,
    description: articles[0].description || '',
    ...(extraUrls && { extra_urls: extraUrls }),
  });
}

async function fetchTopics(params, i) {
  const el = document.getElementById(`topics-${i}`);
  if (!el) return;
  try {
    const res  = await fetch(`/api/topics?${params}`);
    const data = await res.json();
    renderTopics(data.topics || [], el);
  } catch { el.innerHTML = ''; }
}

async function streamInto(endpoint, params, elId, onDone) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<span class="text-slate-600 text-sm cursor whitespace-pre-wrap"></span>`;
  const span = el.querySelector('span');
  try {
    const res    = await fetch(`${endpoint}?${params}`);
    const reader = res.body.getReader();
    const dec    = new TextDecoder();
    let full = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      full += dec.decode(value, { stream: true });
      if (span) span.textContent = full;
    }
    onDone(full, el);
  } catch (err) {
    el.innerHTML = `<span class="text-red-400 text-xs">Error: ${err.message}</span>`;
  }
}

async function fetchAnalysis(params, i) {
  const topicsEl      = document.getElementById(`topics-${i}`);
  const summaryEl     = document.getElementById(`summary-${i}`);
  const biasEl        = document.getElementById(`bias-${i}`);
  const credibilityEl = document.getElementById(`credibility-${i}`);
  try {
    const res  = await fetch(`/api/analyze?${params}`);
    const data = await res.json();
    if (topicsEl)      renderTopics(data.topics        || [], topicsEl);
    if (summaryEl)     renderFinalSummary(data.summary  || '', summaryEl);
    if (biasEl)        renderBiasResult(data.bias       || '', biasEl);
    if (credibilityEl) renderCredibility(data.credibility || '', credibilityEl);
  } catch (err) {
    [summaryEl, biasEl, credibilityEl].forEach(el => {
      if (el) el.innerHTML = `<span class="text-red-400 text-xs">Error: ${err.message}</span>`;
    });
    if (topicsEl) topicsEl.innerHTML = '';
  }
}

async function processGroup(group, i) {
  await fetchAnalysis(buildParams(group), i);
}

/* ── Lazy analysis queue ── */

function drainQueue() {
  while (analysisQueue.length && activeAnalysis < MAX_CONCURRENT) {
    const { group, i } = analysisQueue.shift();
    runAnalysis(group, i);
  }
}

async function runAnalysis(group, i) {
  activeAnalysis++;
  await processGroup(group, i);
  activeAnalysis--;
  drainQueue();
}

function enqueueAnalysis(group, i) {
  if (activeAnalysis < MAX_CONCURRENT) {
    runAnalysis(group, i);
  } else {
    analysisQueue.push({ group, i });
  }
}

function observeCards(groups) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      const i = parseInt(entry.target.dataset.idx);
      enqueueAnalysis(groups[i], i);
    });
  }, { rootMargin: '300px' });

  groups.forEach((_, i) => {
    const card = document.querySelector(`[data-idx="${i}"]`);
    if (card) observer.observe(card);
  });
}

/* ── Load news ── */

async function loadNews() {
  if (activeTab === 'tools') { await loadTools(); return; }
  const grid = document.getElementById('newsGrid');
  const btn  = document.getElementById('refreshBtn');
  const icon = document.getElementById('refreshIcon');
  const tab  = activeTab;

  btn.disabled = true;
  icon.classList.add('animate-spin');
  grid.innerHTML = Array(15).fill(0).map(skeletonCard).join('');
  setStatus('Fetching and grouping articles…', true);

  try {
    const res    = await fetch(`/api/news?category=${tab}`);
    const groups = await res.json();

    if (activeTab !== tab) return;

    currentGroups = groups;
    analysisQueue.length = 0;
    activeAnalysis = 0;

    grid.innerHTML = groups.map((g, i) => groupCard(g, i)).join('');

    const merged = groups.filter(g => g.articles.length > 1).length;
    setStatus(`${groups.length} topics${merged ? ` · ${merged} merged` : ''} · scroll to analyse`, true);

    observeCards(groups);

    setStatus(`${groups.length} topics · ${new Date().toLocaleTimeString()}`, false);
  } catch (err) {
    grid.innerHTML = `
      <div class="col-span-3 text-center py-24 text-slate-400">
        <p class="text-xl font-semibold">Could not load news</p>
        <p class="text-sm mt-2">${err.message}</p>
      </div>`;
    setStatus('Error loading news', false);
  }

  btn.disabled = false;
  icon.classList.remove('animate-spin');
}
