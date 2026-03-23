const TAB_META = {
  tech: 'Today in Tech', us: 'US News', world: 'World News', finance: 'Financial News',
  entertainment: 'Entertainment', science: 'Science', pakistan: 'Pakistan News',
  iran: 'Iran News', russia: 'Russia News', china: 'China News', tools: 'News Intelligence',
};

const SOURCE_STYLES = {
  'TechCrunch':     'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'The Verge':      'bg-violet-50  text-violet-700  border border-violet-200',
  'Ars Technica':   'bg-rose-50    text-rose-700    border border-rose-200',
  'MIT Tech Review':'bg-slate-100  text-slate-700   border border-slate-300',
  'Engadget':       'bg-sky-50     text-sky-700     border border-sky-200',
  'NPR':            'bg-blue-50    text-blue-700    border border-blue-200',
  'Washington Post':'bg-amber-50   text-amber-700   border border-amber-200',
  'NBC News':       'bg-indigo-50  text-indigo-700  border border-indigo-200',
  'CBS News':       'bg-cyan-50    text-cyan-700    border border-cyan-200',
  'The Hill':       'bg-teal-50    text-teal-700    border border-teal-200',
  'BBC World':      'bg-red-50     text-red-700     border border-red-200',
  'Reuters':        'bg-orange-50  text-orange-700  border border-orange-200',
  'Al Jazeera':     'bg-yellow-50  text-yellow-700  border border-yellow-200',
  'The Guardian':   'bg-lime-50    text-lime-700    border border-lime-200',
  'France 24':      'bg-pink-50    text-pink-700    border border-pink-200',
  'Forbes':               'bg-pink-50    text-pink-800    border border-pink-200',
  'Dawn':                    'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'The News International':  'bg-sky-50     text-sky-700     border border-sky-200',
  'Express Tribune':         'bg-indigo-50  text-indigo-700  border border-indigo-200',
  'Geo News':                'bg-blue-50    text-blue-700    border border-blue-200',
  'ARY News':                'bg-red-50     text-red-700     border border-red-200',
  'NASA':                 'bg-blue-50    text-blue-800    border border-blue-200',
  'Scientific American':  'bg-cyan-50    text-cyan-700    border border-cyan-200',
  'Phys.org':             'bg-teal-50    text-teal-700    border border-teal-200',
  'Science Daily':        'bg-indigo-50  text-indigo-700  border border-indigo-200',
  'EurekAlert':           'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'Variety':              'bg-purple-50  text-purple-700  border border-purple-200',
  'Hollywood Reporter':   'bg-rose-50    text-rose-700    border border-rose-200',
  'Deadline':             'bg-red-50     text-red-700     border border-red-200',
  'Rolling Stone':        'bg-yellow-50  text-yellow-700  border border-yellow-200',
  'IndieWire':            'bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200',
  'CNBC':           'bg-blue-50    text-blue-700    border border-blue-200',
  'Reuters Biz':    'bg-orange-50  text-orange-700  border border-orange-200',
  'Yahoo Finance':  'bg-violet-50  text-violet-700  border border-violet-200',
  'Bloomberg Mkts': 'bg-red-50     text-red-700     border border-red-200',
  // Iran
  'Iran International': 'bg-green-50   text-green-700   border border-green-200',
  'Tehran Times':       'bg-emerald-50 text-emerald-800 border border-emerald-200',
  'IRNA':               'bg-teal-50    text-teal-700    border border-teal-200',
  'BBC Persian':        'bg-red-50     text-red-700     border border-red-200',
  'Radio Farda':        'bg-orange-50  text-orange-700  border border-orange-200',
  // China
  'SCMP':           'bg-red-50     text-red-700     border border-red-200',
  'HKFP':           'bg-orange-50  text-orange-700  border border-orange-200',
  'Xinhua':         'bg-slate-100  text-slate-700   border border-slate-300',
  'Global Times':   'bg-rose-50    text-rose-700    border border-rose-200',
  "People's Daily": 'bg-yellow-50  text-yellow-800  border border-yellow-200',
  // Russia
  'Meduza':        'bg-violet-50  text-violet-700  border border-violet-200',
  'Moscow Times':  'bg-blue-50    text-blue-700    border border-blue-200',
  'TASS':          'bg-slate-100  text-slate-700   border border-slate-300',
  'Russia Beyond': 'bg-sky-50     text-sky-700     border border-sky-200',
  'Meduza RU':     'bg-purple-50  text-purple-700  border border-purple-200',
};
const DEFAULT_BADGE = 'bg-slate-100 text-slate-700 border border-slate-300';

const TAG_COLORS = [
  'bg-blue-50   text-blue-700   border border-blue-200',
  'bg-violet-50 text-violet-700 border border-violet-200',
  'bg-teal-50   text-teal-700   border border-teal-200',
  'bg-rose-50   text-rose-700   border border-rose-200',
  'bg-amber-50  text-amber-700  border border-amber-200',
];

const LEANING_POS = {
  'far left': 3, 'left': 16, 'center-left': 32,
  'center': 50,
  'center-right': 68, 'right': 84, 'far right': 97,
};
const LEANING_LABEL_COLOR = {
  'far left': 'text-violet-600', 'left': 'text-blue-600', 'center-left': 'text-sky-600',
  'center': 'text-slate-600',
  'center-right': 'text-amber-600', 'right': 'text-orange-600', 'far right': 'text-red-600',
};
const TONE_STYLE = {
  'neutral':          'bg-emerald-50 text-emerald-700 border border-emerald-200',
  'slightly charged': 'bg-amber-50   text-amber-700   border border-amber-200',
  'highly charged':   'bg-red-50     text-red-700     border border-red-200',
};

const SCORE_COLOR = (s) => {
  if (s >= 8) return { bar: 'bg-emerald-500', text: 'text-emerald-600', verdict: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  if (s >= 6) return { bar: 'bg-lime-500',    text: 'text-lime-600',    verdict: 'bg-lime-50    text-lime-700    border border-lime-200'    };
  if (s >= 4) return { bar: 'bg-amber-400',   text: 'text-amber-600',   verdict: 'bg-amber-50   text-amber-700   border border-amber-200'   };
  return              { bar: 'bg-red-500',     text: 'text-red-600',     verdict: 'bg-red-50     text-red-700     border border-red-200'     };
};

let activeTab = 'tech';
let currentGroups = [];
let activeAnalysis = 0;
const MAX_CONCURRENT = 2;
const analysisQueue = [];
let activeTagFilter = null;
