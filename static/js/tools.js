/* ── Tools constants ── */

const TAB_COLORS = {
  tech:          'bg-violet-50  text-violet-700  border-violet-200',
  us:            'bg-blue-50    text-blue-700    border-blue-200',
  world:         'bg-emerald-50 text-emerald-700 border-emerald-200',
  finance:       'bg-amber-50   text-amber-700   border-amber-200',
  pakistan:      'bg-teal-50    text-teal-700    border-teal-200',
  science:       'bg-cyan-50    text-cyan-700    border-cyan-200',
  entertainment: 'bg-pink-50    text-pink-700    border-pink-200',
  iran:          'bg-green-50   text-green-700   border-green-200',
  russia:        'bg-slate-100  text-slate-700   border-slate-300',
  china:         'bg-red-50     text-red-700     border-red-200',
};
const TAB_D3_COLORS = {
  tech: '#7c3aed', us: '#2563eb', world: '#059669',
  finance: '#d97706', pakistan: '#0891b2', science: '#06b6d4', entertainment: '#db2777',
  iran: '#16a34a', russia: '#475569', china: '#dc2626',
};
const TAB_LABELS = {
  tech: 'Tech', us: 'US News', world: 'World', finance: 'Finance',
  pakistan: 'Pakistan', science: 'Science', entertainment: 'Entertainment',
  iran: 'Iran', russia: 'Russia', china: 'China',
};
const JS_STOPWORDS = new Set([
  // articles, prepositions, conjunctions
  'a','an','the','in','on','at','to','for','of','and','or','but','with','from',
  'by','as','into','than','amid','ahead','about','over','after','out','up',
  // auxiliary / common verbs
  'is','are','was','were','be','been','has','have','had','do','does','did',
  'will','would','could','should','may','might','get','gets','set',
  // pronouns
  'it','its','that','this','these','those','their','there','here','they','them',
  'he','she','him','her','his','we','our','you','your','i','me','my','us',
  // question words
  'how','what','why','when','who','which',
  // reporting verbs / news filler
  'say','says','said','report','reports','warns','warn','told','tell','tells',
  // common but meaningless in topics
  'new','just','now','can','back','first','two','three','one','s',
  // vague adjectives
  'big','top','best','old','key','major','main','high','low','real','full',
  'own','good','bad','great','next','last','late','early','long','short',
  // generic verbs
  'want','wants','die','dies','hit','hits','ban','bans','seek','seeks',
  'face','faces','push','pushes','call','calls','show','shows','plan','plans',
  'win','wins','lose','lost','make','makes','take','takes','need','needs',
  'help','helps','give','gives','keep','keeps','let','run','runs','come',
  'comes','look','looks','find','finds','know','thinks','think','talk',
  // adverbs / conjunctions
  'ever','never','still','also','already','yet','again','even','really',
  'against','though','while','where','across','without','within','between',
  // quantifiers
  'all','both','each','every','any','few','much','most','some','many',
  // time / quantity nouns
  'year','years','week','weeks','day','days','time','month','months',
  'number','way','thing','things','part','parts',
]);

const NEWS_CATS = ['tech','us','world','finance','pakistan','science','entertainment','iran','russia','china'];

/* ── Tools helpers ── */

function stemWord(w) {
  if (w.length >= 5 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length >= 6 && w.endsWith('ing')) w = w.slice(0, -3);
  if (w.length >= 5 && w.endsWith('ed')) w = w.slice(0, -2);
  return w;
}

function titleKeywords(title) {
  const words = title.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ')
    .filter(w => w.length > 2 && !JS_STOPWORDS.has(w))
    .map(stemWord)
    .filter(w => w.length > 2 && !JS_STOPWORDS.has(w));
  return [...new Set(words)];
}

function jaccardGroup(articles) {
  const kws = articles.map(a => new Set(titleKeywords(a.title)));
  const groups = [], used = new Set();
  for (let i = 0; i < articles.length; i++) {
    if (used.has(i)) continue;
    const group = [articles[i]];
    for (let j = i + 1; j < articles.length; j++) {
      if (used.has(j)) continue;
      const inter = [...kws[i]].filter(x => kws[j].has(x));
      const union = new Set([...kws[i], ...kws[j]]);
      if (inter.length >= 2 && inter.length / union.size >= 0.25) {
        group.push(articles[j]); used.add(j);
      }
    }
    used.add(i); groups.push(group);
  }
  return groups;
}

function jumpToTabWithFilter(tab, keyword) {
  if (tab !== activeTab) switchTab(tab);
  const s = document.getElementById('searchInput');
  if (s) { s.value = keyword; filterCards(); }
}

function toolSection(id, iconPath, iconBg, iconColor, title, desc, extraClass = '') {
  return `
    <section class="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div class="flex items-center gap-2 mb-1">
        <span class="inline-flex items-center justify-center w-6 h-6 rounded-lg ${iconBg} flex-shrink-0">
          <svg class="w-3.5 h-3.5 ${iconColor}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${iconPath}"/>
          </svg>
        </span>
        <h3 class="font-bold text-slate-800 text-sm tracking-tight">${title}</h3>
      </div>
      <p class="text-xs text-slate-400 mb-4 ml-8">${desc}</p>
      <div id="${id}" class="${extraClass}"></div>
    </section>`;
}

/* ── Load Tools ── */

let toolsData = {};

async function loadTools() {
  const panel = document.getElementById('toolsPanel');
  panel.innerHTML = `<div class="flex items-center justify-center py-24 gap-3 text-slate-400">
    <svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
    </svg>
    <span class="text-sm">Aggregating news from all tabs…</span>
  </div>`;

  const categories = ['tech','us','world','finance','pakistan','science','entertainment','iran','russia','china'];
  await Promise.all([
    ...categories.map(async cat => {
      try {
        const res = await fetch(`/api/news?category=${cat}`);
        toolsData[cat] = await res.json();
      } catch { toolsData[cat] = []; }
    }),
    fetch('/api/bias-stats').then(r => r.json()).then(d => { toolsData.biasStats = d; }).catch(() => { toolsData.biasStats = []; }),
    fetch('/api/feed-health').then(r => r.json()).then(d => { toolsData.feedHealth = d; }).catch(() => { toolsData.feedHealth = {}; }),
    fetch('/api/system-stats').then(r => r.json()).then(d => { toolsData.systemStats = d; }).catch(() => { toolsData.systemStats = null; }),
  ]);

  panel.innerHTML = `<div class="space-y-8">
    ${toolSection('bubbleCloud', 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
      'bg-violet-100','text-violet-500','Topic Bubble Cloud',
      'Most frequent keywords across all tabs — sized by frequency, coloured by dominant tab. Click to jump to that tab.',
      'flex flex-wrap items-center justify-center gap-1.5 py-2 min-h-[100px]')}
    ${toolSection('heatMap', 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
      'bg-amber-100','text-amber-500','Coverage Heat Map',
      'Keyword presence across tabs — darker cell = more articles. Click any cell to jump to that tab filtered by keyword.',
      'overflow-x-auto')}
    ${toolSection('forceGraph', 'M13 10V3L4 14h7v7l9-11h-7z',
      'bg-indigo-100','text-indigo-500','Topic Network',
      'Keywords connected by co-occurrence in the same article. Drag nodes to explore, click to filter.')}
    ${toolSection('sourceBias', 'M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3',
      'bg-rose-100','text-rose-500','Source Bias Comparison',
      'Political leaning of each source based on cached AI bias analyses. Open bias panels on articles first to populate data.')}
    ${toolSection('entityCloud', 'M7 20l4-16m2 16l4-16M6 9h14M4 15h14',
      'bg-teal-100','text-teal-500','Named Entity Cloud',
      'People, organisations, and places extracted from article headlines — sized by frequency. Click to filter.',
      'flex flex-wrap items-center justify-center gap-1.5 py-2 min-h-[100px]')}
    ${toolSection('feedHealth', 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
      'bg-green-100','text-green-500','Feed Health Monitor',
      'Last-fetch status and age for all 35 RSS feeds across 7 categories.',
      'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6')}
    ${toolSection('headlineComp', 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
      'bg-orange-100','text-orange-500','Headline Comparison',
      'Same story covered by 3+ different sources — see how each outlet frames the same event.',
      'grid grid-cols-1 md:grid-cols-2 gap-4')}
    <section class="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
      <div class="flex items-center justify-between mb-1">
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-indigo-100 flex-shrink-0">
            <svg class="w-3.5 h-3.5 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18"/>
            </svg>
          </span>
          <h3 class="font-bold text-slate-800 text-sm tracking-tight">System &amp; Ollama Stats</h3>
        </div>
        <button onclick="refreshSystemStats()"
          class="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg text-xs font-semibold transition-colors">
          <svg id="statsRefreshIcon" class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
          </svg>
          Refresh
        </button>
      </div>
      <p class="text-xs text-slate-400 mb-4 ml-8">Ollama model status, system resources, Redis cache usage, and request counters.</p>
      <div id="systemStats"></div>
    </section>
  </div>`;

  renderBubbleCloud();
  renderHeatMap();
  renderForceGraph();
  renderSourceBias();
  renderNamedEntityCloud();
  renderFeedHealth();
  renderHeadlineComparison();
  renderSystemStats();
}

/* ── 1. Bubble Cloud ── */

function renderBubbleCloud() {
  const freq = {}, tabFreq = {};
  NEWS_CATS.forEach(tab => {
    (toolsData[tab] || []).forEach(g => (g.articles || []).forEach(a => {
      titleKeywords(a.title).forEach(kw => {
        freq[kw] = (freq[kw] || 0) + 1;
        if (!tabFreq[kw]) tabFreq[kw] = {};
        tabFreq[kw][tab] = (tabFreq[kw][tab] || 0) + 1;
      });
    }));
  });
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 60);
  const max = top[0]?.[1] || 1;
  const el  = document.getElementById('bubbleCloud');
  el.innerHTML = top.map(([kw, count]) => {
    const size  = (10 + (count / max) * 22).toFixed(1);
    const tab   = Object.entries(tabFreq[kw]).sort((a, b) => b[1] - a[1])[0][0];
    const color = TAB_COLORS[tab] || 'bg-slate-100 text-slate-700 border-slate-300';
    return `<button onclick="jumpToTabWithFilter('${tab}','${kw.replace(/'/g,"\\'")}' )"
      class="px-2.5 py-1 rounded-full border font-semibold ${color} hover:scale-110 hover:shadow-sm transition-all"
      title="${count} articles · ${TAB_LABELS[tab]}"
      style="font-size:${size}px">${kw}</button>`;
  }).join('');
}

/* ── 2. Heat Map ── */

function renderHeatMap() {
  const freq = {}, tabKw = {};
  NEWS_CATS.forEach(t => { tabKw[t] = {}; });
  NEWS_CATS.forEach(tab => {
    (toolsData[tab] || []).forEach(g => (g.articles || []).forEach(a => {
      titleKeywords(a.title).forEach(kw => {
        freq[kw] = (freq[kw] || 0) + 1;
        tabKw[tab][kw] = (tabKw[tab][kw] || 0) + 1;
      });
    }));
  });
  const topKws = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k]) => k);
  const maxVal  = Math.max(1, ...NEWS_CATS.flatMap(t => topKws.map(kw => tabKw[t][kw] || 0)));
  const el = document.getElementById('heatMap');
  el.innerHTML = `<table class="w-full text-xs border-collapse">
    <thead><tr>
      <th class="text-left py-2 pr-4 text-slate-400 font-semibold w-28">Tab</th>
      ${topKws.map(kw => `<th class="py-2 px-1 text-slate-400 font-semibold text-center truncate max-w-[60px]" title="${kw}">${kw}</th>`).join('')}
    </tr></thead>
    <tbody>${NEWS_CATS.map(tab => `<tr>
      <td class="py-1.5 pr-4 font-semibold text-slate-700 whitespace-nowrap">${TAB_LABELS[tab]}</td>
      ${topKws.map(kw => {
        const v = tabKw[tab][kw] || 0;
        const pct = v / maxVal;
        const alpha = v ? (0.1 + pct * 0.85).toFixed(2) : 0;
        const textColor = pct > 0.5 ? '#fff' : (v > 0 ? '#4338ca' : '#cbd5e1');
        return `<td class="py-1.5 px-1 text-center">
          <button onclick="jumpToTabWithFilter('${tab}','${kw}')"
            class="w-12 h-8 rounded-lg text-xs font-bold transition-transform hover:scale-110"
            style="background:rgba(99,102,241,${alpha});color:${textColor}"
            title="${v} articles">${v || ''}</button></td>`;
      }).join('')}
    </tr>`).join('')}</tbody>
  </table>`;
}

/* ── 3. Force Graph ── */

function renderForceGraph() {
  const el = document.getElementById('forceGraph');
  el.style.height = '480px'; el.innerHTML = '';
  const freq = {}, tabDom = {}, cooccur = {};
  NEWS_CATS.forEach(tab => {
    (toolsData[tab] || []).forEach(g => (g.articles || []).forEach(a => {
      const kws = titleKeywords(a.title);
      kws.forEach(kw => {
        freq[kw] = (freq[kw] || 0) + 1;
        if (!tabDom[kw]) tabDom[kw] = {};
        tabDom[kw][tab] = (tabDom[kw][tab] || 0) + 1;
      });
      for (let i = 0; i < kws.length; i++)
        for (let j = i + 1; j < kws.length; j++) {
          const key = [kws[i], kws[j]].sort().join('|');
          cooccur[key] = (cooccur[key] || 0) + 1;
        }
    }));
  });
  const topKws = Object.entries(freq).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 35).map(([k]) => k);
  const kwSet  = new Set(topKws);
  const nodes  = topKws.map(id => ({
    id, freq: freq[id],
    tab: Object.entries(tabDom[id]).sort((a, b) => b[1] - a[1])[0][0],
  }));
  const links  = Object.entries(cooccur)
    .filter(([key, c]) => { const [a, b] = key.split('|'); return kwSet.has(a) && kwSet.has(b) && c >= 2; })
    .map(([key, count]) => { const [source, target] = key.split('|'); return { source, target, count }; });

  const W = el.clientWidth || 700, H = 480;
  const svg = d3.select('#forceGraph').append('svg').attr('width', W).attr('height', H);

  const sim = d3.forceSimulation(nodes)
    .force('link',      d3.forceLink(links).id(d => d.id).distance(70))
    .force('charge',    d3.forceManyBody().strength(-180))
    .force('center',    d3.forceCenter(W / 2, H / 2))
    .force('collision', d3.forceCollide().radius(d => Math.sqrt(d.freq) * 7 + 8));

  const link = svg.append('g').selectAll('line').data(links).enter()
    .append('line').attr('stroke', '#e2e8f0').attr('stroke-width', d => Math.min(Math.sqrt(d.count), 4));

  const node = svg.append('g').selectAll('g').data(nodes).enter().append('g')
    .style('cursor', 'pointer')
    .call(d3.drag()
      .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag',  (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end',   (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
    )
    .on('click', (e, d) => jumpToTabWithFilter(d.tab, d.id));

  node.append('circle')
    .attr('r', d => Math.sqrt(d.freq) * 6 + 5)
    .attr('fill',         d => TAB_D3_COLORS[d.tab] + '22')
    .attr('stroke',       d => TAB_D3_COLORS[d.tab])
    .attr('stroke-width', 1.5);

  node.append('text')
    .text(d => d.id)
    .attr('text-anchor', 'middle').attr('dy', '0.35em')
    .attr('font-size',   d => Math.min(10 + d.freq * 0.5, 15) + 'px')
    .attr('font-weight', '600')
    .attr('fill',        d => TAB_D3_COLORS[d.tab]);

  node.append('title').text(d => `${d.id} · ${d.freq} articles · ${TAB_LABELS[d.tab]}`);

  sim.on('tick', () => {
    link.attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y);
    node.attr('transform', d =>
      `translate(${Math.max(20, Math.min(W - 20, d.x))},${Math.max(20, Math.min(H - 20, d.y))})`);
  });
}

/* ── 4. Source Bias Comparison ── */

function renderSourceBias() {
  const el = document.getElementById('sourceBias');
  const data = toolsData.biasStats || [];
  if (!data.length) {
    el.innerHTML = '<p class="text-slate-400 text-sm text-center py-8">No bias data cached yet — open the Bias panel on a few articles, then reload Tools.</p>';
    return;
  }
  const labels = ['Far Left', 'Left', 'Ctr-Left', 'Center', 'Ctr-Right', 'Right', 'Far Right'];
  const dotColor = s => s < -1.5 ? '#3b82f6' : s > 1.5 ? '#ef4444' : '#64748b';
  el.innerHTML = `
    <div class="mb-4">
      <div class="bias-bar w-full mb-1"></div>
      <div class="flex justify-between text-[0.65rem] text-slate-400 px-0.5">
        ${labels.map(l => `<span>${l}</span>`).join('')}
      </div>
    </div>
    <div class="space-y-2.5">
      ${data.map(d => {
        const pct = ((d.score + 3) / 6 * 100).toFixed(1);
        return `<div class="flex items-center gap-3">
          <span class="w-36 text-xs font-semibold text-slate-700 text-right shrink-0 truncate">${d.source}</span>
          <div class="flex-1 relative h-1 bg-slate-100 rounded-full">
            <div class="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white shadow"
                 style="left:calc(${pct}% - 6px);background:${dotColor(d.score)}"></div>
          </div>
          <span class="text-[0.65rem] font-semibold px-2 py-0.5 rounded-full border bg-slate-50 text-slate-600 border-slate-200 w-24 text-center shrink-0">${d.leaning}</span>
          <span class="text-xs text-slate-400 w-6 text-right shrink-0">${d.count}×</span>
        </div>`;
      }).join('')}
    </div>`;
}

/* ── 5. Named Entity Cloud ── */

function renderNamedEntityCloud() {
  const el = document.getElementById('entityCloud');
  const freq = {}, tabFreq = {};
  const re = /\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)\b/g;
  NEWS_CATS.forEach(tab => {
    (toolsData[tab] || []).forEach(g => (g.articles || []).forEach(a => {
      for (const m of (a.title || '').matchAll(re)) {
        const ent = m[1];
        if (ent.length < 4) continue;
        freq[ent] = (freq[ent] || 0) + 1;
        if (!tabFreq[ent]) tabFreq[ent] = {};
        tabFreq[ent][tab] = (tabFreq[ent][tab] || 0) + 1;
      }
    }));
  });
  const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 80);
  if (!top.length) {
    el.innerHTML = '<p class="text-slate-400 text-sm text-center py-8">No named entities found.</p>';
    return;
  }
  const max = top[0][1];
  el.innerHTML = top.map(([ent, count]) => {
    const size = (10 + (count / max) * 20).toFixed(1);
    const tab  = Object.entries(tabFreq[ent]).sort((a, b) => b[1] - a[1])[0][0];
    const color = TAB_COLORS[tab] || 'bg-slate-100 text-slate-700 border-slate-300';
    const filter = ent.split(' ')[0].toLowerCase().replace(/'/g, "\\'");
    return `<button onclick="jumpToTabWithFilter('${tab}','${filter}')"
      class="px-2.5 py-1 rounded-full border font-semibold ${color} hover:scale-110 hover:shadow-sm transition-all"
      title="${count} articles · ${TAB_LABELS[tab]}"
      style="font-size:${size}px">${ent}</button>`;
  }).join('');
}

/* ── 6. Feed Health Monitor ── */

function renderFeedHealth() {
  const el = document.getElementById('feedHealth');
  const data = toolsData.feedHealth || {};
  if (!Object.keys(data).length) {
    el.innerHTML = '<p class="text-slate-400 text-sm text-center py-8 col-span-3">Feed health data unavailable.</p>';
    return;
  }
  const statusCls = {
    fresh:       'bg-emerald-100 text-emerald-700 border-emerald-200',
    ok:          'bg-amber-100 text-amber-700 border-amber-200',
    stale:       'bg-orange-100 text-orange-700 border-orange-200',
    not_fetched: 'bg-slate-100 text-slate-400 border-slate-200',
  };
  const fmtAge = s => s === null ? 'never' : s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s/60)}m` : `${Math.floor(s/3600)}h`;
  el.innerHTML = Object.entries(data).map(([cat, feeds]) => `
    <div class="mb-4">
      <h4 class="text-[0.65rem] font-bold text-slate-500 uppercase tracking-wider mb-2">${TAB_LABELS[cat] || cat}</h4>
      <div class="space-y-1.5">
        ${feeds.map(f => `
          <div class="flex items-center gap-2">
            <span class="flex-1 text-xs text-slate-700 font-medium truncate">${f.source}</span>
            <span class="text-[0.65rem] font-semibold px-1.5 py-0.5 rounded-full border ${statusCls[f.status] || statusCls.not_fetched}">${f.status}</span>
            <span class="text-[0.65rem] text-slate-400 w-8 text-right">${fmtAge(f.age_seconds)}</span>
          </div>`).join('')}
      </div>
    </div>`).join('');
}

/* ── 8. System & Ollama Stats ── */

async function refreshSystemStats() {
  const icon = document.getElementById('statsRefreshIcon');
  if (icon) icon.classList.add('animate-spin');
  try {
    const res = await fetch('/api/system-stats');
    toolsData.systemStats = await res.json();
  } catch { toolsData.systemStats = null; }
  renderSystemStats();
  if (icon) icon.classList.remove('animate-spin');
}

function renderSystemStats() {
  const el = document.getElementById('systemStats');
  if (!el) return;
  const d = toolsData.systemStats;
  if (!d) {
    el.innerHTML = '<p class="text-slate-400 text-sm text-center py-8">Could not load system stats.</p>';
    return;
  }

  const bar = (pct, color) => `
    <div class="w-full bg-slate-100 rounded-full h-2 mt-1">
      <div class="h-2 rounded-full ${color} transition-all" style="width:${Math.min(pct,100)}%"></div>
    </div>`;

  const statCard = (label, value, sub = '') => `
    <div class="bg-slate-50 rounded-xl p-3 border border-slate-100">
      <div class="text-[0.65rem] font-bold text-slate-400 uppercase tracking-wider mb-1">${label}</div>
      <div class="text-lg font-extrabold text-slate-800 leading-tight">${value}</div>
      ${sub ? `<div class="text-xs text-slate-400 mt-0.5">${sub}</div>` : ''}
    </div>`;

  // Ollama section
  let ollamaHtml = '';
  if (d.ollama && d.ollama.length) {
    const m = d.ollama[0];
    const vramPct = d.system.ram_total_gb ? (m.vram_gb / d.system.ram_total_gb * 100) : 0;
    ollamaHtml = `
      <div class="mb-6">
        <h4 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Ollama — Loaded Model</h4>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
          ${statCard('Model', m.name.split(':')[0], m.name.split(':')[1] || '')}
          ${statCard('Parameters', m.parameter_size, m.quantization)}
          ${statCard('VRAM Used', m.vram_gb + ' GB', `of ${d.system.ram_total_gb} GB total`)}
          ${statCard('Context', m.context_length.toLocaleString() + ' tok', 'max context window')}
        </div>
        <div class="text-xs text-slate-500 mb-1">VRAM usage <span class="font-semibold text-slate-700">${m.vram_gb} GB</span></div>
        ${bar(vramPct, 'bg-violet-500')}
      </div>`;
  } else {
    ollamaHtml = `
      <div class="mb-6">
        <h4 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Ollama — Loaded Model</h4>
        <p class="text-sm text-slate-400 py-4 text-center">No model currently loaded — will load on first request.</p>
      </div>`;
  }

  // System resources
  const ramColor  = d.system.ram_pct > 85 ? 'bg-red-500' : d.system.ram_pct > 65 ? 'bg-amber-400' : 'bg-emerald-500';
  const cpuColor  = d.system.cpu_pct  > 85 ? 'bg-red-500' : d.system.cpu_pct  > 65 ? 'bg-amber-400' : 'bg-emerald-500';
  const systemHtml = `
    <div class="mb-6">
      <h4 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">System Resources</h4>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <div class="flex justify-between text-xs text-slate-500 mb-1">
            <span class="font-semibold">CPU Usage</span>
            <span class="font-bold text-slate-700">${d.system.cpu_pct}%</span>
          </div>
          ${bar(d.system.cpu_pct, cpuColor)}
        </div>
        <div>
          <div class="flex justify-between text-xs text-slate-500 mb-1">
            <span class="font-semibold">RAM Usage</span>
            <span class="font-bold text-slate-700">${d.system.ram_used_gb} / ${d.system.ram_total_gb} GB</span>
          </div>
          ${bar(d.system.ram_pct, ramColor)}
        </div>
      </div>
    </div>`;

  // Cache stats
  const totalCache = d.cache.ollama_entries + d.cache.feed_entries + d.cache.content_entries;
  const cacheHtml = `
    <div class="mb-6">
      <h4 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Redis Cache</h4>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        ${statCard('Ollama Cache', d.cache.ollama_entries + ' entries', '4-hour TTL')}
        ${statCard('Feed Cache', d.cache.feed_entries + ' entries', '24-hour TTL')}
        ${statCard('Content Cache', d.cache.content_entries + ' entries', '5-min TTL')}
        ${statCard('Redis Memory', d.cache.redis_mem_mb + ' MB', totalCache + ' total keys')}
      </div>
    </div>`;

  // Request counters
  const endpoints = ['topics', 'analyze', 'summarize', 'bias', 'credibility'];
  const counterRows = endpoints.map(ep => {
    const c = d.counters[ep] || { hits: 0, misses: 0 };
    const total = c.hits + c.misses;
    const hitPct = total ? Math.round(c.hits / total * 100) : 0;
    return `<tr class="border-t border-slate-100">
      <td class="py-2 pr-4 text-xs font-semibold text-slate-700 capitalize">${ep}</td>
      <td class="py-2 px-3 text-xs text-center font-bold text-emerald-600">${c.hits}</td>
      <td class="py-2 px-3 text-xs text-center font-bold text-amber-600">${c.misses}</td>
      <td class="py-2 pl-3 text-xs text-center font-bold text-slate-700">${total}</td>
      <td class="py-2 pl-3 text-xs text-center">
        <span class="px-2 py-0.5 rounded-full text-[0.65rem] font-bold ${hitPct >= 70 ? 'bg-emerald-50 text-emerald-700' : hitPct >= 40 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500'}">${hitPct}%</span>
      </td>
    </tr>`;
  }).join('');

  const countersHtml = `
    <div>
      <h4 class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
        Request Counters
        <span class="ml-2 text-slate-400 normal-case font-normal">${d.total_ollama_calls} total Ollama calls since last restart</span>
      </h4>
      <table class="w-full text-xs">
        <thead>
          <tr class="text-slate-400">
            <th class="text-left py-1 pr-4 font-semibold">Endpoint</th>
            <th class="py-1 px-3 font-semibold text-center">Cache Hits</th>
            <th class="py-1 px-3 font-semibold text-center">Misses</th>
            <th class="py-1 pl-3 font-semibold text-center">Total</th>
            <th class="py-1 pl-3 font-semibold text-center">Hit Rate</th>
          </tr>
        </thead>
        <tbody>${counterRows}</tbody>
      </table>
    </div>`;

  el.innerHTML = ollamaHtml + systemHtml + cacheHtml + countersHtml;
}

/* ── 7. Headline Comparison ── */

function renderHeadlineComparison() {
  const el = document.getElementById('headlineComp');
  const allArticles = [];
  NEWS_CATS.forEach(tab => {
    (toolsData[tab] || []).forEach(g => (g.articles || []).forEach(a => allArticles.push({ ...a, tab })));
  });
  const groups = jaccardGroup(allArticles);
  const multi  = groups.filter(g => new Set(g.map(a => a.source)).size >= 3).slice(0, 10);
  if (!multi.length) {
    el.innerHTML = '<p class="text-slate-400 text-sm col-span-2 text-center py-8">No stories covered by 3+ sources found — try refreshing feeds.</p>';
    return;
  }
  el.innerHTML = multi.map(group => {
    const tabs = [...new Set(group.map(a => a.tab))];
    return `<div class="bg-slate-50 rounded-xl border border-slate-200 p-4 hover:border-indigo-200 transition-colors">
      <div class="flex flex-wrap gap-1 mb-3">
        ${tabs.map(t => `<span class="text-[0.65rem] font-bold uppercase px-2 py-0.5 rounded-full border ${TAB_COLORS[t]}">${TAB_LABELS[t]}</span>`).join('')}
      </div>
      <div class="space-y-2">
        ${group.slice(0, 5).map(a => `
          <div class="flex items-start gap-2">
            <span class="text-[0.65rem] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 shrink-0 mt-0.5 whitespace-nowrap">${a.source}</span>
            <a href="${a.url}" target="_blank" rel="noopener"
               class="text-xs text-slate-700 hover:text-indigo-600 transition-colors leading-snug">${a.title}</a>
          </div>`).join('')}
      </div>
      ${group.length > 5 ? `<p class="text-xs text-slate-400 mt-2">+${group.length - 5} more sources</p>` : ''}
    </div>`;
  }).join('');
}
