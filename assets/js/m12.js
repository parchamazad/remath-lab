/* ============================================================
   Remath Lab module 12 — The logistic map & chaos.
   Pure part (the rules, the cycle solver that follows the
   cascade, the generators, answers and solutions) is defined
   for every environment; the headless checker runs it without
   DOM and recomputes everything through its own implementations
   (its own cycle solver, its own long orbits, its own exact
   binary arithmetic).
   The interactive wiring below the guard is browser-only: five
   panels — one dial and its orbit, the cascade, the exponent
   through the dial, chaos that is not randomness, and a
   computer that can fake order.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  // A number that is not a measured quantity (a ratio, a count): the units rule leaves these alone.
  function pure(v, sig) { return '<span class="num" data-count="true">' + MP.fmt(v, sig) + '</span>'; }
  // Notation whose numbers are not measured quantities: declared unitless.
  function unitless(text) { return '<span class="num" data-unitless="true">' + text + '</span>'; }
  const fmt = MP.fmt;
  const NUM_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS_WORD = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  // a count in words (a count is not a measured quantity, so it takes no unit)
  function words(v) {
    if (v < NUM_WORD.length) return NUM_WORD[v];
    if (v < 100) return TENS_WORD[Math.floor(v / 10)] + (v % 10 ? '-' + NUM_WORD[v % 10] : '');
    return NUM_WORD[Math.floor(v / 100)] + ' hundred' + (v % 100 ? ' ' + words(v % 100) : '');
  }
  const SUB = { '0': '\u2080', '1': '\u2081', '2': '\u2082', '3': '\u2083', '4': '\u2084', '5': '\u2085', '6': '\u2086', '7': '\u2087', '8': '\u2088', '9': '\u2089' };
  const SUP_DIGIT = { '0': '\u2070', '1': '\u00B9', '2': '\u00B2', '3': '\u00B3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
  function sub(v) { return String(v).split('').map(function (c) { return SUB[c] || c; }).join(''); }
  // a power of ten with superscripts: -16 → "10⁻¹⁶"
  function ten(e) { return '10' + (e < 0 ? '\u207B' : '') + String(Math.abs(e)).split('').map(function (c) { return SUP_DIGIT[c] || c; }).join(''); }
  // a tiny number written as a power of ten: 1e-16 → "10⁻¹⁶", 5e-17 → "5 × 10⁻¹⁷"
  function tiny(v) {
    const e = Math.floor(Math.log10(v)), m = Math.round(v / Math.pow(10, e));
    return m === 1 ? ten(e) : m + ' × ' + ten(e);
  }
  // a value printed to a fixed number of decimals
  function dec(v, digits) { return Number(v.toFixed(digits)); }
  // a number as a solution may print it: at most six digits in all and six decimal places (the site's rule for solutions), a value
  // below 0.0001 as a power of ten
  function sol(v, sig) {
    const a = Math.abs(v), most = sig || 6;
    if (a !== 0 && a < 1e-4) return MP.sci(v, Math.min(most, 4));
    const ints = a >= 1 ? Math.floor(Math.log10(a)) + 1 : 0, decimals = Math.max(0, Math.min(6 - ints, most - ints));
    return decimals ? MP.fmt(Number(v.toFixed(decimals))) : String(Math.round(v)).replace('-', '\u2212');
  }
  // A formula hint is a seeded coin flip: about half the prompts state the rule the question tests,
  // the rest leave it to the solution, which always shows it.
  function wantsHint(rng) { return rng() < 0.5; }
  const PURE = ' (It is a pure number.)';
  const PCT = ' (Give it as a percentage.)';

  /* ---------- the rules ---------- */
  const log = Math.log, abs = Math.abs, sqrt = Math.sqrt, asin = Math.asin, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  const hump = function (x, r) { return r * x * (1 - x); };
  const humpSlope = function (x, r) { return r * (1 - 2 * x); };
  const sine = function (x, r) { return r * sin(PI * x); };
  const sineSlope = function (x, r) { return r * PI * cos(PI * x); };
  const MAPS = {
    hump: { f: hump, slope: humpSlope, first: 2, top: 4, name: 'the hump' },
    sine: { f: sine, slope: sineSlope, first: 0.5, top: 1, name: 'the sine map' }
  };
  // the hump's orbit from x0: the start and `count` further values
  function orbit(r, x0, count) {
    const out = [x0];
    let x = x0;
    for (let k = 0; k < count; k++) { x = hump(x, r); out.push(x); }
    return out;
  }
  // x ← 2x mod 1, carried out exactly as a computer does: both operations are exact in double precision
  function doublingOrbit(x0, count) {
    const out = [x0];
    let x = x0;
    for (let k = 0; k < count; k++) { x = (2 * x) % 1; out.push(x); }
    return out;
  }
  // the step at which that orbit lands on exactly 0 (0 if it does not within 200 steps)
  function doublingZero(x0) {
    let x = x0, k = 0;
    while (x !== 0 && k < 200) { x = (2 * x) % 1; k++; }
    return x === 0 ? k : 0;
  }
  // the binary digits of a decimal fraction num/den, as a string (the exact orbit of the doubling map on it is a shift of these)
  function binaryOf(num, den, count) {
    let out = '', rem = num;
    for (let k = 0; k < count; k++) { rem *= 2; out += rem >= den ? '1' : '0'; if (rem >= den) rem -= den; }
    return out;
  }
  // the step at which the hump's orbit from x0 first leaves 0 to 1 (0 if it does not within `most` steps)
  function exitStep(r, x0, most) {
    let x = x0;
    for (let k = 1; k <= most; k++) { x = hump(x, r); if (x < 0 || x > 1) return k; }
    return 0;
  }
  // the share of its time an orbit of the hump at r = 4 spends below x
  function share(x) { return 2 / PI * asin(sqrt(x)); }
  // by what factor one step multiplies a small gap beside x on the orbit at dial r
  function stretch(r, x) { return Math.abs(r * (1 - 2 * x)); }
  // the Lyapunov exponent as an average along the orbit: `skip` steps thrown away, then `steps` measured
  function lyapunov(r, x0, skip, steps) {
    let x = x0, s = 0;
    for (let k = 0; k < skip; k++) x = hump(x, r);
    for (let k = 0; k < steps; k++) { s += log(abs(r * (1 - 2 * x))); x = r * x * (1 - x); }
    return s / steps;
  }
  // the first step at which two orbits of the hump from x0 and x0 + gap are more than `size` apart
  function spreadStep(r, x0, gap, size, most) {
    let a = x0, b = x0 + gap;
    for (let k = 1; k <= most; k++) { a = hump(a, r); b = hump(b, r); if (Math.abs(a - b) > size) return k; }
    return 0;
  }
  // the least period of the values an orbit settles onto, or 0 when none up to `most` is found
  function periodOf(values, most) {
    const last = values.length - 1;
    for (let p = 1; p <= most; p++) {
      let same = true;
      for (let j = 1; j <= 3 && same; j++) same = abs(values[last - j * p] - values[last]) < 1e-9;
      if (same) return p;
    }
    return 0;
  }

  /* ---------- cycles followed along the dial, and where they change ----------
     A cycle of period p that passes through x = 0.5 at the parameter R is followed to any nearby
     parameter by Newton's method on f ∘ f ∘ … ∘ f (x) = x, in small steps of the dial.  Where the
     product of its slopes passes −1 it gives way to a cycle of twice the period (a doubling value);
     where it passes +1 it is born (the opening of a window). */
  const DR = 0.00002;
  function iterateN(f, r, x, times) { for (let k = 0; k < times; k++) x = f(x, r); return x; }
  // Newton's method for a point of the period-p cycle near x, at the parameter r
  function newtonPoint(map, r, x, p) {
    for (let i = 0; i < 80; i++) {
      let y = x, d = 1;
      for (let k = 0; k < p; k++) { d *= map.slope(y, r); y = map.f(y, r); }
      const dx = (y - x) / (d - 1);
      x -= dx;
      if (!(Math.abs(dx) > 1e-13)) break;
    }
    return x;
  }
  // the points of that cycle at the parameter r, followed from R in steps of the dial
  function cycleAt(map, R, r, p, pts) {
    let cur = pts;
    if (!cur) { cur = []; let x = 0.5; for (let k = 0; k < p; k++) { cur.push(x); x = map.f(x, R); } }
    const steps = Math.max(1, Math.ceil(Math.abs(r - R) / DR));
    for (let s = 1; s <= steps; s++) {
      const rr = R + (r - R) * s / steps;
      cur = cur.map(function (x) { return newtonPoint(map, rr, x, p); });
    }
    return cur;
  }
  function cycleSlope(map, r, pts) {
    let s = 1;
    pts.forEach(function (x) { s *= map.slope(x, r); });
    return s;
  }
  // the exponent of a cycle: the average of ln|f′| over its points
  function cycleExponent(map, r, pts) { return Math.log(Math.abs(cycleSlope(map, r, pts))) / pts.length; }
  // the least period of the orbit of 0.5 at the parameter r, or 0 if it does not return within `most` steps
  function leastPeriod(map, r, most) {
    let x = 0.5;
    for (let k = 1; k <= most; k++) { x = map.f(x, r); if (abs(x - 0.5) < 1e-9) return k; }
    return 0;
  }
  // the next parameter above `from` at which the orbit of 0.5 returns to 0.5 after `p` steps
  function superstable(map, p, from, upTo) {
    const g = function (r) { return iterateN(map.f, r, 0.5, p) - 0.5; };
    let a = from + 2e-5, b = NaN, prev = a, sPrev = Math.sign(g(a));
    for (let r = a + 1e-5; r <= upTo; r += 1e-5) {
      const s = Math.sign(g(r));
      if (s !== sPrev) { b = r; a = prev; break; }
      prev = r; sPrev = s;
    }
    if (!(b > a)) return NaN;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (Math.sign(g(m)) === sPrev) a = m; else b = m; }
    return (a + b) / 2;
  }
  // every parameter between lo and hi at which 0.5 lies on a cycle whose least period is exactly p
  function superstableAll(map, p, lo, hi) {
    const g = function (r) { return iterateN(map.f, r, 0.5, p) - 0.5; };
    const out = [];
    let prev = lo, sPrev = Math.sign(g(lo));
    for (let r = lo + 1e-5; r <= hi; r += 1e-5) {
      const s = Math.sign(g(r));
      if (s !== sPrev && s && sPrev) {
        let a = prev, b = r, s0 = sPrev;
        for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (Math.sign(g(m)) === s0) a = m; else b = m; }
        const root = (a + b) / 2;
        if (leastPeriod(map, root, p) === p) out.push(root);
      }
      if (s) { prev = r; sPrev = s; }
    }
    return out;
  }
  // the first parameter above R at which the period-p cycle through 0.5 has a slope product below −1
  function losesHold(map, R, p, rEnd) {
    let rGood = R, good = cycleAt(map, R, R, p), bad = NaN;
    for (let r = R + DR; r <= rEnd + 1e-12; r += DR) {
      const q = cycleAt(map, rGood, r, p, good);
      if (cycleSlope(map, r, q) < -1) { bad = r; break; }
      rGood = r; good = q;
    }
    if (!(bad > rGood)) return NaN;
    for (let i = 0; i < 60; i++) {
      const m = (rGood + bad) / 2, q = cycleAt(map, rGood, m, p, good);
      if (cycleSlope(map, m, q) < -1) bad = m; else { rGood = m; good = q; }
    }
    return (rGood + bad) / 2;
  }
  // the last parameter below R at which the period-p cycle through 0.5 exists with a slope product below 1: where it was born
  function opensAt(map, R, p) {
    let rGood = R, good = cycleAt(map, R, R, p), bad = NaN;
    // the cycle exists, is attracting, and is a cycle of exactly period p (not a shorter cycle traversed twice)
    const lives = function (r, q) {
      if (!(cycleSlope(map, r, q) < 1) || !(abs(iterateN(map.f, r, q[0], p) - q[0]) < 1e-10)) return false;
      for (let d = 1; d < p; d++) if (p % d === 0 && abs(iterateN(map.f, r, q[0], d) - q[0]) < 1e-9) return false;
      return true;
    };
    for (let r = R - DR; r > R - 0.06; r -= DR) {
      const q = cycleAt(map, rGood, r, p, good);
      if (!lives(r, q)) { bad = r; break; }
      rGood = r; good = q;
    }
    if (!(bad < rGood)) return NaN;
    for (let i = 0; i < 60; i++) {
      const m = (rGood + bad) / 2, q = cycleAt(map, rGood, m, p, good);
      if (lives(m, q)) { rGood = m; good = q; } else bad = m;
    }
    return (rGood + bad) / 2;
  }
  // the period-doubling cascade of a map: its superstable parameters R₀, R₁, …, its doubling values r₁, r₂, …,
  // the ratios of successive gaps and the point the doubling values pile up at
  const CASCADE = {};
  function cascade(key) {
    if (CASCADE[key]) return CASCADE[key];
    const map = MAPS[key], count = 7;
    const R = [map.first];
    R.push(key === 'hump' ? 1 + Math.sqrt(5) : superstable(map, 2, R[0], map.top));
    for (let k = 2; k <= count; k++) R.push(superstable(map, Math.pow(2, k), R[k - 1], map.top));
    // the doubling values are followed for the hump, whose dial the page turns; the sine map is shown for its ratios alone
    const r = [];
    if (key === 'hump') for (let k = 1; k <= count - 1; k++) r.push(losesHold(map, R[k - 1], Math.pow(2, k - 1), R[k]));
    const gapList = function (list) { const g = []; for (let k = 1; k < list.length; k++) g.push(list[k] - list[k - 1]); return g; };
    const ratioList = function (g) { const q = []; for (let k = 1; k < g.length; k++) q.push(g[k - 1] / g[k]); return q; };
    const gaps = gapList(r), ratios = ratioList(gaps), Rgaps = gapList(R), Rratios = ratioList(Rgaps);
    const last = ratios.length - 1, lastR = Rratios.length - 1;
    // the point the values pile up at, read off the last gap and the last ratio: last value + last gap ÷ (ratio − 1)
    const pile = function (list, g, q, i) { return list[list.length - 1] + g[g.length - 1] / (q[i] - 1); };
    CASCADE[key] = { R: R, r: r, gaps: gaps, ratios: ratios, Rgaps: Rgaps, Rratios: Rratios, limit: r.length ? pile(r, gaps, ratios, last) : NaN, Rlimit: pile(R, Rgaps, Rratios, lastR) };
    return CASCADE[key];
  }
  // the widest window of cycles of a prime period p above the pile-up point: where it opens, the parameter at which its
  // cycle passes through 0.5, and where that cycle doubles. Only prime periods are sought: a cycle of twice a prime's period
  // is born inside that prime's window by doubling, not out of chaos.
  const WINDOWS = {};
  function windowOf(key, p) {
    const id = key + p;
    if (WINDOWS[id]) return WINDOWS[id];
    const map = MAPS[key], c = cascade(key); let best = null;
    superstableAll(map, p, c.limit + 1e-5, map.top).forEach(function (R) {
      const open = opensAt(map, R, p), close = losesHold(map, R, p, R + 0.06);
      // a window runs from its birth to its first doubling, and its cycle passes through 0.5 strictly inside it
      if (open > c.limit && close > R + 1e-6 && R > open + 1e-6 && (!best || close - open > best.close - best.open)) best = { period: p, open: open, super: R, close: close };
    });
    WINDOWS[id] = best;
    return best;
  }

  /* ---------- what the exponent is at a given dial value ---------- */
  const LY_STARTS = [0.3, 0.6, 0.1234];
  const RUNS = {};
  // the long-run exponent of an orbit that never settles: the median of three long runs
  function exponentRun(r) {
    if (!(r in RUNS)) {
      const v = LY_STARTS.map(function (x0) { return lyapunov(r, x0, 10000, 10000000); }).sort(function (a, b) { return a - b; });
      RUNS[r] = v[1];
    }
    return RUNS[r];
  }
  function near(v, list, tol) {
    for (let k = 0; k < list.length; k++) if (Math.abs(v - list[k]) <= (tol || 1e-9)) return k;
    return -1;
  }
  // the cycle an ordinary start (0.3) settles onto at r, or null when it does not settle within the steps followed:
  // its points are polished by Newton's method so that its exponent is exact and not a reading off an orbit
  function settled(r) {
    const c = cascade('hump'), map = MAPS.hump;
    if (!(r > 0) || r > 4) return null;
    if (r <= 1) return { period: 1, pts: [0], slope: r, lambda: log(abs(r)) };
    if (r <= c.r[0]) return { period: 1, pts: [1 - 1 / r], slope: 2 - r, lambda: log(abs(2 - r)) };
    const o = orbit(r, 0.3, 6000), p = periodOf(o, 64);
    if (!p) return null;
    const pts = o.slice(o.length - p).map(function (x) { return newtonPoint(map, r, x, p); }), s = cycleSlope(map, r, pts);
    return Math.abs(s) < 1 ? { period: p, pts: pts, slope: s, lambda: log(abs(s)) / p } : null;
  }
  // what the lab and the page print for the exponent at r: exactly 0 at a doubling value, minus infinity
  // where a cycle passes through the top of the hump, the exact average on a cycle, and a long run elsewhere
  function exponentAt(r, quick) {
    const c = cascade('hump');
    if (near(r, c.r) >= 0) return { lambda: 0, kind: 'doubling' };
    // at r = 4 the exponent is ln 2 exactly: the map x ← 4x(1 − x) is the doubling map in disguise. It is not measured by
    // running the orbit, because a computer's orbit there is captured sooner or later by a fixed point.
    if (near(r, [4]) >= 0) return { lambda: Math.LN2, kind: 'exact' };
    if (near(r, c.R) >= 0) return { lambda: -Infinity, kind: 'superstable' };
    const w = windowOf('hump', 3);
    if (w && near(r, [w.super, w.close]) >= 0) return near(r, [w.close]) >= 0 ? { lambda: 0, kind: 'doubling' } : { lambda: -Infinity, kind: 'superstable' };
    const s = settled(r);
    if (s) return { lambda: s.lambda, kind: 'cycle', period: s.period };
    return { lambda: quick ? lyapunov(r, 0.3, 500, 60000) : exponentRun(r), kind: 'run' };
  }

  /* ============================================================
     PRACTICE — twelve generators
     ============================================================ */

  /* ---------- typed phrases, for the word drills ----------
     A drill offers its outcomes as short phrases. A typed answer names the outcome whose phrase it contains;
     phrases match at the start of a word, one ending in a digit does not match a longer number ("period 1" in "period 16"), hyphens count as spaces, and a phrase that a negation governs is not read
     (module 05 of the checker's rules for graders: MP.markNegation). */
  function typed(s, ph) {
    let i = s.indexOf(ph);
    while (i >= 0) {
      const end = s.slice(i + ph.length);
      if (!/[a-z0-9]/i.test(s[i - 1]) && !(/\d$/.test(ph) && /^(?:\d|\.\d)/.test(end))) return i;
      i = s.indexOf(ph, i + 1);
    }
    return -1;
  }
  const soften = function (ph) { return ph.toLowerCase().replace(/[\u2010-\u2013]/g, ' ').replace(/-/g, ' '); };
  // every phrase of the table that is typed, with its span and whether a negation governs it
  function phraseHits(raw, table) {
    const s = MP.typedText(raw), hits = [];
    table.forEach(function (pair) {
      pair[1].forEach(function (ph) {
        const key = soften(ph), i = typed(s, key);
        if (i >= 0) hits.push({ label: pair[0], from: i, to: i + key.length });
      });
    });
    // a phrase lying inside a longer one of another label ("euler" inside "improved euler") is dropped
    const kept = hits.filter(function (h) { return !hits.some(function (g) { return g !== h && g.label !== h.label && g.from <= h.from && g.to >= h.to && g.to - g.from > h.to - h.from; }); });
    MP.markNegation(s, kept);
    return kept;
  }
  // the labels named without a negation, each once
  function plainLabels(raw, table) {
    const out = [];
    phraseHits(raw, table).forEach(function (h) { if (!h.negated && out.indexOf(h.label) < 0) out.push(h.label); });
    return out;
  }
  // the label a typed answer names: one plain phrase names its label; if nothing is plain and every label but one is
  // negated, that one is named ("not A or B" names the third of three); a single negation alone names none
  function drillLabel(raw, table) {
    const own = plainLabels(raw, table);
    if (own.length) return own.length === 1 ? own[0] : '';
    const negated = [];
    phraseHits(raw, table).forEach(function (h) { if (negated.indexOf(h.label) < 0) negated.push(h.label); });
    const labels = [];
    table.forEach(function (pair) { if (labels.indexOf(pair[0]) < 0) labels.push(pair[0]); });
    const left = labels.filter(function (l) { return negated.indexOf(l) < 0; });
    return negated.length && left.length === 1 ? left[0] : '';
  }

  /* ---------- Practice 1 — the ratio of two successive gaps of the cascade ---------- */
  const GR_ASK = [
    ' By how many times is the gap from {a} to {b} longer than the gap from {b} to {c}?',
    ' Work out ({b} − {a}) ÷ ({c} − {b}): the gap from {a} to {b} divided by the gap from {b} to {c}.',
    ' Each gap is a multiple of the next one. For the gaps from {a} to {b} and from {b} to {c}, what is that multiple?',
    ' Find the ratio of two successive gaps, from {a} to {b} and then from {b} to {c}: the earlier divided by the later.'
  ];
  const GR_PLACE = [' The gap from {a} to {b} is how many times the gap from {b} to {c}?', ' Divide the gap from {a} to {b} by the gap from {b} to {c}.'];
  function genGapRatio(rng) {
    for (let t = 0; t < 100; t++) {
      const key = MP.pick(rng, ['hump', 'sine']), c = cascade(key), digits = MP.pick(rng, [6, 7]);
      const list = key === 'hump' ? c.r : c.R, letter = key === 'hump' ? 'r' : 'R';
      const i = MP.rangeInt(rng, 1, list.length - 2);                      // the gaps (list[i − 1], list[i]) and (list[i], list[i + 1])
      const shown = [list[i - 1], list[i], list[i + 1]].map(function (v) { return Number(v.toFixed(digits)); });
      const answer = (shown[1] - shown[0]) / (shown[2] - shown[1]), truth = (key === 'hump' ? c.ratios : c.Rratios)[i - 1];
      if (Math.abs(answer - truth) > 0.001) continue;                      // the printed digits must be enough to find the ratio to three decimals
      const name = function (k) { return letter + sub(key === 'hump' ? k + 1 : k); };   // the page counts doubling values from r₁ and the sine map's parameters from R₀
      const filled = function (text) { return text.replace(/\{a\}/g, name(i - 1)).replace(/\{b\}/g, name(i)).replace(/\{c\}/g, name(i + 1)); };
      const ask = filled(MP.pick(rng, GR_ASK));
      const values = [name(i - 1), name(i), name(i + 1)].map(function (nm, k) { return unitless(nm + ' = ' + shown[k].toFixed(digits)); });
      const prompt = (key === 'hump'
        ? 'The period-doubling cascade of the hump ' + unitless('x ← r x(1 − x)') + ' has three of its doubling values at '
        : 'In the cascade of the sine map ' + unitless('x ← r sin(πx)') + ', the cycles of period ' + unitless('1, 2, 4, 8, …') + ' pass through ' + unitless('x = 0.5') + ' at three successive parameters, ') +
        values[0] + ', ' + values[1] + ' and ' + values[2] + ' (to ' + words(digits) + ' decimals).' + ask + ' (Give it to three decimals, or better.)';
      const g1 = shown[1] - shown[0], g2 = shown[2] - shown[1];
      // the solution prints each gap with six decimal places at most, a smaller one as a power of ten: the prompt's seventh decimal is too fine for a solution
      const gapText = sol;
      const solution =
        '<p><strong>≈ ' + unitless(fmt(answer, 4)) + '.</strong></p>' +
        '<p>The gaps are ' + unitless(name(i) + ' − ' + name(i - 1) + ' = ' + gapText(g1)) + ' and ' + unitless(name(i + 1) + ' − ' + name(i) + ' = ' + gapText(g2)) + ', so the ratio is ' +
        unitless(gapText(g1) + ' ÷ ' + gapText(g2)) + ' ≈ ' + unitless(fmt(answer, 4)) + '.</p>' +
        '<p>Each ratio is one of the multiples that approach Feigenbaum’s constant ' + unitless('4.6692') + ', and no one of them is that constant: it is a limit.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-gap-ratio', tag: 'the cascade', params: { map: key, i: i, digits: digits, shown: shown }, prompt: prompt, answer: answer, unitless: true, tol: 0.0015, solution: solution };
    }
  }

  /* ---------- Practice 2 — where the values pile up, read off one ratio ---------- */
  const GL_ASK = {
    pile: [' Assuming each gap is that multiple of the next one, at what value do they pile up?', ' On that assumption, estimate the value these parameters approach.', ' Assuming the gaps go on shrinking by that multiple, where is the accumulation point?'],
    above: [' Assuming each gap is that multiple of the next one, how far above {b} is the point where they pile up?', ' On that assumption, estimate the distance from {b} to the accumulation point.'],
    below: [' Assuming each gap is that multiple of the next one, how far below {t}, the top of the dial, do they pile up?', ' On that assumption, how far below {t}, the top of the dial, is the accumulation point?']
  };
  function genLimit(rng) {
    for (let t = 0; t < 100; t++) {
      const key = MP.pick(rng, ['hump', 'sine']), c = cascade(key), digits = MP.pick(rng, [6, 7]), hint = wantsHint(rng), form = MP.pick(rng, ['pile', 'above', 'below']);
      const list = key === 'hump' ? c.r : c.R, letter = key === 'hump' ? 'r' : 'R', top = MAPS[key].top;
      const k = MP.rangeInt(rng, 2, 4);                                          // three stages only: later gaps are too small for their printed digits to give a ratio
      const shown = [list[k - 2], list[k - 1], list[k]].map(function (v) { return Number(v.toFixed(digits)); });
      const multiple = Number(((shown[1] - shown[0]) / (shown[2] - shown[1])).toFixed(4)), gap = shown[2] - shown[1];
      const pile = shown[2] + gap / (multiple - 1);
      const answer = form === 'pile' ? pile : form === 'above' ? pile - shown[2] : top - pile;
      const name = function (j) { return letter + sub(key === 'hump' ? j + 1 : j); };   // numbered as the page numbers them: r₁, r₂, … and R₀, R₁, …
      const ask = MP.pick(rng, GL_ASK[form]).replace(/\{b\}/g, name(k)).replace(/\{t\}/g, unitless(letter + ' = ' + fmt(top)));
      const which = key === 'hump' ? 'doubling values of the hump ' + unitless('x ← r x(1 − x)') : 'parameters at which the cycles of period ' + unitless('1, 2, 4, 8, …') + ' of the sine map ' + unitless('x ← r sin(πx)') + ' pass through ' + unitless('x = 0.5');
      // a solution prints no number longer than six digits, so a dial value in the threes is asked for to five decimals
      const places = key === 'hump' && form === 'pile' ? 5 : 6;
      const prompt = 'Three successive ' + which + ' are ' + unitless(name(k - 2) + ' = ' + shown[0].toFixed(digits)) + ', ' + unitless(name(k - 1) + ' = ' + shown[1].toFixed(digits)) + ' and ' + unitless(name(k) + ' = ' + shown[2].toFixed(digits)) +
        ' (to ' + words(digits) + ' decimals), and the gap from ' + name(k - 2) + ' to ' + name(k - 1) + ' is ' + unitless(fmt(multiple, 5)) + ' times the gap from ' + name(k - 1) + ' to ' + name(k) + '.' + ask +
        (hint ? ' (' + unitless('when each gap is m times smaller than the one before, all the gaps still to come add up to gap ÷ (m − 1), so the pile-up point is last value + gap ÷ (m − 1)') + ')' : '') +
        ' (Give it to ' + words(places) + ' decimals.)';
      const work = n(name(k) + ' + (' + name(k) + ' − ' + name(k - 1) + ') ÷ (' + fmt(multiple, 5) + ' − 1)') + ' = ' + n(name(k) + ' + ' + sol(gap) + ' ÷ ' + fmt(multiple - 1, 5)) + ' ≈ ' + unitless(sol(pile));
      const truth = key === 'hump' ? c.limit : c.Rlimit, short = pile < truth - 5e-7, exact = Math.abs(pile - truth) < 5e-7;
      const said = exact ? 'That is the pile-up point itself, ' + unitless(sol(truth)) + '.'
        : short ? 'It falls short of the true pile-up point, ' + unitless(sol(truth)) + ', by ' + unitless(sol(truth - pile)) + ': this ratio is still well above the limit, and only the later ratios give the point.'
          : 'It runs past the true pile-up point, ' + unitless(sol(truth)) + ', by ' + unitless(sol(pile - truth)) + ': this ratio is still below the limit, and only the later ratios give the point.';
      const solution = form === 'pile'
        ? '<p><strong>≈ ' + unitless(sol(answer)) + '.</strong></p><p>The gaps still to come, each smaller than the one before by that multiple m, add up to gap ÷ (m − 1): ' + work + '.</p><p>' + said + '</p>'
        : '<p><strong>≈ ' + unitless(sol(answer)) + '.</strong></p><p>The gaps still to come, each smaller than the one before by that multiple m, add up to gap ÷ (m − 1): ' + work + '. ' +
          (form === 'above' ? 'So the pile-up point lies that far above ' + name(k) + '.' : 'The top of the dial is ' + unitless(fmt(top, 6)) + ', and ' + n(fmt(top, 6) + ' − ' + sol(pile)) + ' ≈ ' + unitless(sol(answer)) + ' lies between it and the pile-up point.') + '</p><p>' + said + '</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-limit', tag: 'Feigenbaum’s constant', params: { map: key, k: k, digits: digits, form: form, hint: hint }, prompt: prompt, answer: answer, unitless: true, tol: 0.00001, solution: solution };
    }
  }

  /* ---------- Practice 3 — a window of order inside the chaotic stretch ---------- */
  const WN_ASK = {
    width: [' How wide is the stretch of dial over which an ordinary start settles onto a cycle of that period?', ' Over what width of dial does the cycle of that period attract?'],
    middle: [' What dial value lies halfway between the opening and the value at which the cycle doubles?', ' Find the middle of the stretch from the opening to the doubling of the cycle.'],
    above: [' How far above the pile-up point of the cascade does this window open?', ' This window opens how far beyond the point where the doubling values pile up?'],
    share: [' The chaotic stretch runs from the pile-up point to the top of the dial. What percentage of it lies between this window’s opening and the doubling of its cycle?', ' Take the part of this window from its opening to the doubling of its cycle. What percentage is that of the stretch from the pile-up point to the top of the dial, ' + unitless('r = 4') + '?'],
    inside: [' How far into the window, from its opening, is the value at which its cycle passes through the top of the hump?', ' Its cycle passes through the top of the hump at some value inside the window. How far is that from the opening?'],
    left: [' How much of the dial lies above the opening, up to the top at ' + unitless('r = 4') + '?', ' How far below the top of the dial, ' + unitless('r = 4') + ', does this window open?']
  };
  function genWindow(rng) {
    for (let t = 0; t < 100; t++) {
      const form = MP.pick(rng, ['width', 'middle', 'above', 'share', 'inside', 'left']), hint = wantsHint(rng);
      // the window of period seven is a two-thousandth of the dial wide: its width and the place of its centre are not asked for
      const p = form === 'left' ? 3 : (form === 'width' || form === 'inside') ? MP.pick(rng, [3, 5]) : MP.pick(rng, [3, 5, 7]);
      const w = windowOf('hump', p), c = cascade('hump'), pile = Number(c.limit.toFixed(6));
      const open = Number(w.open.toFixed(6)), close = Number(w.close.toFixed(6)), sup = Number(w.super.toFixed(6));
      const answer = form === 'width' ? close - open : form === 'middle' ? (open + close) / 2 : form === 'above' ? open - pile : form === 'share' ? 100 * (close - open) / (4 - pile) : form === 'inside' ? sup - open : 4 - open;
      const ask = MP.pick(rng, WN_ASK[form]);
      const prompt = 'Inside the chaotic stretch of the hump ' + unitless('x ← r x(1 − x)') + ' a window of order opens: cycles of period ' + pure(p) + ' are born at ' + unitless('r = ' + open.toFixed(6)) +
        (p === 3 ? ' (which is ' + unitless('1 + √8') + ' exactly)' : '') + ', pass through ' + unitless('x = 0.5') + ' at ' + unitless('r = ' + sup.toFixed(6)) + ' and double in period at ' + unitless('r = ' + close.toFixed(6)) +
        ' (all to six decimals). The doubling values of the cascade pile up at about ' + unitless(pile.toFixed(6)) + '.' + ask +
        (hint && form !== 'left' ? ' (' + unitless(form === 'width' ? 'the window runs from its opening to the value at which its cycle doubles' : form === 'middle' ? 'the middle is the mean of the two ends' : form === 'inside' ? 'subtract the opening from the value with x = 0.5' : form === 'above' ? 'subtract the pile-up point from the opening' : 'the window’s share is its width divided by the whole stretch') + ')' : '') +
        (form === 'share' ? PCT : PURE);
      const lead = '<p><strong>' + (form === 'share' ? '≈ ' + n(sol(answer, 4) + '%') : '≈ ' + unitless(sol(answer))) + '.</strong></p>';
      // a solution prints no number longer than six digits, and these values have seven: the lines are marked as approximations
      const work = form === 'width' ? n(sol(close) + ' − ' + sol(open)) + ' ≈ ' + unitless(sol(answer))
        : form === 'middle' ? n('(' + sol(open) + ' + ' + sol(close) + ') ÷ 2') + ' ≈ ' + unitless(sol(answer))
          : form === 'above' ? n(sol(open) + ' − ' + sol(pile)) + ' ≈ ' + unitless(sol(answer))
            : form === 'share' ? n('(' + sol(close) + ' − ' + sol(open) + ') ÷ (' + fmt(4, 6) + ' − ' + sol(pile) + ')') + ' ≈ ' + unitless(sol(answer / 100, 4)) + ', or ' + n(sol(answer, 4) + '%')
              : form === 'inside' ? n(sol(sup) + ' − ' + sol(open)) + ' ≈ ' + unitless(sol(answer))
                : n(fmt(4, 6) + ' − ' + sol(open)) + ' ≈ ' + unitless(sol(answer));
      const why = 'Past its pile-up point the dial is not chaotic all the way: windows of order lie inside the chaotic stretch, at least one for every period from three up. Inside this one an ordinary start settles onto a cycle again, until the cycle doubles and the window’s own cascade runs to chaos.';
      const solution = lead + '<p>' + work + '.</p><p>' + why + '</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-window', tag: 'windows of order', params: { period: p, form: form, hint: hint }, prompt: prompt, answer: answer, unit: form === 'share' ? '%' : undefined, unitless: form !== 'share', solution: solution };
    }
  }

  /* ---------- Practice 4 — the exponent on a cycle, exactly ---------- */
  const EC_ASK = [' What is its Lyapunov exponent?', ' Find ' + unitless('λ') + ' for this cycle.', ' Work out the exponent of the hump on this cycle.'];
  const EC_TWO = [3.02, 3.04, 3.06, 3.08, 3.1, 3.12, 3.14, 3.16, 3.18, 3.2, 3.22, 3.24, 3.26, 3.28, 3.3, 3.32, 3.34, 3.36, 3.38, 3.4, 3.42, 3.44];
  const EC_THREE = [3.83, 3.835, 3.84], EC_FOUR = [3.46, 3.48, 3.5, 3.52, 3.54];
  function genExponentCycle(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['two', 'three', 'four']), hint = wantsHint(rng), ask = MP.pick(rng, EC_ASK);
      let prompt, solution, params, r, product;
      if (family === 'two') {
        r = MP.pick(rng, EC_TWO);
        product = 5 - (r - 1) * (r - 1);
        params = { family: family, r: r, hint: hint };
        prompt = 'The hump ' + unitless('x ← r x(1 − x)') + ' at ' + unitless('r = ' + fmt(r)) + ' settles onto a two-cycle, and the product of the slope ' + unitless('f′(x) = r(1 − 2x)') + ' at its two points is ' + unitless('5 − (r − 1)²') + '.' + ask +
          (hint ? ' (' + unitless('λ = ln|the product of the slopes| ÷ the period') + ')' : '') + ' (Give it per step.)';
        const answer2 = Math.log(Math.abs(product)) / 2;
        solution = '<p><strong>≈ ' + n(fmt(answer2, 4) + ' per step') + '.</strong></p><p>Here the product is ' + unitless('5 − (' + fmt(r) + ' − 1)²') + ' = ' + unitless(fmt(product, 4)) + '. ' +
          (Math.abs(product) < 1 ? 'Its size is below 1: the cycle attracts.' : 'Its size is past 1: the cycle repels.') + ' The exponent is the average of ' + unitless('ln|f′|') + ' around the cycle: ' + unitless('ln|' + fmt(product, 4) + '| ÷ 2') + ' ≈ ' + n(fmt(answer2, 4) + ' per step') + '.</p>';
        var answer = answer2;
      } else {
        const r = MP.pick(rng, family === 'three' ? EC_THREE : EC_FOUR), p = family === 'three' ? 3 : 4;
        const pts = settled(r).pts, shown = pts.map(function (x) { return Number(x.toFixed(6)); });
        product = 1;
        shown.forEach(function (x) { product *= r * (1 - 2 * x); });
        const answer2 = Math.log(Math.abs(product)) / p;
        params = { family: family, r: r, shown: shown, hint: hint };
        prompt = 'The hump ' + unitless('x ← r x(1 − x)') + ' at ' + unitless('r = ' + fmt(r)) + ' settles onto a cycle of period ' + pure(p) + ': ' + shown.map(function (x) { return unitless(fmt(x, 6)); }).join(' ⇄ ') + ' (to six digits), with slope ' + unitless('f′(x) = r(1 − 2x)') + '.' + ask +
          (hint ? ' (' + unitless('λ = ln|the product of the slopes around the cycle| ÷ the period') + ')' : '') + ' (Give it per step.)';
        const slopes = shown.map(function (x) { return r * (1 - 2 * x); });
        solution = '<p><strong>≈ ' + n(fmt(answer2, 4) + ' per step') + '.</strong></p><p>The slopes at the points of the cycle are ' + slopes.map(function (s) { return unitless(fmt(s, 4)); }).join(', ') + ', and their product is ' + unitless(fmt(product, 4)) +
          '. The exponent is the average of ' + unitless('ln|f′|') + ' around the cycle: ' + unitless('ln|' + fmt(product, 4) + '| ÷ ' + fmt(p)) + ' ≈ ' + n(fmt(answer2, 4) + ' per step') + '.</p>';
        answer = answer2;
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-exponent-cycle', tag: 'the exponent through the dial', params: params, prompt: prompt, answer: answer, unit: 'per step', tol: family === 'two' ? undefined : 0.002, solution: solution };
    }
  }

  /* ---------- Practice 5 — how many steps a better record buys ---------- */
  const PT_ASK = {
    more: [' About how many more steps does the better record buy before the gap reaches the same size?', ' Roughly how much longer, in steps, does the better record keep the gap below any given size?', ' Estimate the extra steps the better start is worth.'],
    steps: [' About how many steps until the gap is as wide as ' + unitless('0.1') + ', a tenth of the range?', ' Roughly how many steps does it take for the gap to reach ' + unitless('0.1') + '?', ' Estimate the number of steps before the gap has grown to ' + unitless('0.1') + '.']
  };
  function genPrecisionTrade(rng) {
    for (let t = 0; t < 100; t++) {
      const form = MP.pick(rng, ['more', 'steps']), hint = wantsHint(rng), rate = MP.pick(rng, [4, 3.7, 3.9]);
      const lam = rate === 4 ? Math.LN2 : Number(exponentRun(rate).toFixed(4));
      let answer, prompt, extra, params;
      const where = rate === 4 ? 'r = 4' : 'r = ' + fmt(rate), law = rate === 4 ? 'λ = ln 2 ≈ 0.6931 per step' : 'λ ≈ ' + fmt(lam, 4) + ' per step, measured along a long orbit';
      const intro = 'At ' + unitless(where) + ', where ' + unitless(law) + ', a gap between two nearby orbits of the hump ' + unitless('x ← r x(1 − x)') + ' grows on average by the factor ' + unitless('e^λ') + ' at every step.';
      if (form === 'more') {
        const k = MP.rangeInt(rng, 1, 6);
        answer = k * Math.log(10) / lam;
        extra = ' One start is recorded with ' + words(k) + ' more correct decimal place' + (k === 1 ? '' : 's') + ' than another, so its error is ' + unitless(k === 1 ? '10' : ten(k)) + ' times smaller.';
        params = { family: form, rate: rate, lam: lam, k: k, hint: hint };
      } else {
        const e0 = MP.pick(rng, [[1e-3, '10\u207B\u00B3'], [1e-6, '10\u207B\u2076'], [1e-9, '10\u207B\u2079']]);
        answer = Math.log(0.1 / e0[0]) / lam;
        extra = ' Two orbits start ' + unitless(e0[1]) + ' apart.';
        params = { family: form, rate: rate, lam: lam, e0: e0[0], hint: hint };
      }
      const askText = MP.pick(rng, PT_ASK[form]);
      prompt = intro + extra + askText + (hint ? ' (' + unitless('steps = ln(how many times the gap must grow) ÷ λ') + ')' : '') + ' (Give it in steps.)';
      const times = form === 'more' ? Math.pow(10, params.k) : 0.1 / params.e0, many = form === 'more' ? (params.k === 1 ? '10' : ten(params.k)) : '', shownTimes = form === 'more' ? many : '0.1 ÷ ' + tiny(params.e0);
      const solution = '<p><strong>≈ ' + n(fmt(answer, 3) + ' steps') + '.</strong></p><p>On average the logarithm of a gap grows by ' + unitless('λ') + ' per step, so growing ' + (form === 'more' ? 'by the factor ' + unitless(many) : 'from ' + unitless(tiny(params.e0)) + ' to ' + unitless(fmt(0.1, 2))) + ' takes ' +
        n('ln(' + shownTimes + ') ÷ ' + fmt(lam, 4)) + ' ≈ ' + n(fmt(answer, 3) + ' steps') + (form === 'more' ? ' more' : '') + '.</p>' +
        '<p>So a record ten times better buys about ' + unitless('ln 10 ÷ λ ≈ ' + fmt(Math.LN10 / lam, 3)) + ' steps at this rate; at ' + unitless('r = 4') + ', ' + unitless('ln 10 ÷ ln 2 ≈ 3.322') + ' steps. However fine the record, the forecast is short.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-precision-trade', tag: 'sensitive dependence', params: params, prompt: prompt, answer: answer, unit: 'steps', solution: solution };
    }
  }

  /* ---------- Practice 6 — the share of an orbit's time spent in part of the range ---------- */
  const SH_X = [0.05, 0.1, 0.125, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 0.9];
  const SH_PAIRS = [[0.2, 0.4], [0.4, 0.6], [0.25, 0.5], [0.5, 0.75], [0.1, 0.3], [0.6, 0.9], [0.4, 0.8], [0.3, 0.7], [0.2, 0.6], [0.5, 0.8]];
  const SH_TAILS = [0.05, 0.1, 0.125, 0.2, 0.25];
  const SH_ASK = [' What share of its time does it spend {where}?', ' What share of its values fall {where}?', ' In the long run, what share of its time is spent {where}?'];
  const SH_HINT = {
    above: 'the share above x is 1 minus the share below x',
    between: 'subtract the share below the lower end from the share below the upper end',
    outside: 'the two tails are equal: double the share below the lower end'
  };
  function genShare(rng) {
    for (let t = 0; t < 100; t++) {
      const form = MP.pick(rng, ['below', 'above', 'between', 'outside']);
      const x = form === 'between' ? MP.pick(rng, SH_PAIRS) : MP.pick(rng, form === 'outside' ? SH_TAILS : SH_X);
      const hint = form === 'below' ? undefined : wantsHint(rng);
      let where, value, work;
      const S = function (v) { return '(2 ÷ π) arcsin √' + fmt(v, 4); }, tail = function (v) { return unitless(fmt(share(v), 4)); };
      if (form === 'below') { where = 'below ' + unitless(fmt(x, 4)); value = share(x); work = unitless(S(x)) + ' ≈ ' + tail(x); }
      else if (form === 'above') { where = 'above ' + unitless(fmt(x, 4)); value = 1 - share(x); work = unitless(S(x)) + ' ≈ ' + tail(x) + ', and ' + n('1 − ' + fmt(share(x), 4)) + ' ≈ ' + unitless(fmt(value, 4)); }
      else if (form === 'between') { where = 'between ' + unitless(fmt(x[0], 4)) + ' and ' + unitless(fmt(x[1], 4)); value = share(x[1]) - share(x[0]); work = unitless(S(x[0])) + ' ≈ ' + tail(x[0]) + ' and ' + unitless(S(x[1])) + ' ≈ ' + tail(x[1]) + ', and ' + n(fmt(share(x[1]), 4) + ' − ' + fmt(share(x[0]), 4)) + ' ≈ ' + unitless(fmt(value, 4)); }
      else { where = 'below ' + unitless(fmt(x, 4)) + ' or above ' + unitless(fmt(1 - x, 4)); value = 2 * share(x); work = unitless(S(x)) + ' ≈ ' + tail(x) + ', and the two tails are equal: ' + n('2 × ' + fmt(share(x), 4)) + ' ≈ ' + unitless(fmt(value, 4)); }
      const answer = 100 * value;
      const prompt = 'At ' + unitless('r = 4') + ' an ordinary orbit of the hump ' + unitless('x ← r x(1 − x)') + ' never settles and never leaves the range, yet where it spends its time is predictable: the share of its time spent below ' + unitless('x') +
        ' is ' + unitless('(2 ÷ π) arcsin √x') + '.' + MP.pick(rng, SH_ASK).replace('{where}', where) +
        (hint ? ' (' + unitless(SH_HINT[form]) + ')' : '') + PCT;
      const solution =
        '<p><strong>≈ ' + n(fmt(answer, 4) + '%') + '.</strong></p>' +
        '<p>Here ' + work + ', which as a percentage is ' + n(fmt(answer, 4) + '%') + '.</p>' +
        '<p>The same start always gives the same orbit, and almost every start gives these same shares. Chaotic is not random: in the aggregate the orbit is predictable, and only in detail is it not.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-share', tag: 'chaotic is not random', params: { form: form, x: x, hint: hint }, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- Practice 7 — by what factor one step multiplies a gap ---------- */
  const ST_R = [2.5, 3, 3.2, 3.5, 3.6, 3.7, 3.9, 4], ST_X = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.45, 0.55, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
  const ST_ASK = [' By what factor does the next step multiply the gap?', ' After one step the gap is how many times its former size?', ' Find the factor by which one step stretches or squeezes the gap.'];
  function genStretch(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, ST_R), x = MP.pick(rng, ST_X), hint = wantsHint(rng), signed = r * (1 - 2 * x), answer = Math.abs(signed);
      const prompt = 'A tiny gap sits beside ' + unitless('x = ' + fmt(x, 4)) + ' on an orbit of the hump ' + unitless('x ← r x(1 − x)') + ' at ' + unitless('r = ' + fmt(r)) + '.' + MP.pick(rng, ST_ASK) +
        (hint ? ' (' + unitless('one step multiplies it by |f′(x)|, and f′(x) = r(1 − 2x)') + ')' : '') + PURE;
      const solution =
        '<p><strong>' + unitless(fmt(answer, 4)) + '.</strong></p>' +
        '<p>The slope of the hump is ' + unitless('f′(x) = r(1 − 2x)') + ', which here is ' + n(fmt(r) + ' × (1 − 2 × ' + fmt(x, 4) + ')') + ' = ' + unitless(fmt(signed, 4)) + '. A gap is multiplied by the size of that slope: by ' + unitless(fmt(answer, 4)) + '.</p>' +
        '<p>' + (answer > 1 ? 'That step stretches the gap.' : answer < 1 ? 'That step squeezes the gap.' : 'That step leaves the gap as it was.') +
        ' Along a chaotic orbit some steps stretch a gap and others squeeze it; only the average of ' + unitless('ln|f′|') + ' says which wins.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-stretch', tag: 'the exponent through the dial', params: { r: r, x: x, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 8 — the doubling map on a computer, from a dyadic start ---------- */
  const DY_STARTS = [[1, 3], [3, 3], [5, 3], [7, 3], [1, 4], [3, 4], [5, 4], [7, 4], [9, 4], [11, 4], [13, 4], [15, 4], [1, 5], [5, 5], [7, 5], [11, 5], [13, 5], [19, 5], [21, 5], [25, 5], [27, 5], [31, 5],
    [1, 6], [9, 6], [17, 6], [21, 6], [27, 6]];
  const ORDINAL = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
  const stepCount = function (k) { return words(k) + (k === 1 ? ' step' : ' steps'); };
  function genDyadic(rng) {
    for (let t = 0; t < 100; t++) {
      const s = MP.pick(rng, DY_STARTS), m = s[0], p = s[1], form = MP.pick(rng, ['zero', 'value']), hint = wantsHint(rng);
      const x0 = m / Math.pow(2, p), bits = '0.' + binaryOf(m, Math.pow(2, p), p).replace(/0+$/, '');
      const place = bits.length - 2;                                           // the place of the last 1: that many binary digits the start has
      if (form === 'value' && place < 2) continue;
      const k = form === 'value' ? MP.rangeInt(rng, 1, place - 1) : 0;
      const after = form === 'value' ? (Math.pow(2, k) * m % Math.pow(2, p)) / Math.pow(2, p) : 0;
      const answer = form === 'zero' ? place : after;
      const prompt = 'The doubling map ' + unitless('x ← 2x mod 1') + ' is carried out on a computer, started from ' + unitless('x₀ = ' + fmt(x0, 7)) + ', which in binary is ' + unitless(bits) + '.' +
        (form === 'zero' ? MP.pick(rng, [' After how many steps does the computer’s orbit land on exactly 0?', ' How many steps does the computer take to reach exactly 0?', ' At which step does its value become exactly 0?'])
          : ' What value does the computer’s orbit have after ' + stepCount(k) + '?') +
        (hint ? ' (' + unitless('each step shifts the binary digits one place left and drops what passes the point') + ')' : '') + (form === 'zero' ? ' (Give it in steps.)' : PURE);
      const zeroAt = doublingZero(0.3);
      const solution = form === 'zero'
        ? '<p><strong>' + pure(place, 2) + ' steps.</strong></p><p>In binary each step shifts the digits one place left and drops what passes the point. The start ' + unitless(bits) + ' has its last 1 in its ' + ORDINAL[place] + ' place, so after ' + stepCount(place) + ' nothing is left: the computer’s value is exactly ' + unitless('0') + ', and stays there.</p>' +
          '<p>A decimal such as ' + unitless('0.3') + ' is not a dyadic fraction, so its true orbit never reaches 0. But a computer stores it to a finite number of binary digits, and from ' + unitless('0.3') + ' the computer’s orbit lands on exactly 0 at step ' + pure(zeroAt, 2) + ': the computer can fake order.</p>'
        : '<p><strong>' + unitless(fmt(after, 7)) + '.</strong></p><p>Each step shifts the binary digits one place left and drops what passes the point. After ' + stepCount(k) + ' the start ' + unitless(bits) + ' has become ' + unitless('0.' + binaryOf(Math.pow(2, k) * m % Math.pow(2, p), Math.pow(2, p), place - k)) + ', which is ' + unitless(fmt(after, 7)) + '.</p>' +
          '<p>Every value the computer holds is exact here, because the start is a dyadic fraction. A start such as ' + unitless('0.3') + ' is stored only to a finite number of binary digits, and its computer orbit lands on exactly 0 at step ' + pure(zeroAt, 2) + ', though the true orbit of ' + unitless('0.3') + ' never does.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-dyadic', tag: 'a computer can fake order', params: { m: m, p: p, form: form, k: k, hint: hint }, prompt: prompt, answer: answer, unit: form === 'zero' ? 'steps' : undefined, unitless: form !== 'zero', solution: solution };
    }
  }

  /* ---------- Practice 9 — when an orbit past r = 4 leaves the range ---------- */
  const EX_R = [4.5, 4.3, 4.2, 4.1, 4.05, 4.02, 4.01, 4.005], EX_X = [0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 0.9];
  const EX_ASK = [' At which step does the orbit first leave that range?', ' After how many steps is a value outside 0 to 1?', ' When does the orbit first go beyond the range?'];
  // the step is a fact about the first few values, and must not hang on the last digit of the arithmetic
  function exitStepStable(r, x0) {
    const step = exitStep(r, x0, 40);
    if (step < 2 || step > 25) return 0;
    const others = [exitStep(r * (1 + 4e-15), x0 * (1 + 4e-15), 40), exitStep(r * (1 - 4e-15), x0 * (1 - 4e-15), 40),
      (function () { let x = x0; for (let k = 1; k <= 40; k++) { x = r * (x - x * x); if (x < 0 || x > 1) return k; } return 0; })()];
    return others.every(function (v) { return v === step; }) ? step : 0;
  }
  function genExit(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, EX_R), x0 = MP.pick(rng, EX_X), step = exitStepStable(r, x0);
      if (!step) continue;
      const o = orbit(r, x0, step), answer = step, before = o.slice(1, step);
      // the values before it leaves: all of them when there are few, the first two and the last two when there are many
      const listed = before.length <= 4 ? before : before.slice(0, 2).concat([NaN], before.slice(-2));
      const chain = unitless(fmt(x0)) + listed.map(function (v) { return Number.isNaN(v) ? ' → …' : ' → ' + unitless(fmt(v, 4)); }).join('') + ', and at step ' + words(step) + ' it is ' + unitless(fmt(o[step], 4)) + ', outside the range';
      const prompt = 'The hump ' + unitless('x ← r x(1 − x)') + ' keeps every value between ' + unitless('0') + ' and ' + unitless('1') + ' only while ' + unitless('r ≤ 4') + '. It is run at ' + unitless('r = ' + fmt(r)) + ', from ' + unitless('x₀ = ' + fmt(x0)) + '.' +
        MP.pick(rng, EX_ASK) + ' (Give it in steps.)';
      const solution =
        '<p><strong>' + pure(step, 2) + ' steps.</strong></p>' +
        '<p>Past ' + unitless('r = 4') + ' the top of the hump, ' + unitless('r ÷ 4') + ', is above ' + unitless('1') + ', so the map can produce values it cannot keep. The orbit from this start runs ' + chain + '.</p>' +
        '<p>From there the orbit runs off to infinity: past ' + unitless('r = 4') + ' the map no longer describes a quantity that stays in proportion to the room left.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'lc-exit-step', tag: 'what the map is not', params: { r: r, x0: x0 }, prompt: prompt, answer: answer, unit: 'steps', solution: solution };
    }
  }

  /* ---------- Practice 10 — the period a dial value settles onto (outcome drill) ---------- */
  const PD_OUT = ['period 1', 'period 2', 'period 4', 'period 8'];
  const PD_BANDS = [
    [[1.2, 1.5, 1.8, 2.1, 2.4, 2.5, 2.6, 2.8, 2.9], 'below the first doubling value'],
    [[3.05, 3.1, 3.2, 3.25, 3.3, 3.35, 3.4, 3.42, 3.44], 'between the first and second doubling values'],
    [[3.46, 3.48, 3.5, 3.52, 3.54], 'between the second and third doubling values'],
    [[3.546, 3.55, 3.555, 3.56, 3.562], 'between the third and fourth doubling values']
  ];
  const PD_ASK = [' Onto a cycle of what period does it settle?', ' What is the period of the cycle it settles onto?', ' Once it has settled, with what period does the orbit repeat?'];
  const PD_PHRASES = [
    ['period 1', ['period 1', 'period one', 'period of 1', 'a fixed point', 'fixed point', '1 cycle', 'one cycle', 'no oscillation', 'settles to a point', 'steady value', 'constant value']],
    ['period 2', ['period 2', 'period two', 'period of 2', '2 cycle', 'two cycle', 'two values', 'swings between two', 'flips between two', 'oscillates between two', 'two beat']],
    ['period 4', ['period 4', 'period four', 'period of 4', '4 cycle', 'four cycle', 'four values']],
    ['period 8', ['period 8', 'period eight', 'period of 8', '8 cycle', 'eight cycle', 'eight values']]
  ];
  const PD_LAW = 'Each doubling value is where the cycle born before it loses hold and a cycle of twice its period takes over: below the first the orbit settles onto the fixed point, then onto a two-cycle, a four-cycle, an eight-cycle, and so on.';
  function pdCheck(expected) {
    return function (u, raw) {
      const bare = /^\s*(?:(1|one)|(2|two)|(4|four)|(8|eight))\s*\.?\s*$/i.exec(String(raw));
      if (bare) return 'period ' + (bare[1] ? 1 : bare[2] ? 2 : bare[3] ? 4 : 8) === expected;
      if (/(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s\u2010-\u2013-]+(?:one|two|four|eight)\b/i.test(String(raw))) return false;   // "a thirty-two-cycle" is no two-cycle
      return drillLabel(String(raw).replace(/\bone cycle of\b/i, 'a cycle of'), PD_PHRASES) === expected;
    };
  }
  function genPeriod(rng) {
    const band = MP.rangeInt(rng, 0, 3), r = MP.pick(rng, PD_BANDS[band][0]), c = cascade('hump'), want = PD_OUT[band], turn = MP.rangeInt(rng, 0, PD_OUT.length - 1);
    const shown = PD_OUT.slice(turn).concat(PD_OUT.slice(0, turn));
    const prompt = 'The hump ' + unitless('x ← r x(1 − x)') + ' is run at ' + unitless('r = ' + fmt(r)) + ', ' + PD_BANDS[band][1] + ' ' + unitless('(' + ['r₁', 'r₂', 'r₃', 'r₄'].map(function (nm, k) { return nm + ' = ' + c.r[k].toFixed(6); }).join(', ') + ')') +
      ', from an ordinary start.' + MP.pick(rng, PD_ASK) + ' (' + shown.join(' — ') + ')';
    const solution = '<p><strong>' + want + '.</strong></p><p>' + PD_LAW + ' Here ' + unitless('r = ' + fmt(r)) + ' lies ' + PD_BANDS[band][1] + '.</p>';
    return { kind: 'lc-period', tag: 'the cascade', params: { band: band, r: r }, outcomes: PD_OUT.slice(), outcome: want, answer: 0, check: pdCheck(want), prompt: prompt, solution: solution };
  }

  /* ---------- Practice 11 — the sign of the exponent at a dial value (outcome drill) ---------- */
  const ES_OUT = ['negative', 'zero', 'minus infinity', 'positive'];
  const ES_KEYS = ['negative', 'zero', 'minus infinity', 'positive'];
  const ES_ASK = [' Which of these is its Lyapunov exponent λ?', ' Is its Lyapunov exponent negative, zero, minus infinity or positive?', ' Which describes its Lyapunov exponent λ?'];
  const ES_PHRASES = [
    ['negative', ['negative', 'below zero', 'less than zero', 'under zero', 'below 0', 'less than 0', 'under 0', '< 0', 'shrinks on average', 'contracts on average', 'net squeeze']],
    ['zero', ['zero', 'is 0', 'equals 0', '= 0', 'it is 0', 'exactly 0', 'neither positive nor negative', 'nil']],
    ['minus infinity', ['minus infinity', 'negative infinity', 'minus infinite', 'negative infinite', 'ln 0', 'without limit']],
    ['positive', ['positive', 'above zero', 'greater than zero', 'more than zero', 'over zero', 'above 0', 'greater than 0', 'more than 0', 'over 0', '> 0', 'stretches on average', 'net stretch']]
  ];
  const ES_WHY = {
    negative: 'The orbit settles onto a cycle that does not pass through the top of the hump, and around that cycle the slopes multiply to something below 1 in size. The average of ln|f′| around a cycle is the logarithm of that product divided by the period: negative.',
    zero: 'At a doubling value the slopes around the cycle multiply to exactly −1, whose size is 1. The logarithm of their product is ln 1 = 0, so the exponent is exactly 0. One cycle hands over to the next here, and on either side of this value the exponent is negative.',
    'minus infinity': 'The cycle passes through x = 0.5, the top of the hump, where the slope is 0. One term of the average is ln 0, and no number of finite terms can average it away: the exponent is minus infinity, not merely a large negative number.',
    positive: 'The orbit never settles onto a cycle and never leaves the range, so nearby starts fly apart for as long as the rule runs: on average each step stretches a gap, and the average of ln|f′| is positive. That is chaos.'
  };
  // every dial value named in a prompt, with what the prompt says of it; `u` wraps a number as unitless
  function esCases(u) {
    const c = cascade('hump'), w = windowOf('hump', 3), six = function (v) { return v.toFixed(6); };
    return {
      negative: [[2.8, 'where an ordinary start settles onto the fixed point'], [2.5, 'where an ordinary start settles onto the fixed point'], [3.2, 'where an ordinary start settles onto a two-cycle'],
        [3.4, 'where an ordinary start settles onto a two-cycle'], [3.5, 'where an ordinary start settles onto a four-cycle'], [3.56, 'where an ordinary start settles onto an eight-cycle'],
        [3.83, 'inside the period-' + u('3') + ' window, where an ordinary start settles onto a three-cycle'], [3.845, 'inside the period-' + u('3') + ' window, where an ordinary start settles onto a six-cycle']],
      zero: [[c.r[0], 'the first doubling value, where the fixed point’s slope ' + u('2 − r') + ' is exactly ' + u('−1') + ' and a two-cycle takes over'],
        [c.r[1], 'the second doubling value, ' + u('1 + √6') + ', where the two-cycle’s slopes multiply to exactly ' + u('−1')],
        [c.r[2], 'the third doubling value ' + u('r₃ = ' + six(c.r[2])) + ', where the four-cycle’s slopes multiply to exactly ' + u('−1')],
        [c.r[3], 'the fourth doubling value ' + u('r₄ = ' + six(c.r[3])) + ', where the eight-cycle’s slopes multiply to exactly ' + u('−1')],
        [c.r[4], 'the fifth doubling value ' + u('r₅ = ' + six(c.r[4])) + ', where the sixteen-cycle’s slopes multiply to exactly ' + u('−1')],
        [w.close, 'the value ' + u('r = ' + six(w.close)) + ' at which the three-cycle of the period-' + u('3') + ' window doubles, its slopes multiplying to exactly ' + u('−1')]],
      'minus infinity': [[2, 'where the orbit settles onto the fixed point ' + u('x = 0.5') + ', the very top of the hump, where the slope is ' + u('0')],
        [c.R[1], 'where the two-cycle passes through ' + u('x = 0.5') + ', the top of the hump, so one of its slopes is ' + u('0')],
        [c.R[2], 'where the four-cycle passes through ' + u('x = 0.5') + ', so one of its slopes is ' + u('0')],
        [w.super, 'inside the period-' + u('3') + ' window, where the three-cycle passes through ' + u('x = 0.5') + ', so one of its slopes is ' + u('0')]],
      positive: [[3.6, 'past the pile-up point of the doublings and outside every window, where the orbit never settles onto a cycle and never leaves the range'],
        [3.7, 'past the pile-up point of the doublings and outside every window, where the orbit never settles onto a cycle and never leaves the range'],
        [3.9, 'past the pile-up point of the doublings and outside every window, where the orbit never settles onto a cycle and never leaves the range'],
        [4, 'at the top of the dial, past the pile-up point and outside every window, where the orbit never settles onto a cycle and never leaves the range'],
        [3.62, 'past the pile-up point of the doublings and outside every window, where the orbit never settles onto a cycle and never leaves the range'],
        [3.95, 'past the pile-up point of the doublings and outside every window, where the orbit never settles onto a cycle and never leaves the range']]
    };
  }
  const shownR = function (r) { return Number.isInteger(r) ? fmt(r) : r.toFixed(6); };
  // signs typed as symbols are put into words first: "−∞" and "-infinity" are minus infinity, "λ<0" is "λ < 0"
  function esWords(raw) {
    return String(raw).replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠')
      .replace(/[-\u2010-\u2013\u2212]\s*(?:∞|infinity|inf\b)/gi, ' minus infinity ').replace(/\s*([<>=])\s*/g, ' $1 ');
  }
  function esCheck(expected) {
    return function (u, raw) { return (/^\s*0\s*$/.test(String(raw)) ? 'zero' : drillLabel(esWords(raw), ES_PHRASES)) === expected; };
  }
  function genExponentSign(rng) {
    const u = unitless, cases = esCases(u), key = MP.pick(rng, ES_KEYS), cs = MP.pick(rng, cases[key]), r = cs[0], turn = MP.rangeInt(rng, 0, ES_OUT.length - 1);
    const shown = ES_OUT.slice(turn).concat(ES_OUT.slice(0, turn));
    const prompt = 'The hump ' + u('x ← r x(1 − x)') + ' is run at ' + u('r = ' + shownR(r)) + ', ' + cs[1] + ', and the first steps are thrown away.' + MP.pick(rng, ES_ASK) + ' (' + shown.join(' — ') + ')';
    return { kind: 'lc-exponent-sign', tag: 'the exponent through the dial', params: { key: key, r: r }, outcomes: ES_OUT.slice(), outcome: key, answer: 0, check: esCheck(key),
      prompt: prompt, solution: '<p><strong>' + key + '.</strong></p><p>' + ES_WHY[key] + '</p>' };
  }

  /* ---------- Practice 12 — what an orbit does in the long run, from the dial alone (outcome drill) ---------- */
  const FT_OUT = ['it settles onto a cycle', 'it is chaotic', 'it runs off to infinity'];
  const FT_KEYS = ['settles', 'chaotic', 'runs off'];
  const FT_TEXT = { settles: 'it settles onto a cycle', chaotic: 'it is chaotic', 'runs off': 'it runs off to infinity' };
  const FT_ASK = [' In the long run, what does its orbit do?', ' What becomes of an ordinary start in the long run?', ' From the dial alone, say what the orbit does in the long run.'];
  const FT_PHRASES = [
    ['settles', ['settles', 'settle', 'cycle', 'periodic', 'fixed point', 'repeats', 'calm', 'closes in', 'converge', 'regular']],
    ['chaotic', ['chaotic', 'chaos', 'aperiodic']],
    ['runs off', ['runs off', 'runs away', 'to infinity', 'off to infinity', 'unbounded', 'escapes', 'diverges', 'leaves the range', 'without bound']]
  ];
  const FT_WHY = {
    settles: 'Below the pile-up point of the doublings the orbit settles onto a cycle whose period doubles at each doubling value; inside a window of order it settles onto a cycle again. A negative exponent goes with it.',
    chaotic: 'Past the pile-up point lies the chaotic stretch, broken by windows of order wide and narrow; outside every window the orbit never settles and never leaves the range, and nearby starts fly apart.',
    'runs off': 'The hump keeps every value between 0 and 1 only while r ≤ 4. Above 4 its top stands above 1, and an ordinary start soon produces a value the map cannot bring back: the orbit runs off to infinity.'
  };
  function ftCases(u) {
    const wild = 'past the pile-up point of the doublings and outside every window', gone = 'above ' + u('4') + ', where the top of the hump is above ' + u('1');
    return {
      settles: [[2.5, 'below the first doubling value'], [1.8, 'below the first doubling value'], [3.2, 'between the first and second doubling values'], [3.5, 'between the second and third doubling values'],
        [3.56, 'between the third and fourth doubling values'], [3.83, 'inside the period-' + u('3') + ' window'], [3.739, 'inside a window of period five']],
      chaotic: [[3.6, wild], [3.7, wild], [3.8, wild], [3.9, wild], [3.95, wild], [4, 'at the top of the dial, ' + wild]],
      'runs off': [[4.1, gone], [4.01, gone], [4.5, gone], [4.2, gone], [5, gone]]
    };
  }
  function ftCheck(expected) { return function (u, raw) { const name = drillLabel(raw, FT_PHRASES); return !!name && FT_TEXT[name] === expected; }; }
  function genFate(rng) {
    const u = unitless, cases = ftCases(u), key = MP.pick(rng, FT_KEYS), cs = MP.pick(rng, cases[key]), r = cs[0], turn = MP.rangeInt(rng, 0, 2);
    const shown = FT_OUT.slice(turn).concat(FT_OUT.slice(0, turn));
    const prompt = 'The hump ' + u('x ← r x(1 − x)') + ' is run at ' + u('r = ' + shownR(r)) + ', ' + cs[1] + ', from an ordinary start.' + MP.pick(rng, FT_ASK) + ' (' + shown.join(' — ') + ')';
    return { kind: 'lc-fate', tag: 'what the map is not', params: { key: key, r: r }, outcomes: FT_OUT.slice(), outcome: FT_TEXT[key], answer: 0, check: ftCheck(FT_TEXT[key]), prompt: prompt,
      solution: '<p><strong>' + FT_TEXT[key] + '.</strong></p><p>' + FT_WHY[key] + '</p>' };
  }

  /* ---------- placement generators — different functions from practice ---------- */
  const PS_R = [1.5, 2, 2.4, 2.5, 3, 3.2, 3.6, 4], PS_X = [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8];
  function p12Step(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, PS_R), x0 = MP.pick(rng, PS_X), answer = r * x0 * (1 - x0);
      if (!MP.terminatingShort(answer)) continue;
      const prompt = 'The map ' + unitless('x ← r x(1 − x)') + ' with ' + unitless('r = ' + fmt(r)) + ' is started at ' + unitless('x₀ = ' + fmt(x0)) + '.' +
        MP.pick(rng, [' What is the next value?', ' What does one step give?', ' Apply the rule once: what value comes out?']) + PURE;
      const solution = '<p>One step: ' + unitless('x₁ = r x₀(1 − x₀)') + ' = ' + n(fmt(r) + ' × ' + fmt(x0) + ' × (1 − ' + fmt(x0) + ')') + ' = ' + n(fmt(answer, 6)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p12-step', params: { r: r, x0: x0 }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  function p12Slope(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, [1.5, 2, 2.5, 3, 3.2, 3.5, 3.6, 4]), x = MP.pick(rng, [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9]), answer = r * (1 - 2 * x);
      const prompt = 'The hump ' + unitless('f(x) = r x(1 − x)') + ' has slope ' + unitless('f′(x) = r(1 − 2x)') + '.' +
        MP.pick(rng, [' What is its slope at ', ' Find f′ at ', ' Evaluate the slope at ']) + unitless('x = ' + fmt(x)) + ' with ' + unitless('r = ' + fmt(r)) + '?' + PURE;
      const solution = '<p>' + unitless('f′(x) = r(1 − 2x)') + ', which here is ' + n(fmt(r) + ' × (1 − 2 × ' + fmt(x) + ')') + ' = ' + n(fmt(answer, 6)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p12-slope', params: { r: r, x: x }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  function p12Mod(rng) {
    for (let t = 0; t < 100; t++) {
      const p = MP.pick(rng, [3, 4, 5]), m = MP.rangeInt(rng, 1, Math.pow(2, p) - 1), k = MP.rangeInt(rng, 1, p - 1), x0 = m / Math.pow(2, p);
      const answer = (Math.pow(2, k) * m % Math.pow(2, p)) / Math.pow(2, p);
      const prompt = 'The doubling map ' + unitless('x ← 2x mod 1') + ' doubles a number and drops the integer part. It is started at ' + unitless('x₀ = ' + fmt(x0, 7)) + '. What is its value after ' + stepCount(k) + '?' + PURE;
      const solution = '<p>In binary the start is ' + unitless('0.' + binaryOf(m, Math.pow(2, p), p).replace(/0+$/, '')) + '; each step shifts the digits left and drops the integer part. After ' + stepCount(k) + ' the value is ' + unitless(fmt(answer, 7)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p12-mod', params: { m: m, p: p, k: k }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  const PDW_TIMES = [100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000];
  function p12Doublings(rng) {
    for (let t = 0; t < 100; t++) {
      const growth = MP.pick(rng, [true, false]);
      if (growth) {
        const k = MP.rangeInt(rng, 3, 20), answer = Math.pow(2, k);
        const prompt = 'A quantity doubles at every step. After ' + words(k) + ' steps' + MP.pick(rng, [' by what factor has it grown?', ' what is it multiplied by?', ' it has been multiplied by what number?']) + PURE;
        const solution = '<p>Each step multiplies by ' + pure(2, 2) + ', so after ' + words(k) + ' steps the factor is ' + unitless('2^' + fmt(k)) + ' = ' + n(fmt(answer, 6)) + '.</p>';
        if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
        return { kind: 'p12-doublings', params: { growth: true, k: k }, prompt: prompt, answer: answer, unitless: true, solution: solution };
      }
      const e = MP.rangeInt(rng, 2, 9), ratio = Math.pow(10, e), answer = e * Math.LN10 / Math.LN2;
      const prompt = 'A quantity doubles at every step.' + MP.pick(rng, [' After how many steps has it grown ', ' How many steps does it take to grow ', ' How many steps until it has grown ']) + unitless(fmt(ratio, 4) + ' times') + '? (Give it in steps, to two decimals.)';
      const solution = '<p>Growing by ' + unitless(fmt(ratio, 4)) + ' means multiplying by ' + unitless('2ⁿ') + ' with ' + n('n = ln ' + fmt(ratio, 4) + ' ÷ ln 2') + ' ≈ ' + n(fmt(answer, 4) + ' steps') + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p12-doublings', params: { growth: false, e: e }, prompt: prompt, answer: answer, unit: 'steps', solution: solution };
    }
  }
  const PF_R = [1.25, 1.6, 2, 2.5, 4, 5, 8, 10, 3.2, 6.4, 1.28, 2.56, 12.5, 16, 20, 25, 40, 32, 3.125, 1.5625, 6.25, 1.6, 64, 1.28];
  function p12Fixed(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, PF_R), answer = 1 - 1 / r;
      if (!MP.terminatingShort(answer)) continue;
      const prompt = 'The map ' + unitless('x ← r x(1 − x)') + ' with ' + unitless('r = ' + fmt(r)) + ' has a fixed point other than ' + unitless('0') + '.' +
        MP.pick(rng, [' Where is it?', ' Find it.', ' At what value of x other than 0 does the map leave x unchanged?']) + PURE;
      const solution = '<p>Solve ' + unitless('r x(1 − x) = x') + ': apart from ' + unitless('x = 0') + ', that gives ' + unitless('x = 1 − 1 ÷ r') + ' = ' + n('1 − 1 ÷ ' + fmt(r)) + ' = ' + n(fmt(answer, 6)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p12-fixed', params: { r: r }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Feigenbaum's constant, read off the hump in many-digit arithmetic ----------
     The ratios of successive gaps approach a limit. In double precision the gaps of the late cascade are too small to
     give that limit to six decimals, so the superstable parameters R₀ … R₁₀ are found again in fixed point with 240
     binary digits, where a step of the map is one integer product, and the last ratio is taken. Beyond the cascade's
     own table each next parameter is looked for near one more gap, shrunk by a factor near the constant itself. */
  let FEIGENBAUM = null;
  function feigenbaum() {
    if (FEIGENBAUM !== null) return FEIGENBAUM;
    const S = 1n << 240n, HALF = S / 2n, LEVELS = 12;                       // the ratio at the twelfth level is within 3 × 10⁻⁸ of the limit
    // f^p(0.5) − 0.5 at the parameter R, both in fixed point, rounded to nearest
    const g = function (R, p) {
      let X = HALF;
      for (let k = 0; k < p; k++) X = (R * X * (S - X) + HALF * S) / (S * S);
      return X - HALF;
    };
    const sign = function (v) { return v > 0n ? 1 : v < 0n ? -1 : 0; };
    const exact = [2n * S];                                                   // R₀ = 2 exactly
    const rough = cascade('hump').R;                                          // R₁ … R₇ to about thirteen digits, from the cascade's own table
    for (let k = 1; k <= LEVELS; k++) {
      let guess;
      if (k < rough.length) guess = BigInt(Math.round(rough[k] * 1e12)) * (S / 10n ** 12n);
      else {
        // beyond the table: one more gap, shrunk by a factor near the constant itself
        const shrink = S * 4669n / 1000n, gap = (exact[k - 1] - exact[k - 2]) * S / shrink;
        guess = exact[k - 1] + gap;
      }
      // the table's values are good to a few digits in the tenth decimal; the nearest other root is further than that
      let lo = k < rough.length ? guess - S / 10n ** 7n : exact[k - 1] + (guess - exact[k - 1]) / 3n;
      let hi = k < rough.length ? guess + S / 10n ** 7n : guess + (guess - exact[k - 1]);
      const sLo = sign(g(lo, Math.pow(2, k)));
      for (let i = 0; i < 70; i++) {
        const mid = (lo + hi) / 2n;
        if (sign(g(mid, Math.pow(2, k))) === sLo) lo = mid; else hi = mid;
      }
      exact.push((lo + hi) / 2n);
    }
    FEIGENBAUM = Number((exact[LEVELS - 1] - exact[LEVELS - 2]) * 10n ** 12n / (exact[LEVELS] - exact[LEVELS - 1])) / 1e12;
    return FEIGENBAUM;
  }
  // the values of an r = 3.6 orbit after the first steps: its two bands
  function bandsAt(r, count, skip) {
    const o = orbit(r, 0.3, count).slice(skip).sort(function (a, b) { return a - b; });
    let gap = 0, at = 0;
    for (let k = 1; k < o.length; k++) if (o[k] - o[k - 1] > gap) { gap = o[k] - o[k - 1]; at = k; }
    return { low: o[0], high: o[o.length - 1], gapLow: o[at - 1], gapHigh: o[at], gap: gap };
  }
  // the share of its steps a long orbit spends between a and b, counted
  function shareCount(r, a, b, count, skip) {
    let x = 0.3, hits = 0;
    for (let k = 0; k < skip; k++) x = hump(x, r);
    for (let k = 0; k < count; k++) { x = hump(x, r); if (x < b && x >= a) hits++; }
    return hits / count;
  }
  // the exact n-th value of the doubling map's orbit of a fraction num/den: doubling is multiplication by 2, mod 1 the remainder over den
  function trueDouble(num, den, k) { return (Math.pow(2, k) * num % den) / den; }

  /* ---------- what the page's own worked examples compute ---------- */
  MP.defineCalc('doubling', function (k) { return cascade('hump').r[Math.round(k) - 1]; });                         // doubling(n): the n-th period-doubling value of the hump
  MP.defineCalc('superstableR', function (k) { return cascade('hump').R[Math.round(k)]; });                         // superstableR(n): where the cycle of period 2ⁿ passes through x = 0.5
  MP.defineCalc('gapRatio', function (k) { return cascade('hump').ratios[Math.round(k) - 1]; });                   // gapRatio(n): the gap from rₙ to rₙ₊₁ divided by the gap from rₙ₊₁ to rₙ₊₂
  MP.defineCalc('pileUp', function () { return cascade('hump').limit; });                                          // pileUp(): where the doubling values pile up
  MP.defineCalc('feigenbaum', function () { return feigenbaum(); });                                              // feigenbaum(): the limit of the ratios of successive gaps
  MP.defineCalc('sineR', function (k) { return cascade('sine').R[Math.round(k)]; });                               // sineR(n): where the sine map's cycle of period 2ⁿ passes through x = 0.5
  MP.defineCalc('sineRatio', function (k) { return cascade('sine').Rratios[Math.round(k) - 1]; });                 // sineRatio(n): the ratio of two successive gaps of those parameters
  MP.defineCalc('sinePileUp', function () { return cascade('sine').Rlimit; });                                     // sinePileUp(): where they pile up
  MP.defineCalc('windowOpen', function (p) { return windowOf('hump', Math.round(p)).open; });                      // windowOpen(p): where the widest window of period p opens
  MP.defineCalc('windowSuper', function (p) { return windowOf('hump', Math.round(p)).super; });                    // windowSuper(p): where its cycle passes through x = 0.5
  MP.defineCalc('windowClose', function (p) { return windowOf('hump', Math.round(p)).close; });                    // windowClose(p): where its cycle doubles
  MP.defineCalc('exponent', function (r) { return exponentAt(Number(r)).lambda; });                                // exponent(r): the Lyapunov exponent at r: exact on a cycle, a long run elsewhere
  MP.defineCalc('exponentCycle', function (r) { const s = settled(Number(r)); return s ? s.lambda : NaN; });       // exponentCycle(r): the exact exponent of the cycle an ordinary start settles onto at r
  MP.defineCalc('cyclePoint', function (r, which) { const s = settled(Number(r)); return s ? s.pts[Math.round(which) % s.period] : NaN; });   // cyclePoint(r, i): a point of that cycle
  MP.defineCalc('periodAt', function (r) { const s = settled(Number(r)); return s ? s.period : 0; });              // periodAt(r): its period
  MP.defineCalc('gapAtThree', function (k) { const o = orbit(3, 0.3, Math.round(k)); return Math.abs(o[o.length - 1] - o[o.length - 2]); });   // gapAtThree(n): two successive values at r = 3 from 0.3, n steps in
  MP.defineCalc('sensStep', function (gap) { return spreadStep(4, 0.3, Number(gap), 0.1, 200); });                 // sensStep(g): the step at which two r = 4 orbits from 0.3 and 0.3 + g are more than 0.1 apart
  MP.defineCalc('stepsPerTen', function (lambda) { return Math.LN10 / Number(lambda); });                          // stepsPerTen(λ): the steps a gap takes to grow ten times at rate λ
  MP.defineCalc('shareBelow', function (x) { return share(Number(x)); });                                          // shareBelow(x): the share of an r = 4 orbit's time spent below x
  MP.defineCalc('shareOutside', function (a) { return 2 * share(Number(a)); });                                    // shareOutside(a): the share spent below a or above 1 − a
  MP.defineCalc('shareBetween', function (a, b) { return share(Number(b)) - share(Number(a)); });                  // shareBetween(a, b): the share spent from a up to b
  MP.defineCalc('shareSim', function (a, b) { return shareCount(4, Number(a), Number(b), 2000000, 1000); });       // shareSim(a, b): the same share, counted along two million steps
  MP.defineCalc('bandLow', function () { return bandsAt(3.6, 20000, 1000).low; });                                 // bandLow(), bandHigh(), bandGapLow(), bandGapHigh(): the two bands of the r = 3.6 orbit
  MP.defineCalc('bandHigh', function () { return bandsAt(3.6, 20000, 1000).high; });
  MP.defineCalc('bandGapLow', function () { return bandsAt(3.6, 20000, 1000).gapLow; });
  MP.defineCalc('bandGapHigh', function () { return bandsAt(3.6, 20000, 1000).gapHigh; });
  MP.defineCalc('doubleZero', function (x0) { return doublingZero(Number(x0)); });                                 // doubleZero(x0): the step at which the computer's doubling-map orbit from x0 lands on exactly 0
  MP.defineCalc('doubleValue', function (x0, k) { return doublingOrbit(Number(x0), Math.round(k))[Math.round(k)]; });   // doubleValue(x0, k): the computer's k-th value
  MP.defineCalc('trueDouble', function (num, den, k) { return trueDouble(Math.round(num), Math.round(den), Math.round(k)); });   // trueDouble(num, den, k): the exact k-th value of the orbit of the fraction num/den
  MP.defineCalc('binaryOf', function (num, den, count) { return '0.' + binaryOf(Math.round(num), Math.round(den), Math.round(count)); }); // binaryOf(num, den, n): the first n binary digits of num/den
  MP.defineCalc('exitAt', function (r) { return exitStep(Number(r), 0.3, 300); });                                // exitAt(r): the step at which the orbit from 0.3 first leaves 0 to 1
  MP.defineCalc('exitValue', function (r, k) { return orbit(Number(r), 0.3, Math.round(k))[Math.round(k)]; });     // exitValue(r, k): the k-th value of that orbit

  MP.register('12', {
    title: 'The logistic map & chaos',
    placement: true,
    placementGens: [p12Step, p12Slope, p12Mod, p12Doublings, p12Fixed],
    exercises: [
      { id: 'lc-gap-ratio', gen: genGapRatio },
      { id: 'lc-limit', gen: genLimit },
      { id: 'lc-window', gen: genWindow },
      { id: 'lc-exponent-cycle', gen: genExponentCycle },
      { id: 'lc-precision-trade', gen: genPrecisionTrade },
      { id: 'lc-share', gen: genShare },
      { id: 'lc-stretch', gen: genStretch },
      { id: 'lc-dyadic', gen: genDyadic },
      { id: 'lc-exit-step', gen: genExit },
      { id: 'lc-period', gen: genPeriod },
      { id: 'lc-exponent-sign', gen: genExponentSign },
      { id: 'lc-fate', gen: genFate }
    ],
    sim: {
      hump: hump, humpSlope: humpSlope, sine: sine, sineSlope: sineSlope, MAPS: MAPS, orbit: orbit,
      doublingOrbit: doublingOrbit, doublingZero: doublingZero, binaryOf: binaryOf, trueDouble: trueDouble, exitStep: exitStep,
      share: share, shareCount: shareCount, stretch: stretch, lyapunov: lyapunov, spreadStep: spreadStep, periodOf: periodOf, bandsAt: bandsAt,
      iterateN: iterateN, newtonPoint: newtonPoint, cycleAt: cycleAt, cycleSlope: cycleSlope, cycleExponent: cycleExponent, leastPeriod: leastPeriod,
      superstable: superstable, superstableAll: superstableAll, losesHold: losesHold, opensAt: opensAt, cascade: cascade, windowOf: windowOf,
      settled: settled, exponentAt: exponentAt, exponentRun: exponentRun, feigenbaum: feigenbaum, tinyText: tiny
    }
  });

  /* ============================================================
     BROWSER PART — the page's lab: five panels
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['12'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '12' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1201,
      pass: 4,
      next: '13'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 1201,
      items: mod.exercises
    });
    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    const ACCENT = css('--accent'), INK = css('--ink'), SOFT = css('--ink-soft'), FAINT = css('--ink-faint');
    const PAPER = css('--paper'), UI_FONT = css('--font-ui'), MONO_FONT = css('--font-mono');
    // a label on a small plate of paper: a line passing behind it cannot strike it through
    function tag(P, text, x, y, style) {
      const st = style || {}, ctx = P.ctx, size = st.size || 11;
      ctx.font = size + 'px ' + (st.mono === false ? UI_FONT : MONO_FONT);
      const w = ctx.measureText(text).width;
      ctx.fillStyle = PAPER;
      ctx.fillRect((st.align === 'right' ? x - w : x) - 5, y - size / 2 - 3, w + 10, size + 6);
      P.label(text, x, y, st);
    }
    // one row of the band above the plot, where no curve is drawn: the longest of the given wordings that fits
    function band(P, y, options, style) {
      const ctx = P.ctx, room = P.W - P.m.l - P.m.r - 24;
      ctx.font = '11px ' + UI_FONT;
      let text = options[options.length - 1];
      for (let k = 0; k < options.length; k++) {
        if (ctx.measureText(options[k]).width <= room) { text = options[k]; break; }
      }
      tag(P, text, P.m.l + 8, y, style || { size: 11, color: SOFT, mono: false });
    }
    const el = function (id) { return document.getElementById(id); };
    // paint inside the frame only: a curve may leave the plot
    function clipped(P, paint) {
      const ctx = P.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(P.m.l, P.m.t, P.W - P.m.l - P.m.r, P.H - P.m.t - P.m.b);
      ctx.clip();
      paint();
      ctx.restore();
    }
    const put = function (id, text, unitId, unit) {
      el(id).textContent = text;
      if (unitId) { el(unitId).textContent = unit; el(unitId).style.display = unit ? '' : 'none'; }
    };
    // a slider's value read back on its own grid
    const snap = function (v, step) {
      const d = (String(step).split('.')[1] || '').length;
      return Number((Math.round(Number(v) / step) * step).toFixed(d));
    };
    // a readout value: a plain decimal while it is neither very small nor very large, a power of ten outside that
    const num = function (v, digits) {
      return v !== 0 && Number.isFinite(v) && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e6) ? MP.sci(v, digits) : MP.fmt(v, digits);
    };
    const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    const tenText = function (e) { return '10' + (e < 0 ? '\u207B' : '') + String(Math.abs(e)).split('').map(function (c) { return SUP[c]; }).join(''); };
    const MARGIN = { l: 48, r: 18, t: 44, b: 30 };
    const plainOf = function (html) { return String(html).replace(/<[^>]+>/g, ''); };
    const RULE_TEXT = 'x ← r x(1 − x)';
    const rText = function (r) { return 'r = ' + (Number.isInteger(r) ? String(r) : MP.fmt(r, 7)); };   // seven digits: 3.569692 is a doubling value, 3.57 is not
    const c = sim.cascade('hump'), w3 = sim.windowOf('hump', 3);
    const RNAME = ['r₁', 'r₂', 'r₃', 'r₄', 'r₅', 'r₆'];
    function press(sel, btn) {
      document.querySelectorAll(sel).forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
    }
    // a stop is lit only while its dial stands at that value, however the dial came there
    function light(attr, v) {
      document.querySelectorAll('[' + attr + ']').forEach(function (o) { o.setAttribute('aria-pressed', Math.abs(Number(o.getAttribute(attr)) - v) < 1e-9 ? 'true' : 'false'); });
    }
    // a row of buttons, one per stop of a dial; each sets the dial to that value
    function stops(mount, attr, labelId, list, set) {
      list.forEach(function (stop) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute(attr, String(stop[0]));
        b.innerHTML = unitless(stop[1]);
        b.addEventListener('click', function () { if (attr === 'data-exp-r') expLab.full = true; set(stop[0]); });
        el(mount).appendChild(b);
      });
      el(mount).setAttribute('role', 'group');
      el(mount).setAttribute('aria-labelledby', labelId);
    }

    const draw = {};
    let activeTab = 'dial';

    document.querySelectorAll('[data-lab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeTab = btn.getAttribute('data-lab');
        document.querySelectorAll('[data-lab]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        document.querySelectorAll('[data-lab-stage]').forEach(function (s) {
          s.style.display = s.getAttribute('data-lab-stage') === activeTab ? '' : 'none';
        });
        draw[activeTab]();
      });
    });

    /* ----- Panel 1: one dial, one orbit -----
       The hump at a chosen r from a chosen start: its values step by step, and the same orbit as a cobweb. Past a
       doubling value the cycle it settles onto has twice the period; past the pile-up point it may never settle. */
    const DIAL_DISCARD = 6000, DIAL_STEPS = 60, WEB_STEPS = 30;
    const dial = { r: 3.2, start: 0.3 };
    // what a dial value means for an ordinary start, in words
    function bandText(r) {
      if (!(r > 0)) return 'the dial is at or below zero: nothing moves toward a rest point but zero itself';
      if (r <= 1) return 'below 1: every orbit falls toward zero';
      if (r === c.r[0]) return 'at the first doubling value: the orbit closes in on the fixed point, too slowly to arrive in ' + DIAL_DISCARD + ' steps';
      if (r < c.r[0]) return 'below the first doubling value: the orbit settles onto the fixed point';
      if (r > 4) return 'beyond 4: the top of the hump stands above 1, and the orbit leaves the range';
      for (let k = 1; k < c.r.length; k++) {
        if (r <= c.r[k]) return 'between the doubling values ' + RNAME[k - 1] + ' and ' + RNAME[k] + ': the orbit settles onto a cycle of period ' + MP.fmt(Math.pow(2, k), 3);
      }
      if (r <= c.limit) return 'between the last doubling value and the pile-up point: the orbit settles onto a cycle of period 64';
      const s = sim.settled(r);
      return s ? 'past the pile-up point, inside a window of order: the orbit settles onto a cycle of period ' + s.period
        : 'past the pile-up point and outside every window: chaotic, never settling and never leaving the range';
    }
    function dialState() {
      const r = dial.r, x0 = dial.start;
      const long = sim.orbit(r, x0, DIAL_DISCARD), period = sim.periodOf(long, 64);
      // a cycle that repels is one no orbit settles onto: an exact start can sit on it (0.5 at r = 4 is one), and then it is said
      let holds = !!period;
      if (period) {
        let m = 1;
        for (let k = 1; k <= period; k++) m *= r * (1 - 2 * long[long.length - k]);
        holds = Math.abs(m) < 1;
      }
      // past r = 4 an orbit leaves the range and runs off to infinity within a few more steps: the series stops where it leaves the picture
      const o = sim.orbit(r, x0, DIAL_STEPS), bound = 2 * Math.max(1, r / 4) * 1.04;
      let keep = o.length;
      for (let k = 0; k < o.length; k++) if (!Number.isFinite(o[k]) || Math.abs(o[k]) > bound) { keep = Math.max(1, k); break; }
      return {
        r: r, x0: x0, o: o, keep: keep, period: period,
        fixed: r > 1 ? 1 - 1 / r : 0, slope: r > 1 ? 2 - r : r,
        exit: r > 4 ? sim.exitStep(r, x0, 300) : 0,
        band: period && !holds ? 'this exact start sits on a cycle of period ' + period + ' that repels: it stays there, and an ordinary start nearby would not' : bandText(r)
      };
    }
    function drawDialSeries() {
      const s = dialState(), P = MPUI.plot.frame(el('lab-dial-series'), { height: 320, margin: MARGIN });
      const top = Math.max(1, s.r / 4) * 1.04;
      P.setDomain(0, DIAL_STEPS, -0.04, top);
      P.clear();
      P.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60], yTicks: [0, 0.5, 1] });
      P.line([{ x: 0, y: 0 }, { x: DIAL_STEPS, y: 0 }], { color: FAINT, width: 1, dash: [2, 4] });
      if (s.fixed) P.line([{ x: 0, y: s.fixed }, { x: DIAL_STEPS, y: s.fixed }], { color: FAINT, width: 1, dash: [2, 4] });
      const pts = s.o.slice(0, s.keep).map(function (x, k) { return { x: k, y: x }; });
      clipped(P, function () { P.line(pts, { color: ACCENT, width: 2.2 }); });
      clipped(P, function () { pts.forEach(function (p) { P.dot(p.x, p.y, { r: 3, color: ACCENT, ring: true }); }); });
      const howFar = s.keep < s.o.length ? 'until the orbit left the picture, at step ' + (s.keep - 1) : 'the first ' + DIAL_STEPS + ' steps';
      band(P, 10, ['the hump ' + RULE_TEXT + ' at ' + rText(s.r) + ', from ' + MP.fmt(s.x0, 2) + ': ' + howFar + '; the dashed line marks the fixed point',
        rText(s.r) + ' from ' + MP.fmt(s.x0, 2) + ': ' + howFar, rText(s.r) + ': ' + howFar,
        rText(s.r) + (s.keep < s.o.length ? ': off the picture at step ' + (s.keep - 1) : ': ' + DIAL_STEPS + ' steps')]);
      band(P, 25, [s.period ? 'after ' + DIAL_DISCARD + ' steps thrown away the orbit repeats with period ' + s.period
        : 'after ' + DIAL_DISCARD + ' steps thrown away the orbit has not repeated with any period up to 64',
        s.period ? 'period ' + s.period + ' once the first ' + DIAL_DISCARD + ' steps are thrown away' : 'no period up to 64 once the first steps are thrown away',
        s.period ? 'period ' + s.period : 'no period found'], { size: 10, color: ACCENT, mono: false });
      P.aria('The values of the hump at ' + rText(s.r) + ' starting from ' + MP.fmt(s.x0, 2) + ': ' + s.o.slice(0, Math.min(13, s.keep)).map(function (x) { return MP.fmt(x, 3); }).join(', ') + ', and so on. ' + s.band + '.');
    }
    function drawDialWeb() {
      const s = dialState(), r = s.r, top = Math.max(1, r / 4) * 1.04;
      const Q = MPUI.plot.frame(el('lab-dial-web'), { height: 300, margin: { l: 48, r: 18, t: 44, b: 38 } });
      Q.setDomain(0, 1, 0, top);
      Q.clear();
      Q.grid({ xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.5, 1] });
      const curve = [];
      for (let j = 0; j <= 100; j++) { const x = j / 100; curve.push({ x: x, y: sim.hump(x, r) }); }
      clipped(Q, function () { Q.line(curve, { color: INK, width: 1.8 }); });
      Q.line([{ x: 0, y: 0 }, { x: 1, y: 1 }], { color: SOFT, width: 1.2, dash: [4, 4] });
      // the cobweb: from the start up to the rule, across to the diagonal, and so on
      const web = [];
      let x = s.x0;
      web.push({ x: x, y: x });
      for (let k = 0; k < WEB_STEPS; k++) {
        const y = sim.hump(x, r);
        if (!Number.isFinite(y) || Math.abs(y) > 2 * top) break;                  // the orbit has left the picture
        web.push({ x: x, y: y });
        web.push({ x: y, y: y });
        x = y;
      }
      clipped(Q, function () { Q.line(web, { color: ACCENT, width: 1.6 }); });
      Q.dot(s.x0, s.x0, { r: 4, color: ACCENT, ring: true });
      if (s.fixed) Q.dot(s.fixed, s.fixed, { r: 3.5, color: INK, ring: true });
      band(Q, 10, ['the same orbit as a cobweb: across to the rule, over to the diagonal, and so on, for ' + WEB_STEPS + ' steps',
        'the same orbit as a cobweb, ' + WEB_STEPS + ' steps', 'the same orbit as a cobweb']);
      band(Q, 25, [s.fixed ? 'the fixed point, where the rule crosses the diagonal, is at ' + MP.fmt(s.fixed, 4) + ' and the slope there is ' + MP.fmt(s.slope, 4) + ': ' + s.band
        : s.band, s.fixed ? 'x* = ' + MP.fmt(s.fixed, 4) + ', slope ' + MP.fmt(s.slope, 4) : 'no fixed point besides 0', s.fixed ? 'x* = ' + MP.fmt(s.fixed, 4) : 'no rest point but 0'],
        { size: 10, color: ACCENT, mono: false });
      Q.aria('The same orbit as a cobweb. ' + (s.fixed ? 'The fixed point is at ' + MP.fmt(s.fixed, 4) + ' with slope ' + MP.fmt(s.slope, 4) + '. ' : '') + s.band + '.');
    }
    draw.dial = function () { drawDialSeries(); drawDialWeb(); };
    function dialRead() {
      const s = dialState();
      put('lab-dial-rval', MP.fmt(s.r, 7));
      put('lab-dial-startval', MP.fmt(s.x0, 2));
      put('lab-dial-fixed', s.fixed ? MP.fmt(s.fixed, 4) : 'none besides 0');
      put('lab-dial-slope', MP.fmt(s.slope, 4));
      put('lab-dial-band', s.band);
      put('lab-dial-period', s.period ? String(s.period) : s.r === c.r[0] ? 'none yet: still closing in' : 'none up to 64', 'lab-dial-period-unit', s.period ? 'steps per cycle' : '');
      put('lab-dial-discarded', String(DIAL_DISCARD), 'lab-dial-discarded-unit', 'steps');
      el('lab-dial-exitrow').style.display = s.exit ? '' : 'none';
      if (s.exit) put('lab-dial-exit', String(s.exit), 'lab-dial-exit-unit', s.exit === 1 ? 'step' : 'steps');
      el('lab-dial-r-val').textContent = MP.fmt(s.r, 7);
      el('lab-dial-start-val').textContent = MP.fmt(s.x0, 2);
    }
    function setDial(r) { dial.r = r; el('lab-dial-r').value = String(r); light('data-dial-r', r); draw.dial(); dialRead(); }
    el('lab-dial-r').addEventListener('input', function () { setDial(snap(el('lab-dial-r').value, 0.005)); });
    el('lab-dial-start').addEventListener('input', function () { dial.start = snap(el('lab-dial-start').value, 0.05); draw.dial(); dialRead(); });
    stops('lab-dial-stops', 'data-dial-r', 'lab-dial-stops-label', [[2.5, '2.5'], [3, '3'], [3.2, '3.2'], [3.5, '3.5'], [3.55, '3.55'], [3.5698, '3.5698'], [3.6, '3.6'], [3.83, '3.83'], [3.9, '3.9'], [4, '4'], [4.01, '4.01']], setDial);

    /* ----- Panel 2: the cascade -----
       The bifurcation diagram: for each dial value, an orbit's values after the first steps are thrown away. Only what
       attracts is drawn; near a doubling value too few thrown-away steps leave a false width. */
    const CASCADE_RANGES = [['the whole dial, from 2.5 to 4', 2.5, 4], ['the first doublings, from 2.9 to 3.6', 2.9, 3.6], ['the doublings piling up, from 3.4 to 3.575', 3.4, 3.575],
      ['close to the pile-up point, from 3.54 to 3.5705', 3.54, 3.5705], ['the period-3 window, from 3.82 to 3.86', 3.82, 3.86]];
    const CASCADE_SKIP = [10, 30, 100, 300, 1000, 3000, 10000], CASCADE_KEPT = 200;
    const cascadeLab = { range: 0, skip: 2 };
    function cascadeTicks(rg) {
      const span = rg[2] - rg[1], step = span > 1 ? 0.25 : span > 0.3 ? 0.05 : span > 0.1 ? 0.01 : 0.005, out = [];
      for (let v = Math.ceil(rg[1] / step - 1e-9) * step; v <= rg[2] + 1e-9; v += step) out.push(Number(v.toFixed(6)));
      return out;
    }
    let cascadeCols = 0;
    function drawCascade() {
      const rg = CASCADE_RANGES[cascadeLab.range], skip = CASCADE_SKIP[cascadeLab.skip];
      const P = MPUI.plot.frame(el('lab-cascade'), { height: 380, margin: MARGIN }), ctx = P.ctx;
      cascadeCols = Math.max(120, Math.min(760, Math.round(P.W - P.m.l - P.m.r)));
      const step = (rg[2] - rg[1]) / (cascadeCols - 1);
      P.setDomain(rg[1], rg[2], 0, 1);
      P.clear();
      P.grid({ xTicks: cascadeTicks(rg), yTicks: [0, 0.25, 0.5, 0.75, 1] });
      // the doubling values, as thin lines
      c.r.forEach(function (v) {
        if (v > rg[1] && v < rg[2]) P.line([{ x: v, y: 0 }, { x: v, y: 1 }], { color: FAINT, width: 1, dash: [2, 4] });
      });
      ctx.fillStyle = ACCENT;
      // every column: one dial value, `skip` steps thrown away, then the values that follow
      for (let i = 0; i < cascadeCols; i++) {
        const r = Math.min(rg[1] + i * step, 4);
        let x = 0.3;
        for (let k = 0; k < skip; k++) x = sim.hump(x, r);
        for (let k = 0; k < CASCADE_KEPT; k++) { x = sim.hump(x, r); ctx.fillRect(P.sx(r) - 0.5, P.sy(x) - 0.5, 1.6, 1.6); }
      }
      const test = sim.orbit(3, 0.3, skip), apart = Math.abs(test[skip] - test[skip - 1]);
      band(P, 10, ['the bifurcation diagram over ' + rg[0] + ': each column an orbit from 0.3, with ' + skip + ' steps thrown away first and the next ' + CASCADE_KEPT + ' values kept',
        rg[0] + '; ' + skip + ' steps thrown away first, the next ' + CASCADE_KEPT + ' values kept', rg[0] + ', ' + skip + ' steps thrown away',
        'from ' + rg[1] + ' to ' + rg[2] + ': ' + skip + ' steps thrown away', skip + ' steps thrown away']);
      band(P, 25, ['only what attracts is drawn; thin lines mark the doubling values. At r = 3, with these ' + skip + ' steps discarded, two successive values are still ' + num(apart, 3) + ' apart, though the fixed point attracts',
        'only what attracts; at r = 3, ' + skip + ' discarded steps leave two values ' + num(apart, 3) + ' apart', 'only what attracts; at r = 3 the orbit is still ' + num(apart, 2) + ' wide',
        'at r = 3 the orbit is still ' + num(apart, 2) + ' wide'],
        { size: 10, color: ACCENT, mono: false });
      P.aria('The bifurcation diagram over ' + rg[0] + ', with ' + skip + ' steps thrown away first in each column. Only what attracts is drawn.');
    }
    function cascadeRead() {
      const rg = CASCADE_RANGES[cascadeLab.range], skip = CASCADE_SKIP[cascadeLab.skip];
      put('lab-cascade-range', rg[0]);
      put('lab-cascade-skipval', String(skip), 'lab-cascade-skipval-unit', 'steps');
      put('lab-cascade-cols', String(cascadeCols), 'lab-cascade-cols-unit', 'columns');
      put('lab-cascade-kept', String(CASCADE_KEPT), 'lab-cascade-kept-unit', 'values');
      const test = sim.orbit(3, 0.3, skip);
      put('lab-cascade-test', num(Math.abs(test[skip] - test[skip - 1]), 4));
      el('lab-cascade-skip-val').textContent = skip + ' steps';
    }
    document.querySelectorAll('[data-cascade-range]').forEach(function (btn) {
      btn.addEventListener('click', function () { cascadeLab.range = Number(btn.getAttribute('data-cascade-range')); press('[data-cascade-range]', btn); drawCascade(); cascadeRead(); });
    });
    el('lab-cascade-skip').addEventListener('input', function () { cascadeLab.skip = Math.round(Number(el('lab-cascade-skip').value)); drawCascade(); cascadeRead(); });
    draw.cascade = function () { drawCascade(); cascadeRead(); };                // the number of columns follows the width the picture is given

    /* ----- Panel 3: the exponent through the dial -----
       The Lyapunov exponent against r. On a cycle it is the exact average of ln|f′| around the cycle; where the orbit never
       settles it is read off a long run. At a doubling value it is exactly 0; where a cycle passes through the top of the
       hump it is minus infinity, and no finite number is printed in its place. */
    const expLab = { r: 3.6, full: true };
    const EXP_RUN = { skip: 500, steps: 60000 }, EXP_CURVE = [];
    function expCurve() {
      if (EXP_CURVE.length) return EXP_CURVE;
      for (let r = 2; r <= 4.0001; r += 0.004) {
        const v = Number(r.toFixed(4)), s = sim.settled(v);
        EXP_CURVE.push({ r: v, lambda: v === 4 ? Math.LN2 : s ? Math.max(s.lambda, -2.2) : sim.lyapunov(v, 0.3, EXP_RUN.skip, 20000) });
      }
      return EXP_CURVE;
    }
    function expKind(e) {
      return e.kind === 'doubling' ? 'a doubling value: the exponent is exactly 0'
        : e.kind === 'superstable' ? 'a cycle through the top of the hump: the exponent is minus infinity'
          : e.kind === 'exact' ? 'the top of the dial: the exponent is ln 2 exactly'
            : e.kind === 'cycle' ? 'the orbit settles onto a cycle of period ' + e.period + ': the exact average around it'
              : (e.lambda < 0 ? 'the orbit is settling, very slowly or onto a cycle longer than 64: the average over ' : 'the orbit never settles: the average over ') + (expLab.full ? 'three runs of ten million steps each, after ten thousand steps thrown away' : 'a run of ' + EXP_RUN.steps + ' steps after ' + EXP_RUN.skip + ' thrown away');
    }
    const EXP_FLOOR = -2.2, EXP_TOP = 1;
    function drawExponent() {
      const P = MPUI.plot.frame(el('lab-exp'), { height: 340, margin: MARGIN }), r = expLab.r;
      P.setDomain(2, 4, EXP_FLOOR, EXP_TOP);
      P.clear();
      const xt = [];
      for (let v = 2; v <= 4.0001; v += 0.25) xt.push(Number(v.toFixed(4)));
      P.grid({ xTicks: xt, yTicks: [-2, -1.5, -1, -0.5, 0, 0.5, 1] });
      P.line([{ x: 2, y: 0 }, { x: 4, y: 0 }], { color: FAINT, width: 1, dash: [2, 4] });
      const curve = expCurve().map(function (p) { return { x: p.r, y: Math.max(p.lambda, EXP_FLOOR) }; });
      clipped(P, function () { P.line(curve, { color: INK, width: 1.4 }); });
      // the doubling values, on the zero line
      c.r.forEach(function (v) { P.dot(v, 0, { r: 3.2, color: INK, ring: true }); });
      const e = expValue(), lam = Number.isFinite(e.lambda) ? Math.max(EXP_FLOOR, Math.min(EXP_TOP, e.lambda)) : EXP_FLOOR;
      clipped(P, function () { P.line([{ x: r, y: 0 }, { x: r, y: lam }], { color: ACCENT, width: 1.4, dash: [3, 3] }); });   // from the zero line to the reading
      clipped(P, function () { P.dot(r, lam, { r: 4.5, color: ACCENT, ring: true }); });
      const said = e.lambda === 0 ? 'exactly 0' : e.lambda === -Infinity ? 'minus infinity' : e.kind === 'exact' ? 'ln 2 = ' + MP.fmt(e.lambda, 4) + ', exactly' : 'about ' + MP.fmt(e.lambda, 3);
      band(P, 10, ['the Lyapunov exponent of the hump against r, from 2 to 4; dots mark the doubling values, where it is exactly 0; the curve runs off the bottom where a cycle passes through the top of the hump',
        'the Lyapunov exponent against r; dots mark the doubling values', 'the exponent against r']);
      band(P, 25, ['at ' + rText(r) + ' the exponent is ' + said + ': ' + expKind(e), rText(r) + ': λ = ' + said, rText(r) + ': ' + said], { size: 10, color: ACCENT, mono: false });
      P.aria('The Lyapunov exponent of the hump against r. At ' + rText(r) + ' the exponent is ' + said + '.');
    }
    // while the dial moves the reading comes from a short run; once it rests (the change event, or a stop button) from the long one
    function expValue() { return sim.exponentAt(expLab.r, !expLab.full); }
    function expRead() {
      const e = expValue();
      put('lab-exp-rval', MP.fmt(expLab.r, 7));
      put('lab-exp-kind', expKind(e));
      const special = e.lambda === 0 || e.lambda === -Infinity;
      put('lab-exp-lambda', e.lambda === 0 ? '0' : e.lambda === -Infinity ? '−∞' : MP.fmt(e.lambda, expLab.full ? 4 : 3), 'lab-exp-lambda-unit', special ? '' : 'per step');
      el('lab-exp-r-val').textContent = MP.fmt(expLab.r, 7);
    }
    function setExp(r) { expLab.r = r; el('lab-exp-r').value = String(Math.max(2, Math.min(4, r))); light('data-exp-r', r); drawExponent(); expRead(); }
    el('lab-exp-r').addEventListener('input', function () { expLab.full = false; setExp(snap(el('lab-exp-r').value, 0.001)); });
    el('lab-exp-r').addEventListener('change', function () { expLab.full = true; setExp(snap(el('lab-exp-r').value, 0.001)); });
    stops('lab-exp-stops', 'data-exp-r', 'lab-exp-stops-label', [[2, '2'], [c.R[1], '1 + √5'], [3, '3'], [c.R[2], '≈ ' + MP.fmt(c.R[2], 5)], [c.r[1], '1 + √6'], [3.2, '3.2'], [3.5, '3.5'], [c.r[2], 'r₃'], [3.6, '3.6'], [3.7, '3.7'], [w3.super, 'window centre'], [3.83, '3.83'], [3.845, '3.845'], [c.r[5], 'r₆'], [3.9, '3.9'], [4, '4']].sort(function (a, b) { return a[0] - b[0]; }), setExp);
    draw.exponent = drawExponent;

    /* ----- Panel 4: chaotic is not random -----
       The same start always gives the same orbit, and where a long orbit spends its time is predictable. At r = 4 the
       share of time spent below x is (2 ÷ π) arcsin √x. At r = 3.6 the orbit is chaotic and still keeps to two bands. */
    const BINS = 20, COUNT = 20000;
    const patternLab = { r: 4 };
    function patternState() {
      const r = patternLab.r, o = sim.orbit(r, 0.3, COUNT + 1000).slice(1000), bins = new Array(BINS).fill(0);
      o.forEach(function (x) { if (x >= 0 && x < 1) bins[Math.min(BINS - 1, Math.floor(x * BINS))]++; });
      const model = [];
      for (let b = 0; b < BINS; b++) model.push(r === 4 ? sim.share((b + 1) / BINS) - sim.share(b / BINS) : NaN);
      const again = sim.orbit(r, 0.3, COUNT + 1000).slice(1000);
      let same = true;
      for (let k = 0; k < o.length; k++) if (again[k] !== o[k]) { same = false; break; }
      let a = 0.3, b = 0.3 + 1e-9, apart = 0;
      for (let k = 1; k <= 200; k++) { a = sim.hump(a, r); b = sim.hump(b, r); if (!apart && Math.abs(a - b) > 0.01) apart = k; }
      return { r: r, bins: bins, model: model, outside: o.filter(function (x) { return x < 0.1 || x > 0.9; }).length / o.length,
        bands: sim.bandsAt(r, 20000, 1000), same: same, apart: apart };
    }
    function drawPattern() {
      const s = patternState(), P = MPUI.plot.frame(el('lab-pattern'), { height: 320, margin: MARGIN }), ctx = P.ctx;
      const top = 0.16, wide = (P.W - P.m.l - P.m.r) / BINS;
      P.setDomain(0, 1, 0, top);
      P.clear();
      P.grid({ xTicks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], yTicks: [0, 0.05, 0.1, 0.15] });
      ctx.fillStyle = ACCENT;
      s.bins.forEach(function (v, b) {
        const h = v / COUNT;
        ctx.fillRect(P.sx(b / BINS) + wide * 0.1, P.sy(h), wide * 0.8, P.sy(0) - P.sy(h));
      });
      if (s.r === 4) P.line(s.model.map(function (v, b) { return { x: (b + 0.5) / BINS, y: v }; }), { color: INK, width: 1.6 });
      const bands = s.bands.gap > 0.01;
      band(P, 10, ['the values of one orbit at ' + rText(s.r) + ', ' + COUNT + ' steps after ' + 1000 + ' thrown away, in twenty bins' + (s.r === 4 ? '; the dark line is the predicted share, (2 ÷ π) arcsin √x' : ''),
        rText(s.r) + ': where one orbit spends its time' + (s.r === 4 ? '; the line is the predicted share' : ''), rText(s.r) + ': where one orbit spends its time']);
      band(P, 25, [s.r === 4 ? 'chaotic, and yet the histogram follows a fixed curve: below 0.1 or above 0.9 it spends ' + MP.fmt(100 * s.outside, 3) + '% of its time, against ' + MP.fmt(200 * sim.share(0.1), 3) + '% predicted'
        : bands ? 'chaotic at ' + rText(s.r) + ', and yet it never enters the gap from ' + MP.fmt(s.bands.gapLow, 3) + ' to ' + MP.fmt(s.bands.gapHigh, 3) + ': two bands, not a patternless smear'
          : 'chaotic at ' + rText(s.r) + ': never settling, and never leaving the range',
        s.r === 4 ? 'the histogram follows a fixed curve' : bands ? 'two bands: ' + MP.fmt(s.bands.gapLow, 2) + ' to ' + MP.fmt(s.bands.gapHigh, 2) + ' is never visited' : 'chaotic',
        s.r === 4 ? 'a fixed curve' : bands ? 'two bands' : 'chaotic'], { size: 10, color: ACCENT, mono: false });
      P.aria('Where one orbit at ' + rText(s.r) + ' spends its time, in twenty bins.' + (bands ? ' The gap from ' + MP.fmt(s.bands.gapLow, 3) + ' to ' + MP.fmt(s.bands.gapHigh, 3) + ' is never visited.' : ''));
    }
    function patternRead() {
      const s = patternState();
      put('lab-pattern-rval', MP.fmt(s.r, 2));
      put('lab-pattern-outside', MP.fmt(100 * s.outside, 3), 'lab-pattern-outside-unit', '%');
      el('lab-pattern-modelrow').style.display = s.r === 4 ? '' : 'none';
      if (s.r === 4) put('lab-pattern-model', MP.fmt(200 * sim.share(0.1), 3), 'lab-pattern-model-unit', '%');
      put('lab-pattern-twice', s.same ? 'all ' + COUNT + ' values agree' : 'the two runs differ');
      put('lab-pattern-apart', String(s.apart), 'lab-pattern-apart-unit', s.apart === 1 ? 'step' : 'steps');
      el('lab-pattern-bandsrow').style.display = s.bands.gap > 0.01 ? '' : 'none';
      if (s.bands.gap > 0.01) put('lab-pattern-bands', MP.fmt(s.bands.gapLow, 4) + ' to ' + MP.fmt(s.bands.gapHigh, 4));
    }
    document.querySelectorAll('[data-pattern-r]').forEach(function (btn) {
      btn.addEventListener('click', function () { patternLab.r = Number(btn.getAttribute('data-pattern-r')); press('[data-pattern-r]', btn); drawPattern(); patternRead(); });
    });
    draw.pattern = drawPattern;

    /* ----- Panel 5: a computer can fake order -----
       Top: two orbits of the hump at r = 4 that start a gap apart; the gap grows on average like 2ⁿ until it fills the range.
       Bottom: the doubling map from a start written with one decimal, as a computer carries it out, against the true orbit
       of that decimal: the computer's orbit lands on exactly 0, and stays there. */
    const FAKE_STEPS = 60;
    const fake = { gap: 1e-9, tenth: 3 };
    function fakeState() {
      const g = fake.gap, gaps = [g];
      let a = 0.3, b = 0.3 + g, pass = 0;
      for (let k = 1; k <= FAKE_STEPS; k++) {
        a = sim.hump(a, 4); b = sim.hump(b, 4);
        const d = Math.abs(a - b);
        gaps.push(d);
        if (!pass && d > 0.1) pass = k;
      }
      const start = fake.tenth / 10, truth = [];
      for (let k = 0; k <= FAKE_STEPS; k++) truth.push(sim.trueDouble(fake.tenth, 10, k));
      return { g: g, gaps: gaps, pass: pass, start: start, comp: sim.doublingOrbit(start, FAKE_STEPS), truth: truth, zero: sim.doublingZero(start),
        four: [1, 2, 3, 4].map(function (k) { return sim.trueDouble(fake.tenth, 10, k); }) };
    }
    const FAKE_G0 = -12.5, FAKE_G1 = 0.5;
    function drawFake() {
      const s = fakeState();
      const P = MPUI.plot.frame(el('lab-fake-gap'), { height: 260, margin: MARGIN });
      P.setDomain(0, FAKE_STEPS, FAKE_G0, FAKE_G1);
      P.clear();
      P.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60], yLabels: false });
      [-12, -9, -6, -3, 0].forEach(function (e) { P.label(e === 0 ? '1' : tenText(e), P.m.l - 6, P.sy(e), { size: 10, color: FAINT, align: 'right', baseline: 'middle' }); });
      P.line([{ x: 0, y: -1 }, { x: FAKE_STEPS, y: -1 }], { color: FAINT, width: 1, dash: [2, 4] });
      const lg = s.gaps.map(function (v, k) { return { x: k, y: Math.log10(v) }; });
      clipped(P, function () { P.line(lg, { color: ACCENT, width: 2.2 }); });
      if (s.pass) clipped(P, function () { P.dot(s.pass, Math.log10(s.gaps[s.pass]), { r: 4, color: ACCENT, ring: true }); });
      band(P, 10, ['two orbits of the hump at r = 4, from 0.3 and from 0.3 + ' + sim.tinyText(s.g) + ': the gap between them on a log scale; the dashed line is a tenth of the range',
        'two orbits ' + sim.tinyText(s.g) + ' apart at r = 4: the gap on a log scale', 'the gap between two orbits, log scale']);
      band(P, 25, [s.pass ? 'the gap first passes 0.1 at step ' + s.pass + '. A start recorded ten times more exactly buys only about ' + MP.fmt(Math.LN10 / Math.LN2, 2) + ' more steps'
        : 'in these steps the gap never passes 0.1', s.pass ? 'past 0.1 at step ' + s.pass + '; ten times finer a start buys about ' + MP.fmt(Math.LN10 / Math.LN2, 2) + ' steps' : 'never past 0.1',
        s.pass ? 'past 0.1 at step ' + s.pass : 'never past 0.1'], { size: 10, color: ACCENT, mono: false });
      P.aria('The gap between two orbits of the hump at r = 4 that start ' + sim.tinyText(s.g) + ' apart, on a logarithmic scale. ' + (s.pass ? 'It first passes 0.1 at step ' + s.pass + '.' : 'It never passes 0.1 in these steps.'));

      const Q = MPUI.plot.frame(el('lab-fake-double'), { height: 260, margin: MARGIN });
      Q.setDomain(0, FAKE_STEPS, -0.04, 1.04);
      Q.clear();
      Q.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60], yTicks: [0, 0.5, 1] });
      const mine = s.comp.map(function (v, k) { return { x: k, y: v }; }), truth = s.truth.map(function (v, k) { return { x: k, y: v }; });
      clipped(Q, function () { Q.line(truth, { color: INK, width: 1.4, dash: [5, 3] }); });
      clipped(Q, function () { Q.line(mine, { color: ACCENT, width: 2.2 }); });
      Q.dot(0, s.start, { r: 4, color: ACCENT, ring: true });
      band(Q, 10, ['the doubling map x ← 2x mod 1 from ' + MP.fmt(s.start, 1) + ': orange, the computer’s orbit in double precision; dark, the true orbit of the decimal',
        'x ← 2x mod 1 from ' + MP.fmt(s.start, 1) + ': orange, the computer’s orbit; dark, the true orbit', 'x ← 2x mod 1 from ' + MP.fmt(s.start, 1) + ': two orbits', 'the doubling map: two orbits']);
      band(Q, 25, [s.zero ? 'the computer’s orbit lands on exactly 0 at step ' + s.zero + ' and stays there, while the true orbit of the decimal repeats its four values for ever'
        : 'the computer’s orbit does not reach 0 in these steps', s.zero ? 'exactly 0 at step ' + s.zero + '; the true orbit never reaches it' : 'not 0 within these steps',
        s.zero ? 'exactly 0 from step ' + s.zero : 'never 0'], { size: 10, color: ACCENT, mono: false });
      Q.aria('The doubling map from ' + MP.fmt(s.start, 1) + ', as a computer carries it out and as it truly is. ' + (s.zero ? 'The computer’s orbit lands on exactly 0 at step ' + s.zero + '.' : ''));
    }
    function fakeRead() {
      const s = fakeState();
      put('lab-fake-gapval', sim.tinyText(s.g));
      put('lab-fake-pass', s.pass ? String(s.pass) : 'none', 'lab-fake-pass-unit', s.pass === 1 ? 'step' : s.pass ? 'steps' : '');
      put('lab-fake-ten', MP.fmt(Math.LN10 / Math.LN2, 4), 'lab-fake-ten-unit', 'steps');
      put('lab-fake-startval', MP.fmt(s.start, 1));
      put('lab-fake-zero', s.zero ? String(s.zero) : 'none', 'lab-fake-zero-unit', s.zero === 1 ? 'step' : s.zero ? 'steps' : '');
      put('lab-fake-four', s.four.map(function (v) { return MP.fmt(v, 1); }).join(' → '));
    }
    document.querySelectorAll('[data-fake-gap]').forEach(function (btn) {
      btn.addEventListener('click', function () { fake.gap = Number(btn.getAttribute('data-fake-gap')); press('[data-fake-gap]', btn); drawFake(); fakeRead(); });
    });
    document.querySelectorAll('[data-fake-start]').forEach(function (btn) {
      btn.addEventListener('click', function () { fake.tenth = Number(btn.getAttribute('data-fake-start')); press('[data-fake-start]', btn); drawFake(); fakeRead(); });
    });
    draw.fake = drawFake;

    /* ----- arrive with every panel populated ----- */
    light('data-dial-r', dial.r);
    light('data-exp-r', expLab.r);
    draw.dial();
    dialRead();
    draw.cascade();
    drawExponent();
    expRead();
    drawPattern();
    patternRead();
    drawFake();
    fakeRead();

    MPUI.onResize(function () { draw[activeTab](); });
  });

})();
