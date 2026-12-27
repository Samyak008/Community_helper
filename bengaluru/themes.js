// Theme library: industry-standard palettes + topic presets (fonts, palette, background).
// Loaded before engine.js. Values were copied from the source packages on 2026-12-02:
//   Okabe-Ito .......... Okabe & Ito, "Color Universal Design" (2008); same values in colorblindr / khroma
//   IBM Carbon ......... @carbon/colors (npm) - gray, blue, cyan, teal, green, yellow, red, purple steps
//   Tableau 10 ......... d3-scale-chromatic schemeTableau10 (Maureen Stone, Tableau 2016)
//   ColorBrewer Dark2 .. d3-scale-chromatic schemeDark2 (Cynthia Brewer)
//   Tailwind CSS v3 .... tailwindcss/colors (npm) - slate, indigo, sky, amber, rose, violet
//   viridis / RdBu ..... d3-scale-chromatic interpolateViridis / schemeRdBu[7]
// Do not "eyeball" new values in: add them from a published source and note it here.
//
// Role names are semantic (one meaning per video):
//   g      accent: the main thing, done, valid        cyan   active: in focus, moving now
//   amber  pending: draft, before, a decision         coral  error: cost, missing, risk
//   violet spare: a fifth category
// The engine checks every role against the background (WCAG 2.x contrast) and against the
// other roles under simulated colour-vision deficiency, and derives text-safe variants.
// Role assignments were chosen by measuring the minimum OKLab distance between roles under protan/deutan/tritan
// simulation (scripts in tests/palette_cvd.py); see reference/themes-and-colour.md for the scores.
(() => {
  const PALETTES = {
    'okabe-ito': {
      source: 'Okabe & Ito 2008, Color Universal Design',
      cvdSafe: true,
      light: { g: '#0072B2', cyan: '#009E73', amber: '#E69F00', coral: '#D55E00', violet: '#CC79A7' },
      dark:  { g: '#56B4E9', cyan: '#009E73', amber: '#E69F00', coral: '#D55E00', violet: '#CC79A7' },
      extra: ['#F0E442', '#000000'],
    },
    'carbon': {
      source: 'IBM Carbon Design System, @carbon/colors',
      light: { g: '#0f62fe', cyan: '#007d79', amber: '#b28600', coral: '#da1e28', violet: '#9f1853' },   // blue60 teal60 yellow50 red60 magenta70
      dark:  { g: '#08bdba', cyan: '#be95ff', amber: '#f1c21b', coral: '#fa4d56', violet: '#ff832b' },   // teal40 purple40 yellow30 red50 orange40
      neutrals: {
        light: { bg: '#f4f4f4', card: '#ffffff', line: '#e0e0e0', ink: '#161616', ink2: '#525252', muted: '#6f6f6f' },
        dark:  { bg: '#161616', card: '#262626', line: '#393939', ink: '#f4f4f4', ink2: '#c6c6c6', muted: '#8d8d8d' },
      },
    },
    'carbon-status': {
      source: 'IBM Carbon support/status colours (error red, warning yellow, success green, info blue)',
      light: { g: '#198038', cyan: '#0f62fe', amber: '#b28600', coral: '#da1e28', violet: '#9f1853' },   // success/info/warning/error
      dark:  { g: '#42be65', cyan: '#78a9ff', amber: '#f1c21b', coral: '#fa4d56', violet: '#ff7eb6' },   // red vs green: always add icons
      neutrals: {
        light: { bg: '#f4f4f4', card: '#ffffff', line: '#e0e0e0', ink: '#161616', ink2: '#525252', muted: '#6f6f6f' },
        dark:  { bg: '#161616', card: '#262626', line: '#393939', ink: '#f4f4f4', ink2: '#c6c6c6', muted: '#8d8d8d' },
      },
    },
    'tableau10': {
      source: 'Tableau 10 (2016), d3-scale-chromatic schemeTableau10',
      light: { g: '#4e79a7', cyan: '#76b7b2', amber: '#f28e2c', coral: '#e15759', violet: '#edc949' },
      dark:  { g: '#76b7b2', cyan: '#af7aa1', amber: '#edc949', coral: '#e15759', violet: '#4e79a7' },
      note: 'Tableau 10 is not colour-blind safe; the theme report flags the closest pair',
      extra: ['#59a14f', '#9c755f', '#bab0ab'],
    },
    'tailwind': {
      source: 'Tailwind CSS v3 default colours (tailwindcss/colors)',
      light: { g: '#4f46e5', cyan: '#0f766e', amber: '#d97706', coral: '#e11d48', violet: '#0284c7' },   // indigo600 teal700 amber600 rose600 sky600
      dark:  { g: '#a78bfa', cyan: '#2dd4bf', amber: '#fbbf24', coral: '#f43f5e', violet: '#6366f1' },   // violet400 teal400 amber400 rose500 indigo500
      neutrals: {
        light: { bg: '#f8fafc', card: '#ffffff', line: '#cbd5e1', ink: '#0f172a', ink2: '#334155', muted: '#64748b' },
        dark:  { bg: '#020617', card: '#0f172a', line: '#334155', ink: '#f8fafc', ink2: '#cbd5e1', muted: '#94a3b8' },
      },
    },
    'carbon-paper': {
      source: 'IBM Carbon categorical roles (as carbon, light) on warm paper neutrals for editorial layouts',
      light: { g: '#0f62fe', cyan: '#007d79', amber: '#b28600', coral: '#da1e28', violet: '#9f1853' },
      dark:  { g: '#08bdba', cyan: '#be95ff', amber: '#f1c21b', coral: '#fa4d56', violet: '#ff832b' },
      neutrals: {
        light: { bg: '#faf7f2', card: '#ffffff', line: '#e3ddd3', ink: '#1f1b16', ink2: '#4a443b', muted: '#6e675c' },
      },
    },
    'colorbrewer-dark2': {
      source: 'ColorBrewer Dark2 (Cynthia Brewer), d3-scale-chromatic schemeDark2',
      light: { g: '#1b9e77', cyan: '#7570b3', amber: '#e6ab02', coral: '#d95f02', violet: '#666666' },
      dark:  { g: '#1b9e77', cyan: '#7570b3', amber: '#e6ab02', coral: '#d95f02', violet: '#666666' },
      neutrals: {
        light: { bg: '#faf7f2', card: '#ffffff', line: '#e3ddd3', ink: '#1f1b16', ink2: '#4a443b', muted: '#6e675c' },
      },
    },
  };
  // Ordered scales for data encodings (4D "w", heatmaps, gains/losses)
  const SCALES = {
    viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'],   // sequential, CVD-safe
    rdbu: ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac'],  // diverging
  };

  // Font roles: display (titles, panel heads), body (sentences), mono (labels, code, numbers).
  // Every family below is bundled in assets/fonts (OFL-1.1). No network fonts.
  const FONTS = {
    'space-grotesk': 'Space Grotesk', 'dm-sans': 'DM Sans', 'jetbrains-mono': 'JetBrains Mono', 'inter': 'Inter',
    'ibm-plex-sans': 'IBM Plex Sans', 'ibm-plex-mono': 'IBM Plex Mono', 'source-serif-4': 'Source Serif 4',
    'source-sans-3': 'Source Sans 3', 'manrope': 'Manrope', 'sora': 'Sora', 'fira-code': 'Fira Code', 'outfit': 'Outfit',
    'lexend': 'Lexend', 'atkinson-hyperlegible': 'Atkinson Hyperlegible', 'fraunces': 'Fraunces',
    'noto-sans-devanagari': 'Noto Sans Devanagari', 'noto-sans-telugu': 'Noto Sans Telugu',
  };
  // Script fallbacks appended to every font role: Hindi/Marathi (Devanagari) and Telugu text renders with Noto,
  // Latin text keeps the preset font. Add Noto families here for more scripts.
  const SCRIPT_FALLBACKS = ['Noto Sans Devanagari', 'Noto Sans Telugu'];

  // Topic presets. scripts/pick_theme.py scores a topic against `keywords`; the agent may override.
  // palette: one id, or { dark, light } when the best colour-blind-safe palette differs by background
  // (measured: Okabe-Ito is excellent on dark but loses separation once darkened for light backgrounds).
  const PRESETS = {
    'ai-ml': {
      label: 'AI / machine learning', base: 'dark', palette: 'tailwind',
      fonts: { display: 'space-grotesk', body: 'dm-sans', mono: 'jetbrains-mono' },
      background: { style: 'grid', glow: 'top-right' },
      keywords: ['llm', 'gpt', 'claude', 'transformer', 'attention', 'neural', 'model', 'fine-tun', 'lora', 'rag', 'embedding', 'agent', 'prompt', 'token', 'inference', 'training', 'diffusion', 'ai ', 'machine learning', 'deep learning', 'langchain', 'langgraph', 'vector'],
    },
    'infra-cloud': {
      label: 'Infrastructure / cloud / hardware', base: 'dark', palette: 'carbon',
      fonts: { display: 'ibm-plex-sans', body: 'ibm-plex-sans', mono: 'ibm-plex-mono' },
      background: { style: 'blueprint', glow: 'top-left' },
      keywords: ['kubernetes', 'docker', 'cloud', 'aws', 'azure', 'gcp', 'server', 'network', 'latency', 'cache', 'cpu', 'gpu', 'chip', 'memory', 'database', 'distributed', 'devops', 'ci/cd', 'pipeline', 'load balanc', 'cdn', 'storage', 'kafka', 'linux'],
    },
    'security': {
      label: 'Security', base: 'dark', palette: 'carbon',
      fonts: { display: 'sora', body: 'inter', mono: 'fira-code' },
      background: { style: 'grid', glow: 'top-left' },
      keywords: ['security', 'attack', 'threat', 'auth', 'oauth', 'mfa', 'encryption', 'vulnerab', 'exploit', 'phishing', 'zero trust', 'firewall', 'ransomware', 'incident', 'soc ', 'siem', 'injection', 'malware', 'tls', 'certificate'],
    },
    'data-analytics': {
      label: 'Data / analytics', base: 'light', palette: { dark: 'carbon', light: 'carbon' },   // tableau10 is opt-in (not CVD-safe)
      fonts: { display: 'inter', body: 'inter', mono: 'jetbrains-mono' },
      background: { style: 'grid', glow: 'top-right' },
      keywords: ['data', 'analytics', 'dashboard', 'sql', 'query', 'warehouse', 'etl', 'bi ', 'metric', 'kpi', 'statistic', 'regression', 'chart', 'forecast', 'a/b test', 'cohort', 'funnel', 'pandas', 'spark'],
    },
    'finance-business': {
      label: 'Finance / business', base: 'light', palette: { dark: 'okabe-ito', light: 'carbon' },
      fonts: { display: 'source-serif-4', body: 'inter', mono: 'ibm-plex-mono' },
      background: { style: 'lines', glow: 'none', angle: 0, gap: 28 },
      keywords: ['finance', 'revenue', 'profit', 'market', 'stock', 'invest', 'budget', 'cost', 'pricing', 'economy', 'inflation', 'interest rate', 'valuation', 'startup', 'funding', 'strategy', 'roi', 'cash flow', 'accounting'],
    },
    'science-health': {
      label: 'Science / health', base: 'light', palette: { dark: 'okabe-ito', light: 'carbon' },
      fonts: { display: 'manrope', body: 'source-sans-3', mono: 'ibm-plex-mono' },
      background: { style: 'dots', glow: 'top-left' },
      keywords: ['biology', 'cell', 'dna', 'protein', 'medicine', 'health', 'disease', 'vaccine', 'climate', 'physics', 'chemistry', 'molecule', 'quantum', 'brain', 'neuron', 'ecology', 'energy', 'carbon'],
    },
    'marketing-product': {
      label: 'Marketing / product', base: 'light', palette: 'tailwind',
      fonts: { display: 'outfit', body: 'inter', mono: 'jetbrains-mono' },
      background: { style: 'gradient', glow: 'top-right', angle: 160 },
      keywords: ['marketing', 'campaign', 'email', 'crm', 'journey', 'customer', 'growth', 'conversion', 'seo', 'brand', 'product', 'launch', 'engagement', 'segment', 'salesforce', 'marketing cloud', 'sfmc', 'retention', 'onboarding'],
    },
    'education-general': {
      label: 'Education / general (default)', base: 'light', palette: { dark: 'okabe-ito', light: 'tailwind' },
      fonts: { display: 'lexend', body: 'atkinson-hyperlegible', mono: 'jetbrains-mono' },
      background: { style: 'dots', glow: 'top-right' },
      keywords: ['learn', 'beginner', 'explain', 'how to', 'basics', 'introduction', 'course', 'lesson', 'study', 'guide', 'tips'],
    },
    'editorial-story': {
      label: 'Editorial / history / story', base: 'light', palette: { dark: 'okabe-ito', light: 'carbon-paper' },
      fonts: { display: 'fraunces', body: 'source-serif-4', mono: 'ibm-plex-mono' },
      background: { style: 'plain', glow: 'none' },
      keywords: ['history', 'story', 'timeline', 'culture', 'biography', 'era', 'evolution of', 'origin', 'war', 'century', 'journey of', 'book', 'philosophy'],
    },
    'math-geometry': {
      label: 'Math / geometry / higher dimensions', base: 'dark', palette: { dark: 'okabe-ito', light: 'carbon' },
      fonts: { display: 'ibm-plex-sans', body: 'inter', mono: 'jetbrains-mono' },
      background: { style: 'blueprint', glow: 'center' },
      keywords: ['math', 'geometry', 'tesseract', '4d', 'dimension', 'vector space', 'linear algebra', 'matrix', 'tensor', 'topology', 'manifold', 'projection', 'rotation', 'calculus', 'hypercube'],
    },
  };

  window.EXPLAINER_THEMES = { PALETTES, SCALES, FONTS, PRESETS, SCRIPT_FALLBACKS, DEFAULT_PRESET: 'education-general' };
})();
