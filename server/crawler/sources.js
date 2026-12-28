export const TARGET_STATES = [
  {
    slug: 'uttar-pradesh',
    name: 'Uttar Pradesh',
    aliases: ['up', 'u.p.', 'uttar pradesh'],
    parties: ['BJP', 'SP', 'BSP', 'INC', 'RLD', 'SBSP', 'AD(S)', 'AAP', 'AIMIM'],
    queries: [
      'Uttar Pradesh assembly election 2027 candidate list',
      'UP election 2027 BJP SP BSP Congress candidates announced',
      'UP assembly 2027 first list candidates'
    ]
  },
  {
    slug: 'punjab',
    name: 'Punjab',
    aliases: ['punjab', 'pb'],
    parties: ['AAP', 'INC', 'BJP', 'SAD', 'BSP'],
    queries: [
      'Punjab assembly election 2027 candidate list',
      'Punjab election 2027 AAP Congress BJP SAD candidates announced',
      'Punjab assembly 2027 first list candidates'
    ]
  },
  {
    slug: 'uttarakhand',
    name: 'Uttarakhand',
    aliases: ['uttarakhand', 'uk', 'uttaranchal'],
    parties: ['BJP', 'INC', 'AAP', 'UKD', 'BSP'],
    queries: [
      'Uttarakhand assembly election 2027 candidate list',
      'Uttarakhand election 2027 BJP Congress candidates announced'
    ]
  },
  {
    slug: 'manipur',
    name: 'Manipur',
    aliases: ['manipur', 'mn'],
    parties: ['BJP', 'INC', 'NPP', 'NPF', 'KPA', 'JD(U)'],
    queries: [
      'Manipur assembly election 2027 candidate list',
      'Manipur election 2027 BJP Congress NPP candidates announced'
    ]
  },
  {
    slug: 'goa',
    name: 'Goa',
    aliases: ['goa', 'ga'],
    parties: ['BJP', 'INC', 'AAP', 'MGP', 'GFP', 'RGP', 'AITC'],
    queries: [
      'Goa assembly election 2027 candidate list',
      'Goa election 2027 BJP Congress AAP candidates announced'
    ]
  }
];

export const RELEVANCE_KEYWORDS = [
  'candidate',
  'candidates',
  'list',
  'first list',
  'second list',
  'ticket',
  'tickets',
  'field',
  'fields',
  'fielded',
  'nominee',
  'nominees',
  'announced',
  'declares',
  'declared',
  'releases',
  'released',
  '2027',
  'assembly',
  'poll',
  'election'
];

export const PARTY_ALIASES = {
  'bharatiya janata party': 'BJP',
  'bhartiya janata party': 'BJP',
  'bjp': 'BJP',
  'indian national congress': 'INC',
  'congress': 'INC',
  'inc': 'INC',
  'samajwadi party': 'SP',
  'sp': 'SP',
  'bahujan samaj party': 'BSP',
  'bsp': 'BSP',
  'aam aadmi party': 'AAP',
  'aaap': 'AAP',
  'aap': 'AAP',
  'shiromani akali dal': 'SAD',
  'akali dal': 'SAD',
  'sad': 'SAD',
  'rashtriya lok dal': 'RLD',
  'rld': 'RLD',
  'suheldev bharatiya samaj party': 'SBSP',
  'sbsp': 'SBSP',
  'apna dal (soneylal)': 'AD(S)',
  'apna dal (s)': 'AD(S)',
  'apna dal': 'AD(S)',
  'ad(s)': 'AD(S)',
  'aimim': 'AIMIM',
  'maharashtrawadi gomantak party': 'MGP',
  'mgp': 'MGP',
  'goa forward party': 'GFP',
  'gfp': 'GFP',
  'revolutionary goans party': 'RGP',
  'rgp': 'RGP',
  'all india trinamool congress': 'AITC',
  'trinamool congress': 'AITC',
  'tmc': 'AITC',
  'aitc': 'AITC',
  'national people\'s party': 'NPP',
  'national peoples party': 'NPP',
  'npp': 'NPP',
  'naga people\'s front': 'NPF',
  'naga peoples front': 'NPF',
  'npf': 'NPF',
  'kuki people\'s alliance': 'KPA',
  'kpa': 'KPA',
  'janata dal (united)': 'JD(U)',
  'jd(u)': 'JD(U)',
  'jdu': 'JD(U)',
  'uttarakhand kranti dal': 'UKD',
  'ukd': 'UKD',
  'independent': 'IND',
  'ind': 'IND'
};

export function buildGoogleNewsRssUrl(query) {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

export function isRelevantHeadline(title = '', snippet = '', stateCfg = null) {
  const text = `${title} ${snippet}`.toLowerCase();
  if (stateCfg) {
    const matchesState = [stateCfg.name.toLowerCase(), ...(stateCfg.aliases || [])].some((alias) => {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
    });
    if (!matchesState) return false;
  }
  const hasElection =
    text.includes('2027') ||
    text.includes('assembly') ||
    text.includes('election') ||
    text.includes('poll');
  const hasCandidateSignal =
    text.includes('candidate') ||
    text.includes('first list') ||
    text.includes('second list') ||
    text.includes('third list') ||
    text.includes('fourth list') ||
    text.includes('fifth list') ||
    text.includes('ticket') ||
    text.includes('nominee') ||
    text.includes('fields ') ||
    text.includes('fielded') ||
    text.includes('names ') ||
    text.includes('releases list');
  return hasElection && hasCandidateSignal;
}
