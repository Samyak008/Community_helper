// Explainer engine: shell layout, theme, timing, and drawing helpers. Do not edit per project.
//
// story.js calls ONE of:
//   Explainer.start({ config, setup, draw, backdrop, loop, fps, speed, dim })          one story (short GIF/MP4)
//   Explainer.start({ config, scenes: [{ name, dim, dur, setup, draw, title?, tagline? }] })   long video / mixed 2D+3D+4D
//     config.theme: { preset, base, palette, accent, fonts, colors }  (presets/palettes live in themes.js)
//     config   : shell text + layout + theme + background + transition (see reference/design.md)
//     setup(S) : optional, called once with the stage size S = { w, h, canvas, format, platform }
//                after layout; compute your positions here (per format).
//     draw(t,S): returns the stage SVG string at story time t (seconds). Pure function of t.
//     backdrop(t, W, H): optional animated full-canvas SVG layer behind everything.
//
// Colours: read C.* inside functions (the theme is applied in start(), after story.js loads).
(() => {
  const P = new URLSearchParams(location.search);
  const PLATFORM = P.get('platform') || 'linkedin';
  // formats: portrait 1080x1350 | square 1080x1080 | story 1080x1920 | landscape 1600x900
  const SIZES = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920], landscape: [1600, 900] };
  let WRAP_TITLE = false;
  const FORMAT = SIZES[P.get('format')] ? P.get('format') : ({ medium: 'landscape', youtube: 'landscape', generic: 'landscape', tiktok: 'story' })[PLATFORM] || 'portrait';

  // ---------- colour maths ----------
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  // returns HEX so mix() calls can be nested
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], cl(k))).toString(16).padStart(2, '0')).join(''); };
  const tint = (h, a) => `rgba(${rgb(h).join(',')},${cl(a).toFixed(3)})`;

  // ---------- colour science: WCAG 2.x contrast, OKLab (Ottosson 2020), CVD simulation (Machado et al. 2009) ----------
  const srgbToLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const linToSrgb = v => { v = cl(v); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); };
  const hex = a => '#' + a.map(v => cl(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const isHex = h => typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h);
  const lum = h => { const [r, g, b] = rgb(h).map(srgbToLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const linToOklab = ([r, g, b]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
      s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  };
  const oklabToLin = ([L, A, B]) => {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.2914855480 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  };
  const toOklab = h => linToOklab(rgb(h).map(srgbToLin));
  const fromOklab = lab => hex(oklabToLin(lab).map(linToSrgb));
  const dE = (a, b) => { const x = toOklab(a), y = toOklab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  // Machado, Oliveira & Fernandes (2009), severity 1.0 (dichromacy), applied in linear RGB
  const CVD = {
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
  };
  const simulate = (h, M) => { const v = rgb(h).map(srgbToLin); return hex(M.map(r => linToSrgb(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]))); };
  // Push a colour's OKLab lightness (hue kept, chroma eased) until it reaches `target` contrast against every surface.
  function ensureContrast(h, against, target, dir) {
    const worst = c => Math.min(...against.map(b => contrast(c, b)));
    if (worst(h) >= target) return h;
    const lab = toOklab(h); let best = h;
    for (let i = 1; i <= 80; i++) {
      const L = cl(lab[0] + dir * i * 0.0125), k = 1 - 0.45 * (i / 80);
      best = fromOklab([L, lab[1] * k, lab[2] * k]);
      if (worst(best) >= target) return best;
    }
    return best;
  }

  // ---------- theme: preset (topic) -> palette (industry standard) + fonts + background, then an accessibility pass ----------
  // Semantic roles (keep one meaning per video):
  //   g / gl  accent (done, valid, the main thing)   cyan   active / in focus / moving now
  //   amber   pending / draft / before               coral  error / cost / missing
  //   violet  a fifth role if the topic needs it
  const C = {};
  const F = { display: 'Space Grotesk', body: 'DM Sans', mono: 'JetBrains Mono' };
  const TEXT_SAFE = {};           // role hex -> text-safe hex (T() swaps automatically)
  let THEME_REPORT = null, PRESET_BG = null, LIB = null;
  const ROLE_KEYS = ['g', 'cyan', 'amber', 'coral', 'violet'];
  function makeTheme(spec = {}) {
    LIB = window.EXPLAINER_THEMES || { PALETTES: {}, PRESETS: {}, FONTS: {}, SCALES: {} };
    const presetId = P.get('preset') || spec.preset || null;
    const preset = (presetId && LIB.PRESETS[presetId]) || null;
    const base = P.get('theme') || spec.base || (preset && preset.base) || 'dark', dark = base !== 'light';
    const palSpec = spec.palette || (preset && preset.palette) || (spec.accent ? null : 'okabe-ito');
    const palId = palSpec && typeof palSpec === 'object' ? (palSpec[base] || palSpec.light || palSpec.dark) : palSpec;
    const pal = palId ? LIB.PALETTES[palId] : null;
    const roles = { ...((pal && (pal[base] || pal.light)) || {}) };
    if (spec.accent) roles.g = spec.accent;
    const a = roles.g || '#76b900', n = (hx, k) => mix(hx, a, k);
    const derived = dark
      ? { bg: n('#0a0b0d', .05), card: n('#14161a', .06), line: n('#2b2f36', .14), ink: n('#f2f4f7', .03), ink2: n('#bcc2cc', .08), muted: n('#7d8592', .1) }
      : { bg: n('#f6f7f9', .035), card: '#ffffff', line: n('#d5d9e0', .12), ink: n('#12151a', .05), ink2: n('#3f4651', .06), muted: n('#6c7480', .06) };
    const neutral = { ...derived, ...((pal && pal.neutrals && pal.neutrals[base]) || {}) };
    const fallback = dark ? { amber: '#f2b544', coral: '#ff6b5a', cyan: '#5cc8ff', violet: '#b48cff' } : { amber: '#c27c00', coral: '#d6402f', cyan: '#0f7fc4', violet: '#7a4fd6' };
    const T0 = { ...neutral, g: a, ...fallback, ...roles, ...(spec.colors || {}) };
    const dir = dark ? 1 : -1, surfaces = [T0.bg, T0.card];
    const report = { preset: presetId, presetLabel: preset ? preset.label : null, palette: palId || 'custom', base,
      source: pal ? pal.source : 'custom accent ' + a, roles: {}, neutrals: {}, cvd: {}, warnings: [] };
    for (const [k, target] of [['ink', 7], ['ink2', 4.5], ['muted', 4.5]]) {
      const before = T0[k]; T0[k] = ensureContrast(before, surfaces, target, dir);
      report.neutrals[k] = { hex: T0[k], contrast: +Math.min(...surfaces.map(x => contrast(T0[k], x))).toFixed(2), ...(before !== T0[k] ? { adjustedFrom: before } : {}) };
    }
    for (const k of ROLE_KEYS) {
      const before = T0[k];
      T0[k] = ensureContrast(before, surfaces, 3, dir);              // WCAG 1.4.11 non-text contrast 3:1 (marks, lines, fills)
      const text = ensureContrast(T0[k], surfaces, 4.5, dir);        // WCAG 1.4.3 text contrast 4.5:1 (labels in that colour)
      report.roles[k] = { hex: T0[k], contrast: +Math.min(...surfaces.map(x => contrast(T0[k], x))).toFixed(2), text,
        ...(before.toLowerCase() !== T0[k].toLowerCase() ? { adjustedFrom: before } : {}) };
      if (before.toLowerCase() !== T0[k].toLowerCase()) report.warnings.push(`role ${k} ${before} was below 3:1 on the background; lightness adjusted to ${T0[k]} (hue kept)`);
    }
    T0.gl = ensureContrast(dark ? mix(T0.g, '#ffffff', .28) : mix(T0.g, '#000000', .18), surfaces, 4.5, dir);
    for (const k of Object.keys(TEXT_SAFE)) delete TEXT_SAFE[k];
    for (const k of ROLE_KEYS) TEXT_SAFE[T0[k].toLowerCase()] = report.roles[k].text;
    for (const [name, M] of Object.entries(CVD)) {
      let min = 9, pair = null;
      for (let i = 0; i < ROLE_KEYS.length; i++) for (let j = i + 1; j < ROLE_KEYS.length; j++) {
        const d = dE(simulate(T0[ROLE_KEYS[i]], M), simulate(T0[ROLE_KEYS[j]], M));
        if (d < min) { min = d; pair = [ROLE_KEYS[i], ROLE_KEYS[j]]; }
      }
      report.cvd[name] = { minDeltaE: +min.toFixed(3), closestPair: pair };
      if (min < 0.05) report.warnings.push(`${name}: roles ${pair.join(' & ')} look alike (OKLab dE ${min.toFixed(3)} < 0.05). Do not use both in one picture without labels or shape differences.`);
    }
    const fid = { ...((preset && preset.fonts) || {}), ...(spec.fonts || {}) }, fam = id => (LIB.FONTS && LIB.FONTS[id]) || id;
    F.display = fid.display ? fam(fid.display) : 'Space Grotesk';
    F.body = fid.body ? fam(fid.body) : 'DM Sans';
    F.mono = fid.mono ? fam(fid.mono) : 'JetBrains Mono';
    report.fonts = { ...F };
    T0.code = mix(T0.bg, T0.card, .5); T0.bad = dark ? mix(T0.bg, T0.coral, .12) : mix(T0.bg, T0.coral, .08);
    T0.grid = rgb(dark ? mix('#bfc6d1', a, .35) : mix('#2a3140', a, .3)).join(', ');
    T0.soft = tint(T0.ink, dark ? .16 : .14);
    T0.glowRgb = rgb(a).join(', ');
    T0.dark = dark;
    T0.vignette = dark ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,0)';
    T0.glow = dark ? '.16' : '.14';
    T0.accent = T0.g; T0.active = T0.cyan; T0.pending = T0.amber; T0.error = T0.coral; T0.spare = T0.violet;
    THEME_REPORT = report; PRESET_BG = preset ? preset.background : null;
    for (const k of Object.keys(C)) delete C[k];
    Object.assign(C, T0);
  }
  makeTheme();
  // sequential / diverging scales (viridis, rdbu ...) sampled at k in 0..1
  const scaleColor = (name, k) => {
    const st = (LIB && LIB.SCALES && LIB.SCALES[name]) || ['#440154', '#21918c', '#fde725'];
    const x = cl(k) * (st.length - 1), i = Math.min(st.length - 2, Math.floor(x));
    return mix(st[i], st[i + 1], x - i);
  };
  // ink colour that reads on top of a filled shape (white or near-black, whichever has more contrast)
  const onColor = fill => (contrast('#ffffff', fill) >= contrast('#000000', fill) ? '#ffffff' : '#000000');
  // sequential scale clipped to the part that stays visible on this background (viridis' darkest end vanishes on dark, its yellow on light)
  const seqColor = (k, name = 'viridis') => scaleColor(name, C.dark ? lerp(0.22, 1, cl(k)) : lerp(0, 0.82, cl(k)));

  // ---------- timing ----------
  // TEMPO (render.py --tempo, ?tempo=, or start({ tempo })) makes every timed motion faster without changing
  // the video length: a window a→b becomes a→a+(b-a)/TEMPO, so things start on the same beat, finish sooner, hold longer.
  let TEMPO = 1;
  const linR = (a, b, t) => cl((t - a) / (b - a));                                  // raw (engine internals, progress values)
  const smR = (a, b, t) => { const x = linR(a, b, t); return x * x * (3 - 2 * x); };
  const lin = (a, b, t) => (TEMPO === 1 ? linR(a, b, t) : linR(a, a + (b - a) / TEMPO, t));   // 0→1 linearly
  const sm = (a, b, t) => { const x = lin(a, b, t); return x * x * (3 - 2 * x); };  // eased 0→1
  const win = (a, b, t, e = 0.15) => sm(a, a + e, t) - sm(b - e, b, t);             // in at a, out at b
  const pulse = (t, speed = 6) => 0.5 + 0.5 * Math.sin(t * speed * TEMPO);

  // ---------- SVG primitives ----------
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // font roles from the theme: display (titles, heads), body (sentences), mono (labels, code, numbers).
  // SG/DM/MO keep their old names for compatibility; they now follow the preset's fonts.
  const stack = fam => [fam, ...((window.EXPLAINER_THEMES && window.EXPLAINER_THEMES.SCRIPT_FALLBACKS) || [])].map(f => `'${f}'`).join(', ') + ', sans-serif';
  const SG = (w, s) => `font:${w} ${s}px ${stack(F.display)}`, DM = (w, s) => `font:${w} ${s}px ${stack(F.body)}`, MO = (w, s) => `font:${w} ${s}px ${stack(F.mono)}`;
  const FD = SG, FB = DM, FM = MO;
  // T: SVG text. A role colour is swapped for its text-safe variant (>= 4.5:1). `under` = the fill the text sits on,
  // when it is not the page/card (used by the frame audit for contrast).
  const T = (x, y, s, style, fill, anchor = 'start', op = 1, under = '') => {
    const f = TEXT_SAFE[String(fill).toLowerCase()] || fill;
    return `<text x="${x}" y="${y}" style="${style}" fill="${f}" text-anchor="${anchor}" opacity="${op}"${under ? ` data-under="${under}"` : ''} xml:space="preserve">${esc(s)}</text>`;
  };
  // split a sentence into lines of at most `max` characters (SVG text does not wrap)
  const wrap = (str, max) => { const out = []; let line = ''; for (const w of String(str).split(/\s+/)) { if ((line + ' ' + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; };
  const R = (x, y, w, h, r, fill, stroke, sw = 1.5, extra = '') =>
    `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
  const G = (op, body, tf = '') => op <= 0.001 ? '' : `<g opacity="${cl(op).toFixed(3)}" ${tf ? `transform="${tf}"` : ''}>${body}</g>`;
  const L = (x1, y1, x2, y2, col, sw = 1.5, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${sw}" ${extra}/>`;
  const DASH = 'stroke-dasharray="3 3"';
  const arrow = (x1, y, x2, col) => L(x1, y, x2 - 6, y, col, 1.6) + `<path d="M${x2} ${y}l-7 -4v8z" fill="${col}"/>`;
  const pop = (a, t, cx, cy, body, dur = 0.3) => G(sm(a, a + dur, t), body, `translate(${cx} ${cy}) scale(${0.86 + 0.14 * sm(a, a + dur + 0.05, t)}) translate(${-cx} ${-cy})`);
  const typed = (lines, a, b, t) => { let n = Math.floor(lin(a, b, t) * lines.join('').length); return lines.map(l => { const p = l.slice(0, Math.max(0, n)); n -= l.length; return p; }); };
  const count = (to, a, b, t, digits = 0, from = 0) => lerp(from, to, sm(a, b, t)).toFixed(digits);
  const rnd = (a, b, c = 0) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
  const pill = (x, y, w, txt, col, op = 1) => G(op, R(x, y, w, 28, 14, tint(col, 0.12), col, 1.3) + T(x + w / 2, y + 19, txt, MO(600, 12.5), col, 'middle'));
  const colHead = (x, n, title, sub, color) => `<circle cx="${x + 13}" cy="13" r="13" fill="${color || C.g}"/>` + T(x + 13, 18.5, n, SG(700, 15), C.bg, 'middle') +
    T(x + 36, 19, title, SG(700, 16.5) + ';letter-spacing:1.2px', C.ink) + T(x + 36, 40, sub, DM(400, 13.5), C.muted);
  const card = (x, y, w, h, label, right = '') => R(x, y, w, h, 14, C.card, C.line) + T(x + 14, y + 25, label, MO(600, 11.5), C.muted) + (right ? T(x + w - 14, y + 25, right, DM(500, 12), C.muted, 'end') : '');
  const growArrow = (p, q, a, b, t, col, sw = 2.2, extra = '') => {
    const k = sm(a, b, t); if (!k) return '';
    const ex = lerp(p.x, q.x, k), ey = lerp(p.y, q.y, k), ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
    return L(p.x, p.y, ex, ey, col, sw, extra) + (k > 0.95 ? `<path d="M0 0l-8 -4.5v9z" fill="${col}" transform="translate(${q.x} ${q.y}) rotate(${ang})"/>` : '');
  };

  // ---------- graph toolkit: nodes, curved edges, travelling tokens ----------
  // node: { x, y (centre), w, h, shape: 'rect'|'pill'|'diamond'|'circle' }
  const anchor = (n, side, off = 0) => ({
    top: { x: n.x + off, y: n.y - n.h / 2 }, bottom: { x: n.x + off, y: n.y + n.h / 2 },
    left: { x: n.x - n.w / 2, y: n.y + off }, right: { x: n.x + n.w / 2, y: n.y + off },
  })[side];
  function shape(n, fill, stroke, sw = 2) {
    const x = n.x - n.w / 2, y = n.y - n.h / 2;
    if (n.shape === 'diamond') return `<path d="M${n.x} ${y}L${n.x + n.w / 2} ${n.y}L${n.x} ${y + n.h}L${x} ${n.y}Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    if (n.shape === 'circle') return `<ellipse cx="${n.x}" cy="${n.y}" rx="${n.w / 2}" ry="${n.h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
    return R(x, y, n.w, n.h, n.shape === 'pill' ? n.h / 2 : (n.r ?? 12), fill, stroke, sw);
  }
  // nodeBox: draws a node with label/sub; o = { fill, stroke, sw, ink, glow (0-1), labelSize }
  function nodeBox(n, o = {}) {
    const stroke = o.stroke || C.line, glow = o.glow || 0;
    let s = '';
    if (glow > 0.01) s += G(glow, shape({ ...n, w: n.w + 12, h: n.h + 12, r: (n.r ?? 12) + 5 }, tint(stroke, 0.12), tint(stroke, 0.4), 5));
    s += shape(n, o.fill || C.card, stroke, o.sw || 2);
    const ls = o.labelSize || 16, hasSub = !!n.sub;
    s += T(n.x, n.y + (hasSub ? -2 : ls * 0.35), n.label || '', SG(700, ls), o.ink || C.ink, 'middle');
    if (hasSub) s += T(n.x, n.y + 16, n.sub, MO(500, o.subSize || 11), o.subInk || C.muted, 'middle');
    return s;
  }
  // edge geometry between two points. opt.bend: perpendicular bulge in px (0 = straight;
  // + bends left of travel direction). opt.via: [{x,y}] waypoints -> smooth path through them.
  // opt.c1/c2: explicit cubic control points. Returns { pts, len, d, at(u) -> {x,y,ang}, slice(k) -> d }.
  function edge(p, q, opt = {}) {
    let c1, c2;
    if (opt.c1) { c1 = opt.c1; c2 = opt.c2 || opt.c1; }
    else {
      const dx = q.x - p.x, dy = q.y - p.y, b = opt.bend || 0, len = Math.hypot(dx, dy) || 1, nx = -dy / len * b, ny = dx / len * b;
      c1 = { x: p.x + dx / 3 + nx, y: p.y + dy / 3 + ny }; c2 = { x: p.x + 2 * dx / 3 + nx, y: p.y + 2 * dy / 3 + ny };
    }
    const segs = opt.via ? [p, ...opt.via, q] : null;
    const pts = [];
    if (segs) { // Catmull-Rom through waypoints
      for (let i = 0; i < segs.length - 1; i++) {
        const a0 = segs[Math.max(0, i - 1)], a1 = segs[i], a2 = segs[i + 1], a3 = segs[Math.min(segs.length - 1, i + 2)];
        for (let k = 0; k < 24; k++) {
          const u = k / 24, u2 = u * u, u3 = u2 * u;
          pts.push({ x: 0.5 * (2 * a1.x + (-a0.x + a2.x) * u + (2 * a0.x - 5 * a1.x + 4 * a2.x - a3.x) * u2 + (-a0.x + 3 * a1.x - 3 * a2.x + a3.x) * u3),
            y: 0.5 * (2 * a1.y + (-a0.y + a2.y) * u + (2 * a0.y - 5 * a1.y + 4 * a2.y - a3.y) * u2 + (-a0.y + 3 * a1.y - 3 * a2.y + a3.y) * u3) });
        }
      }
      pts.push(q);
    } else {
      for (let k = 0; k <= 48; k++) {
        const u = k / 48, v = 1 - u;
        pts.push({ x: v * v * v * p.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * q.x, y: v * v * v * p.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * q.y });
      }
    }
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = acc[acc.length - 1] || 1;
    const at = u => {
      const L0 = cl(u) * total; let i = 1; while (i < acc.length - 1 && acc[i] < L0) i++;
      const f = (L0 - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1), a0 = pts[i - 1], a1 = pts[i];
      return { x: lerp(a0.x, a1.x, f), y: lerp(a0.y, a1.y, f), ang: Math.atan2(a1.y - a0.y, a1.x - a0.x) * 180 / Math.PI };
    };
    const slice = (k0, k1) => { // path from fraction k0 to k1 (k1 omitted: 0..k0)
      if (k1 === undefined) { k1 = k0; k0 = 0; }
      const out = [at(k0)];
      for (let i = 0; i < pts.length; i++) { const f = acc[i] / total; if (f > k0 && f < k1) out.push(pts[i]); }
      out.push(at(k1));
      return 'M' + out.map(o => `${o.x.toFixed(1)} ${o.y.toFixed(1)}`).join('L');
    };
    return { pts, len: total, at, slice, d: slice(1) };
  }
  // drawEdge: progress k (0..1) draws it on; o = { w, dash, head, glow (0-1), label, labelOffset, labelCol, op }
  function drawEdge(E, k, col, o = {}) {
    if (k <= 0.001) return '';
    const w = o.w || 2.2;
    let s = '';
    if (o.glow > 0.01) s += `<path d="${E.slice(k)}" fill="none" stroke="${tint(col, 0.28 * o.glow)}" stroke-width="${w + 7}" stroke-linecap="round" stroke-linejoin="round"/>`;
    s += `<path d="${E.slice(k)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${o.dash ? `stroke-dasharray="${o.dash}"` : ''}/>`;
    if (o.head !== false && k > 0.97) { const e = E.at(1); s += `<path d="M0 0l-9 -5v10z" fill="${col}" transform="translate(${e.x} ${e.y}) rotate(${e.ang})"/>`; }
    if (o.label) {
      const m = E.at(o.labelAt ?? 0.5), off = o.labelOffset || { x: 0, y: 0 }, wl = o.label.length * 6.6 + 18;
      s += G(smR(0.5, 0.9, k), R(m.x + off.x - wl / 2, m.y + off.y - 11, wl, 22, 11, C.bg, o.labelCol || col, 1.2) +
        T(m.x + off.x, m.y + off.y + 4, o.label, DM(600, 12), o.labelCol || col, 'middle'));
    }
    return G(o.op ?? 1, s);
  }
  // token travelling along an edge at u (0..1), with a short fading trail
  function packet(E, u, col, o = {}) {
    if (u <= 0 || u >= 1) return '';
    const r = o.r || 6;
    let s = '';
    for (let i = 3; i >= 1; i--) { const p = E.at(u - i * 0.035); s += `<circle cx="${p.x}" cy="${p.y}" r="${r * (1 - i * 0.18)}" fill="${tint(col, 0.18 / i)}"/>`; }
    const p = E.at(u);
    s += `<circle cx="${p.x}" cy="${p.y}" r="${r * 2.3}" fill="${tint(col, 0.22)}"/><circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${col}"/>`;
    if (o.label) s += R(p.x + 12, p.y - 11, o.label.length * 6.8 + 14, 22, 11, C.bg, col, 1.2) + T(p.x + 19, p.y + 4, o.label, MO(600, 11.5), col);
    return s;
  }

  // ---------- 3D toolkit (pure SVG, deterministic): camera, projection, shaded faces, depth sort ----------
  // World: x right, y up, z toward the viewer. cam3d({ yaw, pitch, scale, cx, cy, dist }); dist 0 = orthographic.
  function cam3d({ yaw = 0.7, pitch = 0.45, scale = 1, cx = 0, cy = 0, dist = 0, light = [-0.4, 0.8, 0.6] } = {}) {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rot = ([x, y, z]) => { const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw; return [x1, y * cp - z1 * sp, y * sp + z1 * cp]; };
    const ln = Math.hypot(...light), Lv = light.map(v => v / ln);
    const proj = p => { const [x, y, z] = rot(p), f = dist ? dist / (dist - z) : 1; return { x: cx + x * f * scale, y: cy - y * f * scale, z, f }; };
    return { rot, proj, light: Lv, scale, cx, cy };
  }
  const shade = (cam, nrm, col, amb = 0.55) => {
    const n = cam.rot(nrm), ln = Math.hypot(...n) || 1, k = Math.max(0, (n[0] * cam.light[0] + n[1] * cam.light[1] + n[2] * cam.light[2]) / ln);
    return mix(mix(col, '#000000', 0.42 * (1 - amb)), mix(col, '#ffffff', 0.18), k);
  };
  // ---------- frame warnings (collected by window.auditFrame / render.py validation) ----------
  let AUDIT = false, CUR_T = 0;
  const FRAME_WARN = [];
  const warn = (code, msg) => { if (AUDIT && !FRAME_WARN.some(w => w.code === code && w.msg === msg)) FRAME_WARN.push({ code, msg }); };

  // poly3d: flat polygon -> scene item { z, svg, poly }. o = { stroke, sw, op, both (draw back faces), shade: false, bias }
  function poly3d(cam, pts, col, o = {}) {
    const P2 = pts.map(cam.proj), a = pts[0], b = pts[1], c = pts[2];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const facing = cam.rot(nrm)[2] > 0;
    if (!facing && !o.both) return null;
    const fill = o.shade === false ? col : shade(cam, facing ? nrm : nrm.map(x => -x), col, o.amb);
    const z = P2.reduce((acc, p) => acc + p.z, 0) / P2.length + (o.bias || 0);
    return { z, op: o.op ?? 1, poly: { pts: P2, op: o.op ?? 1 },
      svg: `<path d="M${P2.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z" fill="${fill}" stroke="${o.stroke || 'none'}" stroke-width="${o.sw || 1}" stroke-linejoin="round" opacity="${o.op ?? 1}"/>` };
  }
  // box3d: axis-aligned box centred at (x,y,z), size (w,h,d) -> its visible faces as one scene item
  function box3d(cam, { x = 0, y = 0, z = 0, w = 1, h = 1, d = 1 }, col, o = {}) {
    const X = [x - w / 2, x + w / 2], Y = [y - h / 2, y + h / 2], Z = [z - d / 2, z + d / 2], v = (i, j, k) => [X[i], Y[j], Z[k]];
    const faces = [
      [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)], [v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0)],
      [v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1)], [v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
      [v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0)], [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
    ];
    const items = faces.map(f => poly3d(cam, f, col, o)).filter(Boolean).sort((p, q) => p.z - q.z);
    return { z: cam.proj([x, y, z]).z + (o.bias || 0), op: o.op ?? 1, polys: items.map(i => i.poly), svg: items.map(i => i.svg).join('') };
  }
  const line3d = (cam, a, b, col, sw = 1.5, extra = '') => { const p = cam.proj(a), q = cam.proj(b); return { z: (p.z + q.z) / 2, svg: L(p.x, p.y, q.x, q.y, col, sw, extra) }; };
  const label3d = (cam, p3, text, style, fill, anchor = 'middle', dy = 0) => { const p = cam.proj(p3); return { z: p.z + 1e3, svg: T(p.x, p.y + dy, text, style, fill, anchor) }; };
  // sphere3d: a node/ball at p with world radius r. Flat fill + rim + highlight (GIF-friendly, no gradients).
  // o = { stroke, sw, op, ring (colour), ringW, fog: 0..1 (mix toward bg), label, labelStyle, labelFill }
  const sphere3d = (cam, p, r, col, o = {}) => {
    const q = cam.proj(p), rr = Math.max(0.5, r * cam.scale * q.f), fill = o.fog ? mix(col, C.bg, o.fog) : col;
    let s = '';
    if (o.ring) s += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${(rr + (o.ringGap ?? 5)).toFixed(1)}" fill="none" stroke="${o.ring}" stroke-width="${o.ringW || 2.5}"/>`;
    s += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${rr.toFixed(1)}" fill="${fill}" stroke="${o.stroke || mix(fill, '#000000', 0.22)}" stroke-width="${o.sw ?? 1}"/>`;
    if (rr > 3) s += `<circle cx="${(q.x - rr * 0.32).toFixed(1)}" cy="${(q.y - rr * 0.34).toFixed(1)}" r="${(rr * 0.34).toFixed(1)}" fill="${mix(fill, '#ffffff', 0.45)}"/>`;
    if (o.label) s += T(q.x, q.y + rr + 15, o.label, o.labelStyle || MO(600, 12), o.labelFill || C.ink, 'middle');
    return { z: q.z, x: q.x, y: q.y, r: rr, op: o.op ?? 1, svg: G(o.op ?? 1, s) };
  };

  // ---------- 3D connections that stay honest under depth ----------
  // anchor3d(boxSpec, face, { u, v }): exact point on a box face ('+x' '-x' '+y' '-y' '+z' '-z'), u/v in -0.5..0.5 along the face.
  // Always attach links with anchor3d; never type link coordinates by hand (v1 bug: beams started inside or behind bars).
  const FACE_N = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
  function anchor3d({ x = 0, y = 0, z = 0, w = 1, h = 1, d = 1 }, face, o = {}) {
    const nv = FACE_N[face];
    if (!nv) throw new Error(`anchor3d: face must be one of ${Object.keys(FACE_N).join(' ')}`);
    const half = [w / 2, h / 2, d / 2], p = [x, y, z], ax = nv.findIndex(k => k !== 0), others = [0, 1, 2].filter(i => i !== ax);
    p[ax] += nv[ax] * half[ax];
    p[others[0]] += cl(o.u || 0, -0.5, 0.5) * 2 * half[others[0]];
    p[others[1]] += cl(o.v || 0, -0.5, 0.5) * 2 * half[others[1]];
    p.normal = nv; p.face = face;
    return p;
  }
  // facing(cam, face): true when that face of a box is turned toward the camera (pick anchor faces with this)
  const facing = (cam, face) => cam.rot(FACE_N[face])[2] > 0.02;
  let LINKS = [], LINKS_DRAWN = 0;   // LINKS_DRAWN: visible links in the current frame (exposed as window.linkCount())
  // link3d(cam, a, b, col, o): a straight 3D connection, split into depth-sorted segments so nearer geometry covers it
  // correctly, with end caps. o = { id, w, op, segments, caps, label, labelAt: 'a'|'b', dash }
  function link3d(cam, a, b, col, o = {}) {
    const nSeg = o.segments || 18, w = o.w || 2.6, op = o.op ?? 1, items = [], id = o.id || `link${LINKS.length + 1}`;
    // opaque colour pre-mixed with the background: segments can overlap at round joins without visible seams or beads
    const ink = op >= 0.999 ? col : mix(col, C.bg, 1 - cl(op)), capFill = ink;
    const P2 = [];
    for (let i = 0; i <= nSeg; i++) { const u = i / nSeg; P2.push(cam.proj([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)])); }
    for (let i = 0; i < nSeg; i++) {
      const p = P2[i], q = P2[i + 1];
      items.push({ z: (p.z + q.z) / 2 + 0.015, op, svg: `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="${ink}" stroke-width="${w}" stroke-linecap="${o.dash ? 'butt' : 'round'}" ${o.dash ? `stroke-dasharray="${o.dash}"` : ''}/>` });
    }
    if (o.caps !== false) for (const p of [P2[0], P2[nSeg]])
      items.push({ z: p.z + 0.03, op, svg: `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${(w * 1.7).toFixed(1)}" fill="${capFill}" stroke="${C.bg}" stroke-width="1.5"/>` });
    if (o.label) { const p = o.labelAt === 'a' ? P2[0] : P2[nSeg]; items.push({ z: 1e4, svg: G(op, T(p.x + 10, p.y - 10, o.label, MO(700, 13), col)) }); }
    for (const [end, p3] of [['a', a], ['b', b]])
      if (p3.normal && cam.rot(p3.normal)[2] <= 0.02 && op >= 0.35) warn('anchor-backface', `${id}: end ${end} is on face ${p3.face}, which faces away from the camera, so it looks attached to the wrong element`);
    if (op >= 0.35) LINKS.push({ id, P2 });
    return items;
  }
  const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x) c = !c; } return c; };
  const depthAt = (pts, x, y) => {
    const [a, b, c] = pts, u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - a.x, c.y - a.y, c.z - a.z];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(nz) < 1e-9) return -Infinity;
    return a.z - (nx * (x - a.x) + ny * (y - a.y)) / nz;
  };
  // scene3d: draw items far-to-near (painter's algorithm). Accepts nested arrays and nulls.
  // During an audit it also checks every link3d: an end hidden behind nearer solid geometry is an error
  // (it reads as connected to the wrong element); a link more than 60% hidden is a warning. Items with op < 0.35 are ghosts.
  const scene3d = items => {
    // ghosts (op < 0.35) are painted first, under all solid geometry: they give context but never cover anything,
    // which is exactly what the link validator assumes
    const ghost = i => (i.op ?? 1) < 0.35;
    const flat = items.flat(4).filter(Boolean).sort((p, q) => (ghost(q) - ghost(p)) || (p.z - q.z));
    if (AUDIT && LINKS.length) {
      const polys = flat.filter(i => (i.op ?? 1) >= 0.35).flatMap(i => i.polys || (i.poly ? [i.poly] : [])).filter(pl => pl && (pl.op ?? 1) >= 0.35);
      const hidden = p => polys.some(pl => inPoly(p.x, p.y, pl.pts) && depthAt(pl.pts, p.x, p.y) > p.z + 0.02);
      for (const lk of LINKS) {
        const n = lk.P2.length - 1;
        if (hidden(lk.P2[0])) warn('link-end-hidden', `${lk.id}: start point is hidden behind nearer geometry`);
        if (hidden(lk.P2[n])) warn('link-end-hidden', `${lk.id}: end point is hidden behind nearer geometry`);
        let hid = 0; for (let i = 1; i < n; i++) if (hidden(lk.P2[i])) hid++;
        if (n > 1 && hid / (n - 1) > 0.6) warn('link-mostly-hidden', `${lk.id}: ${Math.round(100 * hid / (n - 1))}% of the link is hidden`);
      }
    }
    LINKS_DRAWN += LINKS.length;
    LINKS = [];
    return flat.map(i => i.svg).join('');
  };
  // axis gizmo for 3D/4D scenes: tells the viewer which way each axis points. labels = { x, y, z, w }
  function gizmo3d(cam, x, y, len = 44, labels = { x: 'x', y: 'y', z: 'z' }) {
    let s = `<circle cx="${x}" cy="${y}" r="3" fill="${C.ink2}"/>`;
    for (const [k, v, col] of [['x', [1, 0, 0], C.coral], ['y', [0, 1, 0], C.g], ['z', [0, 0, 1], C.cyan]]) {
      const r = cam.rot(v), dx = r[0], dy = -r[1], n = Math.hypot(dx, dy) || 1, ex = x + dx * len, ey = y + dy * len;
      const txt = labels[k] || k, lx = ex + (dx / n) * 10, ly = ey + (dy / n) * 10 + 4;
      const anchor = dx / n > 0.35 ? 'start' : dx / n < -0.35 ? 'end' : 'middle';
      s += L(x, y, ex, ey, col, 2.2, 'stroke-linecap="round"') + T(lx, ly + (Math.abs(dy / n) > 0.7 ? (dy > 0 ? 8 : -2) : 0), txt, MO(700, 12), col, anchor);
    }
    if (labels.w) s += T(x, y + len + 30, `w → ${labels.w}`, MO(700, 12), C.violet, 'middle');
    return s;
  }

  // ---------- 4D toolkit: the 4th axis (w) must map to a visual channel and say which one ----------
  // Encodings: 'projection' (rotate in xw/yw/zw planes, perspective-divide by w), 'slices' (small multiples at w values),
  // 'time' (w is scrubbed by the timeline), 'colour' (w shown with a sequential scale + legend).
  function cam4d({ xy = 0, xw = 0, yw = 0, zw = 0, dist = 3 } = {}) {
    const turn = (p, i, j, ang) => { if (!ang) return; const c = Math.cos(ang), s = Math.sin(ang), a = p[i], b = p[j]; p[i] = a * c - b * s; p[j] = a * s + b * c; };
    const rot = q => { const p = q.slice(0, 4); turn(p, 0, 1, xy); turn(p, 0, 3, xw); turn(p, 1, 3, yw); turn(p, 2, 3, zw); return p; };
    const to3 = q => { const [x, y, z, w] = rot(q), f = dist ? dist / (dist - w) : 1; const r = [x * f, y * f, z * f]; r.w = w; r.f = f; return r; };
    return { rot, to3, dist };
  }
  // hypercube4d(size): 16 vertices, 32 edges (pairs that differ in one coordinate)
  function hypercube4d(sz = 1) {
    const verts = [];
    for (let i = 0; i < 16; i++) verts.push([0, 1, 2, 3].map(b => (i >> b & 1 ? 1 : -1) * sz));
    const edges = [];
    for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) { const j = i ^ (1 << b); if (j > i) edges.push([i, j]); }
    return { verts, edges };
  }
  // wire4d: draw a 4D wireframe { verts, edges } as depth-sorted 3D segments; colour by w when o.wColour (sequential scale)
  function wire4d(c4, cam, shp, col, o = {}) {
    const P3 = shp.verts.map(c4.to3), ws = P3.map(p => p.w), lo = o.wMin ?? Math.min(...ws), hi = o.wMax ?? Math.max(...ws), items = [];
    for (const [i, j] of shp.edges) {
      const a = P3[i], b = P3[j], seg = o.segments || 4;
      for (let k = 0; k < seg; k++) {
        const u0 = k / seg, u1 = (k + 1) / seg, p = [0, 1, 2].map(m => lerp(a[m], b[m], u0)), q = [0, 1, 2].map(m => lerp(a[m], b[m], u1));
        const wv = lerp(a.w, b.w, (u0 + u1) / 2), c = o.wColour ? seqColor((wv - lo) / ((hi - lo) || 1), o.scale) : col;
        const sw = (o.w || 2.4) * (o.depthWidth === false ? 1 : lerp(0.75, 1.25, (wv - lo) / ((hi - lo) || 1)));
        items.push(line3d(cam, p, q, c, sw, `stroke-linecap="round" opacity="${o.op ?? 1}"`));
      }
    }
    if (o.vertices !== false) P3.forEach(p => items.push(sphere3d(cam, p, o.r || 0.06, o.wColour ? seqColor((p.w - lo) / ((hi - lo) || 1), o.scale) : col, { op: o.op ?? 1, sw: 0.8 })));
    return items;
  }
  // wLegend: stepped colour bar for the w axis (stepped, not a gradient: smaller GIFs, exact colours)
  function wLegend(x, y, width, o = {}) {
    const steps = o.steps || 12, h = o.h || 12;
    let s = T(x, y - 8, o.title || 'w (4th axis) → colour', MO(700, 12), C.ink2);
    for (let i = 0; i < steps; i++) s += R(x + i * width / steps, y, width / steps + 0.5, h, 0, seqColor(i / (steps - 1), o.scale), 'none', 0);
    s += T(x, y + h + 16, o.lo ?? 'w −', MO(600, 11.5), C.muted) + T(x + width, y + h + 16, o.hi ?? 'w +', MO(600, 11.5), C.muted, 'end');
    return s;
  }
  // viewport: draw `svg` (designed at innerW x innerH) scaled into the box x,y,w,h. For split screens (2D | 3D | 4D) and small multiples.
  let VP = 0;
  function viewport(x, y, w, h, innerW, innerH, svg, o = {}) {
    const k = Math.min(w / innerW, h / innerH), dx = x + (w - innerW * k) / 2, dy = y + (h - innerH * k) / 2, id = `vp${++VP}`;
    const clip = o.clip === false ? '' : `<clipPath id="${id}"><rect x="0" y="0" width="${innerW}" height="${innerH}"/></clipPath>`;
    let s = o.frame ? R(x, y, w, h, o.r ?? 14, o.fill || C.card, C.line, 1.5) : '';
    s += `<g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)}) scale(${k.toFixed(4)})">${clip}<g ${clip ? `clip-path="url(#${id})"` : ''}>${svg}</g></g>`;
    if (o.label) s += T(x + 14, y + 24, o.label, MO(700, 12.5), o.labelCol || C.muted);
    return s;
  }
  // slices4d(ws, box, drawSlice, o): the 'slices' encoding of a 4th axis. One framed 3D (or 2D) mini-scene per w value,
  // laid out left to right (o.cols for a grid), each labelled with its w value. drawSlice(w, i) returns SVG designed for an
  // inner space of o.innerW (default 400) x the frame's aspect; drawSlice(w, i, { w, h }) gets that size. o.active = index to highlight; o.label = w => text.
  function slices4d(ws, box, drawSlice, o = {}) {
    const n = ws.length, cols = Math.min(n, o.cols || n), rows = Math.ceil(n / cols), gap = o.gap ?? 16, lh = o.labelH ?? 30;
    const cw = (box.w - gap * (cols - 1)) / cols, ch = (box.h - gap * (rows - 1)) / rows - lh;
    const iw = o.innerW || 400, ih = o.innerH || Math.round(iw * ch / cw), lab = o.label || (w => `w = ${w}`);   // inner space matches the frame: no letterboxing
    let s = '';
    ws.forEach((w, i) => {
      const cx = box.x + (i % cols) * (cw + gap), cy = box.y + Math.floor(i / cols) * (ch + lh + gap), on = o.active === i;
      s += T(cx + cw / 2, cy + 19, lab(w, i), MO(700, 13), on ? C.violet : C.ink2, 'middle');
      s += viewport(cx, cy + lh, cw, ch, iw, ih, drawSlice(w, i, { w: iw, h: ih }), { frame: true });
      if (on) s += R(cx, cy + lh, cw, ch, 14, 'none', C.violet, 2.5);
    });
    return s;
  }
  // dimBadge: small pill naming the dimension and its encoding, e.g. dimBadge(x, y, '4D', 'w → colour')
  const dimBadge = (x, y, dim, note = '') => {
    const txt = note ? `${dim} · ${note}` : dim, w = txt.length * 7.6 + 24;
    return R(x, y, w, 28, 14, tint(C.violet, 0.14), C.violet, 1.3) + T(x + w / 2, y + 19, txt, MO(700, 12.5), C.violet, 'middle');
  };
  // caption(t, list, x, y, o): timed subtitles [[t0, t1, 'text'], ...] for long, silent videos (wrapped, centred)
  function caption(t, list, x, y, o = {}) {
    let s = '';
    for (const [a, b, txt] of list) {
      const op = win(a, b, t, 0.3); if (op <= 0.001) continue;
      const lines = wrap(txt, o.max || 46);
      s += G(op, lines.map((ln, i) => T(x, y + i * (o.lh || 34), ln, o.style || SG(600, 26), o.fill || C.ink, 'middle')).join(''));
    }
    return s;
  }

  const h = { C, F, cl, lin, sm, linR, smR, tempo: () => TEMPO, win, pulse, lerp, mix, tint, esc, SG, DM, MO, FD, FB, FM, T, R, G, L, DASH, arrow, growArrow, pop, typed, count, rnd, pill,
    colHead, card, anchor, shape, nodeBox, edge, drawEdge, packet, cam3d, poly3d, box3d, line3d, label3d, sphere3d, scene3d,
    anchor3d, facing, link3d, gizmo3d, cam4d, hypercube4d, wire4d, wLegend, viewport, slices4d, dimBadge, caption, wrap,
    scaleColor, seqColor, onColor, contrast, warn };

  // ---------- background: style + glow + vignette, chosen per topic ----------
  const GLOW_AT = { 'top-right': '85% 0%', 'top-left': '15% 0%', top: '50% 0%', center: '50% 45%', bottom: '50% 100%', 'bottom-left': '10% 100%', 'bottom-right': '90% 100%' };
  function backgroundCss(bgc = {}) {
    if (bgc.css) return { image: bgc.css, size: bgc.size || 'auto' };
    const g = C.grid, layers = [], sizes = [], a = bgc.strength ?? 1;
    const glow = bgc.glow ?? 'top-right';
    if (glow !== 'none') {
      const gc = rgb(bgc.glowColor || C.g).join(', ');
      layers.push(`radial-gradient(70% 45% at ${GLOW_AT[glow] || glow}, rgba(${gc}, ${bgc.glowStrength ?? C.glow}), transparent 70%)`); sizes.push('100% 100%');
    }
    const st = bgc.style || 'grid';
    if (st === 'grid') {
      layers.push(`linear-gradient(rgba(${g}, ${.07 * a}) 1px, transparent 1px)`, `linear-gradient(90deg, rgba(${g}, ${.07 * a}) 1px, transparent 1px)`,
        `linear-gradient(rgba(${g}, ${.03 * a}) 1px, transparent 1px)`, `linear-gradient(90deg, rgba(${g}, ${.03 * a}) 1px, transparent 1px)`);
      sizes.push('120px 120px', '120px 120px', '24px 24px', '24px 24px');
    } else if (st === 'blueprint') {
      const c2 = rgb(C.g).join(', ');
      layers.push(`linear-gradient(rgba(${c2}, ${.12 * a}) 1px, transparent 1px)`, `linear-gradient(90deg, rgba(${c2}, ${.12 * a}) 1px, transparent 1px)`,
        `linear-gradient(rgba(${c2}, ${.05 * a}) 1px, transparent 1px)`, `linear-gradient(90deg, rgba(${c2}, ${.05 * a}) 1px, transparent 1px)`);
      sizes.push('80px 80px', '80px 80px', '16px 16px', '16px 16px');
    } else if (st === 'dots') {
      layers.push(`radial-gradient(circle, rgba(${g}, ${.22 * a}) 1.3px, transparent 1.6px)`); sizes.push(`${bgc.gap || 26}px ${bgc.gap || 26}px`);
    } else if (st === 'lines') {
      layers.push(`repeating-linear-gradient(${bgc.angle ?? 135}deg, rgba(${g}, ${.05 * a}) 0 1px, transparent 1px ${bgc.gap || 22}px)`); sizes.push('100% 100%');
    } else if (st === 'gradient') {
      layers.push(`linear-gradient(${bgc.angle ?? 160}deg, ${C.bg}, ${mix(C.bg, bgc.to || C.g, bgc.amount ?? 0.14)})`); sizes.push('100% 100%');
    } else if (st === 'mesh') {
      const c1 = rgb(C.g).join(', '), c2 = rgb(bgc.to || C.cyan).join(', ');
      layers.push(`radial-gradient(60% 50% at 15% 85%, rgba(${c2}, ${.14 * a}), transparent 70%)`, `radial-gradient(55% 45% at 90% 60%, rgba(${c1}, ${.12 * a}), transparent 70%)`);
      sizes.push('100% 100%', '100% 100%');
    }
    return { image: layers.join(', ') || 'none', size: sizes.join(', ') || 'auto' };
  }

  // ---------- shell ----------
  const BUTTON_ICONS = {
    Comment: '<path d="M4 5.5h16v11H9l-5 4z"/>', Repost: '<path d="M17 3l3.5 3.5L17 10"/><path d="M4 11.5V10a3.5 3.5 0 0 1 3.5-3.5h13"/><path d="M7 21l-3.5-3.5L7 14"/><path d="M20 12.5V14a3.5 3.5 0 0 1-3.5 3.5h-13"/>',
    Save: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>', Share: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>', Like: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    Follow: '<circle cx="9.5" cy="8" r="4"/><path d="M2.5 20.5c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M19.5 8v6M16.5 11h6"/>', Read: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/>',
  };
  const DEFAULT_BUTTONS = { linkedin: ['Comment', 'Repost', 'Follow*'], instagram: ['Save', 'Share', 'Follow*'], medium: [], youtube: ['Like', 'Share'], tiktok: ['Like', 'Share', 'Follow*'], generic: [] };
  const spanStr = w => { if (!w || !w.length) return ''; const list = Array.isArray(w[0]) ? w : [w]; return list.map(p => p.join(',')).join(';'); };
  function fit(el, max, min) { let s = max; el.style.fontSize = s + 'px'; while (el.scrollWidth > el.clientWidth + 1 && s > min) el.style.fontSize = (s -= 1) + 'px'; }

  function buildShell(cfg) {
    const lay = { header: true, tagline: true, chips: true, why: true, footer: !(cfg.footer && cfg.footer.off), ...(cfg.layout || {}) };
    const cv = document.getElementById('canvas');
    cv.className = `${FORMAT} ${C.dark ? 'dark' : 'light'}`;
    const bgc = cfg.background || {};
    cv.style.setProperty('--font-display', stack(F.display)); cv.style.setProperty('--font-body', stack(F.body)); cv.style.setProperty('--font-mono', stack(F.mono));
    const vars = { bg: C.bg, card: C.card, line: C.line, 'line-soft': C.soft, ink: C.ink, 'ink-2': C.ink2, muted: C.muted, g: C.g, gl: C.gl,
      amber: C.amber, coral: C.coral, cyan: C.cyan, violet: C.violet, 'glow-rgb': C.glowRgb, vignette: bgc.vignette === false ? 'transparent' : C.vignette };
    for (const k of ROLE_KEYS) { vars[`${k}-t`] = TEXT_SAFE[C[k].toLowerCase()] || C[k]; vars[`${k}-on`] = onColor(C[k]); }
    for (const k in vars) cv.style.setProperty(`--${k}`, vars[k]);
    const bg = backgroundCss(bgc);
    cv.style.backgroundColor = bgc.color || C.bg; cv.style.backgroundImage = bg.image; cv.style.backgroundSize = bg.size;

    const b = cfg.brand || {}, why = cfg.why || { cards: [] }, f = cfg.footer || {};
    // brand mark: inline SVG drawn for this topic (b.icon), or a logo file (b.logo), or nothing
    const icon = b.logo ? `<img src="${b.logo}" alt="">` : (typeof b.icon === 'string' && b.icon.trim().startsWith('<svg') ? b.icon : '');
    // title is HTML written per post: <em> = accent colour, <b>, <br>. (titleEm kept for old stories.)
    const title = cfg.titleEm !== undefined ? `${esc(cfg.title || '')}<em>${esc(cfg.titleEm)}</em>` : (cfg.title || '');
    const M = {};
    const brandHtml = (b.name || b.note || icon) ? `<div class="brand">${icon || b.name ? `<span class="mark">${icon}${esc(b.name || '')}</span>` : ''}${b.note ? `${icon || b.name ? '<i></i>' : ''}<span>${esc(b.note)}</span>` : ''}</div>` : '';
    M.header = !lay.header ? '' : `<header class="head align-${cfg.titleAlign || 'left'}">${brandHtml}
      ${title ? `<h1 id="title"${cfg.titleWrap ? ' class="wrap"' : ''}>${title}</h1>` : ''}
      ${lay.tagline && cfg.tagline ? `<p class="tag" id="tag">${cfg.tagline}</p>` : ''}</header>`;
    M.chips = !(lay.chips && cfg.groups && cfg.groups.length) ? '' : `<div class="steps">${cfg.groups.map((g, i) =>
      (i ? '<span class="sep">→</span>' : '') + `<div class="grp c-${g.color || 'g'}">${g.label ? `<span class="gl"><b>${esc(g.label)}</b>${g.note ? ' · ' + esc(g.note) : ''}</span>` : ''}<div class="row">` +
      g.chips.map(([name, ...w]) => `<span class="chip" data-w="${spanStr(w)}">${esc(name)}</span>`).join('') + '</div></div>').join('')}</div>`;
    M.why = !(lay.why && why.cards && why.cards.length) ? '' : `<div class="why">${why.title ? `<h2>${esc(why.title)}${why.sub ? ` <span>· ${esc(why.sub)}</span>` : ''}</h2>` : ''}
      <div class="cards" style="--n:${why.cards.length}">${why.cards.map(c => `<div class="card" data-w="${spanStr(c.on)}"><b>${esc(c.title)}</b><p>${esc(c.text)}</p></div>`).join('')}</div></div>`;
    const btnList = f.buttons ?? DEFAULT_BUTTONS[PLATFORM] ?? [];
    const btns = btnList.map(x => { const primary = x.endsWith('*'), n = x.replace('*', ''); return `<span class="act${primary ? ' primary' : ''}"><svg viewBox="0 0 24 24">${BUTTON_ICONS[n] || ''}</svg>${esc(n)}</span>`; }).join('');
    const who = f.name || f.handle || '';
    const av = f.avatar ? `<img src="${f.avatar}" alt="">` : `<span class="initials">${esc(who.replace('@', '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase())}</span>`;
    const sub = f.name && f.handle ? f.handle : (f.role || '');
    M.footer = !lay.footer ? '' : `<footer>${av}<div class="who"><strong>${esc(who)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="actions">${btns}</div></footer>`;
    M.stage = '<div class="stage" id="stagebox"><svg id="stage"></svg></div>';

    // arrangement: column order, optional side column (landscape default: why + footer on the right),
    // optional overlay modules drawn on top of the stage.
    const wide = FORMAT === 'landscape', overlay = lay.overlay || [];
    // landscape (YouTube long, Medium): with explainer cards the cards + footer go right; without them the header,
    // chapter chips and footer go into a left column so the stage keeps most of the 16:9 height.
    const autoSide = !wide ? [] : (M.why ? ['why', 'footer'] : ['header', 'chips', 'footer']);
    const side = (lay.side ?? autoSide).filter(k => M[k] && !overlay.includes(k));
    if (lay.side === undefined && wide && !M.why && lay.sideAt === undefined) lay.sideAt = 'left';
    const headInSide = side.includes('header');
    const order = (lay.order || ['header', 'chips', 'stage', 'why', 'footer']).filter(k => !side.includes(k) && !overlay.includes(k));
    const before = [], after = [];
    let seenStage = false;
    for (const k of order) { if (k === 'stage') { seenStage = true; continue; } if (M[k]) (seenStage ? after : before).push(M[k]); }
    const ov = overlay.map(k => M[k]).filter(Boolean).join('');
    const stageWrap = `<div class="stagewrap">${M.stage}${ov ? `<div class="overlay ${lay.overlayAt || 'top-left'}">${ov}</div>` : ''}</div>`;
    const sideHtml = side.length ? `<aside class="side${headInSide ? ' with-head' : ''}">${side.map(k => M[k]).join('')}</aside>` : '';
    const mainInner = sideHtml ? (lay.sideAt === 'left' ? sideHtml + stageWrap : stageWrap + sideHtml) : stageWrap;
    cv.innerHTML = '<svg id="backdrop" class="backdrop"></svg>' + before.join('') + `<div class="main${sideHtml ? ' row' : ''}${headInSide ? ' head-side' : ''}">${mainInner}</div>` + after.join('');
    const tEl = document.getElementById('title'), tag = document.getElementById('tag');
    if (tEl && headInSide) tEl.classList.add('wrap');
    if (tEl && !cfg.titleWrap && !headInSide) fit(tEl, cfg.titleSize || { portrait: 64, square: 58, story: 72, landscape: 54 }[FORMAT], 34);
    else if (tEl) tEl.style.fontSize = (cfg.titleSize || { portrait: 60, square: 54, story: 70, landscape: 50 }[FORMAT]) + 'px';
    if (tag) fit(tag, { portrait: 23, square: 21, story: 26, landscape: 20 }[FORMAT], 16);
    WRAP_TITLE = !!(cfg.titleWrap || headInSide);
  }

  // ---------- loop transitions on the stage: fade | rise | wipe | iris | zoom | blur | none ----------
  function transition(kind, k, S) {   // k: 0 hidden -> 1 fully shown
    if (kind === 'none' || k >= 0.999) return { attr: '', defs: '' };
    const e = k * k * (3 - 2 * k);
    switch (kind) {
      case 'rise': return { attr: `opacity="${e.toFixed(3)}" transform="translate(0 ${((1 - e) * 40).toFixed(1)})"`, defs: '' };
      case 'zoom': return { attr: `opacity="${e.toFixed(3)}" transform="translate(${S.w / 2} ${S.h / 2}) scale(${(0.92 + 0.08 * e).toFixed(4)}) translate(${-S.w / 2} ${-S.h / 2})"`, defs: '' };
      case 'wipe': return { attr: 'clip-path="url(#tclip)"', defs: `<clipPath id="tclip"><rect x="-20" y="-60" width="${(S.w + 40) * e}" height="${S.h + 120}"/></clipPath>` };
      case 'iris': return { attr: 'clip-path="url(#tclip)"', defs: `<clipPath id="tclip"><circle cx="${S.w / 2}" cy="${S.h / 2}" r="${Math.hypot(S.w, S.h) * 0.56 * e}"/></clipPath>` };
      case 'blur': return { attr: `opacity="${e.toFixed(3)}" filter="url(#tblur)"`, defs: `<filter id="tblur"><feGaussianBlur stdDeviation="${((1 - e) * 8).toFixed(2)}"/></filter>` };
      default: return { attr: `opacity="${e.toFixed(3)}"`, defs: '' };  // fade
    }
  }

  // ---------- start: one story (draw + loop) or a sequence of scenes (long videos, mixed 2D/3D/4D) ----------
  // scenes: [{ name, dim: '2d'|'3d'|'4d', dur (s), setup(S), draw(tLocal, S, scene), title?, tagline? }]
  function start(opts) {
    let { config, setup, draw, backdrop, loop, fps = 100 / 7, speed = 1, scenes } = opts;
    // --speed (whole video faster and shorter) multiplies the story's own speed; --tempo (motions faster, same length)
    const qn = (k, d) => { const v = Number(P.get(k)); return v > 0 ? Math.min(4, Math.max(0.25, v)) : d; };
    speed = speed * qn('speed', 1);
    TEMPO = qn('tempo', Number(opts.tempo || (opts.config || {}).tempo) || 1);
    config = { ...config };
    makeTheme(config.theme || {});
    if (PRESET_BG) config.background = { ...PRESET_BG, ...(config.background || {}) };
    let TL = null;
    if (scenes && scenes.length) {
      let acc = 0;
      TL = scenes.map((sc, i) => { const s0 = acc; acc += sc.dur; return { ...sc, i, start: s0, end: acc }; });
      loop = acc;
      if (!config.groups && (config.layout || {}).chips !== false && TL.length > 1)
        config.groups = [{ label: config.chaptersLabel || 'CHAPTERS', color: 'g', chips: TL.map(sc => [sc.name || `Part ${sc.i + 1}`, sc.start, sc.end]) }];
      const xf = config.sceneFade ?? 0.6;
      draw = (t, S) => {
        let idx = TL.findIndex(sc => t >= sc.start && t < sc.end); if (idx < 0) idx = TL.length - 1;
        const sc = TL[idx], lt = t - sc.start;
        if (idx > 0 && lt < xf) { const pv = TL[idx - 1], k = smR(0, xf, lt); return G(1 - k, pv.draw(pv.dur, S, pv)) + G(k, sc.draw(lt, S, sc)); }
        return sc.draw(lt, S, sc);
      };
    }
    window.DIMS = TL ? [...new Set(TL.map(sc => sc.dim || '2d'))] : [opts.dim || config.dim || '2d'];
    const tr = { in: 'fade', out: 'fade', inDur: 0.4, outDur: 0.8, ...(config.transition || {}) };
    const ready = () => {
      buildShell(config);
      const box = document.getElementById('stagebox'), svg = document.getElementById('stage'), bsvg = document.getElementById('backdrop');
      const W = Math.floor(box.clientWidth), H = Math.floor(box.clientHeight);
      const D = config.stage || { w: W, h: H };
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', `0 0 ${D.w} ${D.h}`);
      svg.setAttribute('preserveAspectRatio', config.stageAlign || 'xMidYMid meet');
      const [CW, CH] = SIZES[FORMAT];
      bsvg.setAttribute('viewBox', `0 0 ${CW} ${CH}`);
      const S = { w: D.w, h: D.h, box: { w: W, h: H }, canvas: { w: CW, h: CH }, format: FORMAT, platform: PLATFORM };
      if (setup) setup(S);
      if (TL) for (const sc of TL) if (sc.setup) sc.setup(S, sc);
      const chips = [...document.querySelectorAll('.chip')], cards = [...document.querySelectorAll('.card')];
      const spans = el => (el.dataset.w ? el.dataset.w.split(';').map(p => p.split(',').map(Number)) : []);
      const end = loop - (tr.out === 'none' ? 0 : tr.outDur);
      const titleEl = document.getElementById('title'), tagEl = document.getElementById('tag');
      const baseTitle = titleEl ? titleEl.innerHTML : '', baseTag = tagEl ? tagEl.innerHTML : '';
      // chapter videos: per-scene titles must never move the layout. Lock the title box to its built height and
      // shrink a longer chapter title until it fits (width for one line, height when wrapping).
      const fitBox = el => { let fs = parseFloat(getComputedStyle(el).fontSize); while ((el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) && fs > 28) el.style.fontSize = (fs -= 1) + 'px'; };
      if (TL && titleEl) { titleEl.style.height = titleEl.offsetHeight + 'px'; titleEl.style.overflow = 'hidden'; }
      if (TL && tagEl) { tagEl.style.height = tagEl.offsetHeight + 'px'; }
      let shownScene = -1;
      const frame = t => {
        CUR_T = t; VP = 0; LINKS_DRAWN = 0;
        const kin = tr.in === 'none' ? 1 : linR(0, tr.inDur, t), kout = tr.out === 'none' ? 1 : 1 - linR(end, loop, t);
        const a = t < loop / 2 ? transition(tr.in, kin, S) : transition(tr.out, kout, S);
        svg.innerHTML = `${a.defs ? `<defs>${a.defs}</defs>` : ''}<g ${a.attr}>${draw(t, S)}</g>`;
        if (backdrop) bsvg.innerHTML = backdrop(t, CW, CH);
        if (TL && (titleEl || tagEl)) {   // per-scene title/tagline (long videos)
          let idx = TL.findIndex(sc => t >= sc.start && t < sc.end); if (idx < 0) idx = TL.length - 1;
          if (idx !== shownScene) {
            shownScene = idx;
            if (titleEl) {
              titleEl.innerHTML = TL[idx].title || baseTitle;
              titleEl.style.fontSize = (config.titleSize || (WRAP_TITLE ? { portrait: 60, square: 54, story: 70, landscape: 50 } : { portrait: 64, square: 58, story: 72, landscape: 54 })[FORMAT]) + 'px';
              fitBox(titleEl);
            }
            if (tagEl) { tagEl.innerHTML = TL[idx].tagline || baseTag; fit(tagEl, { portrait: 23, square: 21, story: 26, landscape: 20 }[FORMAT], 16); }
          }
        }
        for (const el of chips) {
          const ws = spans(el), on = ws.some(([p, q]) => t >= p && t < q), done = ws.some(([, q]) => t >= q) && t < end;
          el.classList.toggle('on', on); el.classList.toggle('done', !on && done);
        }
        for (const el of cards) el.classList.toggle('on', spans(el).some(([p, q]) => t >= p && t < q));
      };
      // GIF: delays are whole centiseconds, so fps snaps to 100/cs (7 cs = 14.29 fps); render.py may pass ?cs=N.
      // MP4: render.py passes ?fps=N (24/25/30/60) and frames are exact.
      const storyCs = Math.max(2, Math.round(100 / fps)), qfps = Number(P.get('fps')) || 0;
      const cs = qfps ? 100 / qfps : (Number(P.get('cs')) || storyCs), FPS = qfps || 100 / cs;
      const FRAMES = Math.round(loop / speed * FPS);
      Object.assign(window, { FRAMES, FPS, DELAY_CS: cs, STORY_CS: storyCs, LOOP: loop, SPEED: speed, TEMPO, STAGE: S, FORMAT, THEME_REPORT });
      window.renderFrame = i => frame((i % FRAMES) / FPS * speed);
      window.renderAt = t => frame(t);
      window.linkCount = () => LINKS_DRAWN;
      window.sceneList = () => (TL ? TL.map(sc => ({ name: sc.name, dim: sc.dim || '2d', start: sc.start, end: sc.end })) : []);
      // auditFrame(t): render t and return layout/visibility problems (used by render.py --validate)
      window.auditFrame = t => {
        FRAME_WARN.length = 0; AUDIT = true;
        try { frame(t); } finally { AUDIT = false; }
        const issues = FRAME_WARN.map(w => ({ ...w }));
        const cvR = document.getElementById('canvas').getBoundingClientRect(), stR = svg.getBoundingClientRect();
        const texts = [...svg.querySelectorAll('text')].map(el => {
          let op = 1, nd = el;
          while (nd && nd !== svg) { const o = nd.getAttribute && nd.getAttribute('opacity'); if (o !== null && o !== '') op *= Number(o); nd = nd.parentNode; }
          return { el, op, r: el.getBoundingClientRect(), txt: el.textContent.trim() };
        }).filter(x => x.op >= 0.6 && x.txt && x.r.width > 0);
        for (const x of texts) {
          const ctm = x.el.getScreenCTM(), m = /(\d+(?:\.\d+)?)px/.exec(x.el.getAttribute('style') || ''), size = m ? Number(m[1]) * (ctm ? Math.hypot(ctm.a, ctm.b) : 1) : 16;
          if (size < 11) issues.push({ code: 'text-too-small', msg: `"${x.txt.slice(0, 40)}" renders at ${size.toFixed(1)} px (< 11 px)` });
          if (x.r.left < cvR.left - 1 || x.r.right > cvR.right + 1 || x.r.top < cvR.top - 1 || x.r.bottom > cvR.bottom + 1)
            issues.push({ code: 'text-out-of-canvas', msg: `"${x.txt.slice(0, 40)}" is cut off by the canvas edge` });
          else if (x.r.left < stR.left - 6 || x.r.right > stR.right + 6 || x.r.top < stR.top - 6 || x.r.bottom > stR.bottom + 6)
            issues.push({ code: 'text-outside-stage', msg: `"${x.txt.slice(0, 40)}" spills outside the stage area` });
          const fill = x.el.getAttribute('fill'), under = x.el.getAttribute('data-under');
          // text sitting on a filled shape: measure contrast against that shape, not the page
          if (x.op >= 0.95 && isHex(fill) && !isHex(under)) {
            const pts = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5]].map(([fx, fy]) => [x.r.left + x.r.width * fx, x.r.top + x.r.height * fy]);
            for (const [px, py] of pts) {
              const hit = document.elementsFromPoint(px, py).find(el => el !== x.el && el.closest('#stage') && /^(rect|path|circle|ellipse|polygon)$/.test(el.tagName) && isHex(el.getAttribute('fill')));
              if (!hit) continue;
              let sop = 1; for (let nd = hit; nd && nd !== svg; nd = nd.parentNode) { const o = nd.getAttribute && nd.getAttribute('opacity'); if (o !== null && o !== '') sop *= Number(o); }
              if (sop < 0.6) continue;
              const bold = /font:\s*(6|7|8|9)00/.test(x.el.getAttribute('style') || ''), large = size >= 24 || (bold && size >= 18.66), need = large ? 3 : 4.5;
              const cr = contrast(fill, hit.getAttribute('fill'));
              if (cr < need) { issues.push({ code: 'text-on-shape-low-contrast', msg: `"${x.txt.slice(0, 40)}" ${fill} on a ${hit.tagName} ${hit.getAttribute('fill')} = ${cr.toFixed(2)}:1 (needs ${need}:1)` }); break; }
            }
          }
          if (x.op >= 0.95 && isHex(fill)) {
            const bold = /font:\s*(6|7|8|9)00/.test(x.el.getAttribute('style') || ''), large = size >= 24 || (bold && size >= 18.66), need = large ? 3 : 4.5;
            const cr = isHex(under) ? contrast(fill, under) : Math.max(contrast(fill, C.bg), contrast(fill, C.card));
            if (cr < need) issues.push({ code: 'text-low-contrast', msg: `"${x.txt.slice(0, 40)}" ${fill} has ${cr.toFixed(2)}:1 (needs ${need}:1)` });
          }
        }
        for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
          const A = texts[i].r, B = texts[j].r, ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
          if (ix > 1 && iy > 1 && ix * iy > 0.15 * Math.min(A.width * A.height, B.width * B.height))
            issues.push({ code: 'text-overlap', msg: `"${texts[i].txt.slice(0, 30)}" overlaps "${texts[j].txt.slice(0, 30)}"` });
        }
        for (const id of ['title', 'tag']) {
          const el = document.getElementById(id); if (!el) continue;
          if (!el.classList.contains('wrap') && el.scrollWidth > el.clientWidth + 1) issues.push({ code: 'shell-clipped', msg: `#${id} text is wider than its box` });
          if (el.style.height && el.scrollHeight > el.clientHeight + 2) issues.push({ code: 'shell-clipped', msg: `#${id} text is taller than its locked box` });   // locked only in chapter videos
        }
        // shell (HTML) text contrast: title, accent, tagline, chips, labels, footer, buttons
        const toHex = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const v = m[1].split(',').map(Number); if (v.length > 3 && v[3] < 0.5) return null; return hex(v.slice(0, 3)); };
        const bgOf = el => { for (let nd = el; nd && nd.nodeType === 1; nd = nd.parentElement) { const b = toHex(getComputedStyle(nd).backgroundColor); if (b) return b; } return C.bg; };
        for (const el of document.querySelectorAll('#canvas h1, #canvas h1 em, #canvas .tag, #canvas .brand, #canvas .gl b, #canvas .chip, #canvas footer strong, #canvas footer small, #canvas .act')) {
          if (!el.textContent.trim() || el.closest('svg')) continue;
          const cs = getComputedStyle(el), fg = toHex(cs.color), bg = bgOf(el), px = parseFloat(cs.fontSize), wt = Number(cs.fontWeight) || 400;
          if (!fg) continue;
          const need = (px >= 24 || (wt >= 700 && px >= 18.66)) ? 3 : 4.5, cr = contrast(fg, bg);
          if (cr < need) issues.push({ code: 'shell-low-contrast', msg: `${el.tagName.toLowerCase()}.${el.className || ''} "${el.textContent.trim().slice(0, 30)}" ${fg} on ${bg} = ${cr.toFixed(2)}:1 (needs ${need}:1)` });
        }
        const ft = document.querySelector('#canvas footer strong');
        if (document.querySelector('#canvas footer') && !(ft && ft.textContent.trim()))
          issues.push({ code: 'footer-missing', msg: 'footer has no name: ask the user for their identity (set_identity.py) or set footer off' });
        const steps = document.querySelector('.steps'); if (steps && steps.scrollWidth > steps.clientWidth + 1) issues.push({ code: 'chips-overflow', msg: 'chapter/stage chips are wider than the canvas' });
        return { t, issues };
      };
      const famLoaded = fam => [...document.fonts].some(f => f.family.replace(/["']/g, '') === fam && f.status === 'loaded');
      window.fontReport = () => Object.fromEntries([...Object.entries(F).map(([role, fam]) => [role, { family: fam, loaded: famLoaded(fam) }]),
        ...((window.EXPLAINER_THEMES && window.EXPLAINER_THEMES.SCRIPT_FALLBACKS) || []).map(fam => [`script:${fam}`, { family: fam, loaded: famLoaded(fam) }])]);
      window.explainerReady = true;
      if (!P.has('capture')) {
        const t0 = performance.now();
        const tick = () => { frame(((performance.now() - t0) / 1000 * speed) % loop); requestAnimationFrame(tick); };
        tick();
      }
    };
    // load every face the shell uses BEFORE measuring text (fonts.ready alone resolves before the title exists)
    const faces = [];
    for (const fam of new Set([F.display, F.body, F.mono, ...((window.EXPLAINER_THEMES && window.EXPLAINER_THEMES.SCRIPT_FALLBACKS) || [])])) for (const w of [400, 500, 600, 700]) faces.push(`${w} 20px "${fam}"`);
    Promise.all(faces.map(f => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready).then(ready);
  }

  window.Explainer = { h, start, platform: PLATFORM, format: FORMAT, sizes: SIZES, theme: () => THEME_REPORT, fonts: F };
})();
