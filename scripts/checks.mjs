/* ============================================================
   Remath Lab independent recomputations.
   Every expected value here is derived through a DIFFERENT code
   path than the site's: BigInt exact arithmetic, exact rational
   orbits, integer Newton square roots, loop-based logarithms and
   bit-by-bit binary conversion. Agreement of the two paths is
   what "computed, not written from memory" means operationally.
   ============================================================ */

import vm from 'node:vm';

/* ---------- exact rational helpers (BigInt, always reduced) ---------- */

function gcdBig(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1n;
}

function rat(n, d = 1n) {
  n = BigInt(n); d = BigInt(d);
  if (d < 0n) { n = -n; d = -d; }
  const g = gcdBig(n, d);
  return { n: n / g, d: d / g };
}

function ratMul(a, b) { return rat(a.n * b.n, a.d * b.d); }
function ratAdd(a, b) { return rat(a.n * b.d + b.n * a.d, a.d * b.d); }
function ratSub(a, b) { return rat(a.n * b.d - b.n * a.d, a.d * b.d); }
function ratDiv(a, b) { return rat(a.n * b.d, a.d * b.n); }
function ratNum(a) { return Number(a.n) / Number(a.d); }
function ratPow(a, k) {
  let r = rat(1n);
  for (let i = 0; i < k; i++) r = ratMul(r, a);
  return r;
}

/* Binomial coefficient by a BigInt loop — verifies evalCalc's ncr() */
function ncrBig(n, k) {
  n = BigInt(n); k = BigInt(k);
  if (k < 0n || k > n) return 0n;
  let r = 1n;
  for (let i = 1n; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/* Does an ordered pair of dice (red = i, blue = j) satisfy an event? The
   page's dice exercise answers by formula; here every pair is enumerated. */
function diceHolds(type, a, i, j) {
  switch (type) {
    case 'sum': return i + j === a;
    case 'atleast': return i === a || j === a;
    case 'exactone': return (i === a) !== (j === a);
    case 'same': return i === j;
    case 'sumge': return i + j >= a;
    case 'sumle': return i + j <= a;
    case 'diff': return Math.abs(i - j) === a;
    case 'product': return i * j === a;
    case 'bothge': return i >= a && j >= a;
    case 'redgt': return i > j;
    case 'sumeven': return (i + j) % 2 === 0;
    case 'max': return Math.max(i, j) === a;
    default: return false;
  }
}

// A probability as an exact reduced rational, with its numerator and
// denominator for the grading rule. `text` is null when the reduced fraction
// is too long to be a fair thing to ask for (or the prompt shows it).
function probRat(num, den, withText) {
  const r = rat(BigInt(num), BigInt(den));
  return { v: ratNum(r), exact: false, text: withText === false ? null : fracBigStr(r), num: Number(r.n), den: Number(r.d) };
}

/* Chance that at least two of n people share a birthday — 365 equally
   likely days, no leap day: 1 − ∏ over d of (365 − d)/365, exact */
function birthdayExact(n) {
  let p = rat(1n);
  for (let d = 1; d < n; d++) p = ratMul(p, rat(BigInt(365 - d), 365n));
  return ratSub(rat(1n), p);
}

/* ---------- independent distribution functions (module 08) ---------- */
/* Second code path completely independent of core.js's erfSeries/erfcFrac:
   regularized incomplete gamma P(1/2, x) by its power series for small x
   and Lentz's continued fraction for Q(1/2, x) at larger x, where x = z²/2. */
function normCdfIndep(z) {
  if (z === 0) return 0.5;
  const x = 0.5 * z * z;
  const lnGammaHalf = 0.5 * Math.log(Math.PI);
  let tail; // 0.5 * Q(1/2, x) = 1 − Φ(|z|)
  if (x < 1.5) {
    let ap = 0.5, term = 1 / ap, sum = term;
    for (let k = 1; k <= 200; k++) {
      ap += 1;
      term *= x / ap;
      sum += term;
      if (Math.abs(term) < 1e-16 * Math.abs(sum)) break;
    }
    const P = sum * Math.exp(-x + 0.5 * Math.log(x) - lnGammaHalf);
    tail = 0.5 * (1 - P);
  } else {
    // Modified Lentz algorithm for Q(1/2, x)
    const TINY = 1e-30;
    let b = x + 0.5;
    let c = 1 / TINY, d = 1 / b, h = d;
    for (let i = 1; i <= 200; i++) {
      const an = -i * (i - 0.5);
      b += 2;
      d = an * d + b; if (Math.abs(d) < TINY) d = TINY;
      c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    const Q = Math.exp(-x + 0.5 * Math.log(x) - lnGammaHalf) * h;
    tail = 0.5 * Q;
  }
  return z > 0 ? 1 - tail : tail;
}

// Pure bisection inverse of normCdfIndep (no Newton, no density)
function normInvIndep(p) {
  let lo = -40, hi = 40;
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (lo + hi);
    if (normCdfIndep(mid) < p) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function paretoTailIndep(alpha, xm, x) { return x <= xm ? 1 : 1 / Math.pow(x / xm, alpha); }
function paretoQuantileIndep(alpha, xm, p) { return xm * Math.pow(p, -1 / alpha); }
function paretoTopShareIndep(alpha, p) { return alpha > 1 ? Math.pow(p, 1 - 1 / alpha) : '→ 1'; }

// Exact BigInt convolution for sums of n fair dice
function diceWaysIndep(n) {
  let ways = [1n];
  for (let d = 0; d < n; d++) {
    const next = new Array(ways.length + 6).fill(0n);
    for (let k = 0; k < ways.length; k++) {
      if (!ways[k]) continue;
      for (let f = 1; f <= 6; f++) next[k + f] += ways[k];
    }
    ways = next;
  }
  return ways;
}
function diceSumCdfIndep(n, s) {
  const ways = diceWaysIndep(n);
  let tot = 0n;
  for (let k = 0; k <= s && k < ways.length; k++) tot += ways[k];
  return ratNum(rat(tot, 6n ** BigInt(n)));
}
function diceSumTailIndep(n, s) { return 1 - diceSumCdfIndep(n, s - 1); }

// Independent least-squares log-log fit of lognormal survival curve using normCdfIndep
function lnTailFitIndep(mu, sigma, x1, x2) {
  const N = 200;
  const xs = [], ys = [];
  for (let k = 0; k <= N; k++) {
    const lx = Math.log(x1) + (k / N) * (Math.log(x2) - Math.log(x1));
    const tail = 1 - normCdfIndep((lx - mu) / sigma);
    xs.push(lx);
    ys.push(Math.log(tail));
  }
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy; dx2 += dx * dx; dy2 += dy * dy;
  }
  return { slope: num / dx2, r2: (num * num) / (dx2 * dy2) };
}

// Independent Marsaglia polar normal generator + ratio-of-normals Cauchy + inverse-CDF Pareto
function makeIndepSampler(seed) {
  const u = lcg(seed);
  let spare = null;
  function normal() {
    if (spare !== null) { const v = spare; spare = null; return v; }
    let x, y, s;
    do { x = 2 * u() - 1; y = 2 * u() - 1; s = x * x + y * y; } while (s === 0 || s >= 1);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    spare = y * m;
    return x * m;
  }
  return {
    die: () => Math.ceil(u() * 6),
    normal: normal,
    cauchy: () => normal() / normal(),
    pareto: (alpha) => Math.pow(Math.max(1e-15, u()), -1 / alpha)
  };
}

const MOMENT_PHRASES = [
  ['both', ['both', 'both exist', 'mean and variance', 'all finite']],
  ['mean only', ['mean only', 'only the mean', 'no variance', 'variance is infinite']],
  ['neither', ['neither', 'none', 'no mean', 'both infinite']]
];
const CLT_PHRASES = [
  ['shrinks like 1/√n', ['shrinks like 1/√n', '1/sqrt(n)', 'one over root n']],
  ['does not shrink at all', ['does not shrink at all', 'stays the same', 'same spread']],
  ['shrinks, but slower than 1/√n', ['shrinks, but slower than 1/√n', 'more slowly', 'slower']],
  ['never settles: no mean', ['never settles: no mean', 'no mean', 'wanders off', 'keeps growing']]
];
const VAR_PHRASES = [
  ['yes', ['yes', 'it does', 'finite']],
  ['no', ['no', 'it does not', 'infinite']]
];

/* Independent logistic orbit in exact rationals: x_{next} = r·x·(1−x) */
/* ---- module 09 word drills: the labels a generator grades, and phrases
          that must be accepted for one label and rejected for the others ---- */
const MEANINGS = ['the average rate of change over an interval', 'the rate of change at a single instant', 'the total change over an interval'];
const MEANING_PHRASES = [
  ['the average rate of change over an interval', ['average rate', 'the average rate of change', 'mean rate', 'secant slope', 'average speed over the interval', 'average']],
  ['the rate of change at a single instant', ['instantaneous rate', 'the rate of change at a single instant', 'derivative', 'the slope of the tangent', 'rate at one instant', 'at that moment']],
  ['the total change over an interval', ['the total change over an interval', 'net change', 'overall change', 'how much it changed', 'the amount of change']]
];
const SCALINGS = ['falls to about one half', 'falls to about one quarter', 'falls to about one tenth', 'falls to about one hundredth'];
// the divisor each label names: the error falls to 1 ÷ divisor
const SCALING_DEN = [2, 4, 10, 100];
function scalingLabel(den) { const i = SCALING_DEN.indexOf(den); return i < 0 ? '' : SCALINGS[i]; }
// the divisor the step was cut by, read from the problem's own parameters (div, else the word for 2 or 10)
function scalingDen0(q) { return q.div || (q.step === 'halve' ? 2 : 10); }
// the error of a first-order method falls to 1 ÷ D, of a second-order one to 1 ÷ D²
function scalingDen(q) { const D = scalingDen0(q); return Math.round(1 / Math.pow(1 / D, q.method === 'central' ? 2 : 1)); }
const SCALE_PHRASES = [
  ['falls to about one half', ['one half', 'halves', 'halved', 'divides by 2', '1/2', 'half', 'two times smaller']],
  ['falls to about one quarter', ['one quarter', 'quarter', 'divides by 4', '1/4', 'fourth', 'four times smaller']],
  ['falls to about one tenth', ['one tenth', 'tenth', 'divides by 10', '1/10', 'ten times smaller']],
  ['falls to about one hundredth', ['one hundredth', 'hundredth', 'divides by 100', '1/100', 'hundred times smaller']]
];
const SOURCES = ['truncation error — the formula itself is only an approximation', 'round-off error — nearly equal numbers are subtracted'];
const SOURCE_PHRASES = [
  ['truncation error — the formula itself is only an approximation', ['truncation', 'truncation error', 'the step is too large', 'the formula is only an approximation', 'the straight line misses the curve']],
  ['round-off error — nearly equal numbers are subtracted', ['round-off', 'roundoff', 'round-off error', 'cancellation', 'floating-point noise', 'nearly equal numbers are subtracted']]
];
const SHAPES = ['exponential', 'power of time', 'S-curve'];
const SHAPE_PHRASES = [
  ['exponential', ['exponential', 'geometric growth']],
  ['power of time', ['power of time', 'polynomial', 'it grows with the square of the time', 'it grows with the cube of the time']],
  ['S-curve', ['S-curve', 'S curve', 'sigmoid', 'logistic curve', 'it levels off']]
];

/* Truncation error of a difference quotient of e^x at x = 1, by the series
   of e^h: forward e·(h/2 + h²/6 + …), central e·(h²/6 + h⁴/120 + …); and
   the round-off bound: two readings each off by at most an ulp, divided by
   the gap between them */
function truncError(method, h) {
  let sum = 0, term;
  if (method === 'forward') {
    term = h / 2;
    for (let k = 2; k <= 60; k++) { sum += term; term *= h / (k + 1); }
  } else {
    term = h * h / 6;
    for (let j = 1; j <= 30; j++) { sum += term; term *= h * h / ((2 * j + 2) * (2 * j + 3)); }
  }
  return expIndep(1) * Math.abs(sum);
}
function roundoffBound(method, h) {
  return 4 * 1.1102230246251565e-16 * expIndep(1) / (method === 'forward' ? h : 2 * h);
}

function rationalLogisticOrbit(rN, rD, xN, xD, steps) {
  const r = rat(rN, rD);
  let x = rat(xN, xD);
  const out = [ratNum(x)];
  for (let k = 0; k < steps; k++) {
    const oneMinusX = ratSub(rat(1n), x);
    x = ratMul(r, ratMul(x, oneMinusX));
    out.push(ratNum(x));
  }
  return out;
}

/* Integer Newton — exact floor sqrt, used to verify sqrt() */
function isqrtBig(n) {
  n = BigInt(n);
  if (n < 2n) return n;
  let x = n / 2n;
  for (;;) {
    const y = (x + n / x) / 2n;
    if (y >= x) return x;
    x = y;
  }
}

/* log2 of a power of two, by shifting */
function log2Pow2(v) {
  let x = BigInt(v), k = 0;
  while (x > 1n) { x >>= 1n; k++; }
  return k;
}

/* log(base b, x) when x is an exact power of b, by repeated division */
function logExactPow(xBig, bBig) {
  let x = BigInt(xBig), b = BigInt(bBig), k = 0;
  while (x > 1n) {
    if (x % b !== 0n) return -1;
    x /= b; k++;
  }
  return k;
}

/* Binary digits, built bit by bit — verifies bin() */
function toBin(v) {
  let s = '';
  do { s = (v % 2) + s; v = Math.floor(v / 2); } while (v > 0);
  return s;
}

  function close(got, want, tol = 1e-12) {
    return Math.abs(got - want) <= tol * Math.max(1, Math.abs(want));
  }

  // Conway's Life outcome, re-derived independently for label verification.
  // A dead cell that is not born STAYS dead — it cannot die.
  function lifeOutcome(alive, n) {
    if (alive) return (n === 2 || n === 3) ? 'survives' : 'dies';
    return n === 3 ? 'born' : 'stays dead';
  }

  /* Typed phrases and the fate each one names. The four fates must grade as
     four distinct answers: "escapes" must fail when the fate is "flips and
     escapes", and vice versa. */
  const FATE_PHRASES = [
    ['settles', ['settles', 'settle', 'converges', 'is attracted to the fixed point', 'shrinks onto it']],
    ['flips while settling', ['flips while settling', 'flips but settles', 'oscillates and converges', 'overshoots but converges', 'alternates while shrinking']],
    ['escapes', ['escapes', 'escapes without flipping', 'diverges', 'is repelled', 'walks away']],
    ['flips and escapes', ['flips and escapes', 'flips and diverges', 'oscillates and grows away', 'overshoots, growing', 'flips and is repelled']]
  ];

  /* The same for Life's four answers. "nothing happens" keeps a live cell
     alive and a dead cell dead, so the checker reads the cell's state. */
  const LIFE_PHRASES = [
    ['born', ['born', 'birth', 'it is born', 'becomes alive']],
    ['stays dead', ['stays dead', 'not born', 'remains dead', 'nothing happens']],
    ['survives', ['survives', 'it survives', 'stays alive', 'nothing happens']],
    ['dies', ['dies', 'it dies', 'death']]
  ];

  /* ---------- independent Life-like simulator (rule W) ----------
     A torus grid, LCG-seeded soups, rules as sets of neighbour counts.
     Nothing here is shared with the page's Life code. ---------- */
  function lcg(seed) {
    let s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  function torusNeighbours(g, w, h, x, y) {
    let c = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        c += g[((y + dy + h) % h) * w + ((x + dx + w) % w)];
      }
    }
    return c;
  }

  /* One soup, run until a state repeats or `gens` is reached.
     density    live fraction at the end
     density10  live fraction at generation 10
     settleGen  generation where the orbit first became periodic (-1: never)
     period     length of that cycle
     churn      share of cells that changed in the last step
     lonePairs  share of live cells with exactly one live neighbour
     still      share of live cells that were alive the step before */
  function lifeSoupStats(birth, survive, seed, w, h, fill, gens) {
    let g = new Uint8Array(w * h), prev = null;
    const rnd = lcg(seed);
    for (let k = 0; k < g.length; k++) g[k] = rnd() < fill ? 1 : 0;
    const seen = new Map();
    let settleGen = -1, period = 0, changed = 0, density10 = NaN;
    for (let t = 0; ; t++) {
      let live = 0;
      for (let k = 0; k < g.length; k++) live += g[k];
      if (t === 10) density10 = live / g.length;
      const key = String.fromCharCode.apply(null, g);
      if (seen.has(key)) { settleGen = seen.get(key); period = t - settleGen; break; }
      seen.set(key, t);
      if (t === gens) break;
      const next = new Uint8Array(w * h);
      changed = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c = torusNeighbours(g, w, h, x, y);
          const was = g[y * w + x];
          next[y * w + x] = was ? (survive.has(c) ? 1 : 0) : (birth.has(c) ? 1 : 0);
          if (next[y * w + x] !== was) changed++;
        }
      }
      prev = g;
      g = next;
    }
    let live = 0, lone = 0, still = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!g[y * w + x]) continue;
        live++;
        if (torusNeighbours(g, w, h, x, y) === 1) lone++;
        if (prev && prev[y * w + x]) still++;
      }
    }
    return {
      density: live / g.length, density10: density10, settleGen: settleGen, period: period,
      churn: changed / g.length, lonePairs: live ? lone / live : 0, still: live ? still / live : 0
    };
  }

/* Reduced fraction string from a checker rational — mirrors MP.fracStr */
function fracBigStr(r) {
  const s = r.d === 1n ? r.n.toString() : r.n + '/' + r.d;
  return s.replace(/^-/, '\u2212');
}

function stripTags(html) {
  return String(html).replace(/<[^>]*>/g, ' ');
}

/* Every element carrying data attribute `name`, in document order, as
   { value, attrs, text } — the body runs to the element's own close tag,
   counted through nested elements of the same kind. Regex-based: the
   checker has no DOM, and the pages' attributes never contain ">". */
function elementsWith(html, name) {
  const out = [];
  const re = new RegExp('<(\\w+)([^>]*\\b' + name + '="([^"]*)"[^>]*)>', 'g');
  let m;
  while ((m = re.exec(html)) !== null) {
    const open = new RegExp('<' + m[1] + '\\b', 'g');
    const close = new RegExp('</' + m[1] + '\\s*>', 'g');
    let depth = 1, i = m.index + m[0].length, end = i, closeText = '';
    for (;;) {
      open.lastIndex = i; close.lastIndex = i;
      const o = open.exec(html), c = close.exec(html);
      if (!c) break;
      if (o && o.index < c.index) { depth++; i = o.index + o[0].length; }
      else { depth--; i = c.index + c[0].length; end = i; closeText = c[0]; if (depth === 0) break; }
    }
    out.push({
      value: m[3], attrs: m[0],
      source: html.slice(m.index, end),
      html: html.slice(m.index + m[0].length, end - closeText.length),
      text: stripTags(html.slice(m.index + m[0].length, end - closeText.length)).replace(/\s+/g, ' ').trim()
    });
    re.lastIndex = end;
  }
  return out;
}

/* ============================================================
   MODULE 09 — independent implementations (no Math.log, Math.exp,
   Math.PI or Math.pow on the checker's side of the comparison)
   ============================================================ */

/* ln 2 from the atanh series with z = 1/3: ln 2 = 2·(1/3 + 1/(3·3³) + …) */
function ln2Indep() {
  const z = 1 / 3, z2 = z * z;
  let term = z, sum = 0;
  for (let k = 0; k < 30; k++) { sum += term / (2 * k + 1); term *= z2; }
  return 2 * sum;
}
/* ln x for x > 0: x is scaled by powers of two into [1/√2, √2], then the
   atanh series ln m = 2·atanh((m − 1)/(m + 1)) and k·ln 2 */
function lnIndep(x) {
  if (!(x > 0)) return NaN;
  const S = 1.4142135623730951, H = 0.7071067811865476;
  let m = x, k = 0;
  while (m > S) { m /= 2; k++; }
  while (m < H) { m *= 2; k--; }
  const z = (m - 1) / (m + 1), z2 = z * z;
  let term = z, sum = 0;
  for (let i = 0; i < 20; i++) { sum += term / (2 * i + 1); term *= z2; }
  return 2 * sum + k * ln2Indep();
}
/* exp x: x = n·ln 2 + r with |r| ≤ ln 2 / 2, Taylor series for e^r, scaled by 2^n */
function expIndep(x) {
  const L2 = ln2Indep();
  const n = Math.round(x / L2);
  const r = x - n * L2;
  let term = 1, sum = 1;
  for (let k = 1; k <= 24; k++) { term *= r / k; sum += term; }
  return sum * (n >= 0 ? 2 ** n : 1 / (2 ** (-n)));
}
/* π by Machin's formula: 16·atan(1/5) − 4·atan(1/239) */
function piIndep() {
  const atanInv = function (q) {
    const q2 = q * q;
    let term = 1 / q, sum = 0;
    for (let k = 0; k < 60; k++) { sum += (k % 2 ? -1 : 1) * term / (2 * k + 1); term /= q2; }
    return sum;
  };
  return 16 * atanInv(5) - 4 * atanInv(239);
}
/* √2 by Newton's method from 1 */
function sqrt2Indep() {
  let a = 1;
  for (let k = 0; k < 8; k++) a = (a + 2 / a) / 2;
  return a;
}
/* A decimal literal as an exact rational: 2.5 → 5/2 (from its shortest digits) */
function decRat(v) {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));
  if (!m) return rat(BigInt(Math.round(v * 1e12)), 10n ** 12n);
  let r = rat(BigInt(m[1] + m[2] + (m[3] || '')), 10n ** BigInt((m[3] || '').length));
  const e = Number(m[4] || 0);
  if (e > 0) r = ratMul(r, rat(10n ** BigInt(e), 1n));
  if (e < 0) r = ratDiv(r, rat(10n ** BigInt(-e), 1n));
  return r;
}
/* "4.53 × 10⁻⁴" as written by sci() → 0.000453 */
function parseSci(s) {
  const m = /^\s*(\u2212?)(\d+(?:\.\d+)?)\s*\u00D7\s*10([\u207B\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079]*)\s*$/.exec(String(s));
  if (!m) return NaN;
  const digits = { '\u2070': '0', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9' };
  let sign = 1, exp = '';
  for (const ch of m[3]) { if (ch === '\u207B') sign = -1; else exp += digits[ch]; }
  const e = exp ? Number(exp) * sign : 0;
  return (m[1] ? -1 : 1) * Number(m[2]) * Math.pow(10, e);
}

/* ---------- units: every printed number is a quantity with a unit ----------
   Module 09 onward. A rate printed without its units is incomplete, and
   the sure way to catch every such rate is to ask the same question of
   every number a page prints. A number passes when
     · a unit follows it ("29.4 m/s", "h = 0.25 s", "0.05 per year"), or
     · it is declared unitless (data-count — a ratio or a count — or
       data-unitless), or
     · it sits inside a formula rather than being printed as a quantity:
       an operand ("2 × 4.9 × 2"), the coefficient of a variable
       ("4.9 t²"), or a span that is an expression with no bare result.
   The result of a formula ("70 ÷ 14 = 5 years", "≈ 0.04332 per hour") is a
   printed quantity and needs its unit like any other. */
const NUM_SRC = '[\\u2212\\u207B-]?\\d+(?:\\.\\d+)?(?:[eE][\\u2212+\\-]?\\d+)?';
// Unicode superscripts: ⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ (an exponent written on one line)
const SUPS = '\\u2070\\u00B9\\u00B2\\u00B3\\u2074-\\u207A\\u207B';
const UNIT_SRC = [
  '(?:[\\w\\u00B5\\u00B0' + SUPS + '/]+\\s+)?per\\s+[\\w\\u00B5\\u00B0' + SUPS + '/]+', // "per year", "litres per minute", "°C per second", "m² per metre", "cm³ per cm"
  '(?:each|every)\\s+(?:year|month|week|day|hour|minute|second|step|generation|period|round|time)\\b',                    // "each day"
  '(?:a|an|one)\\s+(?:year|month|week|day|hour|minute|second)\\b',                                                        // "7% a year"
  '(?:km/h|m/s|cm/s|km/min|m/min|cm/min|km/s)[' + SUPS + ']?',                                              // slash units, m/s² included
  'metres?|m\\b|kilometres?|km\\b|centimetres?|cm\\b|grams?|g\\b|kilograms?|kg\\b|litres?|millilitres?|watts?|joules?|cells?|degrees?\\s+Celsius|\\u00B0C|kPa|pascals?|years?|months?|weeks?|days?|hours?|h\\b|minutes?|min\\b|seconds?|s\\b|ms\\b|steps?|times?|generations?|periods?|rounds?|people|marbles|cards?|tickets?|dollars?|bytes?|milligrams?|millimetres?|volts?|points?|birds?|animals?|thousands?|iterations?|(?:other\\s+)?nodes?|links?|neighbou?rs?|%'
].join('|');
const UNIT_RE = new RegExp('^\\s*(?:' + UNIT_SRC + ')(?![A-Za-z])', 'i');
const UNIT_ANYWHERE_RE = new RegExp('(?:^|\\s)(?:' + UNIT_SRC + ')(?![A-Za-z])', 'i');
const BLOCK_CUT = /<\/?(?:button|p|li|td|th|tr|div|dd|dt|label|summary|h[1-6]|figcaption|blockquote|section|article|main|header|footer|nav|title|option|a)\b[^>]*>/i;
// scientific notation written on one line counts as one number, units included
const SCI_SRC = '(?:' + NUM_SRC + ')\\s*\u00D7\\s*10(?![\\d.])[' + SUPS + ']*';
const OPERATOR_AHEAD = /^\s*(?:[+\u2212\-\u00D7\u00F7\/*^=,\u2192;)|]|$)/;
// the coefficient of a variable: "t²", "h", "π r" — not the start of a unit word
const COEFFICIENT_AHEAD = /^\s*[A-Za-z\u03C0][\u00B2\u00B3\u00B9\u2070-\u2079\u207A\u207B]?(?![A-Za-z])/;

let MP_REF = null;
/* ---- word drills of module 09 (and 10): the graded label follows from the case, the solution states
          that label first and the law that goes with it, and the prompt shows the case it grades. Called on
          the single seed of the exercises rule AND on all 200 seeds of the every-seed sweep. ---- */
const DRILLS09 = {
  'rate-meaning': { labels: MEANINGS, phrases: MEANING_PHRASES, want(q) { return MEANINGS[q.family]; },
    forms: [/\(f\(\d+\) − f\(\d+\)\) ÷/, /f′\(\d+\)|df\/dt at t = \d+|\) ÷ h as h → 0/, /f\(\d+\) − f\(\d+\)(?![^]*÷)/] },
  'num-error-scaling': { labels: SCALINGS, phrases: SCALE_PHRASES, want(q) {
    return scalingLabel(scalingDen(q));
  } },
  'num-roundoff': { labels: SOURCES, phrases: SOURCE_PHRASES, want(q) { return SOURCES[q.source === 'truncation' ? 0 : 1]; } },
  'shape-kind': { labels: SHAPES, phrases: SHAPE_PHRASES, want(q) { return SHAPES[q.family]; } }
};
const FB_KINDS = ['reinforcing', 'balancing'];
// each described loop of the module 10 drill, by a phrase of its own, and the direction a reading of it gives
const FB_STORIES = [
  ['A rumour has reached', 0], ['A savings account holds', 0], ['A loudspeaker feeds', 0], ['people have withdrawn their money from a bank', 0],
  ['of ice have broken up in a fjord', 0], ['A learner has studied', 0], ['A fire has burned along', 0], ['people live in a town with homes and work to spare', 0],
  ['A room is', 1], ['The water from a shower', 1], ['A stock of flour', 1], ['A toy sells for', 1],
  ['A runner\u2019s body is', 1], ['A road into a city carries', 1], ['A fuel tank is', 1], ['people are waiting at one counter', 1]
];
const FB_PHRASES = [
  ['reinforcing', ['reinforcing', 'positive feedback', 'it amplifies', 'a vicious circle']],
  ['balancing', ['balancing', 'negative feedback', 'it opposes the change', 'it corrects itself', 'a stabilising loop']]
];
const GROWTH_KINDS = ['the number infected is growing', 'the number infected is shrinking', 'the number infected is roughly flat'];
const GROWTH_PHRASES = [
  ['the number infected is growing', ['growing', 'increasing', 'rising', 'each infection causes more than one further infection']],
  ['the number infected is shrinking', ['shrinking', 'decreasing', 'falling', 'dying out', 'fewer than one further infection']],
  ['the number infected is roughly flat', ['roughly flat', 'flat', 'steady', 'about constant', 'neither']]
];
const DRILLS10 = {
  'fb-kind': { labels: FB_KINDS, phrases: FB_PHRASES, want: function (q, prob) {
    const text = stripTags(prob.prompt);
    const hits = FB_STORIES.filter(function (row) { return text.indexOf(row[0]) >= 0; });
    return hits.length === 1 ? FB_KINDS[hits[0][1]] : '';
  } },
  'sir-growth': { labels: GROWTH_KINDS, phrases: GROWTH_PHRASES, want: function (q) {
    const rt = q.R0 * q.share;
    return rt > 1.000001 ? GROWTH_KINDS[0] : rt < 0.999999 ? GROWTH_KINDS[1] : GROWTH_KINDS[2];
  } }
};
/* ---- word drills of module 11: the graded label follows from the case the prompt shows ---- */
const DS_VERDICTS = ['it attracts', 'it repels', 'the slope alone does not decide'];
const DS_VERDICT_PHRASES = [
  ['it attracts', ['attract', 'settle', 'stable', 'converge', 'home', 'close in', 'steady', 'pull']],
  ['it repels', ['repel', 'unstable', 'away', 'diverge', 'wilder', 'pushes away', 'wild', 'off']],
  ['the slope alone does not decide', ['not decide', 'cannot tell', 'can\u2019t tell', 'either', 'depends', 'knife', 'edge', 'undecided', 'alone', 'not enough']]
];
const DS_METHODS = ['Euler', 'Heun', 'RK4'];
const DS_METHOD_PHRASES = [
  ['Euler', ['euler', 'first order', 'order 1', 'order one', 'one slope', 'single slope', 'simplest']],
  ['Heun', ['heun', 'improved euler', 'second order', 'order 2', 'order two', 'two slopes', 'predictor', 'trapez']],
  ['RK4', ['rk4', 'rk 4', 'runge', 'kutta', 'fourth order', 'order 4', 'order four', 'four slopes']]
];
const DS_FATES = ['it settles', 'it is chaotic', 'it runs off to infinity'];
const DS_FATE_PHRASES = [
  ['it settles', ['settle', 'settles', 'fixed point', 'cycle', 'periodic', 'calm', 'closes in', 'converge']],
  ['it is chaotic', ['chaotic', 'chaos']],
  ['it runs off to infinity', ['runs off', 'runs away', 'to infinity', 'unbounded', 'escapes', 'diverges', 'without bound']]
];
const LC_PERIODS = ['period 1', 'period 2', 'period 4', 'period 8'];
const LC_PERIOD_PHRASES = [
  ['period 1', ['period 1', 'period one', 'period of 1', 'fixed point', '1 cycle', 'one-cycle', 'no oscillation', 'settles to a point', 'steady value', 'constant value']],
  ['period 2', ['period 2', 'period two', 'period of 2', '2 cycle', 'two-cycle', 'a two\u2011cycle', 'two values', 'swings between two', 'flips between two', 'oscillates between two', 'two beat']],
  ['period 4', ['period 4', 'period four', 'period of 4', '4 cycle', 'four-cycle', 'four values']],
  ['period 8', ['period 8', 'period eight', 'period of 8', '8 cycle', 'eight-cycle', 'eight values']]
];
const LC_SIGNS = ['negative', 'zero', 'minus infinity', 'positive'];
const LC_SIGN_PHRASES = [
  ['negative', ['negative', 'below zero', 'less than zero', 'under zero', 'below 0', 'less than 0', '\u03BB < 0', '\u03BB<0', '< 0', 'shrinks on average', 'contracts on average', 'net squeeze']],
  ['zero', ['zero', '\u03BB = 0', 'is 0', 'equals 0', 'it is 0', 'exactly 0', 'neither positive nor negative', 'nil']],
  ['minus infinity', ['minus infinity', 'negative infinity', 'minus infinite', 'negative infinite', '\u2212\u221E', '-\u221E', '-infinity', 'ln 0', 'without limit']],
  ['positive', ['positive', 'above 0', 'greater than 0', '\u03BB > 0', '\u03BB>0', 'above zero', 'greater than zero', 'over zero', 'stretches on average', 'net stretch']]
];
const LC_FATES = ['it settles onto a cycle', 'it is chaotic', 'it runs off to infinity'];
const LC_FATE_PHRASES = [
  ['it settles onto a cycle', ['settles', 'settle', 'cycle', 'periodic', 'fixed point', 'repeats', 'calm', 'closes in', 'converge', 'regular']],
  ['it is chaotic', ['chaotic', 'chaos', 'aperiodic']],
  ['it runs off to infinity', ['runs off', 'runs away', 'to infinity', 'off to infinity', 'unbounded', 'escapes', 'diverges', 'leaves the range', 'without bound']]
];
// what the dial value alone decides, by the reference and never by the label the generator drew first: the band of the cascade
// an ordinary start is in, the sign of the exponent there (a cycle's multiplier; a long run where no cycle is found), and its fate
const LC_SIGN_RUNS = {};
const LC_REF = {
  band: function (r) {
    const list = REF12.cascadeRef().r;
    for (let k = 0; k < 4; k++) if (r < list[k]) return k;
    return -1;
  },
  sign: function (r) {
    const cy = REF12.cycle(r);
    if (cy && Math.abs(cy.multiplier) < 1e-9) return 'minus infinity';
    if (cy && Math.abs(cy.multiplier) < 1) return 'negative';
    if (REF12.cascadeRef().r.concat([REF12.windows()[3].close]).some(function (v) { return Math.abs(v - r) < 1e-9; })) return 'zero';
    if (!(r in LC_SIGN_RUNS)) LC_SIGN_RUNS[r] = REF12.lyapunov(r, 0.731, 1000, 2000000);
    if (Math.abs(LC_SIGN_RUNS[r]) < 0.05) throw new Error('the reference exponent at r = ' + r + ' is ' + LC_SIGN_RUNS[r] + ', too near zero to call');
    return LC_SIGN_RUNS[r] > 0 ? 'positive' : 'negative';
  },
  fate: function (r) {
    if (r > 4) return REF12.exit(r, 0.617, 2000) > 0 ? LC_FATES[2] : LC_FATES[0];
    if (REF12.cycle(r)) return LC_FATES[0];
    return LC_REF.sign(r) === 'positive' ? LC_FATES[1] : LC_FATES[0];
  }
};
const DRILLS12 = {
  'lc-period': { labels: LC_PERIODS, phrases: LC_PERIOD_PHRASES, want: function (q) { return LC_PERIODS[LC_REF.band(q.r)]; } },
  'lc-exponent-sign': { labels: LC_SIGNS, phrases: LC_SIGN_PHRASES, want: function (q) { return LC_REF.sign(q.r); } },
  'lc-fate': { labels: LC_FATES, phrases: LC_FATE_PHRASES, want: function (q) { return LC_REF.fate(q.r); } }
};
const DRILLS11 = {
  'ds-verdict': { labels: DS_VERDICTS, phrases: DS_VERDICT_PHRASES, want: function (q) {
    const size = Math.abs(q.slope);
    return q.kind === 'map' ? (size < 1 ? DS_VERDICTS[0] : size > 1 ? DS_VERDICTS[1] : DS_VERDICTS[2]) : (q.slope < 0 ? DS_VERDICTS[0] : q.slope > 0 ? DS_VERDICTS[1] : DS_VERDICTS[2]);
  } },
  'ds-method-order': { labels: DS_METHODS, phrases: DS_METHOD_PHRASES, want: function (q) { return q.method === 'euler' ? 'Euler' : q.method === 'heun' ? 'Heun' : 'RK4'; } },
  'ds-lyapunov-reading': { labels: DS_FATES, phrases: DS_FATE_PHRASES, want: function (q) { return q.key === 'settles' ? DS_FATES[0] : q.key === 'chaotic' ? DS_FATES[1] : DS_FATES[2]; } }
};
/* ---- reference computations for module 13, written for this checker alone ----
   The games are read from the table a question SHOWS, so a table printed with the players' payoffs swapped is caught.
   Equilibria are found from the definition: a pair of mixes is one when no pure strategy pays either player more. */
const WS13 = function (html) { return stripTags(String(html)).replace(/\s+/g, ' ').replace(/\s+([.,?;:)])/g, '$1').trim(); };
export const REF13 = {
  game: function (html) {
    const m = /Row\u2019s points, Column\u2019s points Left Right Top (\d+), (\d+) (\d+), (\d+) Bottom (\d+), (\d+) (\d+), (\d+)/.exec(WS13(html));
    if (!m) throw new Error('no two-by-two table in "' + WS13(html).slice(0, 80) + '"');
    const v = m.slice(1).map(Number);
    return { TL: [v[0], v[1]], TR: [v[2], v[3]], BL: [v[4], v[5]], BR: [v[6], v[7]] };
  },
  population: function (html) {
    const m = /meets red meets blue red (\d+) (\d+) blue (\d+) (\d+)/.exec(WS13(html));
    if (!m) throw new Error('no population table in "' + WS13(html).slice(0, 80) + '"');
    return { rr: Number(m[1]), rb: Number(m[2]), br: Number(m[3]), bb: Number(m[4]) };
  },
  // expected payoff of player k (0 Row, 1 Column) when Row plays Top with chance p and Column Left with chance q
  mean: function (g, k, p, q) { return p * (q * g.TL[k] + (1 - q) * g.TR[k]) + (1 - p) * (q * g.BL[k] + (1 - q) * g.BR[k]); },
  // the chance at which two straight lines f and h, each given by its values at 0 and at 1, cross
  cross: function (f0, f1, h0, h1) { return (h0 - f0) / ((f1 - f0) - (h1 - h0)); },
  mixOfRow: function (g) { return REF13.cross(g.BL[1], g.TL[1], g.BR[1], g.TR[1]); },      // Column's Left against Column's Right, as Row's chance of Top runs from 0 to 1
  mixOfColumn: function (g) { return REF13.cross(g.TR[0], g.TL[0], g.BR[0], g.BL[0]); },   // Row's Top against Row's Bottom, as Column's chance of Left runs from 0 to 1
  cells: function (g) {
    const out = [];
    if (g.TL[0] >= g.BL[0] && g.TL[1] >= g.TR[1]) out.push('Top\u2013Left');
    if (g.TR[0] >= g.BR[0] && g.TR[1] >= g.TL[1]) out.push('Top\u2013Right');
    if (g.BL[0] >= g.TL[0] && g.BL[1] >= g.BR[1]) out.push('Bottom\u2013Left');
    if (g.BR[0] >= g.TR[0] && g.BR[1] >= g.BL[1]) out.push('Bottom\u2013Right');
    return out;
  },
  // where a population that starts at the share x of red ends up, by running the rule for 20000 generations
  end: function (s, x) {
    for (let k = 0; k < 20000; k++) {
      const red = x * s.rr + (1 - x) * s.rb, blue = x * s.br + (1 - x) * s.bb, all = x * red + (1 - x) * blue;
      if (all > 0) x = 1 - (1 - x) * blue / all;
    }
    return x > 0.999 ? 'red takes over' : x < 0.001 ? 'blue takes over' : 'they settle into a mix';
  },
  // the programs, each a rule over the whole history of a match: mine and yours are lists of 1 (cooperate) and 0 (defect);
  // the answer is the chance of cooperating next
  RULES: {
    'always cooperate': function () { return 1; },
    'always defect': function () { return 0; },
    'tit for tat': function (mine, yours) { return yours.length ? yours[yours.length - 1] : 1; },
    'grim trigger': function (mine, yours) { return yours.indexOf(0) < 0 ? 1 : 0; },
    'tit for two tats': function (mine, yours) { const n = yours.length; return n >= 2 && !yours[n - 1] && !yours[n - 2] ? 0 : 1; },
    'generous tit for tat': function (mine, yours) { return !yours.length || yours[yours.length - 1] ? 1 : 1 / 3; },
    'win-stay, lose-shift': function (mine, yours) { const n = mine.length; if (!n) return 1; const won = yours[n - 1] === 1; return won ? mine[n - 1] : 1 - mine[n - 1]; },
    'coin flip': function () { return 0.5; }
  },
  points: function (me, you) { return me && you ? 3 : me ? 0 : you ? 5 : 1; },
  // what each program needs to remember of a history (enough for it to act on; tested against the rules above)
  MEMORY: {
    'always cooperate': function () { return ''; }, 'always defect': function () { return ''; }, 'coin flip': function () { return ''; },
    'tit for tat': function (m, y) { return y.slice(-1).join(''); }, 'generous tit for tat': function (m, y) { return y.slice(-1).join(''); },
    'grim trigger': function (m, y) { return y.indexOf(0) < 0 ? 'calm' : 'angry'; },
    'tit for two tats': function (m, y) { return y.slice(-2).join(''); },
    'win-stay, lose-shift': function (m, y) { return m.slice(-1).join('') + y.slice(-1).join(''); }
  },
  // a short history that leaves the same memory behind
  shrink: function (name, m, y) {
    if (name === 'grim trigger') return y.indexOf(0) < 0 ? [[], []] : [[1], [0]];
    if (REF13.MEMORY[name]([], []) === REF13.MEMORY[name](m, y)) return [[], []];
    const keep = name === 'tit for two tats' ? 2 : 1;
    return [m.slice(-keep), y.slice(-keep)];
  },
  // expected points a round of the first program against the second: worked backward from the last round, by the value of
  // every pair of memories, with the histories themselves carried along
  memo: {},
  match: function (a, b, rounds, slip) {
    const key = [a, b, rounds, slip].join('|');
    if (REF13.memo[key] !== undefined) return REF13.memo[key];
    const act = function (name, h) { const c = REF13.RULES[name](h[0], h[1]); return c * (1 - slip) + (1 - c) * slip; };
    // the memories that can be reached
    const states = {}, queue = [[[[], []], [[], []]]], id = function (s) { return REF13.MEMORY[a](s[0][0], s[0][1]) + '/' + REF13.MEMORY[b](s[1][0], s[1][1]); };
    while (queue.length) {
      const s = queue.pop(), k = id(s);
      if (states[k]) continue;
      const pa = act(a, s[0]), pb = act(b, s[1]), moves = [];
      [[1, 1], [1, 0], [0, 1], [0, 0]].forEach(function (mv) {
        const w = (mv[0] ? pa : 1 - pa) * (mv[1] ? pb : 1 - pb);
        if (w === 0) return;
        const then = [REF13.shrink(a, s[0][0].concat([mv[0]]), s[0][1].concat([mv[1]])), REF13.shrink(b, s[1][0].concat([mv[1]]), s[1][1].concat([mv[0]]))];
        moves.push({ w: w, pay: REF13.points(mv[0], mv[1]), to: id(then) });
        queue.push(then);
      });
      states[k] = moves;
    }
    let value = {};
    Object.keys(states).forEach(function (k) { value[k] = 0; });
    for (let r = 0; r < rounds; r++) {
      const next = {};
      Object.keys(states).forEach(function (k) { next[k] = states[k].reduce(function (t, m) { return t + m.w * (m.pay + value[m.to]); }, 0); });
      value = next;
    }
    return (REF13.memo[key] = value[id([[[], []], [[], []]])] / rounds);
  },
  // the same by brute force over every possible history: feasible for a few rounds, and assumes nothing about memories
  brute: function (a, b, rounds, slip) {
    const go = function (m, y) {
      if (m.length === rounds) return 0;
      const ca = REF13.RULES[a](m, y), cb = REF13.RULES[b](y, m), pa = ca * (1 - slip) + (1 - ca) * slip, pb = cb * (1 - slip) + (1 - cb) * slip;
      let t = 0;
      [[1, 1], [1, 0], [0, 1], [0, 0]].forEach(function (mv) {
        const w = (mv[0] ? pa : 1 - pa) * (mv[1] ? pb : 1 - pb);
        if (w) t += w * (REF13.points(mv[0], mv[1]) + go(m.concat([mv[0]]), y.concat([mv[1]])));
      });
      return t;
    };
    return go([], []) / rounds;
  },
  NAMES: ['always cooperate', 'always defect', 'tit for tat', 'grim trigger', 'tit for two tats', 'generous tit for tat', 'win-stay, lose-shift', 'coin flip'],
  average: function (name, field, rounds, slip) { return field.reduce(function (t, other) { return t + REF13.match(name, other, rounds, slip); }, 0) / field.length; },
  field: function (mask) { return REF13.NAMES.filter(function (name, k) { return Math.floor(mask / Math.pow(2, k)) % 2 === 1; }); },
  winner: function (mask, rounds, slip) {
    const field = REF13.field(mask), scores = field.map(function (name) { return REF13.average(name, field, rounds, slip); }), top = Math.max.apply(null, scores);
    return field.filter(function (name, k) { return top - scores[k] < 1e-9; }).join(' and ');
  },
  // the points of the four outcomes a dilemma question states
  dilemma: function (text) {
    const m = /two cooperators get (\d+) points? each, two defectors get (\d+) points? each, and a lone defector gets (\d+) points? against (\d+) points? for the other/.exec(text);
    if (!m) throw new Error('no dilemma stated in "' + text.slice(0, 80) + '"');
    return { R: Number(m[1]), P: Number(m[2]), T: Number(m[3]), S: Number(m[4]) };
  },
  // the answers of module 13, each from the words and the table of its own prompt
  answer: function (p) {
    const text = WS13(p.prompt), out = function (v) { return { v: v, exact: false, text: sigText(v, 4) }; };
    const need = function (re) { const m = re.exec(text); if (!m) throw new Error(p.kind + ': the prompt does not read as expected: "' + text.slice(-160) + '"'); return m; };
    switch (p.kind) {
      case 'gt-expected': {
        const m = need(/(Row|Column) plays (Top|Left) with probability ([\d.]+) and (?:Bottom|Right) otherwise\. What is (Row|Column)\u2019s expected payoff from playing (Top|Bottom|Left|Right)\?/), g = REF13.game(p.prompt), w = Number(m[3]);
        if (m[1] === m[4]) throw new Error('gt-expected asks a player about its own mix');
        return out(m[4] === 'Row' ? REF13.mean(g, 0, m[5] === 'Top' ? 1 : 0, w) : REF13.mean(g, 1, w, m[5] === 'Left' ? 1 : 0));
      }
      case 'gt-switch': {
        const m = need(/stand at (Top|Bottom)\u2013(Left|Right)\. (Row|Column) stays put\. By how many points would (Row|Column) gain/), g = REF13.game(p.prompt), r = m[1] === 'Top' ? 1 : 0, c = m[2] === 'Left' ? 1 : 0;
        if (m[3] === m[4]) throw new Error('gt-switch moves the player that stays put');
        return out(m[4] === 'Row' ? REF13.mean(g, 0, 1 - r, c) - REF13.mean(g, 0, r, c) : REF13.mean(g, 1, r, 1 - c) - REF13.mean(g, 1, r, c));
      }
      case 'gt-mixed': {
        const m = need(/with what probability does (Row|Column) play (Top|Left)\?/), g = REF13.game(p.prompt);
        if (REF13.cells(g).length) throw new Error('gt-mixed shows a game with a pure equilibrium');
        return out(m[1] === 'Row' ? REF13.mixOfRow(g) : REF13.mixOfColumn(g));
      }
      case 'gt-value': {
        const m = need(/What is (Row|Column)\u2019s expected payoff in it\?/), g = REF13.game(p.prompt);
        if (REF13.cells(g).length) throw new Error('gt-value shows a game with a pure equilibrium');
        return out(REF13.mean(g, m[1] === 'Row' ? 0 : 1, REF13.mixOfRow(g), REF13.mixOfColumn(g)));
      }
      case 'gt-match': {
        const names = text.match(/\u201C[^\u201D]+\u201D/g).map(function (s) { return s.slice(1, -1); }), rounds = Number(need(/They meet for (\d+) rounds/)[1]);
        if (names.length !== 3 || names[2] !== names[0] || names[0] === names[1]) throw new Error('gt-match does not name its programs as expected');
        const mine = [], yours = [];
        let sum = 0;
        for (let k = 0; k < rounds; k++) { const a = REF13.RULES[names[0]](mine, yours), b = REF13.RULES[names[1]](yours, mine); sum += REF13.points(a, b); mine.push(a); yours.push(b); }
        return { v: sum, exact: true };
      }
      case 'gt-patience': {                                                  // the smallest w at which loyalty is worth as much, by bisection on the two totals
        const d = REF13.dilemma(text);
        let lo = 0, hi = 1 - 1e-12;
        for (let k = 0; k < 200; k++) { const w = (lo + hi) / 2; if (d.R >= d.T * (1 - w) + w * d.P) hi = w; else lo = w; }
        return out(hi);
      }
      case 'gt-long-run': {                                                  // the total, added up round by round until what is left is nothing
        const d = REF13.dilemma(text), w = Number(need(/another with probability ([\d.]+)\./)[1]), loyal = need(/if you always (cooperate|defect)\?/)[1] === 'cooperate';
        let sum = 0, chance = 1;
        for (let k = 0; k < 3000; k++) { sum += chance * (loyal ? d.R : k === 0 ? d.T : d.P); chance *= w; }
        return out(Number(sum.toPrecision(12)));
      }
      case 'gt-even': {
        const s = REF13.population(p.prompt);
        return out(100 * REF13.cross(s.rb, s.rr, s.bb, s.br));
      }
      case 'gt-next': {
        const s = REF13.population(p.prompt), x = Number(need(/and ([\d.]+)% of them are red/)[1]) / 100;
        const red = x * x * s.rr + x * (1 - x) * s.rb, blue = (1 - x) * x * s.br + (1 - x) * (1 - x) * s.bb;
        return out(100 * red / (red + blue));
      }
      case 'p13-expected': {
        const m = need(/wins (\d+) points? with probability ([\d.]+) and otherwise loses (\d+) points?/);
        return out(Number(m[2]) * (Number(m[1]) + Number(m[3])) - Number(m[3]));
      }
      case 'p13-cross': {
        const m = need(/does (\d+)x \+ (\d+) equal (\d*)x \+ (\d+)\?/);
        return out(REF13.cross(Number(m[2]), Number(m[1]) + Number(m[2]), Number(m[4]), Number(m[3] || 1) + Number(m[4])));
      }
      case 'p13-weighted': {
        const m = need(/([\d.]+)% of the people score (\d+) points? and all the others score (\d+) points?/);
        return out(Number(m[3]) + (Number(m[2]) - Number(m[3])) * Number(m[1]) / 100);
      }
      case 'p13-again': {
        const m = need(/another with probability ([\d.]+), each time independently\. What is the probability that at least (\d) more/);
        let v = 1;
        for (let k = 0; k < Number(m[2]); k++) v *= Number(m[1]);
        return out(v);
      }
      case 'p13-iterate': {
        const m = need(/by ([\d.]+) \u00D7 x \+ (\d+)\. Starting from (\d+), what is x after two steps/), f = Number(m[1]), c = Number(m[2]);
        return out(f * f * Number(m[3]) + (f + 1) * c);
      }
      default: return null;
    }
  }
};
const GT_CELLS = ['Top\u2013Left', 'Top\u2013Right', 'Bottom\u2013Left', 'Bottom\u2013Right'];
const DRILLS13 = {
  'gt-dominant': { labels: ['Top', 'Bottom', 'it depends on Column'], phrases: [
    ['Top', ['top', 'Top.', 'always top', 'top is dominant', 'play Top']],
    ['Bottom', ['bottom', 'BOTTOM', 'always bottom', 'bottom dominates']],
    ['it depends on Column', ['it depends', 'depends on Column', 'that depends']]
  ], want: function (q, prob) {
    const g = REF13.game(prob.prompt), l = g.TL[0] - g.BL[0], r = g.TR[0] - g.BR[0];
    return l > 0 && r > 0 ? 'Top' : l < 0 && r < 0 ? 'Bottom' : l * r < 0 ? 'it depends on Column' : 'a tie';
  } },
  'gt-pure': { labels: GT_CELLS, phrases: GT_CELLS.map(function (name) {
    const w = name.toLowerCase().split('\u2013');
    return [name, [w.join('-'), w.join(' '), w.join(', '), w.join(' and '), w[1] + ' ' + w[0], '(' + w.join(', ') + ')', w[0][0] + w[1][0]]];
  }), want: function (q, prob) { const c = REF13.cells(REF13.game(prob.prompt)); return c.length === 1 ? c[0] : c.length + ' pure equilibria'; } },
  'gt-end': { labels: ['red takes over', 'blue takes over', 'they settle into a mix'], phrases: [
    ['red takes over', ['red', 'red wins', 'all red', 'red takes over everything']],
    ['blue takes over', ['blue', 'blue wins', 'all blue', 'everyone is blue']],
    ['they settle into a mix', ['a mix', 'mixed', 'both survive', 'they coexist', 'red and blue mix']]
  ], want: function (q, prob) {
    const x = Number(/starts ([\d.]+)% red/.exec(WS13(prob.prompt))[1]) / 100;
    return REF13.end(REF13.population(prob.prompt), x);
  } }
};
/* ---- reference computations for module 14, written for this checker alone ----
   Networks are read from the links a question SHOWS. Distances come from Floyd and Warshall's table, pieces from it too; the
   laws of growth from the balance of nodes that gain a link and nodes that lose their place; the giant piece by bisection. */
export const REF14 = {
  links: function (text) {
    const m = /has these links: ((?:[A-J]\u2013[A-J](?:, )?)+)\./.exec(text);
    if (!m) throw new Error('no list of links in "' + text.slice(0, 80) + '"');
    return m[1].split(', ').map(function (l) { return [l.charCodeAt(0) - 65, l.charCodeAt(2) - 65]; });
  },
  size: function (links) { return 1 + Math.max.apply(null, links.map(function (l) { return Math.max(l[0], l[1]); })); },
  table: function (n, links) {
    const d = [];
    for (let i = 0; i < n; i++) { d.push([]); for (let j = 0; j < n; j++) d[i].push(i === j ? 0 : Infinity); }
    links.forEach(function (l) { d[l[0]][l[1]] = d[l[1]][l[0]] = 1; });
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
    return d;
  },
  count: function (n, links) { const d = []; for (let i = 0; i < n; i++) d.push(links.filter(function (l) { return l[0] === i || l[1] === i; }).length); return d; },
  // everything the lab says of a small network
  facts: function (n, links) {
    const d = REF14.table(n, links), size = d.map(function (r) { return r.filter(isFinite).length; }), big = Math.max.apply(null, size), firsts = [];
    d.forEach(function (r, i) { if (size[i] === big) firsts.push(r.filter(isFinite).reduce(function (a, b) { return a + b; }, 0)); });
    const k = REF14.count(n, links), ends = [];
    k.forEach(function (v) { for (let e = 0; e < v; e++) ends.push(v); });
    return { big: big, sums: d.map(function (r, i) { return size[i] === big ? r : null; }), most: Math.max.apply(null, k), mean: k.reduce(function (a, b) { return a + b; }, 0) / n, next: ends.reduce(function (a, b) { return a + b; }, 0) / ends.length, degree: k };
  },
  // the largest piece among the nodes that are not gone, by colouring outward
  largest: function (n, links, gone) {
    const near = {}, seen = {};
    let best = 0;
    links.forEach(function (l) { if (gone[l[0]] || gone[l[1]]) return; (near[l[0]] = near[l[0]] || []).push(l[1]); (near[l[1]] = near[l[1]] || []).push(l[0]); });
    for (let i = 0; i < n; i++) {
      if (gone[i] || seen[i]) continue;
      const todo = [i]; let c = 0; seen[i] = 1;
      while (todo.length) { const v = todo.pop(); c++; (near[v] || []).forEach(function (w) { if (!seen[w]) { seen[w] = 1; todo.push(w); } }); }
      best = Math.max(best, c);
    }
    return best;
  },
  // mean steps over all pairs of a connected network: one frontier at a time
  trip: function (n, links) {
    const near = Array.from({ length: n }, function () { return []; });
    links.forEach(function (l) { near[l[0]].push(l[1]); near[l[1]].push(l[0]); });
    let sum = 0, met = 0;
    for (let s = 0; s < n; s++) {
      const seen = new Uint8Array(n); let front = [s], step = 0; seen[s] = 1;
      while (front.length) { const next = []; step++; front.forEach(function (v) { near[v].forEach(function (w) { if (!seen[w]) { seen[w] = 1; next.push(w); sum += step; met++; } }); }); front = next; }
    }
    return { mean: sum / (n * (n - 1)), whole: met === n * (n - 1) };
  },
  // the share of nodes with at least k links, summed from the shares with exactly j
  tail: function (rule, m, k) {
    if (rule === 'chance') { let v = 0; for (let j = k + 160; j >= k; j--) { let l = -2 * m; for (let i = 1; i <= j; i++) l += Math.log(2 * m / i); v += Math.exp(l); } return v; }
    // a class j gains from class j − 1 and loses to j + 1 at rate j/2 (preference) or m (none), and each newcomer enters at m
    let p = rule === 'grown' ? 2 / (m + 2) : 1 / (m + 1), below = 0, above = 0;
    for (let j = m; j < k; j++) { below += p; p *= rule === 'grown' ? j / (j + 3) : m / (m + 1); }
    if (rule === 'grown') return 1 - below;
    for (let j = 0; j < 400 * m; j++) { above += p; p *= m / (m + 1); }      // the rest summed on its own: 1 − below has no digits left for a tail this thin
    return above;
  },
  giant: function (c) {
    if (c <= 1) return 0;
    let lo = 1e-12, hi = 1;
    for (let k = 0; k < 200; k++) { const s = (lo + hi) / 2; if (1 - Math.exp(-c * s) > s) lo = s; else hi = s; }
    return lo;
  },
  answer: function (p) {
    const text = WS13(p.prompt), out = function (v) { return { v: v, exact: false, text: sigText(v, 4) }; };
    const need = function (re) { const m = re.exec(text); if (!m) throw new Error(p.kind + ': the prompt does not read as expected: "' + text.slice(0, 160) + '"'); return m; };
    const built = function () { const m = need(/A network of (\d+) nodes is built by chance: each pair of nodes is joined with probability ([\d.]+), independently\./); return [Number(m[1]), Number(m[2])]; };
    // the chance of each number of links at one node, adding the other nodes one at a time
    const spread = function (n, q) { let d = [1]; for (let i = 1; i < n; i++) { const e = new Array(d.length + 1).fill(0); d.forEach(function (v, k) { e[k] += v * (1 - q); e[k + 1] += v * q; }); d = e; } return d; };
    switch (p.kind) {
      case 'net-mean': {
        if (/How many links does it have in all\?/.test(text)) { const m = need(/has (\d+) nodes, with ([\d.]+) links? per node on average/); return out(Number(m[1]) * Number(m[2]) / 2); }
        const m = need(/has (\d+) nodes and (\d+) links\. How many links does a node have on average\?/);
        return out(2 * Number(m[2]) / Number(m[1]));
      }
      case 'net-pairs': { need(/How many links do you expect\?/); const b = built(); let c = 0; for (let i = 0; i < b[0]; i++) for (let j = 0; j < i; j++) c++; return out(c * b[1]); }
      case 'net-alone': { need(/a given node has no links at all\?/); const b = built(); return out(spread(b[0], b[1])[0]); }
      case 'net-exact': { const m = need(/a given node has exactly (\d+) links\?/), b = built(); return out(spread(b[0], b[1])[Number(m[1])]); }
      case 'net-steps': { const m = need(/fewest steps from ([A-J]) to ([A-J]),/), l = REF14.links(text); return out(REF14.table(REF14.size(l), l)[m[1].charCodeAt(0) - 65][m[2].charCodeAt(0) - 65]); }
      case 'net-cut': {
        need(/Its most linked node fails, and all its links go with it\. How many nodes are in the largest piece that is left\?/);
        const l = REF14.links(text), n = REF14.size(l), k = REF14.count(n, l), top = Math.max.apply(null, k), hub = k.indexOf(top);
        if (k.lastIndexOf(top) !== hub) throw new Error('net-cut: two nodes tie for the most links');
        return out(REF14.largest(n, l, { [hub]: 1 }));
      }
      case 'net-attach': { const m = need(/has (\d+) links so far, and one of its nodes has (\d+) links\..*proportional to the links each node already has/); return out(Number(m[2]) / (Number(m[1]) + Number(m[1]))); }
      case 'net-tail': { const m = need(/Each newcomer brought (\d+) links? and picked partners in proportion to the links they had\. What share of the nodes has at least (\d+) links\?/); return out(100 * REF14.tail('grown', Number(m[1]), Number(m[2]))); }
      case 'net-neighbour': {
        const m = need(/How many nodes (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) Pick one link/), ends = [];
        for (let r = 1; r < 7; r += 2) for (let i = 0; i < Number(m[r + 1]); i++) for (let e = 0; e < Number(m[r]); e++) ends.push(Number(m[r]));
        if (ends.length % 2) throw new Error('net-neighbour: an odd number of ends');
        return out(ends.reduce(function (a, b) { return a + b; }, 0) / ends.length);
      }
      case 'net-break': {
        const c = Number(need(/joined by chance, with ([\d.]+) links per node on average\. Nodes now fail at random/)[1]);
        let lo = 0, hi = 1;
        for (let k = 0; k < 100; k++) { const f = (lo + hi) / 2; if (c * (1 - f) > 1) lo = f; else hi = f; }
        return out(100 * lo);
      }
      case 'p14-pairs': { const n = Number(need(/party of (\d+) people, everyone shakes hands once with everyone else/)[1]); let c = 0; for (let i = 1; i < n; i++) c += i; return out(c); }
      case 'p14-none': { const m = need(/Each of (\d) independent switches is on with probability ([\d.]+)\. What is the probability that none/); return out(spread(Number(m[1]) + 1, Number(m[2]))[0]); }
      case 'p14-mean': { const m = need(/^(\d+) boxes hold (\d+) cards? each and (\d+) more hold (\d+) cards? each\./).map(Number); return out((m[1] * m[2] + m[3] * m[4]) / (m[1] + m[3])); }
      case 'p14-tail': { const m = need(/exponent \u03B1 = ([\d.]+), and it exceeds some large value x in (\d+)% of cases\. In what share of cases does it exceed (\d+)x\?/); return out(Number(m[2]) * Math.exp(-Number(m[1]) * Math.log(Number(m[3])))); }
      case 'p14-log': {
        const m = need(/multiplying by (\d+) again and again, after how many multiplications do you reach (\d+)\?/);
        let lo = 0, hi = 64;
        for (let k = 0; k < 100; k++) { const x = (lo + hi) / 2; if (Math.pow(Number(m[1]), x) < Number(m[2])) lo = x; else hi = x; }
        return out(lo);
      }
      default: return null;
    }
  }
};
const DRILLS14 = {
  'net-piece': { labels: ['one giant piece', 'only small pieces'], phrases: [
    ['one giant piece', ['giant', 'a giant piece', 'One giant piece.', 'the giant piece', 'one big piece']],
    ['only small pieces', ['small', 'small pieces', 'Only small pieces.', 'scattered fragments']]
  ], want: function (q, prob) {
    const m = /A network of (\d+) nodes .* joined with probability ([\d.]+),/.exec(WS13(prob.prompt)), c = Number(m[2]) * (Number(m[1]) - 1);
    return Math.abs(c - 1) < 0.2 ? 'too close to the threshold to call' : c > 1 ? 'one giant piece' : 'only small pieces';
  } },
  'net-kind': { labels: ['a power tail', 'an exponential tail'], phrases: [
    ['a power tail', ['power', 'a power law', 'Power tail.', 'pareto', 'scale-free']],
    ['an exponential tail', ['exponential', 'an exponential', 'Exponential tail.']]
  ], want: function (q, prob) {
    // the paper on which the four printed points lie straighter
    const v = /In a network, ([\d.]+)% of the nodes have at least (\d+) links, ([\d.]+)% at least (\d+) links, ([\d.]+)% at least (\d+) links and ([\d.]+)% at least (\d+) links\./.exec(WS13(prob.prompt)).slice(1).map(Number);
    const y = [0, 2, 4, 6].map(function (i) { return Math.log(v[i]); }), k = [1, 3, 5, 7].map(function (i) { return v[i]; });
    const miss = function (x) {
      const mx = x.reduce(function (a, b) { return a + b; }) / 4, my = y.reduce(function (a, b) { return a + b; }) / 4;
      let a = 0, b = 0; x.forEach(function (t, i) { a += (t - mx) * (y[i] - my); b += (t - mx) * (t - mx); });
      return x.reduce(function (s, t, i) { const e = y[i] - my - a / b * (t - mx); return s + e * e; }, 0);
    };
    const power = miss(k.map(Math.log)), expo = miss(k);
    return power * 20 < expo ? 'a power tail' : expo * 20 < power ? 'an exponential tail' : 'neither clearly';
  } }
};
export function drillFaults(prob, id) {
  const bad = [];
  const table = Object.assign({}, DRILLS09, DRILLS10, DRILLS11, DRILLS12, DRILLS13, DRILLS14);
  if (table[prob.kind]) {
    const D = table[prob.kind];
    const want = D.want(prob.params, prob);
    if (prob.outcome !== want) bad.push(id + ': outcome "' + prob.outcome + '" contradicts ' + JSON.stringify(prob.params));
    // the solution states the graded answer first, and the law that goes with the case
    const solText = plainText(prob.solution);
    if (solText.indexOf(want) !== 0) bad.push(id + ': the solution does not open with the graded answer "' + want + '": "' + solText.slice(0, 60) + '"');
    if (prob.kind === 'num-error-scaling') {
      const square = prob.params.method === 'central', D = scalingDen0(prob.params);
      if (/proportional to h²/.test(solText) !== square || /proportional to h\b(?!²)/.test(solText) === square) bad.push(id + ': the solution states the ' + (square ? 'first' : 'second') + '-order law for a ' + prob.params.method + ' difference');
      const must = square ? (D === 2 ? '2² = 4' : D + '² = ' + D * D) : (D === 2 ? 'halves' : 'divides by ' + D);
      if (solText.indexOf(must) < 0) bad.push(id + ': the solution of a ' + prob.params.method + ' difference with the step ' + (D === 2 ? 'halved' : 'cut to a ' + (D === 4 ? 'quarter' : 'tenth')) + ' does not say the error "' + must + '"');
    }
    if (prob.kind === 'num-roundoff') {
      const truncates = prob.params.source === 'truncation';
      if ((/bending|misses the curve/.test(solText) !== truncates) || (/cancel/.test(solText) === truncates)) bad.push(id + ': the solution explains the other error source than the one graded');
    }
    if (prob.kind === 'shape-kind') {
      const q = prob.params;
      const key = q.family === 0 ? /proportional to the amount/ : q.family === 1 ? (q.p === 2 ? /square of the time/ : /cube of the time/) : /room to grow runs out/;
      if (!key.test(solText)) bad.push(id + ': the solution does not give the reason for family ' + q.family);
    }
    if (prob.kind === 'ds-verdict') {
      // the law stated is the one for the kind of rule the prompt describes, never the other kind's
      const map = prob.params.kind === 'map';
      const law = map ? /For a map the size of the slope decides|A slope of size exactly 1 decides nothing on its own/ : /For a flow the sign of the slope decides|the slope alone does not decide/;
      if (!law.test(solText)) bad.push(id + ': the solution does not state the law for a ' + prob.params.kind);
      if (map && /sign of the slope decides/.test(solText)) bad.push(id + ': a map is given the flow\u2019s law');
      if (!map && /size of the slope decides/.test(solText)) bad.push(id + ': a flow is given the map\u2019s law');
      if (map && Math.abs(prob.params.slope) === 1 && (!/cycles forever/.test(solText) || !/creeps in/.test(solText))) bad.push(id + ': a map on the boundary is explained without both of its fates');
    }
    if (prob.kind === 'ds-method-order') {
      // the printed ratio is the closed forms' own, and it lies in a band that names its method and no other
      const m = prob.params.method, n0 = prob.params.n0;
      const printed = Number((/multiplied the error by ([\d.]+)\./.exec(stripTags(prob.prompt)) || [0, NaN])[1]);
      const ref = odeErrorRef(m, 2 * n0) / odeErrorRef(m, n0);
      const unit = ref === 0 ? 0.5e-3 : 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(ref))) - 3);
      // the true ranges over the generator's step counts are 0.501–0.542, 0.250–0.270 and 0.043–0.068
      const bands = { euler: [0.45, 0.7], heun: [0.15, 0.35], rk4: [0.03, 0.1] }, names = Object.keys(bands);
      names.forEach(function (a, i) { names.slice(i + 1).forEach(function (b) { if (bands[a][0] < bands[b][1] && bands[b][0] < bands[a][1]) bad.push(id + ': the bands of ' + a + ' and ' + b + ' overlap'); }); });
      const band = bands[m];
      if (!(ref > band[0] && ref < band[1])) bad.push(id + ': the ratio ' + ref + ' for ' + m + ' in ' + n0 + ' steps does not lie in its own band ' + band);
      const said = { euler: /first order\. Euler reads the slope once per step, and its error is proportional to the step\./, heun: /second order\. Heun reads the slope twice per step, and its error is proportional to the square of the step\./, rk4: /fourth order\. RK4 reads the slope four times per step, and its error is proportional to the fourth power of the step\./ }[m];
      if (!said.test(solText)) bad.push(id + ': the solution does not state the order of ' + m + ' together with its cost');
    }
    if (prob.kind === 'ds-lyapunov-reading') {
      const why = { settles: /exponent is negative/, chaotic: /exponent is positive, and the orbit stays bounded/, 'runs off': /positive exponent alone is not chaos[^.]*runs off to infinity/ }[prob.params.key];
      if (!why || !why.test(solText)) bad.push(id + ': the solution does not give the reason for ' + prob.params.key);
      if (prob.params.key !== 'runs off' && /runs off to infinity/.test(solText.replace(/^.*?<\/p>/, ''))) bad.push(id + ': an orbit that stays bounded is said to run off');
    }
    if (typeof prob.check !== 'function') bad.push(id + ': missing check');
    else D.phrases.forEach(function (pair) {
      pair[1].forEach(function (ph) {
        if (prob.check(null, ph) !== (pair[0] === want)) bad.push(id + ': misgrades "' + ph + '" when the answer is ' + want);
      });
    });
    // the prompt shows the case it grades: family 0 of rate-meaning shows a difference quotient, and so on
    if (prob.kind === 'rate-meaning') {
      const text = stripTags(prob.prompt);
      const shown = D.forms.map(function (re) { return re.test(text); });
      if (!shown[prob.params.family] || shown.filter(Boolean).length !== 1) bad.push(id + ': the expression shown is not the one graded (' + text.slice(40, 90) + ')');
    }
    if (prob.kind === 'num-roundoff') {
      // the step alone decides it: at this h the truncation term or the round-off term dominates, on the checker's own curve
      const h = prob.params.h, p = truncError(prob.params.method, h), r = roundoffBound(prob.params.method, h);
      const truncates = p >= 20 * r, roundsOff = r >= 20 * p;
      if (!truncates && !roundsOff) bad.push(id + ': step h = ' + h + ' lies in the crossover, where neither error source dominates');
      else if ((prob.params.source === 'truncation') !== truncates) bad.push(id + ': step h = ' + h + ' is graded "' + prob.params.source + '" but truncation is ' + p.toExponential(2) + ' and round-off up to ' + r.toExponential(2));
  }
    if (prob.kind === 'shape-kind') {
      // nothing in the wording tells the family: the prompt is the record and the three names, nothing else
      const text = stripTags(prob.prompt).replace(/\s+/g, ' ').replace(/\s+([.,?])/g, '$1');
      const names = '(?:exponential|power of time|S\u2011curve|S-curve)';
      if (!new RegExp('^[A-Z][^.]+ is measured every [\\d.]+ (?:hour|day|week|month)s?\\. Its five readings, in [a-z ]+, were \\d+, \\d+, \\d+, \\d+, \\d+\\. Which family does it belong to\\? \\(' + names + '(?: \\u2014 ' + names + '){2}\\)$').test(text)) {
        bad.push(id + ': the prompt says more than the record and the three names: "' + text.slice(0, 110) + '"');
      }
      const q = prob.params, got = (/(\d+), (\d+), (\d+), (\d+), (\d+)\. Which/.exec(text) || []).slice(1).map(Number);
      const a = q.a, want = [];
      if (q.family === 0) for (let j = 0; j < 5; j++) want.push(a * Math.pow(q.r, j));
      else if (q.family === 1) for (let k = 1; k <= 5; k++) want.push(a * Math.pow(k, q.p));
      else for (let j = 1; j <= 5; j++) want.push(Math.round(q.ceiling / (1 + (q.ceiling / a - 1) * expIndep(-q.k * j))));
      if (got.length !== 5 || got.some(function (v, k) { return v !== want[k]; })) bad.push(id + ': the record shown is ' + got.join(', ') + ', the family ' + q.family + ' with ' + JSON.stringify(q) + ' gives ' + want.join(', '));
      // and the record alone tells the family: equal ratios, ratios that fall while the readings keep accelerating, or a rise that flattens
      const ratio = [], step = [];
      for (let k = 1; k < 5; k++) { ratio.push(want[k] / want[k - 1]); step.push(want[k] - want[k - 1]); }
      const flatEnough = want[4] < q.ceiling && want[4] >= 0.9 * q.ceiling;
      if (q.family === 0 && !(ratio.every(function (v) { return v === ratio[0]; }) && ratio[0] >= 2)) bad.push(id + ': the exponential record has no common ratio');
      if (q.family === 1 && !(ratio[0] > ratio[1] && ratio[1] > ratio[2] && ratio[2] > ratio[3] && step[0] < step[3])) bad.push(id + ': the power-of-time record does not slow in ratio while still accelerating');
      if (q.family === 2 && !(flatEnough && step[3] < step[1] && step[3] < step[2] && step[0] < step[1])) bad.push(id + ': the S-curve record does not flatten near its ceiling');
      if (q.family !== 2 && 'ceiling' in q) bad.push(id + ': a non-S record carries a ceiling');
    }
    if (prob.kind === 'fb-kind') {
      // a described loop, one of three fixed questions, and the two names: the story must not name the answer itself
      const text = stripTags(prob.prompt).replace(/\s+/g, ' ').replace(/\s+([.,?])/g, '$1');
      if (!/^(?:(?!\. )[^])+\. (?:Is this loop reinforcing or balancing feedback\?|Which kind of feedback is this loop\?|Name the feedback in this loop\.) \((?:reinforcing|balancing) — (?:reinforcing|balancing)\)$/.test(text)) {
        bad.push(id + ': the prompt is not a described loop, one question and the two names: "' + text.slice(0, 110) + '"');
      }
      if (/reinforc|balanc|amplif|dampen|stabilis|stabiliz|positive|negative/i.test(text.replace(/ [^.]+\? \(.*$/, '').replace(/ Name the feedback in this loop\. \(.*$/, ''))) {
        bad.push(id + ': the story itself names the kind of feedback: "' + text.slice(0, 110) + '"');
      }
      const hits = FB_STORIES.filter(function (row) { return text.indexOf(row[0]) >= 0; });
      if (hits.length !== 1) bad.push(id + ': the described loop is not one of the sixteen known loops (' + hits.length + ' recognised)');
    }
    if (prob.kind === 'sir-growth') {
      // the outcome follows from the two numbers alone, clear of the line between the outcomes
      const rt = prob.params.R0 * prob.params.share, which = prob.params.which;
      const fromNumbers = rt > 1.000001 ? 0 : rt < 0.999999 ? 1 : 2;
      if (fromNumbers !== which) bad.push(id + ': R₀ × S ÷ N = ' + rt + ' but the outcome is "' + want + '"');
      if (which !== 2 && Math.abs(rt - 1) < 0.199) bad.push(id + ': Rₜ = ' + rt + ' is too close to 1 to be called growing or shrinking');
      const text = stripTags(prob.prompt).replace(/\s+/g, ' ').replace(/\s+([.,?])/g, '$1');
      if (!new RegExp('^[^.]+ has R₀ = [\\d.]+, and the share of the population still susceptible is S ÷ N = [\\d.]+\\. Right now, is the number of people infected growing, shrinking, or roughly flat\\? \\(' +
        'the number infected is (?:growing|shrinking|roughly flat)(?: — the number infected is (?:growing|shrinking|roughly flat)){2}\\)$').test(text)) {
        bad.push(id + ': the prompt says more than the two numbers and the question: "' + text.slice(0, 120) + '"');
      }
    }
  }
  return bad;
}


export function setUnitMP(MP) { MP_REF = MP; }

/* outermost spans of class "num" or carrying data-calc, as
   { tag, inner, after } — `after` is what follows the span inside its own block */
function numSpans(html) {
  const out = [];
  const openRe = /<span\b[^>]*>/g;
  let m;
  while ((m = openRe.exec(html)) !== null) {
    const tag = m[0];
    if (!(/\bdata-calc\s*=/.test(tag) || /class="[^"]*\bnum\b[^"]*"/.test(tag))) continue;
    if (out.length && m.index < out[out.length - 1].end) continue; // nested in a span already taken
    let depth = 1, end = -1;
    const pair = /<span\b[^>]*>|<\/span\s*>/g;
    pair.lastIndex = m.index + tag.length;
    let p;
    while ((p = pair.exec(html)) !== null) {
      if (p[0][1] === '/') { depth--; if (depth === 0) { end = p.index + p[0].length; break; } }
      else depth++;
    }
    if (end < 0) continue;
    const cut = BLOCK_CUT.exec(html.slice(end, end + 80));
    const stop = cut ? end + cut.index : Math.min(html.length, end + 80);
    out.push({
      tag: tag,
      inner: html.slice(m.index + tag.length, end).replace(/<\/span\s*>$/, ''),
      after: html.slice(end, stop),
      end: end
    });
  }
  return out;
}
const plainText = function (html) {
  return String(html).replace(/<[^>]*>/g, ' ').replace(/&times;/g, '\u00D7').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
};
/* a span as a reader sees it: computed values filled in (six significant
   digits), subscripts, exponents and numbers declared unitless removed */
function spanText(inner) {
  const s = String(inner)
    .replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g, function (all, expr) {
      let v;
      try { v = MP_REF.evalCalc(expr); } catch (e) { v = '?'; }
      return ' ' + (typeof v === 'number' ? MP_REF.fmt(v, 6) : String(v)) + ' ';
    })
    .replace(/<(sub|sup)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<span\b[^>]*\bdata-(?:count|unitless)(?:="[^"]*")?[^>]*>[\s\S]*?<\/span>/g, ' ');
  return plainText(s);
}
/* Every number in `html` printed without a unit, as short quotes of what
   was printed and what follows it. Empty when every number carries a unit. */
export function unitProblems(html) {
  const out = [];
  numSpans(String(html)).forEach(function (sp) {
    if (/\bdata-(?:count|unitless)\s*=/.test(sp.tag)) return;
    let T = spanText(sp.inner);
    const ownCalc = /\bdata-calc="([^"]*)"/.exec(sp.tag);
    if (ownCalc && !/\d/.test(T)) {
      let v;
      try { v = MP_REF.evalCalc(ownCalc[1]); } catch (e) { v = NaN; }
      const digits = Number(/\bdata-calc-digits="(\d+)"/.exec(sp.tag)?.[1] || 6);
      T = (typeof v === 'number' ? MP_REF.fmt(v, digits) : String(v)) + (T ? ' ' + T : '');
    }
    const after = plainText(sp.after);
    const bare = new RegExp('^[\\u2248~]?\\s*(' + SCI_SRC + '|' + NUM_SRC + ')[' + SUPS + ']*$').exec(T);
    if (bare) {
      if (/^\s*[\u00D7\u00F7/^=\u2248]/.test(after)) return; // the span continues a formula: "2 × " "4.9" "× t" or "3 × 10²" "= 300 …"
      if (!UNIT_RE.test(after)) out.push('"' + T + '" is followed by "' + after.slice(0, 18) + '"');
      return;
    }
    const eq = /[=\u2248][^=\u2248]*$/.exec(T);
    const head = eq ? T.slice(eq.index + 1) : T;
    const hm = new RegExp('^[\\u2248~]?\\s*(' + SCI_SRC + '|' + NUM_SRC + ')[' + SUPS + ']*').exec(head);
    if (!hm) return; // an expression with no bare number at its head or after its "="
    const rest = head.slice(hm[0].length);
    if (rest !== '') {
      if (OPERATOR_AHEAD.test(rest) || COEFFICIENT_AHEAD.test(rest)) return; // operand or coefficient inside a formula
      if (UNIT_RE.test(rest)) return;
      out.push('"' + T + '" is followed by "' + rest.slice(0, 18) + '"');
      return;
    }
    // the number ends the span: its unit, if any, is written right after it
    if (!UNIT_RE.test(after)) out.push('"' + T + '" is followed by "' + after.slice(0, 18) + '"');
  });
  return out;
}
/* Lab readouts (elements .mix-read): the value carries a unit unless it is
   declared unitless — so a script that fills in a number can never drop it */
export function readoutProblems(html) {
  const out = [];
  const re = /<div\b[^>]*class="[^"]*\bmix-read\b[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(String(html))) !== null) {
    const key = /<span\b[^>]*class="[^"]*\bmix-k\b[^"]*"[^>]*>([\s\S]*?)<\/span>/.exec(m[1]);
    const label = key ? plainText(key[1]) : plainText(m[1]).slice(0, 30);
    const value = key ? m[1].replace(key[0], ' ') : m[1];
    if (/\bdata-(?:count|unitless)\s*=/.test(value)) continue;
    if (!UNIT_ANYWHERE_RE.test(' ' + spanText(value))) out.push('readout "' + label + '" prints no unit');
  }
  return out;
}
/* A growth rate in percent says over what time: "grows by 7% a year", not
   "grows by 7%". A percent that follows a word of growth, decay or interest —
   in its own sentence, or in the header of its table column — must be tied
   to a period, before or after the number. Each table cell is read on its
   own, so a relative error ("0.5% too long") beside a rate is left alone. */
export function periodProblems(html) {
  const out = [];
  const GROWTH = /\b(?:growth rate|interest rate|inflation|grows?|growing|decays?|compounds?|accrues?)\b/i;
  const headed = String(html).replace(/<table\b[\s\S]*?<\/table>/gi, function (table) {
    const heads = [];
    table.replace(/<th\b[^>]*>([\s\S]*?)<\/th>/gi, function (m, body) { heads.push(plainText(body).replace(/\s+/g, ' ').trim()); return m; });
    return table.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, function (row) {
      let i = -1;
      return row.replace(/<td\b[^>]*>[\s\S]*?<\/td>/gi, function (cell) {
        i++;
        return heads[i] && GROWTH.test(heads[i]) ? cell.replace(/^<td\b[^>]*>/, function (open) { return open + heads[i] + ' : '; }) : cell;
      });
    });
  });
  // every block and every cell ends its sentence
  const text = plainText(headed.replace(/<\/(?:td|th|tr|p|li|dd|dt|div|h[1-6])\s*>/gi, '$& . '));
  String(text).split(/(?<=[.!?\u2026])\s+/).forEach(function (sentence) {
    const re = /\d+(?:\.\d+)?\s*%/g;
    let m;
    while ((m = re.exec(sentence)) !== null) {
      const tail = sentence.slice(m.index + m[0].length, m.index + m[0].length + 60);
      const back = sentence.slice(Math.max(0, m.index - 40), m.index); // not across a ";" — that starts another clause
      const lead = back.slice(back.lastIndexOf(';') + 1);
      if (!GROWTH.test(lead)) continue; // not a growth rate: a share, a relative error
      const after = /^\s*(?:\w+\s+){0,3}?(?:per|each|every|a|an|one)\s+(?:year|day|hour|minute|second|week|month|decade|period|step|generation)\b/i.test(tail);
      const before = /(?:per|each|every|annual(?:ly)?|yearly|daily|hourly|monthly)\b[^.%]{0,24}$/i.test(lead);
      if (!after && !before) out.push('"' + sentence.trim().slice(0, 80) + '"');
    }
  });
  return out;
}
/* ---------- worked lines: the arithmetic a solution prints ---------- */
/* A numeric expression as the site prints one — numbers, + − × ÷, brackets,
   superscript powers and a caret ("4²", "2^10", "2^<sup>10</sup>"), π,
   percentages and a ratio "3 : 2", with a unit allowed
   after it — evaluated as { v, half, e, g }, or null for anything else (a
   variable, a word). A lone number may be rounded: `half` is half a unit of
   its last printed place (of its fourth significant digit for an integer, so
   "35" may stand for 35.00). Inside a calculation a decimal may have been
   rounded for display and carries its half-unit as `g`. Set against a lone
   result the calculation must be exact unless a number with four or more
   significant digits was rounded: `e` carries only those, so "2 × 4.9 × 2"
   is 19.6 and nothing else, while "(300 − 296.013) ÷ 0.05 = 79.75" holds. */
const SUP_DIGIT = { '\u2070': '0', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9' };
const SUPS_ALL = /[\u00B9\u00B2\u00B3\u2070-\u2079]/g;
const SUP_OF = '\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079';
const UNIT_ONE = new RegExp('^(?:' + UNIT_SRC + ')$', 'i'); // one unit, whole: "km/h", "grams", "m²", "%"
const NOT_A_UNIT = /^(?:in|to|and|or|is|are|was|were|be|then|so|if|when|from|at|by|for|with|than|as|that|it|its|the|an?|on|up|off|out|into|over|after|before|about|above|below|but)$/i;
const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', times: '\u00D7', divide: '\u00F7', minus: '\u2212', rarr: '\u2192', thinsp: ' ' };
// whether what follows a number is only a unit: "m/s", "grams", "°C per second"
function unitTail(rest) {
  const t = String(rest).replace(/[.,;:!?]+$/, '').trim();
  if (t === '') return true;
  const words = t.split(/\s+/);
  if (words.length > 4 || t.length > 40) return false;
  const one = function (w) { return UNIT_ONE.test(w.replace(SUPS_ALL, '')); };
  if (words[0] === 'per') return words.length === 2 && one(words[1]); // "per day"
  for (let k = 0; k < words.length; k++) {
    if (k + 2 < words.length && words[k + 1] === 'per') { // "X per Y" is one unit
      if (!(one(words[k]) && one(words[k + 2]))) return false;
      k += 2;
    } else if (!one(words[k])) return false;
  }
  return true;
}
export function numericExpr(text) {
  const FAIL = {};
  const s = String(text).replace(/\u2212/g, '-').replace(/\s+/g, ' ').trim();
  let i = 0;
  const skip = function () { while (s[i] === ' ') i++; };
  const prim = function () {
    skip();
    let neg = false;
    if (s[i] === '-') { neg = true; i++; skip(); }
    let a;
    if (s[i] === '(') { i++; a = exprFn(); skip(); if (s[i] !== ')') throw FAIL; i++; }
    else if (SUP_DIGIT[s[i]] !== undefined) { // an exponent typed in superscript: "2^²"
      let run = '';
      while (s[i] === '\u207B' || SUP_DIGIT[s[i]] !== undefined || s[i] === '\u00B7') { run += s[i] === '\u207B' ? '-' : s[i] === '\u00B7' ? '.' : SUP_DIGIT[s[i]]; i++; }
      a = { v: Number(run), half: 0, e: 0, g: 0, lone: true };
    }
    else if (s[i] === '\u03C0') { i++; a = { v: piIndep(), half: 0, e: 0, g: 0, lone: false }; }
    else {
      const m = /^\d+(?:,\d{3})*(?:\.\d+)?/.exec(s.slice(i));
      if (!m) throw FAIL;
      i += m[0].length;
      const t = m[0].replace(/,/g, ''), dot = t.indexOf('.'), v = Number(t);
      // The digits a number shows: all it types, except the zeros an integer was rounded to ("72100000000000000"
      // shows three); an integer typing no zero shows at least four significant digits ("35" may be 35.00).
      const whole = (dot < 0 ? t : t.slice(0, dot)).replace(/^0+/, ''), decimals = dot < 0 ? 0 : t.length - dot - 1;
      const zeros = dot < 0 ? (t.match(/0+$/) || [''])[0].length : 0, typed = whole.length + decimals;
      const shown = Math.max(dot < 0 ? (zeros ? 3 : 4) : 0, typed - zeros);
      const half = dot < 0 ? 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1)) - shown + 1) : 0.5 * Math.pow(10, -decimals);
      const pct = s[i] === '%';
      if (pct) i++;
      const place = pct ? half / 100 : half;
      a = { v: pct ? v / 100 : v, half: place, e: place, g: place, lone: true, pct: pct };
      if (typed - zeros < 4) a.e = 0; // typed with three significant digits or fewer: given, not rounded
    }
    let power = '';
    while (s[i] === '\u207B' || SUP_DIGIT[s[i]] !== undefined || s[i] === '\u00B7') { power += s[i] === '\u207B' ? '-' : s[i] === '\u00B7' ? '.' : SUP_DIGIT[s[i]]; i++; }
    if (power) {
      const k = Number(power), v = Math.pow(a.v, k);
      if (!Number.isFinite(v)) throw FAIL;
      const stretch = Math.abs(k) * Math.pow(Math.abs(a.v), k - 1);
      a = { v: v, half: stretch * a.half, e: stretch * a.e, g: stretch * a.g, lone: a.lone, pct: a.pct && k === 1 };
    }
    if (s[i] === '^') { // a power typed with a caret: "2^10", "2^<sup>10</sup>"
      i++;
      const b = prim(), v = Math.pow(a.v, b.v);
      if (!Number.isFinite(v)) throw FAIL;
      const stretch = Math.abs(b.v) * Math.pow(Math.abs(a.v), b.v - 1), grow = Math.abs(v * Math.log(Math.abs(a.v) || 1));
      a = { v: v, half: 0, e: stretch * a.e + grow * b.e, g: stretch * a.g + grow * b.g, lone: false };
    }
    return neg ? { v: -a.v, half: a.half, e: a.e, g: a.g, lone: a.lone } : a;
  };
  const termFn = function () {
    let a = prim();
    for (;;) {
      skip();
      const c = s[i];
      const ofWhat = c === 'o' && a.pct === true && /^of\s/.test(s.slice(i)); // "15% of 240"
      if (c !== '\u00D7' && c !== '\u00F7' && c !== '/' && !ofWhat) return a;
      i += ofWhat ? 2 : 1;
      const b = prim();
      if (c === '\u00D7' || ofWhat) a = { v: a.v * b.v, half: 0, e: Math.abs(a.v) * b.e + Math.abs(b.v) * a.e, g: Math.abs(a.v) * b.g + Math.abs(b.v) * a.g, lone: false };
      else a = { v: a.v / b.v, half: 0, e: b.v === 0 ? Infinity : (b.e * Math.abs(a.v) + a.e * Math.abs(b.v)) / (b.v * b.v), g: b.v === 0 ? Infinity : (b.g * Math.abs(a.v) + a.g * Math.abs(b.v)) / (b.v * b.v), lone: false };
    }
  };
  const exprFn = function () {
    let a = termFn();
    for (;;) {
      skip();
      const c = s[i];
      if (c !== '+' && c !== '-') return a;
      i++;
      const b = termFn();
      a = { v: c === '+' ? a.v + b.v : a.v - b.v, half: 0, e: a.e + b.e, g: a.g + b.g, lone: false };
    }
  };
  try {
    const a = exprFn();
    skip();
    if (s[i] === ':') { // a ratio: kept as its two terms, compared by cross product
      i++;
      const b = exprFn();
      skip();
      if (!unitTail(s.slice(i)) || b.v === 0) return null;
      return { v: a.v / b.v, half: 0, e: (b.e * Math.abs(a.v) + a.e * Math.abs(b.v)) / (b.v * b.v), g: (b.g * Math.abs(a.v) + a.g * Math.abs(b.v)) / (b.v * b.v), lone: false, pair: [a, b] };
    }
    if (!unitTail(s.slice(i))) return null;
    return Number.isFinite(a.v) && Number.isFinite(a.e) ? a : null;
  } catch (e) {
    if (e === FAIL) return null;
    throw e;
  }
}
/* One side of a relation, read from one segment of a sentence (the text
   between two relation signs). Its left-hand side is the longest stretch
   from after the segment's last clause separator that is a number — ",", ";",
   ":" or a word that is no unit, outside all brackets; its right-hand side
   the longest such stretch up to the first. Brackets opened in an earlier
   segment or closed in a later one are removed; `foreign` then says the text
   was a fragment of a longer expression, `open` how many brackets it leaves
   open. */
export function sideOf(segment, depth, ratioChain) {
  const s = String(segment);
  const around = function (k, step) { let j = k + step; while (/\s/.test(s[j] || '')) j += step; return s[j]; };
  let d = 0, first = s.length, last = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '(') d++;
    else if (c === ')') d = Math.max(0, d - 1);
    // a comma tight between digits is no separator ("1,600"); neither is the colon of a ratio
    else if (d === 0 && (c === ',' || c === ';' || c === ':')) {
      const tight = /\d/.test(s[k - 1] || '') && /\d/.test(s[k + 1] || '');
      const ratio = c === ':' && ratioChain && /\d/.test(around(k, -1) || '') && /\d/.test(around(k, 1) || '');
      if (!tight && !ratio) { if (first === s.length) first = k; last = k + 1; }
    }
    else if (d === 0 && /[A-Za-z]/.test(c)) {
      const w = /^[A-Za-z]+/.exec(s.slice(k))[0];
      if (NOT_A_UNIT.test(w)) { if (first === s.length) first = k; last = k + w.length; }
      k += w.length - 1;
    }
  }
  const read = function (part) {
    let out = '', local = depth, foreign = false;
    for (let k = 0; k < part.length; k++) {
      const c = part[k];
      if (c === '(') { local++; out += c; }
      else if (c === ')') {
        if (local > depth) { local--; out += c; } // closes a bracket of this part
        else { local--; foreign = true; } // closes one opened earlier, or none: a fragment
      } else out += c;
    }
    const opens = local - depth; // brackets this part leaves open
    if (opens > 0) {
      const trimmed = out.replace(/(\s*\()+\s*$/, '');
      if ((out.match(/\(/g) || []).length - (trimmed.match(/\(/g) || []).length !== opens) return { value: null, foreign: true, open: 0 };
      out = trimmed;
    }
    return { value: numericExpr(out), foreign: foreign, open: opens };
  };
  // the longest suffix of s[from, to) that reads as a number, else the longest prefix
  const pick = function (from, to, suffix) {
    for (let n = 0; n <= to - from; n++) {
      const j = suffix ? from + n : from, k = suffix ? to : to - n;
      if (n > 0) { // a shorter piece must start and end at a word boundary, and may not cut an expression in two
        const edge = suffix ? s[j - 1] : s[k];
        if (!(suffix ? /[\s(]/.test(edge) : /\s/.test(edge) || edge === ')')) continue;
        let q = suffix ? j - 1 : k;
        if (suffix) { while (q >= from && /\s/.test(s[q])) q--; } else { while (q < to && /\s/.test(s[q])) q++; }
        const before = suffix ? (s.slice(0, q + 1).match(/[A-Za-z]+$/) || [''])[0] : '';
        if (q >= 0 && q < to && (/[0-9_^+\-\u2212\u00D7\u00F7/*%]/.test(s[q] || '') || /^(?:ln|log|lg|exp|sin|cos|tan|sqrt|of|times|per|[A-Za-z])$/.test(before))) continue; // "ln 1.5", "half of 8", "x 1", "365)^ 10"
        if (!suffix && q < to && /[A-Za-z_^+\-\u2212\u00D7\u00F7/*%]/.test(s[q] || '')) continue; // "5 × ln 1.5": a factor, not the result
      }
      const one = read(s.slice(j, k));
      if (one.value) return one;
    }
    return { value: null, foreign: false, open: 0 };
  };
  return { lhs: pick(last, s.length, true), rhs: pick(0, first, false), depth: depth + d };
}
const cross = function (a, b) { return { v: a.v * b.v, half: 0, e: Math.abs(a.v) * b.e + Math.abs(b.v) * a.e, g: Math.abs(a.v) * b.g + Math.abs(b.v) * a.g, lone: false }; };
// Two values agree: each within half a unit of the digits it shows as a
// result, and within the rounding carried into the calculation — of numbers
// with four or more significant digits where a lone result is checked, of
// any decimal where one calculation restates another ("1 − 1/3.3 = 1 −
// 0.303") — or, under "≈", within 2% ("ln 2 ≈ 0.693 ≈ 70/100"). Two ratios,
// "3 : 2 = 6 : 4", by cross product.
const agree = function (a, b, approx) {
  if (a.pair && b.pair) { const p = cross(a.pair[0], b.pair[1]), q = cross(a.pair[1], b.pair[0]); a = p; b = q; }
  const restated = !a.lone && !b.lone, big = Math.max(Math.abs(a.v), Math.abs(b.v));
  const rounding = restated ? a.g + b.g : (a.lone ? 0 : a.e) + (b.lone ? 0 : b.e);
  return Math.abs(a.v - b.v) <= a.half + b.half + rounding + big * (approx ? 0.02 : 0) + 1e-9 * big;
};
/* Every numeric equation in `html` — runs of numeric expressions joined by
   "=" or "≈" — that does not hold, as short quotes. Each block is a sentence
   of its own. `stats`, if given, counts the equations checked. */
export function falseEquations(html, stats) {
  const out = [];
  const text = stripTags(String(html)
    .replace(/&([a-z]+);/g, function (m, name) { return ENTITIES[name] !== undefined ? ENTITIES[name] : m; })
    .replace(/<sup\b[^>]*>([^<]*)<\/sup>/gi, function (m, body) { return body.replace(/\d/g, function (d2) { return SUP_OF[Number(d2)]; }).replace(/[-\u2212]/g, '\u207B').replace(/\./g, '\u00B7'); })
    .replace(/<sub\b[^>]*>([^<]*)<\/sub>/gi, function (m, body) { return body.replace(/\d/g, function (d2) { return '\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089'[Number(d2)]; }).replace(/[-\u2212]/g, '\u208B'); })
    .replace(/<\/(?:td|th|tr|p|li|dd|dt|div|h[1-6])\s*>/gi, '$& . ')
    .replace(/[=\u2248]\s*[=\u2248]+/g, '='));
  text.split(/(?<=[.!?\u2026])\s+/).forEach(function (sentence) {
    const segs = sentence.split(/([=\u2248])/);
    const ratioChain = /\d[\d.,]*\s*:\s*\d[\d.,]*\s*=\s*\d[\d.,]*\s*:\s*\d[\d.,]*/.test(sentence); // "3 : 2 = 6 : 4"
    const parts = [];
    let depth = 0;
    for (let k = 0; k < segs.length; k += 2) {
      const one = sideOf(segs[k], depth, ratioChain);
      depth = one.depth;
      parts.push(one);
    }
    for (let k = 1; k < parts.length; k++) {
      const L = parts[k - 1].lhs, R = parts[k].rhs;
      if (!L.value || !R.value || L.foreign || (R.foreign && !(L.open > 0))) continue;
      if (stats) stats.checked++;
      if (!agree(L.value, R.value, segs[2 * k - 1] === '\u2248')) out.push(sentence.trim().replace(/\s+/g, ' ').slice(0, 96)); // the relation sits between the two segments
    }
  });
  return out;
}
/* Value of attribute `name` inside an opening tag's source, or null */
function attrOf(tagSource, name) {
  const m = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"').exec(tagSource);
  return m ? m[1] : null;
}

/* A number for a report line, as "7.7 × 10⁸" */
function sciText(v, digits) {
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  const sup = String(Math.abs(e)).split('').map(function (c) { return '\u2070\u00B9\u00B2\u00B3\u2074\u2075\u2076\u2077\u2078\u2079'[Number(c)]; }).join('');
  return Number((v / Math.pow(10, e)).toPrecision(digits || 2)) + ' \u00D7 10' + (e < 0 ? '\u207B' : '') + sup;
}

/* A value as the site prints it at `sig` significant digits (its fmt rounds
   float noise and writes a real minus sign) */
function sigText(v, sig) {
  return String(Number(v.toPrecision(sig))).replace(/^-/, '\u2212');
}

/* ---- reference values of module 12, by methods of their own ---- */
const REF12 = (function () {
  // Reference values for module 12, written for the checker with methods of their own:
  //  · the cascade's superstable values by bisection on the critical orbit, and in many-digit arithmetic for the constant;
  //  · the doubling values by bisecting the multiplier of a cycle whose points are found by scanning for sign changes;
  //  · cycles read straight off a long orbit from a start the page does not use; exponents, shares and bands counted the same way;
  //  · the computer's doubling map by decomposing the stored double into whole numbers.
  const f = (r, x) => r * x - r * x * x;
  const iter = (r, x, p) => { for (let i = 0; i < p; i++) x = f(r, x); return x; };
  const bisect = function (g, lo, hi, tol) {              // g(lo) and g(hi) of opposite sign
    let flo = g(lo);
    if (!(flo * g(hi) < 0)) return NaN;
    for (let i = 0; i < 400 && hi - lo > tol; i++) { const m = (lo + hi) / 2; if (flo * g(m) <= 0) hi = m; else { lo = m; flo = g(m); } }
    return (lo + hi) / 2;
  };
  const REF = {};
  const WORDS = new Uint32Array(new Float64Array([1]).buffer)[0] === 0x3FF00000 ? [0, 1] : [1, 0];
  REF.hump = function (r, x) { return r * x - r * x * x; };
  REF.sine = function (r, x) { return r * Math.sin(Math.PI * x); };
  const Fmap = function (map) { return map === 'sine' ? REF.sine : REF.hump; };

  // the first parameter above `from` at which the orbit of 0.5 returns to 0.5 after p steps, and at no divisor of p
  REF.superstable = function (map, from, upTo, p) {
    const F = Fmap(map);
    const back = function (r, steps) { let x = 0.5; for (let i = 0; i < steps; i++) x = F(r, x); return x - 0.5; };
    const g = function (r) { return back(r, p); };
    const n = 40000, h = (upTo - from) / n;
    let a = NaN, fa = g(from);
    for (let i = 1; i <= n; i++) {
      const v = g(from + i * h);
      if ((v > 0) !== (fa > 0)) { a = from + (i - 1) * h; break; }
      fa = v;
    }
    if (!(a >= from)) return NaN;
    const root = bisect(g, a, a + h, 1e-15);
    for (let d = 1; d < p; d++) if (p % d === 0 && Math.abs(back(root, d)) < 1e-9) return NaN;   // a shorter cycle: not the one
    return root;
  };
  // every root of F_r^p(x) = x in (0, 1]: sign changes of a fine grid, each polished by bisection
  REF.roots = function (map, r, p, n) {
    const F = Fmap(map), out = [], h = 1 / n;
    let x0 = 0, g0 = 0;
    for (let i = 1; i <= n; i++) {
      const x1 = i * h, g1 = iter(r, x1, p) - x1;
      if (g1 !== 0 && g0 * g1 < 0) out.push(bisect(function (x) { let v = x; for (let k = 0; k < p; k++) v = F(r, v); return v - x; }, x0, x1, 0));
      x0 = x1; g0 = g1;
    }
    return out;
  };
  const least = function (map, r, x, p) { const F = Fmap(map); for (let d = 1; d < p; d++) if (p % d === 0) { let v = x; for (let k = 0; k < d; k++) v = F(r, v); if (Math.abs(v - x) < 1e-9) return false; } return true; };
  // the multipliers of the cycles of exactly period p at r (the points of each, followed round the cycle)
  REF.multipliers = function (r, p) {
    const pts = REF.roots('hump', r, p, 200000).filter(function (x) { return x > 1e-12 && least('hump', r, x, p); }), out = [], seen = [];
    pts.forEach(function (x0) {
      if (seen.some(function (s) { return Math.abs(s - x0) < 1e-12; })) return;
      let x = x0, m = 1;
      for (let i = 0; i < p; i++) { seen.push(x); m *= r * (1 - 2 * x); x = f(r, x); }
      out.push({ point: x0, multiplier: m });
    });
    return out;
  };
  REF.cascadeRef = function () {
    if (REF._casc) return REF._casc;
    const R = [2];
    for (let k = 1; k <= 9; k++) R.push(REF.superstable('hump', R[k - 1] + 1e-9, 4, Math.pow(2, k)));
    const r = [3, 1 + REF.sqrt(6)];
    for (let k = 3; k <= 6; k++) {
      // below the pile-up point the map has one cycle of period 2^(k − 1): superstable at R[k − 1], multiplier −1 at r[k]
      const p = Math.pow(2, k - 1), mult = function (v) { const c = REF.multipliers(v, p); return c.length === 1 ? c[0].multiplier : NaN; };
      r.push(bisect(function (v) { return mult(v) + 1; }, R[k - 1] + 1e-12, R[k] - 1e-12, 1e-15));
    }
    REF._casc = { R: R, r: r };
    return REF._casc;
  };
  // Feigenbaum's constant and the pile-up point in fixed-point arithmetic of `bits` binary digits
  REF.bigCascade = function (levels, bits) {
    const S = 1n << BigInt(bits), HALF = S / 2n;
    const g = function (R, p) { let X = HALF; for (let i = 0; i < p; i++) X = (R * X * (S - X) + HALF * S) / (S * S); return X - HALF; };
    const sgn = function (v) { return v > 0n ? 1 : v < 0n ? -1 : 0; };
    const num = function (b) { return Number(b * 10n ** 18n / S) / 1e18; };
    const R = [2n * S, BigInt(Math.round((1 + Math.sqrt(5)) * 1e12)) * (S / 10n ** 12n)];     // R₀ is exact; R₁ only needs to be near
    for (let k = 2; k <= levels; k++) {
      const p = Math.pow(2, k), gap = R[k - 1] - R[k - 2];
      let lo = R[k - 1] + gap / 1000n, hi = R[k - 1] + gap / 4n;                             // the next gap is near a fifth of the last
      let guard = 0;
      while (sgn(g(hi, p)) === sgn(g(lo, p)) && guard++ < 40) hi = R[k - 1] + 2n * (hi - R[k - 1]);
      if (sgn(g(hi, p)) === sgn(g(lo, p)) || sgn(g(lo, p)) === 0) throw new Error('no sign change found at level ' + k);
      const sLo = sgn(g(lo, p));
      for (let i = 0; i < bits - 10; i++) { const m = (lo + hi) / 2n; if (sgn(g(m, p)) === sLo) lo = m; else hi = m; }
      R.push((lo + hi) / 2n);
    }
    const k = levels, gk = R[k] - R[k - 1], gPrev = R[k - 1] - R[k - 2];
    return { R: R.map(num), delta: num(gPrev * S / gk), deltaPrev: num((R[k - 2] - R[k - 3]) * S / gPrev), limit: num(R[k] + gk * gk / (gPrev - gk) / S) };
  };
  REF.sineRef = function () {
    if (REF._sine) return REF._sine;
    const R = [0.5];
    for (let k = 1; k <= 7; k++) R.push(REF.superstable('sine', R[k - 1] + 1e-9, 1, Math.pow(2, k)));
    REF._sine = { R: R };
    return REF._sine;
  };
  // does a cycle of exactly period p exist at r? (born in a pair where its window opens)
  REF.hasCycle = function (r, p) {
    return REF.roots('hump', r, p, 400000).some(function (x) { return x > 1e-9 && least('hump', r, x, p); });
  };
  // the cycle an ordinary start settles onto, read off a long orbit from a start the page does not use
  REF.cycle = function (r) {
    const N = 60000, o = [0.617];
    for (let i = 0; i < N; i++) o.push(f(r, o[i]));
    for (let p = 1; p <= 96; p++) {
      if (Math.abs(o[N] - o[N - p]) > 1e-13) continue;
      const pts = o.slice(N - p + 1);
      let m = 1;
      pts.forEach(function (x) { m *= r * (1 - 2 * x); });
      return { period: p, pts: pts, multiplier: m, lambda: Math.log(Math.abs(m)) / p };
    }
    return null;
  };
  REF.gapAt = function (r, x0, n) { const o = [x0]; for (let i = 0; i < n; i++) o.push(f(r, o[i])); return Math.abs(o[n] - o[n - 1]); };
  REF.spreadStep = function (r, x0, gap, size, most) {
    let a = x0, b = x0 + gap;
    for (let k = 1; k <= most; k++) { a = f(r, a); b = f(r, b); if (Math.abs(a - b) > size) return k; }
    return 0;
  };
  REF.lyapunov = function (r, x0, skip, n) {
    let x = x0, s = 0;
    for (let i = 0; i < skip; i++) x = f(r, x);
    for (let i = 0; i < n; i++) { x = f(r, x); s += Math.log(Math.abs(r * (1 - 2 * x))); }
    return s / n;
  };
  // the share of an r = 4 orbit's time spent below x: the area under the invariant density 1 ÷ (π√(t(1 − t))) from 0 to x,
  // integrated by Simpson's rule after the change of variable t = u² (not the closed form the page prints)
  REF.share = function (x) {
    const integrand = function (u) { return 2 / (Math.PI * Math.sqrt(1 - u * u)); }, b = Math.sqrt(x), n = 4000, h = b / n;
    let s = integrand(0) + integrand(b);
    for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * integrand(i * h);
    return s * h / 3;
  };
  REF.shareCount = function (r, a, b, count, skip) {
    let x = 0.731, hits = 0;
    for (let i = 0; i < skip; i++) x = f(r, x);
    for (let i = 0; i < count; i++) { x = f(r, x); if (x >= a && x < b) hits++; }
    return hits / count;
  };
  REF.bands = function (r, count, skip) {
    const o = [];
    let x = 0.617;
    for (let i = 0; i < skip + count; i++) { x = f(r, x); if (i >= skip) o.push(x); }
    o.sort(function (p, q) { return p - q; });
    let gap = 0, at = 0;
    for (let k = 1; k < o.length; k++) if (o[k] - o[k - 1] > gap) { gap = o[k] - o[k - 1]; at = k; }
    return { low: o[0], high: o[o.length - 1], gapLow: o[at - 1], gapHigh: o[at], gap: gap };
  };
  REF.exit = function (r, x0, most) {
    let x = x0;
    for (let k = 1; k <= most; k++) { x = f(r, x); if (x < 0 || x > 1) return k; }
    return 0;
  };
  // the doubling map on a computer, exactly: the stored double is a whole number m times 2⁻^q, and shifting its bits left
  // leaves 0 after q minus the number of trailing zero bits of m
  REF.doubleZero = function (x0) {
    // the two 32-bit halves of the stored double, in the machine's own byte order (1.0 tells which half comes first)
    const words = new Uint32Array(new Float64Array([x0]).buffer), hi = words[WORDS[0]], lo = words[WORDS[1]], e = (hi >> 20) & 0x7FF;
    if (!(x0 > 0) || e === 0) return NaN;
    const m = (1n << 52n) | (BigInt(hi & 0xFFFFF) << 32n) | BigInt(lo);
    let zeros = 0;
    while (((m >> BigInt(zeros)) & 1n) === 0n) zeros++;
    return 1075 - e - zeros;
  };
  // the exact k-th value of the doubling map's orbit of the fraction num ÷ den
  REF.trueDouble = function (num, den, k) { return Number((BigInt(num) << BigInt(k)) % BigInt(den)) / den; };
  // the first `count` binary digits of num ÷ den, by long division in whole numbers
  REF.binary = function (num, den, count) {
    let n = BigInt(num) % BigInt(den), s = '';
    for (let i = 0; i < count; i++) { n *= 2n; s += n >= BigInt(den) ? '1' : '0'; n %= BigInt(den); }
    return s;
  };
  // a square root by Newton's method on whole numbers, for the closed forms 1 + √6, 1 + √8 and 1 + √5
  REF.sqrt = function (v) { let a = BigInt(v) << 64n; for (let i = 0; i < 12; i++) a = (a + (BigInt(v) << 128n) / a) / 2n; return Number(a * 10n ** 15n / (1n << 64n)) / 1e15; };
  // the windows of prime period 3, 5 and 7: where each opens (the first parameter at which a cycle of that period exists),
  // where its cycle passes through the top of the hump, and where that cycle doubles (its multiplier passing −1)
  REF.windows = function () {
    if (REF._win) return REF._win;
    const out = {};
    [3, 5, 7].forEach(function (p) {
      const rough = { 3: 3.828427, 5: 3.738172, 7: 3.701641 }[p];                 // only to place the bracket, ± 0.0002
      const found = bisect(function (v) { return REF.hasCycle(v, p) ? 1 : -1; }, rough - 2e-4, rough + 2e-4, 1e-13);
      const open = p === 3 ? 1 + REF.sqrt(8) : found;                               // the period-3 window has a closed form
      const sup = REF.superstable('hump', open + 1e-6, open + 0.02, p);
      const least = function (v) { return Math.min.apply(null, REF.multipliers(v, p).map(function (x) { return x.multiplier; })); };
      out[p] = { open: open, found: found, super: sup, close: bisect(function (v) { return least(v) + 1; }, sup + 1e-9, sup + 0.03, 1e-14) };
    });
    REF._win = out;
    return out;
  };
  REF.pileUp = function () { if (!REF._pile) REF._pile = REF.bigCascade(13, 200); return REF._pile; };
  return REF;
})();

/* Independent recompute of a generated problem, dispatched on `kind`.
   Params live at p.params. Returns { v, exact } or null when the kind
   is unknown (which fails). */
export function expectedFor(p) {
  const q = p.params || {};
  switch (p.kind) {
    case 'two-step': {
      const prod = BigInt(q.b) * BigInt(q.c);
      return { v: Number(q.sub ? BigInt(q.a) - prod : BigInt(q.a) + prod), exact: true };
    }
    case 'neg-sub':
      return { v: Number(BigInt(q.a) + BigInt(q.b)), exact: true };
    case 'neg-prod': {
      const mag = BigInt(q.a) * BigInt(q.b);
      return { v: Number(q.variant === 0 ? mag : -mag), exact: true };
    }
    case 'target':
      return { v: Number(BigInt(q.t) - BigInt(q.x)), exact: true };
    case 'distance': {
      const d = BigInt(q.a) - BigInt(q.b);
      return { v: Number(d < 0n ? -d : d), exact: true };
    }
    case 'magnitude': {
      const num = BigInt(q.M) * 10n ** BigInt(Math.max(0, q.e - q.dp));
      const den = 10n ** BigInt(Math.max(0, q.dp - q.e));
      return { v: ratNum(rat(num, den)), exact: false };
    }
    case 'decimal':
      return { v: ratNum(rat(BigInt(q.a) + BigInt(q.b), 10n ** BigInt(q.dp))), exact: false };
    case 'p-order': {
      const prod = BigInt(q.b) * BigInt(q.c);
      return { v: Number(BigInt(q.d) + BigInt(q.a) - prod), exact: true };
    }
    case 'p-chain':
      return { v: Number(BigInt(q.b) - BigInt(q.a) - BigInt(q.c)), exact: true };
    case 'p-flip':
      return { v: Number(-BigInt(q.k)), exact: true };
    case 'p-dist':
      return { v: Number(BigInt(q.a) + BigInt(q.b)), exact: true };
    case 'p-mag':
      return { v: Number(BigInt(q.M1) * 10n ** BigInt(q.e1) + BigInt(q.M0) * 10n ** BigInt(q.e0)), exact: true };
    case 'frac-add': {
      const r = ratAdd(rat(q.a, q.b), rat(q.c, q.d));
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'frac-mul': {
      const r = ratMul(rat(q.a, q.b), rat(q.c, q.d));
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'frac-of': {
      const r = ratMul(rat(q.a, q.b), rat(q.w, 1n));
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'eq-frac': {
      const r = rat(q.m, q.n);
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'ratio-scale':
      return { v: Number(BigInt(q.b) * BigInt(q.k)), exact: true };
    case 'percent-of': {
      const r = rat(BigInt(q.p) * BigInt(q.w), 100n);
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'frac-decimal': {
      const r = rat(q.a, q.b);
      return { v: ratNum(r), exact: false, text: null }; // answer display is the decimal
    }
    case 'p2-unit': {
      const r = ratAdd(rat(1n, BigInt(q.a)), rat(1n, BigInt(q.b)));
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'p2-reduce': {
      const r = rat(q.m, q.n);
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'p2-of':
      return { v: Number(BigInt(q.k)), exact: true };
    case 'p2-ratio':
      return { v: Number(BigInt(q.b) * BigInt(q.k)), exact: true };
    case 'p2-pct': {
      const r = rat(BigInt(q.p) * BigInt(q.w), 100n);
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'pct-compound': {
      // (1 + p1/100)(1 + p2/100) × 100 − 100, in exact rationals
      const r = ratMul(rat(100 + q.p1, 100), rat(100 + q.p2, 100));
      return { v: ratNum(r) * 100 - 100, exact: false };
    }
    case 'unit-rate':
      return { v: Number(BigInt(q.total) / BigInt(q.time)), exact: true };
    case 'fn-eval': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(ratAdd(ratMul(rat(m2, 2n), rat(q.x, 1n)), rat(q.b, 1n))), exact: false };
    }
    case 'fn-rate': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(rat(m2 * BigInt(q.dx), 2n)), exact: false };
    }
    case 'fn-root': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(rat((-1n) * BigInt(Math.round(q.b * 2)), m2)), exact: false };
    }
    case 'fn-table': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(ratAdd(ratMul(rat(m2, 2n), rat(q.x, 1n)), rat(q.c, 1n))), exact: false };
    }
    case 'fn-nonlin':
      return { v: Number(BigInt(q.x) * BigInt(q.x) + BigInt(q.c)), exact: true };
    case 'fn-inverse': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(rat(BigInt(Math.round(q.y * 2)) - BigInt(Math.round(q.b * 2)), m2)), exact: false };
    }
    case 'fn-slope':
      return { v: ratNum(rat(q.rise, q.run)), exact: false };
    case 'fn-fixed': {
      const den = 2n - BigInt(Math.round(q.m * 2));
      return { v: ratNum(rat(BigInt(Math.round(q.b * 2)), den)), exact: false };
    }
    case 'p3-eval':
      return { v: Number(BigInt(q.x) + BigInt(q.c)), exact: true };
    case 'p3-slope':
      return { v: ratNum(rat(q.rise, q.run)), exact: false };
    case 'p3-root':
      return { v: Number(BigInt(q.c) / BigInt(q.m)), exact: true };
    case 'p3-table': {
      const m2 = BigInt(Math.round(q.m * 2));
      return { v: ratNum(ratAdd(ratMul(rat(m2, 2n), rat(q.x, 1n)), rat(q.c, 1n))), exact: false };
    }
    case 'p3-nonlin':
      return { v: Number(BigInt(q.x) * BigInt(q.x) - BigInt(q.c)), exact: true };
    case 'exp-eval':
      return { v: Number(BigInt(q.b) * (2n ** BigInt(q.t))), exact: true };
    case 'exp-half':
      return { v: Number(BigInt(q.b) / (2n ** BigInt(q.t))), exact: true };
    case 'exp-log2':
      return { v: Number(BigInt(q.k)), exact: true };
    case 'exp-rate': {
      const g = gcdBig(100 + q.p, 100);
      const rn = BigInt((100 + q.p) / g);
      const rd = BigInt(100 / g);
      let r = rat(q.b, 1n);
      for (let k = 0; k < q.t; k++) r = ratMul(r, rat(rn, rd));
      return { v: ratNum(r), exact: false };
    }
    case 'exp-halflife':
      return { v: ratNum(rat(1n, 2n ** BigInt(q.k))), exact: false };
    case 'log-eval':
      if (BigInt(q.base) ** BigInt(q.k) !== BigInt(q.v)) return null;
      return { v: Number(BigInt(q.k)), exact: true };
    case 'log-rules':
      return q.variant === 0
        ? { v: Number(BigInt(q.i) + BigInt(q.j)), exact: true }
        : { v: Number(BigInt(q.j) * BigInt(q.k)), exact: true };
    case 'log-doublings':
    case 'p4-dblcount': {
      let k = 0, x = BigInt(q.a);
      const target = BigInt(q.target);
      while (x < target) { x <<= 1n; k++; }
      return { v: k, exact: true };
    }
    case 'exp-compare':
      return { v: Number(BigInt(q.c) * (2n ** BigInt(q.t)) - (BigInt(q.a) + BigInt(q.b) * BigInt(q.t))), exact: true };
    case 'p4-double':
      return { v: Number(BigInt(q.b) * (2n ** BigInt(q.t))), exact: true };
    case 'p4-half':
      return { v: Number(BigInt(q.b) / (2n ** BigInt(q.k))), exact: true };
    case 'p4-mult':
      return { v: Number(BigInt(q.m) ** BigInt(q.t)), exact: true };
    case 'p4-eval':
      return { v: Number(BigInt(q.b) * (2n ** BigInt(q.t))), exact: true };
    case 'it-next': {
      let v = rat(q.x0, 1n);
      for (let k = 0; k < q.steps; k++) v = ratAdd(rat(v.n, v.d * 2n), rat(q.b, 1n));
      return { v: ratNum(v), exact: false };
    }
    case 'it-fixed':
      return { v: Number(2n * BigInt(q.b)), exact: true };
    case 'it-cycle': {
      // flip machine asked at an ODD step — an even step would echo the start
      if (q.steps % 2 !== 1) return null;
      const x0q = BigInt(Math.round(q.x0 * 4));
      return { v: ratNum(rat(8n - x0q, 4n)), exact: true };
    }
    case 'it-orbit':
      return { v: Number(BigInt(q.x0) * (3n ** BigInt(q.steps))), exact: true };
    case 'it-hump-next':
      return { v: ratNum(rat(Math.round(q.r * 10) * Math.round(q.x * 4) * (4 - Math.round(q.x * 4)), 160n)), exact: false };
    case 'it-steps':
      return { v: Number(BigInt(q.x0) + BigInt(q.d) * BigInt(q.steps)), exact: true };
    case 'it-lin2': {
      let v = BigInt(q.x0);
      for (let k = 0; k < q.steps; k++) v = BigInt(q.a) * v + BigInt(q.b);
      return { v: Number(v), exact: true };
    }
    case 'p5-next':
      return { v: Number(BigInt(q.x0) / 4n + BigInt(q.c)), exact: true };
    case 'p5-cycle': {
      if (q.steps % 2 !== 1) return null; // odd steps only: x₂ is the printed start
      const x0q = BigInt(Math.round(q.x0 * 4));
      return { v: ratNum(rat(8n - x0q, 4n)), exact: true };
    }
    case 'p5-orbit':
      return { v: Number(BigInt(q.x0) * (3n ** BigInt(q.steps))), exact: true };
    case 'p5-fixed':
      return { v: ratNum(rat(BigInt(q.c) * BigInt(q.q), BigInt(q.q) - 1n)), exact: false };
    case 'p5-hump':
      return { v: ratNum(rat(Math.round(q.r * 10) * Math.round(q.x * 10) * (10 - Math.round(q.x * 10)), 1000n)), exact: false };
    case 'it-fate':
      return { v: Number(q.s), exact: true };
    case 'it-hump-fixed': {
      // r = 3 exactly (slope −1) is dodged, and the repel/attract split is at r = 3
      if (q.num !== q.den - 20 || q.den === 60) return null;
      if ((q.den > 60) !== (q.r > 3)) return null;
      return { v: ratNum(ratSub(rat(1n), rat(20n, BigInt(q.den)))), exact: false };
    }
    case 'ca-count':
    case 'p6-grid':
      return { v: Number(2n ** BigInt(q.w * q.h)), exact: true };
    case 'ca-bit':
    case 'p6-bit':
      return { v: Number((BigInt(q.rule) >> BigInt(q.nbhd)) & 1n), exact: true };
    case 'ca-rule-from-bits':
    case 'p6-bitsum': {
      if (!Array.isArray(q.indices)) return null;
      let r = 0n;
      for (const idx of q.indices) {
        const b = BigInt(idx);
        if (b < 0n || b > 7n) return null;
        r += 2n ** b;
      }
      return { v: Number(r), exact: true };
    }
    case 'ca-life':
      return { v: Number(q.nb), exact: true };
    case 'ca-population':
    case 'p6-pop':
      return { v: Number(BigInt(q.pop) + BigInt(q.births) - BigInt(q.deaths)), exact: true };
    case 'ca-rule90-pop':
    case 'p6-rule90': {
      let c = 0n, x = BigInt(q.row);
      while (x > 0n) { if (x % 2n === 1n) c++; x >>= 1n; }
      return { v: Number(2n ** c), exact: true };
    }
    /* ---- module 07: every probability an exact rational ---- */
    case 'prob-basic': {
      const c = q.counts;
      return probRat(c[q.ask], c[0] + c[1] + c[2]);
    }
    case 'prob-or': {
      if (q.family === 'die') return probRat(q.faces.length, 6);
      const c = q.counts;
      return probRat(q.ask.reduce(function (s, i) { return s + c[i]; }, 0), c[0] + c[1] + c[2]);
    }
    case 'prob-complement': {
      if (q.family === 'die') return probRat(5, 6);
      if (q.family === 'bag') return probRat(q.counts[1], q.counts[0] + q.counts[1]);
      if (q.family === 'spinner') return probRat(q.sectors - q.blue, q.sectors);
      return probRat(2 ** q.flips - 1, 2 ** q.flips);
    }
    case 'prob-two-dice': {
      let c = 0;
      for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) if (diceHolds(q.type, q.a, i, j)) c++;
      return probRat(c, 36);
    }
    case 'prob-and': {
      if (q.family === 'coins') return probRat(ncrBig(q.flips, q.heads), 2 ** q.flips);
      if (q.family === 'dicecoin') return probRat(q.faces, 12);
      if (q.family === 'twodice') return probRat(q.faces * q.faces, 36);
      const a = q.counts[0], b = q.counts[1];
      const drawn = { 0: [a, b], 1: [b, a], 2: [a, a], 3: [b, b] }[q.variant];
      return probRat(drawn[0] * drawn[1], (a + b) * (a + b));
    }
    case 'prob-count': {
      if (q.family === 'die') return { v: q.rolls / 6, exact: true };
      if (q.family === 'coin') return { v: q.flips / 2, exact: true };
      return { v: q.counts[0] * q.draws / (q.counts[0] + q.counts[1]), exact: true };
    }
    case 'prob-birthday': {
      // mine: 1 − (364/365)^n · distinct: ∏ over d of (365 − d)/365 — exact rationals
      let p;
      if (q.family === 'mine') {
        p = ratSub(rat(1n), ratPow(rat(364n, 365n), q.people));
      } else {
        p = rat(1n);
        for (let d = 1; d < q.people; d++) p = ratMul(p, rat(BigInt(365 - d), 365n));
      }
      return { v: ratNum(p), exact: false, text: null };
    }
    case 'prob-base-rate': {
      // per q.pop people, from the stated prevalence, sensitivity, specificity
      const sick = ratDiv(rat(BigInt(q.pop)), rat(BigInt(q.prevalence)));
      const healthy = ratSub(rat(BigInt(q.pop)), sick);
      const tp = ratMul(sick, rat(BigInt(q.sensitivity), 100n));
      const fp = ratMul(healthy, rat(BigInt(100 - q.specificity), 100n));
      const share = ratDiv(q.variant === 'fp' ? fp : tp, ratAdd(tp, fp));
      return { v: ratNum(share), exact: false, text: fracBigStr(share), num: Number(share.n), den: Number(share.d) };
    }
    case 'ev-game': {
      const r = ratSub(rat(BigInt(q.prize) * BigInt(q.k), BigInt(q.of)), rat(BigInt(q.cost)));
      return { v: ratNum(r), exact: false, text: null };
    }
    case 'ev-fair-price':
      return { v: q.family === 'die' ? q.prize * (7 - q.least) / 6 : q.prize / (2 ** q.flips), exact: true };
    case 'p7-spinner':
      return probRat(q.blue, q.sectors);
    case 'p7-memory':
      return q.family === 'coin' ? probRat(1, 2) : probRat(q.not ? 5 : 1, 6);
    case 'p7-count':
      return { v: q.flips / 2, exact: true };
    case 'p7-percent':
      return probRat(q.num, q.den, false); // the prompt shows the fraction: the answer is its decimal
    case 'p7-ev':
      return { v: q.prize / q.tickets, exact: false };
    /* module 08 */
    case 'dist-zscore': {
      const r = ratDiv(rat(Math.round((q.x - q.mean) * 1000), 1000n), rat(Math.round(q.sd * 1000), 1000n));
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'dist-empirical': {
      const w = 2 * normCdfIndep(q.k) - 1;
      const v = q.variant === 'within' ? w
        : q.variant === 'outside' ? 1 - w
        : q.variant === 'between' ? 0.5 * w
        : 1 - normCdfIndep(q.k);
      return { v: v, exact: false, text: null };
    }
    case 'dist-percentile':
      return q.family === 'rule'
        ? { v: q.mean + (q.above ? q.k : -q.k) * q.sd, exact: false }
        : { v: q.mean + q.sd * normInvIndep(q.p), exact: false };
    case 'dist-spread':
      return q.family === 'dice' ? { v: Math.sqrt(35 * q.n / 12), exact: false }
        : q.family === 'sum' ? { v: q.sd * Math.sqrt(q.n), exact: false }
        : { v: q.sd / Math.sqrt(q.n), exact: false };
    case 'dist-lognormal':
      return q.variant === 'median' ? { v: Math.pow(q.u * q.d, q.m), exact: false }
        : q.variant === 'above' ? { v: Math.pow(q.f, q.k), exact: false }
        : q.variant === 'below' ? { v: Math.pow(q.f, -q.k), exact: false }
        : { v: q.k * Math.log(q.f), exact: false };
    case 'dist-pareto-tail':
      return q.family === 'multiple'
        ? { v: paretoTailIndep(q.alpha, 1, q.m), exact: false, text: null }
        : { v: paretoTailIndep(q.alpha, q.xm, 2 * q.m * q.xm), exact: false, text: null };
    case 'dist-pareto-mean':
      return q.family === 'mean'
        ? { v: q.xm * q.alpha / (q.alpha - 1), exact: false }
        : { v: paretoQuantileIndep(q.alpha, q.xm, q.p), exact: false };
    case 'dist-top-share':
      return { v: paretoTopShareIndep(q.alpha, q.p), exact: false, text: null };
    case 'dist-moments':
      return { v: q.alpha, exact: true };
    case 'dist-clt-fate':
      return { v: q.source === 'pareto' ? q.alpha : q.source === 'cauchy' ? 1 : 0.5, exact: true };
    case 'dist-loglog-slope':
      return q.family === 'points' ? { v: Math.log(q.p1 / q.p2) / Math.log(q.decade), exact: false }
        : q.family === 'slope' ? { v: -q.alpha, exact: false }
        : { v: Math.pow(q.ratio, q.alpha), exact: false };
    case 'dist-mean-growth':
      return { v: Math.pow(q.ratio, 1 / q.alpha - 1), exact: false };
    case 'p8-dice-var': {
      const r = rat(BigInt(35 * q.n), 12n);
      return { v: ratNum(r), exact: false, text: fracBigStr(r) };
    }
    case 'p8-share':
      return { v: 2 * normCdfIndep(q.k) - 1, exact: false, text: null };
    case 'p8-pareto-tail':
      return { v: paretoTailIndep(q.alpha, q.xm, q.x), exact: false, text: null };
    case 'p8-moments':
      return { v: q.alpha, exact: true };
    case 'p8-avg-count':
      return { v: q.root * q.root, exact: true };
    /* ---- module 09: exact rationals for polynomials, a series-built ln, exp and π for growth ---- */
    case 'rate-average': {
      if (q.family === 'drone') return { v: Number(BigInt(q.p) * BigInt(q.a + q.b) + BigInt(q.q)), exact: true };
      if (q.family === 'fall') return { v: ratNum(ratMul(rat(49n, 10n), rat(BigInt(q.a + q.b), 1n))), exact: false };
      return { v: ratNum(ratDiv(decRat(q.v3 - q.v1), decRat(q.t3 - q.t1))), exact: false };
    }
    case 'rate-instant': {
      if (q.family === 'cube') return { v: Number(3n * BigInt(q.s) * BigInt(q.s)), exact: true };
      const twoPiR = 2 * piIndep() * q.r;
      if (q.family === 'ripple') return { v: twoPiR, exact: false, text: sigText(twoPiR, 4) };
      // slope of c·t² + q·t at t: 2·c·t + q, exactly
      return { v: ratNum(ratAdd(ratMul(rat(2n), ratMul(decRat(q.c), decRat(q.t))), decRat(q.q))), exact: false };
    }
    case 'rate-secant': {
      // average over [x, x + h] minus the slope at x: c·(2x + h) + q − (2cx + q) = c·h; before x it is −c·h
      return { v: (q.side === 'after' ? 1 : -1) * ratNum(ratMul(decRat(q.c), decRat(q.h))), exact: false };
    }
    case 'rate-meaning':
      return { v: 0, exact: true, text: MEANINGS[q.family] };
    case 'num-difference': {
      const yM = decRat(q.yM), y0 = decRat(q.y0), yP = decRat(q.yP), h = decRat(q.h);
      return { v: ratNum(q.method === 'forward' ? ratDiv(ratSub(yP, y0), h) : ratDiv(ratSub(yP, yM), ratMul(rat(2n), h))), exact: false };
    }
    case 'num-error-scaling': {
      // truncation error ∝ h^p: p = 2 for a central difference, 1 for a forward difference or Euler's method,
      // so a step divided by D cuts the error by D² or by D
      return { v: 0, exact: true, text: scalingLabel(scalingDen(q)) };
    }
    case 'num-roundoff':
      return { v: 0, exact: true, text: SOURCES[q.source === 'truncation' ? 0 : 1] };
    case 'exp-doubling': {
      const L2 = ln2Indep();
      const v = q.family === 'inverse' ? L2 / q.T
        : q.family === 'half-life' ? L2 / -q.k
        : lnIndep(q.F) / q.k;
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'exp-rule70': {
      const exact = ln2Indep() / lnIndep(1 + q.r / 100);
      const rule = 70 / q.r;
      if (q.family === 'rule') return { v: rule, exact: true };
      const v = q.family === 'gap' ? exact - rule : exact;
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'shape-kind':
      return { v: 0, exact: true, text: SHAPES[q.family] };
    case 'euler-step': {
      // dy/dt = y: (1 + h)ⁿ from 1 · dy/dt = 2y: (1 + 2h)ⁿ · dy/dt = t from 0: h²·(0 + 1 + … + n − 1)
      if (q.family === 'ramp') return { v: ratNum(ratMul(ratPow(decRat(q.h), 2), rat(BigInt(q.n * (q.n - 1)), 2n))), exact: false };
      return { v: ratNum(ratPow(ratAdd(rat(1n), ratMul(rat(BigInt(q.family === 'grow' ? 1 : 2), 1n), decRat(q.h))), BigInt(q.n))), exact: false };
    }
    case 'euler-halving': {
      // half the error of (1 + 1/n)ⁿ against the checker's own e
      const n = Number(q.n);
      return { v: (expIndep(1) - Math.pow(1 + 1 / n, n)) / 2, exact: false, text: sigText(((expIndep(1) - Math.pow(1 + 1 / n, n)) / 2), 4) };
    }
    case 'p9-speed':
      return { v: ratNum(ratDiv(decRat(q.dist), decRat(q.hours))), exact: true };
    case 'p9-line':
      return { v: ratNum(ratDiv(rat(BigInt(q.d2 - q.d1), 1n), rat(BigInt(q.t2 - q.t1), 1n))), exact: true };
    case 'p9-deriv': {
      // slope of c·t^p at x: c·p·x^(p−1)
      const r = ratMul(decRat(q.c), ratMul(rat(BigInt(q.power), 1n), ratPow(decRat(q.x), BigInt(q.power - 1))));
      return { v: ratNum(r), exact: true };
    }
    case 'p9-doubling': {
      const v = ln2Indep() / q.T;
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'p9-euler':
      return { v: ratNum(ratMul(decRat(q.y0), ratAdd(rat(1n), decRat(q.h)))), exact: false };
    /* ---- module 10: a delayed loop of its own, ratios, and the series-built ln 2 ---- */
    case 'fb-step': {
      // e₀ given; each step adds −g × the error measured d steps before the step (nothing before the start)
      let prev = [q.e0], past = 0;
      for (let k = 1; k <= q.k; k++) {
        const seen = k - 1 - q.d;
        const value = prev[prev.length - 1] - q.g * (seen < 0 ? 0 : prev[seen]);
        prev.push(value);
      }
      return { v: prev[q.k], exact: true };
    }
    case 'sir-r0':
      return { v: q.beta / q.gamma, exact: true, text: sigText(q.beta / q.gamma, 4) };
    case 'sir-beta':
      return { v: q.R0 / q.D, exact: true, text: sigText(q.R0 / q.D, 4) };
    case 'sir-doubling':
      return q.family === 'direct' ? { v: ln2Indep() / (q.beta - q.gamma), text: sigText(ln2Indep() / (q.beta - q.gamma), 4) } : { v: q.gamma + ln2Indep() / q.T, text: sigText(q.gamma + ln2Indep() / q.T, 4) };
    case 'sir-peak-s':
      return { v: 100 / q.R0, exact: true, text: sigText(100 / q.R0, 4) };
    case 'sir-threshold':
      return { v: 100 * (1 - 1 / q.R0), exact: true, text: sigText(100 * (1 - 1 / q.R0), 4) };
    case 'sir-final-size':
      return q.family === 'town' ? { v: q.z * q.N, exact: true } : { v: 100 * (q.z - (1 - 1 / q.R0)), exact: true, text: sigText(100 * (q.z - (1 - 1 / q.R0)), 4) };
    case 'sir-rt':
      return { v: q.R0 * q.share, exact: true, text: sigText(q.R0 * q.share, 4) };
    case 'sir-conserve':
      return { v: q.N - q.S - q.I, exact: true };
    case 'sir-outbreak-chance':
      return q.family === 'none' ? { v: 0, exact: true } : q.family === 'several' ? { v: 100 * (1 - Math.pow(1 / q.R0, q.k)), text: sigText(100 * (1 - Math.pow(1 / q.R0, q.k)), 4) } : { v: 100 * (1 - 1 / q.R0), text: sigText(100 * (1 - 1 / q.R0), 4) };
    case 'fb-kind':
    case 'sir-growth':
      return { v: 0, exact: true, text: DRILLS10[p.kind].want(q, p) };
    case 'p10-ratio':
      return { v: q.beta / q.gamma, exact: true, text: sigText(q.beta / q.gamma, 4) };
    case 'p10-percent':
      return { v: 100 * q.share, exact: true };
    case 'p10-doubling':
      return { v: ln2Indep() / q.k, text: sigText(ln2Indep() / q.k, 4) };
    case 'p10-chain':
      return { v: q.c * q.p, exact: true };
    case 'p10-share':
      return { v: q.R0 * q.share, exact: true, text: sigText(q.R0 * q.share, 4) };
    /* ---- module 11: maps and flows, a cycle, steps, species, stretching and a computer's orbit ---- */
    case 'ds-map-slope':
      return { v: 1 - q.h * q.b, exact: false, text: sigText(1 - q.h * q.b, 4) };
    case 'ds-flow-equilibrium':
      return { v: q.a / q.b, exact: false, text: fixRef(q.a / q.b) };
    case 'ds-verdict':
    case 'ds-method-order':
    case 'ds-lyapunov-reading':
      return { v: 0, exact: true, text: DRILLS11[p.kind].want(q, p) };
    case 'ds-euler-limit':
      return { v: 2 / q.k, exact: false, text: fixRef(2 / q.k) };
    case 'ds-euler-value': {
      const v = q.y0 * Math.pow(q.factor, q.n);
      return { v: v, exact: false, text: shortRef(v) ? fixRef(v) : sigText(v, 4) };
    }
    case 'ds-heun-step': {
      const z = q.a * q.h, v = q.y0 * (1 + z + z * z / 2);
      return { v: v, exact: false, text: fixRef(v) };
    }
    case 'ds-conserved': {
      const v = q.x0 - lnIndep(q.x0) + q.y0 - lnIndep(q.y0);
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'ds-lyapunov': {
      const v = Math.log(Math.abs(q.family === 'hump' ? 2 - q.r : q.c));
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'ds-precision': {
      const v = q.family === 'size' ? q.e0 * Math.pow(2, q.n) : Math.log(q.target / q.e0) / Math.LN2;
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'ds-cycle':
      return { v: 5 - (q.r - 1) * (q.r - 1), exact: false, text: sigText(5 - (q.r - 1) * (q.r - 1), 4) };
    case 'p11-hump-slope':
      return { v: 2 - q.r, exact: false, text: sigText(2 - q.r, 4) };
    case 'p11-fixed':
      return { v: q.b / (1 - q.a), exact: false, text: fixRef(q.b / (1 - q.a)) };
    case 'p11-euler': {
      const v = q.y0 * (1 + q.a * q.h);
      return { v: v, exact: false, text: fixRef(v) };
    }
    case 'p11-ln':
      return { v: Math.log(q.x), exact: false, text: sigText(Math.log(q.x), 4) };
    case 'p11-rate-slope':
      return { v: -q.b, exact: false, text: sigText(-q.b, 4) };
    /* ---- module 12: gaps of the cascade, windows, exponents, shares, a computer's orbit. The page prints its cascade to
              six or seven decimals and its answers follow from what it prints, so the reference is rounded as the prompt is;
              the unrounded values are checked against the reference in the module's own rules. ---- */
    case 'lc-period':
    case 'lc-exponent-sign':
    case 'lc-fate':
      return { v: 0, exact: true, text: DRILLS12[p.kind].want(p.params, p) };
    case 'lc-gap-ratio': {
      const sh = q.shown, v = (sh[1] - sh[0]) / (sh[2] - sh[1]);                 // from the three values the prompt prints
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'lc-limit': {
      const list = q.map === 'hump' ? REF12.cascadeRef().r : REF12.sineRef().R, top = q.map === 'hump' ? 4 : 1;
      const sh = [list[q.k - 2], list[q.k - 1], list[q.k]].map(function (v) { return Number(v.toFixed(q.digits)); });
      const mult = Number(((sh[1] - sh[0]) / (sh[2] - sh[1])).toFixed(4)), pile = sh[2] + (sh[2] - sh[1]) / (mult - 1);
      const v = q.form === 'pile' ? pile : q.form === 'above' ? pile - sh[2] : top - pile;
      return { v: v, exact: false, text: q.map === 'hump' && q.form === 'pile' ? sigText(v, 6) : sigText(Number(v.toFixed(6)), 7) };   // as the solution prints it
    }
    case 'lc-window': {
      const w = REF12.windows()[q.period], six = function (v) { return Number(v.toFixed(6)); }, pile = six(REF12.pileUp().limit);
      const open = six(w.open), close = six(w.close), sup = six(w.super);
      const v = { width: close - open, middle: (open + close) / 2, above: open - pile, share: 100 * (close - open) / (4 - pile), inside: sup - open, left: 4 - open }[q.form];
      return { v: v, exact: false, text: sigText(v, q.form === 'share' ? 4 : 6) };
    }
    case 'lc-exponent-cycle': {
      let product = 1;
      if (q.family === 'two') product = 5 - (q.r - 1) * (q.r - 1);              // the two-cycle's multiplier in closed form
      else q.shown.forEach(function (x) { product *= q.r * (1 - 2 * x); });      // the slopes at the points the prompt prints
      const v = Math.log(Math.abs(product)) / (q.family === 'two' ? 2 : q.family === 'three' ? 3 : 4);
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'lc-precision-trade': {
      const v = q.family === 'more' ? q.k * lnIndep(10) / q.lam : lnIndep(0.1 / q.e0) / q.lam;
      return { v: v, exact: false, text: sigText(v, 3) };
    }
    case 'lc-share': {
      const one = function (x) { return REF12.share(x); }, x = q.x;
      const v = 100 * (q.form === 'below' ? one(x) : q.form === 'above' ? 1 - one(x) : q.form === 'between' ? one(x[1]) - one(x[0]) : 2 * one(x));
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'lc-stretch':
      return { v: Math.abs(q.r * (1 - 2 * q.x)), exact: false, text: sigText(Math.abs(q.r * (1 - 2 * q.x)), 4) };
    case 'lc-dyadic': {                                                          // the start m ÷ 2^p in binary: its last 1 sits `place` digits in
      let n = BigInt(q.m), zeros = 0;
      while (n % 2n === 0n) { n /= 2n; zeros++; }
      const v = q.form === 'zero' ? q.p - zeros : REF12.trueDouble(q.m, Math.pow(2, q.p), q.k);
      return { v: v, exact: true };
    }
    case 'lc-exit-step':
      return { v: REF12.exit(q.r, q.x0, 40), exact: true };
    case 'p12-step':
      return { v: ratNum(ratMul(ratMul(decRat(q.r), decRat(q.x0)), ratSub(rat(1n), decRat(q.x0)))), exact: false };
    case 'p12-slope':
      return { v: ratNum(ratMul(decRat(q.r), ratSub(rat(1n), ratMul(rat(2n), decRat(q.x))))), exact: false };
    case 'p12-mod':
      return { v: REF12.trueDouble(q.m, Math.pow(2, q.p), q.k), exact: true };
    case 'p12-doublings': {
      if (q.growth) return { v: Math.pow(2, q.k), exact: true };
      const v = q.e * lnIndep(10) / ln2Indep();
      return { v: v, exact: false, text: sigText(v, 4) };
    }
    case 'p12-fixed':
      return { v: ratNum(ratSub(rat(1n), ratDiv(rat(1n), decRat(q.r)))), exact: false };
    // modules 13 and 14: read from the prompt itself, table and all
    default:
      if (DRILLS13[p.kind]) return { v: 0, exact: true, text: DRILLS13[p.kind].want(p.params, p) };
      if (DRILLS14[p.kind]) return { v: 0, exact: true, text: DRILLS14[p.kind].want(p.params, p) };
      if (/^(?:net|p14)-/.test(p.kind)) { try { return REF14.answer(p); } catch (e) { return { v: NaN, text: String(e && e.message || e) }; } }
      if (!/^(?:gt|p13)-/.test(p.kind)) return null;
      // a prompt whose table does not fit its question has no answer: that fails the rule at hand instead of stopping the verifier
      try { return REF13.answer(p); } catch (e) { return { v: NaN, text: String(e && e.message || e) }; }
  }
}

/* Generated problem text must never print a hyphen where a minus belongs. */
function hasAsciiMinus(html) {
  return /-(?=[\d(])/.test(stripTags(html));
}

/* ============================================================ */

/* ---------- doubling claims: "doubles every X", recomputed from the growth formula beside it ----------
   That something doubles every so often is a claim this rule can test only when a growth formula
   sits beside it, in the same sentence, clause or table cell. Three kinds of formula are read:
   a power b^E whose exponent is a multiple or a fraction of one time variable (4^t, 2^(t ÷ 3), 16ᵗ),
   e^(c·time), and a stated continuous rate ("k = 0.05 per day" beside "grows continuously").
   The doubling time is ln 2 ÷ ln(b^E per unit of time), ln 2 ÷ c, or ln 2 ÷ k, counted in the
   formula's time unit, which is taken to be the unit the statement names. The statement must
   hold to 2%; "about", "roughly" and the like allow 10%. A
   "doubles every X" with no formula beside it is left alone: there is nothing to recompute from. */
const NUM_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
const TIME_UNIT = 'nanoseconds?|microseconds?|milliseconds?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|generations?|steps?|rounds?|periods?|iterations?|cycles?';
const TIME_VARS = 'tnhdkj';
const SUP_CHARS = /[\u2070-\u207C\u207F\u1D2C-\u1D6A\u02B0-\u02B8\u02E2\u02E3\u1D43\u1D9C]+/g;
const SUP_PLAIN = { '\u2070': '0', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9', '\u207A': '+', '\u207B': '-', '\u207F': 'n', '\u1D57': 't', '\u1D4F': 'k', '\u02B0': 'h', '\u1D48': 'h', '\u1D49': 'd', '\u1D56': 'p', '\u02E2': 's', '\u1D5C': 'r', '\u1D63': 'x' };
function unSup(s) { return String(s).replace(SUP_CHARS, function (run) { return run.split('').map(function (ch) { return SUP_PLAIN[ch] || ''; }).join(''); }); }
function parseNum(s) {
  const t = unSup(s).replace(/,/g, '').replace(/[\u00D7x]/g, 'x').replace(/\s+/g, '');
  const sci = /^(\d+(?:\.\d+)?)x10([-+]?\d+)$/.exec(t);
  if (sci) return Number(sci[1]) * Math.pow(10, Number(sci[2]));
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}
// "half day", "half a day", "2 days", "two days", "one and a half hours", "0.5 days", "every day"
function parseDuration(s) {
  const m = new RegExp('^\\s*(?:(one\\s+and\\s+a\\s+half|(?:a|an|one)\\s+half|half(?:\\s+(?:a|an))?|[\\d.,]+|[a-z]+)\\s+)?(' + TIME_UNIT + ')\\b', 'i').exec(s);
  if (!m) return null;
  let x = 1;                                     // "every day"
  if (m[1] !== undefined) {
    if (/^one\s+and/i.test(m[1])) x = 1.5;
    else if (/half/i.test(m[1])) x = 0.5;
    else if (/^[\d.,]+$/.test(m[1])) x = Number(m[1].replace(/,/g, ''));
    else { if (!(m[1].toLowerCase() in NUM_WORDS)) return null; x = NUM_WORDS[m[1].toLowerCase()]; }
  }
  if (!(x > 0)) return null;
  return { value: x, unit: m[2].toLowerCase().replace(/s$/, '') };
}
// a·time for "t", "3t", "3 t", "0.5 · t", "t ÷ 8", "t/3"; null when the exponent is anything else or not growing
function timeScale(expr) {
  const e = unSup(expr).replace(/\u00F7/g, '/').replace(/[·\u00D7*]/g, '*').replace(/\s+/g, ' ').trim();
  const m = /^(?:(\d+(?:\.\d+)?)\s*\*\s*|(\d+(?:\.\d+)?)\s+)?([a-z])\s*(?:\/\s*(\d+(?:\.\d+)?))?$/.exec(e);
  if (!m || TIME_VARS.indexOf(m[3]) < 0) return null;
  const times = m[1] !== undefined ? Number(m[1]) : m[2] !== undefined ? Number(m[2]) : 1;
  const over = m[4] !== undefined ? Number(m[4]) : 1;
  return times > 0 && over > 0 ? { variable: m[3], perUnit: times / over } : null;
}
const CLAIMS_ALL_RE = /\bdoubl(?:es|e|ed|ing)\s+(?:(?:about|approximately|roughly|around|almost|nearly)\s+)?(?:every|in|after|within)\s/gi;
const POWER_RE = /(\d+(?:\.\d+)?)\s*\^\s*(?:\(([^()]*)\)|([A-Za-z]))/g;
const POWER_SUP_RE = /(\d+(?:\.\d+)?)([\u2070-\u207C\u207F\u1D2C-\u1D6A\u02B0-\u02B8\u02E2\u02E3\u1D43\u1D9C]+)/g;
const EXPO_RE = /e\s*\^\s*\(([^()]*)\)/g;
const RATE_RE = new RegExp('(?:rate\\s+(?:of\\s+)?k\\s*=\\s*|k\\s*=\\s*|rate\\s+of\\s+|rate\\s+)((?:\\d+(?:\\.\\d+)?\\s*[×x]\\s*10\\s*[\u207B\u2212-]?[\\u2070\u00B9\u00B2\u00B3\u2074-\u2079]*|\\d+(?:\\.\\d+)?(?:e[-+]?\d+)?)|\\d+(?:\\.\\d+)?)\\s*(?:per|a|an|each|every)\\s+(' + TIME_UNIT + ')\\b', 'gi');
const CONTINUOUS_RE = /continuous|proportional to its (?:size|amount)|dy\/dt\s*=\s*k\s*y/i;
const QUALIFIER_RE = /about|approx|rough|around|≈|nearly|almost|close to|not far from/i;
// the growth formulas in one piece of text, each with the doubling time it implies
function growthFormulas(seg) {
  const out = [];
  let m;
  const LN = ln2Indep();
  POWER_RE.lastIndex = 0;
  while ((m = POWER_RE.exec(seg)) !== null) {
    const scale = timeScale(m[2] !== undefined ? m[2] : m[3]);
    const b = Number(m[1]);
    if (!scale || !(b > 1)) continue;
    out.push({ at: m.index, text: m[0], doubling: LN / (scale.perUnit * lnIndep(b)) });
  }
  POWER_SUP_RE.lastIndex = 0;
  while ((m = POWER_SUP_RE.exec(seg)) !== null) {
    const scale = timeScale(m[2]);
    const b = Number(m[1]);
    if (!scale || !(b > 1)) continue;
    out.push({ at: m.index, text: m[0], doubling: LN / (scale.perUnit * lnIndep(b)) });
  }
  EXPO_RE.lastIndex = 0;
  while ((m = EXPO_RE.exec(seg)) !== null) {
    const scale = timeScale(m[1]);
    if (scale) out.push({ at: m.index, text: m[0], doubling: LN / scale.perUnit });
  }
  RATE_RE.lastIndex = 0;
  while ((m = RATE_RE.exec(seg)) !== null) {
    const k = parseNum(m[1]);
    if (!CONTINUOUS_RE.test(seg) || !(k > 0)) continue;
    out.push({ at: m.index, text: m[0], doubling: LN / k, unit: m[2].toLowerCase().replace(/s$/, '') });
  }
  return out;
}
// the pieces of text in which a claim and its formula are "beside" each other: sentence, clause or cell;
// aria-label attributes count as pieces of their own
function claimSegments(html) {
  const s = String(html)
    .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, '^($1)')
    .replace(/<\/?(?:p|li|td|th|div|tr|dd|dt|h[1-6]|summary|figcaption|button|section|article|table|thead|tbody|ul|ol|blockquote|br)\b[^>]*>/gi, '\n');
  const segs = plainText(s).split(/\n|;|(?<=[.!?\u2026])\s+/);
  String(html).replace(/aria-label="([^"]*)"/g, function (all, v) { segs.push(v.replace(/&amp;/g, '&').replace(/&quot;/g, '"')); return all; });
  return segs;
}
/* Every "doubles every X" in html that has a growth formula beside it, as
   { text, stated, unit, formula, computed, qualified, ok }. */
export function doublingClaims(html) {
  const out = [];
  claimSegments(html).forEach(function (seg) {
    let m;
    CLAIMS_ALL_RE.lastIndex = 0;
    while ((m = CLAIMS_ALL_RE.exec(seg)) !== null) {
      const d = parseDuration(seg.slice(m.index + m[0].length));
      if (!d) continue;
      const formulas = growthFormulas(seg).filter(function (f) { return !f.unit || f.unit === d.unit; });
      if (!formulas.length) continue;   // no formula beside it: not a claim this rule can test
      let best = null, dist = Infinity;
      formulas.forEach(function (f) { const dd = Math.abs(f.at - m.index); if (dd < dist) { dist = dd; best = f; } });
      const after = m.index + m[0].length;
      const qualified = QUALIFIER_RE.test(seg.slice(Math.max(0, m.index - 40), m.index)) || QUALIFIER_RE.test(seg.slice(after, after + 40));
      const computed = best.doubling;
      // a duration is not a rounded count: "every 1 day" is not within rounding of half a day
      const tol = (qualified ? 0.1 : 0.02) * computed;
      out.push({ text: seg.trim().slice(0, 120), stated: d.value, unit: d.unit, formula: best.text, computed: computed, qualified: qualified, ok: Math.abs(d.value - computed) <= tol + 1e-12 });
    }
  });
  return out;
}

/* ---------- lab drawing: every module's lab on a stage that writes down every call ----------
   The headless load never draws, so a line that is never drawn (points keyed {t, y} handed
   to a plot layer that reads x and y, say) looks exactly like one that is.  Each module's
   own lab code is run here on a stage whose canvases write down every call, at six widths,
   through every control in its Play section: every element with a click handler (twice),
   every slider (finely, then at its ends and middle after each click), number inputs,
   pointer drags and wheel turns on the canvases, timers, animation frames and interval
   ticks.  What every drawing must satisfy, whatever module drew it:
     • every coordinate of every drawing call is a finite number;
     • nothing the lab code draws with throws, and the plot layer never reports a point
       without x or y;
     • every label lies inside its canvas, and no two labels overlap;
     • no data line and no dot lies under a label's plate.
   Extra, per module: every dot lies on a drawn line (where dots mark points of lines);
   a data line never runs through a label that has no plate; every dot lies on its canvas.
   Exported so the negative tests can hand it altered lab code. */
const VOID_TAGS = { br: 1, img: 1, input: 1, hr: 1, meta: 1, link: 1, source: 1, area: 1, col: 1, embed: 1, track: 1, wbr: 1, path: 1, circle: 1, line: 1, rect: 1, use: 1, polygon: 1, polyline: 1, ellipse: 1, stop: 1 };
const BUBBLES = { click: 1, input: 1, change: 1, pointerdown: 1, pointermove: 1, pointerup: 1, pointercancel: 1, mousedown: 1, mousemove: 1, mouseup: 1, touchstart: 1, touchmove: 1, touchend: 1, wheel: 1, keydown: 1, keyup: 1, focus: 1, blur: 1 };
// width of a character in em, Helvetica-like (the UI font of every common system is within a few per cent);
// a monospace font is 0.6 em for every character
const CHAR_EM = {};
' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~'.split('').forEach(function (c, i, arr) {
  CHAR_EM[c] = [0.278, 0.278, 0.355, 0.556, 0.556, 0.889, 0.667, 0.191, 0.333, 0.333, 0.389, 0.584, 0.278, 0.333, 0.278, 0.278, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.278, 0.278, 0.584, 0.584, 0.584, 0.556, 1.015, 0.667, 0.667, 0.722, 0.722, 0.667, 0.611, 0.778, 0.722, 0.278, 0.5, 0.667, 0.556, 0.833, 0.722, 0.778, 0.667, 0.778, 0.722, 0.667, 0.611, 0.722, 0.667, 0.944, 0.667, 0.667, 0.611, 0.278, 0.278, 0.278, 0.469, 0.556, 0.333, 0.556, 0.556, 0.5, 0.556, 0.556, 0.278, 0.556, 0.556, 0.222, 0.222, 0.5, 0.222, 0.833, 0.556, 0.556, 0.556, 0.556, 0.333, 0.5, 0.278, 0.556, 0.5, 0.722, 0.5, 0.5, 0.5, 0.334, 0.26, 0.334, 0.584][i];
});
Object.assign(CHAR_EM, { '\u00D7': 0.584, '\u2212': 0.584, '\u2248': 0.584, '\u2265': 0.584, '\u2264': 0.584, '\u00B2': 0.333, '\u00B3': 0.333, '\u00B7': 0.278, '\u2013': 0.556, '\u2014': 1.0, '\u2019': 0.191, '\u2192': 0.9 });
function textEm(text, mono) {
  if (mono) return 0.6 * String(text).length;
  let w = 0;
  for (const c of String(text)) w += CHAR_EM[c] !== undefined ? CHAR_EM[c] : 0.6;
  return w * 1.04;
}
const CTX_FIELDS = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'textAlign', 'textBaseline', 'globalAlpha', 'lineJoin', 'lineCap', 'lineDashOffset'];
function selMatch(el, compound) {
  const re = /([a-z][a-z0-9]*)|#([-\w]+)|\.([-\w]+)|\[([-\w]+)(?:(["^$*~|]?=)"?([^\]"]*)"?)?\]|:([-\w]+(?:\([^)]*\))?)/g;
  let m, any = false;
  while ((m = re.exec(compound)) !== null) {
    any = true;
    if (m[1] && el.tag !== m[1].toLowerCase()) return false;
    if (m[2] && el.attrs.id !== m[2]) return false;
    if (m[3] && !(String(el.attrs.class || '').split(/\s+/).indexOf(m[3]) >= 0)) return false;
    if (m[4]) {
      const name = m[4], v = el.attrs[name];
      if (!(name in el.attrs)) return false;
      if (m[6]) {
        const want = m[8];
        if (m[6] === '=' && v !== want) return false;
        if (m[6] === '^=' && !String(v).startsWith(want)) return false;
        if (m[6] === '$=' && !String(v).endsWith(want)) return false;
        if (m[6] === '*=' && String(v).indexOf(want) < 0) return false;
        if (m[6] === '!=' && v === want) return false;
      }
    }
    if (m[9] && m[9] !== 'first-child' && m[9] !== 'last-child' && m[9] !== 'not(.x)') { /* pseudo-classes are not modelled */ }
  }
  return any;
}
function selMatches(el, sel) {
  return sel.split(',').some(function (one) {
    const parts = one.trim().split(/\s*>\s*|\s+/).filter(Boolean);
    if (!parts.length || !selMatch(el, parts[parts.length - 1])) return false;
    let p = el, child = false;
    for (let k = parts.length - 2; k >= 0; k--) {
      if (parts[k] === '>') { child = true; continue; }
      p = child ? p.parent : null;
      while (p && !selMatch(p, parts[k])) { if (child) return false; p = p.parent; }
      if (!p) return false;
      child = false;
    }
    return true;
  });
}

/* Module 13's two meeting-point plots: a large dot says that two things meet there (both players' best responses; what A and
   B earn), so marks of two colours must pass through it: thick lines, or the shading that stands for a player who is
   indifferent everywhere. Both must also be there when nothing is dotted. */
export function meetingFaults(ops) {
  const lines = ops.filter(function (o) { return o.k === 'seg' && o.width >= 2; });
  const bands = ops.filter(function (o) { return o.k === 'band' && (o.x > 0 || o.y > 0); });       // the page’s own ground starts at the corner of the canvas
  const count = function (list, shades) { return list.map(function (o) { return o.color; }).filter(function (c, i, all) { return all.indexOf(c) === i; }).length + shades.length; };
  const off = function (o, s) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], len = dx * dx + dy * dy, u = len ? Math.max(0, Math.min(1, ((o.x - s.a[0]) * dx + (o.y - s.a[1]) * dy) / len)) : 0;
    return Math.hypot(s.a[0] + u * dx - o.x, s.a[1] + u * dy - o.y);
  };
  const out = [];
  if (count(lines, bands) < 2) out.push('only ' + count(lines, bands) + ' of the two things compared is drawn');
  ops.filter(function (o) { return o.k === 'dot' && o.r >= 5; }).forEach(function (o) {
    const through = count(lines.filter(function (s) { return off(o, s) <= 1.5; }), bands.filter(function (b) { return o.x >= b.x - 1.5 && o.x <= b.x + b.w + 1.5 && o.y >= b.y - 1.5 && o.y <= b.y + b.h + 1.5; }));
    if (through < 2) out.push('the dot at (' + o.x.toFixed(0) + ', ' + o.y.toFixed(0) + ') px marks a meeting point, but only ' + through + ' line passes through it');
  });
  return out;
}

/* Module 14's canvases, read back from the recording and held against the readouts beside them (`now`: the last text
   written to each readout). The network is rebuilt from the dots and lines alone. */
export function networkFaults(id, ops, now) {
  const out = [], texts = ops.filter(function (o) { return o.k === 'text'; }), dots = ops.filter(function (o) { return o.k === 'dot'; });
  const near = function (text, v, digits) { return Math.abs(Number(text) - v) <= 0.6 * Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1)) - (digits || 3) + 1); };
  // a ruler from an axis's own labels: pixel → value (two labels fix it, the others must agree)
  const ruler = function (marks) {
    if (marks.length < 2) { out.push('an axis with fewer than two labels'); return function () { return NaN; }; }
    const a = marks[0], b = marks[marks.length - 1], f = function (px) { return a[1] + (px - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); };
    marks.forEach(function (m) { if (Math.abs(f(m[0]) - m[1]) > 0.02 * Math.abs(b[1] - a[1])) out.push('the axis labels are not evenly placed'); });
    return f;
  };
  if (id === 'lab-build-map') {
    const segs = ops.filter(function (o) { return o.k === 'seg'; });
    const at = function (p) { let best = -1, d = 0.75; dots.forEach(function (o, i) { const e = Math.hypot(o.x - p[0], o.y - p[1]); if (e < d) { d = e; best = i; } }); return best; };
    const links = segs.map(function (s) { return [at(s.a), at(s.b)]; });
    const N = Number(now['lab-build-count-val']);
    if (dots.length !== N) out.push(dots.length + ' dots for ' + N + ' nodes');
    if (links.some(function (l) { return l[0] < 0 || l[1] < 0; })) return out.concat(['a link that does not run from node to node']);
    if (String(links.length) !== now['lab-build-links']) out.push(links.length + ' links are drawn, ' + now['lab-build-links'] + ' are counted');
    const f = REF14.facts(dots.length, links);
    if (String(f.most) !== now['lab-build-most']) out.push('the most links drawn at one node are ' + f.most + ', the readout says ' + now['lab-build-most']);
    if (!near(now['lab-build-average'], f.mean)) out.push('the drawn average is ' + f.mean + ', the readout says ' + now['lab-build-average']);
    if (links.length ? !near(now['lab-build-next'], f.next) : now['lab-build-next'] !== 'no links yet') out.push('the average at the end of a drawn link is ' + f.next + ', the readout says ' + now['lab-build-next']);
    if (String(f.big) !== now['lab-build-piece']) out.push('the largest drawn piece has ' + f.big + ' nodes, the readout says ' + now['lab-build-piece']);
    // among pieces of equal size any may be the one described
    const trips = f.sums.filter(Boolean).map(function (r) { return r.map(function (v, j) { return isFinite(v) ? j : -1; }).filter(function (j) { return j >= 0; }); }).map(function (set) { let s = 0; set.forEach(function (i) { set.forEach(function (j) { s += f.sums[i][j]; }); }); return s / (set.length * (set.length - 1)); });
    if (f.big > 1 ? !trips.some(function (t) { return near(now['lab-build-steps'], t); }) : now['lab-build-steps'] !== 'nowhere to go') out.push('the average trip in the drawing is ' + trips[0] + ', the readout says ' + now['lab-build-steps']);
    if (f.most > 0) dots.forEach(function (o, i) { if ((o.color === '--accent') !== (f.degree[i] === f.most)) out.push('node ' + i + ' with ' + f.degree[i] + ' links is drawn in ' + o.color); });
    dots.forEach(function (o, i) { dots.forEach(function (p, j) { if (f.degree[i] > f.degree[j] && o.r < p.r - 1e-9) out.push('a node with more links is drawn smaller'); }); });
  }
  if (id === 'lab-build-bars') {
    const bars = ops.filter(function (o) { return o.k === 'band' && (o.color === '--ink' || o.color === '--accent'); }), low = Math.max.apply(null, bars.map(function (b) { return b.y + b.h; }));
    const up = ruler(texts.filter(function (o) { return o.x < 48 && /^\d+$/.test(o.text); }).map(function (o) { return [o.y, Number(o.text)]; })), across = ruler(texts.filter(function (o) { return o.y > low && /^\d+$/.test(o.text); }).map(function (o) { return [o.x, Number(o.text)]; }));
    let nodes = 0, ends = 0;
    bars.forEach(function (b) { const c = up(b.y), k = across(b.x + b.w / 2); if (Math.abs(c - Math.round(c)) > 0.05 || Math.abs(k - Math.round(k)) > 0.1) out.push('a bar stands for ' + c.toFixed(2) + ' nodes with ' + k.toFixed(2) + ' links'); nodes += Math.round(c); ends += Math.round(c) * Math.round(k); });
    if (nodes !== Number(now['lab-build-count-val'])) out.push('the bars add up to ' + nodes + ' nodes');
    if (ends !== 2 * Number(now['lab-build-links'])) out.push('the bars add up to ' + ends + ' ends of links');
  }
  if (id === 'lab-tails-plot') {
    const m = Number(now['lab-tails-m-val']), bottom = Math.max.apply(null, texts.map(function (o) { return o.y; }));
    const xs = texts.filter(function (o) { return Math.abs(o.y - bottom) < 1 && /^\d+$/.test(o.text); }).map(function (o) { return [o.x, Number(o.text)]; }), both = xs.length > 0 && xs[0][1] > 0;
    const up = ruler(texts.filter(function (o) { return /^[\d.]+%$/.test(o.text); }).map(function (o) { return [o.y, Math.log10(parseFloat(o.text) / 100)]; })), across = ruler(xs.map(function (p) { return both ? [p[0], Math.log10(p[1])] : p; }));
    [['chance', '--ink-soft'], ['flat', '--ink'], ['grown', '--accent']].forEach(function (r) {
      const line = ops.filter(function (o) { return o.k === 'seg' && o.color === r[1] && o.width === 1.8; }), own = dots.filter(function (o) { return o.color === r[1]; });
      if (line.length < 2) out.push('the law for "' + r[0] + '" is not drawn');
      if (own.length < 3) out.push('the network for "' + r[0] + '" has ' + own.length + ' dots');
      line.forEach(function (s) { const x = across(s.b[0]), k = both ? Math.pow(10, x) : x, y = up(s.b[1]), want = Math.log10(REF14.tail(r[0], m, Math.round(k))); if (Math.abs(k - Math.round(k)) > 0.02 * k + 0.01 || Math.abs(y - want) > 0.02) out.push('the law for "' + r[0] + '" is drawn at ' + Math.pow(10, y).toPrecision(3) + ' for ' + k.toFixed(2) + ' links, not at ' + Math.pow(10, want).toPrecision(3)); });
      const last = Math.max.apply(null, own.map(function (o) { const x = across(o.x); return both ? Math.pow(10, x) : x; }));
      if (Math.abs(last - Number(now['lab-tails-' + r[0] + '-most'])) > 0.02 * last + 0.01) out.push('the last dot of "' + r[0] + '" stands at ' + last);
    });
  }
  if (id === 'lab-apart-plot') {
    const up = ruler(texts.filter(function (o) { return o.x < 48 && /^\d+$/.test(o.text); }).map(function (o) { return [o.y, Number(o.text)]; })), low = Math.max.apply(null, texts.map(function (o) { return o.y; })), across = ruler(texts.filter(function (o) { return Math.abs(o.y - low) < 1; }).map(function (o) { return [o.x, Number(o.text)]; }));
    [['--ink', 'lab-apart-any'], ['--accent', 'lab-apart-hubs']].forEach(function (r) {
      const line = ops.filter(function (o) { return o.k === 'seg' && o.color === r[0] && o.width === 2.2; }), dot = dots.filter(function (o) { return o.color === r[0]; });
      if (line.length < 20) out.push('the curve behind ' + r[1] + ' is not drawn');
      line.forEach(function (s) { if (up(s.b[1]) > up(s.a[1]) + 0.01) out.push('the largest piece grows as nodes are lost'); if (up(s.a[1]) > 100 - across(s.a[0]) + 0.05) out.push('the largest piece is larger than what is left'); });
      if (dot.length !== 1 || Math.abs(up(dot[0].y) - Number(now[r[1]])) > 0.06 || Math.abs(across(dot[0].x) - Number(now['lab-apart-lost-val'])) > 0.1) out.push('the dot of ' + r[1] + ' is not where the readouts say');
      // the curve runs through its own dot, and first falls under a twentieth where the readout says
      else if (!line.some(function (s) { return Math.hypot(s.a[0] - dot[0].x, s.a[1] - dot[0].y) < 0.75 || Math.hypot(s.b[0] - dot[0].x, s.b[1] - dot[0].y) < 0.75; })) out.push('the curve of ' + r[1] + ' does not pass through its dot');
      const under = line.find(function (s) { return up(s.b[1]) < 4.99; });
      if (!under || Math.abs(across(under.b[0]) - Number(now[r[1] + '-end'])) > 0.62) out.push('the curve of ' + r[1] + ' falls under a twentieth at ' + (under ? across(under.b[0]).toFixed(1) : 'no point') + '%, the readout says ' + now[r[1] + '-end'] + '%');
    });
  }
  return out.slice(0, 5);
}

/* A lab's own claim about what it draws, checked on the recording: for module 04 the two curves must be where the
   band says they are.  The labelled levels of the vertical axis are the ruler (height is linear in the level on a
   linear scale, in the logarithm of the level on a log scale), and each curve is measured against it. */
export function raceFaults(ops) {
  const out = [];
  const texts = ops.filter(function (o) { return o.k === 'text'; });
  const row = texts.find(function (o) { return /^linear: \+/.test(o.text); });
  const col = texts.find(function (o) { return /^exponential: \u00D7/.test(o.text); });
  if (!row || !col) return ['the band does not name both rules'];
  const s = Number(row.text.replace(/^linear: \+/, '').replace(/ each period$/, ''));
  const m = Number(col.text.replace(/^exponential: \u00D7/, '').replace(/ each period$/, ''));
  // a level is named in digits (100, 1000) or as a power of ten (10· with superscript digits)
  const SUPV = { '\u2070': 0, '\u00B9': 1, '\u00B2': 2, '\u00B3': 3, '\u2074': 4, '\u2075': 5, '\u2076': 6, '\u2077': 7, '\u2078': 8, '\u2079': 9 };
  const level = function (text) {
    const p = /^10([\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+)$/.exec(text);
    if (p) return Math.pow(10, p[1].split('').map(function (c) { return SUPV[c]; }).join(''));
    return /^[\d.]+$/.test(text) ? Number(text) : NaN;
  };
  const ruler = texts.filter(function (o) { return o.x < 56 && level(o.text) > 0; }).map(function (o) { return [level(o.text), o.y, /^10[\u2070-\u2079]+$/.test(o.text)]; }).sort(function (a, b) { return a[0] - b[0]; });
  if (!(s >= 0) || !(m > 1) || ruler.length < 2) return ['the vertical axis names fewer than two levels to measure against'];
  // a log scale names its levels as powers of ten; height is then linear in the logarithm of the level
  const isLog = ruler.filter(function (r) { return r[2]; }).length >= 2;
  const scale = isLog ? function (v) { return Math.log(v) / Math.LN10; } : function (v) { return v; };
  const R = ruler.map(function (r) { return [scale(r[0]), r[1]]; });          // the ruler in the units of the scale
  const place = function (at, key) {                                           // where a scaled level (key 0) or a height (key 1) falls on the ruler
    const n = R.length;
    let k = n - 2;
    for (let j = 0; j < n - 1; j++) if (at >= Math.min(R[j][key], R[j + 1][key]) && at <= Math.max(R[j][key], R[j + 1][key])) { k = j; break; }
    const a = R[k], b = R[k + 1];
    return k === n - 2 && at < Math.min(a[key], b[key]) ? 0 : k;
  };
  const yOf = function (v) { const k = place(scale(v), 0), a = R[k], b = R[k + 1]; return a[1] + (scale(v) - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); };
  const scaledAt = function (y) { const k = place(y, 1), a = R[k], b = R[k + 1]; return a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]); };
  const inRuler = function (level) { return level >= ruler[0][0] - 1e-9 && level <= ruler[ruler.length - 1][0] + 1e-9; };
  const first = function (colour) {
    const segs = ops.filter(function (o) { return o.k === 'seg' && o.color === colour; });
    if (!segs.length) return null;
    const x = Math.min.apply(null, segs.map(function (o) { return o.a[0]; }));
    return segs.filter(function (o) { return Math.abs(o.a[0] - x) < 0.5; })[0].a;
  };
  const last = function (colour) {
    const segs = ops.filter(function (o) { return o.k === 'seg' && o.color === colour; });
    if (!segs.length) return null;
    const x = Math.max.apply(null, segs.map(function (o) { return o.b[0]; }));
    return segs.filter(function (o) { return Math.abs(o.b[0] - x) < 0.5; })[0].b;
  };
  const g0 = first('--ink-soft'), r0 = first('--accent');
  if (!g0 || !r0) return ['one of the two curves is not drawn'];
  const near = function (want, got) { return Math.abs(want - got) <= 2; };
  if (!near(yOf(100), g0[1])) out.push('the linear curve starts ' + g0[1].toFixed(1) + ' px up, not at the level of 100 (' + yOf(100).toFixed(1) + ' px)');
  if (!near(yOf(100), r0[1])) out.push('the exponential curve starts ' + r0[1].toFixed(1) + ' px up, not at the level of 100 (' + yOf(100).toFixed(1) + ' px)');
  if (!near(g0[0], r0[0])) out.push('the two curves do not start at the same time');
  const T = 20, linEnd = 100 + s * T, expEnd = 100 * Math.pow(m, T), g1 = last('--ink-soft'), r1 = last('--accent');
  if (inRuler(linEnd)) { if (!g1 || !near(yOf(linEnd), g1[1])) out.push('the linear curve ends at ' + (g1 ? g1[1].toFixed(1) + ' px' : 'nothing') + ', not at the level of 100 + ' + s + ' × 20 (' + yOf(linEnd).toFixed(1) + ' px)'); }
  const levelAt = function (y) { const v = scaledAt(y); return isLog ? Math.pow(10, v) : v; };   // the level at a height, read off the same ruler
  const frameTop = 54;
  if (expEnd <= levelAt(frameTop)) {
    if (!r1 || !near(yOf(expEnd), r1[1])) out.push('the exponential curve ends at ' + (r1 ? r1[1].toFixed(1) + ' px' : 'nothing') + ', not at the level of 100 × ' + m + '²⁰ (' + yOf(expEnd).toFixed(1) + ' px)');
  } else if (r1 && r1[1] > frameTop + 2) out.push('the exponential runs past the top of the plot but is drawn ending inside it');
  return out;
}

// A title that was chosen because it fits leaves 16 px free on its right; one that is only the shortest on offer may not.
// Titles sit in the band above the plot (y < 30); any other label to be held to this is named by a pattern.
function longTitles(ops, W, also) {
  return ops.filter(function (o) { return o.k === 'text' && o.align === 'left' && (o.y < 30 || (also && also.test(o.text))) && o.x + o.w > W - 16; })
    .map(function (o) { return 'the title "' + o.text + '" is too long for a chart ' + W + ' px wide'; });
}

export function labDrawing(opts) {
  const WIDTHS = opts.widths || [280, 320, 360, 390, 768, 1440];   // a screen 320 px wide leaves the canvas 280
  const QUIET = Object.assign({ '--line-soft': 1, '--line': 1, '--ink-faint': 1 }, opts.quiet || {});
  const st = { bad: [], seen: {}, drawings: 0, labels: 0, plates: 0, segments: 0, dots: 0, widths: [], canvases: 0, controls: 0, colours: {}, quietHits: 0 };
  const note = function (w, what) {
    const s = w + ' px: ' + what;
    st.colours.__notes = (st.colours.__notes || 0) + 1;
    if (!st.seen[s]) { st.seen[s] = 1; if (st.bad.length < 60) st.bad.push(s); }
  };
  // where the segment a–b enters and leaves the rectangle r ([x0, y0, x1, y1]; null if it never enters)
  const clipSeg = function (a, b, r) {
    if (!r) return [a[0], a[1], b[0], b[1]];
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const side = function (p, q) {
      if (p === 0) return q >= 0;
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
      return true;
    };
    if (!(side(-dx, a[0] - r[0]) && side(dx, r[0] + r[2] - a[0]) && side(-dy, a[1] - r[1]) && side(dy, r[1] + r[3] - a[1]))) return null;
    return [a[0] + t0 * dx, a[1] + t0 * dy, a[0] + t1 * dx, a[1] + t1 * dy];
  };
  const meets = function (a, b, p) { return clipSeg(a, b, [p.x, p.y, p.w, p.h]) !== null; };
  const inside = function (x, y, r) { return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h; };
  // how far the point p is from the segment a–b, in pixels
  const reach = function (p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len)) : 0;
    return Math.hypot(p.x - (a[0] + t * dx), p.y - (a[1] + t * dy));
  };
  const box = function (p) { return 'x ' + p.x.toFixed(0) + '\u2013' + (p.x + p.w).toFixed(0) + ', y ' + p.y.toFixed(0) + '\u2013' + (p.y + p.h).toFixed(0) + ' px'; };
  const plain = String(opts.html).replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');

  for (const width of WIDTHS) {
    /* ---- the stage: every element of the page's markup, with its parent, plus the ones the lab creates ---- */
    const all = [], timers = [], frames = [], ticks = [], docL = {}, winL = {};
    let clock = 1000;
    const name = function (el) { return el ? '<' + el.tag + (el.attrs.id ? '#' + el.attrs.id : el.attrs.class ? '.' + String(el.attrs.class).split(/\s+/)[0] : '') + '>' : 'nothing'; };
    const makeCanvas = function (e, a) {
      e.width = a.width ? Number(a.width) : width;
      e.height = a.height ? Number(a.height) : 150;
      e.ops = [];
      const ctx = { font: '10px x', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, lineJoin: 'miter', lineCap: 'butt', lineDashOffset: 0 };
      const stack = [];
      let clip = null, rectPending = null, path = [], pending = null;
      const snap = function () { const o = { clip: clip }; CTX_FIELDS.forEach(function (f) { o[f] = ctx[f]; }); return o; };
      const size = function () { return parseFloat(ctx.font) || 11; };
      const push = function (op) { e.ops.push(op); };
      ctx.save = function () { stack.push(snap()); };
      ctx.restore = function () { const o = stack.pop(); if (o) { clip = o.clip; CTX_FIELDS.forEach(function (f) { ctx[f] = o[f]; }); } };
      ctx.setTransform = ctx.resetTransform = ctx.translate = ctx.scale = ctx.rotate = ctx.transform = function () {};
      ctx.setLineDash = function () {};
      ctx.createLinearGradient = ctx.createRadialGradient = ctx.createPattern = function () { return { gradient: 1 }; };
      ctx.createImageData = function (w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
      ctx.getImageData = ctx.createImageData;
      ctx.putImageData = ctx.drawImage = function (x, y, w, h) { finite('an image', [x || 0, y || 0]); push({ k: 'band', x: 0, y: 0, w: e.width, h: e.height }); };
      ctx.rect = function (x, y, w, h) { finite('rect', [x, y, w, h]); rectPending = [x, y, w, h]; path.push({ rect: [x, y, w, h] }); };
      // a browser clips a dot to the current clip rectangle: a dot whose centre is outside it is not a dot on the canvas
      ctx.clip = function () {
        if (!rectPending) return;
        const r = rectPending;
        if (!clip) { clip = r.slice(); return; }
        const x0 = Math.max(clip[0], r[0]), y0 = Math.max(clip[1], r[1]);                     // [x, y, width, height] throughout
        clip = [x0, y0, Math.max(0, Math.min(clip[0] + clip[2], r[0] + r[2]) - x0), Math.max(0, Math.min(clip[1] + clip[3], r[1] + r[3]) - y0)];
      };
      const shown = function (x, y) { return !clip || (x >= clip[0] && x <= clip[0] + clip[2] && y >= clip[1] && y <= clip[1] + clip[3]); };
      ctx.beginPath = function () { path = []; rectPending = null; pending = null; };
      ctx.closePath = function () {};
      ctx.moveTo = function (x, y) { finite('moveTo', [x, y]); path.push({ p: [x, y] }); };
      ctx.lineTo = function (x, y) { finite('lineTo', [x, y]); const last = path[path.length - 1]; path.push({ p: [x, y], from: last && last.p }); };
      ctx.quadraticCurveTo = function (cx, cy, x, y) { finite('curveTo', [cx, cy, x, y]); const last = path[path.length - 1]; path.push({ p: [x, y], from: last && (last.p || (last.rect && [last.rect[0], last.rect[1]])) }); };
      ctx.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) { finite('curveTo', [c1x, c1y, c2x, c2y, x, y]); const last = path[path.length - 1]; path.push({ p: [x, y], from: last && last.p }); };
      ctx.arc = function (x, y, r) { finite('arc', [x, y, r]); pending = { k: 'dot', x: x, y: y, r: r }; path.push({ p: [x, y], arc: 1 }); };
      ctx.ellipse = function (x, y, rx, ry) { finite('ellipse', [x, y, rx, ry]); pending = { k: 'dot', x: x, y: y, r: Math.max(rx, ry) }; path.push({ p: [x, y], arc: 1 }); };
      ctx.strokeRect = function (x, y, w, h) { finite('strokeRect', [x, y, w, h]); push({ k: 'rect', x: x, y: y, w: w, h: h, color: String(ctx.strokeStyle), width: ctx.lineWidth }); };
      ctx.stroke = function () {
        path.forEach(function (pt) {
          if (pt.arc) { if (shown(pt.p[0], pt.p[1])) push({ k: 'ring', x: pt.p[0], y: pt.p[1], r: pending ? pending.r : 1, color: String(ctx.strokeStyle) }); }
          else if (pt.from) {
            const t = clipSeg(pt.from, pt.p, clip);
            if (t && Math.hypot(t[2] - t[0], t[3] - t[1]) > 0.01) push({ k: 'seg', a: [t[0], t[1]], b: [t[2], t[3]], color: String(ctx.strokeStyle), width: ctx.lineWidth });
          } else if (pt.rect) {
            const r = pt.rect, c = [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]];
            for (let k = 0; k < 4; k++) { const t = clipSeg(c[k], c[(k + 1) % 4], clip); if (t) push({ k: 'seg', a: [t[0], t[1]], b: [t[2], t[3]], color: String(ctx.strokeStyle), width: ctx.lineWidth }); }
          }
        });
        path = [];
      };
      ctx.fill = function () {
        if (pending) { pending.color = String(ctx.fillStyle); if (shown(pending.x, pending.y)) push(pending); pending = null; return; }
        const pts = path.filter(function (pt) { return pt.p && !pt.arc; }).map(function (pt) { return pt.p; });
        path.forEach(function (pt) { if (pt.rect) push({ k: 'band', x: pt.rect[0], y: pt.rect[1], w: pt.rect[2], h: pt.rect[3] }); });
        path = [];
        if (pts.length >= 3) push({ k: 'poly', pts: pts, color: String(ctx.fillStyle) });
      };
      ctx.fillRect = function (x, y, w, h) {
        finite('fillRect', [x, y, w, h]);
        push({ k: isPaper(String(ctx.fillStyle)) && w < 480 && h < 40 ? 'plate' : 'band', x: x, y: y, w: w, h: h, color: String(ctx.fillStyle) });
      };
      ctx.clearRect = function (x, y, w, h) { e.ops.length = 0; fresh.push(e); };
      ctx.measureText = function (text) { const s = size(); return { width: textEm(text, /mono/i.test(String(ctx.font))) * s, actualBoundingBoxAscent: s * 0.8, actualBoundingBoxDescent: s * 0.2 }; };
      ctx.fillText = function (text, x, y) { textOp(text, x, y, false); };
      ctx.strokeText = function (text, x, y) { textOp(text, x, y, true); };
      const textOp = function (text, x, y, stroked) {
        finite('text "' + String(text).slice(0, 20) + '"', [x, y]);
        push({ k: 'text', text: String(text), x: x, y: y, w: ctx.measureText(text).width, h: size(), font: String(ctx.font), align: ctx.textAlign || 'left', base: ctx.textBaseline || 'alphabetic', color: String(stroked ? ctx.strokeStyle : ctx.fillStyle) });
      };
      e.getContext = function () { return ctx; };
    };
    const finite = function (what, args) {
      for (const v of args) {
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          note(width, 'a drawing call (' + what + ') with a coordinate that is not a finite number (' + args.map(String).join(', ') + ')');
          if (opts.debug) (st.debug = st.debug || []).push(width + ' px ' + what + ' (' + args.map(String).join(', ') + '): ' + new Error().stack.split('\n').slice(2, 9).map(function (l) { return l.trim().replace(/^at /, '').replace(/^.*?assets\/js\//, ''); }).join(' < '));
          return;
        }
      }
    };
    const isPaper = function (c) { return /^--paper|^#f[ef][ef][ef][ef][ef]|^#f{6}|^#fb|^#fc|^#fdf|^#fff/i.test(c); };
    let fresh = [];
    const mk = function (tag, a, parent) {
      a = a || {};
      const e = { tag: tag.toLowerCase(), attrs: a, listeners: {}, parent: parent || null, children: [], style: {}, dataset: {}, _text: '', _html: '',
        value: 'value' in a ? a.value : '', checked: 'checked' in a, disabled: 'disabled' in a, hidden: false,
        clientWidth: width, clientHeight: 300, offsetWidth: width, offsetHeight: 300, scrollTop: 0, offsetLeft: 0, offsetTop: 0 };
      const data = function () { Object.keys(a).forEach(function (k) { if (/^data-/.test(k)) e.dataset[k.slice(5).replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); })] = a[k]; }); };
      data();
      const classes = function () { return String(e.attrs.class || '').split(/\s+/).filter(Boolean); };
      e.className = a.class || '';
      e.classList = {
        add: function () { const c = classes(); Array.prototype.forEach.call(arguments, function (x) { if (c.indexOf(x) < 0) c.push(x); }); e.attrs.class = c.join(' '); e.className = e.attrs.class; },
        remove: function () { e.attrs.class = classes().filter(function (x) { return Array.prototype.indexOf.call(arguments, x) < 0; }).join(' '); e.className = e.attrs.class; },
        toggle: function (c, f) { const has = classes().indexOf(c) >= 0, want = f === undefined ? !has : !!f; if (want) e.classList.add(c); else e.classList.remove(c); return want; },
        contains: function (c) { return classes().indexOf(c) >= 0; }
      };
      e.getAttribute = function (n) { if (n === 'value' && e.tag === 'input') return String(e.value); if (n === 'class') return e.attrs.class || null; return n in a ? a[n] : null; };
      e._value = e.value;
      e.setAttribute = function (n, v) { if (n === 'value' && e.tag === 'input') { e.value = String(v); return; } a[n] = String(v); if (n === 'class') e.className = String(v); if (/^data-/.test(n)) data(); };
      e.removeAttribute = function (n) { delete a[n]; };
      e.hasAttribute = function (n) { return n in a; };
      e.matches = function (sel) { return selMatches(e, sel); };
      e.addEventListener = function (type, fn) { (e.listeners[type] = e.listeners[type] || []).push(fn); };
      e.removeEventListener = function () {};
      e.fire = function (type, ev) { fire(e, type, ev); };
      e.appendChild = function (c) { e.children.push(c); c.parent = e; if (all.indexOf(c) < 0) all.push(c); return c; };
      e.removeChild = function (c) { e.children = e.children.filter(function (x) { return x !== c; }); c.parent = null; };
      e.remove = function () { if (e.parent) e.parent.removeChild(e); };
      e.insertAdjacentElement = function () {};
      e.contains = function (c) { for (let p = c; p; p = p.parent) if (p === e) return true; return false; };
      e.focus = e.blur = function () {};
      e.click = function () { e.fire('click', {}); };
      e.querySelector = function (sel) { return e.querySelectorAll(sel)[0] || null; };
      e.querySelectorAll = function (sel) { return all.filter(function (x) { return x !== e && e.contains(x) && selMatches(x, sel); }); };
      e.getElementsByTagName = function (t) { return e.querySelectorAll(t); };
      e.getBoundingClientRect = function () { const h = e.tag === 'canvas' ? e.height : 40; return { left: 0, top: 0, right: width, bottom: h, width: width, height: h, x: 0, y: 0 }; };
      e.scrollIntoView = function () {};
      e.setPointerCapture = e.releasePointerCapture = function () {};
      Object.defineProperty(e, 'textContent', { get: function () { return e._text; }, set: function (v) { e._text = String(v); if (opts.onRead && a.id) opts.onRead(String(a.id), e._text); } });
      Object.defineProperty(e, 'innerHTML', {
        get: function () { return e._html; },
        set: function (v) {
          e._html = String(v);
          const re = /<([a-z][a-z0-9]*)\b([^<>]*)>/gi;
          let m;
          while ((m = re.exec(e._html)) !== null) {
            const attrs = {}, ar = /([a-z][a-z0-9-]*)(?:\s*=\s*"([^"]*)")?/gi;
            let x;
            while ((x = ar.exec(m[2])) !== null) attrs[x[1].toLowerCase()] = x[2] === undefined ? '' : x[2];
            const c = mk(m[1], attrs, e);
            e.children.push(c);
            all.push(c);
          }
        }
      });
      if (e.tag === 'canvas') makeCanvas(e, a);
      // a range input behaves as in a browser: its value is always within min and max, on a step, and min and max
      // written by the page's code (a slider re-used for another curve) take the value with them
      if (e.tag === 'input' && (a.type === 'range' || a.type === 'number')) {
        const num = function (v) { return String(v).trim() === '' ? NaN : Number(v); };
        const clampVal = function (v) {
          const lo = num(a.min), hi = num(a.max), stp = num(a.step);
          let x = num(v);
          if (!Number.isFinite(x)) x = Number.isFinite(lo) ? lo : 0;
          if (Number.isFinite(lo) && x < lo) x = lo;
          if (Number.isFinite(hi) && x > hi) x = hi;
          if (Number.isFinite(stp) && stp > 0 && Number.isFinite(lo)) x = lo + Math.round((x - lo) / stp) * stp;
          return String(x);
        };
        Object.defineProperty(e, 'value', { get: function () { return e._value; }, set: function (v) { e._value = clampVal(v); }, configurable: true });
        ['min', 'max', 'step'].forEach(function (k) {
          Object.defineProperty(e, k, { get: function () { return a[k] !== undefined ? a[k] : ''; }, set: function (v) { a[k] = String(v); e._value = clampVal(e._value); }, configurable: true });
        });
        e._value = clampVal(a.value !== undefined ? a.value : a.min !== undefined ? a.min : '0');
      }
      return e;
    };
    const fire = function (target, type, ev) {
      const e = ev || {};
      e.type = type; e.target = e.target || target; e.currentTarget = target;
      e.preventDefault = e.preventDefault || function () {};
      e.stopPropagation = e.stopPropagation || function () { e._stop = 1; };
      e.stopImmediatePropagation = e.stopPropagation;
      let el = target;
      while (el) {
        (el.listeners[type] || []).slice().forEach(function (fn) { run(function () { fn.call(el, e); }, type + ' on ' + name(el)); });
        if (e._stop || !BUBBLES[type]) break;
        el = el.parent;
      }
      if (!e._stop && BUBBLES[type]) {
        (docL[type] || []).slice().forEach(function (fn) { run(function () { fn(e); }, type + ' on the document'); });
        (winL[type] || []).slice().forEach(function (fn) { run(function () { fn(e); }, type + ' on the window'); });
      }
    };
    let notes = [];
    const run = function (fn, what) {
      try { fn(); } catch (err) { notes.push('the lab code threw (' + (what || 'while loading') + '): ' + String(err && err.stack && err.stack.split('\n').slice(0, 2).join(' | ') || err)); }
    };
    const look = function () {
      for (const canvas of fresh) {
        const id = name(canvas), W = canvas.width, H = canvas.height;
        fresh = [];
        st.drawings++;
        const plates = canvas.ops.filter(function (o) { return o.k === 'plate'; });
        // where each text itself sits
        const texts = canvas.ops.filter(function (o) { return o.k === 'text'; }).map(function (o) {
          const top = o.base === 'top' ? o.y : o.base === 'middle' ? o.y - o.h / 2 : o.y - o.h * 0.8;
          return { x: o.align === 'right' || o.align === 'end' ? o.x - o.w : o.align === 'center' ? o.x - o.w / 2 : o.x, y: top, w: o.w, h: o.h, text: o.text, o: o };
        });
        const boxOf = new Map(texts.map(function (t) { return [t.o, t]; }));
        for (let i = 0; i < texts.length; i++) {
          for (let j = i + 1; j < texts.length; j++) {
            const a = texts[i], b = texts[j];
            if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1) note(width, id + ': two labels overlap, "' + a.text + '" (' + box(a) + ') and "' + b.text + '" (' + box(b) + ')');
          }
        }
        const segs = [];
        for (const o of canvas.ops) {
          if (o.k === 'seg' || o.k === 'rect') {
            st.segments++;
            const colour = o.color || '';
            if (QUIET[colour]) { st.quietHits++; continue; }
            segs.push(o);
            const lines = o.k === 'rect' ? [[[o.x, o.y], [o.x + o.w, o.y]], [[o.x + o.w, o.y], [o.x + o.w, o.y + o.h]], [[o.x + o.w, o.y + o.h], [o.x, o.y + o.h]], [[o.x, o.y + o.h], [o.x, o.y]]] : [[o.a, o.b]];
            lines.forEach(function (l) {
              for (const p of plates) if (meets(l[0], l[1], p)) { st.colours[colour] = (st.colours[colour] || 0) + 1; note(width, id + ': a data line from (' + l[0][0].toFixed(0) + ', ' + l[0][1].toFixed(0) + ') runs through a label plate (' + box(p) + ')'); }
              if (opts.lineUnderLabel) for (const t of texts) if (meets(l[0], l[1], t)) { st.colours[colour] = (st.colours[colour] || 0) + 1; note(width, id + ': a data line from (' + l[0][0].toFixed(0) + ', ' + l[0][1].toFixed(0) + ') runs through the label "' + t.text + '" (' + box(t) + ')'); }
            });
          } else if (o.k === 'dot') {
            st.dots++;
            if (!(o.x >= -0.5 && o.x <= W + 0.5 && o.y >= -0.5 && o.y <= H + 0.5)) note(width, id + ': a dot is drawn off its canvas (' + o.x.toFixed(1) + ', ' + o.y.toFixed(1) + ')');
            for (const p of plates) if (inside(o.x, o.y, p)) note(width, id + ': a dot at (' + o.x.toFixed(0) + ', ' + o.y.toFixed(0) + ') lies under a label plate (' + box(p) + ')');
            if (opts.lineUnderLabel) for (const t of texts) if (inside(o.x, o.y, t)) note(width, id + ': a dot at (' + o.x.toFixed(0) + ', ' + o.y.toFixed(0) + ') lies under the label "' + t.text + '"');
          } else if (o.k === 'text') {
            st.labels++;
            const t = boxOf.get(o);
            if (t && (t.x < -0.5 || t.x + t.w > W + 0.5 || t.y < -0.5 || t.y + t.h > H + 0.5)) note(width, id + ': the label "' + o.text + '" runs off its canvas (' + box(t) + ' in ' + W + ' × ' + H + ')');
          } else if (o.k === 'plate') st.plates++;
        }
        if (opts.inspect) opts.inspect(canvas.attrs.id, canvas.ops, W).forEach(function (msg) { note(width, id + ': ' + msg); });
        // a dot marks a point of a line: if no drawn line passes through it, the line it marks is missing
        if (opts.dotsOnLines) {
          for (const o of canvas.ops) {
            if (o.k !== 'dot') continue;
            if (!segs.some(function (s) { return reach(o, s.a || [s.x, s.y], s.b || [s.x + s.w, s.y + s.h]) <= 1.5; })) {
              note(width, id + ': the dot at (' + o.x.toFixed(0) + ', ' + o.y.toFixed(0) + ') px lies on none of the lines drawn — the line it marks is not drawn');
            }
          }
        }
      }
      for (const n of notes) note(width, n);
      notes = [];
    };
    const settle = function () {
      for (let guard = 0; guard < 300; guard++) {
        if (timers.length) { const h = timers.shift(); if (h.on) run(h.fn, 'in a timer'); }
        else if (frames.length) { clock += 40; const fn = frames.shift(); run(function () { fn(clock); }, 'in an animation frame'); }
        else if (ticks.some(function (h) { return h.n < 3; })) ticks.forEach(function (h) { if (h.n < 3) { h.n++; run(h.fn, 'in an interval tick'); } });
        else break;
        if (fresh.length) look();
      }
      look();
    };

    {
      const re = /<\/?([a-z][a-z0-9]*)\b([^<>]*)>/gi;
      const stack = [];
      let m;
      while ((m = re.exec(plain)) !== null) {
        if (m[0][1] === '/') {
          for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === m[1].toLowerCase()) { stack.length = k; break; }
          continue;
        }
        const attrs = {}, ar = /([a-z][a-z0-9-]*)(?:\s*=\s*"([^"]*)")?/gi;
        let x;
        while ((x = ar.exec(m[2])) !== null) attrs[x[1].toLowerCase()] = x[2] === undefined ? '' : x[2];
        const el = mk(m[1], attrs, stack[stack.length - 1] || null);
        all.push(el);
        if (!VOID_TAGS[el.tag] && !/\/>$/.test(m[0])) stack.push(el);
      }
    }
    const byId = function (id) { return all.find(function (e) { return e.attrs.id === id; }) || null; };
    const play = all.find(function (e) { return e.tag === 'section' && (e.attrs.id === 'play' || /\bplay\b/.test(e.attrs.class || '')); });
    const inPlay = function (el) { for (let p = el; p; p = p.parent) if (p === play) return true; return false; };
    st.canvases = Math.max(st.canvases, all.filter(function (e) { return e.tag === 'canvas'; }).length);

    const sb = {
      console: { log() { if (opts.debug) console.log.apply(console, arguments); }, info() {}, warn() {}, error() { notes.push('console.error while the lab ran: ' + Array.prototype.slice.call(arguments).join(' ').slice(0, 200)); } },
      getComputedStyle: function () { return { getPropertyValue: function (n) { return n; } }; },
      performance: { now: function () { return clock; } },
      setTimeout: function (fn) { const h = { fn: fn, on: true }; timers.push(h); return h; },
      clearTimeout: function (h) { if (h) h.on = false; },
      setInterval: function (fn) { const h = { fn: fn, n: 0 }; ticks.push(h); return h; },
      clearInterval: function (h) { if (h) h.n = 1e9; },
      requestAnimationFrame: function (fn) { frames.push(fn); return frames.length; },
      cancelAnimationFrame: function () {},
      devicePixelRatio: 1, innerWidth: width, innerHeight: 900, scrollY: 0, pageXOffset: 0, pageYOffset: 0,
      localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
      navigator: { userAgent: 'node', maxTouchPoints: 0 }
    };
    sb.window = sb;
    sb.globalThis = sb;
    const ready = [];
    sb.addEventListener = function (type, fn) { (winL[type] = winL[type] || []).push(fn); };
    sb.removeEventListener = function () {};
    sb.dispatchEvent = function () {};
    const body = mk('body', {}, null);
    all.push(body);
    sb.document = {
      documentElement: mk('html', {}, null), body: body, activeElement: null, visibilityState: 'visible', hidden: false,
      getElementById: byId,
      querySelector: function (sel) { return all.find(function (e) { return selMatches(e, sel); }) || null; },
      querySelectorAll: function (sel) { return all.filter(function (e) { return selMatches(e, sel); }); },
      createElement: function (tag) { return mk(tag, {}, null); },
      createElementNS: function (ns, tag) { return mk(tag, {}, null); },
      createTextNode: function () { return { textContent: '' }; },
      createDocumentFragment: function () { return mk('#fragment', {}, null); },
      addEventListener: function (type, fn) { if (type === 'DOMContentLoaded') ready.push(fn); else (docL[type] = docL[type] || []).push(fn); },
      removeEventListener: function () {},
      dispatchEvent: function () {}
    };
    vm.createContext(sb);
    vm.runInContext(opts.core, sb, { filename: 'core.js' });
    vm.runInContext(opts.ui, sb, { filename: 'ui.js' });
    const before = ready.length;
    vm.runInContext(opts.mod, sb, { filename: 'm' + opts.id + '.js' });
    ['chrome', 'placement', 'exercises'].forEach(function (k) { sb.MPUI[k] = function () {}; });
    ready.slice(before).forEach(function (fn) { fn(); });
    settle();

    /* every control of the Play section */
    const setRange = function (input, v) {
      input.value = String(v);
      input.fire('input', { target: input });
      input.fire('change', { target: input });
      st.controls++;
      settle();
      // a row of stops belonging to a dial: one may be lit only while the dial stands at its value
      const attr = (opts.stops || {})[input.attrs.id];
      if (attr) all.forEach(function (e) {
        if (e.attrs[attr] === undefined || e.attrs['aria-pressed'] !== 'true') return;
        if (Math.abs(Number(e.attrs[attr]) - Number(input.value)) > 1e-9) note(width, name(input) + ': the stop ' + e.attrs[attr] + ' stays lit while the dial stands at ' + input.value);
      });
    };
    const sweep = function (input, count) {
      const a = input.attrs;
      const lo = Number(a.min), hi = Number(a.max), step = Number(a.step) || 1;
      if (!(Number.isFinite(lo) && Number.isFinite(hi))) return;
      const n = Math.min(count, Math.max(1, Math.round((hi - lo) / step)));
      for (let k = 0; k <= n; k++) setRange(input, Math.round((lo + k * (hi - lo) / n) / step) * step);
    };
    const ranges = all.filter(function (e) { return inPlay(e) && e.tag === 'input' && e.attrs.type === 'range'; });
    const others = all.filter(function (e) { return inPlay(e) && e.tag === 'input' && e.attrs.type !== 'range' && e.attrs.type !== 'hidden'; });
    // a slider that nothing listens to does nothing in a browser, and the sweep below would move it all the same: its value changes, nothing is redrawn.
    // (A readout and its slider that share an id put the listener on the readout; that is how module 07's Galton rows and module 12's discarded steps once went dead.)
    const heard = function (e, type) { for (let q = e; q; q = q.parent) if ((q.listeners[type] || []).length) return true; return (docL[type] || []).length > 0 || (winL[type] || []).length > 0; };
    ranges.forEach(function (input) { if (!heard(input, 'input') && !heard(input, 'change')) note(width, name(input) + ': a range input that nothing listens to: its slider does nothing'); });
    const canvases = all.filter(function (e) { return inPlay(e) && e.tag === 'canvas'; });
    for (const input of ranges) { sweep(input, 25); ((opts.extra || {})[input.attrs.id] || []).forEach(function (v) { setRange(input, v); }); }
    for (const input of others) {
      const vals = [input.attrs.min, input.attrs.max, input.attrs.value, '1', '0', '100'].filter(function (v, i, arr) { return v !== undefined && v !== '' && arr.indexOf(v) === i; }).slice(0, 4);
      for (const v of vals) {
        input.value = String(v);
        input.fire('input', { target: input }); input.fire('change', { target: input });
        st.controls++;
        settle();
      }
    }
    const clickers = all.filter(function (e) { return inPlay(e) && e.listeners.click && e.tag !== 'body'; });
    // the panel of a control: the child of the first ancestor that holds every control of the Play section
    const controls = clickers.concat(ranges);
    const holdsAll = function (el) { return controls.every(function (c) { for (let p = c; p; p = p.parent) if (p === el) return true; return false; }); };
    const groupOf = function (el) {
      let p = el;
      while (p.parent && !holdsAll(p.parent)) p = p.parent;
      return p;
    };
    for (const btn of clickers) {
      for (let round = 0; round < 2; round++) {
        if (round === 1 && !/^(button|a)$/.test(btn.tag) && btn.attrs.role !== 'tab') break;   // a tab or a segment stays where its click put it
        btn.fire('click', { target: btn });
        st.controls++;
        settle();
        for (const input of (round ? [] : ranges)) {   // the second click only puts the control back
          if (groupOf(input) !== groupOf(btn)) continue;   // a control only moves the sliders of its own panel
          const a = input.attrs, lo = Number(a.min), hi = Number(a.max);
          if (!(Number.isFinite(lo) && Number.isFinite(hi))) continue;
          [lo, hi].forEach(function (v) { setRange(input, Math.round(v / (Number(a.step) || 1)) * (Number(a.step) || 1)); });
        }
      }
    }
    // pointer drags and wheel turns across each canvas
    for (const c of canvases) {
      const W = c.width, H = c.height;
      for (const fx of [0.2, 0.5, 0.8]) {
        const at = function (x) { return { clientX: x, clientY: H / 2, offsetX: x, offsetY: H / 2, pointerId: 1, pointerType: 'mouse', buttons: 1, target: c, button: 0 }; };
        c.fire('pointerdown', at(W * fx)); settle();
        for (const g of [0.3, 0.6, 0.9]) { c.fire('pointermove', at(W * g)); settle(); }
        c.fire('pointerup', at(W * 0.9)); settle();
        c.fire('pointercancel', at(W * 0.5)); settle();
      }
      c.fire('wheel', { deltaY: 100, clientX: W / 2, clientY: H / 2, target: c }); settle();
      c.fire('wheel', { deltaY: -100, clientX: W / 2, clientY: H / 2, target: c }); settle();
      c.fire('mousemove', { clientX: W / 2, clientY: H / 2, target: c }); settle();
    }
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ']) fire(body, 'keydown', { key: key, target: body });
    for (const type of Object.keys(winL)) fire(body, type, { target: body });
    settle();
    st.widths.push(width);
  }
  delete st.colours.__notes;
  return st;
}


/* The Galton board of module 07: a ball passes midway between two pegs of the last row, so each bin is centred there, and
   the row of bins is centred under the first peg. Bars half a bin to one side, with the last one cut off, once went unseen. */
function galtonFaults(ops) {
  const bad = [], pegs = ops.filter(function (o) { return o.k === 'dot'; }), labels = ops.filter(function (o) { return o.k === 'text' && /^\d+$/.test(o.text); });
  if (!pegs.length) return ['the board shows no pegs'];
  const low = Math.max.apply(null, pegs.map(function (p) { return p.y; })), last = pegs.filter(function (p) { return Math.abs(p.y - low) < 0.5; }).map(function (p) { return p.x; }).sort(function (a, b) { return a - b; });
  if (last.length < 2) return ['the last row of the board has fewer than two pegs'];
  const wide = last[1] - last[0], centre = function (k) { return last[0] + (k - 0.5) * wide; };
  if (labels.length !== last.length + 1) bad.push('the board has ' + last.length + ' pegs in its last row and ' + labels.length + ' numbered bins');
  labels.forEach(function (t) { if (Math.abs(t.x - centre(Number(t.text))) > 1) bad.push('the label of bin ' + t.text + ' stands at ' + t.x.toFixed(0) + ' px, not under its bin at ' + centre(Number(t.text)).toFixed(0)); });
  ops.filter(function (o) { return o.k === 'band' && o.w < wide; }).forEach(function (b) {
    const x = b.x + b.w / 2, k = Math.round((x - last[0]) / wide + 0.5);
    if (Math.abs(x - centre(k)) > 1) bad.push('a bar is centred at ' + x.toFixed(0) + ' px, not midway between two pegs of the last row');
  });
  return bad;
}

/* ---- reference computations for module 11, written for this checker alone ---- */
// the hump x ← r x(1 − x) from x0: the start and the next n values
function humpRef(r, x0, n) {
  const out = [x0];
  let x = x0;
  for (let k = 0; k < n; k++) { x = r * x * (1 - x); out.push(x); }
  return out;
}
// the gap between that orbit and the hump's non-zero fixed point, after n steps
function humpGapRef(r, x0, n) { return Math.abs(humpRef(r, x0, n)[n] - (1 - 1 / r)); }
// the hump's two-cycle: the two roots of x² − ((r + 1) ÷ r) x + (r + 1) ÷ r², real from r = 3 on
function cycleRef(r) {
  const sum = (r + 1) / r, disc = sum * sum - 4 * (r + 1) / (r * r);
  if (disc < 0) return null;
  return [(sum - Math.sqrt(disc)) / 2, (sum + Math.sqrt(disc)) / 2];
}
// one step of a method on dy/dt = a y multiplies y by a polynomial in z = a h: the closed form of each method's loop
function linearFactorRef(method, z) {
  const z2 = z * z, z3 = z2 * z, z4 = z2 * z2;
  return method === 'euler' ? 1 + z : method === 'heun' ? 1 + z + z2 / 2 : 1 + z + z2 / 2 + z3 / 6 + z4 / 24;
}
// the error of a method on dy/dt = y, followed to t = 1 in n steps, from the closed form
function odeErrorRef(method, n) { return Math.abs(Math.pow(linearFactorRef(method, 1 / n), n) - expIndep(1)); }
function lvRateRef(p) { return [p[0] - p[0] * p[1], p[1] * p[0] - p[1]]; }
function lvStepRef(p, q, s) { return [p[0] + q[0] * s, p[1] + q[1] * s]; }
// Lotka–Volterra with every rate 1 from (2, 1), by a method with step h: the state is a pair, each stage a pair
function lvRef(method, h, tEnd, start) {
  let p = start || [2, 1];
  const xs = [p[0]], ys = [p[1]];
  const n = Math.max(1, Math.round(tEnd / h));
  for (let k = 0; k < n; k++) {
    const k1 = lvRateRef(p);
    let inc = k1;
    if (method === 'heun') { const k2 = lvRateRef(lvStepRef(p, k1, h)); inc = [(k1[0] + k2[0]) / 2, (k1[1] + k2[1]) / 2]; }
    else if (method === 'rk4') {
      const k2 = lvRateRef(lvStepRef(p, k1, h / 2)), k3 = lvRateRef(lvStepRef(p, k2, h / 2)), k4 = lvRateRef(lvStepRef(p, k3, h));
      inc = [(k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6];
    }
    p = lvStepRef(p, inc, h);
    if (!(p[0] > 0 && p[1] > 0)) return { x: xs, y: ys, died: true, t: (xs.length - 1) * h };
    xs.push(p[0]); ys.push(p[1]);
  }
  return { x: xs, y: ys, died: false, t: (xs.length - 1) * h };
}
function vRef(x, y) { return x - lnIndep(x) + y - lnIndep(y); }
// how far V has moved along such a run: by its end, and anywhere
function lvDriftRef(method, h, tEnd, start) {
  const run = lvRef(method, h, tEnd, start), v0 = vRef(run.x[0], run.y[0]);
  const out = { died: run.died, t: run.t, end: NaN, worst: NaN };
  if (run.died) return out;
  out.end = vRef(run.x[run.x.length - 1], run.y[run.y.length - 1]) - v0;
  out.worst = 0;
  for (let k = 0; k < run.x.length; k++) out.worst = Math.max(out.worst, Math.abs(vRef(run.x[k], run.y[k]) - v0));
  return out;
}
// the period of the true loop: a third of the time from one peak of the prey to the fourth, on a fine Runge–Kutta orbit
function lvPeriodRef() {
  let p = [2, 1], before = 0;
  const h = 0.0002, peaks = [];
  for (let k = 0; k < 200000 && peaks.length < 4; k++) {
    const k1 = lvRateRef(p), k2 = lvRateRef(lvStepRef(p, k1, h / 2)), k3 = lvRateRef(lvStepRef(p, k2, h / 2)), k4 = lvRateRef(lvStepRef(p, k3, h));
    p = lvStepRef(p, [(k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6], h);
    const now = 1 - p[1];                                       // the prey's rate of change, up to a factor of x
    if (before > 0 && now <= 0) peaks.push((k + 1 - now / (now - before)) * h);
    before = now;
  }
  return peaks.length === 4 ? (peaks[3] - peaks[0]) / 3 : NaN;
}
// the average of ln|f′| along the hump's orbit after `skip` steps: ln r + ln|1 − 2x| at each of the next `steps`
function lyapRef(r, x0, skip, steps) {
  let x = x0, total = 0;
  for (let k = 0; k < skip; k++) x = r * x * (1 - x);
  for (let k = 0; k < steps; k++) { x = r * x * (1 - x); total += Math.log(r * (1 - 2 * x) < 0 ? -(r * (1 - 2 * x)) : r * (1 - 2 * x)); }
  return total / steps;
}
// the hump at r = 4 from a start written in hundredths: the orbit in double precision, and the exact orbit carried
// in fixed point with 310 decimal digits
function hiOrbitRef(hundredths, steps) {
  const S = 10n ** 310n, p = BigInt(Math.round(hundredths));
  let X = (p * S) / 100n, x = Math.round(hundredths) / 100;
  const out = { x: [x], hi: [Number((X * 10n ** 15n) / S) / 1e15], gap: [0] };
  for (let k = 0; k < steps; k++) {
    x = 4 * x * (1 - x);
    X = (4n * X * (S - X) + S / 2n) / S;
    const hi = Number((X * 10n ** 15n) / S) / 1e15;
    out.x.push(x); out.hi.push(hi); out.gap.push(Math.abs(x - hi));
  }
  return out;
}
// the first step at which the two are further apart than `size` (0 when they never are in eighty steps)
function hiPartRef(hundredths, size) {
  const g = hiOrbitRef(hundredths, 80).gap;
  for (let k = 1; k < g.length; k++) if (g[k] > size) return k;
  return 0;
}
// the smallest number of Euler steps to t = 1 on dy/dt = y that is at least as accurate as Runge–Kutta with n0 steps
function eulerMatchRef(n0) {
  const target = odeErrorRef('rk4', n0);
  let lo = 1, hi = 1;
  while (odeErrorRef('euler', hi) > target) hi *= 2;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (odeErrorRef('euler', mid) > target) lo = mid; else hi = mid; }
  return hi;
}
// the first positive z at which a method's multiplier on dy/dt = −k y is not below 1 in size
function methodLimitRef(method) {
  let lo = 0, hi = 4;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (Math.abs(linearFactorRef(method, -mid)) < 1) lo = mid; else hi = mid; }
  return lo;
}
// a decimal that ends within six significant digits: an integer, or a number that six significant digits write exactly
function shortRef(v) {
  return Number.isFinite(v) && (Number.isInteger(v) || String(Number(v.toPrecision(6))) === String(v));
}
// a value as the module's exercise solutions print it: as many significant digits as fit in six, never more than six decimal places
function fixRef(v) {
  for (let d = 6; d >= 2; d--) {
    const r = Number(v.toPrecision(d));
    if (Math.abs(r * 1e6 - Math.round(r * 1e6)) < 1e-4) return sigText(v, d);
  }
  return sigText(v, 2);
}

/* ---- reference computations for module 10, written for this checker alone ---- */
// the delayed loop of the feedback lab, again: the next error is this one minus g times the error measured d steps before
export function loopRef(g, d, steps, e0) {
  const e = [e0];
  for (let k = 1; k <= steps; k++) { const j = k - 1 - d; e.push(e[k - 1] - g * (j < 0 ? 0 : e[j])); }
  return e;
}
function signChangesRef(e) {
  let c = 0, last = 0;
  for (const v of e) { const s = v > 0 ? 1 : v < 0 ? -1 : 0; if (s && last && s !== last) c++; if (s) last = s; }
  return c;
}
// an outbreak in shares, by the improved Euler rule (predict, then correct with the mean of the two slopes) — a different
// rule from the lab's Runge–Kutta, on a finer step; the recovered share is built from recoveries alone
export function sirRef(beta, gamma, i0, dt, tMax) {
  const t = [0], s = [1 - i0], i = [i0], r = [0], inc = [beta * (1 - i0) * i0];
  let gap = 0;
  for (let k = 1; k <= Math.round(tMax / dt); k++) {
    const a1 = -beta * s[k - 1] * i[k - 1], a2 = -a1 - gamma * i[k - 1];
    const sp = s[k - 1] + dt * a1, ip = i[k - 1] + dt * a2;
    const b1 = -beta * sp * ip, b2 = -b1 - gamma * ip;
    s.push(s[k - 1] + dt / 2 * (a1 + b1));
    i.push(i[k - 1] + dt / 2 * (a2 + b2));
    r.push(r[k - 1] + dt / 2 * (gamma * i[k - 1] + gamma * ip));
    t.push(k * dt);
    inc.push(beta * s[k] * i[k]);
    gap = Math.max(gap, Math.abs(s[k] + i[k] + r[k] - 1));
  }
  let kI = 0, kC = 0;
  for (let k = 0; k < i.length; k++) { if (i[k] > i[kI]) kI = k; if (inc[k] > inc[kC]) kC = k; }
  // the turning point lies between samples: read where a parabola through the top three samples turns
  const turn = function (k, arr) {
    if (k === 0 || k === arr.length - 1) return { t: t[k], s: s[k], top: arr[k] };
    const a = arr[k - 1], b = arr[k], c = arr[k + 1], den = a - 2 * b + c;
    if (den >= 0) return { t: t[k], s: s[k], top: b };
    const u = 0.5 * (a - c) / den;
    return { t: t[k] + u * dt, s: s[k] + u * (s[k + 1] - s[k]), top: b - (a - c) * (a - c) / (8 * den) };
  };
  const pI = turn(kI, i), pC = turn(kC, inc);
  return { t: t, s: s, i: i, r: r, inc: inc, gap: gap, tPeakI: pI.t, sPeakI: pI.s, peakI: pI.top, tPeakInc: pC.t, sPeakInc: pC.s, peakInc: pC.top, final: r[r.length - 1], left: i[i.length - 1] };
}
// the final size from its equation, z = 1 − e^(−R₀ z): the larger root, by bisection (nothing for R₀ up to 1)
export function finalSizeRef(R0) {
  if (!(R0 > 1)) return 0;
  let lo = 0, hi = 1;
  for (let k = 0; k < 100; k++) { const m = (lo + hi) / 2; if (1 - Math.exp(-R0 * m) > m) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// where the new infections per day peak: the root above 1 ÷ R₀ of ln s = 2 R₀ s − R₀ − 1
export function incPeakSRef(R0) {
  let lo = 1 / R0, hi = 1;
  for (let k = 0; k < 100; k++) { const m = (lo + hi) / 2; if (Math.log(m) - 2 * R0 * m + R0 + 1 > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// one case in a large town as the chain of counts alone: up with probability β ÷ (β + γ), down otherwise, until it
// reaches `big` or nothing. Its own generator (mulberry32), its own seeds.
function refRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function refOutbreakShare(R0, gamma, runs, seed, big) {
  const p = R0 * gamma / (R0 * gamma + gamma), rng = refRng(seed);
  let tookOff = 0;
  for (let k = 0; k < runs; k++) {
    let I = 1, steps = 0;
    while (I > 0 && I < big && steps++ < 1e7) I += rng() < p ? 1 : -1;
    if (I >= big) tookOff++;
  }
  return tookOff / runs;
}

/* ---- repeats: a generated text must not stutter ----
   A phrase of two or more words repeated back to back ("… peaks where the number infected peaks where …"), or
   the hint's own words set down twice in a row ("The herd-immunity threshold is the threshold is …"), are the
   slip of pasting the hint into the solution after a lead-in that already said it. Words are what is left once
   numbers, operators and single letters are dropped, so a formula never counts; a sentence ends at . ! ? ; : or a
   dash and at the end of a block, so a list of options ("growing — … — shrinking") is not a repeat. A one-word
   gap counts only when the phrase begins with a content word, so "half of a half" is left alone. The words a and
   I count as words; any other single letter is a variable and separates. */
const DETERMINERS = /^(?:a|an|the|one|two|three|each|every|some|any|no|its|his|her|their|our|your|my|this|that|these|those|all|both)$/;
const WORD = function (token) { return /^[A-Za-z\u00C0-\u024F]{2}/.test(token) || /^[aAiI]$/.test(token) ? token.toLowerCase() : null; };
export function repeatedPhrase(html) {
  const text = plainText(String(html).replace(/<\/(?:p|li|div|tr|td|th|h[1-6]|summary|dd|dt)>|<br\s*\/?>/gi, ' ; ').replace(/<[^>]*>/g, ' ').replace(/[\u2080-\u2089]/g, ''));
  for (const sentence of text.split(/(?<!\d)[.!?;:](?!\d)|\u2014/)) {
    const words = [];
    const re = /[A-Za-z\u00C0-\u024F]+(?:[\u2019'-][A-Za-z\u00C0-\u024F]+)*|\S/g;
    let m;
    while ((m = re.exec(sentence)) !== null) words.push(WORD(m[0]));
    for (let i = 0; i < words.length; i++) {
      if (!words[i]) continue;
      for (let j = i + 2; j < words.length && j - i <= 14; j++) {
        let len = 0;
        while (words[i + len] && words[i + len] === words[j + len]) len++;
        if (len >= 2 && (j - i <= len || (j - i === len + 1 && !DETERMINERS.test(words[i])))) return words.slice(i, i + Math.max(len, j - i)).join(' ');
      }
    }
  }
  return '';
}
/* The hint of a prompt, set down in the solution straight after words that end with the hint's own tail: for each
   parenthesised group of the prompt that reads as a clause (three or more words, not the unit instruction), the
   solution is searched for that clause preceded by a suffix of itself. Returns the stutter, or ''. */
export function hintPasted(prompt, solution) {
  const wordsOf = function (text) {
    const out = [];
    const re = /[A-Za-z\u00C0-\u024F]+(?:[\u2019'-][A-Za-z\u00C0-\u024F]+)*|\S/g;
    let m;
    while ((m = re.exec(String(text).replace(/[\u2080-\u2089]/g, ''))) !== null) out.push(WORD(m[0]));
    return out;
  };
  const plain = plainText(prompt);
  const groups = plain.match(/\(([^()]*)\)/g) || [];
  const sol = wordsOf(plainText(solution));
  for (const g of groups) {
    const h = wordsOf(g).filter(Boolean);
    if (h.length < 3) continue;
    const key = h.join(' ');
    for (let p = 0; p + h.length <= sol.length; p++) {
      if (sol.slice(p, p + h.length).join(' ') !== key) continue;
      for (let k = 1; k <= h.length; k++) {
        if (p - k >= 0 && sol.slice(p - k, p).join(' ') === h.slice(h.length - k).join(' ')) return sol.slice(Math.max(0, p - 8), p + h.length).join(' ');
      }
    }
  }
  return '';
}

export function runChecks(MP, report, ctx) {
  /* ---- A. arithmetic grid vs BigInt ---- */
  {
    const As = [-7, 0, 3, 12, -15, 9];
    const Bs = [-4, -1, 2, 6, 11];
    let bad = 0, pairs = 0;
    for (const a of As) for (const b of Bs) {
      pairs++;
      const A = BigInt(a), B = BigInt(b);
      if (MP.applyOp('+', a, b) !== Number(A + B)) bad++;
      if (MP.applyOp('-', a, b) !== Number(A - B)) bad++;
      if (MP.applyOp('*', a, b) !== Number(A * B)) bad++;
      if (b !== 0 && a % b === 0 && MP.applyOp('/', a, b) !== Number(A / B)) bad++;
    }
    let threwZero = false;
    try { MP.applyOp('/', 5, 0); } catch (e) { threwZero = true; }
    report('recompute · arithmetic grid vs BigInt (' + pairs + ' pairs)', bad === 0 && threwZero,
      bad === 0 ? (threwZero ? 'all match; ÷0 throws' : '÷0 did not throw') : bad + ' mismatches');
  }

  /* ---- A2. negative formatting: real minus sign, parentheses in context ---- */
  {
    const MINUS = '\u2212';
    const ok =
      MP.fmt(-2) === MINUS + '2' &&
      MP.fmt(-0.5) === MINUS + '0.5' &&
      MP.fmtP(-7) === '(' + MINUS + '7)' &&
      MP.fmtP(5) === '5' &&
      MP.fmtP(-0.5) === '(' + MINUS + '0.5)' &&
      MP.fmt(2) === '2';
    report('format · negatives use U+2212 and fmtP parentheses', ok,
      ok ? 'fmt(-2)=' + MP.fmt(-2) + ', fmtP(-7)=' + MP.fmtP(-7) : 'formatting wrong: ' + MP.fmt(-2) + ' / ' + MP.fmtP(-7));
  }

  /* ---- A3. rounding acceptance + ratioText ---- */
  {
    const MINUS = '\u2212';
    const ok =
      MP.sigDigits('-0.67') === 2 &&
      MP.sigDigits('0.670') === 3 &&
      MP.sigDigits('0.0067') === 2 &&
      MP.sigDigits('120') === 3 &&
      MP.sigDigits('16.67%') === 4 &&
      MP.sigDigits('17%') === 2 &&
      MP.sigDigits('7/9') === 0 &&
      MP.terminatingShort(0.125) === true &&
      MP.terminatingShort(2.6) === true &&
      MP.terminatingShort(45) === true &&
      MP.terminatingShort(-2 / 3) === false &&
      MP.roundsTo(0.1, 0.125, '0.1') === false &&
      MP.roundsTo(3, 2.6, '3') === false &&
      MP.roundsTo(-0.7, -2 / 3, '-0.7') === false &&
      MP.roundsTo(0.3, 1 / 3, '0.3') === false &&
      MP.roundsTo(0.13, 0.125, '0.13') === false &&
      MP.roundsTo(-0.67, -2 / 3, '-0.67') === true &&
      MP.roundsTo(-0.667, -2 / 3, '-0.667') === true &&
      MP.roundsTo(0.33, 1 / 3, '0.33') === true &&
      MP.roundsTo(0.667, 2 / 3, '0.667') === true &&
      MP.ratioText(-4, 6) === MINUS + '2/3' &&
      MP.ratioText(5, 2) === '2.5' &&
      MP.ratioText(6, 3) === '2' &&
      MP.ratioText(0, 5) === '0' &&
      MP.ratioText(1, 8) === '0.125' &&
      MP.ratioText(1, 3) === '1/3';
    report('format · rounding acceptance (sigDigits/roundsTo) + ratioText', ok,
      ok ? '−0.67 accepted for −2/3, −0.6 rejected; ratios print fractions when they do not terminate'
         : 'sigDigits(-0.67)=' + MP.sigDigits('-0.67') + ' ratioText(-4,6)=' + MP.ratioText(-4, 6));
  }

  /* ---- B. evalCalc vs direct arithmetic / BigInt / loops ---- */
  {
    const cases = [
      ['3 + 4 * 5', Number(BigInt(3) + BigInt(4) * BigInt(5))],
      ['(3 + 4) * 5', Number((BigInt(3) + BigInt(4)) * BigInt(5))],
      ['2^3^2', Math.pow(2, 9)],
      ['-3^2', -9],
      ['(-3)^2', 9],
      ['2^-3', 0.125],
      ['7 - (-3)', Number(BigInt(7) - BigInt(-3))],
      ['4 + (-6)', Number(BigInt(4) + BigInt(-6))],
      ['-2 * -5', Number(BigInt(-2) * BigInt(-5))],
      ['10 / 4', Number(BigInt(10)) / Number(BigInt(4))],
      ['1/3 + 1/6', ratNum(ratAdd(rat(1n, 3n), rat(1n, 6n)))],
      ['2^10', Number(BigInt(1) << BigInt(10))],
      ['9 + 5 - 12', Number(BigInt(9) + BigInt(5) - BigInt(12))],
      ['1*8 + 1*4 + 0*2 + 1*1', Number(BigInt(1) * 8n + 4n + 0n + 1n)],
      ['3 × 4', 12],
      ['10 ÷ 4', 2.5],
      ['−3 + 1', -2],
      ['5%', 0.05],
      ['200 × 5%', 10],
      ['5% of 80', 4],
      ['−50%', -0.5],
      ['2(3)', 6],
      ['(2)(3)', 6],
      ['2(3 + 4)', 14],
      ['2pi', 2 * Math.PI],
      ['log2(1024)', log2Pow2(1024)],
      ['sqrt(144)', Number(isqrtBig(144))],
      ['log(8, 2)', logExactPow(8, 2)],
      ['10 - 10 × 5%', 9.5],
      ['gcd(12, 18)', 6],
      ['frac(6, 8)', '3/4'],
      ['fracAdd(3, 4, 5, 6)', '19/12'],
      ['fracMul(3, 5, 45, 1)', '27'],
      ['2^53', 9007199254740992],
      // module 07: binomial coefficients, factorials, the birthday product
      ['ncr(10, 5)', Number(ncrBig(10, 5))],
      ['ncr(6, 3) + ncr(6, 2)', Number(ncrBig(6, 3) + ncrBig(6, 2))],
      ['ncr(5, 0)', 1],
      ['ncr(3, 7)', 0],
      ['frac(ncr(10, 5), 2^10)', '63/256'],
      ['fact(5)', 120],
      ['birthday(1)', 0],
      ['birthday(2)', ratNum(rat(1n, 365n))],
      ['birthday(23)', ratNum(birthdayExact(23))],
      ['birthday(70)', ratNum(birthdayExact(70))],
      // module 08: normal, lognormal, Pareto, dice-sum & log-log fit functions
      ['normpdf(0)', 1 / Math.sqrt(2 * Math.PI)],
      ['normcdf(0)', 0.5],
      ['normcdf(1) - normcdf(-1)', 2 * normCdfIndep(1) - 1],
      ['normcdf(2) - normcdf(-2)', 2 * normCdfIndep(2) - 1],
      ['normcdf(3) - normcdf(-3)', 2 * normCdfIndep(3) - 1],
      ['1 - normcdf(5)', 1 - normCdfIndep(5)],
      ['norminv(0.975)', normInvIndep(0.975)],
      ['norminv(0.05)', normInvIndep(0.05)],
      ['lncdf(1, 0, 1)', 0.5],
      ['lntail(10, 0, 1)', 1 - normCdfIndep(Math.log(10))],
      ['lninv(0.95, 0, 1)', Math.exp(normInvIndep(0.95))],
      ['lnmean(0, 1)', Math.exp(0.5)],
      ['lnsd(0, 1)', Math.sqrt((Math.E - 1) * Math.E)],
      ['paretoTail(1.5, 1, 10)', paretoTailIndep(1.5, 1, 10)],
      ['paretoQuantile(2, 5, 0.25)', paretoQuantileIndep(2, 5, 0.25)],
      ['paretoMean(1.5, 1)', 3],
      ['paretoMean(1, 1)', '∞'],
      ['paretoMean(0.8, 1)', '∞'],
      ['paretoVar(3, 1)', 0.75],
      ['paretoVar(2, 1)', '∞'],
      ['paretoVar(1.5, 1)', '∞'],
      ['paretoMedian(2, 1)', Math.SQRT2],
      ['paretoTopShare(1.5, 0.2)', paretoTopShareIndep(1.5, 0.2)],
      ['paretoTopShare(1, 0.2)', '→ 1'],
      ['paretoAlphaFor(0.8, 0.2)', 1 / (1 - Math.log(0.8) / Math.log(0.2))],
      ['diceSumCount(2, 7)', 6],
      ['diceSumCdf(2, 7)', ratNum(rat(21n, 36n))],
      ['diceSumTail(10, 40)', diceSumTailIndep(10, 40)],
      ['diceSd(10)', Math.sqrt(350 / 12)],
      ['lnTailSlope(0, 1, 3, 30)', lnTailFitIndep(0, 1, 3, 30).slope],
      ['lnTailR2(0, 1, 3, 30)', lnTailFitIndep(0, 1, 3, 30).r2],
      // module 09: scientific notation as text, the best steps of the two differences
      ['sci(0.000453, 3)', '4.53 × 10⁻⁴'],
      ['sci(0.0001359, 3)', '1.36 × 10⁻⁴'],
      ['sci(9.996, 3)', '1 × 10¹'],
      ['sci(2.718, 3)', '2.72 × 10⁰'],
      ['sci(0)', '0'],
      ['fwdBestStep()', 1e-8],
      ['ctrBestStep()', 1e-5],
      // a minus sign holds tighter than × and ÷ and looser than a power; a mixed number is a sum; a bracket settles a percentage
      ['12/-2*3', -18], ['2^-3*2', 0.25], ['10^-3*5', 0.005], ['-3^2', -9], ['2*-3+1', -5], ['-5% of 80', -4],
      ['1 1/2', 1.5], ['-1 1/2', -1.5], ['3 * 1 1/2', 4.5], ['2 1/2 + 1', 3.5], ['5.', 5], ['2(3)', 6],
      ['10 - (5%)', 9.95], ['1 + sqrt(50%)', 1 + Math.sqrt(0.5)]
    ];
    let bad = 0;
    for (const [expr, want] of cases) {
      let got;
      try { got = MP.evalCalc(expr); } catch (e) { got = NaN; }
      const ok = typeof want === 'string'
        ? got === want
        : (Number.isInteger(want) ? got === want : close(got, want, 1e-12));
      if (!ok) bad++;
    }
    const badExprs = ['2 +', 'foo(3)', '1/0', '(2', 'of 5', 'pi*', '10 - 5%', '1.2.3', '1 000', '1 3/2', '1 1/2^2', 'constructor', 'toString(1)'];
    let threw = 0;
    for (const e of badExprs) {
      try { MP.evalCalc(e); } catch (err) { threw++; }
    }
    report('recompute · evalCalc parser (' + cases.length + ' values + ' + badExprs.length + ' errors)',
      bad === 0 && threw === badExprs.length,
      bad === 0 ? (threw === badExprs.length ? 'all values match; malformed input throws' : threw + '/' + badExprs.length + ' malformed threw') : bad + ' mismatches');
  }

  /* ---- the faults found by the audit of 2026-12-25 stay fixed: marking, wrong numbers, question versions, controls ---- */
  {
    const bad = [];
    let graded = 0, versions = 0;
    const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
    const right = function (p, raw) {
      let u = null;
      try { u = MP.evalCalc(raw); } catch (e) { /* words */ }
      if (p.check) return !!p.check(u, raw);
      return u !== null && MP.accept(p, u, raw, p.tol !== undefined ? p.tol : 1e-9 * Math.max(1, Math.abs(p.answer))) !== '';
    };
    // [module, kind, outcome (or null for any), typed answer (or a function of the problem), must it be accepted]
    const MARKS = [
      ['08', 'dist-moments', 'mean only', 'the mean is finite but the variance is infinite', true],
      ['08', 'dist-moments', 'mean only', 'the mean is infinite', false],
      ['08', 'dist-clt-fate', 'never settles: no mean', 'the mean is finite, so it shrinks like 1/√n', false],
      ['08', 'dist-clt-fate', 'never settles: no mean', 'the mean is infinite', true],
      ['13', 'gt-dominant', 'it depends on Column', 'neither', true],
      ['13', 'gt-dominant', 'it depends on Column', 'none', true],
      ['13', 'gt-dominant', 'Top', 'neither', false],
      ['13', 'gt-dominant', 'Top', 'Top', true],
      ['13', 'gt-dominant', 'Top', 'Top is not dominant', false],
      ['13', 'gt-dominant', 'Top', 'Bottom is never better, so Top', true],
      ['13', 'gt-pure', null, function (p) { return p.outcome + ' is not an equilibrium'; }, false],
      ['14', 'net-piece', 'one giant piece', 'a giant piece does not form', false],
      ['14', 'net-piece', 'only small pieces', 'a giant piece does not form', true],
      ['14', 'net-kind', 'a power tail', 'a power tail does not fit', false],
      ['14', 'net-kind', 'a power tail', 'an exponential tail does not fit', true],
      ['09', 'num-roundoff', 'round-off error — nearly equal numbers are subtracted', 'rounding error', true],
      ['09', 'num-error-scaling', 'falls to about one quarter', '3/4', false],
      ['09', 'num-error-scaling', 'falls to about one quarter', '1/4', true],
      ['02', 'pct-compound', null, function (p) { return MP.fmt(p.answer) + '%'; }, true],
      ['02', 'pct-compound', null, function (p) { return MP.fmt(p.answer); }, true],
      ['02', 'frac-decimal', null, function (p) { return MP.fmt(p.answer); }, true],
      ['02', 'frac-decimal', null, function (p) { return p.params.a + '/' + p.params.b; }, false]
    ];
    const plain = function (s) { return String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' '); };
    const SLIPS = [[/= ≈/, 'prints "= ≈"'], [/undefined|NaN/, 'prints a missing value'], [/threeteen|fiveteen|eightteen/, 'misspells a number'], [/÷ ?−/, 'divides by a bare negative number'],
      [/\b1 halvings/, 'says "1 halvings"'], [/x² \+ 0/, 'adds nothing to x²']];
    Object.keys(MP.registry).forEach(function (id) {
      const mod = MP.registry[id];
      mod.exercises.map(function (e) { return e.gen; }).concat(mod.placementGens).forEach(function (gen, g) {
        for (let s = 1; s <= 200; s++) {
          const p = gen(MP.rng(s));
          if (!p) continue;
          versions++;
          const at = id + '/' + p.kind + ' seed ' + s + ' ', text = plain(p.prompt) + ' ' + plain(p.solution), q = p.params || {};
          SLIPS.forEach(function (x) { if (x[0].test(text)) bad.push(at + x[1]); });
          MARKS.forEach(function (m) {
            if (m[0] !== id || m[1] !== p.kind || (m[2] !== null && m[2] !== p.outcome)) return;
            const raw = typeof m[3] === 'function' ? m[3](p) : m[3];
            m.met = (m.met || 0) + 1;
            graded++;
            if (right(p, raw) !== m[4]) bad.push(at + (m[4] ? 'rejects "' : 'accepts "') + raw + '"');
          });
          if (p.kind === 'ca-bit') {
            const code = /neighbourhood ([01]{3})/.exec(plain(p.prompt));
            if (!code || p.answer !== Math.floor(q.rule / Math.pow(2, parseInt(code[1], 2))) % 2) bad.push(at + 'answers for another neighbourhood than it asks about');
          }
          if (p.kind === 'net-neighbour' && Math.max.apply(null, q.k) >= q.c.reduce(function (a, b) { return a + b; }, 0)) bad.push(at + 'has a node with more links than there are other nodes');
          if (p.kind === 'exp-compare' && p.answer === 0 && /ahead/.test(text)) bad.push(at + 'calls a tie a lead');
          if (p.kind === 'prob-base-rate' && /most positive results come from healthy/.test(text) && !((1 - 1 / q.prevalence) * (100 - q.specificity) > q.sensitivity / q.prevalence)) bad.push(at + 'says most positive results are healthy when they are not');
          if (p.kind === 'num-roundoff' && /hillside/.test(text) !== / c?m\b/.test(plain(p.prompt).split('a step of')[1] || '')) bad.push(at + 'steps along a hillside in time, or through time in metres');
          if (p.kind === 'p7-memory' && q.ask && q.ask === q.seen && new RegExp('Expecting ' + q.ask + ' to be more likely').test(text)) bad.push(at + 'calls expecting more of the same the gambler’s fallacy');
          if (p.kind === 'exp-rule70' && /1 \+ r(?! ÷ 100)/.test(text)) bad.push(at + 'adds a percentage to 1');
          if (p.kind === 'ds-precision' && /÷ [\d.]+ × 10[⁻\d]/.test(text)) bad.push(at + 'divides by a product without brackets');
        }
      });
    });
    MARKS.forEach(function (m) { if (!m.met) bad.push('no version of ' + m[0] + '/' + m[1] + (m[2] ? ' with the answer "' + m[2] + '"' : '') + ' was marked'); });
    // the pages
    const loss = 2 - 100 / 100, lossWord = ['no', 'one', 'two'][loss];
    if (!new RegExp('a loss of ' + lossWord + ' dollars? per ticket').test(plain(read('07-probability.html')))) bad.push('module 07 gives the raffle another loss than ' + loss);
    const alike = /from <span class="num">t = (\d) days<\/span> to <span class="num">t = (\d) days<\/span>: <span data-calc="(\d)\^2">/.exec(read('09-rates.html'));
    if (!alike || alike[1] !== alike[3]) bad.push('module 09 compares its two curves at different days');
    const fifths = 5 * (4 / Math.PI) * Math.asin(Math.sqrt(0.1));
    if (Math.round(fifths) !== 2 || !/so a fifth of the range takes about two fifths of its time/.test(read('12-chaos.html'))) bad.push('module 12 gives another share of time than ' + (fifths / 5));
    // the controls
    [['assets/js/ui.js', /if \(empty\) empty\.input\.focus\(\); else grade\(\);/, 'Enter grades a placement check that is not filled in'],
      ['assets/js/ui.js', /r\.row\.appendChild\(sol\);/, 'a graded placement check shows no worked solutions'],
      ['assets/js/ui.js', /if \(!ev\.ctrlKey && !ev\.metaKey\) return;/, 'a plain wheel over a chart does not scroll the page'],
      ['assets/js/ui.js', /new ResizeObserver\(reachTables\)/, 'a table that starts to scroll later cannot be reached by keyboard'],
      ['assets/js/m03.js', /canvas\.addEventListener\('keydown'/, 'module 03’s input cannot be moved by keyboard'],
      ['assets/js/m06.js', /lifeCanvas\.addEventListener\('keydown'/, 'module 06’s cells cannot be edited by keyboard'],
      ['assets/js/m06.js', /'life-clear'\)\.addEventListener\('click', function \(\) \{ lifeStop\(\);/, 'Clear leaves Life running'],
      ['assets/js/m05.js', /sliderX0\.value = String\(state\.x0\);/, 'module 05’s start slider does not follow the rule']
    ].forEach(function (c) { if (!c[1].test(read(c[0]))) bad.push(c[2]); });
    const lum = function (h) { const v = [1, 3, 5].map(function (i) { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const css = read('assets/css/style.css'), tone = function (name) { return (new RegExp('--' + name + ':\\s*(#[0-9a-f]{6})').exec(css) || [])[1] || '#ffffff'; };
    ['paper', 'surface'].forEach(function (b) { const r = (lum(tone(b)) + 0.05) / (lum(tone('edge')) + 0.05); if (r < 3) bad.push('the outline of a control has a contrast of ' + r.toFixed(2) + ' on ' + b); });
    if ((css.match(/1\.5px solid var\(--edge\)/g) || []).length < 2) bad.push('an input or a button is outlined in the faint line colour');
    report('audit · right answers accepted and wrong ones refused, ' + versions + ' question versions free of the old slips, controls reachable', bad.length === 0,
      bad.length === 0 ? graded + ' typed answers marked; worked numbers match their text; keyboard, Enter, wheel and Clear behave' : bad.length + ' faults: ' + bad.slice(0, 6).join(' | '));
  }

  /* ---- B2. percent ambiguity message + the 2^53 float seam ---- */
  {
    let pctMsg = '';
    try { MP.evalCalc('10 − 5%'); } catch (e) { pctMsg = String(e && e.message || e); }
    const seam = MP.evalCalc('2^53') === MP.evalCalc('2^53 + 1') &&
      MP.evalCalc('2^53') === 9007199254740992 &&
      (BigInt(2) ** 53n) + 1n === 9007199254740993n;
    const ok = /ambiguous/.test(pctMsg) && seam;
    report('recompute · bare percent after − rejected with message; 2^53+1 seam visible', ok,
      ok ? 'message present; float keeps 2^53 and drops the +1 while BigInt sees it'
         : 'pctMsg="' + pctMsg.slice(0, 60) + '" seam=' + seam);
  }

  /* ---- C. logistic orbit vs exact rational arithmetic ---- */
  {
    const exact = rationalLogisticOrbit(16, 5, 2, 5, 3);   // r = 3.2, x0 = 0.4
    const site = MP.iterate(MP.logistic(3.2), 0.4, 3);
    let bad = 0;
    for (let k = 0; k <= 3; k++) if (!close(site[k], exact[k], 1e-12)) bad++;
    report('recompute · logistic orbit vs exact rationals (r=3.2, x₀=0.4, n=3)',
      bad === 0, bad === 0 ? 'all 4 points match' : bad + ' points differ');
  }

  /* ---- D. cobweb geometry ---- */
  {
    const n = 4;
    const path = MP.cobwebPath(MP.logistic(3.2), 0.4, n);
    const orb = rationalLogisticOrbit(16, 5, 2, 5, n);
    let bad = 0;
    if (path.length !== 2 * n + 1) bad++;
    if (!close(path[0].x, 0.4, 1e-12) || path[0].y !== 0) bad++;
    if (!close(path[2 * n].x, orb[n], 1e-10) || !close(path[2 * n].y, orb[n], 1e-10)) bad++;
    for (let k = 0; k < n && !bad; k++) {
      if (!close(path[2 * k + 1].x, orb[k], 1e-10)) bad++;
      if (!close(path[2 * k + 1].y, orb[k + 1], 1e-10)) bad++;
      if (!close(path[2 * k + 2].x, orb[k + 1], 1e-10)) bad++;
      if (!close(path[2 * k + 2].y, orb[k + 1], 1e-10)) bad++;
    }
    report('recompute · cobweb staircase geometry', bad === 0,
      bad === 0 ? '2n+1 points, on-curve/on-diagonal alternation verified' : bad + ' structural faults');
  }

  /* ---- E. niceTicks properties ---- */
  {
    const cases = [[-20, 20, 10], [0, 1, 6], [-3.5, 2.5, 6], [2.4, 4, 6], [0, 1e6, 5]];
    let bad = 0;
    for (const [lo, hi, target] of cases) {
      const ticks = MP.niceTicks(lo, hi, target);
      const span = hi - lo;
      const eps = span * 1e-9;
      if (ticks.length < 2) { bad++; continue; }
      for (let k = 0; k < ticks.length; k++) {
        if (ticks[k] < lo - eps || ticks[k] > hi + eps) { bad++; break; }
        if (k > 0 && ticks[k] <= ticks[k - 1]) { bad++; break; }
      }
      const step = ticks[1] - ticks[0];
      const mag = Math.pow(10, Math.floor(Math.log10(step)));
      const norm = step / mag;
      if (![1, 2, 5, 10].some(v => Math.abs(norm - v) < 1e-6)) bad++;
      for (let k = 1; k < ticks.length; k++) {
        if (!close(ticks[k] - ticks[k - 1], step, 1e-9)) { bad++; break; }
      }
    }
    report('recompute · nice axis ticks (1/2/5×10ᵏ steps, 5 domains)', bad === 0,
      bad === 0 ? 'all properties hold' : bad + ' violations');
  }

  /* ---- F. period detection ---- */
  {
    const cycle = [];
    for (let k = 0; k < 40; k++) cycle.push(0.1, 0.9, 0.5);
    const fixed = new Array(40).fill(0.5);
    const p2 = MP.iterate(MP.logistic(3.2), 0.4, 60).slice(30);
    const p4 = MP.iterate(MP.logistic(3.5), 0.4, 80).slice(40);
    const chaos = MP.iterate(MP.logistic(3.9), 0.4, 400);
    const bad =
      MP.detectPeriod(cycle, 1e-9) !== 3 ||
      MP.detectPeriod(fixed, 1e-9) !== 1 ||
      MP.detectPeriod(p2, 1e-4) !== 2 ||
      MP.detectPeriod(p4, 1e-3) !== 4 ||
      MP.detectPeriod(chaos, 1e-6) !== 0;
    report('recompute · cycle detection (periods 3, 1, 2, 4; chaos → 0)', !bad,
      bad ? 'one or more detections wrong' : 'period-3 fixture, fixed point, r=3.2 → 2, r=3.5 → 4, r=3.9 → 0');
  }

  /* ---- G. Lyapunov ground truths ---- */
  {
    const l4 = MP.lyapunov2(MP.logistic(4), 0.2, 5000);
    const l2 = MP.lyapunov2(MP.logistic(2), 0.2, 2000);
    const l32 = MP.lyapunov2(MP.logistic(3.2), 0.2, 3000);
    const ok = l4 > 0.85 && l4 < 1.15 && l2 < -1 && l32 < 0;
    report('recompute · Lyapunov exponents (r=4 → λ₂≈1, superstable r=2 < −1, r=3.2 < 0)', ok,
      ok ? 'λ₂(4)=' + l4.toFixed(3) + ', λ₂(2)=' + l2.toFixed(1) + ', λ₂(3.2)=' + l32.toFixed(3)
         : 'λ₂(4)=' + l4 + ', λ₂(2)=' + l2 + ', λ₂(3.2)=' + l32);
  }

  /* ---- H. bifurcation data finite & in range ---- */
  {
    const data = MP.bifurcationData(r => MP.logistic(r), 2.4, 4, 60, { skip: 150, keep: 40 });
    let bad = data.length !== 60 ? 1 : 0;
    for (const row of data) {
      if (!isFinite(row.r) || row.ys.length !== 40) { bad++; break; }
      for (const y of row.ys) if (!isFinite(y) || y < -0.05 || y > 1.05) { bad++; break; }
    }
    report('recompute · bifurcation dataset (60 r-values × 40 samples finite, in [0,1])', bad === 0,
      bad === 0 ? 'all finite, all in range' : bad + ' faults');
  }

  /* ---- I. histogram ---- */
  {
    const h1 = MP.histogram([0.05, 0.15, 0.9, 1.0], 2, 0, 1);
    const h2 = MP.histogram([-1, 2], 2, 0, 1);
    const ok = h1.counts[0] === 2 && h1.counts[1] === 2 && h2.counts[0] === 0 && h2.counts[1] === 0;
    report('recompute · histogram binning + range exclusion', ok, ok ? 'counts verified' : 'counts wrong: ' + JSON.stringify(h1.counts) + ' / ' + JSON.stringify(h2.counts));
  }

  /* ---- I2. bin() vs independent bit loop ---- */
  {
    const cases = [13, 10, 255, 1, 1024];
    let bad = 0;
    for (const v of cases) {
      let got;
      try { got = MP.evalCalc('bin(' + v + ')'); } catch (e) { got = null; }
      if (got !== toBin(v)) bad++;
    }
    report('recompute · bin() vs bit-by-bit loop (' + cases.length + ' values)', bad === 0,
      bad === 0 ? 'bin(13)=' + MP.evalCalc('bin(13)') : bad + ' mismatches');
  }

  /* ---- J. module catalogue integrity (from ui.js, headless) ---- */
  {
    const mods = (ctx && ctx.MODULES) || [];
    const ids = mods.map(m => m.id);
    const REGISTRY = {
      '01': { title: 'Numbers & the number line', ex: 7 },
      '02': { title: 'Fractions, ratios & percentages', ex: 9 },
      '03': { title: 'Functions & graphs', ex: 8 },
      '04': { title: 'Exponentials & logarithms', ex: 9 },
      '05': { title: 'Sequences & iteration', ex: 9 },
      '06': { title: 'Cellular automata & emergence', ex: 6 },
      '07': { title: 'Probability & expected value', ex: 10 },
      '08': { title: 'Normal & heavy-tailed distributions', ex: 12 },
      '09': { title: 'Rates of change', ex: 12 },
      '10': { title: 'Feedback & epidemics', ex: 12 },
      '11': { title: 'Dynamical systems: rules that repeat', ex: 12 },
      '12': { title: 'The logistic map & chaos', ex: 12 },
      '13': { title: 'Game theory', ex: 12 },
      '14': { title: 'Networks & power laws', ex: 12 }
    };
    let problems = [];
    for (const rid of Object.keys(REGISTRY)) {
      const m = MP.registry[rid];
      if (!m || m.title !== REGISTRY[rid].title || m.placement !== true) problems.push('registry ' + rid + ' malformed');
      if (!m || !Array.isArray(m.placementGens) || m.placementGens.length !== 5) problems.push('registry ' + rid + ' placement gens missing');
      if (!m || !Array.isArray(m.exercises) || m.exercises.length !== REGISTRY[rid].ex) problems.push('registry ' + rid + ' expected ' + REGISTRY[rid].ex + ' exercises');
    }
    if (mods.length !== 14) problems.push('catalogue has ' + mods.length + ' modules, expected 14');
    for (const m of mods) {
      for (const p of m.prereqs.concat(m.soft || [])) {
        if (ids.indexOf(p) < 0) problems.push(m.id + ' references unknown prereq ' + p);
        if (Number(p) >= Number(m.id)) problems.push(m.id + ' prereq ' + p + ' is not earlier');
      }
      if (m.built) {
        const fsPath = (ctx && ctx.ROOT) ? ctx.ROOT + '/' + m.file : null;
        if (fsPath && !(ctx && ctx.fs && ctx.fs.existsSync(fsPath))) problems.push('built module file missing: ' + m.file);
      }
    }
    if (ids.length !== new Set(ids).size) problems.push('duplicate module ids');
    report('structure · module catalogue (14 ids, prereqs, registries 01–14)', problems.length === 0,
      problems.length === 0 ? 'graph consistent; built targets exist' : problems.join('; '));
  }

  /* ---- K. exercises: 5 seeds per module, independently recomputed ---- */
  const modChecks = [
    { id: '01', seedBase: 101, placeSeed: (i) => 901 + i },
    { id: '02', seedBase: 201, placeSeed: (i) => 951 + i },
    { id: '03', seedBase: 301, placeSeed: (i) => 1001 + i },
    { id: '04', seedBase: 401, placeSeed: (i) => 1051 + i },
    { id: '05', seedBase: 501, placeSeed: (i) => 1101 + i },
    { id: '06', seedBase: 601, placeSeed: (i) => 1151 + i },
    { id: '07', seedBase: 701, placeSeed: (i) => 1201 + i },
    { id: '08', seedBase: 801, placeSeed: (i) => 1251 + i },
    { id: '09', seedBase: 901, placeSeed: (i) => 1301 + i },
    { id: '10', seedBase: 1001, placeSeed: (i) => 1351 + i },
    { id: '11', seedBase: 1101, placeSeed: (i) => 1401 + i },
    { id: '12', seedBase: 1201, placeSeed: (i) => 1451 + i },
    { id: '13', seedBase: 1301, placeSeed: (i) => 1501 + i },
    { id: '14', seedBase: 1401, placeSeed: (i) => 1551 + i }
  ];
  for (const mc of modChecks) {
    const mod = MP.registry[mc.id];
    let checked = 0, bad = [];
    if (!mod) { report('exercises · module ' + mc.id, false, 'registry missing'); continue; }
    mod.exercises.forEach((item, i) => {
      const seed = mc.seedBase + i * 7 + 1;
      const prob = item.gen(MP.rng(seed));
      checked++;
      const exp = expectedFor(prob);
      if (!exp) { bad.push(item.id + ': unknown kind "' + prob.kind + '"'); return; }
      const match = exp.exact ? prob.answer === exp.v : close(prob.answer, exp.v, 1e-9);
      if (!match) bad.push(item.id + ' seed ' + seed + ': answer ' + prob.answer + ' ≠ ' + exp.v);
      if (!prob.prompt || !prob.solution) bad.push(item.id + ': missing prompt/solution');
      const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v),
        MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3)))].filter(Boolean);
      if (!needles.some(function (nd) { return prob.solution.indexOf(nd) >= 0; })) {
        bad.push(item.id + ': solution omits computed answer');
      }
      if (hasAsciiMinus(prob.prompt) || hasAsciiMinus(prob.solution)) {
        bad.push(item.id + ': ASCII hyphen where a minus sign belongs');
      }
      if (prob.kind === 'it-fate') {
        const sl = prob.params.s;
        const label = sl > 1 ? 'escapes' : (sl >= 0 ? 'settles' : (sl > -1 ? 'flips while settling' : 'flips and escapes'));
        if (prob.fate !== label) bad.push(item.id + ': fate label "' + prob.fate + '" contradicts the slope');
        if (typeof prob.check !== 'function') bad.push(item.id + ': missing fate check');
        else {
          // every phrase of every fate: accepted only when it names this fate
          FATE_PHRASES.forEach(function (pair) {
            pair[1].forEach(function (phrase) {
              const want = pair[0] === label;
              if (prob.check(null, phrase) !== want) {
                bad.push(item.id + ': ' + (want ? 'rejects "' : 'accepts "') + phrase + '" when the fate is ' + label);
              }
            });
          });
          if (prob.check(null, 'flips') === true) bad.push(item.id + ': accepts the ambiguous answer "flips"');
        }
      }
      if (prob.kind === 'ca-life') {
        const alive = prob.params.alive === 1;
        if (prob.outcome !== lifeOutcome(alive ? 1 : 0, prob.params.nb)) bad.push(item.id + ': outcome "' + prob.outcome + '" contradicts Life rules');
        if (typeof prob.check !== 'function') bad.push(item.id + ': missing Life check');
      }
      if (prob.kind === 'dist-moments') {
        const want = prob.params.alpha > 2 ? 'both' : prob.params.alpha > 1 ? 'mean only' : 'neither';
        if (prob.outcome !== want) bad.push(item.id + ': outcome "' + prob.outcome + '" contradicts α = ' + prob.params.alpha);
        if (typeof prob.check !== 'function') bad.push(item.id + ': missing moments check');
        else MOMENT_PHRASES.forEach(function (pair) {
          pair[1].forEach(function (ph) {
            if (prob.check(null, ph) !== (pair[0] === want)) bad.push(item.id + ': misgrades "' + ph + '" for ' + want);
          });
        });
      }
      if (prob.kind === 'dist-clt-fate') {
        const q = prob.params;
        const want = q.source === 'pareto' ? (q.alpha <= 1 ? 'never settles: no mean' : q.alpha <= 2 ? 'shrinks, but slower than 1/√n' : 'shrinks like 1/√n')
          : (q.source === 'cauchy' ? 'does not shrink at all' : 'shrinks like 1/√n');
        if (prob.outcome !== want) bad.push(item.id + ': outcome "' + prob.outcome + '" contradicts ' + q.source + ' ' + q.alpha);
        if (typeof prob.check !== 'function') bad.push(item.id + ': missing CLT fate check');
        else CLT_PHRASES.forEach(function (pair) {
          pair[1].forEach(function (ph) {
            if (prob.check(null, ph) !== (pair[0] === want)) bad.push(item.id + ': misgrades "' + ph + '" for ' + want);
          });
        });
      }
      drillFaults(prob, item.id).forEach(function (msg) { bad.push(msg); });
      // engine tolerance emulation: answer accepted, neighbours rejected
      const tol = prob.tol !== undefined ? prob.tol : 1e-9 * Math.max(1, Math.abs(exp.v));
      if (Math.abs(exp.v - prob.answer) > tol) bad.push(item.id + ': own answer rejected');
      for (const w of [exp.v + 1, exp.v * 2 + 3, -exp.v]) {
        if (w === exp.v) continue; // e.g. net change 0: −0 is not a wrong answer
        if (Math.abs(w - prob.answer) <= tol) bad.push(item.id + ': wrong answer ' + w + ' accepted');
      }
    });
    report('exercises · module ' + mc.id + ' (' + checked + ' problems, seeds ' + mc.seedBase + '+7i+1)', bad.length === 0,
      bad.length === 0 ? 'answers match independent recompute; formatting clean; wrong answers rejected' : bad.slice(0, 3).join('; '));
  }

  /* ---- K2. modules 07 to 10 on EVERY seed. One seed per exercise can miss a
          whole variant (a "both marbles are red" problem was graded with
          the wrong product until this sweep existed). 200 seeds per
          exercise; each answer is rebuilt by expectedFor and must appear
          in its own solution. ---- */
  ['07', '08', '09', '10', '11', '12', '13', '14'].forEach(function (mid) {
    if (!MP.registry[mid]) return;
    const bad = [];
    let checked = 0;
    MP.registry[mid].exercises.forEach(function (item) {
      for (let s = 1; s <= 200; s++) {
        const prob = item.gen(MP.rng(s));
        checked++;
        const faults = drillFaults(prob, item.id);
        if (faults.length) { bad.push(item.id + ' seed ' + s + ': ' + faults[0]); break; }
        const exp = expectedFor(prob);
        if (!exp) { bad.push(item.id + ': unknown kind "' + prob.kind + '"'); break; }
        const tol = prob.tol !== undefined ? prob.tol : 1e-9 * Math.max(1, Math.abs(exp.v));
        if (Math.abs(prob.answer - exp.v) > tol) { bad.push(item.id + ' seed ' + s + ' ' + JSON.stringify(prob.params) + ': answer ' + prob.answer + ' ≠ ' + exp.v); break; }
        const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v), MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3)))].filter(Boolean);
        if (!needles.some(function (nd) { return prob.solution.indexOf(nd) >= 0; })) { bad.push(item.id + ' seed ' + s + ': solution omits computed answer ' + MP.fmt(exp.v)); break; }
      }
    });
    report('exercises · module ' + mid + ' on all 200 seeds (' + checked + ' problems, every variant)', bad.length === 0,
      bad.length === 0 ? 'every generated answer matches the independent recompute and appears in its solution' : bad.slice(0, 3).join('; '));
  });

  /* ---- L. placement gens per module: own generators, distinct from practice ---- */
  for (const mc of modChecks) {
    const mod = MP.registry[mc.id];
    if (!mod) { report('placement · module ' + mc.id, false, 'registry missing'); continue; }
    const practiceGens = mod.exercises.map(e => e.gen);
    let bad = [], count = 0;
    mod.placementGens.forEach((gen, i) => {
      const prob = gen(MP.rng(mc.placeSeed(i)));
      count++;
      if (practiceGens.indexOf(gen) >= 0) bad.push('gen ' + i + ' reuses a practice generator');
      const exp = expectedFor(prob);
      if (!exp) { bad.push('gen ' + i + ': unknown kind "' + prob.kind + '"'); return; }
      const match = exp.exact ? prob.answer === exp.v : close(prob.answer, exp.v, 1e-9);
      if (!match) bad.push('gen ' + i + ': answer ' + prob.answer + ' ≠ ' + exp.v);
      if (!prob.prompt || !prob.solution) bad.push('gen ' + i + ': missing prompt/solution');
      if (hasAsciiMinus(prob.prompt) || hasAsciiMinus(prob.solution)) bad.push('gen ' + i + ': ASCII hyphen where a minus sign belongs');
      if (prob.kind === 'p8-moments') {
        const want = prob.params.alpha > 2 ? 'yes' : 'no';
        if (prob.outcome !== want) bad.push('gen ' + i + ': outcome "' + prob.outcome + '" contradicts α = ' + prob.params.alpha);
        if (typeof prob.check !== 'function') bad.push('gen ' + i + ': missing variance check');
        else VAR_PHRASES.forEach(function (pair) {
          pair[1].forEach(function (ph) {
            if (prob.check(null, ph) !== (pair[0] === want)) bad.push('gen ' + i + ': misgrades "' + ph + '" for ' + want);
          });
        });
      }
    });
    report('placement · module ' + mc.id + ' (' + count + ' questions, own generators)', bad.length === 0,
      bad.length === 0 ? 'all answers match independent recompute; generators distinct from practice' : bad.slice(0, 3).join('; '));
  }

  /* ---- P. prompt/answer hygiene: no prompt shows its own answer;
           reduce-exercises are graded on form (lowest terms) ---- */
  {
    let count = 0, bad = [];
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      mod.exercises.forEach((item, i) => {
        const prob = item.gen(MP.rng(mc.seedBase + i * 7 + 1));
        count++;
        const exp = expectedFor(prob);
        if (!exp) return;
        if (exp.text && exp.text.indexOf('/') >= 0 && stripTags(prob.prompt).indexOf(exp.text) >= 0) {
          bad.push(mc.id + '/' + item.id + ': prompt displays its own answer ' + exp.text);
        }
        if (prob.kind === 'eq-frac' || prob.kind === 'p2-reduce') {
          const q = prob.params;
          if (typeof prob.check !== 'function') { bad.push(mc.id + '/' + item.id + ': reduce exercise has no form check'); return; }
          if (prob.check(null, q.a + '/' + q.b) !== false) bad.push(mc.id + '/' + item.id + ': accepts unreduced input');
          if (prob.check(null, q.m + '/' + q.n) !== true) bad.push(mc.id + '/' + item.id + ': rejects reduced input');
          if (prob.check(null, (q.m * 2) + '/' + (q.n * 2)) !== false) bad.push(mc.id + '/' + item.id + ': accepts equivalent unreduced input');
          if (stripTags(prob.prompt).indexOf(q.a + '/' + q.b) < 0) bad.push(mc.id + '/' + item.id + ': prompt lacks the raw fraction');
        }
      });
      mod.placementGens.forEach((gen, i) => {
        const prob = gen(MP.rng(mc.placeSeed(i)));
        count++;
        const exp = expectedFor(prob);
        if (!exp) return;
        if (exp.text && exp.text.indexOf('/') >= 0 && stripTags(prob.prompt).indexOf(exp.text) >= 0) {
          bad.push(mc.id + ' placement gen ' + i + ': prompt displays its own answer ' + exp.text);
        }
        if (prob.kind === 'p2-reduce' && typeof prob.check !== 'function') {
          bad.push(mc.id + ' placement gen ' + i + ': reduce question has no form check');
        }
      });
    }
    report('hygiene · no prompt shows its answer; reduce graded on form (' + count + ' problems)', bad.length === 0,
      bad.length === 0 ? 'prompts clean; lowest terms enforced' : bad.slice(0, 3).join('; '));
  }

  /* ---- Q. cross-references: "module NN (name)" must match the catalogue ---- */
  {
    const mods = (ctx && ctx.MODULES) || [];
    const bad = [];
    for (const f of (ctx && ctx.htmlFiles) || []) {
      const text = stripTags(f.content.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' '));
      const re = /module\s+(\d+)\s*\(([^)]+)\)/gi;
      let m;
      while ((m = re.exec(text)) !== null) {
        const id = ('0' + m[1]).slice(-2);
        const entry = mods.find(x => x.id === id);
        if (!entry) { bad.push(f.rel + ': reference to unknown module ' + m[1]); continue; }
        const hay = (entry.title + ' ' + (entry.short || '') + ' ' + (entry.why || '')).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 5);
        const words = m[2].toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 5);
        const ok = words.some(w => hay.some(h => h.indexOf(w) === 0 || w.indexOf(h) === 0));
        if (!ok) bad.push(f.rel + ': "module ' + m[1] + ' (' + m[2] + ')" does not match "' + entry.title + '"');
      }
    }
    report('structure · "module NN (name)" cross-references match the catalogue', bad.length === 0,
      bad.length === 0 ? 'every named reference lands on the right module' : bad.slice(0, 3).join('; '));
  }

  /* ---- R. prompt variety: ≥ 50 distinct prompts per generator over 200 seeds ---- */
  {
    let count = 0, bad = [], variety07 = [], place07 = [], variety08 = [], place08 = [], variety09 = [], place09 = [], variety10 = [], place10 = [], variety11 = [], place11 = [], variety12 = [], variety13 = [], place12 = [], place13 = [], variety14 = [], place14 = [], exempt = [];
    // outcome drills are held to the same fifty distinct prompts. The only exceptions, by name: a Life cell is one of
    // eighteen states, so eighteen prompts is its whole space; and the fates drill asks about one of thirty-six slopes.
    // Both keep their variety in balanced outcomes, which the rule "outcome drills" checks.
    const DRILL_EXEMPT = { '05/it-fate': 'one of its thirty-six slopes (four fates at nine sizes) is the whole space of the question; its variety is in four balanced fates', '06/ca-life': 'one of the eighteen cell states of Life; its variety is in balanced outcomes' };
    const held = function (key, id, seen, what) {
      if (seen.size < 50) {
        if (DRILL_EXEMPT[key + '/' + id]) exempt.push(key + '/' + id + ' (' + seen.size + ' distinct, ' + what + ' — kept because ' + DRILL_EXEMPT[key + '/' + id] + ')');
        else bad.push(key + '/' + id + ': only ' + seen.size + ' distinct prompts');
      }
    };
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      mod.exercises.forEach((item, i) => {
        count++;
        const isDrill = !!item.gen(MP.rng(1)).outcomes;
        const seen = new Set();
        for (let s = 1; s <= 200; s++) seen.add(stripTags(item.gen(MP.rng(s)).prompt));
        if (mc.id === '08') variety08.push(item.id + ' ' + seen.size);
        if (mc.id === '09') variety09.push(item.id + ' ' + seen.size);
        if (mc.id === '10') variety10.push(item.id + ' ' + seen.size + (isDrill ? ' (drill)' : ''));
        if (mc.id === '11') variety11.push(item.id + ' ' + seen.size + (isDrill ? ' (drill)' : ''));
        if (mc.id === '12') variety12.push(item.id + ' ' + seen.size + (isDrill ? ' (drill)' : ''));
        if (mc.id === '13') variety13.push(item.id + ' ' + seen.size + (isDrill ? ' (drill)' : ''));
        if (mc.id === '14') variety14.push(item.id + ' ' + seen.size + (isDrill ? ' (drill)' : ''));
        if (mc.id === '07') variety07.push(item.id + ' ' + seen.size);
        held(mc.id, item.id, seen, 'an exercise');
      });
      mod.placementGens.forEach((gen, i) => {
        count++;
        const isDrill = !!gen(MP.rng(1)).outcomes;
        const seen = new Set();
        for (let s = 1; s <= 200; s++) seen.add(stripTags(gen(MP.rng(s)).prompt));
        if (mc.id === '08') place08.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '09') place09.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '10') place10.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '11') place11.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '12') place12.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '13') place13.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '14') place14.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        if (mc.id === '07') place07.push(gen(MP.rng(1)).kind + ' ' + seen.size);
        held(mc.id, 'placement gen ' + i, seen, 'a placement generator');
      });
    }
    report('variety · ≥ 50 distinct prompts per generator over 200 seeds (' + count + ' generators)', bad.length === 0,
      bad.length === 0
        ? 'Module 08 exercises: ' + variety08.join(' · ') + ' | 08 placement: ' + place08.join(' · ') +
          ' || Module 09: ' + variety09.join(' · ') + ' | 09 placement: ' + place09.join(' · ') +
          (variety10.length ? ' || Module 10: ' + variety10.join(' · ') + ' | 10 placement: ' + place10.join(' · ') : '') +
          (variety11.length ? ' || Module 11: ' + variety11.join(' · ') + ' | 11 placement: ' + place11.join(' · ') : '') +
          (variety12.length ? ' || Module 12: ' + variety12.join(' · ') + ' | 12 placement: ' + place12.join(' · ') : '') +
          (variety13.length ? ' || Module 13: ' + variety13.join(' · ') + ' | 13 placement: ' + place13.join(' · ') : '') +
          (variety14.length ? ' || Module 14: ' + variety14.join(' · ') + ' | 14 placement: ' + place14.join(' · ') : '') +
          ' || Module 07: ' + variety07.join(' · ') + ' || drills exempted by name: ' + (exempt.length ? exempt.join('; ') : 'none')
        : bad.slice(0, 3).join('; '));
  }

  /* ---- S. no prompt contains its own answer as a standalone number (all
          modules, no exemptions — flip machines included) ---- */
  {
    let count = 0, words = 0, bad = [];
    function standaloneIn(text, v) {
      const esc = MP.fmt(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp('(^|[^0-9.])' + esc + '(?![0-9])').test(text);
    }
    // Word-answer drills are graded on a phrase, not on the number in
    // `answer` (data the prompt has to show, such as the slope). Their labels
    // are verified in K and their balance in V; here a prompt may only list
    // every option or none — never single out its own answer's.
    function wordAnswerOK(prob, label) {
      if (!Array.isArray(prob.outcomes)) return null;
      const text = stripTags(prob.prompt).toLowerCase();
      const listed = prob.outcomes.filter(function (o) { return text.indexOf(o.toLowerCase()) >= 0; });
      if (listed.length !== 0 && listed.length !== prob.outcomes.length) {
        return label + ': prompt lists only some outcomes (' + listed.join(', ') + ')';
      }
      return null;
    }
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      mod.exercises.forEach((item, i) => {
        for (let s = 1; s <= 200; s++) {
          const prob = item.gen(MP.rng(s));
          if (prob.check) { // form-graded numbers and word-answer drills
            const w = wordAnswerOK(prob, mc.id + '/' + item.id + ' seed ' + s);
            if (w) { bad.push(w); break; }
            words++;
            continue;
          }
          const exp = expectedFor(prob);
          if (!exp) continue;
          count++;
          if (standaloneIn(stripTags(prob.prompt), exp.v)) {
            bad.push(mc.id + '/' + item.id + ' seed ' + s + ': prompt shows its answer ' + MP.fmt(exp.v));
            break;
          }
        }
      });
      mod.placementGens.forEach((gen, i) => {
        for (let s = 1; s <= 200; s++) {
          const prob = gen(MP.rng(mc.placeSeed(i)));
          if (prob.check) {
            const w = wordAnswerOK(prob, mc.id + ' placement gen ' + i + ' seed ' + s);
            if (w) { bad.push(w); break; }
            words++;
            continue;
          }
          const exp = expectedFor(prob);
          if (!exp) continue;
          count++;
          if (standaloneIn(stripTags(prob.prompt), exp.v)) {
            bad.push(mc.id + ' placement gen ' + i + ' seed ' + s + ': prompt shows its answer ' + MP.fmt(exp.v));
            break;
          }
        }
      });
    }
    report('hygiene · no prompt contains its own answer, all modules, no exemptions (' + count + ' prompts swept)', bad.length === 0,
      bad.length === 0 ? 'answers are derived, never printed — flip machines included; ' + words + ' word-answer prompts list all options or none' : bad.slice(0, 3).join('; '));
  }

  /* ---- T. solutions never print more than 6 significant digits of a decimal ---- */
  {
    let count = 0, bad = [];
    function sigOfToken(tok) {
      const mth = /^(-?)(\d+)(?:\.(\d+))?(?:[eE][+-]?\d+)?$/.exec(tok);
      if (!mth) return 0;
      const intPart = mth[2];
      const intDigits = /^0+$/.test(intPart) ? 0 : intPart.replace(/^0+(?=\d)/, '').length;
      return intDigits + (mth[3] ? mth[3].length : 0);
    }
    function sweep(gen, label, mcId) {
      for (let s = 1; s <= 200; s++) {
        const prob = gen(MP.rng(s));
        count++;
        const text = stripTags(prob.solution);
        const re = /-?\d+\.\d+(?:[eE][+-]?\d+)?|-?\d+[eE][+-]?\d+/g;
        let m;
        while ((m = re.exec(text)) !== null) {
          if (sigOfToken(m[0]) > 6) {
            bad.push(mcId + '/' + label + ' seed ' + s + ': "' + m[0] + '"');
            break;
          }
        }
      }
    }
    // every generator is swept — word-answer drills included
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      mod.exercises.forEach((item, i) => sweep(item.gen, item.id, mc.id));
      mod.placementGens.forEach((gen, i) => sweep(gen, 'placement ' + i, mc.id));
    }
    report('display · solutions print ≤ 6 significant digits of any decimal (' + count + ' solutions swept, every generator)', bad.length === 0,
      bad.length === 0 ? 'non-terminating answers wear fractions or short rounding' : bad.slice(0, 3).join('; '));
  }

  /* ---- U. hump calculus: numeric f'(x*) = 2 − r and f(x*) = x* ---- */
  {
    let ok = true, worst = 0;
    for (let r2 = 11; r2 <= 39; r2++) {
      const r = r2 / 10;
      const xstar = 1 - 1 / r;
      const h = 1e-6;
      const f = function (x) { return r * x * (1 - x); };
      const deriv = (f(xstar + h) - f(xstar - h)) / (2 * h);
      worst = Math.max(worst, Math.abs(deriv - (2 - r)));
      if (Math.abs(f(xstar) - xstar) > 1e-9) ok = false;
    }
    if (worst > 1e-4) ok = false;
    report('calculus · hump: numeric f′(x*) = 2 − r and f(x*) = x* over r = 1.1 … 3.9', ok,
      ok ? 'finite differences agree with 2 − r (worst ' + worst.toExponential(2) + ')' : 'worst |f′ − (2 − r)| = ' + worst);
  }

  /* ---- V. outcome drills: every declared outcome comes up, and the most
          common answer is no more than twice as common as the least common
          (200 seeds per generator, practice and placement). A drill may offer
          different options per prompt — a dead Life cell is "born or stays
          dead?", a live one "survives or dies?" — so the tally is over the
          union, and each answer must be one its own prompt offered. ---- */
  {
    const FORM_GRADED = ['eq-frac', 'p2-reduce', 'frac-decimal']; // check() grades the form of a number
    const bad = [], notes = [];
    let drills = 0;
    function sweep(gen, label) {
      const tally = {};
      const declared = [];
      for (let s = 1; s <= 200; s++) {
        const prob = gen(MP.rng(s));
        if (!Array.isArray(prob.outcomes)) {
          // a phrase-graded exercise that declares no outcomes would hide from this rule
          if (typeof prob.check === 'function' && FORM_GRADED.indexOf(prob.kind) < 0) {
            bad.push(label + ': grades phrases but declares no outcomes');
          }
          return;
        }
        const key = prob.outcome !== undefined ? prob.outcome : prob.fate;
        if (prob.outcomes.indexOf(key) < 0) { bad.push(label + ': answer "' + key + '" is not one of the options its own prompt offers'); return; }
        prob.outcomes.forEach(function (o) { if (declared.indexOf(o) < 0) declared.push(o); });
        tally[key] = (tally[key] || 0) + 1;
      }
      if (!declared.length) return;
      drills++;
      const counts = declared.map(function (o) { return tally[o] || 0; });
      const most = Math.max(...counts), least = Math.min(...counts);
      const split = declared.map(function (o, k) { return o + ' ' + counts[k]; }).join(' · ');
      declared.forEach(function (o) { if (!tally[o]) bad.push(label + ': "' + o + '" never comes up in 200 seeds (' + split + ')'); });
      if (least < most / 2) bad.push(label + ': ' + most + ' to ' + least + ' — the most common answer is more than twice the least common (' + split + ')');
      notes.push(label + ' — ' + split);
    }
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      mod.exercises.forEach((item) => sweep(item.gen, mc.id + '/' + item.id));
      mod.placementGens.forEach((gen, i) => sweep(gen, mc.id + '/placement ' + i));
    }
    report('balance · outcome drills: every outcome comes up, most common ≤ 2× least common (' + drills + ' drills × 200 seeds)',
      bad.length === 0 && drills > 0, bad.length === 0 ? notes.join(' | ') : bad.slice(0, 3).join('; '));
  }

  /* ---- LW. module 06's three Life variants: the page describes each rule
          exactly as the simulation runs it. The rule a paragraph describes is
          carried on the paragraph (data-life-rule="B…/S…"), so the wording and
          the simulated rule cannot drift apart — "survive on 1 neighbour" reads
          as 1 added to 2 and 3, but B3/S1 means exactly 1 instead of 2 or 3. ---- */
  {
    const page = ((ctx && ctx.htmlFiles) || []).find(function (f) { return f.rel === '06-cellular-automata.html'; });
    const bad = [];
    let found = [];
    if (!page) bad.push('module 06 page missing');
    else {
      found = elementsWith(page.content, 'data-life-rule');
      const names = found.map(function (v) { return v.value; });
      if (names.join() !== 'B3/S23,B234/S23,B3/S1') bad.push('variants tagged on the page: ' + (names.join(', ') || 'none'));
      const life = found.find(function (v) { return v.value === 'B3/S23'; });
      const birth = found.find(function (v) { return v.value === 'B234/S23'; });
      const surv = found.find(function (v) { return v.value === 'B3/S1'; });
      if (life && !/Standard Life/i.test(life.text)) bad.push('the B3/S23 paragraph does not name standard Life');
      if (birth && !/born with 2 or 4 neighbours as well as 3/i.test(birth.text)) bad.push('the B234/S23 paragraph must say cells are "born with 2 or 4 neighbours as well as 3"');
      if (surv && !/survive only with exactly 1 neighbour,? instead of 2 or 3/i.test(surv.text)) {
        bad.push('the B3/S1 paragraph must say "survive only with exactly 1 neighbour, instead of 2 or 3" (survival on exactly 1 replaces 2 or 3)');
      }
      if (/survive on 1 neighbour/i.test(stripTags(page.content))) bad.push('the page still says "survive on 1 neighbour"');
    }
    report('wording · module 06 Life variants are described as the rules the simulation runs (' + found.map(function (v) { return v.value; }).join(' · ') + ')', bad.length === 0,
      bad.length === 0 ? 'B3/S1 reads "survive only with exactly 1 neighbour, instead of 2 or 3"; B234/S23 reads "born with 2 or 4 neighbours as well as 3"' : bad.join('; '));
  }

  /* ---- W. Life at the edge: the rules of module 06's "edges, again" box
          (read from the page — see LW), run from random 50% soups on a torus.
          Every claim that box makes is asserted against what the simulation
          shows. ---- */
  {
    const W = 48, H = 48, GENS = 600, SOUPS = 8;
    const page = ((ctx && ctx.htmlFiles) || []).find(function (f) { return f.rel === '06-cellular-automata.html'; });
    const tagged = page ? elementsWith(page.content, 'data-life-rule') : [];
    const parseRule = function (name) {
      // "B234/S23": each digit is one neighbour count
      const m = /^B([\d,]*)\/S([\d,]*)$/.exec(name || '');
      const counts = function (s) { return s.replace(/,/g, '').split('').map(Number); };
      return m ? { birth: counts(m[1]), survive: counts(m[2]) } : null;
    };
    const parsed = tagged.map(function (v) { return parseRule(v.value); });
    const bad = [];
    if (parsed.length !== 3 || parsed.some(function (r) { return !r; })) bad.push('the page must tag exactly three rules as B…/S…');
    const run = function (rule) {
      const out = [];
      for (let i = 0; i < SOUPS; i++) out.push(lifeSoupStats(new Set(rule.birth), new Set(rule.survive), 1000003 + i * 7919, W, H, 0.5, GENS));
      return out;
    };
    const life = parsed[0] ? run(parsed[0]) : [];
    const birth234 = parsed[1] ? run(parsed[1]) : [];
    const survive1 = parsed[2] ? run(parsed[2]) : [];
    const mean = function (runs, key) { return runs.reduce(function (a, r) { return a + r[key]; }, 0) / runs.length; };
    const maxD = function (runs) { return Math.max(...runs.map(function (r) { return r.density; })); };
    const minD = function (runs) { return Math.min(...runs.map(function (r) { return r.density; })); };
    // "a soup thins out over hundreds of generations and ends as a sparse
    //  landscape of still lifes and blinkers, with the odd glider"
    if (!life.every(function (r) { return r.density < 0.1; })) bad.push('Life: a soup ends denser than 10%');
    if (!(mean(life, 'density') < mean(life, 'density10') / 2)) bad.push('Life: soups do not thin out');
    if (!life.every(function (r) { return r.settleGen === -1 || r.settleGen >= 100; })) bad.push('Life: a soup settles in under 100 generations');
    const settled = life.filter(function (r) { return r.settleGen >= 0; });
    if (settled.length === 0) bad.push('Life: no soup became periodic within ' + GENS + ' generations');
    if (!settled.every(function (r) { return (r.period === 2 && r.still > 0) || r.period === 4 * W; })) bad.push('Life: a settled soup is not still lifes + blinkers (or a glider loop)');
    // "birth on 2, 3 or 4: a dense, restless sea — several times denser than
    //  anything Life leaves behind — most cells flipping every step, with no
    //  sign of calming down, and nothing clogged solid"
    if (!birth234.every(function (r) { return r.settleGen === -1; })) bad.push('birth 2,3,4: a soup became periodic');
    if (!birth234.every(function (r) { return r.churn > 0.5; })) bad.push('birth 2,3,4: fewer than half the cells flip per step');
    if (!(minD(birth234) > 4 * maxD(life))) bad.push('birth 2,3,4: not several times denser than everything Life leaves behind');
    if (!birth234.every(function (r) { return r.density < 0.6; })) bad.push('birth 2,3,4: clogs toward solid');
    // "survival on 1: nearly everything evaporates within a dozen or so
    //  generations, leaving a dusting of isolated pairs"
    if (!survive1.every(function (r) { return r.settleGen >= 0 && r.settleGen <= 20; })) bad.push('survival 1: a soup has not settled within 20 generations');
    if (!survive1.every(function (r) { return r.density < 0.05; })) bad.push('survival 1: more than a tenth of the soup is still alive');
    if (!survive1.every(function (r) { return r.lonePairs >= 0.8; })) bad.push('survival 1: the remnant is not mostly isolated pairs');
    const f3 = function (x) { return x.toFixed(3); };
    report('simulation · Life rules from 50% soups on a ' + W + '×' + H + ' torus (' + SOUPS + ' soups × ' + GENS + ' generations): the "edges, again" claims hold',
      bad.length === 0,
      bad.length === 0
        ? 'Life → ' + f3(mean(life, 'density')) + ' alive (from ' + f3(mean(life, 'density10')) + ' at generation 10), settles at ' +
          life.map(function (r) { return r.settleGen < 0 ? 'still active' : 'gen ' + r.settleGen; }).join(', ') +
          '; birth 2,3,4 → ' + f3(mean(birth234, 'density')) + ' alive, never repeats, ' + f3(mean(birth234, 'churn')) + ' of cells flip per step, ' +
          (minD(birth234) / maxD(life)).toFixed(1) + '× denser than Life\'s densest soup' +
          '; survival 1 → all settled by gen ' + Math.max(...survive1.map(function (r) { return r.settleGen; })) + ' at ' + f3(mean(survive1, 'density')) +
          ' alive, ' + Math.round(100 * mean(survive1, 'lonePairs')) + '% of them isolated pairs'
        : bad.join('; '));
  }

  /* ---- X. module 05 wording, swept over 200 prompts each: the hump
          exercise asks only WHERE the fixed point is and says it repels
          above r = 3; the flip machines are asked at odd steps only ---- */
  {
    const mod = MP.registry['05'];
    const bad = [];
    let asked = 0, above3 = 0, flipPrompts = 0;
    const hump = mod.exercises.find(function (e) { return e.id === 'it-hump-fixed'; });
    for (let s = 1; s <= 200; s++) {
      const prob = hump.gen(MP.rng(s));
      asked++;
      const prompt = stripTags(prob.prompt), sol = stripTags(prob.solution);
      const den = prob.params.den;
      if (/settle/.test(prompt)) bad.push('it-hump-fixed seed ' + s + ': the prompt talks about settling');
      if (sol.indexOf(MP.fmt((40 - den) / 20)) < 0) bad.push('it-hump-fixed seed ' + s + ': the solution omits the slope 2 − r');
      if (den > 60) {
        above3++;
        if (!/repel/.test(sol) || /settle onto|attracts/.test(sol)) bad.push('it-hump-fixed seed ' + s + ': r = ' + prob.params.r + ' is above 3, but the solution does not say the fixed point repels');
      } else if (!/attracts/.test(sol) || /repel/.test(sol)) {
        bad.push('it-hump-fixed seed ' + s + ': r = ' + prob.params.r + ' is below 3, but the solution does not say the fixed point attracts');
      }
    }
    const flips = [
      mod.exercises.find(function (e) { return e.id === 'it-cycle'; }),
      { id: 'p5-cycle', gen: mod.placementGens.find(function (g) { return g(MP.rng(1101)).kind === 'p5-cycle'; }) }
    ];
    flips.forEach(function (item) {
      if (!item || typeof item.gen !== 'function') { bad.push('flip machine generator missing'); return; }
      for (let s = 1; s <= 200; s++) {
        const prob = item.gen(MP.rng(s));
        flipPrompts++;
        if (!(prob.params.steps >= 0) || prob.params.steps % 2 !== 1) {
          bad.push(item.id + ' seed ' + s + ': not asked at an odd step' + (prob.params.steps !== undefined ? ' (x' + prob.params.steps + ')' : ''));
        }
        if (prob.answer === prob.params.x0) bad.push(item.id + ' seed ' + s + ': the answer is the start the prompt prints');
      }
    });
    report('wording · hump fixed point: asks only where, r > 3 says "repels"; flip machines at odd steps (' + asked + ' hump + ' + flipPrompts + ' flip-machine prompts)',
      bad.length === 0,
      bad.length === 0 ? above3 + ' of ' + asked + ' hump prompts have r > 3 and every one says the fixed point repels; 0 mention settling in the prompt' : bad.slice(0, 3).join('; '));
  }

  /* ---- LD. module 06's Life drill: a dead cell is asked "born or stays
          dead?", a live cell "survives or dies?", over all 18 cell states.
          A dead cell cannot die, so "dies" must be graded wrong for it; a
          live cell cannot be born or stay dead. ---- */
  {
    const mod = MP.registry['06'];
    const item = mod && mod.exercises.find(function (e) { return e.id === 'ca-life'; });
    const bad = [];
    const states = new Map();
    let tests = 0;
    if (!item) bad.push('ca-life exercise missing');
    else {
      for (let s = 1; s <= 4000 && states.size < 18; s++) {
        const p = item.gen(MP.rng(s));
        states.set(p.params.alive + ':' + p.params.nb, p);
      }
      if (states.size !== 18) bad.push('only ' + states.size + ' of the 18 cell states come up');
      states.forEach(function (p) {
        const alive = p.params.alive === 1;
        const state = (alive ? 'live' : 'dead') + ' cell with ' + p.params.nb + ' neighbours';
        const prompt = stripTags(p.prompt);
        const ask = alive ? '(survives or dies?)' : '(born or stays dead?)';
        if (prompt.indexOf(ask) < 0) bad.push('a ' + state + ' is not asked "' + ask + '"');
        if (alive && /stays dead/.test(prompt)) bad.push('a ' + state + ' is offered "stays dead"');
        if (!alive && /survives|dies\?/.test(prompt)) bad.push('a ' + state + ' is offered "survives" or "dies"');
        const label = lifeOutcome(alive ? 1 : 0, p.params.nb);
        if (p.outcome !== label) bad.push('outcome "' + p.outcome + '" contradicts Life rules for a ' + state);
        if ((p.outcomes || []).join() !== (alive ? 'survives,dies' : 'born,stays dead')) bad.push('a ' + state + ' offers "' + (p.outcomes || []).join('/') + '"');
        if (typeof p.check !== 'function') { bad.push('missing check for a ' + state); return; }
        LIFE_PHRASES.forEach(function (pair) {
          pair[1].forEach(function (phrase) {
            const names = phrase === 'nothing happens' ? (alive ? 'survives' : 'stays dead') : pair[0];
            const expected = names === label;
            tests++;
            if (p.check(null, phrase) !== expected) {
              bad.push((expected ? 'rejects "' : 'accepts "') + phrase + '" for a ' + state + ' (answer: ' + label + ')');
            }
          });
        });
      });
    }
    report('grading · Life drill: dead cells asked "born or stays dead?", live cells "survives or dies?" (' + states.size + ' states, ' + tests + ' phrase tests)',
      bad.length === 0,
      bad.length === 0 ? '"dies" graded wrong for every dead cell; "born" and "stays dead" graded wrong for every live cell; all 18 states come up' : bad.slice(0, 3).join('; '));
  }

  /* ---- G2. verbs and nouns agree with their numbers — in every generated
          prompt and solution (200 seeds per generator, all modules) and in
          every page's static text: no "1 die", "1 are born", "2 dies",
          "1 live neighbours", "3 is born". ---- */
  {
    const bad = [];
    let texts = 0, pages = 0, pageLines = 0;
    // A digit right after another digit or an operator is not a count:
    // "2^1 cells" and "21 steps" are fine, "1 cells" and "1 steps" are not.
    const NOT_A_COUNT = '(?<![\\d^×*/.\\u2212-])';
    const PLURAL_AFTER_ONE = new RegExp(NOT_A_COUNT + '1\\s+(are|were|die|live neighbours|neighbours|steps|hours|cells|minutes|times|rounds|periods|marbles|people|sectors|tickets|flips|rolls|games|doors|cards|ways|outcomes|points|years|days|seconds|draws|heads|tails)\\b', 'i');
    const SINGULAR_VERB = new RegExp(NOT_A_COUNT + '(\\d+)\\s+(is born|dies)\\b', 'gi');
    const SINGULAR_NOUN = new RegExp(NOT_A_COUNT + '([02-9]\\d*|1\\d+)\\s+(step|hour|minute|round|period|marble|neighbour|sector|ticket|flip|roll|game|door|card|way|outcome|year|day|second|person)\\b', 'i');
    function check(text, label, generated) {
      if (generated === false) pageLines++; else texts++;
      // "2^1 cells" arrives as "2^ 1 cells" once tags become spaces
      text = String(text).replace(/([\^×÷])\s+(\d)/g, '$1$2');
      let m = PLURAL_AFTER_ONE.exec(text);
      if (m) { bad.push(label + ': "1 ' + m[1] + '"'); return; }
      SINGULAR_VERB.lastIndex = 0;
      while ((m = SINGULAR_VERB.exec(text)) !== null) {
        if (m[1] !== '1') { bad.push(label + ': "' + m[1] + ' ' + m[2] + '"'); return; }
      }
      m = SINGULAR_NOUN.exec(text);
      if (m) bad.push(label + ': "' + m[1] + ' ' + m[2] + '"');
    }
    for (const mc of modChecks) {
      const mod = MP.registry[mc.id];
      if (!mod) continue;
      const gens = mod.exercises.map(function (e) { return [e.gen, mc.id + '/' + e.id]; })
        .concat(mod.placementGens.map(function (g, i) { return [g, mc.id + '/placement ' + i]; }));
      gens.forEach(function (pair) {
        for (let s = 1; s <= 200; s++) {
          const prob = pair[0](MP.rng(s));
          if (!prob) continue;
          check(stripTags(prob.prompt), pair[1] + ' prompt');
          check(stripTags(prob.solution), pair[1] + ' solution');
        }
      });
    }
    // On a page a number and its noun must agree inside one block: the
    // tags that open or close a block end the line (so "…10</button>
    // <button>Flip…" is never read as "10 Flip"), inline tags become spaces
    // (so "<span class="num">1</span> are born" is still read as "1 are born").
    const BLOCK_TAG = /<\/?(?:button|p|li|td|th|tr|div|dd|dt|label|summary|h[1-6]|figcaption|blockquote|section|article|main|header|footer|nav|title|option|a)\b[^>]*>/gi;
    for (const f of (ctx && ctx.htmlFiles) || []) {
      pages++;
      const lines = f.content
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(BLOCK_TAG, '\n')
        .split('\n');
      lines.forEach(function (line) {
        const text = line.replace(/<[^>]*>/g, ' ');
        check(text, f.rel + ' "' + text.replace(/\s+/g, ' ').trim().slice(0, 60) + '"', false);
      });
    }
    report('grammar · verbs and nouns agree with their numbers (' + texts + ' generated texts, ' + pageLines + ' text lines on ' + pages + ' pages)', bad.length === 0,
      bad.length === 0 ? 'no "1 die", "1 are born", "2 dies", "3 is born", "1 live neighbours" anywhere' : bad.slice(0, 4).join('; '));
  }

  /* ============================================================
     MODULE 07 — the six known traps, one rule each. Every rule has the
     same three teeth: an exact computation (enumeration or rational
     arithmetic), a simulation run by the checker's own code AND by the
     page's, and a wording lock on the page and the generated problems.
     ============================================================ */
  const page07 = ((ctx && ctx.htmlFiles) || []).find(function (f) { return f.rel === '07-probability.html'; });
  const mod07 = MP.registry['07'];
  const pageText = function (html) {
    return stripTags(String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')).replace(/\s+/g, ' ');
  };
  // Every data-calc expression in a fragment with its value; a fraction
  // string such as frac(2, 3) → "2/3" is read as the number it names.
  const calcValues = function (html) {
    const out = [];
    const re = /data-calc="([^"]+)"/g;
    let m;
    while ((m = re.exec(String(html))) !== null) {
      let raw, v;
      try { raw = MP.evalCalc(m[1]); v = raw; } catch (e) { raw = NaN; v = NaN; }
      if (typeof v === 'string') {
        const f = /^[\u2212-]?\d+\/\d+$/.test(v) ? v.replace('\u2212', '-').split('/') : null;
        v = f ? Number(f[0]) / Number(f[1]) : NaN;
      }
      out.push({ expr: m[1], value: typeof v === 'number' ? v : NaN, raw: raw });
    }
    return out;
  };
  const near = function (a, b) { return typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)); };
  // A fragment as a reader sees it once the computed spans are filled in:
  // every data-calc span replaced by the value it prints.
  const renderedText = function (html) {
    return String(html).replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g, function (m, expr) {
      let v;
      try { v = MP.evalCalc(expr); } catch (e) { v = '?'; }
      return ' ' + (typeof v === 'number' ? MP.fmt(v, 3) : String(v)) + ' ';
    }).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const M7 = function (kind) { return mod07 && mod07.exercises.find(function (e) { return e.id === kind; }); };
  // every generator of module 07 as [fn, label] — practice, then placement
  const gens07 = function () {
    const out = [];
    if (mod07) {
      mod07.exercises.forEach(function (e) { out.push([e.gen, e.id]); });
      mod07.placementGens.forEach(function (g, i) { out.push([g, 'placement ' + (i + 1)]); });
    }
    return out;
  };
  const MISSING07 = page07 ? [] : ['07-probability.html is missing'];

  /* ---- EVG. Scratch cards are priced like real ones. (The first version of
          ev-game dealt cards that cost more than they paid, and more cards
          were generous than losing.) Over 200 cards: the prize always
          exceeds the price, no card is exactly fair, most cards lose money
          for the buyer — a payout below the price, where real tickets sit —
          a few generous ones remain as contrast, and each solution
          describes its own card's sign. The lab's opening game must be a
          losing one too. ---- */
  {
    const bad = MISSING07.slice();
    const item = M7('ev-game');
    let cards = 0, losing = 0, generous = 0, lo = Infinity, hi = 0, labReturn = NaN;
    if (!item) bad.push('module 07 has no ev-game exercise');
    else {
      for (let s = 1; s <= 200; s++) {
        const p = item.gen(MP.rng(s));
        if (!p) { bad.push('card ' + s + ': the generator returned nothing'); break; }
        cards++;
        const q = p.params;
        const ev = (q.prize * q.k - q.cost * q.of) / q.of;      // expected value per card, in integer arithmetic
        const payout = (q.prize * q.k) / (q.cost * q.of);        // what the card returns per dollar of price
        const sol = stripTags(p.solution);
        if (!(q.prize > q.cost)) bad.push('card ' + s + ': the prize ' + q.prize + ' does not exceed the price ' + q.cost);
        if (Math.abs(p.answer - ev) > 1e-9) bad.push('card ' + s + ': graded ' + p.answer + ', expected value is ' + ev);
        if (ev === 0) bad.push('card ' + s + ': exactly fair — neither losing nor generous');
        if (ev < 0) {
          losing++;
          lo = Math.min(lo, payout); hi = Math.max(hi, payout);
          if (!(payout >= 0.4 && payout < 1)) bad.push('losing card ' + s + ' returns ' + MP.fmt(payout, 4) + ' of its price');
          if (!/returns less than it costs/.test(sol) || /returns more than it costs/.test(sol)) bad.push('losing card ' + s + ': the solution does not say the card returns less than it costs');
        } else if (ev > 0) {
          generous++;
          if (!(payout > 1 && payout <= 4)) bad.push('generous card ' + s + ' returns ' + MP.fmt(payout, 4) + ' of its price');
          if (!/returns more than it costs/.test(sol) || /returns less than it costs/.test(sol)) bad.push('generous card ' + s + ': the solution does not say the card returns more than it costs');
        }
      }
      if (cards && losing / cards < 0.65) bad.push('only ' + losing + ' of ' + cards + ' cards lose money for the buyer');
      if (generous / cards < 0.1) bad.push('only ' + generous + ' of ' + cards + ' cards are generous');
    }
    if (page07) {
      const num = function (re) { const m = re.exec(page07.content); return m ? Number(m[1]) : NaN; };
      const prize = num(/<input[^>]*id="lab-payoff-prize"[^>]*value="(\d+)"/);
      const cost = num(/<input[^>]*id="lab-payoff-cost"[^>]*value="(\d+)"/);
      const oneIn = num(/data-onein="(\d+)"[^>]*aria-pressed="true"/);
      if (![prize, cost, oneIn].every(function (v) { return v > 0; })) bad.push('the lab default game (prize, price, chance) is not tagged on the page');
      else {
        labReturn = prize / oneIn / cost;
        if (!(prize > cost && labReturn >= 0.4 && labReturn < 1)) bad.push('the lab opens on a game that returns ' + MP.fmt(labReturn, 4) + ' of the ticket price — not a losing game');
      }
    }
    report('grading · ev-game: the prize always exceeds the price, and most cards lose money for the buyer (' + cards + ' cards)', bad.length === 0,
      bad.length === 0
        ? losing + ' of ' + cards + ' cards lose money (returning ' + MP.fmt(100 * lo, 3) + '–' + MP.fmt(100 * hi, 3) + '% of the price), ' + generous + ' are generous; no prize at or below its price, none exactly fair; the lab opens on a game returning ' + MP.fmt(100 * labReturn, 3) + '% of the price'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- (1) MO. Monty Hall. Switching wins two games in three ONLY when
          the host knows where the car is and always opens a goat door.
          The sample spaces are enumerated exactly (9 car/pick pairs; 18
          equally likely cases once a guessing host is admitted), then both
          hosts are played two ways — the checker's own games and the page's
          simulator — and the page must state the assumption next to the
          numbers it prints. ---- */
  {
    const bad = MISSING07.slice();
    // exact: the nine equally likely (car, pick) pairs, knowing host
    let switchWins = 0, stayWins = 0;
    for (let car = 0; car < 3; car++) for (let pick = 0; pick < 3; pick++) { if (car !== pick) switchWins++; else stayWins++; }
    if (switchWins !== 6 || stayWins !== 3) bad.push('exact: a knowing host gives ' + switchWins + ' switch wins and ' + stayWins + ' stay wins, not 6 and 3');
    // exact: a guessing host — of 18 equally likely (car, pick, door opened)
    // cases, 6 show the car; of the other 12, switching wins 6
    let shown = 0, guessSwitch = 0, guessStay = 0;
    for (let car = 0; car < 3; car++) for (let pick = 0; pick < 3; pick++) for (let host = 0; host < 3; host++) {
      if (host === pick) continue;
      if (host === car) { shown++; continue; }
      if (car !== pick) guessSwitch++; else guessStay++;
    }
    if (shown !== 6 || guessSwitch !== 6 || guessStay !== 6) bad.push('exact: a guessing host shows the car in ' + shown + ' of 18 cases and splits the rest ' + guessSwitch + ':' + guessStay + ', not 6 and 6:6');
    const GAMES = 150000, TOL = 0.005;
    const blank = function () { return { games: 0, switchWins: 0, stayWins: 0, hostCars: 0 }; };
    // the checker's own games: car and pick uniform; a knowing host never
    // touches the car, a guessing host picks either other door at random
    const ownMonty = function (games, knowing, rnd, t) {
      for (let g = 0; g < games; g++) {
        const car = Math.floor(rnd() * 3), pick = Math.floor(rnd() * 3);
        const others = [0, 1, 2].filter(function (d) { return d !== pick; });
        const host = knowing && car !== pick ? others.find(function (d) { return d !== car; }) : others[Math.floor(rnd() * 2)];
        if (host === car) { t.hostCars++; continue; }
        if (car !== pick) t.switchWins++; else t.stayWins++;
        t.games++;
      }
      return t;
    };
    const share = function (a, b) { return b ? a / b : NaN; };
    const judge = function (label, t, knowing, tried) {
      if (t.games + t.hostCars !== tried) bad.push(label + ': played ' + (t.games + t.hostCars) + ' of ' + tried + ' games');
      if (knowing) {
        if (t.hostCars !== 0) bad.push(label + ': a knowing host revealed the car ' + t.hostCars + ' times');
        if (Math.abs(share(t.switchWins, t.games) - 2 / 3) > TOL) bad.push(label + ': knowing host, switching wins ' + share(t.switchWins, t.games).toFixed(4) + ', not 2/3');
        if (Math.abs(share(t.stayWins, t.games) - 1 / 3) > TOL) bad.push(label + ': knowing host, staying wins ' + share(t.stayWins, t.games).toFixed(4) + ', not 1/3');
      } else {
        if (Math.abs(share(t.hostCars, tried) - 1 / 3) > TOL) bad.push(label + ': a guessing host reveals the car in ' + share(t.hostCars, tried).toFixed(4) + ' of games, not 1/3');
        if (Math.abs(share(t.switchWins, t.games) - 1 / 2) > TOL) bad.push(label + ': guessing host, switching wins ' + share(t.switchWins, t.games).toFixed(4) + ', not 1/2');
        if (Math.abs(share(t.stayWins, t.games) - 1 / 2) > TOL) bad.push(label + ': guessing host, staying wins ' + share(t.stayWins, t.games).toFixed(4) + ', not 1/2');
      }
    };
    const ownK = ownMonty(GAMES, true, lcg(71001), blank());
    const ownG = ownMonty(GAMES, false, lcg(71002), blank());
    judge('checker simulation', ownK, true, GAMES);
    judge('checker simulation', ownG, false, GAMES);
    let pageK = blank(), pageG = blank();
    if (!mod07 || !mod07.sim || typeof mod07.sim.monty !== 'function') bad.push('module 07 registers no Monty Hall simulation (sim.monty) for the lab');
    else {
      pageK = mod07.sim.monty(GAMES, true, MP.rng(7101), blank());
      pageG = mod07.sim.monty(GAMES, false, MP.rng(7102), blank());
      judge('the page\'s simulator', pageK, true, GAMES);
      judge('the page\'s simulator', pageG, false, GAMES);
    }
    // the lab's play buttons also carry data-monty="100" — the prose block has its own tag
    const block = page07 ? elementsWith(page07.content, 'data-monty-block')[0] : null;
    if (page07 && !block) bad.push('07-probability.html has no Monty Hall block tagged data-monty-block');
    if (block) {
      // the block as a reader sees it once the computed spans are filled in
      const text = renderedText(block.html);
      const claims = [
        [/host[^.]*knows where the car is/i, 'the host knows where the car is'],
        [/always opens[^.]*goat/i, 'the host always opens a goat door'],
        [/first pick was right[^.]*?\b1\/3\b/i, 'the first pick being right is tied to 1/3'],
        [/switching wins[^.]*?\b2\/3\b/i, 'switching is tied to 2/3'],
        [/staying[^.]*?\b1\/3\b|\b1\/3\b[^.]*?staying/i, 'staying is tied to 1/3'],
        [/even choice[^.]*?\b1\/2\b/i, 'the even choice against a guessing host is tied to 1/2']
      ];
      claims.forEach(function (pair) { if (!pair[0].test(text)) bad.push('the Monty Hall text does not say ' + pair[1] + ' — it reads "' + text.slice(0, 160) + '…"'); });
      const vals = calcValues(block.html).map(function (c) { return c.value; });
      [[1 / 3, '1/3'], [2 / 3, '2/3'], [1 / 2, '1/2']].forEach(function (pair) {
        if (!vals.some(function (v) { return near(v, pair[0]); })) bad.push('the Monty Hall block does not print ' + pair[1] + ' from a data-calc expression');
      });
    }
    const pct = function (a, b) { return (100 * a / b).toFixed(2) + '%'; };
    report('simulation · (1) Monty Hall: knowing host → switching wins 2/3; guessing host → 1/2 (' + GAMES + ' games per host, checker and page)',
      bad.length === 0,
      bad.length === 0
        ? 'page simulator — knowing host: switch ' + pct(pageK.switchWins, pageK.games) + ', stay ' + pct(pageK.stayWins, pageK.games) +
          '; guessing host: switch ' + pct(pageG.switchWins, pageG.games) + ', stay ' + pct(pageG.stayWins, pageG.games) + ' once a goat appeared (' + pct(pageG.hostCars, GAMES) + ' of games showed the car)' +
          '; exact 6:3 and 6:6 of 18; the page says the host knows where the car is and always opens a goat door'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- (2) BD. The birthday problem. 23 people → 50.7%, and that rests
          on an assumption: 365 equally likely days and no leap day. The
          exact rational product is compared with evalCalc's birthday(n),
          with every birthday(n) the page prints, and with 200 generated
          problems; the page must state the assumption in the same block. ---- */
  {
    const bad = MISSING07.slice();
    const exact23 = ratNum(birthdayExact(23)) * 100;
    if (Number(exact23.toPrecision(3)) !== 50.7) bad.push('the exact chance for 23 people is ' + exact23 + '%, which does not round to 50.7');
    let compared = 0;
    for (let n = 1; n <= 150; n++) {
      compared++;
      if (Math.abs(MP.evalCalc('birthday(' + n + ')') - ratNum(birthdayExact(n))) > 1e-12) { bad.push('birthday(' + n + ') is not the exact product'); break; }
    }
    const block = page07 ? elementsWith(page07.content, 'data-birthday')[0] : null;
    if (page07 && !block) bad.push('07-probability.html has no birthday block tagged data-birthday');
    if (block) {
      const people = Number(attrOf(block.attrs, 'data-birthday'));
      const chance = ratNum(birthdayExact(people)) * 100;
      if (people !== 23) bad.push('the birthday block is about ' + people + ' people, not 23');
      if (!/\b365\b/.test(block.text)) bad.push('the birthday text does not say 365 days');
      if (!/equally likely/i.test(block.text)) bad.push('the birthday text does not say the days are equally likely');
      if (!/leap/i.test(block.text)) bad.push('the birthday text does not mention leap years');
      if (!calcValues(block.html).some(function (c) { return near(c.value, chance); })) bad.push('the birthday block does not print ' + Number(chance.toPrecision(4)) + '% from a data-calc expression');
    }
    // every birthday(n) the page prints, the deeper box's table included
    let printed = 0;
    if (page07) calcValues(page07.content).forEach(function (c) {
      const m = /^(100\s*\*\s*)?birthday\((\d+)\)$/.exec(c.expr.replace(/\s+/g, ''));
      if (!m) return;
      printed++;
      const base = ratNum(birthdayExact(Number(m[2]))) * (m[1] ? 100 : 1);
      if (Math.abs(c.value - base) > 1e-9 * Math.max(1, base)) bad.push('"' + c.expr + '" prints ' + c.value + ', not the exact birthday chance ' + base);
    });
    let generated = 0;
    const item = M7('prob-birthday');
    if (!item) bad.push('module 07 has no prob-birthday exercise');
    else {
      for (let s = 1; s <= 200; s++) {
        const p = item.gen(MP.rng(s));
        const k = p.params.people;
        // mine: someone shares YOUR birthday, 1 − (364/365)^k;
        // distinct: NO two share — the complement of the classic product
        const exact = p.params.family === 'mine'
          ? ratNum(ratSub(rat(1n), ratPow(rat(364n, 365n), k)))
          : ratNum(ratSub(rat(1n), birthdayExact(k)));
        if (Math.abs(p.answer - exact) > 1e-12) { bad.push('prob-birthday seed ' + s + ': answer ' + p.answer + ' is not the exact ' + exact); break; }
        const text = stripTags(p.prompt);
        if (!/365 days with equal probability/.test(text) || !/leap/.test(text)) { bad.push('prob-birthday seed ' + s + ': the prompt does not state the assumption'); break; }
        generated++;
      }
    }
    report('recompute · (2) birthday problem: 23 people → ' + Number(exact23.toPrecision(3)) + '% on 365 equally likely days, no leap day (' + compared + ' sizes vs exact product, ' + printed + ' printed, ' + generated + ' generated)',
      bad.length === 0,
      bad.length === 0 ? 'birthday(n) = 1 − ∏(365 − d)/365 exactly for n = 1…150; the page prints the computed chance and states the assumption; all 200 exercise answers and prompts checked' : bad.slice(0, 3).join('; '));
  }

  /* ---- (3) LL. The law of large numbers. The SHARE of heads converges
          to 1/2; the gap between heads and tails does not shrink — on
          average it grows like √(2n/π). Both coins are run, the checker's
          own and the page's, at 100, 2 000, 10 000 and 20 000 flips; the
          number the page prints for that growth must match; and nothing on
          the page or in the generated texts may talk like the gambler's
          fallacy. ---- */
  {
    const bad = MISSING07.slice();
    const MARKS = [100, 2000, 10000, 20000], RUNS = 400, TOP = MARKS[MARKS.length - 1];
    const typical = function (n) { return Math.sqrt(2 * n / Math.PI); };
    // mean |heads − tails| and mean |share of heads − 1/2| at each mark
    const study = function (oneRun) {
      const gap = MARKS.map(function () { return 0; }), dev = MARKS.map(function () { return 0; });
      for (let r = 0; r < RUNS; r++) {
        const run = oneRun(r);
        MARKS.forEach(function (mk, i) { gap[i] += Math.abs(run.gap[mk]); dev[i] += Math.abs(run.prop[mk] - 0.5); });
      }
      return { gap: gap.map(function (v) { return v / RUNS; }), dev: dev.map(function (v) { return v / RUNS; }) };
    };
    const judge = function (label, s) {
      for (let i = 1; i < MARKS.length; i++) {
        if (!(s.gap[i] > s.gap[i - 1])) bad.push(label + ': the mean |heads − tails| does not grow from ' + MARKS[i - 1] + ' to ' + MARKS[i] + ' flips (' + s.gap[i - 1].toFixed(2) + ' → ' + s.gap[i].toFixed(2) + ')');
        if (!(s.dev[i] < s.dev[i - 1])) bad.push(label + ': the mean |share − 1/2| does not shrink from ' + MARKS[i - 1] + ' to ' + MARKS[i] + ' flips');
      }
      MARKS.forEach(function (mk, i) {
        if (Math.abs(s.gap[i] / typical(mk) - 1) > 0.15) bad.push(label + ': the mean gap at ' + mk + ' flips is ' + s.gap[i].toFixed(1) + ', not close to √(2n/π) = ' + typical(mk).toFixed(1));
      });
    };
    const ownRnd = lcg(73001);
    const own = study(function () {
      const g = new Float64Array(TOP + 1), p = new Float64Array(TOP + 1);
      let heads = 0;
      for (let i = 1; i <= TOP; i++) { if (ownRnd() < 0.5) heads++; g[i] = 2 * heads - i; p[i] = heads / i; }
      return { gap: g, prop: p };
    });
    judge('checker coin', own);
    let page = null;
    if (!mod07 || !mod07.sim || typeof mod07.sim.coin !== 'function' || typeof mod07.sim.newCoin !== 'function') bad.push('module 07 registers no coin simulation (sim.coin, sim.newCoin) for the lab');
    else {
      page = study(function (r) { return mod07.sim.coin(TOP, MP.rng(7301 + r), mod07.sim.newCoin()); });
      judge('the page\'s coin', page);
    }
    // Every number the page prints as the typical size of the gap is tagged
    // with the flip count it is claimed for (data-gap-typical="n"). Each must
    // be √(2n/π) computed for that n, for an n simulated here — and both
    // simulations must land on it. A wrong formula cannot hide: a square root
    // printed anywhere on this page must be one of the tagged claims.
    let printed = 0;
    const tagged = page07 ? elementsWith(page07.content, 'data-gap-typical') : [];
    const taggedExprs = tagged.map(function (el) { return (/data-calc="([^"]*)"/.exec(el.attrs) || [])[1] || ''; });
    tagged.forEach(function (el) {
      printed++;
      const n = Number(el.value);
      const cm = /data-calc="([^"]*)"/.exec(el.attrs);
      const i = MARKS.indexOf(n);
      if (!cm) { bad.push('an element tagged data-gap-typical prints nothing from a data-calc expression'); return; }
      if (i < 0) { bad.push('the typical gap is claimed for n = ' + n + ', a flip count this rule does not simulate'); return; }
      if (!/^sqrt\(2\*n\/pi\)$/.test(cm[1].replace(/\s+/g, '').replace(String(n), 'n')) || Math.abs(MP.evalCalc(cm[1]) - typical(n)) > 1e-9) {
        bad.push('the typical gap at ' + n + ' flips is printed as "' + cm[1] + '" = ' + MP.fmt(MP.evalCalc(cm[1]), 4) + ', not √(2n/π) = ' + typical(n).toFixed(1));
        return;
      }
      [[own, 'checker coin'], [page, 'the page\'s coin']].forEach(function (pair) {
        if (pair[0] && Math.abs(pair[0].gap[i] / typical(n) - 1) > 0.15) bad.push(pair[1] + ': the simulated mean gap at ' + n + ' flips is ' + pair[0].gap[i].toFixed(1) + ', not the printed ' + typical(n).toFixed(1));
      });
    });
    if (page07) calcValues(page07.content).forEach(function (c) {
      if (/sqrt\(/.test(c.expr) && taggedExprs.indexOf(c.expr) < 0) bad.push('the page prints "' + c.expr + '": a square root on this page can only be a tagged typical-gap claim, √(2n/π)');
    });
    if (page07 && printed === 0) bad.push('the page never prints √(2n/π), the typical size of the gap');
    // the gambler's fallacy, sentence by sentence — a sentence may use these
    // phrases only when it names the fallacy it is warning about
    const FALLACY = /\b(?:even|evens|evened|evening|balance|balances|balanced)\s+out\b|\boverdue\b|\b(?:is|are|was|were|be|become|becomes|feel|feels|seem|seems)\s+due\b|\bcatch(?:es|ing)?\s+up\b|\bmake(?:s)?\s+up\s+for\b|\bmore\s+likely\s+(?:after|because|following|now|since)\b|\bcorrects?\s+(?:itself|the\s+(?:run|streak|imbalance|balance))\b/i;
    let sentences = 0;
    const sweep = function (text, label) {
      String(text).split(/(?<=[.!?])\s+/).forEach(function (sentence) {
        sentences++;
        if (FALLACY.test(sentence) && !/fallacy/i.test(sentence)) bad.push(label + ': reads like the gambler\'s fallacy — "' + sentence.trim().slice(0, 90) + '"');
      });
    };
    if (page07) {
      const text = pageText(page07.content);
      sweep(text, '07-probability.html');
      if (!/no memory/i.test(text)) bad.push('the page never says a coin has no memory');
      if (!/gambler['\u2019]s fallacy/i.test(text)) bad.push('the page never names the gambler\'s fallacy');
    }
    gens07().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p) continue;
        sweep(stripTags(p.prompt), pair[1] + ' prompt');
        sweep(stripTags(p.solution), pair[1] + ' solution');
      }
    });
    const g = page ? page.gap.map(function (v) { return v.toFixed(1); }).join(' → ') : '—';
    const d = page ? page.dev.map(function (v) { return (100 * v).toFixed(2) + '%'; }).join(' → ') : '—';
    report('simulation · (3) law of large numbers: the share of heads → 1/2 while |heads − tails| keeps growing (' + RUNS + ' runs × ' + TOP + ' flips, checker and page coins; ' + sentences + ' sentences swept)',
      bad.length === 0,
      bad.length === 0
        ? 'mean |heads − tails| after ' + MARKS.join(' / ') + ' flips: ' + g + ' (≈ √(2n/π)); mean |share − 1/2|: ' + d +
          '; no sentence says streaks even out — the coin has no memory, and the page names the gambler\'s fallacy'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- (4) BR. Base rates. In a medical-test problem every number must
          follow from the stated prevalence, sensitivity and specificity.
          The page's worked block (tagged with those three and its
          population) is rebuilt here as an exact BigInt frequency table;
          each number it prints must be a count or share from that table and
          the only digits typed by hand are the stated rates themselves. The
          200 generated problems are rebuilt the same way, solution included. ---- */
  {
    const bad = MISSING07.slice();
    // exact natural frequencies per N people, from the three stated rates
    const table = function (P, S, C, N) {
      const sick = ratDiv(rat(BigInt(N)), rat(BigInt(P)));
      const healthy = ratSub(rat(BigInt(N)), sick);
      const tp = ratMul(sick, rat(BigInt(S), 100n));
      const fp = ratMul(healthy, rat(BigInt(100 - C), 100n));
      const fn = ratSub(sick, tp), tn = ratSub(healthy, fp);
      const pos = ratAdd(tp, fp), neg = ratAdd(fn, tn);
      return { sick: sick, healthy: healthy, tp: tp, fp: fp, fn: fn, tn: tn, pos: pos, neg: neg, ppv: ratDiv(tp, pos), fpr: ratDiv(fp, pos) };
    };
    const block = page07 ? elementsWith(page07.content, 'data-base-rates')[0] : null;
    if (page07 && !block) bad.push('07-probability.html has no base-rate block tagged data-base-rates');
    let pageNumbers = 0;
    if (block) {
      const P = Number(attrOf(block.attrs, 'data-prevalence')), S = Number(attrOf(block.attrs, 'data-sensitivity'));
      const C = Number(attrOf(block.attrs, 'data-specificity')), N = Number(attrOf(block.attrs, 'data-population'));
      const t = [P, S, C, N].every(function (v) { return Number.isInteger(v) && v > 0; }) ? table(P, S, C, N) : null;
      if (!t) bad.push('the base-rate block must tag the prevalence, sensitivity, specificity and population it states');
      else {
        ['sick', 'healthy', 'tp', 'fp', 'fn', 'tn', 'pos', 'neg'].forEach(function (k) { if (t[k].d !== 1n) bad.push('per ' + N + ' people the ' + k + ' count is not a whole number, so the table cannot be counted out'); });
        const pct = function (r) { return ratMul(r, rat(100n)); };
        const of = function (a, b) { return ratDiv(a, b); };
        const whole = rat(BigInt(N));
        const allowed = [
          rat(1n), rat(BigInt(P)), rat(BigInt(S)), rat(BigInt(C)), whole, rat(100n), rat(BigInt(100 - S)), rat(BigInt(100 - C)), of(rat(1n), rat(BigInt(P))),
          t.sick, t.healthy, t.tp, t.fp, t.fn, t.tn, t.pos, t.neg,
          pct(of(t.sick, whole)), pct(of(t.healthy, whole)), pct(of(t.pos, whole)), pct(of(t.neg, whole)),
          pct(t.ppv), pct(t.fpr), pct(of(t.tp, t.sick)), pct(of(t.fn, t.sick)), pct(of(t.fp, t.healthy)), pct(of(t.tn, t.healthy))
        ].map(ratNum);
        const values = calcValues(block.html);
        // (a) every computed number in the block is one of those quantities
        values.forEach(function (c) {
          pageNumbers++;
          if (!allowed.some(function (v) { return near(c.value, v); })) bad.push('the base-rate block prints "' + c.expr + '" = ' + MP.fmt(c.value) + ', which does not follow from the stated rates');
        });
        // (b) it prints the counts the argument needs, all computed
        [t.tp, t.fp, t.pos, pct(t.ppv)].map(ratNum).forEach(function (v) {
          if (!values.some(function (c) { return near(c.value, v); })) bad.push('the base-rate block does not print ' + MP.fmt(v) + ' from a data-calc expression');
        });
        // (c) nothing else is typed by hand: outside the computed spans the
        //     only digits are the stated rates and the population
        let rest = block.html;
        elementsWith(block.html, 'data-calc').forEach(function (c) { rest = rest.replace(c.source, ' '); });
        const typed = new Set((rest.match(/\d+/g) || []).map(Number));
        typed.forEach(function (v) {
          if ([1, P, S, C, N].indexOf(v) < 0) bad.push('the base-rate block types ' + v + ' by hand; it is not one of the stated rates');
        });
      }
    }
    let generated = 0;
    const item = M7('prob-base-rate');
    if (!item) bad.push('module 07 has no prob-base-rate exercise');
    else {
      const has = function (text, v) {
        return new RegExp('(^|[^0-9.])' + String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])').test(text);
      };
      for (let s = 1; s <= 200; s++) {
        const p = item.gen(MP.rng(s));
        const q = p.params, t = table(q.prevalence, q.sensitivity, q.specificity, q.pop);
        const want = q.variant === 'fp' ? t.fpr : t.ppv;
        const share = ratNum(want), pctShare = 100 * share;
        const prompt = stripTags(p.prompt), sol = stripTags(p.solution);
        const trouble = [];
        if (Math.abs(p.answer - share) > 1e-12) trouble.push('the answer ' + p.answer + ' is not the exact share ' + share);
        if (p.percent !== true) trouble.push('asks for a percentage but is not flagged percent');
        [q.prevalence, q.sensitivity, q.specificity].forEach(function (v) { if (!has(prompt, v)) trouble.push('the prompt does not state ' + v); });
        [ratNum(t.tp), ratNum(t.fp), ratNum(t.pos), Number(want.n)].forEach(function (v) { if (!has(sol, v)) trouble.push('the solution does not print ' + v); });
        // every number the solution shows follows from the three rates (to
        // the 3 or 4 significant digits it prints them at)
        const ok = [q.pop, q.prevalence, q.sensitivity, q.specificity, 100, 100 - q.specificity,
          ratNum(t.sick), ratNum(t.healthy), ratNum(t.tp), ratNum(t.fp), ratNum(t.fn), ratNum(t.tn), ratNum(t.pos), ratNum(t.neg),
          share, pctShare, Number(share.toPrecision(3)), Number(share.toPrecision(4)), Number(pctShare.toPrecision(3)), Number(pctShare.toPrecision(4)), Number(want.n), Number(want.d)];
        const stray = (sol.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter(function (v) {
          return !ok.some(function (w) { return Math.abs(v - w) <= 1e-12 * Math.max(1, Math.abs(w)); });
        });
        if (stray.length) trouble.push('the solution prints ' + stray.join(', ') + ', which do not follow from the stated rates');
        if (trouble.length) { bad.push('prob-base-rate seed ' + s + ': ' + trouble.join('; ')); break; }
        generated++;
      }
    }
    report('recompute · (4) base rates: every number follows from prevalence, sensitivity and specificity (' + pageNumbers + ' numbers in the page\'s worked block, ' + generated + ' generated problems)',
      bad.length === 0,
      bad.length === 0 ? 'the page\'s block is an exact frequency table — true positives, false positives, all positives and the share computed, nothing typed by hand but the stated rates; all 200 exercise answers, prompts and solutions rebuilt' : bad.slice(0, 3).join('; '));
  }

  /* ---- (5) EVW. Expected value is a long-run average, not what happens
          to one person. Wherever the words "expected value" or "EV" appear
          — in any block of the page, in any statement of the lab's script,
          in any tag, prompt or solution a generator produces — the same
          block must say "long run". ---- */
  {
    const bad = MISSING07.slice();
    // lowercase "ev" is a variable name in the lab script, so the
    // abbreviation is matched as written: capitals only
    const EV = /[Ee]xpected value|\bEV\b/, LONG = /long.run/i;
    let blocks = 0;
    const look = function (text, label) {
      text = String(text);
      if (!EV.test(text)) return false;
      blocks++;
      if (!LONG.test(text)) bad.push(label + ' mentions expected value without saying it is a long-run average: "' + stripTags(text).replace(/\s+/g, ' ').trim().slice(0, 80) + '"');
      return true;
    };
    let pageBlocks = 0, statements = 0, texts = 0, pageMentions = 0;
    if (page07) {
      // the module's own name (h1, title, header) is the one place the
      // phrase stands alone; every other block must carry the qualifier
      const main = /<main\b[\s\S]*<\/main>/.exec(page07.content);
      const body = (main ? main[0] : page07.content).replace(/<h1\b[\s\S]*?<\/h1>/, ' ');
      const re = /<(p|summary|h2|h3|h4|li|tr|blockquote|figcaption|dt|dd|label|button|td|th)\b[^>]*>([\s\S]*?)<\/\1>|<(span|div)\b[^>]*class="[^"]*\b(?:mix-k|ctl-label)\b[^"]*"[^>]*>([\s\S]*?)<\/\3>/g;
      let m;
      while ((m = re.exec(body)) !== null) {
        pageBlocks++;
        if (look(m[2] !== undefined ? m[2] : m[4], '07-probability.html')) pageMentions++;
      }
      if (pageMentions === 0) bad.push('the page never explains expected value');
    }
    // lab's own strings: canvas labels and readouts, statement by statement
    if (mod07) {
      const src = ctx.fs.readFileSync(ctx.ROOT + '/assets/js/m07.js', 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ')
        .replace(/'Probability & expected value'/g, "''"); // the registry title — the module's name
      src.split(';').forEach(function (st) {
        statements++;
        if (!EV.test(st)) return;
        if (!LONG.test(st)) bad.push('m07.js statement mentions expected value without "long run": "' + st.replace(/\s+/g, ' ').trim().slice(0, 90) + '"');
      });
    }
    gens07().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p) continue;
        [p.tag, p.prompt, p.solution].forEach(function (t, i) { texts++; look(t, pair[1] + ' ' + ['tag', 'prompt', 'solution'][i]); });
      }
    });
    // Also guard module 08: if "expected value" or "EV" appears there, it must still say "long run"
    const page08Ev = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '08-distributions.html'; });
    if (page08Ev) {
      const main8 = /<main\b[\s\S]*<\/main>/.exec(page08Ev.content);
      const body8 = (main8 ? main8[0] : page08Ev.content).replace(/<h1\b[\s\S]*?<\/h1>/, ' ');
      const re8 = /<(p|summary|h2|h3|h4|li|tr|blockquote|figcaption|dt|dd|label|button|td|th)\b[^>]*>([\s\S]*?)<\/\1>|<(span|div)\b[^>]*class="[^"]*\b(?:mix-k|ctl-label)\b[^"]*"[^>]*>([\s\S]*?)<\/\3>/g;
      let m8;
      while ((m8 = re8.exec(body8)) !== null) {
        pageBlocks++;
        if (look(m8[2] !== undefined ? m8[2] : m8[4], '08-distributions.html')) pageMentions++;
      }
    }
    if (MP.registry['08']) {
      const src8 = ctx.fs.readFileSync(ctx.ROOT + '/assets/js/m08.js', 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
      src8.split(';').forEach(function (st) {
        statements++;
        if (!EV.test(st)) return;
        if (!LONG.test(st)) bad.push('m08.js statement mentions expected value without "long run": "' + st.replace(/\s+/g, ' ').trim().slice(0, 90) + '"');
      });
    }
    report('wording · (5) expected value is a long-run average, said wherever it appears (' + pageMentions + ' mentions in ' + pageBlocks + ' page blocks, ' + statements + ' lab statements, ' + texts + ' generated texts)',
      bad.length === 0,
      bad.length === 0 ? 'every block that says "expected value" or "EV" — page, lab script, generated problem — also says "long run"' : bad.slice(0, 3).join('; '));
  }

  /* ---- (6) PG. Probability grading. The engine is run exactly as the
          browser runs it: MP.evalCalc on the typed text, then
          MP.howAccepted — or MP.howAcceptedPercent when the prompt invites
          a percentage. For every generated probability (200 seeds each,
          modules 07 and 08): a correct fraction, a 2-, 3- and 4-significant-
          digit decimal and the equivalent percentage are accepted; a
          neighbouring fraction, a truncated decimal and a 1-digit rounding
          are rejected; a bare percentage number ("16.67" for 1/6) is accepted
          only when the prompt asks for a percentage. ---- */
  const page08 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '08-distributions.html'; }) || null;
  const mod08 = MP.registry['08'] || null;
  const gens08 = function () {
    const out = [];
    if (mod08) {
      mod08.exercises.forEach(function (e) { out.push([e.gen, '08/' + e.id]); });
      mod08.placementGens.forEach(function (g, i) { out.push([g, '08 placement ' + (i + 1)]); });
    }
    return out;
  };
  const MISSING08 = page08 ? [] : ['08-distributions.html is missing'];
  {
    const bad = [];
    const grade = function (p, raw) {
      let u;
      try { u = MP.evalCalc(raw); } catch (e) { return 'error'; }
      return MP.accept(p, u, raw, 1e-9 * Math.max(1, Math.abs(p.answer))) !== '';
    };
    // a decimal with exactly s significant digits, trailing zeros kept
    // ("0.20" is two digits as typed; "0.2" is one)
    const sig = function (x, s) { return x.toPrecision(s); };
    const trunc = function (x, s) { const m = Math.pow(10, s - Math.floor(Math.log10(x)) - 1); return String(Math.floor(x * m) / m); };
    // forms that must pass and must fail for a probability exp = { v, text, num, den }
    const forms = function (exp, percent) {
      const v = exp.v, term = MP.terminatingShort(v);
      const good = [], wrong = [];
      if (exp.text) good.push(exp.text, Number(exp.num) * 2 + '/' + Number(exp.den) * 2);
      if (term) good.push(String(v), String(100 * v) + '%');
      else good.push(sig(v, 2), sig(v, 3), sig(v, 4), sig(100 * v, 2) + '%', sig(100 * v, 3) + '%', sig(100 * v, 4) + '%');
      if (percent) good.push(term ? String(100 * v) : sig(100 * v, 4));
      if (exp.text) wrong.push(Number(exp.num) + '/' + (Number(exp.den) + 1), (Number(exp.num) + 1) + '/' + Number(exp.den));
      // a 1-digit rounding is wrong unless it simply IS the answer (0.4 for 2/5)
      if (Math.abs(Number(sig(v, 1)) - v) > 1e-12 && sig(v, 1) !== sig(v, 2)) wrong.push(sig(v, 1));
      if (Math.abs(Number(trunc(v, 2)) - v) > 1e-12 && trunc(v, 2) !== sig(v, 2)) wrong.push(trunc(v, 2));
      if (!percent) wrong.push(sig(100 * v, 4));
      const plain = function (r) { return !/e[+-]/i.test(r); };
      return {
        good: good.filter(function (r, i, a) { return plain(r) && a.indexOf(r) === i; }),
        wrong: wrong.filter(function (r, i, a) { return plain(r) && a.indexOf(r) === i; })
      };
    };
    let problems = 0, acceptForms = 0, rejectForms = 0;
    gens07().concat(gens08()).forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p) continue;
        const exp = expectedFor(p);
        if (!exp) { bad.push(pair[1] + ': unknown kind "' + p.kind + '"'); break; }
        if (p.prob !== true) {
          // a question that asks for a probability must go through the probability grading
          if (/what is the probability/i.test(stripTags(p.prompt)) && Math.abs(p.answer - Math.round(p.answer)) > 1e-12 && p.answer > 0 && p.answer < 1) bad.push(pair[1] + ' seed ' + s + ': a probability answer that is not flagged prob');
          continue;
        }
        if (!(exp.v > 0 && exp.v < 1)) continue;
        const prompt = stripTags(p.prompt);
        if (p.percent !== true && /percentage/i.test(prompt) && !/percentage is fine too/i.test(prompt)) bad.push(pair[1] + ' seed ' + s + ': invites a percentage but is not flagged percent');
        problems++;
        const f = forms(exp, p.percent === true);
        f.good.forEach(function (raw) { acceptForms++; if (!grade(p, raw)) bad.push(pair[1] + ' seed ' + s + ' (answer ' + MP.fmt(exp.v) + '): rejects "' + raw + '"'); });
        f.wrong.forEach(function (raw) { rejectForms++; if (grade(p, raw)) bad.push(pair[1] + ' seed ' + s + ' (answer ' + MP.fmt(exp.v) + '): accepts "' + raw + '"'); });
      }
    });
    // every question whose answer is itself a percentage, in every module: the sign may be typed or left out, and changes nothing
    let signed = 0;
    Object.keys(MP.registry).forEach(function (mid) {
      const mod = MP.registry[mid];
      mod.exercises.map(function (x) { return [x.gen, mid + '/' + x.id]; }).concat((mod.placementGens || []).map(function (g, i) { return [g, mid + ' placement ' + (i + 1)]; })).forEach(function (pair) {
        for (let s = 1; s <= 100; s++) {
          const p = pair[0](MP.rng(s));
          if (!p || p.unit !== '%' || p.percent || p.check) continue;
          signed++;
          const v = p.answer, right = MP.terminatingShort(v) ? MP.fmt(v) : v.toPrecision(4), off = (1.05 * v).toPrecision(4);
          [right, right + '%', right + ' %'].forEach(function (raw) { acceptForms++; if (!grade(p, raw)) bad.push(pair[1] + ' seed ' + s + ' (answer ' + MP.fmt(v) + '%): rejects "' + raw + '"'); });
          [off, off + '%', (v / 100).toPrecision(4) + '%'].forEach(function (raw) { if (v === 0 && Number(raw.replace('%', '')) === 0) return; rejectForms++; if (grade(p, raw)) bad.push(pair[1] + ' seed ' + s + ' (answer ' + MP.fmt(v) + '%): accepts "' + raw + '"'); });
        }
      });
    });
    if (signed < 300) bad.push('only ' + signed + ' questions answered in % were found');
    if ((((ctx.sources && ctx.sources['assets/js/ui.js']) || ctx.fs.readFileSync(ctx.ROOT + '/assets/js/ui.js', 'utf8')).match(/MP\.accept\(/g) || []).length !== 2) bad.push('ui.js does not grade both its placement check and its exercises by MP.accept');
    // the canonical case: 1/6 as a plain probability and as a percentage
    const plain = { answer: 1 / 6, percent: false }, asked = { answer: 1 / 6, percent: true };
    ['1/6', '0.1667', '0.17', '16.67%', '17%'].forEach(function (raw) {
      if (!grade(plain, raw)) bad.push('1/6 rejects "' + raw + '"');
      if (!grade(asked, raw)) bad.push('1/6 asked as a percentage rejects "' + raw + '"');
    });
    ['1/7', '0.16', '0.2', '1/5', '0.15'].forEach(function (raw) {
      if (grade(plain, raw)) bad.push('1/6 accepts "' + raw + '"');
      if (grade(asked, raw)) bad.push('1/6 asked as a percentage accepts "' + raw + '"');
    });
    if (grade(plain, '16.67')) bad.push('a plain probability prompt accepts "16.67" for 1/6');
    if (!grade(asked, '16.67')) bad.push('a percentage prompt rejects "16.67" for 1/6');
    report('grading · (6) probability answers: fraction, rounded decimal and percentage accepted; near-misses rejected (' + problems + ' generated probabilities, ' + acceptForms + ' forms to accept, ' + rejectForms + ' forms to reject)',
      bad.length === 0,
      bad.length === 0 ? '1/6 accepts 1/6, 0.1667, 0.17, 16.67% and 17%; rejects 1/7, 0.16 and 0.2 — and a bare "16.67" only where the prompt asks for a percentage' : bad.slice(0, 3).join('; '));
  }

  /* ---- FH. Formula hints (modules 08 to 10). A prompt that states the
          rule its question tests turns the exercise into a plug-in. The
          hint is a seeded coin flip carried as params.hint: about half the
          prompts state the formula, the others do not, and the solution
          always shows it. A prompt without the hint must not hand the
          formula over in other words, and a generator that never hints
          must not hand one over at all. ---- */
  {
    const bad = [], notes = [];
    // per exercise kind: what a prompt must not say unless it hints, and
    // what every hint-capable solution must say
    const GIVEAWAY = {
      'dist-empirical': { leak: /answer box accepts|rule is close enough/i, formula: /normcdf\(/i },
      'dist-percentile': { leak: /norminv\(p\)/i, formula: /norminv\(/i },
      'dist-lognormal': { leak: /expression such as/i, formula: /ln\s*\d/ },
      'dist-pareto-mean': { leak: /x\s*_?\s*m\s*×\s*(?:α\s*\/\s*\(α\s*−\s*1\)|p\^\s*\(−1\/α\))/, formula: /x\s*_?\s*m\s*×\s*(?:α\s*\/\s*\(α\s*−\s*1\)|p\^\s*\(−1\/α\))/ },
      'dist-top-share': { leak: /p\^\s*\(1\s*−\s*1\/α\)/, formula: /p\^\s*\(1\s*−\s*1\/α\)/ },
      'dist-mean-growth': { leak: /grows like n\^\s*\(/, formula: /n\^\s*\(1\/α\s*−\s*1\)/ },
      // module 09
      'num-difference': { leak: /\(\s*y\(x \+ h\)\s*−\s*y\(x(?:\s*−\s*h)?\)\s*\)\s*÷/, formula: /\(\s*y\(x \+ h\)\s*−\s*y\(x(?:\s*−\s*h)?\)\s*\)\s*÷/ },
      'exp-doubling': { leak: /ln (?:2|F) ÷/, formula: /ln (?:2|F) ÷/ },
      'exp-rule70': { leak: /ln 2 ÷ ln/, formula: /ln 2 ÷ ln/ },
      'euler-step': { leak: /y ← y \+ h/, formula: /y ← y \+ h/ },
      // module 10
      'fb-step': { leak: /e ← e −/, formula: /e ← e −/ },
      'sir-r0': { leak: /β ÷ γ/, formula: /β ÷ γ/ },
      'sir-beta': { leak: /β ÷ γ/, formula: /β ÷ γ/ },
      'sir-doubling': { leak: /ln 2 ÷ \(β − γ\)/, formula: /ln 2 ÷ \(β − γ\)/ },
      'sir-peak-s': { leak: /R₀ × S ÷ N = 1|1 ÷ R₀/, formula: /R₀ × S ÷ N = 1/ },
      'sir-threshold': { leak: /1 − 1 ÷ R₀/, formula: /1 − 1 ÷ R₀/ },
      'sir-rt': { leak: /R₀ × S ÷ N/, formula: /R₀ × S ÷ N/ },
      'sir-outbreak-chance': { leak: /1 − 1 ÷ R₀|1 − \(1 ÷ R₀\)/, formula: /1 − 1 ÷ R₀/ },
      // module 11
      'ds-map-slope': { leak: /at its fixed point the slope is 1 − h b/, formula: /1 − h b/ },
      'ds-flow-equilibrium': { leak: /a flow settles where its rate is zero/, formula: /a − b x = 0/ },
      'ds-euler-limit': { leak: /grow once h > 2 ÷ k/, formula: /2 ÷ k/ },
      'ds-heun-step': { leak: /one Heun step: y ← y \+ h/, formula: /g\(y \+ h g\(y\)\)\)? ÷ 2/ },
      'ds-conserved': { leak: /conserves V = x − ln x/, formula: /V = x − ln x \+ y − ln y/ },
      'ds-lyapunov': { leak: /it is the average of ln\|f′\(xₙ\)\|/, formula: /average of ln\|f′\(xₙ\)\|/ },
      'ds-cycle': { leak: /a two-cycle attracts when \|f′\(x₁\) × f′\(x₂\)\| < 1/, formula: /f′\(x₁\) × f′\(x₂\)/ },
      'lc-limit': { leak: /last value \+ gap ÷ \(m − 1\)/, formula: /gap ÷ \(m − 1\)/ },
      'lc-window': { leak: /subtract the opening from the value with x = 0\.5|the middle is the mean of the two ends|the window runs from its opening to the value at which its cycle doubles|subtract the pile-up point from the opening|the window’s share is its width divided by the whole stretch/, formula: /\d(?:\.\d+)? − \d\.\d+|\) ÷ 2|÷ \(4 − / },
      'lc-exponent-cycle': { leak: /ln\|the product of the slopes/, formula: /ln\|[\u2212\d.]+\| ÷ \d/ },
      'lc-precision-trade': { leak: /steps = ln\(how many times the gap must grow\) ÷ λ/, formula: /ln\([^)]*\) ÷ [\d.]+/ },
      'lc-share': { leak: /1 minus the share below x|subtract the share below the lower end from the share below the upper end|the two tails are equal/, formula: /arcsin √/ },
      'lc-stretch': { leak: /one step multiplies it by \|f′\(x\)\|/, formula: /f′\(x\) = r\(1 − 2x\)/ },
      'lc-dyadic': { leak: /each step shifts the binary digits one place left and drops what passes the point/, formula: /shifts the (?:binary )?digits one place left/ },
      // module 13
      'gt-expected': { leak: /multiply each payoff by its chance/i, formula: /multiply each payoff by its chance/i },
      'gt-mixed': { leak: /two strategies pay (?:Row|Column) the same/, formula: /two strategies pay (?:Row|Column) the same/ },
      'gt-patience': { leak: /R ÷ \(1 − w\)/, formula: /\(T − R\) ÷ \(T − P\)/ },
      'gt-next': { leak: /x × red’s payoff/, formula: /x × red’s payoff ÷ the average payoff/ },
      // module 14
      'net-pairs': { leak: /n\(n − 1\) ÷ 2/, formula: /n\(n − 1\) ÷ 2/ },
      'net-attach': { leak: /every link has two ends/i, formula: /every link has two ends/i },
      'net-tail': { leak: /m\(m \+ 1\) ÷ \(k\(k \+ 1\)\)/, formula: /m\(m \+ 1\) ÷ \(k\(k \+ 1\)\)/ },
      'net-break': { leak: /c\(1 − f\)/, formula: /c\(1 − f\)/ }
    };
    let generators = 0, prompts = 0, hinted = 0, plain = 0;
    ['08', '09', '10', '11', '12', '13', '14'].forEach(function (mid) {
      const mod = MP.registry[mid];
      if (!mod) return;
      const gens = mod.exercises.map(function (e) { return [e.gen, e.id]; })
        .concat(mod.placementGens.map(function (g, i) { return [g, 'placement ' + (i + 1)]; }));
      gens.forEach(function (pair) {
        const byKind = {};
        for (let s = 1; s <= 200; s++) {
          const p = pair[0](MP.rng(s));
          if (!p) continue;
          prompts++;
          const kind = p.kind || '';
          const prompt = stripTags(p.prompt), sol = stripTags(p.solution);
          if (!byKind[kind]) byKind[kind] = { n: 0, hint: 0, capable: 0 };
          const rec = byKind[kind];
          rec.n++;
          const isHinted = !!p.params && p.params.hint === true;
          const capable = !!p.params && p.params.hint !== undefined;
          if (capable) rec.capable++;
          if (isHinted) { rec.hint++; hinted++; } else plain++;
          const g = GIVEAWAY[kind];
          if (g) {
            if (!isHinted && g.leak.test(prompt)) bad.push(mid + '/' + pair[1] + ' seed ' + s + ': the prompt hands over the formula it tests although it carries no hint: "' + prompt.slice(-90) + '"');
            if (capable && !g.formula.test(sol)) bad.push(mid + '/' + pair[1] + ' seed ' + s + ': neither the prompt nor the solution states the formula');
          } else {
            Object.keys(GIVEAWAY).forEach(function (k2) {
              if (!isHinted && GIVEAWAY[k2].leak.test(prompt)) bad.push(mid + '/' + pair[1] + ' seed ' + s + ': hands over a formula in every seed (' + k2 + '): "' + prompt.slice(-80) + '"');
            });
          }
        }
        Object.keys(byKind).forEach(function (kind) {
          const rec = byKind[kind];
          if (!rec.capable) return;
          generators++;
          const share = rec.hint / rec.capable;
          notes.push(kind + ' ' + Math.round(100 * share) + '% of ' + rec.capable);
          if (!(share >= 0.35 && share <= 0.65)) bad.push(mid + '/' + pair[1] + ' (' + kind + '): the formula hint appears in ' + Math.round(100 * share) + '% of the seeds that can carry it — both forms must occur about equally');
          if (rec.hint < 20 || rec.capable - rec.hint < 20) bad.push(mid + '/' + pair[1] + ' (' + kind + '): only ' + rec.hint + ' hinted and ' + (rec.capable - rec.hint) + ' unhinted prompts — both forms must occur');
        });
      });
    });
    report('prompts · formula hints appear in about half the seeds; the formula is always in the solution (' + generators + ' hint-capable generators, ' + prompts + ' prompts, ' + hinted + ' hinted / ' + plain + ' not)',
      bad.length === 0,
      bad.length === 0
        ? notes.join(' · ') + '; no unhinted prompt states the formula it tests'
        : bad.slice(0, 3).join('; '));
  }

  /* ============================================================
     MODULE 08 TRAP RULES (1)–(6) + CROSS-MODULE POINTER CHECK
     ============================================================ */

  /* ---- 08 (1) NR. 68–95–99.7 holds for the normal distribution ONLY:
          computed from the normal CDF, never applied to other shapes, and
          contrasted with a lognormal computed from lncdf. ---- */
  {
    const bad = MISSING08.slice();
    const shares = [1, 2, 3].map(function (k) { return 100 * (2 * normCdfIndep(k) - 1); });
    const block = page08 ? elementsWith(page08.content, 'data-normal-rule')[0] : null;
    if (page08 && !block) bad.push('08-distributions.html has no block tagged data-normal-rule');
    if (block) {
      const calcs = calcValues(block.html);
      const normCalcs = calcs.filter(function (c) { return /normcdf/i.test(c.expr); });
      shares.forEach(function (want, idx) {
        const k = idx + 1;
        const hit = normCalcs.some(function (c) { return near(c.value, want) || near(c.value, want / 100); });
        if (!hit) bad.push('data-normal-rule does not compute the ' + k + '-sd share (' + want.toFixed(2) + '%) from normcdf');
      });
      if (!/\bnormal\b/i.test(block.text) || !/\bonly\b/i.test(block.text)) {
        bad.push('data-normal-rule does not state that the rule holds for the normal distribution only');
      }
      // Outside data-calc spans, the three decimal figures must not be typed by hand
      let rest = block.html;
      elementsWith(block.html, 'data-calc').forEach(function (c) { rest = rest.replace(c.source, ' '); });
      if (/\b(?:68\.27|68\.3|95\.45|95\.4|99\.73)\b/.test(stripTags(rest))) {
        bad.push('data-normal-rule types one of the normal-CDF shares by hand instead of computing it');
      }
    }
    // Contrast with a non-normal shape computed from lncdf
    const cmp = page08 ? elementsWith(page08.content, 'data-normal-vs-lognormal')[0] : null;
    if (page08 && !cmp) bad.push('08-distributions.html has no comparison block tagged data-normal-vs-lognormal');
    let lnOneSd = NaN;
    if (cmp) {
      const lnCalcs = calcValues(cmp.html).filter(function (c) { return /lncdf/i.test(c.expr); });
      if (lnCalcs.length < 3) bad.push('data-normal-vs-lognormal must compute the 1-, 2- and 3-sd shares of a lognormal via lncdf');
      const mu0 = Math.exp(0.5), sd0 = Math.sqrt((Math.E - 1) * Math.E);
      const wantLn = [1, 2, 3].map(function (k) {
        const lo = mu0 - k * sd0, hi = mu0 + k * sd0;
        const cHi = normCdfIndep(Math.log(hi));
        const cLo = lo > 0 ? normCdfIndep(Math.log(lo)) : 0;
        return 100 * (cHi - cLo);
      });
      lnOneSd = wantLn[0];
      wantLn.forEach(function (w, idx) {
        if (!lnCalcs.some(function (c) { return near(c.value, w) || near(c.value, w / 100); })) {
          bad.push('data-normal-vs-lognormal does not print the lognormal ' + (idx + 1) + '-sd share (' + w.toFixed(2) + '%) from lncdf');
        }
      });
    }
    // Never apply 68–95–99.7 to a non-normal distribution anywhere on the page or in generated text
    const OTHER = /\b(lognormal|pareto|cauchy|heavy[- ]tail(?:ed)?|power[- ]law|skewed)\b/i;
    const RULE_RE = /68[\u2013-]95[\u2013-]99\.7|\b68%\b|\b95%\b|\b99\.7%\b/;
    const NEGATE = /\b(only|never|not|fails?|breaks?|wrong|misses?|unlike|instead|contrast|normal(?:\s+curve|\s+distribution)?\s+only|does not|doesn't|do not|don't|far from)\b/i;
    const checkText = function (txt, label) {
      const sentences = stripTags(txt).split(/(?<=[.!?])\s+/);
      sentences.forEach(function (s) {
        if (RULE_RE.test(s) && OTHER.test(s) && !NEGATE.test(s)) {
          bad.push(label + ' applies 68–95–99.7 to a non-normal shape: "' + s.slice(0, 90) + '"');
        }
      });
    };
    if (page08) checkText(page08.content.replace(/<script[\s\S]*?<\/script>/gi, ' '), '08-distributions.html');
    gens08().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p) continue;
        checkText(p.prompt + ' ' + p.solution, pair[1]);
      }
    });
    report('module 08 · (1) 68–95–99.7 computed from normal CDF and restricted to normal distributions only',
      bad.length === 0,
      bad.length === 0
        ? 'normal CDF gives ' + shares.map(function (v) { return v.toFixed(2) + '%'; }).join(' / ') +
          '; lognormal(0,1) within ±1σ holds ' + (isFinite(lnOneSd) ? lnOneSd.toFixed(2) + '%' : '?') + '; never applied to non-normal shapes'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 (2) CLT. The central limit theorem needs finite variance:
          Cauchy and Pareto (α ≤ 2) sample means do not settle at 1/√n.
          Verified by BOTH an independent seeded simulation (Marsaglia polar
          normals, ratio-of-normals Cauchy, LCG Pareto) and the page's own
          seeded simulation + data-calc table. ---- */
  {
    const bad = MISSING08.slice();
    const RUNS = 4000, MARKS = [10, 100, 1000];
    const qSorted = function (sorted, q) {
      const at = (sorted.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
    };
    const indepSim = function (source, alpha, seed) {
      const samp = makeIndepSampler(seed);
      const sums = new Float64Array(RUNS);
      const out = { n: MARKS.slice(), iqr: [], median: [] };
      let mi = 0;
      for (let i = 1; i <= MARKS[MARKS.length - 1]; i++) {
        const here = mi < MARKS.length && MARKS[mi] === i;
        for (let r = 0; r < RUNS; r++) {
          sums[r] += source === 'pareto' ? samp.pareto(alpha) : samp[source]();
        }
        if (here) {
          const vals = new Float64Array(RUNS);
          for (let r = 0; r < RUNS; r++) vals[r] = sums[r] / i;
          vals.sort();
          out.iqr.push(qSorted(vals, 0.75) - qSorted(vals, 0.25));
          out.median.push(qSorted(vals, 0.5));
          mi++;
        }
      }
      return out;
    };
    const own = {
      die: indepSim('die', 0, 80801),
      normal: indepSim('normal', 0, 80803),
      cauchy: indepSim('cauchy', 0, 80807),
      p15: indepSim('pareto', 1.5, 80811),
      p08: indepSim('pareto', 0.8, 80813)
    };
    const checkLaw = function (label, d) {
      // Finite variance: iqr * sqrt(n) stays flat across n = 10 → 1000
      ['die', 'normal'].forEach(function (k) {
        const r = (d[k].iqr[2] * Math.sqrt(1000)) / (d[k].iqr[0] * Math.sqrt(10));
        if (!(r > 0.78 && r < 1.25)) bad.push(label + ' ' + k + ': IQR·√n ratio ' + r.toFixed(3) + ' not near 1');
      });
      // Cauchy: spread does not shrink at all (stays near 2.0)
      const rc = d.cauchy.iqr[2] / d.cauchy.iqr[0];
      if (!(rc > 0.8 && rc < 1.25 && d.cauchy.iqr[2] > 1.5)) {
        bad.push(label + ' cauchy: IQR ' + d.cauchy.iqr[0].toFixed(3) + ' → ' + d.cauchy.iqr[2].toFixed(3) + ' did not stay flat');
      }
      // Pareto α = 1.5 (mean 3, infinite variance): shrinks, yet far slower than 1/√n
      const rp15 = (d.p15.iqr[2] * Math.sqrt(1000)) / (d.p15.iqr[0] * Math.sqrt(10));
      if (!(d.p15.iqr[2] < 0.55 * d.p15.iqr[0] && rp15 > 2.2)) {
        bad.push(label + ' pareto(1.5): IQR·√n ratio ' + rp15.toFixed(3) + ' did not violate 1/√n');
      }
      // Pareto α = 0.8 (no mean): both median and IQR grow with n
      if (!(d.p08.median[2] > 3 * d.p08.median[0] && d.p08.iqr[2] > 2 * d.p08.iqr[0])) {
        bad.push(label + ' pareto(0.8): median ' + d.p08.median[0].toFixed(2) + '→' + d.p08.median[2].toFixed(2) + ', IQR ' + d.p08.iqr[0].toFixed(2) + '→' + d.p08.iqr[2].toFixed(2) + ' did not grow');
      }
    };
    checkLaw('checker simulation', own);
    let pageSim = null;
    if (!mod08 || !mod08.sim || typeof mod08.sim.spreadTable !== 'function') {
      bad.push('module 08 registers no spreadTable simulation');
    } else {
      pageSim = {
        die: mod08.sim.spreadTable('die', 0),
        normal: mod08.sim.spreadTable('normal', 0),
        cauchy: mod08.sim.spreadTable('cauchy', 0),
        p15: mod08.sim.spreadTable('pareto', 1.5),
        p08: mod08.sim.spreadTable('pareto', 0.8)
      };
      checkLaw('page simulation', pageSim);
    }
    const block = page08 ? elementsWith(page08.content, 'data-clt')[0] : null;
    if (page08 && !block) bad.push('08-distributions.html has no CLT block tagged data-clt');
    let printedSims = 0;
    if (block) {
      if (!/finite variance/i.test(block.text)) bad.push('data-clt block does not state that the central limit theorem needs finite variance');
      if (!/cauchy/i.test(block.text) || !/pareto/i.test(block.text)) bad.push('data-clt block must show both Cauchy and Pareto examples');
      const exprs = calcValues(block.html).map(function (c) { return c.expr; });
      ['dieSpread', 'cauchySpread', 'paretoSpread'].forEach(function (fn) {
        if (!exprs.some(function (e) { return e.indexOf(fn + '(') >= 0; })) bad.push('data-clt block does not print ' + fn + '(…) via data-calc');
      });
    }
    // Check every simulation data-calc on the page matches both spreadTable and the independent sim
    if (page08 && pageSim) {
      calcValues(page08.content).forEach(function (c) {
        const m = /^(dieSpread|normalSpread|cauchySpread|paretoSpread|paretoSampleMed)\(([^)]+)\)$/.exec(c.expr.replace(/\s+/g, ''));
        if (!m) return;
        printedSims++;
        const fn = m[1], args = m[2].split(',').map(Number);
        const nVal = args[args.length - 1];
        const idx = MARKS.indexOf(nVal);
        if (idx < 0) { bad.push(c.expr + ': unexpected n=' + nVal); return; }
        let ref;
        if (fn === 'dieSpread') ref = own.die.iqr[idx];
        else if (fn === 'normalSpread') ref = own.normal.iqr[idx];
        else if (fn === 'cauchySpread') ref = own.cauchy.iqr[idx];
        else if (fn === 'paretoSpread') ref = args[0] === 1.5 ? own.p15.iqr[idx] : args[0] === 0.8 ? own.p08.iqr[idx] : NaN;
        else if (fn === 'paretoSampleMed') ref = args[0] === 1.5 ? own.p15.median[idx] : args[0] === 0.8 ? own.p08.median[idx] : NaN;
        if (!isFinite(ref)) { bad.push(c.expr + ': unchecked simulation parameters'); return; }
        const relTol = args[0] === 0.8 ? 0.35 : 0.2;
        if (Math.abs(c.value - ref) > relTol * Math.max(1e-6, Math.abs(ref))) {
          bad.push(c.expr + ' = ' + c.value.toFixed(4) + ' disagrees with independent sim ' + ref.toFixed(4));
        }
      });
    }
    report('module 08 · (2) CLT needs finite variance: Cauchy & Pareto (α ≤ 2) sample means fail to settle (' + RUNS + ' runs × n=10,100,1000; ' + printedSims + ' computed cells)',
      bad.length === 0,
      bad.length === 0 && pageSim
        ? 'die IQR ' + pageSim.die.iqr.map(v => v.toFixed(3)).join('→') + ' (1/√n); Cauchy ' + pageSim.cauchy.iqr.map(v => v.toFixed(2)).join('→') + ' (flat); Pareto α=1.5 ' + pageSim.p15.iqr.map(v => v.toFixed(3)).join('→') + ' (slower than 1/√n); Pareto α=0.8 med ' + pageSim.p08.median.map(v => v.toFixed(1)).join('→') + ' (drifts)'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 (3) PAR. Pareto α convention P(X > x) ∝ x^−α stated explicitly;
          mean ∞ for α ≤ 1 and variance ∞ for α ≤ 2; every printed claim and
          every Pareto exercise checked against this convention. ---- */
  {
    const bad = MISSING08.slice();
    const conv = page08 ? elementsWith(page08.content, 'data-pareto-convention')[0] : null;
    if (page08 && !conv) bad.push('08-distributions.html has no block tagged data-pareto-convention');
    if (conv) {
      const convText = conv.text.replace(/&gt;/g, '>').replace(/&lt;/g, '<');
      if (!/P\(X\s*>\s*x\)/i.test(convText) || !/x\s*(?:\^\s*)?[\u2212-]\s*α/i.test(convText)) {
        bad.push('data-pareto-convention does not state P(X > x) ∝ x^−α');
      }
      if (!/mean[^.]{0,60}α\s*≤\s*1|α\s*≤\s*1[^.]{0,60}mean/i.test(convText)) {
        bad.push('data-pareto-convention does not state mean is infinite for α ≤ 1');
      }
      if (!/variance[^.]{0,60}α\s*≤\s*2|α\s*≤\s*2[^.]{0,60}variance/i.test(convText)) {
        bad.push('data-pareto-convention does not state variance is infinite for α ≤ 2');
      }
    }
    // Check tagged moment rows cover all three regimes and show ∞ in the exact right cells
    const rows = page08 ? elementsWith(page08.content, 'data-pareto-row') : [];
    const regimes = { noMean: 0, noVar: 0, both: 0 };
    rows.forEach(function (row) {
      const a = Number(attrOf(row.attrs, 'data-alpha'));
      if (!(a > 0)) { bad.push('data-pareto-row missing numeric data-alpha'); return; }
      if (a <= 1) regimes.noMean++; else if (a <= 2) regimes.noVar++; else regimes.both++;
      const calcs = calcValues(row.html);
      const mC = calcs.find(function (c) { return /^paretoMean\(/.test(c.expr.replace(/\s+/g, '')); });
      const vC = calcs.find(function (c) { return /^paretoVar\(/.test(c.expr.replace(/\s+/g, '')); });
      if (!mC || !vC) { bad.push('data-pareto-row α=' + a + ' does not compute both paretoMean and paretoVar'); return; }
      if (a <= 1 && mC.raw !== '∞') bad.push('α=' + a + ': paretoMean returned ' + mC.raw + ', expected ∞');
      if (a > 1 && !(typeof mC.raw === 'number' && near(mC.raw, a / (a - 1) * Number(mC.expr.split(',')[1].replace(')', ''))))) bad.push('α=' + a + ': paretoMean mismatch');
      if (a <= 2 && vC.raw !== '∞') bad.push('α=' + a + ': paretoVar returned ' + vC.raw + ', expected ∞');
      if (a > 2 && typeof vC.raw !== 'number') bad.push('α=' + a + ': paretoVar returned ' + vC.raw + ', expected finite');
    });
    if (page08 && (!regimes.noMean || !regimes.noVar || !regimes.both)) {
      bad.push('data-pareto-row table must cover all three regimes (α ≤ 1, 1 < α ≤ 2, α > 2)');
    }
    // Recompute every pareto* data-calc on 08-distributions.html
    let paretoCalcs = 0;
    if (page08) {
      calcValues(page08.content).forEach(function (c) {
        const expr = c.expr.replace(/\s+/g, '');
        const m = /^(100\*)?(paretoTail|paretoQuantile|paretoMean|paretoVar|paretoMedian|paretoTopShare|paretoAlphaFor)\(([^)]+)\)$/.exec(expr);
        if (!m) return;
        paretoCalcs++;
        const scale = m[1] ? 100 : 1, fn = m[2], args = m[3].split(',').map(Number);
        let want;
        if (fn === 'paretoTail') want = scale * paretoTailIndep(args[0], args[1], args[2]);
        else if (fn === 'paretoQuantile') want = scale * paretoQuantileIndep(args[0], args[1], args[2]);
        else if (fn === 'paretoMean') want = args[0] > 1 ? scale * args[0] * args[1] / (args[0] - 1) : '∞';
        else if (fn === 'paretoVar') want = args[0] > 2 ? scale * args[1] * args[1] * args[0] / ((args[0] - 1) * (args[0] - 1) * (args[0] - 2)) : '∞';
        else if (fn === 'paretoMedian') want = scale * args[1] * Math.pow(2, 1 / args[0]);
        else if (fn === 'paretoTopShare') want = args[0] > 1 ? scale * paretoTopShareIndep(args[0], args[1]) : '→ 1';
        else if (fn === 'paretoAlphaFor') want = scale / (1 - Math.log(args[0]) / Math.log(args[1]));
        const ok = typeof want === 'string' ? c.raw === want : near(c.value, want);
        if (!ok) bad.push(c.expr + ' = ' + c.raw + ' ≠ ' + want);
      });
    }
    // Every Pareto problem generated across 200 seeds states the convention
    const PARETO_KINDS = ['dist-pareto-tail', 'dist-pareto-mean', 'dist-top-share', 'dist-moments', 'dist-mean-growth', 'p8-pareto-tail', 'p8-moments'];
    let paretoPrompts = 0;
    gens08().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p || PARETO_KINDS.indexOf(p.kind) < 0) continue;
        paretoPrompts++;
        const t = stripTags(p.prompt);
        if (!/P\(X\s*(?:>|&gt;)\s*x\)/i.test(t) || !/α/.test(t)) {
          bad.push(pair[1] + ' seed ' + s + ': Pareto prompt omits the P(X > x) ∝ x^−α convention');
          break;
        }
      }
    });
    report('module 08 · (3) Pareto convention P(X > x) ∝ x^−α stated; mean ∞ for α ≤ 1, variance ∞ for α ≤ 2 (' + rows.length + ' table rows, ' + paretoCalcs + ' computed expressions, ' + paretoPrompts + ' Pareto prompts)',
      bad.length === 0,
      bad.length === 0 ? 'tail convention stated on page and in every Pareto exercise; ∞ appears strictly at α ≤ 1 (mean) and α ≤ 2 (variance)' : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 (4) PL. Straight line on log-log axes is not proof of a power law:
          lognormals look straight too; Clauset, Shalizi & Newman (2009) cited;
          no real dataset claimed to "be" a power law. ---- */
  {
    const bad = MISSING08.slice();
    const block = page08 ? elementsWith(page08.content, 'data-loglog-proof')[0] : null;
    if (page08 && !block) bad.push('08-distributions.html has no block tagged data-loglog-proof');
    let maxR2 = 0, slopes = [];
    if (block) {
      if (!/not proof|not a proof|never proof/i.test(block.text)) bad.push('data-loglog-proof does not state that a straight line on log-log axes is not proof');
      if (!/lognormal/i.test(block.text)) bad.push('data-loglog-proof does not mention lognormals looking straight');
      if (!(/Clauset/i.test(block.text) && /Shalizi/i.test(block.text) && /Newman/i.test(block.text) && /\b2009\b/.test(block.text))) {
        bad.push('data-loglog-proof does not cite Clauset, Shalizi & Newman (2009)');
      }
      calcValues(block.html).forEach(function (c) {
        const m = /^(lnTailR2|lnTailSlope)\(([^)]+)\)$/.exec(c.expr.replace(/\s+/g, ''));
        if (!m) return;
        const args = m[2].split(',').map(Number);
        const indep = lnTailFitIndep(args[0], args[1], args[2], args[3]);
        const want = m[1] === 'lnTailR2' ? indep.r2 : indep.slope;
        if (Math.abs(c.value - want) > 1e-6 * Math.max(1, Math.abs(want))) {
          bad.push(c.expr + ' = ' + c.value + ' ≠ ' + want);
        }
        if (m[1] === 'lnTailR2' && c.value > maxR2) maxR2 = c.value;
        if (m[1] === 'lnTailSlope') slopes.push(c.value);
      });
      if (!(maxR2 >= 0.97)) bad.push('data-loglog-proof does not compute a lognormal log-log r² ≥ 0.97');
      if (slopes.length < 2 || Math.max(...slopes) - Math.min(...slopes) < 1.5) {
        bad.push('data-loglog-proof must show at least two lognormal slopes drifting by ≥ 1.5 across decades');
      }
    }
    // Forbid claiming any real dataset "is" a power law across the page and generated problems
    const CLAIM_RE = /\b(?:is|are|follows?|obeys?)\s+(?:an?\s+|exact\s+)?power[- ]laws?\b/i;
    const SAFE_CTX = /\b(?:not|never|rarely|whether|if|proof|prove|claim|claims|actually|really|pareto|synthetic|test|mistak|straight line|log-log|model|exact|pure)\b/i;
    const REAL_DATA = /\b(?:cit(?:y|ies)|wealth|incomes?|words?|earthquakes?|web|internet|links?|books?|sales?|files?|forest|fires?|solar|species|datasets?|data|people|firms?|companies)\b/i;
    const scanClaim = function (txt, label) {
      stripTags(txt).split(/(?<=[.!?])\s+/).forEach(function (s) {
        if (!CLAIM_RE.test(s)) return;
        if (REAL_DATA.test(s) && !/\b(?:not|never|rarely|whether|claim|proof|prove|fail|reject|instead)\b/i.test(s)) {
          bad.push(label + ' claims a real dataset is a power law: "' + s.slice(0, 100) + '"');
        } else if (!SAFE_CTX.test(s)) {
          bad.push(label + ' makes an unqualified "is a power law" claim: "' + s.slice(0, 100) + '"');
        }
      });
    };
    if (page08) scanClaim(page08.content.replace(/<script[\s\S]*?<\/script>/gi, ' '), '08-distributions.html');
    gens08().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (p) scanClaim(p.prompt + ' ' + p.solution, pair[1]);
      }
    });
    report('module 08 · (4) log-log straightness is not proof; Clauset, Shalizi & Newman (2009) cited; no real dataset called "a power law"',
      bad.length === 0,
      bad.length === 0
        ? 'Clauset, Shalizi & Newman (2009) cited; lognormal r² reaches ' + maxR2.toFixed(4) + ' while slope bends across ' + slopes.length + ' decades (' + slopes.map(v => v.toFixed(2)).join(' → ') + '); zero unqualified power-law claims'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 (5) TS. "80/20" is a rule of thumb, not a law: top-20% share
          computed from paretoTopShare(α, 0.2) for the α values shown, plus
          exact α for 80/20 via paretoAlphaFor(0.8, 0.2). ---- */
  {
    const bad = MISSING08.slice();
    const block = page08 ? elementsWith(page08.content, 'data-top-share')[0] : null;
    if (page08 && !block) bad.push('08-distributions.html has no block tagged data-top-share');
    const alphas = [];
    let alpha80 = NaN;
    if (block) {
      if (!/rule of thumb/i.test(block.text) || !/not a law/i.test(block.text)) {
        bad.push('data-top-share does not state that "80/20" is a rule of thumb, not a law');
      }
      calcValues(block.html).forEach(function (c) {
        const expr = c.expr.replace(/\s+/g, '');
        const m = /^(100\*)?paretoTopShare\(([^,]+),0\.2\)$/.exec(expr);
        if (m) {
          const a = Number(m[2]), scale = m[1] ? 100 : 1;
          const want = a > 1 ? scale * paretoTopShareIndep(a, 0.2) : '→ 1';
          const ok = typeof want === 'string' ? c.raw === want : near(c.value, want);
          if (!ok) bad.push(c.expr + ' = ' + c.raw + ' ≠ ' + want);
          if (a > 1 && alphas.indexOf(a) < 0) alphas.push(a);
        }
        const ma = /^paretoAlphaFor\(0\.8,0\.2\)$/.exec(expr);
        if (ma) {
          alpha80 = 1 / (1 - Math.log(0.8) / Math.log(0.2));
          if (!near(c.value, alpha80)) bad.push(c.expr + ' = ' + c.value + ' ≠ ' + alpha80);
        }
      });
      if (alphas.length < 3) bad.push('data-top-share must compute top-20% shares for at least 3 distinct α > 1 values');
      if (!isFinite(alpha80)) bad.push('data-top-share must compute paretoAlphaFor(0.8, 0.2)');
    }
    // Never call 80/20 a law without negation anywhere on the page or in module 08
    const scan8020 = function (txt, label) {
      stripTags(txt).split(/(?<=[.!?])\s+/).forEach(function (s) {
        if (/80[\/–-]20/.test(s) && /\blaw\b/i.test(s) && !/not a law|rule of thumb|never a law|isn't a law/i.test(s)) {
          bad.push(label + ' calls 80/20 a law: "' + s.slice(0, 90) + '"');
        }
      });
    };
    if (page08) scan8020(page08.content.replace(/<script[\s\S]*?<\/script>/gi, ' '), '08-distributions.html');
    gens08().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (p) scan8020(p.prompt + ' ' + p.solution, pair[1]);
      }
    });
    report('module 08 · (5) "80/20" is a rule of thumb, not a law; top-20% share computed from α (' + alphas.length + ' exponents)',
      bad.length === 0,
      bad.length === 0
        ? 'exact 80/20 needs α = ' + alpha80.toFixed(3) + '; top-20% shares computed for α = ' + alphas.join(', ') + ' (' + alphas.map(a => (100 * paretoTopShareIndep(a, 0.2)).toFixed(1) + '%').join(', ') + ')'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 (6) ST. Every printed mean, median, percentile and tail
          probability on 08-distributions.html comes from a data-calc
          expression (tagged data-stat, independently recomputed, and zero
          hand-typed stat results outside data-calc). ---- */
  {
    const bad = MISSING08.slice();
    const cats = { mean: 0, median: 0, percentile: 0, tail: 0, other: 0 };
    let statCount = 0;
    if (page08) {
      const statEls = elementsWith(page08.content, 'data-stat');
      statEls.forEach(function (el) {
        statCount++;
        const cat = el.value;
        if (cat in cats) cats[cat]++; else cats.other++;
        const expr = attrOf(el.attrs, 'data-calc');
        if (!expr) { bad.push('data-stat="' + cat + '" has no data-calc expression: ' + el.source.slice(0, 80)); return; }
        let val;
        try { val = MP.evalCalc(expr); } catch (e) { bad.push('data-stat "' + expr + '" throws: ' + e.message); return; }
        if (typeof val !== 'string' && !Number.isFinite(val)) bad.push('data-stat "' + expr + '" is not finite');
      });
      ['mean', 'median', 'percentile', 'tail'].forEach(function (k) {
        if (cats[k] === 0) bad.push('08-distributions.html has no data-stat="' + k + '" computed expression');
      });
      if (statCount < 20) bad.push('only ' + statCount + ' data-stat computed statistics on 08-distributions.html (expected ≥ 20)');
      // Recompute every normal / lognormal / dice data-calc on 08-distributions.html
      calcValues(page08.content).forEach(function (c) {
        const expr = c.expr.replace(/\s+/g, '');
        let m, want = null;
        if ((m = /^(100\*)?norminv\(([^)]+)\)$/.exec(expr))) want = (m[1] ? 100 : 1) * normInvIndep(Number(m[2]));
        else if ((m = /^(100\*)?lnmean\(([^,]+),([^)]+)\)$/.exec(expr))) { const mu = Number(m[2]), sg = Number(m[3]); want = (m[1] ? 100 : 1) * Math.exp(mu + 0.5 * sg * sg); }
        else if ((m = /^(100\*)?lnsd\(([^,]+),([^)]+)\)$/.exec(expr))) { const mu = Number(m[2]), sg = Number(m[3]); want = (m[1] ? 100 : 1) * Math.sqrt((Math.exp(sg * sg) - 1) * Math.exp(2 * mu + sg * sg)); }
        else if ((m = /^(100\*)?lninv\(([^,]+),([^,]+),([^)]+)\)$/.exec(expr))) want = (m[1] ? 100 : 1) * Math.exp(Number(m[3]) + Number(m[4]) * normInvIndep(Number(m[2])));
        else if ((m = /^(100\*)?lntail\(([^,]+),([^,]+),([^)]+)\)$/.exec(expr))) want = (m[1] ? 100 : 1) * (1 - normCdfIndep((Math.log(Number(m[2])) - Number(m[3])) / Number(m[4])));
        else if ((m = /^(100\*)?diceSumTail\((\d+),(\d+)\)$/.exec(expr))) want = (m[1] ? 100 : 1) * diceSumTailIndep(Number(m[2]), Number(m[3]));
        else if ((m = /^diceSd\((\d+)\)$/.exec(expr))) want = Math.sqrt(35 * Number(m[1]) / 12);
        if (want !== null && !near(c.value, want)) bad.push(c.expr + ' = ' + c.value + ' ≠ ' + want);
      });
      // Scan static HTML (with data-calc spans removed) for hand-typed stat outputs
      let stripped = page08.content.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
      elementsWith(stripped, 'data-calc').forEach(function (c) { stripped = stripped.replace(c.source, ' [CALC] '); });
      const statResultRe = /\b(?:mean|median|percentile|quantile|variance|standard deviation|tail probability|P\(X\s*(?:>|&gt;|≥)\s*[^)]+\))\s*(?:is|=|≈|equals|of)\s*<span\b[^>]*class="[^"]*\bnum\b[^"]*"[^>]*>\s*(?:≈\s*)?(?:\d|∞)/gi;
      let sm;
      while ((sm = statResultRe.exec(stripped)) !== null) {
        // Allow parameter definitions like "mean μ = 100" or "standard deviation σ = 15" (where a Greek symbol sits between word and =)
        bad.push('possible hand-typed statistic outside data-calc: "' + sm[0].replace(/<[^>]*>/g, '').slice(0, 70) + '"');
      }
    }
    report('module 08 · (6) every printed mean, median, percentile and tail probability comes from data-calc (' + statCount + ' tagged stats)',
      bad.length === 0,
      bad.length === 0
        ? 'mean ' + cats.mean + ' · median ' + cats.median + ' · percentile ' + cats.percentile + ' · tail ' + cats.tail + (cats.other ? ' · other ' + cats.other : '') + '; zero hand-typed statistic outputs'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 08 X8. Cross-module pointers: module 14's power laws point to
          content actually here. ---- */
  {
    const bad = MISSING08.slice();
    const mods = (ctx && ctx.MODULES) || [];
    const m08cat = mods.find(function (m) { return m.id === '08'; });
    const m14cat = mods.find(function (m) { return m.id === '14'; });
    if (!m14cat || !/power law/i.test(m14cat.title) || m14cat.prereqs.indexOf('08') < 0) {
      bad.push('catalogue module 14 does not link power laws with prereq 08');
    }
    if (!m08cat || m08cat.built !== true) bad.push('catalogue entry 08 is not marked built: true');
    if (page08) {
      const text8 = stripTags(page08.content.replace(/<script[\s\S]*?<\/script>/gi, ' '));
      const required = [
        [/heavy[- ]tail(?:s|ed)/i, 'heavy tails'],
        [/power[- ]law/i, 'power laws (feeding module 14)'],
        [/scale[- ]free|scale[- ]invarian/i, 'scale-free / scale-invariant tails (feeding module 14)'],
        [/rich[- ]get[- ]richer|preferential|hubs?/i, 'rich-get-richer / hubs (feeding module 14)'],
        [/log[- ]log/i, 'log-log plots (feeding module 14)'],
        [/module\s+07\s*\(/i, 'backward link to module 07'],
        [/module\s+14\s*\(/i, 'forward link to module 14 (networks)']
      ];
      required.forEach(function (pair) {
        if (!pair[0].test(text8)) bad.push('08-distributions.html lacks content for: ' + pair[1]);
      });
    }
    report('structure · module 14 power-law prereq lands on actual content in module 08',
      bad.length === 0,
      bad.length === 0 ? 'module 14 power-law/hub/scale-free prereqs all resolve to real sections on 08-distributions.html' : bad.slice(0, 3).join('; '));
  }

  /* ============================================================
     MODULE 09 TRAP RULES (1)–(6)
     ============================================================ */
  setUnitMP(MP);
  const page09 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '09-rates.html'; }) || null;
  const mod09 = MP.registry['09'] || null;
  const gens09 = function () {
    const out = [];
    if (mod09) {
      mod09.exercises.forEach(function (e) { out.push([e.gen, '09/' + e.id]); });
      mod09.placementGens.forEach(function (g, i) { out.push([g, '09 placement ' + (i + 1)]); });
    }
    return out;
  };
  const MISSING09 = page09 ? [] : ['09-rates.html is missing'];
  const sim09 = (mod09 && mod09.sim) || null;
  const M9 = function (kind) { return mod09 && mod09.exercises.find(function (e) { return e.id === kind; }); };
  // what the page prints for a computed span: its value, and the text a reader sees
  const printed = function (attrs) {
    const expr = attrOf(attrs, 'data-calc');
    if (expr === null) return { expr: null, value: NaN, text: '' };
    let raw;
    try { raw = MP.evalCalc(expr); } catch (e) { raw = NaN; }
    if (typeof raw === 'string') return { expr: expr, value: parseSci(raw), text: raw, digits: undefined };
    const digits = Number(attrOf(attrs, 'data-calc-digits') || '0') || undefined;
    const text = MP.fmt(raw, digits);
    return { expr: expr, value: Number(String(text).replace('\u2212', '-')), text: text, digits: digits };
  };

  // the number of significant digits a printed number shows
  const sigPrinted = function (text) {
    const sci = /(\d+(?:\.\d+)?)\s*\u00D7/.exec(String(text));
    const m = /^-?(\d+)(?:\.(\d+))?$/.exec(sci ? sci[1] : String(text));
    if (!m) return 6;
    const ints = m[1].replace(/^0+/, '');
    return (ints ? ints.length : -((m[2] || '').match(/^0*/) || [''])[0].length) + (m[2] ? m[2].length : 0);
  };
  // A printed number is right when it is what the page's own formatter makes
  // of the exact value at the digit count the span asks for. Where a float
  // sits on a rounding boundary the two may differ by one unit in the last
  // digit — but never show fewer digits ("1" is not 1.657 at four digits).
  const closePrinted = function (p, want) {
    if (!(Number.isFinite(p.value) && Number.isFinite(want))) return false;
    const sig = sigPrinted(p.text);
    const right = p.digits === undefined || /\u00D7/.test(p.text) ? null : MP.fmt(want, p.digits);
    if (right !== null && p.text === right) return true;
    if (right !== null && sig < sigPrinted(right)) return false;
    const lead = Math.max(Math.floor(Math.log10(Math.abs(want))), Math.floor(Math.log10(Math.abs(p.value) || 1e-300)));
    return Math.abs(p.value - want) <= 0.5 * Math.pow(10, lead - sig + 1) * (1 + 1e-9) + 1e-12;
  };

  /* ---- 09 (1) AVG. An average rate over an interval is not the
          instantaneous rate. The page computes both for one curve at one
          instant, each from data-calc, and rebuilds them here in exact
          rationals; its table of secants through that instant closes on the
          tangent as the interval shrinks; no slope is typed by hand. The
          lab's secant and tangent functions are replayed against the
          rationals, and every generated rate problem says the two apart. ---- */
  {
    const bad = MISSING09.slice();
    const curveR = function (c, b, t) { return ratAdd(ratMul(c, ratMul(t, t)), ratMul(b, t)); };
    let replayed = 0;
    if (!sim09 || typeof sim09.secant !== 'function' || typeof sim09.tangent !== 'function') {
      bad.push('module 09 registers no secant/tangent functions (sim.secant, sim.tangent) for the lab');
    } else {
      [[49, 10, 0], [5, 1, 20], [-49, 10, 20], [10, 1, 40], [1, 2, -3]].forEach(function (cs) {
        const c = rat(BigInt(cs[0]), BigInt(cs[1])), b = rat(BigInt(cs[2]), 1n);
        [0.5, 1, 2, 3.5, 6].forEach(function (x) {
          [0.01, 0.25, 1, 2.5].forEach(function (h) {
            replayed++;
            const want = ratNum(ratDiv(ratSub(curveR(c, b, decRat(x + h)), curveR(c, b, decRat(x))), decRat(h)));
            if (Math.abs(sim09.secant(cs[0] / cs[1], cs[2], x, h) - want) > 1e-9 * Math.max(1, Math.abs(want))) {
              bad.push('sim.secant(' + cs[0] / cs[1] + ', ' + cs[2] + ', ' + x + ', ' + h + ') gives ' + sim09.secant(cs[0] / cs[1], cs[2], x, h) + ', the chord has slope ' + want);
            }
          });
          replayed++;
          const want = ratNum(ratAdd(ratMul(rat(2n), ratMul(c, decRat(x))), b));
          if (Math.abs(sim09.tangent(cs[0] / cs[1], cs[2], x) - want) > 1e-9 * Math.max(1, Math.abs(want))) {
            bad.push('sim.tangent(' + cs[0] / cs[1] + ', ' + cs[2] + ', ' + x + ') gives ' + sim09.tangent(cs[0] / cs[1], cs[2], x) + ', the tangent has slope ' + want);
          }
        });
      });
    }
    const block = page09 ? elementsWith(page09.content, 'data-secant-demo')[0] : null;
    let tagged = [], secants = 0, averageText = '—', instantText = '—', instantAt = NaN, rowText = '—';
    if (page09 && !block) bad.push('09-rates.html has no block tagged data-secant-demo');
    if (block) {
      const c = Number(attrOf(block.attrs, 'data-c')), b = Number(attrOf(block.attrs, 'data-b'));
      if (!(c > 0)) bad.push('data-secant-demo must tag its curve with data-c and data-b');
      const text = renderedText(block.html);
      if (!/average[^.]{0,200}\bnot\b[^.]{0,80}instantaneous/i.test(text)) bad.push('data-secant-demo does not say that an average rate over an interval is not the instantaneous rate');
      if (!/secant[^.]{0,160}tangent/i.test(text)) bad.push('data-secant-demo does not say the secant turns into the tangent');
      const CR = decRat(c), BR = decRat(b);
      tagged = elementsWith(block.html, 'data-slope');
      const kinds = {}, instants = [], rows = [], slopeSet = [];
      tagged.forEach(function (el) {
        const kind = el.value;
        kinds[kind] = (kinds[kind] || 0) + 1;
        const p = printed(el.attrs);
        let want = NaN;
        if (kind === 'average' || kind === 'secant') {
          const from = Number(attrOf(el.attrs, 'data-from')), to = Number(attrOf(el.attrs, 'data-to'));
          want = ratNum(ratDiv(ratSub(curveR(CR, BR, decRat(to)), curveR(CR, BR, decRat(from))), ratSub(decRat(to), decRat(from))));
          if (kind === 'average') averageText = p.text;
          if (kind === 'secant') rows.push({ h: to - from, from: from, value: p.value });
        } else if (kind === 'instantaneous') {
          const at = Number(attrOf(el.attrs, 'data-at'));
          want = ratNum(ratAdd(ratMul(rat(2n), ratMul(CR, decRat(at))), BR));
          instants.push({ at: at, value: p.value });
        } else if (kind === 'gap') {
          want = ratNum(ratMul(CR, decRat(Number(attrOf(el.attrs, 'data-h')))));
        } else {
          bad.push('unknown data-slope="' + kind + '"');
        }
        if (!closePrinted(p, want)) bad.push('a slope tagged data-slope="' + kind + '" prints ' + p.text + ' ("' + p.expr + '"), not the exact ' + MP.fmt(want, 6));
        slopeSet.push(want);
      });
      if (!kinds.average) bad.push('data-secant-demo never prints the average over the whole interval (data-slope="average")');
      secants = rows.length;
      if (rows.length < 4) bad.push('data-secant-demo prints ' + rows.length + ' secant slopes over shrinking intervals — at least 4 are needed to show the secant becoming the tangent');
      if (!instants.length) bad.push('data-secant-demo never prints the instantaneous rate (data-slope="instantaneous")');
      else {
        instantAt = instants[0].at;
        instantText = instants[0].value;
        instants.forEach(function (r) { if (r.at !== instantAt) bad.push('the tangent is drawn at t = ' + r.at + ' in one place and t = ' + instantAt + ' in another'); });
        const inst = instants[0].value;
        if (kinds.average && near(Number(String(averageText).replace('\u2212', '-')), inst)) bad.push('the page prints the same number for the average and the instantaneous rate');
        const bySize = rows.slice().sort(function (r1, r2) { return r2.h - r1.h; }); // widest interval first
        rowText = bySize.map(function (r) { return r.value; }).join(' → ') + ' m/s';
        let previous = Infinity;
        bySize.forEach(function (r) {
          if (r.from !== instantAt) bad.push('a secant starts at t = ' + r.from + ' s, not at the instant t = ' + instantAt + ' s where the tangent is drawn');
          const d = Math.abs(r.value - inst);
          if (!(d > 0 && d < previous)) bad.push('the secant slopes do not close on the tangent as the interval shrinks (h = ' + r.h + ' s: ' + r.value + ' m/s against ' + inst + ' m/s)');
          previous = d;
        });
        if (bySize.length && bySize[bySize.length - 1].h > 0.05) bad.push('the smallest interval is h = ' + bySize[bySize.length - 1].h + ' s — too wide for the secant to have met the tangent');
      }
      // nothing typed by hand but the curve and the times: outside data-calc spans the
      // only digits are the curve's coefficients and the tagged instants and interval ends
      const allowed = [c, b];
      tagged.forEach(function (el) {
        ['data-from', 'data-to', 'data-at', 'data-h'].forEach(function (a) { const v = attrOf(el.attrs, a); if (v !== null) allowed.push(Number(v)); });
      });
      const typed = new Set((stripTags(block.html).match(/\d+(?:\.\d+)?/g) || []).map(Number));
      typed.forEach(function (v) {
        if (!allowed.some(function (a) { return a === v; })) bad.push('data-secant-demo types ' + v + ' by hand — it is neither the curve nor a tagged time; every slope must come from data-calc');
      });
      // a slope printed outside a data-slope tag
      elementsWith(block.html, 'data-calc').forEach(function (el) {
        if (/\bdata-slope=/.test(el.attrs)) return;
        const p = printed(el.attrs);
        if (slopeSet.some(function (s) { return near(p.value, s); })) bad.push('"' + p.expr + '" prints a slope (' + p.text + ') without its data-slope tag');
      });
    }
    // generated problems: every rate solution says the two apart, and its two rates differ
    const SAYS_APART = /(?:average|secant)[^.;]{0,160}\bnot\b[^.;]{0,90}(?:instantaneous|speed at any single instant|rate at any one moment|final speed|rate at any one instant)/i;
    const APART = { 'rate-average': 1, 'rate-secant': 1, 'rate-instant': 1, 'rate-meaning': 1 };
    let generated = 0;
    if (!mod09) bad.push('module 09 is not registered');
    gens09().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p || !APART[p.kind]) continue;
        if (p.kind === 'rate-meaning' && p.params.family === 0) {
          generated++;
          if (!SAYS_APART.test(stripTags(p.solution))) { bad.push(pair[1] + ' seed ' + s + ': the solution does not say the average is not the instantaneous rate'); break; }
          continue;
        }
        if (p.kind === 'rate-meaning') continue;
        generated++;
        const q = p.params, sol = stripTags(p.solution);
        if (!SAYS_APART.test(sol)) { bad.push(pair[1] + ' seed ' + s + ': the solution does not say the average is not the instantaneous rate: "' + sol.slice(0, 110) + '"'); break; }
        // the rates it compares, rebuilt exactly: the average must differ from the instantaneous rate printed beside it
        const six = function (v) { return MP.fmt(Number(v.toPrecision(6))); };
        const slope = function (c, t, qq) { return ratNum(ratAdd(ratMul(rat(2n), ratMul(decRat(c), decRat(t))), decRat(qq))); };
        let start = NaN, end = NaN, avg = NaN, prints = [];
        if (p.kind === 'rate-average' && q.family === 'tank') {
          avg = ratNum(ratDiv(decRat(q.v2 - q.v1), decRat(q.t2 - q.t1))); // the flow over the first stretch — another average
          start = q.other;
          end = p.answer;
          prints = [six(avg)];
        } else if (p.kind === 'rate-average') {
          const c = q.family === 'fall' ? 4.9 : q.p, qq = q.family === 'fall' ? 0 : q.q;
          start = slope(c, q.a, qq);
          end = slope(c, q.b, qq);
          avg = p.answer;
          prints = [six(start), six(end)];
        } else if (p.kind === 'rate-instant') {
          if (q.family === 'fall' || q.family === 'drone') {
            const c = q.family === 'fall' ? 4.9 : q.c, qq = q.family === 'fall' ? 0 : q.q;
            start = slope(c, q.t, qq);
            avg = ratNum(ratAdd(ratMul(decRat(c), decRat(q.t)), decRat(qq))); // the average from 0 to t
            end = start;
            prints = [six(avg)];
          }
        } else if (p.kind === 'rate-secant') {
          start = slope(q.c, q.x, q.q);
          avg = start + p.answer;
          end = start;
          prints = [six(start), six(avg)];
        }
        if (!Number.isNaN(avg)) {
          if (p.kind === 'rate-average' && q.family === 'tank') {
            if (!(Math.abs(q.other - p.answer) > 1e-9)) bad.push(pair[1] + ' seed ' + s + ': the flow did not change between the readings, so there is nothing to tell apart');
          } else if (!(Math.abs(avg - start) > 1e-9 || Math.abs(avg - end) > 1e-9)) {
            bad.push(pair[1] + ' seed ' + s + ': the average rate equals the instantaneous rate it is compared with');
          }
          prints.forEach(function (nd) { if (sol.indexOf(nd) < 0) bad.push(pair[1] + ' seed ' + s + ': the solution does not print the rate ' + nd + ' that it compares'); });
        }
      }
    });
    // the one graph where the two rates agree: a straight line
    if (mod09) {
      const lineGen = mod09.placementGens.find(function (g) { return g(MP.rng(1302)).kind === 'p9-line'; });
      if (!lineGen) bad.push('module 09 has no straight-line placement question (p9-line)');
      else {
        for (let s = 1; s <= 200; s++) {
          const p = lineGen(MP.rng(s));
          generated++;
          if (!/average rate over any interval equals the instantaneous rate/i.test(stripTags(p.solution))) { bad.push('p9-line seed ' + s + ': a straight-line graph must say the average rate equals the instantaneous rate'); break; }
        }
      }
    }
    const p9line = mod09 && mod09.placementGens.find(function (g) { return g(MP.rng(1302)).kind === 'p9-line'; });
    report('module 09 · (1) an average rate over an interval is not the instantaneous rate: same curve, same instant, secant → tangent (' + tagged.length + ' computed slopes, ' + replayed + ' lab values replayed, ' + generated + ' generated solutions)',
      bad.length === 0,
      bad.length === 0
        ? 'average ' + averageText + ' m/s against ' + instantText + ' m/s at t = ' + instantAt + ' s; secant slopes ' + rowText + ' close on the tangent; every slope from data-calc, none typed by hand; every rate solution says the two apart'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 09 (2) NUMERR. A forward difference has truncation error
          proportional to h, a central difference proportional to h², and
          below a best step floating-point round-off takes over. The checker
          computes both error curves with its own series-built exp on a fine
          log grid and locates each minimum: near 10⁻⁸ (forward) and 10⁻⁵
          (central), with log-log slopes 1 and 2 above them and the error at
          10⁻¹⁶ at least a thousand times its smallest value. The page's own
          curve must land the same way, and every cell of its table is
          checked against truncation plus the round-off bound. ---- */
  {
    const bad = MISSING09.slice();
    const E1 = expIndep(1);
    const ownError = function (method, h) {
      return Math.abs((method === 'forward' ? (expIndep(1 + h) - E1) / h : (expIndep(1 + h) - expIndep(1 - h)) / (2 * h)) - E1);
    };
    const PER_DECADE = 40, DECADES = 16;
    const curveOf = function (fn) {
      const pts = [];
      for (let k = 0; k <= PER_DECADE * DECADES; k++) { const h = Math.pow(10, -DECADES + k / PER_DECADE); pts.push({ h: h, e: fn(h) }); }
      return pts;
    };
    const lowest = function (pts) { return pts.reduce(function (a, p) { return p.e < a.e ? p : a; }, pts[0]); };
    const logSlope = function (pts, lo, hi) {
      const s = pts.filter(function (p) { return p.h >= lo && p.h <= hi; }).map(function (p) { return { x: Math.log10(p.h), y: Math.log10(p.e) }; });
      const mx = s.reduce(function (a, p) { return a + p.x; }, 0) / s.length, my = s.reduce(function (a, p) { return a + p.y; }, 0) / s.length;
      return s.reduce(function (a, p) { return a + (p.x - mx) * (p.y - my); }, 0) / s.reduce(function (a, p) { return a + (p.x - mx) * (p.x - mx); }, 0);
    };
    const TARGET = { forward: 1e-8, central: 1e-5 };
    const study = {};
    const judge = function (label, errorFn) {
      ['forward', 'central'].forEach(function (method) {
        const pts = curveOf(function (h) { return errorFn(method, h); });
        const low = lowest(pts);
        const slope = logSlope(pts, 1e-3, 1e-1);
        const floor = errorFn(method, 1e-16);
        const name = label + ' ' + method + ' difference';
        if (!(Math.abs(Math.log10(low.h / TARGET[method])) <= Math.log10(5))) bad.push(name + ': the error is smallest at h = ' + low.h.toExponential(2) + ', not near ' + TARGET[method].toExponential(0));
        const wantSlope = method === 'forward' ? 1 : 2;
        if (Math.abs(slope - wantSlope) > 0.1) bad.push(name + ': on h ∈ [10⁻³, 10⁻¹] the log-log slope is ' + slope.toFixed(3) + ', not ' + wantSlope);
        if (!(floor >= 1000 * low.e)) bad.push(name + ': at h = 10⁻¹⁶ the error is only ' + Math.round(floor / low.e) + ' times its smallest value — round-off does not take over');
        study[label + ':' + method] = { h: low.h, e: low.e, slope: slope, floor: floor };
      });
    };
    judge('checker curve', ownError);
    if (!sim09 || typeof sim09.diffError !== 'function' || typeof sim09.errorCurve !== 'function' || typeof sim09.bestStep !== 'function' || typeof sim09.minError !== 'function') {
      bad.push('module 09 registers no difference-error simulation (sim.diffError, sim.errorCurve, sim.bestStep, sim.minError) for the lab');
    } else {
      judge('the page\'s curve', sim09.diffError);
      ['forward', 'central'].forEach(function (method) {
        const low = lowest(sim09.errorCurve(method));
        if (!(Math.abs(Math.log10(low.h / TARGET[method])) <= Math.log10(5))) bad.push('the page\'s own grid puts the smallest ' + method + ' error at h = ' + low.h.toExponential(2));
        if (!(Math.abs(sim09.bestStep(method) / TARGET[method] - 1) < 1e-9)) bad.push('sim.bestStep("' + method + '") is ' + sim09.bestStep(method) + ', not ' + TARGET[method]);
        // the smallest error on the page's own grid, within a factor of 2 either way of the checker's
        if (!(sim09.minError(method) > 0 && Math.abs(Math.log(sim09.minError(method) / low.e)) <= Math.log(2))) bad.push('sim.minError("' + method + '") is ' + sim09.minError(method).toExponential(3) + ', not the smallest error on the page\'s curve (' + low.e.toExponential(3) + ')');
      });
      // on a grid of steps the page's error is never more than truncation plus the round-off bound
      let grid = 0;
      for (let k = 0; k <= 200; k++) {
        const h = Math.pow(10, -16 + k / 12.5);
        ['forward', 'central'].forEach(function (method) {
          grid++;
          const v = sim09.diffError(method, h);
          if (!(v >= 0 && v <= truncError(method, h) + 8 * roundoffBound(method, h))) bad.push('the page\'s ' + method + ' error at h = ' + h.toExponential(2) + ' is ' + v.toExponential(2) + ' — more than truncation plus round-off can explain');
        });
      }
      study.grid = grid;
    }
    // the table: every cell against truncation (within 2% where it dominates) and against round-off (where that dominates)
    const cells = page09 ? elementsWith(page09.content, 'data-diff') : [];
    let truncCells = 0, noiseCells = 0, noiseSpread = 0;
    const byMethod = { forward: [], central: [] };
    cells.forEach(function (el) {
      const method = el.value, h = Number(attrOf(el.attrs, 'data-h'));
      const p = printed(el.attrs);
      if (!byMethod[method]) { bad.push('data-diff="' + method + '" is not a difference method'); return; }
      byMethod[method].push(h);
      const T = truncError(method, h), R = roundoffBound(method, h);
      const slack = 0.6 * Math.pow(10, 1 - sigPrinted(p.text)) * Math.max(p.value, T); // the cell is printed to three significant digits
      if (!(p.value >= 0 && p.value <= T + 8 * R + slack)) bad.push('the table prints ' + p.text + ' for the ' + method + ' difference at h = ' + h + ' — more than truncation plus round-off can explain');
      if (T >= 20 * R) {
        truncCells++;
        if (!(Math.abs(p.value - T) <= Math.max(0.02 * T, 0.6 * Math.pow(10, 1 - sigPrinted(p.text)) * T))) bad.push('the table prints ' + p.text + ' for the ' + method + ' difference at h = ' + h + ', where the truncation error is ' + T.toExponential(3) + ' (allowed 2%)');
      } else if (R >= 20 * T) {
        noiseCells++;
        if (!(p.value >= 10 * T)) bad.push('the table prints ' + p.text + ' for the ' + method + ' difference at h = ' + h + ' — not round-off, since truncation there is only ' + T.toExponential(2));
        // round-off is noise: cell by cell only its size is predictable. The cell must print what the lab
        // plots (the page's own function, to the digits shown) and sit within a factor of 40 of the
        // checker's own sample of the same noise; the law itself is checked on the whole curves above
        const own = ownError(method, h);
        noiseSpread = Math.max(noiseSpread, Math.abs(Math.log10(p.value / own)));
        if (!(Math.abs(Math.log10(p.value / own)) <= Math.log10(40))) bad.push('the table prints ' + p.text + ' for the ' + method + ' difference at h = ' + h + '; the checker\'s own floating-point curve gives ' + own.toExponential(2) + ' there');
        if (sim09) {
          const lab = sim09.diffError(method, h);
          if (!(Math.abs(p.value - lab) <= 0.6 * Math.pow(10, 1 - sigPrinted(p.text)) * Math.max(p.value, lab) + 1e-15)) bad.push('the table prints ' + p.text + ' for the ' + method + ' difference at h = ' + h + ', while the lab computes ' + lab.toExponential(2));
        }
      }
    });
    ['forward', 'central'].forEach(function (method) {
      const hs = byMethod[method];
      if (hs.length < 10) bad.push('the error table prints only ' + hs.length + ' ' + method + ' cells');
      if (!hs.some(function (h) { return h >= 0.1; }) || !hs.some(function (h) { return h <= 1e-14; })) bad.push('the error table does not run from a large step to a tiny one for the ' + method + ' difference');
    });
    // the best steps and the smallest errors the page prints
    const bests = page09 ? elementsWith(page09.content, 'data-best') : [];
    ['forward', 'central'].forEach(function (method) {
      const mine = bests.filter(function (el) { return el.value === method; });
      if (!mine.length) { bad.push('the page never prints the best step for the ' + method + ' difference'); return; }
      mine.forEach(function (el) {
        const p = printed(el.attrs);
        if (!(p.value > 0 && Math.abs(Math.log10(p.value / TARGET[method])) < 0.001)) bad.push('the page prints the best ' + method + ' step as "' + p.text + '", not 10^' + Math.log10(TARGET[method]));
      });
    });
    const mins = page09 ? elementsWith(page09.content, 'data-min') : [];
    if (mins.length) {
      ['forward', 'central'].forEach(function (method) {
        const mine = mins.filter(function (el) { return el.value === method; });
        if (!mine.length) { bad.push('the page never prints the smallest error of the ' + method + ' difference'); return; }
        const p = printed(mine[0].attrs);
        const own = study['checker curve:' + method].e;
        if (!(p.value > 0 && Math.abs(Math.log10(p.value / own)) <= Math.log10(5))) bad.push('the page prints the smallest ' + method + ' error as "' + p.text + '"; the checker\'s curve bottoms at ' + own.toExponential(2));
      });
    } else bad.push('the page never prints how small the smallest error gets');
    const block = page09 ? elementsWith(page09.content, 'data-numerr')[0] : null;
    if (page09 && !block) bad.push('09-rates.html has no block tagged data-numerr');
    if (block) {
      const text = renderedText(block.html);
      if (!/forward error[^.]{0,80}proportional to h(?![²³])/i.test(text)) bad.push('data-numerr does not say the forward error is proportional to h');
      if (!/central error[^.]{0,80}proportional to h²/i.test(text)) bad.push('data-numerr does not say the central error is proportional to h²');
      if (!/round.off/i.test(text)) bad.push('data-numerr does not name round-off as what ends the improvement');
    }
    // generated: three readings of one quadratic; the forward estimate overshoots the central one by exactly k·h
    let generated = 0;
    const item = M9('num-difference');
    if (!item) bad.push('module 09 has no num-difference exercise');
    else {
      for (let s = 1; s <= 200; s++) {
        const p = item.gen(MP.rng(s));
        const q = p.params, sol = stripTags(p.solution);
        generated++;
        const h = decRat(q.h), yM = decRat(q.yM), y0 = decRat(q.y0), yP = decRat(q.yP);
        const fwd = ratDiv(ratSub(yP, y0), h), ctr = ratDiv(ratSub(yP, yM), ratMul(rat(2n), h));
        const kh = ratDiv(ratSub(fwd, ctr), rat(1n));                 // k·h
        const k = ratDiv(kh, h), d = ratDiv(ratSub(yP, yM), ratMul(rat(2n), h));
        const at = function (u) { return ratAdd(y0, ratAdd(ratMul(d, u), ratMul(k, ratMul(u, u)))); };
        if (!near(ratNum(at(h)), q.yP) || !near(ratNum(at(ratMul(rat(-1n), h))), q.yM)) {
          bad.push('num-difference seed ' + s + ': the three readings are not on one quadratic');
          break;
        }
        const over = MP.fmt(Number(ratNum(kh).toPrecision(6)));
        if (sol.indexOf(over) < 0) { bad.push('num-difference seed ' + s + ': the solution does not print the overshoot ' + over); break; }
      }
    }
    const cf = study['checker curve:forward'], cc = study['checker curve:central'];
    const pf = study['the page\'s curve:forward'], pc = study['the page\'s curve:central'];
    report('module 09 · (2) numerical derivatives: forward error ∝ h, central error ∝ h², round-off below the best step (' + cells.length + ' computed table cells, ' + (study.grid || 0) + ' lab values, ' + generated + ' generated problems)',
      bad.length === 0,
      bad.length === 0 && cf && cc && pf && pc
        ? 'checker curve: smallest error at h = ' + cf.h.toExponential(2) + ' forward and ' + cc.h.toExponential(2) + ' central (targets 10⁻⁸ and 10⁻⁵); log-log slopes ' + cf.slope.toFixed(3) + ' and ' + cc.slope.toFixed(3) +
          '; error at h = 10⁻¹⁶ is ' + sciText(cf.floor / cf.e) + '× and ' + sciText(cc.floor / cc.e) + '× the minimum. The page\'s own curve bottoms at ' + pf.h.toExponential(2) + ' and ' + pc.h.toExponential(2) +
          '; ' + truncCells + ' table cells match the truncation law within 2%, ' + noiseCells + ' are round-off (table and lab agree cell for cell, within a factor of ' + Math.pow(10, noiseSpread).toFixed(1) + ' of the checker\'s own noise); best steps printed as 10⁻⁸ and 10⁻⁵'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 09 (3) EXP. Exponential growth is dy/dt = ky — the rate is
          proportional to the amount — so the doubling time is ln 2 ÷ k.
          Both halves are checked with the checker's own ln and exp; every
          rate the page prints is checked against the rule of seventy, which
          must be shown where it drifts: about 1% long against a continuous
          rate at every rate, near exact at 2% a year compounded annually,
          and short by a growing share as the rate climbs. ---- */
  {
    const bad = MISSING09.slice();
    const L2 = ln2Indep();
    let laws = 0;
    [0.005, 0.02, 0.05, 0.125, 0.25, 0.5, 1, 2.5].forEach(function (k) {
      laws++;
      const T = L2 / k;
      if (Math.abs(expIndep(k * T) - 2) > 1e-12) bad.push('T = ln 2 ÷ k does not double y₀·e^(kt) for k = ' + k + ': e^(kT) = ' + expIndep(k * T));
    });
    // the rate is proportional to the amount: y′ = k·y for y = e^(kt)
    [0.05, 0.5, 2].forEach(function (k) {
      [0.3, 1, 2.6].forEach(function (t) {
        laws++;
        const y = expIndep(k * t), h = 1e-5;
        const dydt = (expIndep(k * (t + h)) - expIndep(k * (t - h))) / (2 * h);
        if (Math.abs(dydt - k * y) > 1e-9 * Math.abs(k * y)) bad.push('d/dt e^(kt) is not k·e^(kt) at k = ' + k + ', t = ' + t);
      });
    });
    const block = page09 ? elementsWith(page09.content, 'data-rule70')[0] : null;
    let cells = 0, contCells = 0;
    const drift = [];
    if (page09 && !block) bad.push('09-rates.html has no block tagged data-rule70');
    if (block) {
      const text = renderedText(block.html);
      const main = /<main\b[\s\S]*<\/main>/.exec(page09.content);
      if (!/rate of growth is proportional to the amount/i.test(renderedText(main ? main[0] : page09.content))) bad.push('09-rates.html does not say the rate of growth is proportional to the amount');
      if (!/ln 2 ÷ k/i.test(text)) bad.push('data-rule70 does not give the doubling time as ln 2 ÷ k');
      if (!/drift/i.test(text)) bad.push('data-rule70 does not say where the rule of seventy drifts');
      elementsWith(block.html, 'data-rule70-cell').forEach(function (el) {
        const r = Number(attrOf(el.attrs, 'data-rate'));
        const p = printed(el.attrs);
        const rule = 70 / r, exact = L2 / lnIndep(1 + r / 100);
        const kind = el.value;
        cells++;
        const want = kind === 'rule' ? rule : kind === 'exact' ? exact : 100 * Math.abs(rule - exact) / exact;
        if (!(Math.abs(p.value - want) <= 0.006 * Math.max(1e-9, Math.abs(want)) + (kind === 'off' ? 0.006 * want : 0))) bad.push('the rule-of-seventy table prints ' + p.text + ' ("' + p.expr + '") where ' + kind + ' at r = ' + r + '% a year is ' + want);
        if (kind === 'exact' && Math.abs(expIndep(exact * lnIndep(1 + r / 100)) - 2) > 1e-12) bad.push('(1 + r/100)^T is not 2 at r = ' + r + '%');
        if (kind === 'off') {
          const dir = attrOf(el.attrs, 'data-dir');
          const sign = rule > exact ? 'long' : 'short';
          if (dir !== sign) bad.push('at r = ' + r + '% the rule of seventy is ' + sign + ' of the exact time, but the table says "too ' + dir + '"');
          const after = plainText(block.html.slice(block.html.indexOf(el.source) + el.source.length));
          if (!new RegExp('^%\\s*too\\s*' + dir).test(after)) bad.push('at r = ' + r + '% the table does not read "% too ' + dir + '" next to its number: "' + after.slice(0, 30) + '"');
          drift.push({ r: r, off: want, sign: sign });
        }
      });
      const offs = drift.slice().sort(function (a, b2) { return a.r - b2.r; });
      if (offs.length < 5) bad.push('the rule-of-seventy table compares only ' + offs.length + ' rates');
      else {
        if (!(offs[0].r <= 2 && offs[offs.length - 1].r >= 20)) bad.push('the rule-of-seventy table must run from a small rate (2% a year or less) to a large one (20% or more)');
        const small = offs.filter(function (o) { return o.r <= 2; }), large = offs.filter(function (o) { return o.r >= 5; });
        if (!small.length || !small.every(function (o) { return o.off < 0.5; })) bad.push('the rule of seventy is not shown as close to exact at small rates');
        if (!large.length || !large.every(function (o) { return o.sign === 'short'; })) bad.push('the rule of seventy is not shown falling short at large rates');
        for (let i = 1; i < large.length; i++) {
          if (!(large[i].off > large[i - 1].off)) bad.push('the rule of seventy does not drift further as the rate climbs: ' + large[i - 1].r + '% → ' + large[i].r + '%');
        }
      }
      if (!calcValues(block.html).some(function (cv) { return near(cv.value, 100 * L2); })) bad.push('data-rule70 does not print 100·ln 2 = ' + (100 * L2).toFixed(4) + ' from a data-calc expression');
      // against a continuous rate the rule is long by the same share at every rate printed
      const conts = elementsWith(block.html, 'data-cont');
      const contOff = [];
      conts.forEach(function (el) {
        const r = Number(attrOf(el.attrs, 'data-rate')), p = printed(el.attrs);
        contCells++;
        if (el.value === 'exact' && !(Math.abs(p.value - L2 / (r / 100)) <= 0.006 * Math.abs(L2 / (r / 100)) + 0.006 * Math.abs(L2 / (r / 100)) * 0.5)) bad.push('the continuous doubling time at k = ' + r + '% a year is printed as ' + p.text);
        if (el.value === 'rule' && !(Math.abs(p.value - 70 / r) <= 0.006 * Math.abs(70 / r))) bad.push('the rule of seventy at ' + r + '% a year is printed as ' + p.text);
        if (el.value === 'off') contOff.push(p.value);
      });
      const theory = 100 * (70 / (100 * L2) - 1);
      if (contOff.length < 2) bad.push('data-rule70 does not compare the rule with a continuous rate at two rates (data-cont spans)');
      contOff.forEach(function (v) { if (Math.abs(v - theory) > 0.05) bad.push('against a continuous rate the rule of seventy is ' + theory.toFixed(4) + '% long at every rate; the page prints ' + v); });
    }
    // generated: every doubling time the exercises grade really doubles
    let generated = 0;
    [['exp-doubling', function (p) {
      const q = p.params;
      if (q.family === 'inverse') return { g: p.answer * q.T, target: 2 };
      if (q.family === 'half-life') return { g: q.k * p.answer, target: 0.5 };
      return { g: q.k * p.answer, target: q.F };
    }], ['exp-rule70', function (p) {
      const q = p.params;
      if (q.family === 'rule') return null; // the rule's own figure — a shortcut, checked against the exact time in its solution
      const T = q.family === 'gap' ? p.answer + 70 / q.r : p.answer;
      return { g: T * lnIndep(1 + q.r / 100), target: 2 };
    }]].forEach(function (pair) {
      const it = M9(pair[0]);
      if (!it) { bad.push('module 09 has no ' + pair[0] + ' exercise'); return; }
      for (let s = 1; s <= 200; s++) {
        const p = it.gen(MP.rng(s));
        generated++;
        const law = pair[1](p);
        if (!law) {
          // the shortcut's solution must still print the exact doubling time
          const q = p.params, exact = L2 / lnIndep(1 + q.r / 100);
          if (stripTags(p.solution).indexOf(MP.fmt(Number(exact.toPrecision(4)))) < 0) { bad.push(pair[0] + ' seed ' + s + ': the rule-of-seventy solution does not print the exact doubling time ' + MP.fmt(exact, 4)); break; }
          continue;
        }
        if (Math.abs(expIndep(law.g) - law.target) > 1e-9 * law.target) { bad.push(pair[0] + ' seed ' + s + ': the graded time does not multiply the amount by ' + law.target + ': e^(' + law.g + ') = ' + expIndep(law.g)); break; }
      }
    });
    const at = function (r) { const d = drift.find(function (o) { return o.r === r; }); return d ? d.off.toFixed(2) + '% ' + d.sign : '?'; };
    report('module 09 · (3) growth rate ∝ amount ⇒ doubling time ln 2 ÷ k; the rule of seventy checked against it (' + laws + ' laws, ' + cells + ' table cells, ' + contCells + ' continuous-rate cells, ' + generated + ' generated problems)',
      bad.length === 0,
      bad.length === 0
        ? 'ln 2 ÷ k doubles at every rate tested; the rule of 70 is ' + (100 * (70 / (100 * L2) - 1)).toFixed(2) + '% long against a continuous rate at every rate, ' + at(2) + ' at 2% a year, and falls short by more and more: ' + at(5) + ' at 5%, ' + at(10) + ' at 10%, ' + at(20) + ' at 20%, ' + at(50) + ' at 50% a year'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 09 (4) SHAPE. “Logistic” and “exponential” are mechanisms, not
          looks. Wherever the words appear — on the page or in a generated
          problem — the sentence must name the mechanism or the caveat; the
          page must say outright that not every fast rise is exponential and
          not every S-curve is logistic; the doubling times that tell the
          three rises apart are recomputed in closed form and through the
          lab's own bisection; and the links back to module 04's S-curve and
          forward to modules 10 and 11 must land on real content. ---- */
  {
    const bad = MISSING09.slice();
    const LOGISTIC_OK = /room|x\s*[·*]?\s*\(1\s*[−-]\s*x\)|r\s*[·×*]\s*x|module\s+(?:04|10|11|12)\b|not every|not by itself|by construction|before calling|\bcalling\b/i;
    const EXP_CLAIM = /\b(?:is|are|was|were|be|being|counts? as|qualifies as)\s+(?:(?:purely|truly|genuinely|simply|just)\s+)?exponential\b|\bgrows?\s+exponentially\b|\bexponential (?:growth|rise)\b/i;
    const EXP_OK = /proportional|constant doubling|fixed percentage|(?:dN|dP|dy)\/dt\s*=\s*k|\be\^\(?k|\bnot\b|\bnever\b|\bonly\b|\bif\b|\bwhen\b|\bunless\b|whether|\bbefore\b|\bcall|\bname|steepens like|at first|looks?|seems?|appears?|\bmeans\b|defin|\bterm\b|\blabel/i;
    let sentences = 0, logisticMentions = 0, exponentialClaims = 0;
    const scan = function (html, label) {
      plainText(html).split(/(?<=[.!?\u2026])\s+/).forEach(function (s) {
        sentences++;
        if (/logistic/i.test(s)) {
          logisticMentions++;
          if (!LOGISTIC_OK.test(s)) bad.push(label + ': calls something logistic without naming the mechanism: "' + s.trim().slice(0, 90) + '"');
        }
        if (EXP_CLAIM.test(s)) {
          exponentialClaims++;
          if (!EXP_OK.test(s)) bad.push(label + ': calls something exponential without saying what makes it so: "' + s.trim().slice(0, 90) + '"');
        }
      });
    };
    if (page09) {
      const main = /<main\b[\s\S]*<\/main>/.exec(page09.content);
      scan((main ? main[0] : page09.content).replace(/&amp;/g, '&'), '09-rates.html');
    }
    gens09().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (p) scan(p.prompt + ' ' + p.solution, pair[1] + ' seed ' + s);
      }
    });
    // closed forms, checked against the definition f(t0 + T) = 2·f(t0)
    const LN2 = ln2Indep(), SQ2 = sqrt2Indep();
    const shapeFns = {
      doubling: function (t) { return expIndep(t * lnIndep(4)); },
      square: function (t) { return t * t; },
      scurve: function (t) { return 64 / (1 + 63 * expIndep(-t * LN2)); }
    };
    const doubleOf = {
      doubling: function () { return LN2 / lnIndep(4); },
      square: function (t0) { return t0 * (SQ2 - 1); },
      scurve: function (t0) { const room = 63 - expIndep(t0 * LN2); return room > 1e-9 * 63 ? -lnIndep(room / 126) / LN2 : null; }
    };
    // the normal cumulative curve the page places beside the logistic one: middle where the logistic curve reaches half,
    // spread matched to its steepest climb (max slope ln 2 × 64 ÷ 4 = 64 ÷ (σ √(2π)))
    const heron = function (x) { let g = x; for (let k = 0; k < 80; k++) g = (g + x / g) / 2; return g; };
    const NC_MID = lnIndep(63) / LN2, NC_SD = 4 / (LN2 * heron(2 * piIndep()));
    shapeFns.normal = function (t) { return 64 * normCdfIndep((t - NC_MID) / NC_SD); };
    doubleOf.normal = function (t0) {
      const f = shapeFns.normal, target = 2 * f(t0);
      if (target >= 64 * (1 - 1e-9) || f(40) < target) return null;
      let lo = 0, hi = 40;
      for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (f(t0 + mid) < target) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    };
    let closed = 0;
    [['doubling', 3], ['square', 4], ['square', 9], ['scurve', 1], ['scurve', 5]].forEach(function (pair) {
      closed++;
      const T = doubleOf[pair[0]](pair[1]), f = shapeFns[pair[0]];
      if (T === null || Math.abs(f(pair[1] + T) - 2 * f(pair[1])) > 1e-9 * f(pair[1])) bad.push('the closed-form doubling time of the ' + pair[0] + ' curve from t = ' + pair[1] + ' does not double it');
    });
    closed++;
    // the S-curve never doubles once more than half its ceiling is reached
    if (!(doubleOf.scurve(6) === null && doubleOf.scurve(12) === null && shapeFns.scurve(6) > 32 && shapeFns.scurve(12) > shapeFns.scurve(6) && shapeFns.scurve(12) < 64)) {
      bad.push('the S-curve doubles from t = 6 days — it does not level off as claimed');
    }
    let replayed = 0;
    if (!sim09 || typeof sim09.doubleTime !== 'function') bad.push('module 09 registers no doubleTime function (sim.doubleTime) for the lab');
    else {
      [['doubling', [1, 3, 9]], ['square', [1, 2.5, 9]], ['scurve', [0, 2, 5.5]], ['normal', [0, 2, 5.5]]].forEach(function (pair) {
        pair[1].forEach(function (t0) {
          replayed++;
          const got = sim09.doubleTime(shapeFns[pair[0]], t0, 500), want = doubleOf[pair[0]](t0);
          if (!(got !== null && Math.abs(got - want) <= 1e-6 * Math.max(1, want))) bad.push('sim.doubleTime(' + pair[0] + ', ' + t0 + ') gives ' + got + ', the closed form is ' + want);
        });
      });
      replayed++;
      if (sim09.doubleTime(shapeFns.scurve, 6, 500) !== null) bad.push('sim.doubleTime finds the S-curve doubling from t = 6 days');
      replayed++;
      if (sim09.doubleTime(shapeFns.square, 0, 500) !== null) bad.push('sim.doubleTime doubles the square of time from t = 0');
      replayed++;
      if (sim09.doubleTime(shapeFns.normal, 6, 500) !== null) bad.push('sim.doubleTime finds the normal cumulative curve doubling from t = 6 days');
    }
    // the page's table
    const block = page09 ? elementsWith(page09.content, 'data-shapes')[0] : null;
    let cells = 0, rows = 0;
    if (page09 && !block) bad.push('09-rates.html has no block tagged data-shapes');
    if (block) {
      const main = /<main\b[\s\S]*<\/main>/.exec(page09.content);
      const pageText = stripTags(main ? main[0] : page09.content);
      if (!/not every (?:fast rise|steep rise|fast[- ]growing)[^.]{0,60}exponential/i.test(pageText)) bad.push('09-rates.html does not say that not every fast rise is exponential');
      if (!/not every S[- ]curve[^.]{0,80}logistic/i.test(pageText)) bad.push('09-rates.html does not say that not every S-curve is logistic');
      if (!/64 ÷ \(1 \+ 63 × 2⁻ᵗ\)/.test(plainText(block.html))) bad.push('data-shapes does not state the S-curve 64 ÷ (1 + 63 × 2⁻ᵗ) the checker recomputes');
      elementsWith(block.html, 'data-double').forEach(function (el) {
        const t0 = Number(attrOf(el.attrs, 'data-t0')), p = printed(el.attrs);
        const want = doubleOf[el.value](t0);
        cells++;
        if (want === null || !closePrinted(p, want)) bad.push('the doubling time of the ' + el.value + ' curve from t = ' + t0 + ' days is printed as ' + p.text + ', not ' + (want === null ? 'impossible' : want.toFixed(4)));
      });
      const mid = elementsWith(block.html, 'data-shape-mid').map(function (el) { return printed(el.attrs); });
      if (!mid.length || !closePrinted(mid[0], lnIndep(63) / LN2)) bad.push('the page does not print the midpoint ln 63 ÷ ln 2 = ' + (lnIndep(63) / LN2).toFixed(4) + ' days of the S-curve');
      const rowEls = elementsWith(block.html, 'data-shape-row');
      rows = rowEls.length;
      rowEls.forEach(function (row) {
        const t0 = Number(row.value), rowText = plainText(row.html);
        ['doubling', 'square', 'scurve'].forEach(function (kind) {
          const prints = new RegExp('data-double="' + kind + '"').test(row.html);
          const can = doubleOf[kind](t0) !== null;
          if (prints && !can) bad.push('the ' + kind + ' curve is printed as doubling from t = ' + t0 + ' days, where it cannot');
          if (!prints && can && kind !== 'scurve') bad.push('the ' + kind + ' curve prints no doubling time from t = ' + t0 + ' days');
        });
        if (!/data-double="scurve"/.test(row.html) && !/\bnever\b/.test(rowText)) bad.push('the S-curve cell at t = ' + t0 + ' days neither prints a doubling time nor says "never"');
        if (/data-double="scurve"/.test(row.html) && /\bnever\b/.test(rowText)) bad.push('the S-curve cell at t = ' + t0 + ' days says "never" and prints a time');
      });
      if (rows < 3) bad.push('the doubling-time table compares fewer than three starting days');
      else if (!rowEls.some(function (row) { return /\bnever\b/.test(plainText(row.html)); })) bad.push('the doubling-time table never shows the S-curve ceasing to double');
    }
    // the example's own S-curve IS a logistic curve; the map is its step-by-step cousin; an S-curve that is NOT logistic is shown
    const two = page09 ? elementsWith(page09.content, 'data-shape-two')[0] : null;
    const main09 = page09 ? stripTags((/<main\b[\s\S]*<\/main>/.exec(page09.content) || [page09.content])[0]) : '';
    if (!/64 ÷ \(1 \+ 63 × 2⁻ᵗ\)[^.]{0,160}\bis exactly one/.test(main09)) bad.push('the page does not say that the example S-curve 64 ÷ (1 + 63 × 2⁻ᵗ) is exactly a logistic curve');
    if (!/logistic map\. There the next value itself, not the growth, is proportional to the amount times the room left; it can climb in an S-curve too, and it can also oscillate or go chaotic/.test(main09)) bad.push('the page does not tell the logistic map from the logistic curve, or say that it can oscillate or go chaotic');
    if (/the one S-curve here that is logistic by construction/i.test(main09)) bad.push('the page still calls the logistic map the one S-curve here that is logistic by construction');
    let twoRows = 0, twoCells = 0, growthGap = null;
    if (!two) bad.push('09-rates.html has no worked example tagged data-shape-two showing an S-curve that is not logistic');
    else {
      const logi = function (t) { return 64 / (1 + 63 * expIndep(-t * LN2)); };
      const rowsTwo = elementsWith(two.html, 'data-shape-two-row').map(function (row) { return { t: Number(row.value), html: row.html }; }).sort(function (a, b2) { return a.t - b2.t; });
      twoRows = rowsTwo.length;
      const series = { logi: [], norm: [] };
      rowsTwo.forEach(function (row) {
        const t = row.t;
        elementsWith(row.html, 'data-calc').forEach(function (el) {
          const expr = attrOf(el.attrs, 'data-calc'), p = printed(el.attrs), isLogi = /logiCells/.test(expr);
          if (!isLogi && !/ncCells/.test(expr)) return;
          const want = isLogi ? logi(t) : shapeFns.normal(t);
          twoCells++;
          (isLogi ? series.logi : series.norm).push(want);
          if (!closePrinted(p, want)) bad.push('the ' + (isLogi ? 'logistic' : 'normal cumulative') + ' curve at t = ' + t + ' days is printed as ' + p.text + ' cells, not ' + want.toFixed(3));
        });
      });
      if (twoRows < 5) bad.push('the two-rules table compares fewer than five days');
      // both S-shaped: rising, settling at 64, steepest in the middle; and not the same curve
      ['logi', 'norm'].forEach(function (key) {
        const v = series[key];
        if (v.length < 5) { bad.push('the two-rules table prints fewer than five values for the ' + key + ' curve'); return; }
        let rising = true;
        for (let k = 1; k < v.length; k++) if (!(v[k] > v[k - 1])) rising = false;
        const steps = [];
        for (let k = 1; k < v.length; k++) steps.push(v[k] - v[k - 1]);
        const steepest = steps.indexOf(Math.max.apply(null, steps));
        if (!rising || !(v[v.length - 1] > 64 * 0.98) || steepest < 1 || steepest > steps.length - 2 || !(steps[0] < steps[steepest] && steps[steps.length - 1] < steps[steepest])) bad.push('the ' + key + ' column of the two-rules table is not an S settling at 64 cells');
      });
      if (series.logi.length && series.norm.length) {
        const gaps = series.logi.map(function (v, k) { return Math.abs(v - series.norm[k]) / v; });
        if (!(Math.max.apply(null, gaps) > 0.15)) bad.push('the logistic and normal cumulative columns of the two-rules table are the same curve to within 15%');
      }
      // the rule is the test: growth per cell against ln 2 × room left ÷ 64
      const L3 = logi(3), N3 = shapeFns.normal(3);
      const gL = (logi(3.01) - logi(2.99)) / 0.02 / L3, rL = LN2 * (1 - L3 / 64), gN = (shapeFns.normal(3.01) - shapeFns.normal(2.99)) / 0.02 / N3, rN = LN2 * (1 - N3 / 64);
      const at = function (re, want, what) {
        const el = elementsWith(two.html, 'data-calc').find(function (e) { return re.test(attrOf(e.attrs, 'data-calc')); });
        if (!el) { bad.push('the two-rules example does not print ' + what); return; }
        twoCells++;
        const p = printed(el.attrs);
        if (!closePrinted(p, want)) bad.push(what + ' is printed as ' + p.text + ', not ' + want.toFixed(3));
      };
      at(/logiCells\(3\.01\)/, gL, 'the logistic curve\u2019s measured growth per cell at t = 3 days');
      at(/ln\(2\)\*\(1 - logiCells\(3\)\/64\)/, rL, 'the growth the room-left rule allows the logistic curve at t = 3 days');
      at(/ncCells\(3\.01\)/, gN, 'the normal cumulative curve\u2019s measured growth per cell at t = 3 days');
      at(/ln\(2\)\*\(1 - ncCells\(3\)\/64\)/, rN, 'the growth the room-left rule allows the normal cumulative curve at t = 3 days');
      growthGap = Math.abs(gN - rN) / rN;
      if (!(Math.abs(gL - rL) <= 0.005 * rL)) bad.push('the logistic curve does not follow the room-left rule to 0.5% (measured ' + gL.toFixed(4) + ', rule ' + rL.toFixed(4) + ')');
      if (!(growthGap >= 0.15)) bad.push('the normal cumulative curve follows the room-left rule within 15% — it would pass for logistic (measured ' + gN.toFixed(4) + ', rule ' + rN.toFixed(4) + ')');
      at(/ln\(63\)\/ln\(2\)/, NC_MID, 'the middle of the normal cumulative curve');
      at(/4\/\(ln\(2\)\*sqrt\(2\*pi\)\)/, NC_SD, 'the spread of the normal cumulative curve');
    }
    // the cross-references, and what they point to
    const mods = (ctx && ctx.MODULES) || [];
    const cat = function (id) { return mods.find(function (m) { return m.id === id; }) || null; };
    const c04 = cat('04'), c09 = cat('09'), c10 = cat('10'), c11 = cat('11'), c12 = cat('12');
    if (!c04 || !c09 || !c10 || !c11 || !c12) bad.push('catalogue entries 04, 09, 10, 11 or 12 are missing');
    else {
      if (c09.built !== true) bad.push('catalogue entry 09 is not marked built: true');
      if (c11.built !== true) bad.push('catalogue entry 11 is not marked built: true');
      if (c12.built !== true) bad.push('catalogue entry 12 is not marked built: true');
      if (c12.prereqs.join() !== '05,11') bad.push('catalogue entry 12 has prereqs ' + c12.prereqs.join() + ', expected 05,11');
      if (!/logistic map/i.test(c12.title) || !/chaos/i.test(c12.title)) bad.push('the catalogue title of module 12 does not match the cross-references');
      if (c09.prereqs.join() !== '03,04') bad.push('catalogue entry 09 has prereqs ' + c09.prereqs.join() + ', expected 03,04');
      if (c10.prereqs.indexOf('09') < 0) bad.push('catalogue entry 10 does not list 09 as a prerequisite');
      if (c11.prereqs.indexOf('09') < 0) bad.push('catalogue entry 11 does not list 09 as a prerequisite');
      if (!/feedback & epidemics/i.test(c10.title) || !/dynamical systems/i.test(c11.title) || !/exponentials/i.test(c04.title)) bad.push('the catalogue titles of modules 04, 10 and 11 do not match the cross-references');
      const page04 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '04-exponentials.html'; });
      const t4 = page04 ? stripTags(page04.content) : '';
      if (!/S-curve/.test(t4) || !/logistic map/i.test(t4)) bad.push('module 04 does not contain the S-curve grown from the logistic map that module 09 points back to');
    }
    if (page09) {
      const main = /<main\b[\s\S]*<\/main>/.exec(page09.content);
      const text = stripTags(main ? main[0] : page09.content);
      [[/module\s+04\s*\([^)]*\)[^.]{0,220}S-curve|S-curve[^.]{0,220}module\s+04\s*\([^)]*\)/i, 'a back-link to module 04 in the sentence about its S-curve'],
       [/module\s+10\s*\(/i, 'a forward link to module 10'],
       [/module\s+11\s*\(/i, 'a forward link to module 11']].forEach(function (pair) {
        if (!pair[0].test(text)) bad.push('09-rates.html lacks ' + pair[1]);
      });
    }
    report('module 09 · (4) not every S-curve is logistic, not every fast rise is exponential; cross-references land (' + sentences + ' sentences swept, ' + logisticMentions + ' mention logistic, ' + exponentialClaims + ' claim exponential; ' + (closed + cells) + ' computed doubling times, ' + replayed + ' lab values replayed; ' + twoRows + ' rows comparing a logistic with a normal cumulative S-curve, ' + twoCells + ' values recomputed)',
      bad.length === 0,
      bad.length === 0
        ? 'every mention of "logistic" names the room-left mechanism or points to module 04, 10, 11 or 12; every "exponential" names rate ∝ amount; the example S-curve is exactly a logistic curve, the map is its step-by-step cousin, and the normal cumulative S-curve grows ' + (100 * growthGap).toFixed(0) + '% faster than the room-left rule allows (so it is not logistic); doubling from t = 1 day takes ' + doubleOf.doubling(1).toFixed(2) + ' days for the doubling culture, ' + doubleOf.square(1).toFixed(4) + ' for the square of time, ' + doubleOf.scurve(1).toFixed(4) + ' for the S-curve — and never from t = 9 days; links to module 04 (S-curve), 10 and 11 verified'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 09 (5) UNITS. A rate printed without its units is not a rate.
          On 09-rates.html and in every generated problem, every number
          either carries a unit, or is declared unitless, or sits inside a
          formula (the units scanner in this file); every lab readout
          carries its unit in the static page, so the script that fills in
          the number cannot drop it; a growth rate in percent names its
          period; and every graded rate declares its unit and prints its
          answer with it. ---- */
  {
    const bad = MISSING09.slice();
    let pageNumbers = 0, texts = 0, graded = 0;
    if (page09) {
      const main = /<main\b[\s\S]*<\/main>/.exec(page09.content);
      const mainHtml = main ? main[0] : page09.content;
      pageNumbers = numSpans(mainHtml).length;
      unitProblems(mainHtml).forEach(function (p) { bad.push('09-rates.html prints a number without its unit: ' + p); });
      readoutProblems(mainHtml).forEach(function (p) { bad.push('09-rates.html: ' + p); });
      periodProblems(mainHtml).forEach(function (p) { bad.push('09-rates.html states a growth rate in percent without its period: ' + p); });
      if (pageNumbers < 60) bad.push('only ' + pageNumbers + ' numbers were scanned on 09-rates.html — too few for the rule to have seen the page');
    }
    const unitFollows = function (after, unit) {
      const have = String(after).split(/\s+/), want = String(unit).split(/\s+/);
      const same = function (a, b) { a = String(a).replace(/s$/, ''); b = String(b).replace(/s$/, ''); return a === b; };
      return want.every(function (w, i) { return have[i] !== undefined && same(have[i], w); });
    };
    const esc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    if (!mod09) bad.push('module 09 is not registered');
    gens09().forEach(function (pair) {
      for (let s = 1; s <= 200; s++) {
        const p = pair[0](MP.rng(s));
        if (!p) continue;
        [p.prompt, p.solution].forEach(function (t, i) {
          texts++;
          unitProblems(t).forEach(function (x) { bad.push(pair[1] + ' seed ' + s + ' ' + (i ? 'solution' : 'prompt') + ': ' + x); });
        });
        periodProblems(p.prompt + ' ' + p.solution).forEach(function (x) { bad.push(pair[1] + ' seed ' + s + ': a growth rate in percent without its period: ' + x); });
        if (Array.isArray(p.outcomes)) continue; // word drills print no number to grade
        graded++;
        const exp = expectedFor(p);
        if (!exp) continue;
        if (typeof p.unit !== 'string' || !p.unit.trim()) { bad.push(pair[1] + ' seed ' + s + ': a rate is asked for but the problem declares no unit'); continue; }
        // the solution prints the graded value followed by its unit
        const sol = plainText(p.solution);
        const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v), MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3))), MP.fmt(Number(exp.v.toPrecision(4)))].filter(Boolean);
        // the unit is up to three plain words ("°C per second"); an operator after the number ends the match
        const re = new RegExp('(^|[^0-9.])(?:' + needles.map(esc).join('|') + ')\\s*([^\\s,.;)=×÷+−^]+(?:\\s+[^\\s,.;)=×÷+−^]+){0,2})(?![\\w/²³°])', 'g');
        let found = false, m;
        while (!found && (m = re.exec(sol)) !== null) found = unitFollows(m[2], p.unit);
        if (!found) bad.push(pair[1] + ' seed ' + s + ': the solution does not print the answer ' + MP.fmt(exp.v) + ' followed by its unit ("' + p.unit + '")');
      }
    });
    report('module 09 · (5) every rate prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded rates)',
      bad.length === 0,
      bad.length === 0
        ? 'every number on the page and in ' + texts + ' generated prompts and solutions carries a unit, is declared unitless, or sits inside a formula; every lab readout carries its unit in the static page; growth rates in percent name their period; every graded rate declares its unit and its solution prints the answer with it'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- 09 (6) EULER. Euler's method on dy/dt = y against e^t: its error
          at t = 1 halves when the step halves. The checker's own loop is
          run at 5 to 10 240 steps; every estimate, error and ratio the page
          prints is recomputed; the lab's Euler function is replayed; and
          all 200 generated halving problems land within 3% of half. ---- */
  {
    const bad = MISSING09.slice();
    const E1 = expIndep(1);
    const ownEuler = function (slope, y0, h, n) { let t = 0, y = y0; for (let i = 0; i < n; i++) { y = y + h * slope(t, y); t = (i + 1) * h; } return y; };
    const grow = function (t, y) { return y; };
    const errAt = function (n) { return Math.abs(E1 - ownEuler(grow, 1, 1 / n, n)); };
    const NS = [5, 10, 20, 40, 80, 160, 320, 640, 1280, 2560, 5120, 10240];
    let halvings = 0, finest = NaN, coarsest = NaN;
    let previous = NaN;
    for (let i = 0; i < NS.length - 1; i++) {
      halvings++;
      const ratio = errAt(NS[i]) / errAt(NS[i + 1]);
      if (!(ratio > 1.8 && ratio < 2)) bad.push('halving the step from ' + NS[i] + ' to ' + NS[i + 1] + ' steps divides the error by ' + ratio.toFixed(4) + ' — not about 2');
      if (NS[i] >= 20 && !(Math.abs(ratio / 2 - 1) <= 0.025)) bad.push('from ' + NS[i] + ' to ' + NS[i + 1] + ' steps the error does not halve within 2.5% (ratio ' + ratio.toFixed(4) + ')');
      if (!Number.isNaN(previous) && !(ratio > previous)) bad.push('the error ratio does not climb toward 2 as the step shrinks');
      previous = ratio;
    }
    halvings++;
    finest = errAt(5120) / errAt(10240);
    coarsest = errAt(5) / errAt(10);
    if (!(Math.abs(finest / 2 - 1) <= 0.0003)) bad.push('at 5120 → 10 240 steps the error ratio is ' + finest + ' — not 2 within 0.03%');
    if (!(Math.abs(ownEuler(grow, 1, 1 / 40, 40) - Math.pow(1 + 1 / 40, 40)) < 1e-12)) bad.push('the checker\'s own loop disagrees with (1 + 1/n)ⁿ');
    // the page's table
    const cells = page09 ? elementsWith(page09.content, 'data-euler-cell') : [];
    const ratios = [], stepsSeen = [];
    cells.forEach(function (el) {
      const n = Number(attrOf(el.attrs, 'data-steps')), p = printed(el.attrs);
      if (el.value === 'estimate' || el.value === 'error') {
        if (stepsSeen.indexOf(n) < 0) stepsSeen.push(n);
        const want = el.value === 'estimate' ? Math.pow(1 + 1 / n, n) : Math.abs(E1 - Math.pow(1 + 1 / n, n));
        if (!closePrinted(p, want)) bad.push('the Euler table prints ' + p.text + ' for the ' + el.value + ' at ' + n + ' steps; it is ' + want);
      } else if (el.value === 'ratio') {
        const m = Number(attrOf(el.attrs, 'data-steps-next'));
        const want = errAt(n) / errAt(m);
        if (m !== 2 * n) bad.push('the row with ' + n + ' steps compares its error with ' + m + ' steps — not twice as many');
        if (!closePrinted(p, want)) bad.push('the Euler table prints the error ratio ' + p.text + ' for ' + n + ' → ' + m + ' steps; it is ' + want.toFixed(4));
        if (!(p.value > 1.8 && p.value < 2)) bad.push('the error ratio for ' + n + ' → ' + m + ' steps is printed as ' + p.text + ' — not below 2 and approaching it');
        ratios.push({ n: n, value: p.value });
      } else bad.push('unknown data-euler-cell="' + el.value + '"');
    });
    const bySize = ratios.slice().sort(function (a, b2) { return a.n - b2.n; });
    for (let i = 1; i < bySize.length; i++) {
      if (!(bySize[i].value > bySize[i - 1].value)) bad.push('the printed error ratios do not climb toward 2 as the step shrinks');
    }
    if (ratios.length < 5) bad.push('the Euler table prints only ' + ratios.length + ' error ratios');
    else if (!(bySize[0].n <= 10 && bySize[bySize.length - 1].n >= 320)) bad.push('the Euler table must run from about 10 steps to at least 320');
    const block = page09 ? elementsWith(page09.content, 'data-euler')[0] : null;
    if (page09 && !block) bad.push('09-rates.html has no block tagged data-euler');
    if (block && !/step halves,? the error halves/i.test(renderedText(block.html))) bad.push('data-euler does not say that halving the step halves the error');
    // the lab's Euler function, replayed step by step on five equations
    let replayed = 0;
    if (!sim09 || typeof sim09.euler !== 'function') bad.push('module 09 registers no Euler function (sim.euler) for the lab');
    else {
      [[grow, 0, 1, 1 / 40, 40], [function (t, y) { return 2 * y; }, 0, 1, 0.05, 10], [function (t, y) { return t; }, 0, 0, 0.25, 4],
       [grow, 2, 4, 0.2, 1], [function (t, y) { return 0.5 * t - y; }, 1, 3, 0.1, 30]].forEach(function (cs) {
        const pts = sim09.euler(cs[0], cs[1], cs[2], cs[3], cs[4]);
        replayed++;
        let t = cs[1], y = cs[2], faults = pts.length !== cs[4] + 1 || pts[0].t !== cs[1] || pts[0].y !== cs[2] ? 1 : 0;
        for (let i = 0; i < cs[4]; i++) {
          y = y + cs[3] * cs[0](t, y);
          t = cs[1] + (i + 1) * cs[3];
          if (Math.abs(pts[i + 1].y - y) > 1e-12 * Math.max(1, Math.abs(y)) || Math.abs(pts[i + 1].t - t) > 1e-12) faults++;
        }
        if (faults) bad.push('sim.euler disagrees with the checker\'s own loop on ' + cs[4] + ' steps');
      });
    }
    // generated: in every halving problem the true error with twice the steps is within 3% of half
    let generated = 0, worstShare = 0;
    const halving = M9('euler-halving');
    if (!halving) bad.push('module 09 has no euler-halving exercise');
    else {
      for (let s = 1; s <= 200; s++) {
        const p = halving.gen(MP.rng(s));
        generated++;
        const n = p.params.n;
        const share = errAt(2 * n) / (errAt(n) / 2);
        worstShare = Math.max(worstShare, Math.abs(share - 1));
        if (!(Math.abs(share - 1) <= 0.03)) { bad.push('euler-halving seed ' + s + ': with ' + n + ' steps the error does not halve when the step halves (' + (100 * share).toFixed(1) + '% of half)'); break; }
        if (!(p.tol >= 0.02 * p.answer && p.tol <= 0.05 * p.answer)) bad.push('euler-halving seed ' + s + ': the tolerance must admit the true halved error (within 2%) without accepting the unhalved one');
        // and what it states is what the checker computes: the estimate, the error with n and with 2n steps
        const text = stripTags(p.prompt + ' ' + p.solution);
        [[Math.pow(1 + 1 / n, n), 6, 'the estimate (1 + 1/n)ⁿ'], [errAt(n), 4, 'the error with ' + n + ' steps'], [errAt(2 * n), 4, 'the actual error with ' + (2 * n) + ' steps']].forEach(function (tri) {
          if (text.indexOf(sigText(tri[0], tri[1])) < 0) bad.push('euler-halving seed ' + s + ': does not print ' + tri[2] + ' = ' + sigText(tri[0], tri[1]));
        });
        if (!/halving the step halves the error/i.test(text)) bad.push('euler-halving seed ' + s + ': the solution does not say that halving the step halves the error');
        // and how far the actual error sits above that prediction, as it claims
        const off = /(\d+(?:\.\d+)?)\s*%\s*above the prediction/.exec(text);
        const wantOff = 100 * (errAt(2 * n) / (errAt(n) / 2) - 1);
        if (!off) bad.push('euler-halving seed ' + s + ': the solution does not say how far the actual error is above the prediction');
        else if (!closePrinted({ value: Number(off[1]), text: off[1], digits: undefined }, wantOff)) bad.push('euler-halving seed ' + s + ': the actual error is printed as ' + off[1] + '% above the prediction; it is ' + wantOff.toFixed(4) + '%');
      }
    }
    const step = M9('euler-step');
    let stepProblems = 0;
    if (!step) bad.push('module 09 has no euler-step exercise');
    else {
      for (let s = 1; s <= 200; s++) {
        const p = step.gen(MP.rng(s));
        stepProblems++;
        const q = p.params, sol = stripTags(p.solution);
        if (sol.indexOf('→ ' + MP.fmt(Number(p.answer.toPrecision(6)))) < 0 && sol.indexOf('→ ' + MP.fmt(p.answer, 6)) < 0) { bad.push('euler-step seed ' + s + ': the step-by-step chain does not end at the graded estimate'); break; }
        // Euler follows the slope at the start of each step, so it undershoots a solution that curves upward
        const tEnd = Number((q.h * q.n).toPrecision(12));
        const exact = q.family === 'ramp' ? tEnd * tEnd / 2 : expIndep((q.family === 'grow' ? 1 : 2) * tEnd);
        if (!(p.answer < exact)) { bad.push('euler-step seed ' + s + ': Euler\u2019s estimate is not below the exact solution'); break; }
      }
    }
    report('module 09 · (6) Euler\u2019s method on dy/dt = y against eᵗ: the error at t = 1 halves when the step halves (' + halvings + ' halvings from 5 to 10 240 steps, ' + cells.length + ' computed table cells, ' + replayed + ' lab replays, ' + generated + ' generated problems)',
      bad.length === 0,
      bad.length === 0
        ? 'error ratio on halving the step: ' + coarsest.toFixed(4) + ' at 5 → 10 steps, climbing to ' + finest.toFixed(5) + ' at 5120 → 10240; every printed estimate, error and ratio recomputed; the worst of 200 generated halving problems is ' + (100 * worstShare).toFixed(2) + '% from exactly half'
        : bad.slice(0, 3).join('; '));
  }

  /* ---- WORKED LINES. An equation a page or a solution prints is true.
          Every run of numeric expressions joined by "=" or "≈" — in the
          prose and tables of each page (its computed spans rendered at their
          own digit count) and in every generated prompt, solution and
          placement question of every module — is evaluated here with the
          uncertainty of its rounded numbers, and both sides must agree:
          "=" to the digits printed, "≈" within 2%. The detector is itself
          tested on hand-written lines, true and false. ---- */
  {
    const bad = [];
    const stats = { checked: 0 };
    const files = (ctx && ctx.htmlFiles) || [];
    files.forEach(function (f) {
      const main = /<main\b[\s\S]*<\/main>/.exec(f.content);
      const html = String(main ? main[0] : f.content).replace(/<span\b([^>]*\bdata-calc="([^"]*)"[^>]*)>([\s\S]*?)<\/span>/g, function (m, attrs, expr) {
        let v;
        try { v = MP.evalCalc(expr); } catch (e) { return ' ? '; }
        const digits = /data-calc-digits="(\d+)"/.exec(attrs);
        return ' ' + (typeof v === 'number' ? MP.fmt(v, digits ? Number(digits[1]) : undefined) : String(v)) + ' ';
      });
      falseEquations(html, stats).forEach(function (q) { bad.push(f.rel + ' prints "' + q + '"'); });
    });
    let problems = 0;
    const moduleIds = Object.keys(MP.registry);
    moduleIds.forEach(function (id) {
      const reg = MP.registry[id];
      const gens = (reg.exercises || []).map(function (e) { return [e.gen, id + '/' + e.id]; })
        .concat((reg.placementGens || []).map(function (g, i) { return [g, id + ' placement ' + (i + 1)]; }));
      gens.forEach(function (pair) {
        for (let s = 1; s <= 200; s++) {
          const p = pair[0](MP.rng(s));
          if (!p) continue;
          problems++;
          falseEquations(p.prompt + ' ' + p.solution, stats).forEach(function (q) { bad.push(pair[1] + ' seed ' + s + ' prints "' + q + '"'); });
        }
      });
    });
    // the detector on hand-written lines: every true one accepted, every false one caught
    const TRUE_LINES = [
      'Speed = (230 − 110) ÷ (5 − 2) = 120 ÷ 3 = 40 m/s.',
      'Average speed over the interval = (420 − 371.25) ÷ 0.5 = 97.5 km/h.',
      'At t = 2 s: 2 × 4.9 × 2 = 19.6 m/s.',
      'At s = 4 cm: 3 × 4² = 48 cm³ per cm.',
      '2 × π × 5 ≈ 31.42 m² per metre',
      'k = ln 2 ÷ T = 0.693147 ÷ 28 ≈ 0.02476 per day',
      'Average − instantaneous = 97.5 − 100 = −2.5 km/h',
      'ln(2) ≈ 0.693 ≈ 70/100',
      'the ratio holds — 3 : 2 = 6 : 4 = 9 : 6 — equivalent',
      'Yearly multiplier: 1 + 25% = 125% = 5/4',
      'Here 5 + 0.5 × 5 = 7.5 grams.',
      'The exponent counts place shifts: 6.6 × 10<sup>−2</sup> = 0.066',
      'So expect 0.016797 ÷ 2 = ≈ 0.008398 grams.',
      '7 − (−3) = 10, &nbsp; 4 + (−6) = −2',
      'Take (T = ln F ÷ k) = (2.07944 ÷ 0.25) (≈ 8.318 years)',
      'Divide top and bottom by 4 : 4/20 = 1/5',
      'To take a percent of something, multiply: 15% of 240 = 36 — and the boxes accept it.',
      'The Sierpinski row count is 2^10 = 1024',
      'With x<sub>1</sub> = 5 the chain runs: 2^<sup>3</sup> = 8',
      'P = 1 − (364/365)^<sup>10</sup> ≈ 0.0271 (about 2.71 %)',
      'negative exponents run the film backwards — 2⁻³ = 0.125',
      '(300 − 296.013) ÷ 0.05 = 79.75 km/h',      // a position rounded to six digits
      'x* = 1 − 1/3.3 = 1 − 0.303 = 23/33 ≈ 0.697 .', // a rounded intermediate restates the line
      '2^(7 × 8) = 2^56 = 72100000000000000 .'    // an integer rounded to three digits
    ];
    // … and every line that is no arithmetic equation at all is left alone
    const QUIET_LINES = [
      'You are told that P(X &gt; 40) = 0.125',
      'Step by step: 0 → 0 → 0.25 grams; e = 2.71828 grams; t = 2 s',
      'A ball\u2019s height is y = 2 t³ metres after t seconds',
      'she is at 110 m after 2 s and at 230 m after 5 s',
      'h = 1 ÷ n hours',
      'Yearly multiplier: 1 + 25% = 125% = 5/4 of whatever is there'
    ];
    const FALSE_LINES = [
      'Speed = 230 − 110 ÷ 5 − 2 = 40 m/s',
      'Average speed over the interval = (420 − 371.25) ÷ 0.5 = 100 km/h',
      'At t = 2 s: 2 × 4.9 × 2 = 19.7 m/s.',
      'At s = 4 cm: 3 × 4² = 49 cm³ per cm.',
      '2 × π × 5 ≈ 32.5 m² per metre',
      'k = ln 2 ÷ T = 0.693147 ÷ 28 ≈ 0.0258 per day',
      'Average − instantaneous = 97.5 − 100 = 2.5 km/h',
      'Yearly multiplier: 25% = 5/4 = 5/4',
      'the ratio holds — 3 : 2 = 6 : 5 — equivalent',
      'Here 5 + 0.5 × 5 = 8.5 grams.',
      'The exponent counts place shifts: 6.6 × 10<sup>−2</sup> = 0.66',
      'So expect 0.016797 ÷ 2 = ≈ 0.0168 grams',
      '7 − (−3) = 11, &nbsp; 4 + (−6) = −2',
      'Take (T = ln F ÷ k) = (2.07944 ÷ 0.25) (≈ 8.918 years)',
      'Divide top and bottom by 4 : 4/20 = 1/4',
      'ln(2) ≈ 0.693 ≈ 80/100',
      'To take a percent of something, multiply: 15% of 240 = 46',
      'The Sierpinski row count is 2^10 = 1023',
      'With x<sub>1</sub> = 5 the chain runs: 2^<sup>3</sup> = 9',
      'P = 1 − (364/365)^<sup>10</sup> ≈ 0.0371 (about 3.71 %)',
      'negative exponents run the film backwards — 2⁻³ = 0.126',
      '(300 − 296.013) ÷ 0.05 = 79.76 km/h',     // one digit off
      'Average speed over the interval = (420 − 371.25) ÷ 0.5 = 97.6 km/h',
      'x* = 1 − 1/3.3 = 1 − 0.306 = 23/33 ≈ 0.697 .',
      '2^56 = 73100000000000000 .',
      '(23.05 − 21.7) ÷ 0.25 = 5.5 °C per second'
    ];
    let accepted = 0, caught = 0, quiet = 0;
    QUIET_LINES.forEach(function (line) { const wrong = falseEquations(line); if (wrong.length === 0) quiet++; else bad.push('the equation check flags a line that is no equation: ' + line + ' — ' + wrong[0]); });
    TRUE_LINES.forEach(function (line) { const st = { checked: 0 }, wrong = falseEquations(line, st); if (wrong.length === 0 && st.checked > 0) accepted++; else bad.push(wrong.length ? 'the equation check rejects a true line: ' + line : 'the equation check does not read the line: ' + line); });
    FALSE_LINES.forEach(function (line) { const st = { checked: 0 }, wrong = falseEquations(line, st); if (wrong.length > 0) caught++; else bad.push(st.checked ? 'the equation check lets a false line pass: ' + line : 'the equation check does not read the line: ' + line); });
    report('worked lines · every numeric equation printed on a page or in a generated problem holds (' + moduleIds.length + ' modules, ' + problems + ' generated problems, ' + files.length + ' pages, ' + stats.checked + ' equations; detector self-test: ' + accepted + ' of ' + TRUE_LINES.length + ' true lines accepted, ' + caught + ' of ' + FALSE_LINES.length + ' false lines caught, ' + quiet + ' of ' + QUIET_LINES.length + ' non-equations left alone)',
      bad.length === 0,
      bad.length === 0
        ? '"=" holds to the digits printed and "≈" within 2% — sums, differences, products, quotients, brackets, superscript powers, π, percentages and ratios a : b = c : d — with no page and no module printing a false one'
        : bad.slice(0, 3).join('; '));
  }
  /* ---- doubling claims: every "doubles every X" with a growth formula beside it, on every page, in every
          line of lab code and in 200 seeds of every generator, recomputed from that formula ---- */
  {
    const bad = [];
    const LN = ln2Indep();
    // the detector against claims whose truth is worked out here by hand
    const TRUE_CLAIMS = [
      'a culture that doubles every half day, 4^t',
      'a culture that doubles every day, 2^t',
      'Doubling every 3 hours: 2^(t ÷ 3)',
      'doubles every 23.4 hours, 1.03^t',                                  // ln 2 ÷ ln 1.03 = 23.4468
      'doubles about every 23 hours, 1.03^t',
      'doubles every 10 hours, e^(0.0693 · t)',                            // ln 2 ÷ 0.0693 = 10.0035
      'doubles every 2 days, 16^(t ÷ 8)',                                  // ln 16 ÷ 8 = ln 2
      'grows continuously at a rate of k = 0.05 per day and doubles every 13.9 days',   // ln 2 ÷ 0.05 = 13.8629
      'doubles every half day, 4ᵗ',
      '<p>a culture that doubles every <span class="num">half day</span>, <span class="num">4^t</span>;</p>'
    ];
    const FALSE_CLAIMS = [
      'a culture that doubles every 2 days, 4^t',                         // the wording this rule was written for: ln 2 ÷ ln 4 = 0.5
      'a culture that doubles every two days, 4^t',
      'doubling every 2 days: 4^t',
      'a culture that doubles every 2 days, 2^t',
      'doubles every 1 day, 4ᵗ',
      'doubles every half day, 2^t',
      'doubles every 3 hours, 8^t',
      'doubles every 20 hours, 1.03^t',
      'doubles every 11 hours, e^(0.07 · t)',
      'grows continuously at a rate of k = 0.05 per day and doubles every 10 days',
      'doubles every 2 days, 16^(t ÷ 4)',
      '<th class="r">Doubling every<br><span class="num">2 days</span>: <span class="num">4^t</span></th>'
    ];
    const QUIET_CLAIMS = [
      'Bacteria in a jar double every 20 minutes.',                       // no formula beside it
      'A population doubles every 7 years. In dy/dt = k y, what is k?',
      'How long does it take to double?',
      'triples every day: 3^t',
      'doubles every 5 days, 2^x',                                         // the exponent is not a time variable
      'doubles every 5 days, 2⁻ᵗ',                                         // a decay
      'doubles every 5 days, e^(k · t)',                                   // a rate in symbols only
      'grows at a rate of k = 0.05 per day and doubles every 13.9 days'    // not said to be continuous
    ];
    let accepted = 0, caught = 0, quiet = 0;
    TRUE_CLAIMS.forEach(function (line) {
      const got = doublingClaims(line);
      if (got.length === 1 && got[0].ok) accepted++; else bad.push('the detector does not accept a true claim: ' + line);
    });
    FALSE_CLAIMS.forEach(function (line) {
      const got = doublingClaims(line);
      if (got.length >= 1 && got.some(function (c) { return !c.ok; })) caught++;
      else bad.push('the detector lets a false claim pass: ' + line + ' (read ' + JSON.stringify(got) + ')');
    });
    QUIET_CLAIMS.forEach(function (line) {
      if (doublingClaims(line).length === 0) quiet++; else bad.push('the detector reads a statement that has no formula to recompute from: ' + line);
    });
    const check = function (html, label) {
      doublingClaims(html).forEach(function (c) {
        total++;
        if (!c.ok) bad.push(label + ': "' + c.text + '" says every ' + c.stated + ' ' + c.unit + (c.stated === 1 ? '' : 's') + ', but ' + c.formula + ' doubles every ' + c.computed.toFixed(4) + ' ' + c.unit + (c.computed === 1 ? '' : 's'));
      });
    };
    let total = 0, onPage = 0, inCode = 0, generated = 0;
    const files = (ctx && ctx.htmlFiles) || [];
    files.forEach(function (f) { const before = total; check(f.content, f.rel); onPage += total - before; });
    // the labs: every line of every module script, where canvas legends, readouts and aria text are written
    const jsDir = ctx.ROOT + '/assets/js/';
    const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
    const jsNames = (ctx.sources ? Object.keys(ctx.sources).filter(function (k) { return /^assets\/js\/.*\.js$/.test(k); }).map(function (k) { return k.replace('assets/js/', ''); }) : ctx.fs.readdirSync(jsDir)).filter(function (n) { return /\.js$/.test(n); }).sort();
    jsNames.forEach(function (name) {
      read('assets/js/' + name).split('\n').forEach(function (line, i) {
        const before = total;
        check(line, name + ':' + (i + 1));
        inCode += total - before;
      });
    });
    // 200 seeds of every exercise and placement generator of every module
    Object.keys(MP.registry).forEach(function (id) {
      const mod = MP.registry[id];
      (mod.exercises || []).concat(mod.placementGens || []).forEach(function (item, k) {
        const gen = typeof item === 'function' ? item : item.gen;          // placement generators are bare functions
        const name = typeof item === 'function' ? 'placement gen ' + k : item.id;
        for (let s = 1; s <= 200; s++) {
          const p = gen(MP.rng(s));
          if (!p) continue;
          const before = total;
          check(String(p.prompt) + '\n' + String(p.solution || ''), id + '/' + name + ' seed ' + s);
          generated += total - before;
        }
      });
    });
    report('doubling claims · every "doubles every X" with a growth formula beside it is recomputed from that formula (' + onPage + ' on ' + files.length + ' pages, ' + inCode + ' in lab code, ' + generated + ' in ' + 'generated problems; detector self-test: ' + accepted + ' of ' + TRUE_CLAIMS.length + ' true claims accepted, ' + caught + ' of ' + FALSE_CLAIMS.length + ' false claims caught, ' + quiet + ' of ' + QUIET_CLAIMS.length + ' with no formula beside them left alone)',
      bad.length === 0,
      bad.length === 0
        ? 'all ' + total + ' hold to 2% (10% with "about"); powers b^t, 2^(t ÷ 3), e^(c·t) and stated continuous rates are read in every page, aria text, line of lab code and generated problem'
        : bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ' (+' + (bad.length - 4) + ' more)' : ''));
  }

  /* ---------- ids: one id, one element; every reference and every lookup resolves ---------- */
  {
    const bad = [], files = (ctx && ctx.htmlFiles || []);
    let ids = 0, refs = 0, lookups = 0;
    const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
    files.forEach(function (f) {
      const have = {};
      String(f.content).replace(/\sid="([^"]+)"/g, function (all, id) {
        ids++;
        if (have[id]) bad.push(f.rel + ': the id "' + id + '" is used twice: document.getElementById returns the first, so a handler written for the second lands on the first');
        have[id] = 1;
        return all;
      });
      String(f.content).replace(/\s(?:for|aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g, function (all, list) {
        refs++;
        list.split(/\s+/).forEach(function (id) { if (!have[id]) bad.push(f.rel + ': a label or aria reference names the id "' + id + '", which the page does not have'); });
        return all;
      });
      // the page's own module script looks up ids by name: each must be on the page (a lookup that misses gives null, and the script stops there)
      const mod = /^(\d\d)-.*\.html$/.exec(f.rel);
      if (!mod) return;
      const js = read('assets/js/m' + mod[1] + '.js');
      const wanted = {};
      String(js).replace(/getElementById\(\s*['"]#?([A-Za-z0-9_-]+)['"]/g, function (all, id) { wanted[id] = 1; return all; });
      String(js).replace(/\bel\(\s*'([A-Za-z0-9_-]+)'\s*\)/g, function (all, id) { wanted[id] = 1; return all; });
      Object.keys(wanted).forEach(function (id) { lookups++; if (!have[id]) bad.push(f.rel + ': its script looks up the id "' + id + '", which the page does not have'); });
    });
    report('html \u00B7 every id is unique on its page, and every label, aria reference and script lookup names an id that exists (' + ids + ' ids, ' + refs + ' references, ' + lookups + ' lookups on ' + files.length + ' pages)',
      bad.length === 0,
      bad.length === 0
        ? 'no page uses an id twice; every for, aria-labelledby, aria-describedby and aria-controls, and every getElementById of the page\u2019s own script, names an element of that page'
        : bad.slice(0, 4).join(' | '));
  }

  /* ---------- page furniture: titles, labels, footer arrows, and charts and sliders under a finger ---------- */
  {
    const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
    const css = read('assets/css/style.css'), ui = read('assets/js/ui.js'), pages = (ctx && ctx.htmlFiles || []).filter(function (f) { return /^\d\d-/.test(f.rel); });
    const js = function (id) { return read('assets/js/m' + id + '.js'); };

    // the title a reader sees is the one the map, the footer and the browser tab use
    const badT = [];
    if (!/head\.appendChild\(el\('h1', \{ text: mod\.title \}\)\);\s*main\.insertBefore\(head, main\.firstChild\);/.test(ui)) badT.push('ui.js does not put the module title at the top of a module page');
    pages.forEach(function (f) {
      const m = ctx.MODULES.find(function (x) { return x.file === f.rel; }), tab = /<title>([^<]*)<\/title>/.exec(f.content), want = m && m.title + ' | Remath Lab';
      if (!m || !tab || tab[1].replace(/&amp;/g, '&') !== want) badT.push(f.rel + ': the browser tab says "' + (tab && tab[1]) + '", the catalogue "' + want + '"');
      if (/<h1\b/.test(f.content)) badT.push(f.rel + ' has a main heading of its own beside the one ui.js adds');
      if ((f.content.match(/<main\b/g) || []).length !== 1) badT.push(f.rel + ' does not have exactly one main element');
    });
    if (/\bel\([^)]*\{[^}]*\bhtml:/.test(ui)) badT.push('ui.js passes markup to el() as an attribute, where it never shows (the footer arrows)');
    report('pages · every module shows its own title, from the catalogue, and the footer arrows are drawn (' + pages.length + ' pages)', badT.length === 0,
      badT.length === 0 ? 'one main heading per page, the same words as the browser tab; no markup lost in an attribute' : badT.slice(0, 4).join(' | '));

    // a label set in capitals must not turn λ into Λ or r₂ into R₂
    const badL = [];
    let labels = 0;
    if (!/\n\.num \{[^}]*text-transform: none;/.test(css)) badL.push('style.css lets a capitalised label change the symbols inside it');
    const SYMBOL = /[αλσπδμκ]|√|f\(x\)|\bd[xy]\/dt|(?<![\p{L}\d’'&;-])[b-z](?![\p{L}’'-])|(?<![\p{L}])[a-z][₀-₉ₙ²]/u;
    pages.forEach(function (f) {
      const spots = [];
      const inner = function (from, tag) {            // the inside of the element whose start tag ends at `from`
        const re = new RegExp('<' + tag + '\\b|</' + tag + '>', 'g');
        let d = 1, m;
        re.lastIndex = from;
        while ((m = re.exec(f.content)) !== null) { d += m[0][1] === '/' ? -1 : 1; if (!d) return f.content.slice(from, m.index); }
        return '';
      };
      let m;
      const label = /<(span|label|p)\b[^>]*class="[^"]*\b(?:ctl-label|mix-k|example-title|eyebrow)\b[^"]*"[^>]*>/g, head = /<thead\b[^>]*>[\s\S]*?<\/thead>/g;
      while ((m = label.exec(f.content)) !== null) spots.push(inner(label.lastIndex, m[1]));
      while ((m = head.exec(f.content)) !== null) m[0].replace(/<th\b[^>]*>([\s\S]*?)<\/th>/g, function (all, t) { spots.push(t); return all; });
      spots.forEach(function (html) {
        labels++;
        let depth = 0, num = [], out = '';
        html.split(/(<[^>]+>)/).forEach(function (tok) {
          if (/^<\//.test(tok)) { depth--; if (num[num.length - 1] === depth) num.pop(); }
          else if (/^<(?!br)/.test(tok)) { if (/class="[^"]*\bnum\b/.test(tok)) num.push(depth); depth++; }
          else out += num.length ? ' ' : tok;
        });
        const hit = SYMBOL.exec(out.replace(/&nbsp;/g, ' '));
        if (hit) badL.push(f.rel + ': the label "' + stripTags(html).replace(/\s+/g, ' ').trim() + '" prints "' + hit[0] + '" in capitals');
      });
    });
    if (labels < 300) badL.push('only ' + labels + ' labels were read');
    report('pages · no symbol changes case in a capitalised label (' + labels + ' labels)', badL.length === 0,
      badL.length === 0 ? 'every variable and Greek letter in a label is set as a number is, untouched by the capitals' : badL.slice(0, 4).join(' | '));

    // a finger on a chart scrolls the page; what a drag moved is put back when the touch turns out to be a scroll
    const badP = [];
    let dragged = 0;
    if (/touch-action:\s*none/.test(css)) badP.push('style.css stops the page from scrolling under a finger');
    if (!/canvas\.drag-x \{[^}]*touch-action: pan-y/.test(css)) badP.push('style.css does not keep a sideways drag on a chart that can be dragged');
    if (!/input\[type="range"\] \{[^}]*min-height: 24px/.test(css)) badP.push('a slider is less than 24 px high');
    if (!/\n\.stage-wrap:has\(input\[type="range"\]\) \{ display: flex; flex-direction: column; \}\n[^\n]*> \.stage ~ \* \{ order: 3; \}\n[^\n]*> \.stage ~ \.stage \{ order: 2; \}\n[^\n]*> \.stage ~ \.controls \{ order: 1; \}/.test(css)) badP.push('the sliders do not come right after the first chart at every width');
    // on a phone the caption and the buttons follow the sliders, so the chart stays in view while a slider moves
    const phone = /\n@media \(max-width: 720px\), \(max-height: 500px\) \{([\s\S]*?)\n\}\n@media \(max-width: 720px\) \{([\s\S]*?)\n\}/.exec(css);
    const box = '.stage-wrap:has(input[type="range"]) > .stage:has(canvas)';
    if (!phone || [box + ' { display: contents; }', box + ' > :not(:first-child) { order: 2; }', box + ' ~ .stage > * { order: 2; }'].some(function (r) { return phone[1].indexOf('\n  ' + r) < 0; })) badP.push('on a phone a caption stands between a chart and its sliders');
    if (!phone || phone[1].indexOf('\n  .controls .ctl:has(> input[type="range"]) { order: -1; }') < 0) badP.push('on a phone buttons stand between a chart and its sliders');
    if (!phone || phone[2].indexOf(box + ' > .duo { display: contents; }') < 0 || !/> \.duo > canvas \+ canvas \{ order: 2;/.test(phone[2])) badP.push('on a phone the second of two charts side by side stands between the first and its sliders');
    pages.forEach(function (f) {
      const bare = (f.content.match(/<input\b[^>]*type="range"[^>]*>/g) || []).length, held = (f.content.match(/<div class="ctl[^>]*>(?:(?!<\/?div\b)[\s\S])*?<input\b[^>]*type="range"/g) || []).length;
      if (held !== bare) badP.push(f.rel + ': ' + (bare - held) + ' sliders are not directly inside a control, so the phone layout misses them');
    });
    pages.forEach(function (f) {
      const id = f.rel.slice(0, 2), src = js(id), drags = (src.match(/addEventListener\('pointermove'/g) || []).length;
      dragged += drags;
      if ((src.match(/classList\.add\('drag-x'\)/g) || []).length !== drags) badP.push('m' + id + '.js: a chart that can be dragged is not marked as one');
      if (drags && !/'pointercancel', function \(\) \{[^}]*dragging = false;[^}]*\bbefore\b/.test(src)) badP.push('m' + id + '.js: a swipe that scrolls the page leaves the chart where the finger first touched it');
      if (!drags && /'pointerdown'|'touchstart'/.test(src)) badP.push('m' + id + '.js: a chart acts on the first touch, before it is known to be a tap');
    });
    if (dragged !== 3) badP.push(dragged + ' charts can be dragged, not 3');
    const pops = /function lifePopsNow\(\) \{([\s\S]*?)\n    \}/.exec(js('06'));
    if (!pops || /\.push\(/.test(pops[1])) badP.push('m06.js: an edit to the Life grid counts as a generation');
    const jumps = /stops\('lab-exp-stops'[^\n]*/.exec(js('12'));
    if (!jumps || !/\.sort\(function \(a, b\) \{ return a\[0\] - b\[0\]; \}\), setExp\)/.test(jumps[0]) || /'R[₀-₉]/.test(jumps[0])) badP.push('m12.js: the exponent panel\u2019s jump buttons are out of order, or carry a name the page does not explain');
    [['11-dynamical-systems.html', 'data-lyap-rows'], ['12-chaos.html', 'data-exp-rows']].forEach(function (t) {
      const page = pages.find(function (f) { return f.rel === t[0]; }), at = page ? page.content.indexOf(t[1]) : -1, body = at < 0 ? '' : page.content.slice(at, page.content.indexOf('</table>', at));
      const rows = body.split('<tr ').slice(1);
      if (!rows.length || rows.some(function (r) { return (r.match(/<td class="wrap">/g) || []).length !== 2; })) badP.push(t[0] + ': a column of words in the exponent table cannot wrap, so the table runs off its box');
    });
    report('pages · charts and sliders work under a finger, and edits to a chart are not mistaken for steps (' + dragged + ' charts that can be dragged)', badP.length === 0,
      badP.length === 0 ? 'a swipe scrolls the page and changes nothing; sliders follow the first chart at every width; jump buttons in order; exponent tables wrap' : badP.slice(0, 4).join(' | '));
  }

  /* ---------- lab drawing: every built module's lab on a stage that writes down every call ---------- */
  {
    const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
    const labels10 = [], reads10 = [];              // module 10: what its lab prints, for the module's own rules below
    const labels11 = [], reads11 = [];              // module 11: the same for its own rules
    const labels12 = [], reads12 = [];              // module 12: the same
    const labels13 = [], reads13 = [];              // module 13: the same
    const reads14 = [], now14 = {};                 // module 14: its readouts, and the last of each, to hold its drawings against
    Object.keys(MP.registry).filter(function (id) { return /^\d\d$/.test(id); }).sort().forEach(function (id) {
      const pageFile = (ctx && ctx.htmlFiles || []).find(function (f) { return new RegExp('^' + id + '-.*\\.html$').test(f.rel); });
      const empty = function (why) { return { bad: [why], drawings: 0, labels: 0, plates: 0, segments: 0, dots: 0, widths: [], canvases: 0, controls: 0 }; };
      let out;
      if (!pageFile) out = empty('the module ' + id + ' page is missing');
      else {
        try {
          out = labDrawing({ id: id, core: read('assets/js/core.js'), ui: read('assets/js/ui.js'), mod: read('assets/js/m' + id + '.js'), html: pageFile.content,
            dotsOnLines: id === '09' || id === '10' || id === '11' || id === '12' || id === '13',
            // module 12: dial values where the orbit settles too slowly, or onto too long a cycle, for the lab to name its period
            extra: id === '12' ? { 'lab-exp-r': [3.449, 3.602], 'lab-dial-r': [3] } : null,
            stops: id === '12' ? { 'lab-exp-r': 'data-exp-r', 'lab-dial-r': 'data-dial-r' } : null,
            inspect: id === '04' ? function (cid, ops) { return cid === 'gr-canvas' ? raceFaults(ops) : []; }
              : id === '07' ? function (cid, ops, W) { return cid === 'lab-galton' ? galtonFaults(ops) : cid === 'lab-payoff' ? longTitles(ops, W, /^expected value/) : []; }
              : id === '10' ? function (cid, ops) {                       // every label row of every canvas, once each
                const rows = cid + '::' + ops.filter(function (o) { return o.k === 'text' && o.y < 40; }).map(function (o) { return o.text; }).join(' | ');
                if (labels10.indexOf(rows) < 0) labels10.push(rows);
                return [];
              } : id === '11' ? function (cid, ops, W) {
                const rows = cid + '::' + ops.filter(function (o) { return o.k === 'text' && o.y < 40; }).map(function (o) { return o.text; }).join(' | ');
                if (labels11.indexOf(rows) < 0) labels11.push(rows);
                return longTitles(ops, W);
              } : id === '12' ? function (cid, ops, W) {
                const rows = cid + '::' + ops.filter(function (o) { return o.k === 'text' && o.y < 40; }).map(function (o) { return o.text; }).join(' | ');
                if (labels12.indexOf(rows) < 0) labels12.push(rows);
                return longTitles(ops, W);
              } : id === '13' ? function (cid, ops) {
                const rows = cid + '::' + ops.filter(function (o) { return o.k === 'text'; }).map(function (o) { return o.text; }).join(' | ');
                if (labels13.indexOf(rows) < 0) labels13.push(rows);
                return cid === 'lab-table-map' || cid === 'lab-crowd-pay' ? meetingFaults(ops) : [];
              } : id === '14' ? function (cid, ops) { return networkFaults(cid, ops, now14); } : null,
            onRead: id === '10' ? function (eid, text) { reads10.push([eid, text]); } : id === '11' ? function (eid, text) { reads11.push([eid, text]); } : id === '12' ? function (eid, text) { reads12.push([eid, text]); } : id === '13' ? function (eid, text) { reads13.push([eid, text]); } : id === '14' ? function (eid, text) { reads14.push([eid, text]); now14[eid] = text; } : null });
        } catch (e) { out = empty('the lab code did not run on the recording stage: ' + String(e && e.message || e)); }
      }
      report('lab drawing \u00B7 module ' + id + ': ' + out.canvases + ' canvas' + (out.canvases === 1 ? '' : 'es') + ' drawn ' + out.drawings + ' times on a stage that writes down every call, at ' + out.widths.length + ' widths (' + out.widths.join(', ') +
          ' px), through ' + out.controls + ' control actions (' + out.segments + ' line segments, ' + out.dots + ' dots, ' + out.labels + ' labels, ' + out.plates + ' plates)',
        out.bad.length === 0,
        out.bad.length === 0
          ? 'every coordinate finite; nothing threw; every label inside its canvas and over no other label; no data line or dot under a label' +
            (id === '09' || id === '10' || id === '11' || id === '12' || id === '13' ? '; every dot on a line that is drawn' : '') +
            (id === '04' ? '; both curves start, run and end where the band says, measured against the labelled levels' : '') +
            (id === '13' ? '; two lines through every meeting point' : '') +
            (id === '14' ? '; every link from node to node, and the network, bars and curves drawn are the ones the readouts describe' : '') +
            (out.drawings === 0 ? '; this lab draws no canvas, its controls all ran' : '')
          : out.bad.slice(0, 3).join(' | ') + (out.bad.length > 3 ? ' (+' + (out.bad.length - 3) + ' more)' : ''));
    });
    if (ctx) { ctx.labLabels10 = labels10; ctx.labReads10 = reads10; ctx.labLabels11 = labels11; ctx.labReads11 = reads11; ctx.labLabels12 = labels12; ctx.labReads12 = reads12; ctx.labLabels13 = labels13; ctx.labReads13 = reads13; ctx.labReads14 = reads14; }
  }


  /* ---- M. data-calc expressions evaluate finite (or to strings like bin) ---- */
  {
    const files = (ctx && ctx.htmlFiles) || [];
    let count = 0, bad = [];
    const re = /data-calc="([^"]+)"/g;
    for (const f of files) {
      let m;
      while ((m = re.exec(f.content)) !== null) {
        count++;
        try {
          const v = MP.evalCalc(m[1]);
          if (typeof v === 'string') {
            if (!v.length) bad.push(f.name + ': "' + m[1] + '" → empty string');
          } else if (!Number.isFinite(v)) {
            bad.push(f.name + ': "' + m[1] + '" → ' + v);
          }
        } catch (e) {
          bad.push(f.name + ': "' + m[1] + '" throws (' + e.message + ')');
        }
      }
    }
    report('data-calc · ' + count + ' expressions in ' + files.length + ' page(s) evaluate', bad.length === 0,
      bad.length === 0 ? 'no handwritten answers anywhere' : bad.join('; '));
  }

  /* ---- N. prose digits: results must be data-calc; notation lives in .num/code/var ---- */
  {
    const files = (ctx && ctx.htmlFiles) || [];
    const bad = [];
    for (const f of files) {
      const s = f.content
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ');
      const stack = [];
      let depth = 0;
      const re = /<\/?[A-Za-z][^>]*>|[^<]+/g;
      let m;
      while ((m = re.exec(s)) !== null) {
        const tok = m[0];
        if (tok[0] === '<') {
          if (tok[1] === '/') {
            const was = stack.pop();
            if (was) depth--;
          } else {
            const selfClose = /\/\s*>$/.test(tok);
            const voidTag = /^<(br|img|input|meta|link|hr|path|circle)\b/i.test(tok);
            const prot = /(data-calc\s*=)|class="[^"]*\b(num|frac|ket|chip|secnum)\b|<code\b|<var\b|<kbd\b|<sub\b|<sup\b/i.test(tok);
            if (!voidTag && !selfClose) {
              stack.push(prot);
              if (prot) depth++;
            }
          }
        } else if (depth === 0) {
          const dre = /\d+(?:\.\d+)?/g;
          let d;
          while ((d = dre.exec(tok)) !== null) {
            const before = tok.slice(Math.max(0, d.index - 14), d.index);
            const after = tok.slice(d.index + d[0].length, d.index + d[0].length + 8);
            const ok =
              /(\bmodule|\bmodules|\bneeds|\bhelpful|\bbase|\bchapter|\bseed)\s*$/i.test(before) ||
              /^-?\s*hour\b/i.test(after);
            if (!ok) {
              bad.push(f.rel + ': …' + tok.slice(Math.max(0, d.index - 30), d.index + d[0].length + 30).replace(/\s+/g, ' ').trim() + '…');
              break;
            }
          }
        }
      }
    }
    report('prose · no bare computed numbers outside notation spans (' + files.length + ' pages)', bad.length === 0,
      bad.length === 0 ? 'every result is computed; notation is wrapped' : bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ' +' + (bad.length - 4) + ' more' : ''));
  }

  /* ---- repeats: no generated prompt or solution stutters, in any module ---- */
  {
    const bad = [];
    let modules = 0, generators = 0, texts = 0;
    // the three stutters module 10 shipped with, and plain sentences that must be left alone
    const STUTTERS = [
      'The number infected peaks where the number infected peaks where R₀ × S ÷ N = 1, which is S ÷ N = 1 ÷ R₀ = 1 ÷ 2 = 0.5.',
      'From one case the chance of a major outbreak is from one case the chance of a major outbreak is 1 − 1 ÷ R₀ = 1 − 1 ÷ 1.5 = 0.3333, which is 33.33%.',
      'The herd-immunity threshold is the threshold is 1 − 1 ÷ R₀ = 1 − 1 ÷ 3 = 0.3333: with that share immune, 33.33% of the population, each infection causes one further infection at most.'
    ];
    const PLAIN = ['Half of a half is a quarter.', 'S ÷ N = 1 ÷ R₀ = 1 ÷ 2 = 0.5.', 'One in two for R₀ = 2 and two in three for R₀ = 3.',
      '(the number infected is growing — the number infected is shrinking — the number infected is roughly flat)', 'Step by step, day by day, the error halves.',
      'New infections balance recoveries at the peak, which is where R₀ × S ÷ N = 1: S ÷ N = 1 ÷ R₀ = 1 ÷ 2 = 0.5.'];
    const caught = STUTTERS.filter(function (t) { return repeatedPhrase(t); }).length;
    if (caught < STUTTERS.length) bad.push('the detector misses ' + (STUTTERS.length - caught) + ' of the three stutters module 10 shipped with');
    const quiet = PLAIN.filter(function (t) { return !repeatedPhrase(t); }).length;
    if (quiet < PLAIN.length) bad.push('the detector flags ' + (PLAIN.length - quiet) + ' plain sentence(s): "' + PLAIN.filter(function (t) { return repeatedPhrase(t); })[0] + '"');
    Object.keys(MP.registry).filter(function (id) { return /^\d\d$/.test(id); }).sort().forEach(function (id) {
      const mod = MP.registry[id];
      modules++;
      mod.exercises.map(function (e) { return [e.id, e.gen]; }).concat((mod.placementGens || []).map(function (g, i) { return ['placement ' + (i + 1), g]; })).forEach(function (pair) {
        generators++;
        for (let s = 1; s <= 200; s++) {
          const p = pair[1](MP.rng(s));
          if (!p) continue;
          [[p.prompt, 'prompt'], [p.solution, 'solution']].forEach(function (t) {
            texts++;
            const hit = repeatedPhrase(t[0]);
            if (hit) bad.push(id + '/' + pair[0] + ' seed ' + s + ' ' + t[1] + ' repeats "' + hit + '"');
          });
          const pasted = hintPasted(p.prompt, p.solution);
          if (pasted) bad.push(id + '/' + pair[0] + ' seed ' + s + ' solution sets its own hint down after words that end the same way: "' + pasted + '"');
        }
      });
    });
    report('repeats · no phrase repeated back to back, and no hint set down after its own words, in any generated prompt or solution (' + modules + ' modules, ' + generators + ' generators × 200 seeds, ' + texts + ' texts; detector self-test: ' + caught + ' of ' + STUTTERS.length + ' stutters caught, ' + quiet + ' of ' + PLAIN.length + ' plain lines left alone)',
      bad.length === 0,
      bad.length === 0
        ? 'no generated text in any module repeats a phrase of two or more words back to back or with one word between, and none sets a hint down after words that end the same way'
        : bad.slice(0, 3).join('; '));
  }

  /* =======================================================================
     MODULE 10 — feedback and epidemics: nine rules and a units rule.  Each
     one recomputes what the page, the lab and the exercises claim, with the
     reference functions written for this checker alone (above runChecks).
     ======================================================================= */
  {
    const page10 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '10-feedback.html'; }) || null;
    const mod10 = MP.registry['10'] || null;
    const sim = (mod10 && mod10.sim) || null;
    const ready10 = !!(page10 && sim);
    const html10 = page10 ? page10.content : '';
    const tidy = function (s) { return plainText(String(s).replace(/&ensp;|&emsp;|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-zA-Z]+;/g, ' ')).replace(/\s+([,.;:)!?])/g, '$1'); };
    const text10 = tidy(html10);
    const source10 = function (rel) {
      const f = (ctx && ctx.htmlFiles || []).find(function (x) { return x.rel === rel; });
      if (f) return f.content;
      return (ctx && ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8');
    };
    const MISSING10 = page10 ? [] : ['10-feedback.html is missing'];
    if (!sim) MISSING10.push('module 10 is not registered with its simulations');
    const GAMMA = 1 / 7, I0 = 1e-5, LN2 = ln2Indep();      // the lab's infection: a 7-day infectious period, one case in 100,000
    const pctOf = function (v) { return MP.fmt(100 * v, 4) + '%'; };

    // ---- the reference runs, and what the page computes ----
    const runs10 = {};
    const refRun = function (R0, dt) {
      const key = R0 + '/' + dt;
      if (!runs10[key]) runs10[key] = sirRef(R0 * GAMMA, GAMMA, I0, dt || 0.001, R0 > 1.001 ? 60 * R0 / (R0 - 1) + 260 : 160);
      return runs10[key];
    };
    const logistic = function (rate, i0, t) { const g = Math.exp(rate * t); return i0 * g / (1 - i0 + i0 * g); };
    // the chance that one case reaches `big` infectious people: a birth-and-death chain, by gambler's ruin
    const ruinRef = function (R0, big) { return R0 === 1 ? 1 / big : (1 - 1 / R0) / (1 - Math.pow(R0, -big)); };
    const ref10 = function (name, a) {
      if (name === 'abs') return Math.abs(a[0]);
      if (name === 'ln') return Math.log(a[0]);
      const run = function (dt) { return refRun(a[0], dt); };
      switch (name) {
        case 'fbStep': return loopRef(a[0], a[1], Math.round(a[2]), a[3])[Math.round(a[2])];
        case 'sirPeakDay': return run().tPeakI;
        case 'sirRunPeakS': return run().sPeakI;
        case 'sirIncPeakDay': return run().tPeakInc;
        case 'sirRunIncPeakS': return run().sPeakInc;
        case 'sirFinal': return finalSizeRef(a[0]);
        case 'sirRunFinal': return run().final;
        case 'sirDoubling': return LN2 / (a[0] - a[1]);
        case 'sirIncPeakS': return incPeakSRef(a[0]);
        case 'sirPeakAt': return run().peakI;
        case 'sirFinalAt': return run().final;
        case 'outbreakTheory': return ruinRef(a[0], 40);
        case 'outbreakReach': return ruinRef(a[0], a[1]);
        case 'outbreakLimit': return a[0] > 1 ? 1 - 1 / a[0] : 0;
        case 'outbreakShare': return 100 * ruinRef(Number(a[0]), 40);       // what many runs should give; the rest of the expression is arithmetic
        case 'siRunAt': { const r = sirRef(a[0], 0, a[1], 2e-5, a[2]); return r.i[r.i.length - 1]; }
        case 'siFormulaAt': return logistic(a[0], a[1], a[2]);
      }
      return NaN;
    };
    const CALL10 = /([A-Za-z_]\w*)\(([^()]*)\)/;
    const numOf = function (text) {            // an argument that is arithmetic on numbers ("1/7", "0.99 - 0.99")
      const t = String(text).trim().replace(/\^/g, '**');
      if (!/^[\d\s.+\-*/()eE]+$/.test(t)) return NaN;
      try { return Function('return (' + t + ');')(); } catch (e) { return NaN; }
    };
    // a page expression with each of its functions replaced by the reference's value for it
    const refExpr = function (expr) {
      let s = expr;
      for (let guard = 0; guard < 30 && CALL10.test(s); guard++) s = s.replace(new RegExp(CALL10.source, 'g'), function (all, name, args) { return '(' + String(ref10(name, args.split(',').map(numOf))) + ')'; }).replace(/\((-?[\d.]+(?:e[+-]?\d+)?)\)/g, '$1');
      if (!/^[\d\s.eE+\-*/^()]+$/.test(s)) return NaN;
      return Function('return (' + s.replace(/\^/g, '**') + ');')();
    };
    const halfUnit = function (v, digits) { return v === 0 ? 0.5 * Math.pow(10, 1 - digits) : 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - digits + 1); };
    const RULE_OF = [[/\bfbStep\(/, 1], [/sirPeakAt|sirFinalAt/, 8], [/sirRunPeakS|sirRunIncPeakS|sirPeakDay|sirIncPeakDay|sirIncPeakS|^100 ?\/ ?\d/, 2], [/sirFinal|sirRunFinal|1 ?- ?1 ?\//, 3], [/sirDoubling|ln\(2\)/, 4], [/siRunAt|siFormulaAt/, 5], [/outbreak/, 9]];
    // ---- rows that print their own key: every computed cell in one is recomputed for that key ----
    // The comparison above only asks whether a cell agrees with its own formula, so a cell whose formula names
    // another row's R₀ agrees with itself and passes. Planting the R₀ = 3 value in the R₀ = 2 row of the threshold
    // table and of the chance table is what showed it. The key is the number printed in the nearest cell to the
    // left of the computed one, and it must also be the number the row is marked with.
    const COLUMN10 = {      // for each table, the columns a reference exists for: [reference function, what one unit prints]
      peaks: { peakDay: ['sirPeakDay', 1], peakS: ['sirRunPeakS', 100], incDay: ['sirIncPeakDay', 1], incS: ['sirRunIncPeakS', 100] },
      final: { equation: ['sirFinal', 100], simulated: ['sirRunFinal', 100] },
      chance: { reach: ['outbreakTheory', 100], limit: ['outbreakLimit', 100] },
      si: { run: ['siRunAt', 100], formula: ['siFormulaAt', 100] }
    };
    const CHANCE10 = { chance: ['simulated'], si: ['diff'] };      // a simulation's own outcome, and a difference the rule reads elsewhere
    const ARITH10 = { peaks: ['rule', 'earlier'], final: ['threshold', 'overshoot'] };      // columns recomputed by plain arithmetic, in rowRef10
    const rowRef10 = function (kind, role, key, args) {
      const rule = 1 - 1 / key;
      if (kind === 'peaks' && role === 'rule') return 100 / key;
      if (kind === 'peaks' && role === 'earlier') { const full = refRun(key); return full.tPeakI - full.tPeakInc; }
      if (kind === 'final' && role === 'threshold') return 100 * rule;
      if (kind === 'final' && role === 'overshoot') return 100 * (finalSizeRef(key) - rule);
      if (kind === 'loop') return ref10('fbStep', [args[0], args[1], key, args[3]]);
      const col = (COLUMN10[kind] || {})[role];
      if (!col) return null;
      return col[1] * ref10(col[0], kind === 'si' ? [args[0], args[1], key] : [key]);
    };
    const rows10 = [];
    const spans10 = [];
    if (ready10) {
      const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/g;
      let t;
      while ((t = trRe.exec(html10)) !== null) {
        const k = /data-(peaks|final|chance|si)-row="([\d.]+)"/.exec(t[1]) || /data-(loop)-row="(\d+)"/.exec(t[1]);
        if (!k) continue;
        const cells = [], tdRe = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g;
        let c;
        while ((c = tdRe.exec(t[0])) !== null) { const s = tidy(c[1]).replace(/[^\d.\-]/g, ''); cells.push({ index: t.index + c.index, calc: /data-calc=/.test(c[1]), text: s === '' ? NaN : Number(s) }); }
        rows10.push({ kind: k[1], key: Number(k[2]), start: t.index, end: t.index + t[0].length, cells: cells });
      }
      const re = /<span\b([^>]*\bdata-calc="([^"]*)"[^>]*)>/g;
      let m;
      while ((m = re.exec(html10)) !== null) {
        const expr = m[2], digits = Number((/data-calc-digits="(\d+)"/.exec(m[1]) || [0, 6])[1]);
        let page;
        try { page = MP.evalCalc(expr); } catch (e) { page = NaN; }
        const rule = (RULE_OF.find(function (p) { return p[0].test(expr); }) || [null, 0])[1];
        const sp = { expr: expr, digits: digits, page: page, rule: rule, ref: refExpr(expr), random: /outbreakShare/.test(expr), siGap: /abs\(siRunAt/.test(expr), rowNote: null };
        const row = rows10.filter(function (r) { return m.index >= r.start && m.index < r.end; })[0];
        sp.inRow = !!row;
        if (row) {
          const thing = row.kind === 'si' ? 'day' : row.kind === 'loop' ? 'step' : 'R₀';
          const at = row.cells.reduce(function (last, c, i) { return c.index <= m.index ? i : last; }, -1);
          let label = NaN;
          for (let j = at - 1; j >= 0; j--) if (!row.cells[j].calc) { label = row.cells[j].text; break; }
          const role = (/data-(?:peaks|final|chance|si)-cell="([A-Za-z]+)"/.exec(m[1]) || [0, null])[1];
          const call = CALL10.exec(expr), args = call ? call[2].split(',').map(numOf) : [];
          const key = row.kind === 'loop' ? label : row.key, notes = [];
          if (row.kind === 'loop') {
            if (Number((/data-loop-cell="(\d+)"/.exec(m[1]) || [0, NaN])[1]) !== label) notes.push('the cell ' + expr + ' sits beside the step number ' + label + ' but is marked as another step');
          } else if (label !== row.key) notes.push('a row marked for ' + thing + ' ' + row.key + ' prints the label ' + label);
          const known = row.kind === 'loop' || (!!role && (role in COLUMN10[row.kind] || (ARITH10[row.kind] || []).indexOf(role) >= 0)) || ((CHANCE10[row.kind] || []).indexOf(role) >= 0);
          if (!known) notes.push('the cell ' + expr + ' in the row for ' + thing + ' ' + key + ' names no column the rule can recompute' + (role ? ' (' + role + ')' : ''));
          else {
            const ref = rowRef10(row.kind, role, key, args);
            if (ref !== null && ref === ref && !(Math.abs(ref - page) <= halfUnit(ref, digits) + (/sirRun|sirPeakDay|sirIncPeakDay/.test(expr) ? 1e-3 : 1e-9))) notes.push('the row for ' + thing + ' ' + key + ' prints ' + MP.fmt(page, digits) + ' from ' + expr + '; recomputed for that ' + thing + ' it is ' + MP.fmt(ref, digits));
          }
          sp.rowNote = notes.join('; ') || null;
          // and the formula itself names that key where the reference takes it: the first argument in an R₀ row, the third in a day or step row
          const slot = row.kind === 'loop' || row.kind === 'si' ? 2 : 0, extra = [];
          (expr.match(/[A-Za-z_]\w*\([^()]*\)/g) || []).forEach(function (callText) {
            const v = numOf(/^[A-Za-z_]\w*\(([^()]*)\)$/.exec(callText)[1].split(',')[slot]);
            if (v === v && v !== key) extra.push('the cell ' + expr + ' in the row for ' + thing + ' ' + key + ' is computed for ' + thing + ' ' + v);
          });
          if (extra.length) sp.rowNote = [sp.rowNote].concat(extra).filter(Boolean).join('; ');
        }
        spans10.push(sp);
      }
      spans10.forEach(function (sp) {
        const simulated = /sirRun|sirPeakDay|sirIncPeakDay|sirPeakAt|sirFinalAt/.test(sp.expr);
        sp.tol = sp.random || sp.siGap ? Infinity : halfUnit(sp.ref, sp.digits) + (simulated ? 1e-3 : 1e-9);
      });
    }
    const pageOff = function (rule) { return spans10.filter(function (sp) { return sp.rule === rule && !(Math.abs(sp.ref - sp.page) <= sp.tol); }); };
    const rowOff = function (rule) { return spans10.filter(function (sp) { return sp.rule === rule && sp.rowNote; }).map(function (sp) { return sp.rowNote; }); };
    const tied10 = function (rule) { return spans10.filter(function (sp) { return sp.inRow && sp.rule === rule; }).length; };
    const quote10 = function (list) { return list.map(function (sp) { return sp.expr + ': the page prints ' + MP.fmt(sp.page, sp.digits) + ', the reference ' + MP.fmt(sp.ref, sp.digits); }); };
    const says10 = function (bad, list) { list.forEach(function (p) { if (ready10 && !p[1].test(text10)) bad.push('the page does not say it: ' + p[0]); }); };
    // the problems of every generator over 200 seeds, generated once for the rules that read them
    const probs10 = [];
    if (mod10) {
      mod10.exercises.forEach(function (e) { for (let s = 1; s <= 200; s++) { const p = e.gen(MP.rng(s)); if (p) probs10.push([e.id, s, p]); } });
      mod10.placementGens.forEach(function (g, i) { for (let s = 1; s <= 200; s++) { const p = g(MP.rng(s)); if (p) probs10.push(['placement ' + (i + 1), s, p]); } });
    }
    // what the lab printed while the drawing stage drove it: every label row of every canvas, and every readout value
    const labels10 = (ctx && ctx.labLabels10) || [], reads10 = (ctx && ctx.labReads10) || [];
    // the lab's readouts, state by state, as the drawing stage drove it: one run of the epidemic readouts begins with the
    // R₀ value and ends with the overlay value; one run of the chance readouts begins with its R₀ value and ends with the mean period
    const states10 = [], chance10 = [];
    reads10.forEach(function (r) {
      if (r[0] === 'lab-sir-r0-val') states10.push({});
      if (r[0] === 'lab-chance-r0-val') chance10.push({});
      const a = states10[states10.length - 1], c = chance10[chance10.length - 1];
      if (a) a[r[0]] = r[1];
      if (c) c[r[0]] = r[1];
    });
    const full10 = states10.filter(function (s) { return s['lab-sir-logi-at'] !== undefined; });
    const chanceFull10 = chance10.filter(function (s) { return s['lab-chance-mean'] !== undefined; });
    const printed10 = function (s, id) { return Number(String(s[id]).replace(/^[^\d.\-]+/, '')); };      // "≈ 2.695" → 2.695

    /* ---- 10 (1) "Positive" and "negative" name directions, never verdicts; a balancing loop with a delay can overshoot and oscillate ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['names the two everyday words', /\bpositive and negative feedback\b/i],
        ['says they never say whether the outcome is good or bad', /never whether the outcome is good or bad/],
        ['has a welcome reinforcing loop and a ruinous one', /compound interest is reinforcing and welcome[^.]*reinforcing and ruinous/],
        ['has a welcome balancing loop, and says balancing is not calm', /balancing and welcome\. And balancing does not mean calm/],
        ['withdraws the too-strong line', /positive feedback explodes, negative feedback settles[^.]{0,12}says too much/],
        ['states the corrected pair', /reinforcing feedback amplifies and balancing feedback opposes/],
        ['says a balancing loop with a delay can overshoot and oscillate', /a balancing loop with a delay can overshoot and oscillate/]
      ]);
      let settings = 0, printed = 0, verdicts = {}, firstOsc = [];
      if (ready10) {
        // the worked loop: each printed error, and the steps the text names, from the loop itself
        const worked = spans10.filter(function (sp) { return sp.rule === 1; });
        printed = worked.length;
        quote10(pageOff(1)).forEach(function (q) { bad.push('the worked loop: ' + q); });
        rowOff(1).forEach(function (q) { bad.push('the worked loop: ' + q); });
        if (printed < 10) bad.push('only ' + printed + ' errors of the worked loop were checked — too few for the rule to have seen the table');
        const args = /fbStep\(([^)]*)\)/.exec(worked.length ? worked[0].expr : '') || [];
        if (args.length) {
          const a = args[1].split(',').map(Number), g = a[0], d = a[1], e0 = a[3];
          const e = loopRef(g, d, 12, e0), first = function (test) { for (let k = 0; k < e.length; k++) if (test(e[k])) return k; return -1; };
          let coldest = 0;
          e.forEach(function (v, k) { if (v < e[coldest]) coldest = k; });
          [['pushes the error down to nothing by step', first(function (v) { return v === 0; })], ['It crosses the set point at step', first(function (v) { return v < 0; })], ['too cold at step', coldest]].forEach(function (p) {
            const said = new RegExp(p[0] + ' (\\d+)').exec(text10);
            if (!said || Number(said[1]) !== p[1]) bad.push('the page says "' + p[0] + ' ' + (said ? said[1] : '?') + '"; step by step, the loop of gain ' + g + ' and delay ' + d + ' gives step ' + p[1]);
          });
          if (!(e[12] > 0 && e[coldest] < 0)) bad.push('the worked loop neither overshoots nor swings back');
        }
        // the lab's verdicts over every gain and delay its sliders reach, against the closed form: the swings of a balancing
        // loop of gain g and delay d die out only while g < 2 sin(π ÷ (2(2d + 1))), and it settles only if they die out
        for (let d = 0; d <= 3; d++) {
          firstOsc[d] = Infinity;
          for (let gi = 1; gi <= 10; gi++) {
            const g = gi / 10, path = loopRef(g, d, 4000, 8), crossed = signChangesRef(path) > 0, alive = Math.max.apply(null, path.slice(3000).map(Math.abs)) >= 1e-9;
            const want = alive ? 'oscillates' : crossed ? 'settles after overshooting' : 'settles', got = sim.loopVerdict('balancing', g, d, 8);
            settings++; verdicts[want] = (verdicts[want] || 0) + 1;
            if (want === 'oscillates') firstOsc[d] = Math.min(firstOsc[d], g);
            if (got !== want) bad.push('the lab calls a balancing loop of gain ' + g + ' and delay ' + d + ' "' + got + '"; its swings ' + (alive ? 'never die out' : 'die out' + (crossed ? ' after crossing the set point' : ' without ever crossing it')));
            if ((g < 2 * Math.sin(Math.PI / (2 * (2 * d + 1)))) !== !alive) bad.push('the reference run and the closed-form limit disagree at gain ' + g + ', delay ' + d);
            if (d === 0 && crossed) bad.push('a balancing loop with no delay crosses the set point at gain ' + g);
            const lab = sim.loopRun('balancing', g, d, 36, 8);
            for (let k = 0; k < lab.length; k++) if (!(Math.abs(lab[k] - path[k]) <= 1e-9)) { bad.push('the lab loop of gain ' + g + ' and delay ' + d + ' leaves step ' + k + ' at ' + lab[k] + '; step by step it is ' + path[k]); break; }
            if (sim.loopVerdict('reinforcing', g, d, 8) !== 'grows') bad.push('a reinforcing loop of gain ' + g + ' is not said to grow');
          }
        }
        if (!(firstOsc[1] > firstOsc[2] && firstOsc[2] > firstOsc[3])) bad.push('a longer delay does not let a smaller gain keep swinging: the smallest gains that keep oscillating are ' + firstOsc.slice(1).join(', '));
        if (!(verdicts['oscillates'] && verdicts['settles after overshooting'] && verdicts['settles'])) bad.push('the lab never shows one of the three things a balancing loop can do: ' + JSON.stringify(verdicts));
      }
      // the too-strong line is asserted nowhere: in the code not at all, on the page only withdrawn in the same breath
      const OLD = /positive feedback explodes, negative feedback settles/gi;
      ['assets/js/ui.js', 'assets/js/m10.js', 'index.html'].forEach(function (rel) { if (OLD.test(source10(rel))) bad.push(rel + ' still prints "positive feedback explodes, negative feedback settles"'); });
      let m; const oldRe = new RegExp(OLD.source, 'gi');
      while ((m = oldRe.exec(text10)) !== null) if (!/says too much/i.test(text10.slice(m.index, m.index + 90))) bad.push('10-feedback.html prints "positive feedback explodes, negative feedback settles" without withdrawing it');
      probs10.forEach(function (row) { if (/positive feedback explodes|negative feedback settles/i.test(row[2].prompt + ' ' + row[2].solution)) bad.push('10/' + row[0] + ' seed ' + row[1] + ' prints the too-strong line'); });
      if (!/Reinforcing feedback amplifies and balancing feedback opposes[^'"\n]{0,90}a balancing loop with a delay can overshoot and oscillate/.test(source10('assets/js/ui.js'))) bad.push('the catalogue entry for module 10 does not say that reinforcing feedback amplifies, balancing feedback opposes, and a delayed balancing loop can overshoot and oscillate');
      report('module 10 · (1) feedback names a direction, and a delayed balancing loop can overshoot and oscillate (' + printed + ' printed errors, ' + tied10(1) + ' of them table cells tied to the step beside them, ' + settings + ' lab settings, ' + probs10.length + ' generated problems)',
        bad.length === 0,
        bad.length === 0
          ? 'positive and negative never mean good and bad; "positive feedback explodes, negative feedback settles" is printed only to be withdrawn; the balancing loop of gain 0.5 and delay 2 reaches the set point at step 4, crosses it at step 5 and is coldest at step 6; with no delay no balancing setting ever crosses; over the lab\u2019s ' + settings + ' settings the verdict agrees with the closed-form limit gain < 2 sin(π ÷ (2(2d + 1))): ' + verdicts['settles'] + ' settle, ' + verdicts['settles after overshooting'] + ' settle after overshooting, ' + verdicts['oscillates'] + ' keep oscillating (from a gain of ' + MP.fmt(firstOsc[1]) + ' at delay 1, ' + MP.fmt(firstOsc[2]) + ' at delay 2, ' + MP.fmt(firstOsc[3]) + ' at delay 3)'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (2) R₀ = β ÷ γ; growth only while R₀ × S ÷ N is above 1; the number infected peaks where S ÷ N = 1 ÷ R₀; the new infections per day peak earlier ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['defines the basic reproduction number', /R₀ = β ÷ γ/],
        ['defines the effective reproduction number', /Rₜ = R₀ × S ÷ N/],
        ['says the number infected grows only while Rₜ is above 1', /grows only while Rₜ is above 1/],
        ['says where the number infected stops growing', /S ÷ N = 1 ÷ R₀/],
        ['says the two curves peak at different times', /They peak at different times/],
        ['says the lab keeps the two curves apart', /keeps the two curves apart/]
      ]);
      let outbreaks = 0, worstRule = 0, worstInc = 0, worstLab = 0, atTwo = null;
      if (ready10) {
        quote10(pageOff(2)).forEach(function (q) { bad.push('the table of the two peaks: ' + q); });
        rowOff(2).forEach(function (q) { bad.push('the table of the two peaks: ' + q); });
        if (spans10.filter(function (sp) { return sp.rule === 2; }).length < 18) bad.push('too few cells of the two-peaks table were checked for the rule to have seen it');
        [1.5, 2, 2.5, 3, 4, 5].forEach(function (R0) {
          const ref = refRun(R0), lab = sim.sirSolve(R0 * GAMMA, GAMMA, I0, 0.05), sPeak = 1 / R0, sInc = incPeakSRef(R0);
          outbreaks++;
          // the reference outbreak, read at both peaks, against the two rules
          worstRule = Math.max(worstRule, Math.abs(ref.sPeakI - sPeak));
          worstInc = Math.max(worstInc, Math.abs(ref.sPeakInc - sInc));
          if (!(ref.tPeakInc < ref.tPeakI && ref.sPeakInc > ref.sPeakI + 0.02)) bad.push('reference: for R₀ = ' + R0 + ' the new infections per day do not peak clearly before the number infected');
          if (!(ref.s[ref.s.length - 1] < ref.s[1] && ref.s[1] < ref.s[0])) bad.push('reference: the share susceptible does not fall for R₀ = ' + R0);
          // the lab's outbreak against the reference: each peak read on its own
          const off = { 'day of the number infectious peak': Math.abs(lab.tPeakI - ref.tPeakI), 'share susceptible at that peak': Math.abs(lab.sPeakI - ref.sPeakI), 'largest share infectious': Math.abs(lab.peakI - ref.peakI),
            'day of the new-infections peak': Math.abs(lab.tPeakInc - ref.tPeakInc), 'share susceptible at that peak': Math.abs(lab.sPeakInc - ref.sPeakInc), 'final size': Math.abs(lab.final - ref.final) };
          Object.keys(off).forEach(function (k) { worstLab = Math.max(worstLab, off[k]); if (off[k] > (k.indexOf('day') === 0 ? 0.02 : 1e-4)) bad.push('the lab\u2019s ' + k + ' for R₀ = ' + R0 + ' misses the reference by ' + off[k].toExponential(2)); });
          if (!(lab.tPeakInc < lab.tPeakI && lab.sPeakInc > lab.sPeakI + 0.02)) bad.push('the lab: for R₀ = ' + R0 + ' the new infections per day do not peak clearly before the number infected');
          if (Math.abs(sim.sirIncPeakS(R0, I0) - sInc) > 0.003) bad.push('the lab\u2019s equation for the new-infections peak gives ' + sim.sirIncPeakS(R0, I0) + ' for R₀ = ' + R0 + '; the root of ln s = 2 R₀ s − R₀ − 1 is ' + sInc);
          if (Math.abs(sim.sirPeakS(R0) - sPeak) > 1e-15) bad.push('the lab\u2019s rule for the number-infectious peak is not S ÷ N = 1 ÷ R₀');
          if (R0 === 2) atTwo = { sInc: ref.sPeakInc, sPeak: ref.sPeakI, days: ref.tPeakI - ref.tPeakInc };
        });
        if (worstRule > 0.003) bad.push('in the reference outbreaks the number infectious peaks as much as ' + worstRule + ' away from S ÷ N = 1 ÷ R₀');
        if (worstInc > 0.003) bad.push('in the reference outbreaks the new infections per day peak as much as ' + worstInc + ' away from the root of ln s = 2 R₀ s − R₀ − 1');
        // the two curves are labelled apart: two canvases, each band naming its own curve, and two sets of readouts
        ['lab-sir', 'lab-sir-inc'].forEach(function (id) { if (!new RegExp('<canvas[^>]*\\bid="' + id + '"').test(html10)) bad.push('the epidemic lab has no canvas ' + id + ' of its own'); });
        const rowsOf = function (id) { return labels10.filter(function (l) { return l.indexOf(id + '::') === 0; }).join('\n'); };
        if (!/(?:infectious peak: [\d.]+ days?, S\/N [\d.]+%|infectious \(orange\): peak on [\d.]+ days?, [\d.]+% still susceptible|the number infectious peaks on [\d.]+ days?, when [\d.]+% are still susceptible)/.test(rowsOf('lab-sir')) || /new infections/.test(rowsOf('lab-sir'))) bad.push('the canvas of the number infectious does not name its own peak, and only it, in its band');
        if (!/(?:new infections peak: [\d.]+ days?, S\/N [\d.]+%|new infections: peak on [\d.]+ days?, [\d.]+% still susceptible|the new infections per day peak on [\d.]+ days?, when [\d.]+% are still susceptible)/.test(rowsOf('lab-sir-inc')) || /infectious peak:|the number infectious peaks on/.test(rowsOf('lab-sir-inc'))) bad.push('the canvas of the new infections per day does not name its own peak, and only it, in its band');
        [['lab-sir-peak-day', /^number infectious, peaks on$/], ['lab-sir-peak-s', /^number infectious, share still susceptible at its peak$/], ['lab-sir-peak-rule', /^number infectious, the same share from 1 ÷ R₀$/],
         ['lab-sir-inc-day', /^new infections per day, peak on$/], ['lab-sir-inc-s', /^new infections per day, share still susceptible at its peak$/]].forEach(function (p) {
          const block = new RegExp('<div class="mix-read">((?:(?!<div class="mix-read">)[\\s\\S])*?)<span class="num[^>]*>\\s*<span id="' + p[0] + '"').exec(html10);     // the one readout that holds it
          const lab = block ? /<span class="mix-k">([\s\S]*?)<\/span>(?=<span class="num)/.exec(block[0]) : null;
          if (!lab || !p[1].test(tidy(lab[1]))) bad.push('the readout ' + p[0] + ' is not labelled as its own curve\u2019s peak: "' + (lab ? tidy(lab[1]) : 'missing') + '"');
        });
        if (!labels10.length) bad.push('the drawing stage recorded no label rows for the lab');
        // what the lab printed in every state the stage reached: each peak read on its own
        if (full10.length < 5) bad.push('the stage reached only ' + full10.length + ' states of the epidemic readouts — too few to have read the lab');
        full10.forEach(function (s) {
          const R0 = Number(s['lab-sir-r0-val']), ref = refRun(R0);
          [['lab-sir-peak-day', ref.tPeakI, 3, 0.02], ['lab-sir-peak-s', 100 * ref.sPeakI, 3, 5e-3], ['lab-sir-peak-rule', 100 / R0, 3, 1e-9], ['lab-sir-inc-day', ref.tPeakInc, 3, 0.02],
           ['lab-sir-inc-s', 100 * ref.sPeakInc, 3, 5e-3], ['lab-sir-peak-i', 100 * ref.peakI, 3, 5e-3]].forEach(function (p) {
            if (s[p[0]] === undefined) { bad.push('the lab never printed ' + p[0]); return; }
            if (!(Math.abs(printed10(s, p[0]) - p[1]) <= halfUnit(p[1], p[2]) + p[3])) bad.push('the lab prints ' + s[p[0]] + ' for ' + p[0] + ' at R₀ = ' + R0 + '; the reference gives ' + MP.fmt(p[1], p[2]));
          });
        });
      }
      report('module 10 · (2) R₀ = β ÷ γ, growth while Rₜ is above 1, and the two peaks read apart (' + outbreaks + ' outbreaks by the reference solver, ' + spans10.filter(function (sp) { return sp.rule === 2; }).length + ' page values, ' + tied10(2) + ' of them table cells tied to the R₀ of their row)',
        bad.length === 0,
        bad.length === 0
          ? 'the reference outbreaks peak in number infectious within ' + worstRule.toExponential(1) + ' of S ÷ N = 1 ÷ R₀, and in new infections per day within ' + worstInc.toExponential(1) + ' of the root of ln s = 2 R₀ s − R₀ − 1, always earlier; for R₀ = 2 that is S ÷ N = ' + atTwo.sInc.toFixed(3) + ' against ' + atTwo.sPeak.toFixed(3) + ', ' + atTwo.days.toFixed(1) + ' days apart; the lab\u2019s own peaks and final sizes agree with the reference to ' + worstLab.toExponential(1) + '; each curve has its own canvas, band and readouts'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (3) the herd-immunity threshold 1 − 1 ÷ R₀ is not the final size z of z = 1 − e^(−R₀ z) ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['names the threshold', /herd-immunity threshold, 1 − 1 ÷ R₀/],
        ['says it is not the share that ends up infected', /It is not the share that ends up infected/],
        ['explains the overshoot', /more infectious people than at any time before[^.]*\./],
        ['says the outbreak sweeps on past the threshold', /It sweeps on past the threshold, and only then dies out/],
        ['gives the final-size equation', /z = 1 − e\^\(−R₀ z\)/]
      ]);
      let rows = 0, worstEq = 0, worstRun = 0, shown = '';
      if (ready10) {
        // no sentence makes the threshold the final size
        text10.match(/[^.!?]+[.!?]+/g).forEach(function (sen) { if (/threshold/i.test(sen) && /threshold[^.;]{0,80}\b(?:is|equals|means)\s+(?:the\s+)?(?:final|eventual|total)\s+(?:size|share)|final size[^.;]{0,40}\bis\s+(?:the\s+)?herd[- ]immunity threshold/i.test(sen)) bad.push('a sentence makes the threshold the final size: "' + sen.trim().slice(0, 110) + '"'); });
        quote10(pageOff(3)).forEach(function (q) { bad.push('the table of the threshold against the final size: ' + q); });
        rowOff(3).forEach(function (q) { bad.push('the table of the threshold against the final size: ' + q); });
        [1.5, 2, 3, 4].forEach(function (R0) {
          const zEq = finalSizeRef(R0), zRun = refRun(R0).final, thr = 1 - 1 / R0, lab = sim.sirSolve(R0 * GAMMA, GAMMA, I0, 0.05);
          rows++;
          worstEq = Math.max(worstEq, Math.abs(sim.sirFinal(R0) - zEq));
          worstRun = Math.max(worstRun, Math.abs(zRun - zEq), Math.abs(lab.final - zEq));
          if (!(zRun > thr + 0.15 && lab.final > thr + 0.15)) bad.push('the simulated outbreak for R₀ = ' + R0 + ' does not run well past its herd-immunity threshold');
          if (zEq < 0.999 && zEq <= thr) bad.push('reference: the final size does not exceed the threshold for R₀ = ' + R0);
          if (R0 === 2 || R0 === 3) shown += (shown ? ', and for ' : 'for ') + 'R₀ = ' + R0 + ' the threshold is ' + MP.fmt(100 * thr, 4) + '% but ' + MP.fmt(100 * zRun, 4) + '% are infected in the end';
        });
        if (worstEq > 1e-9) bad.push('the lab\u2019s solution of z = 1 − e^(−R₀ z) is off by ' + worstEq);
        if (worstRun > 5e-5) bad.push('a simulated final size misses the equation by ' + worstRun + ' — visible at the two decimals the page prints');
        if (spans10.filter(function (sp) { return sp.rule === 3; }).length < 16) bad.push('too few cells of the threshold table were checked for the rule to have seen it');
        // what the lab printed in every state the stage reached: the threshold and the final size, apart
        full10.forEach(function (s) {
          const R0 = Number(s['lab-sir-r0-val']), ref = refRun(R0), thr = 1 - 1 / R0;
          [['lab-sir-threshold', 100 * thr, 1e-9], ['lab-sir-final-eq', 100 * finalSizeRef(R0), 1e-9], ['lab-sir-final-run', 100 * ref.final, 2e-2], ['lab-sir-overshoot', 100 * (ref.final - thr), 2e-2]].forEach(function (p) {
            if (s[p[0]] === undefined) { bad.push('the lab never printed ' + p[0]); return; }
            if (!(Math.abs(Number(s[p[0]]) - p[1]) <= halfUnit(p[1], 3) + p[2])) bad.push('the lab prints ' + s[p[0]] + ' for ' + p[0] + ' at R₀ = ' + R0 + '; the reference gives ' + MP.fmt(p[1], 3));
          });
          if (s['lab-sir-diff'] !== undefined && !(Number(s['lab-sir-diff']) < 0.01)) bad.push('the lab prints its simulation ' + s['lab-sir-diff'] + '% from the equation');
        });
      }
      report('module 10 · (3) the herd-immunity threshold is not the final size (' + rows + ' outbreaks, ' + spans10.filter(function (sp) { return sp.rule === 3; }).length + ' page values, ' + tied10(3) + ' of them table cells tied to the R₀ of their row)',
        bad.length === 0,
        bad.length === 0
          ? shown + '; the simulated final sizes agree with z = 1 − e^(−R₀ z) to ' + worstRun.toExponential(1) + ', the lab\u2019s equation solver to ' + worstEq.toExponential(1) + '; every simulated outbreak runs past its threshold; no sentence equates the two'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (4) the early doubling time is ln 2 ÷ (β − γ), not ln 2 ÷ β ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['gives the early doubling time', /doubles every ln 2 ÷ \(β − γ\)/],
        ['says why not ln 2 ÷ β', /not ln 2 ÷ β, because people recover while it spreads/]
      ]);
      let outbreaks = 0, worst = 0, leastWrong = 1;
      if (ready10) {
        quote10(pageOff(4)).forEach(function (q) { bad.push('the worked doubling time: ' + q); });
        [1.25, 1.5, 2, 3, 4, 6].forEach(function (R0) {
          const beta = R0 * GAMMA, ref = refRun(R0);
          outbreaks++;
          // from the reference outbreak, while nearly everyone is susceptible: the days the number infectious takes to double
          const day = function (level) { let k = 0; while (k < ref.i.length - 1 && ref.i[k + 1] < level) k++; return ref.t[k] + (level - ref.i[k]) / (ref.i[k + 1] - ref.i[k]) * (ref.t[k + 1] - ref.t[k]); };
          const want = LN2 / (beta - GAMMA);
          [2e-5, 4e-5].forEach(function (level) {
            const measured = day(level) - day(level / 2);
            worst = Math.max(worst, Math.abs(measured - want) / want);
            leastWrong = Math.min(leastWrong, Math.abs(measured - LN2 / beta) / measured);
          });
          if (Math.abs(sim.sirDoubling(beta, GAMMA) - want) > 1e-12) bad.push('the lab\u2019s early doubling time for R₀ = ' + R0 + ' is ' + sim.sirDoubling(beta, GAMMA) + ' days, not ln 2 ÷ (β − γ) = ' + want);
        });
        if (worst > 0.005) bad.push('the doubling the reference outbreaks show misses ln 2 ÷ (β − γ) by ' + (100 * worst).toFixed(2) + '%');
        if (leastWrong < 0.05) bad.push('ln 2 ÷ β would have done as well: the reference doubling times are within ' + (100 * leastWrong).toFixed(1) + '% of it');
        // every generated doubling problem states the rule and rejects ln 2 ÷ β
        probs10.filter(function (row) { return row[0] === 'sir-doubling'; }).forEach(function (row) {
          if (!/ln 2 ÷ \(β − γ\)/.test(row[2].solution) || !/Not <span class="num">ln 2 ÷ β<\/span>: people recover while it spreads/.test(row[2].solution)) bad.push('sir-doubling seed ' + row[1] + ': the solution does not give ln 2 ÷ (β − γ) and reject ln 2 ÷ β');
        });
      }
      report('module 10 · (4) the early doubling time is ln 2 ÷ (β − γ) (' + outbreaks + ' outbreaks, ' + probs10.filter(function (r) { return r[0] === 'sir-doubling' || r[0] === 'p10-doubling'; }).length + ' generated problems)',
        bad.length === 0,
        bad.length === 0
          ? 'the doubling the reference outbreaks show agrees with ln 2 ÷ (β − γ) to ' + (100 * worst).toFixed(2) + '% and misses ln 2 ÷ β by at least ' + (100 * leastWrong).toFixed(0) + '%; the page prints ' + spans10.filter(function (sp) { return sp.rule === 4; }).map(function (sp) { return sp.expr + ' → ' + MP.fmt(sp.page, sp.digits) + ' days'; }).join(', ') + '; every generated problem states ln 2 ÷ (β − γ) and rejects ln 2 ÷ β'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (5) SI is exactly a logistic curve; the SIR curve is never called one ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['gives the SI rule, with its room left', /di\/dt = β i \(1 − i\)/],
        ['says the SI curve is a logistic curve and the SIR curve is not one', /So the SI curve is logistic and the SIR curve is not\./],
        ['says why it is not: people also leave the infectious group', /people are also leaving the infectious group/]
      ]);
      let cases = 0, worst = 0, labWorst = 0, leastGap = 1;
      if (ready10) {
        // nowhere — page, lab labels, code, generated problems — does the SIR curve get called logistic
        const WRONG = [/\bSIR\b[^.;]{0,60}\b(?:is|are|forms|follows|gives|makes|draws|produces)\b(?:\s+(?:exactly|precisely|a|an|the))*\s*(?:a |an |the )?logistic\b/i,
          /\blogistic\s+(?:curve|growth|equation|model)?\s*(?:of|for|in)\s+the\s+SIR\b/i, /\bSIR\s+logistic\b|\blogistic\s+SIR\b/i];
        [text10].concat(labels10).concat([source10('assets/js/m10.js')]).concat(probs10.map(function (r) { return r[2].prompt + ' ' + r[2].solution; })).forEach(function (s) {
          WRONG.forEach(function (re) { const m = re.exec(s); if (m) bad.push('the SIR curve is called logistic: "\u2026' + s.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' ') + '\u2026"'); });
        });
        // SI: the reference solver and the lab\u2019s own step-by-step run against the closed form, and the lab\u2019s closed form itself
        [[0.3, 0.01, 10], [0.3, 0.01, 20], [0.3, 0.01, 30], [0.5, 0.001, 12], [0.2, 0.05, 40]].forEach(function (c) {
          const closed = logistic(c[0], c[1], c[2]), ref = sirRef(c[0], 0, c[1], 2e-5, c[2]), lab = sim.sirRun(c[0], 0, c[1], 0.01, c[2]);
          cases++;
          worst = Math.max(worst, Math.abs(ref.i[ref.i.length - 1] - closed));
          labWorst = Math.max(labWorst, Math.abs(lab.i[lab.i.length - 1] - closed), Math.abs(sim.siCurve(c[0], c[1], c[2]) - closed));
        });
        if (worst > 1e-7) bad.push('the reference SI run misses the logistic curve by ' + worst);
        if (labWorst > 1e-9) bad.push('the lab\u2019s SI curve misses the logistic curve by ' + labWorst + ' — the page says far better than one part in ten billion');
        // the page\u2019s table: both differences below one part in ten billion, and the shares themselves right
        const gapCells = spans10.filter(function (sp) { return sp.siGap; });
        if (gapCells.length < 3) bad.push('too few rows of the SI table were checked for the rule to have seen it');
        gapCells.forEach(function (sp) {
          if (!(sp.page < 1)) bad.push(sp.expr + ': the page prints ' + MP.fmt(sp.page, sp.digits) + ' parts in ten billion');
          if (!(sp.ref < 1)) bad.push('reference: the SI model and the formula differ by ' + MP.fmt(sp.ref, 3) + ' parts in ten billion');
        });
        quote10(pageOff(5)).forEach(function (q) { bad.push('the SI table: ' + q); });
        rowOff(5).forEach(function (q) { bad.push('the SI table: ' + q); });
        // SIR: the number infectious turns and falls, while the logistic curve with the same start and early growth is far above it at the peak
        [2, 3, 4].forEach(function (R0) {
          const ref = refRun(R0), atPeak = logistic(R0 * GAMMA - GAMMA, I0, ref.tPeakI);
          if (!(ref.i[ref.i.length - 1] < 1e-6 * ref.peakI)) bad.push('reference: the number infectious for R₀ = ' + R0 + ' does not fall back after its peak');
          leastGap = Math.min(leastGap, atPeak - ref.peakI);
        });
        if (leastGap < 0.2) bad.push('reference: a logistic curve with the same start would come within ' + leastGap + ' of an SIR peak');
      }
      report('module 10 · (5) SI is exactly a logistic curve, and the SIR curve is never called one (' + cases + ' SI cases, ' + spans10.filter(function (sp) { return sp.rule === 5; }).length + ' page values, ' + tied10(5) + ' of them table cells tied to the day of their row)',
        bad.length === 0,
        bad.length === 0
          ? 'the reference SI solver agrees with i = i₀e^(βt) ÷ (1 − i₀ + i₀e^(βt)) to ' + worst.toExponential(1) + ', the lab\u2019s to ' + labWorst.toExponential(1) + ' (the page prints both differences below one part in ten billion); an SIR peak falls back to nothing afterwards while the same-start logistic curve is at least ' + MP.fmt(100 * leastGap, 3) + ' points above it; no page sentence, lab label, code comment or generated problem calls the SIR curve logistic'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (6) R₀ is a number about a place, not a fixed property of a germ; every infection is invented; R₀ is not Rₜ ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['says R₀ is not a fixed property of the infection', /not a fixed property of an infection/],
        ['says it depends on how people meet', /depends on how often people meet/],
        ['promises that every infection named is invented, and why', /Every infection named in this module is invented[^.]*a number for a real one would need its setting and a source/],
        ['says R₀ is not Rₜ, and what each describes', /Nor is R₀ the same number as Rₜ[^.]*the first describes the start, when everyone is susceptible, and the second describes now/]
      ]);
      let texts = 0, outbreaks = 0;
      if (ready10) {
        // no real infection is named anywhere in the module: not on the page, not in the lab, not in a generated problem
        const REAL = /\b(?:influenza|flu|covid|coronavirus|sars|mers|measles|mumps|rubella|chicken ?pox|shingles|smallpox|monkeypox|mpox|ebola|malaria|tuberculosis|cholera|typhoid|plague|polio|rabies|hepatitis|herpes|hiv|aids|dengue|zika|chikungunya|meningitis|pneumonia|whooping cough|pertussis|scarlet fever|glandular fever|mononucleosis|lyme|norovirus|rotavirus|salmonella|common cold|cold sore|gonorrhoea|chlamydia|syphilis|tetanus|diphtheria|yellow fever|marburg|lassa|hantavirus|nipah)\b/i;
        const everything = [text10].concat(labels10).concat(probs10.map(function (r) { return r[2].prompt + ' ' + r[2].solution; }));
        texts = everything.length;
        everything.forEach(function (s) { const m = REAL.exec(s); if (m) bad.push('a real infection is named without its setting and a source: "' + m[0] + '"'); });
        // Rₜ is R₀ × S ÷ N: it starts at R₀, and falls with S through an outbreak to below 1
        [1.5, 2, 3, 4].forEach(function (R0) {
          const ref = refRun(R0);
          outbreaks++;
          for (let k = 1; k < ref.s.length; k++) if (ref.s[k] > ref.s[k - 1] + 1e-15) { bad.push('reference: the share susceptible rises for R₀ = ' + R0); break; }
          if (!(R0 * ref.s[ref.s.length - 1] < 0.95)) bad.push('reference: Rₜ = R₀ × S ÷ N does not end an outbreak below 1 for R₀ = ' + R0);
        });
        [1.25, 1.5, 2, 2.5, 3, 4, 5, 8].forEach(function (R0) { [0.2, 0.25, 0.4, 0.5, 0.6, 0.8].forEach(function (share) { if (sim.rEff(R0, share) !== R0 * share) bad.push('the lab\u2019s Rₜ is not R₀ × S ÷ N at R₀ = ' + R0 + ', S ÷ N = ' + share); }); });
        probs10.filter(function (r) { return r[0] === 'sir-r0' || r[0] === 'sir-beta'; }).forEach(function (r) { if (!/not a fixed property of the germ/.test(r[2].solution)) bad.push('10/' + r[0] + ' seed ' + r[1] + ': the solution does not say that R₀ is not a fixed property of the germ'); });
      }
      report('module 10 · (6) R₀ is a number about a place; every infection is invented; R₀ is not Rₜ (' + texts + ' texts read, ' + outbreaks + ' outbreaks)',
        bad.length === 0,
        bad.length === 0
          ? 'no real infection is named in the page, the lab or ' + probs10.length + ' generated problems, so no R₀ needs a source; the page says R₀ is not a fixed property of an infection and differs with how often people meet; Rₜ = R₀ × S ÷ N exactly, starting at R₀ and ending each reference outbreak below 1; every generated R₀ and β solution says R₀ is not a fixed property of the germ'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (7) the model's assumptions are stated, and it is a teaching model ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['assumes everyone mixes alike', /Everyone mixes alike\. An infectious person's contacts are a fair sample of the whole population/],
        ['assumes a closed population', /The population is closed\. While the outbreak runs, nobody arrives, leaves, is born or dies of anything else/],
        ['assumes recovery is for good', /Recovery is for good\. Everyone who recovers is immune from then on/],
        ['assumes constant rates', /The rates are constant\. A fixed mean infectious period, and a recovery rate that does not depend on how long someone has been ill/],
        ['says it is a teaching model, not a forecast, and not medical advice', /It is a teaching model, not a forecast, and not medical advice\./],
        ['says so again beside the chance simulation', /This is a teaching model, not a forecast or medical advice\./]
      ]);
      let runs = 0;
      if (ready10) {
        // recovery is for good, in the lab's numbers as in its words: the recovered share never falls
        [1.5, 2, 3, 4].forEach(function (R0) { [0.2, 0.05].forEach(function (dt) {
          const run = sim.sirSolve(R0 * GAMMA, GAMMA, I0, dt);
          runs++;
          for (let k = 1; k < run.r.length; k++) if (run.r[k] < run.r[k - 1] - 1e-15) { bad.push('the recovered share falls at step ' + k + ' of the lab\u2019s run for R₀ = ' + R0 + ' with step ' + dt + ': recovery would not be for good'); break; }
        }); });
      }
      report('module 10 · (7) the assumptions are stated: even mixing, a closed population, lasting immunity, constant rates — and it is a teaching model (' + runs + ' lab runs)',
        bad.length === 0,
        bad.length === 0
          ? 'all four assumptions and the disclaimer are on the page (the disclaimer twice: Read and Play); in ' + runs + ' lab runs the recovered share never falls; the closed population is counted in rule (8), the constant rates show in rule (4)'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (8) S + I + R = N at every step, and halving the step changes neither the peak nor the final size visibly ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [['says the bookkeeping must balance', /S \+ I \+ R = N at every step/], ['says halving the step must not change the answer by anything visible', /halving it must not change the answer by anything visible/]]);
      let runs = 0, worstGap = 0, worstPeak = 0, worstFinal = 0, coarsest = 0, worstRef = 0, states = 0;
      if (ready10) {
        quote10(pageOff(8)).forEach(function (q) { bad.push('the box on step size: ' + q); });
        // the page\u2019s own three steps print one peak and one final size
        const cell = function (name, dt) { return spans10.filter(function (sp) { return sp.expr === name + '(2, ' + dt + ')*100'; })[0]; };
        [0.2, 0.1, 0.05].forEach(function (dt) {
          [0.2, 0.1, 0.05].forEach(function (other) {
            ['sirPeakAt', 'sirFinalAt'].forEach(function (name) {
              if (!cell(name, dt) || !cell(name, other)) { bad.push('the page does not print ' + name + ' for steps of ' + dt + ' and ' + other + ' days'); return; }
              if (Math.abs(cell(name, dt).page - cell(name, other).page) > halfUnit(cell(name, other).page, cell(name, other).digits)) bad.push('the page prints different values of ' + name + ' for steps of ' + dt + ' and ' + other + ' days');
            });
          });
        });
        // the whole R₀ slider: four steps, each half the one before
        for (let i = 0; i <= 28; i++) {
          const R0 = Number((1.2 + 0.1 * i).toPrecision(12)), out = [0.2, 0.1, 0.05, 0.025].map(function (dt) { return sim.sirSolve(R0 * GAMMA, GAMMA, I0, dt); });
          runs++;
          out.forEach(function (run) { for (let k = 0; k < run.s.length; k++) worstGap = Math.max(worstGap, Math.abs(run.s[k] + run.i[k] + run.r[k] - 1)); });
          for (let j = 1; j < out.length; j++) {
            worstPeak = Math.max(worstPeak, Math.abs(out[j - 1].peakI - out[j].peakI), Math.abs(out[j - 1].peakInc - out[j].peakInc));
            worstFinal = Math.max(worstFinal, Math.abs(out[j - 1].final - out[j].final));
          }
          coarsest = Math.max(coarsest, Math.abs(out[0].peakI - out[3].peakI), Math.abs(out[0].final - out[3].final));
        }
        const coarse = sim.sirSolve(2 * GAMMA, GAMMA, I0, 0.2), fine = refRun(2);
        worstRef = Math.max(Math.abs(coarse.peakI - fine.peakI), Math.abs(coarse.final - fine.final), Math.abs(coarse.sPeakI - fine.sPeakI), Math.abs(coarse.sPeakInc - fine.sPeakInc), Math.abs(coarse.tPeakI - fine.tPeakI) * 1e-3);
        if (worstGap > 1e-12) bad.push('S + I + R departs from the whole population by ' + worstGap + ' during a run');
        if (worstPeak > 1e-4 || worstFinal > 1e-4) bad.push('halving the step moves the peak by ' + (100 * worstPeak).toFixed(3) + ' or the final size by ' + (100 * worstFinal).toFixed(3) + ' percentage points — visible at the two decimals the lab prints');
        if (worstRef > 1e-4) bad.push('the lab\u2019s coarsest step misses the reference by ' + worstRef);
        // what the lab printed as the stage drove it: the shortfalls it reports are nothing to see
        full10.forEach(function (s) {
          states++;
          [['lab-sir-step-peak', 0.01], ['lab-sir-step-final', 0.01], ['lab-sir-diff', 0.01], ['lab-sir-conserve', 0.005]].forEach(function (p) { if (s[p[0]] !== undefined && !(Number(s[p[0]]) < p[1])) bad.push('the lab prints ' + s[p[0]] + '% for ' + p[0] + ' — a visible shortfall'); });
        });
        if (states < 5) bad.push('the stage reached only ' + states + ' states of the epidemic readouts — too few to have read the lab');
      }
      report('module 10 · (8) S + I + R = N at every step, and the step does not show (' + runs + ' lab runs × 4 steps, ' + states + ' lab states, ' + spans10.filter(function (sp) { return sp.rule === 8; }).length + ' page values)',
        bad.length === 0,
        bad.length === 0
          ? 'the three groups never leave the whole population by more than ' + worstGap.toExponential(1) + '; from a step of 0.2 days to one of 0.025 the largest share infectious moves by at most ' + (100 * coarsest).toExponential(1) + ' points and the final size by as much; the coarsest step is within ' + worstRef.toExponential(1) + ' of the reference; in every state the stage reached, the lab printed the step\u2019s effect and its own bookkeeping shortfall as nothing'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (9) one case takes off by chance: about 1 − 1 ÷ R₀ above 1, with exponentially distributed waiting times ---- */
    {
      const bad = MISSING10.slice();
      says10(bad, [
        ['says the smooth equations always take off above 1, and that chance decides for one case', /the outbreak always grows\. In the world, chance decides whether a new outbreak dies out or takes off/],
        ['states the recovery-time assumption', /assumes exponentially distributed infectious periods[^.]*the mean is 1 ÷ γ/],
        ['gives the chance of a major outbreak from one case', /chance that a single case grows into a major outbreak is 1 − 1 ÷ R₀ when R₀ is above 1, and nothing at or below it/],
        ['counts a run as taken off at a take-off size, not as a major outbreak', /count a run as having reached take-off once 40 people are infectious at once/],
        ['names the table\u2019s chance column as the chance of reaching 40 before dying out', /Chance of reaching 40 infectious before dying out, from one case/],
        ['says the chance of reaching take-off comes down to the rule as the take-off size grows', /comes down to it as the take-off size grows/],
        ['says the lab draws infectious periods from an exponential distribution', /Infectious periods are drawn from an exponential distribution with a mean of 7 days/]
      ]);
      const R0S = [0.5, 0.8, 0.9, 1, 1.2, 1.5, 2, 3, 4];
      let settings = 0, worstLab = 0, worstRef = 0, events = 0, labStates = 0, mean9 = 0, short9 = 0, limitGap9 = 0;
      if (ready10) {
        // the worked block's title counts its runs, and the table has a column for each chance
        const title = /Example: one case, (.+?) times/.exec(text10), small = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
        const said = title ? title[1].trim().split(' ').reduce(function (n, w) { return /thousand|million/.test(w) ? n * (w === 'thousand' ? 1000 : 1e6) : n + (small[w] || 0); }, 0) : NaN;
        const runs = {};
        spans10.forEach(function (sp) { const m = /outbreakShare\([\d.]+, (\d+),/.exec(sp.expr); if (m) runs[m[1]] = 1; });
        const counted = Object.keys(runs);
        if (!(said > 0 && counted.length === 1 && Number(counted[0]) === said)) bad.push('the worked block is titled "one case, ' + (title ? title[1] : '?') + ' times" but its table counts ' + counted.join(', ') + ' runs');
        const rows = (html10.match(/data-chance-row=/g) || []).length, limits = (html10.match(/data-chance-cell="limit"/g) || []).length, reaches = (html10.match(/data-chance-cell="reach"/g) || []).length;
        if (!(rows >= 4 && limits === rows && reaches === rows)) bad.push('the table has ' + rows + ' rows, ' + reaches + ' cells for the chance of reaching 40 and ' + limits + ' for the rule 1 − 1 ÷ R₀');
        if (!/<th class="r"><span class="num">1 − 1 ÷ R₀<\/span><\/th>/.test(html10)) bad.push('the table has no column headed 1 − 1 ÷ R₀');
        R0S.forEach(function (R0) { limitGap9 = Math.max(limitGap9, Math.abs(ruinRef(R0, 40) - (R0 > 1 ? 1 - 1 / R0 : 0))); });
        [5, 10, 20, 40, 80].forEach(function (big) { const a = ruinRef(1.5, big), b = ruinRef(1.5, big * 2); if (!(a > b && b >= 1 - 1 / 1.5)) bad.push('the chance of reaching a take-off size does not come down to 1 − 1 ÷ R₀ as the size grows (size ' + big + ')'); });
      }
      if (ready10) {
        // module 07\u2019s promise is kept
        const p07 = tidy(source10('07-probability.html'));
        if (!/module 10[^.]{0,200}(outbreak|epidemic)/i.test(p07) && !/(outbreak|epidemic)[^.]{0,200}module 10/i.test(p07)) bad.push('07-probability.html no longer says that module 10 will show whether an outbreak dies out or takes off');
        // the lab\u2019s closed form against gambler\u2019s ruin: (1 − 1 ÷ R₀) ÷ (1 − R₀⁻ᵇⁱᵍ), which is 1 ÷ big at R₀ = 1
        R0S.forEach(function (R0) { if (Math.abs(sim.outbreakTheory(R0, 40) - ruinRef(R0, 40)) > 1e-12) bad.push('the lab\u2019s theory gives ' + sim.outbreakTheory(R0, 40) + ' for R₀ = ' + R0 + '; gambler\u2019s ruin gives ' + ruinRef(R0, 40)); });
        // the simulation against it: the page\u2019s own 4000 runs for each R₀, and 4000 of the checker\u2019s from another generator and another chain
        R0S.forEach(function (R0) {
          const p = ruinRef(R0, 40), n = 4000, se = Math.sqrt(p * (1 - p) / n), lab = sim.outbreakChance(R0 * GAMMA, GAMMA, n, 1, 40), mine = refOutbreakShare(R0, GAMMA, n, 90001, 40);
          settings++;
          worstLab = Math.max(worstLab, Math.abs(lab - p) / se);
          worstRef = Math.max(worstRef, Math.abs(mine - p) / se);
        });
        if (worstLab > 4) bad.push('the lab\u2019s simulated chance of a major outbreak is ' + worstLab.toFixed(1) + ' standard errors from the theory');
        if (worstRef > 4) bad.push('the checker\u2019s own chain is ' + worstRef.toFixed(1) + ' standard errors from the theory — the theory or the test is wrong');
        // the page\u2019s table
        spans10.filter(function (sp) { return sp.rule === 9; }).forEach(function (sp) {
          const m = /outbreakShare\(([\d.]+), (\d+),/.exec(sp.expr);
          if (!m) { if (!(Math.abs(sp.ref - sp.page) <= sp.tol)) bad.push(sp.expr + ': the page prints ' + MP.fmt(sp.page, sp.digits) + ', the reference ' + MP.fmt(sp.ref, sp.digits)); return; }
          const p = ruinRef(Number(m[1]), 40), n = Number(m[2]), se = 100 * Math.sqrt(p * (1 - p) / n);
          if (!(Math.abs(sp.page - 100 * p) <= 4 * se + 100 / n)) bad.push('the page prints ' + MP.fmt(sp.page, sp.digits) + '% of runs taking off for R₀ = ' + m[1] + '; the theory gives ' + MP.fmt(100 * p, 2) + '% (\u00B1' + MP.fmt(4 * se, 2) + ' points for ' + n + ' runs)');
        });
        // and each of its cells is computed for the R₀ its row prints, not for another row's
        rowOff(9).forEach(function (q) { bad.push('the chance table: ' + q); });
        // what the lab printed as the stage drove it: its share is its own count, and its theory line is the theory
        // what the lab drew as the stage drove it, in each of the three lengths its band rows come in: its share is its own
        // count; the chance of reaching 40 before dying out is gambler's ruin, and the rule is 1 − 1 ÷ R₀, nothing at or below 1
        labels10.filter(function (l) { return l.indexOf('lab-chance::') === 0; }).forEach(function (l) {
          const r0 = /R₀ = ([\d.]+)/.exec(l), took = /(\d+) of (\d+)(?: took off)?(?: — |, |: )([\d.]+)%/.exec(l);
          if (!r0 || !took) { bad.push('the lab\u2019s chance panel prints a row the rule cannot read: "' + l + '"'); return; }
          const R0 = Number(r0[1]), runs = Number(took[2]), share = 100 * Number(took[1]) / runs;
          const reach = 100 * ruinRef(R0, 40), rule = R0 > 1 ? 100 * (1 - 1 / R0) : 0;
          const saidOf = function (v) { return v < 0.005 ? 'about nothing' : MP.fmt(v, 2) + '%'; };
          if (!(Math.abs(Number(took[3]) - share) <= 0.5 * Math.pow(10, Math.floor(Math.log10(share || 1)) - 1))) bad.push('the lab prints ' + took[3] + '% took off where its own count is ' + took[1] + ' of ' + runs);
          const m = /the chance of reaching (\d+) before dying out is (about nothing|[\d.]+%); 1 − 1 ÷ R₀ gives (about nothing|[\d.]+%)/.exec(l) || /\(reaching (\d+): (about nothing|[\d.]+%); 1 − 1 ÷ R₀: (about nothing|[\d.]+%)\)/.exec(l);
          if (m) {
            if (Number(m[1]) !== 40) bad.push('the lab names a take-off size of ' + m[1] + ': "' + l + '"');
            if (m[2] !== saidOf(reach)) bad.push('the lab prints the chance of reaching 40 as ' + m[2] + ' for R₀ = ' + R0 + '; gambler\u2019s ruin gives ' + saidOf(reach));
            if (m[3] !== saidOf(rule)) bad.push('the lab prints the rule 1 − 1 ÷ R₀ as ' + m[3] + ' for R₀ = ' + R0 + '; it is ' + saidOf(rule));
          } else if (/dying out|reaching|R₀ gives|R₀:/.test(l)) bad.push('the lab\u2019s chance panel prints a line about the chances that the rule cannot read: "' + l + '"');
          if (/the theory|by luck/.test(l)) bad.push('the lab still says "the theory" or "by luck" where it should say which of the two chances it means: "' + l + '"');
        });
        labStates = chanceFull10.length;
        chanceFull10.forEach(function (s) {
          if (!(s['lab-chance-tookoff'] && s['lab-chance-share'] && s['lab-chance-theory'] !== undefined && s['lab-chance-reach'] !== undefined)) { bad.push('a state of the chance readouts is incomplete'); return; }
          const took = Number(/^(\d+) of/.exec(s['lab-chance-tookoff'])[1]), R0 = Number(s['lab-chance-r0-val']), p = ruinRef(R0, 40);
          if (!(Math.abs(Number(s['lab-chance-share']) - 100 * took / 48) <= 0.5 * Math.pow(10, Math.floor(Math.log10(100 * took / 48 || 1)) - 1))) bad.push('the lab\u2019s share readout ' + s['lab-chance-share'] + '% does not match its count ' + s['lab-chance-tookoff']);
          const reach = 100 * ruinRef(R0, 40), rule = R0 > 1 ? 100 * (1 - 1 / R0) : 0;
          if (!(s['lab-chance-reach'] !== undefined && Math.abs(Number(s['lab-chance-reach']) - reach) <= halfUnit(reach, 3) + 1e-9)) bad.push('the lab prints the chance of reaching 40 as ' + s['lab-chance-reach'] + '% for R₀ = ' + R0 + '; gambler\u2019s ruin gives ' + MP.fmt(reach, 3) + '%');
          if (!(Math.abs(Number(s['lab-chance-theory']) - rule) <= halfUnit(rule, 3) + 1e-9)) bad.push('the lab prints the rule 1 − 1 ÷ R₀ as ' + s['lab-chance-theory'] + '% for R₀ = ' + R0 + '; it is ' + MP.fmt(rule, 3) + '%');
        });
        if (labStates < 5) bad.push('the stage reached only ' + labStates + ' states of the chance readouts — too few to have read the lab');
        // the waiting times: in the lab\u2019s event log each wait is exponential at the rate (β + γ) × I, so (β + γ) × I × wait
        // averages 1 and half of them lie below ln 2 — which is what makes an infectious period exponential, of mean 1 ÷ γ
        let sum = 0, below = 0;
        for (let k = 0; k < 4000 && events < 200000; k++) {
          const run = sim.outbreakRun(1.5 * GAMMA, GAMMA, MP.rng(70000 + k), 40, 100000);
          let I = 1;
          for (const ev of run.events) { if (events >= 200000) break; const x = 2.5 * GAMMA * I * ev.dt; events++; sum += x; if (x < LN2) below++; I += ev.kind === 'infect' ? 1 : -1; }
        }
        if (events < 50000) bad.push('only ' + events + ' waiting times were read from the lab\u2019s event log');
        const mean = sum / events, short = below / events;
        mean9 = mean; short9 = short;
        if (!(Math.abs(mean - 1) < 0.02 && Math.abs(short - 0.5) < 0.01)) bad.push('the lab\u2019s waits between events are not exponential at rate (β + γ) × I: scaled, they average ' + mean.toFixed(4) + ' (1 if exponential) and ' + (100 * short).toFixed(1) + '% lie below ln 2 (50%)');
        if (!(Math.abs(sim.outbreakRun(1.5 * GAMMA, GAMMA, MP.rng(5), 40, 100000).events.length) > 0)) bad.push('the lab\u2019s chance run records no events');
      }
      const detail9 = R0S.map(function (R0) { return 'R₀ = ' + R0 + ': ' + MP.fmt(100 * ruinRef(R0, 40), 3) + '%'; }).join(', ');
      report('module 10 · (9) one case takes off by chance: about 1 − 1 ÷ R₀ above 1, with exponential waiting times (' + settings + ' settings × 4000 runs by the lab and by the checker, ' + events + ' waits read, ' + labStates + ' lab states, ' + tied10(9) + ' table cells tied to the R₀ of their row)',
        bad.length === 0,
        bad.length === 0
          ? 'gambler\u2019s ruin gives the chance of reaching 40 before dying out as ' + detail9 + '; the rule 1 − 1 ÷ R₀ is the same to within ' + MP.fmt(100 * limitGap9, 3) + ' points there and nothing at or below 1; the lab\u2019s simulated shares are within ' + worstLab.toFixed(1) + ' standard errors of it, the checker\u2019s own chain within ' + worstRef.toFixed(1) + '; scaled by the rate (β + γ) × I the lab\u2019s waits average ' + MP.fmt(mean9, 4) + ' (1 if exponential) with ' + MP.fmt(100 * short9, 2) + '% below ln 2 (50%), so infectious periods are exponential with mean 1 ÷ γ; the page and the lab state the assumption; module 07\u2019s promise is kept'
          : bad.slice(0, 3).join('; '));
    }

    /* ---- 10 (units). Every number on the page and in every generated problem carries its unit, is declared unitless,
                or sits inside a formula; every lab readout carries its unit in the static page; every graded quantity
                either declares its unit and prints its answer with it, or is declared a pure number. ---- */
    {
      const bad = MISSING10.slice();
      let pageNumbers = 0, texts = 0, graded = 0, readouts = 0;
      if (ready10) {
        const main = /<main\b[\s\S]*<\/main>/.exec(html10), mainHtml = main ? main[0] : html10;
        pageNumbers = numSpans(mainHtml).length;
        unitProblems(mainHtml).forEach(function (p) { bad.push('10-feedback.html prints a number without its unit: ' + p); });
        readoutProblems(mainHtml).forEach(function (p) { bad.push('10-feedback.html: ' + p); });
        if (pageNumbers < 60) bad.push('only ' + pageNumbers + ' numbers were scanned on 10-feedback.html — too few for the rule to have seen the page');
                                                 // every readout holds a number: the unit and the % sign after it come from the page
        const seenIds = {};
        reads10.forEach(function (r) {
          if (seenIds[r[0]]) return;
          seenIds[r[0]] = 1;
          const m = new RegExp('<span id="' + r[0] + '"[^>]*>([^<]*)</span>(\\s*[^<]{0,2})').exec(html10);
          if (!m) { bad.push('the lab writes a readout ' + r[0] + ' that the page does not have'); return; }
          readouts++;
          if (/%/.test(m[2]) && /%/.test(r[1])) bad.push('the readout ' + r[0] + ' prints a second % sign: "' + r[1] + m[2].trim() + '"');
          const slot = /<span class="num[^>]*>\s*$/.exec(html10.slice(0, m.index));          // a value slot that prints its own unit
          if (slot && !/data-unitless/.test(slot[0]) && !/^(≈ ?)?[-−]?[\d.]+(e-?\d+)?$|about 0$|^\d+ of \d+$|[-−]?[\d.]+(?:e-?\d+)?(?:, [-−]?[\d.]+)+$/.test(r[1])) bad.push('the readout ' + r[0] + ' is written "' + r[1] + '": not a bare number (its unit is printed by the page)');
        });
        const unitFollows = function (after, unit) {
          const have = String(after).split(/\s+/), want = String(unit).split(/\s+/);
          const same = function (a, b) { a = String(a).replace(/s$/, ''); b = String(b).replace(/s$/, ''); return a === b; };
          return want.every(function (w, i) { return have[i] !== undefined && same(have[i], w); });
        };
        const esc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
        probs10.forEach(function (row) {
          const id = '10/' + row[0], p = row[2];
          [p.prompt, p.solution].forEach(function (t, i) {
            texts++;
            unitProblems(t).forEach(function (x) { bad.push(id + ' seed ' + row[1] + ' ' + (i ? 'solution' : 'prompt') + ': ' + x); });
          });
          if (Array.isArray(p.outcomes)) return;        // word drills print no number to grade
          graded++;
          const exp = expectedFor(p);
          if (!exp) return;
          if (p.unitless === true) return;              // a pure number: R₀, Rₜ, a ratio
          if (typeof p.unit !== 'string' || !p.unit.trim()) { bad.push(id + ' seed ' + row[1] + ': a quantity is asked for but the problem neither declares a unit nor is declared a pure number'); return; }
          // the solution prints the graded value followed by its unit
          const sol = plainText(p.solution);
          const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v), MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3))), MP.fmt(Number(exp.v.toPrecision(4)))].filter(Boolean);
          // the unit is up to three plain words ("per day"); an operator after the number ends the match
          const re = new RegExp('(^|[^0-9.])(?:' + needles.map(esc).join('|') + ')\\s*([^\\s,.;)=×÷+−^≈]+(?:\\s+[^\\s,.;)=×÷+−^≈]+){0,2})(?![\\w/²³°])', 'g');
          let found = false, m;
          while (!found && (m = re.exec(sol)) !== null) found = unitFollows(m[2], p.unit);
          if (!found) bad.push(id + ' seed ' + row[1] + ': the solution does not print the answer ' + MP.fmt(exp.v) + ' followed by its unit ("' + p.unit + '")');
        });
      }
      report('module 10 · (units) every quantity prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded quantities, ' + readouts + ' lab readouts)',
        bad.length === 0,
        bad.length === 0
          ? 'every number on the page and in ' + texts + ' generated prompts and solutions carries a unit, is declared unitless, or sits inside a formula; every lab readout carries its unit in the static page, and the script writes a bare number into each (never a second % sign); every graded quantity declares its unit and its solution prints the answer with it, or is declared a pure number'
          : bad.slice(0, 3).join('; '));
    }
  }

  /* ============================================================
     MODULE 11 — DYNAMICAL SYSTEMS: one rule for each trap the brief named, and a units rule
     Everything the page prints is recomputed from the reference functions above; every table cell
     from the key its own row prints; every lab readout from the controls its own state records.
     ============================================================ */
  {
    const page11 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '11-dynamical-systems.html'; }) || null;
    const mod11 = MP.registry['11'] || null;
    const sim = (mod11 && mod11.sim) || null;
    const ready11 = !!(page11 && sim);
    const html11 = page11 ? page11.content : '';
    const tidy = function (s) {
      return plainText(String(s).replace(/&ensp;|&emsp;|&nbsp;/g, ' ').replace(/&amp;/g, '&')).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&[a-zA-Z]+;/g, ' ').replace(/\s+([,.;:)!?])/g, '$1');
    };
    const mainOf11 = /<main\b[\s\S]*<\/main>/.exec(html11);
    const mainHtml11 = mainOf11 ? mainOf11[0] : html11;
    // the page as a reader sees it: every computed span filled with what the page's own functions give it
    const fill11 = function (html) {
      return String(html).replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>[\s\S]*?<\/span>/g, function (all, expr) {
        let v;
        try { v = MP.evalCalc(expr); } catch (e) { v = '?'; }
        return ' ' + (typeof v === 'number' ? MP.fmt(v, Number((/data-calc-digits="(\d+)"/.exec(all) || [0, 6])[1])) : String(v)) + ' ';
      });
    };
    const mainText11 = tidy(fill11(mainHtml11));
    // what the page says it says in the Read section, where the claims are argued: a caption in the playground does not stand in for them
    const readOf11 = /<section\b[^>]*\bid="read"[^>]*>[\s\S]*?(?=<section\b[^>]*\bid="play")/.exec(html11);
    const readText11 = readOf11 ? tidy(fill11(readOf11[0])) : mainText11;
    const MISSING11 = page11 ? [] : ['11-dynamical-systems.html is missing'];
    if (!sim) MISSING11.push('module 11 is not registered with its simulations');
    const says11 = function (bad, list) { list.forEach(function (p) { if (ready11 && !p[1].test(readText11)) bad.push('the Read section does not say it: ' + p[0]); }); };
    const sentencesOf11 = function (text) { return String(text).split(/(?<=[.!?])\s+(?!\d)/); };
    const sentences11 = sentencesOf11(mainText11);
    const half11 = function (v, digits) { return v === 0 ? 0 : 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - digits + 1); };
    const numRef = function (v, digits) { return v !== 0 && Number.isFinite(v) && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e6) ? MP.sci(v, digits) : MP.fmt(v, digits); };   // as the lab's readouts print a value
    const SUP11 = { '\u2070': '0', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9' };
    // a printed readout as a number: "≈ 6.6085", "−0.31", "0.19 — taken as 5 steps of 0.2", "3.41 × 10⁻¹¹"
    const numOf11 = function (text) {
      const whole = parseSci(String(text).trim().replace(/^≈\s*/, ''));
      if (Number.isFinite(whole)) return whole;
      const e = String(text).trim().replace(/^≈\s*/, '').replace(/\u2212/g, '-').replace(/×\s*10([\u207B\u2070-\u2079]*)/, function (all, ex) {
        return 'e' + (/\u207B/.test(ex) ? '-' : '') + ex.replace(/\u207B/g, '').split('').map(function (c) { return SUP11[c]; }).join('');
      });
      const m = /^(-?\d+(?:\.\d+)?(?:e-?\d+)?)/.exec(e);
      return m ? Number(m[1]) : NaN;
    };
    const BY11 = { 1: 'euler', 2: 'heun', 4: 'rk4' }, NAME11 = { euler: 'Euler', heun: 'Heun', rk4: 'RK4' }, COST11 = { euler: 1, heun: 2, rk4: 4 };
    const LN2 = ln2Indep(), E = expIndep(1);

    // ---- every computed value on the page, by the reference for its function ----
    const REF11 = {
      mapGap: function (r, n) { return humpGapRef(r, 0.3, Math.round(n)); },
      mapGapRoot: function (r, n) { return humpGapRef(r, 0.3, Math.round(n)) * Math.sqrt(n); },
      cyclePoint: function (r, w) { const c = cycleRef(r); return c ? c[Math.round(w) === 1 ? 1 : 0] : NaN; },
      cycleSlope: function (r, w) { const c = cycleRef(r); return c ? r * (1 - 2 * c[Math.round(w) === 1 ? 1 : 0]) : NaN; },
      cycleProduct: function (r) { return cycleRef(r) ? 5 - (r - 1) * (r - 1) : NaN; },
      eulerFactor: function (k, h) { return 1 - h * k; },
      eulerDecay: function (k, h, n) { return Math.pow(1 - h * k, Math.round(n)); },
      odeError: function (c, n) { return odeErrorRef(BY11[Math.round(c)], Math.round(n)); },
      odeRatio: function (c) { return odeErrorRef(BY11[Math.round(c)], 20) / odeErrorRef(BY11[Math.round(c)], 40); },
      lvV: function (x, y) { return vRef(x, y); },
      lvDrift: function (c, h, t) { return lvDriftRef(BY11[Math.round(c)], h, t).end; },
      lvDriftMax: function (c, h, t) { return lvDriftRef(BY11[Math.round(c)], h, t).worst; },
      lyapunov: function (r) { return lyapRef(r, 0.3, 1000, 100000); },
      orbitGap: function (n) { return hiOrbitRef(30, Math.round(n)).gap[Math.round(n)]; },
      orbitGapStep: function (size) { return hiPartRef(30, size); },
      stepsToSpread: function (l, g, s) { return l > 0 ? Math.log(s / g) / l : Infinity; },
      eulerStepsToMatch: function (n0) { return eulerMatchRef(Math.round(n0)); },
      methodLimit: function (c) { return methodLimitRef(BY11[Math.round(c)]); }
    };
    // the page's own expression, evaluated with the reference's functions in place of the module's
    const refEval = function (expr) {
      const saved = {};
      Object.keys(REF11).forEach(function (k) { saved[k] = MP.calcFns[k]; MP.calcFns[k] = REF11[k]; });
      let v;
      try { v = MP.evalCalc(expr); } catch (e) { v = NaN; } finally { Object.keys(REF11).forEach(function (k) { MP.calcFns[k] = saved[k]; }); }
      return v;
    };
    const sciDigits = function (expr) { const m = /sci\([^()]*,\s*(\d+)\s*\)/.exec(expr); return m ? Number(m[1]) : 3; };
    const agree11 = function (page, ref, digits, sci, expr) {
      if (sci) {
        if (typeof page !== 'string') return false;
        if (page === ref) return true;
        const a = parseSci(page), b = parseSci(ref);
        return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1.02 * Math.pow(10, Math.floor(Math.log10(Math.abs(b))) - sciDigits(expr) + 1);
      }
      return Number.isFinite(page) && Number.isFinite(ref) && Math.abs(page - ref) <= half11(ref, digits) + 1e-9 * Math.max(1, Math.abs(ref));
    };
    const shown11 = function (v, digits, sci) { return sci ? String(v) : MP.fmt(v, digits); };

    const RULE11 = [[/\bmapGap/, 2], [/\bcycle/, 3], [/eulerFactor|eulerDecay|2 ?÷ ?10/, 4], [/odeError|odeRatio|eulerStepsToMatch|methodLimit/, 5], [/\blv/, 6], [/\blyapunov\(/, 7], [/orbitGap|stepsToSpread/, 8]];
    const TABLE_RULE11 = { cool: 1, creep: 2, cycle: 3, lie: 4, method: 5, lyap: 7 };
    const spans11 = [], rows11 = [];
    if (ready11) {
      const tables11 = [], open11 = [];
      const tRe = /<table\b[^>]*\bdata-(\w+)-rows="true"[^>]*>|<\/table>/g;
      let o;
      while ((o = tRe.exec(html11)) !== null) {
        if (o[0] === '</table>') { const top = open11.pop(); if (top) tables11.push({ kind: top[1], start: top[0], end: o.index }); }
        else open11.push([o.index, o[1]]);
      }
      const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/g;
      let t;
      while ((t = trRe.exec(html11)) !== null) {
        const k = /data-(cool|creep|cycle|lie|method|lyap|kind)-row="([^"]+)"/.exec(t[1]);
        if (!k) continue;
        const cells = [], tdRe = /<t[hd]\b[^>]*>[\s\S]*?<\/t[hd]>/g;
        let c;
        while ((c = tdRe.exec(t[0])) !== null) {
          const inner = c[0].replace(/^<t[hd]\b[^>]*>/, '').replace(/<\/t[hd]>$/, '');
          cells.push({ index: t.index + c.index, end: t.index + c.index + c[0].length, tag: c[0].slice(0, c[0].indexOf('>') + 1), html: inner, calc: /data-calc=/.test(inner), text: tidy(inner) });
        }
        rows11.push({ kind: k[1], key: k[2], start: t.index, end: t.index + t[0].length, cells: cells });
      }
      const re = /<span\b([^>]*\bdata-calc="([^"]*)"[^>]*)>/g;
      let m;
      while ((m = re.exec(html11)) !== null) {
        const digits = Number((/data-calc-digits="(\d+)"/.exec(m[1]) || [0, 6])[1]);
        let page;
        try { page = MP.evalCalc(m[2]); } catch (e) { page = NaN; }
        const ref = refEval(m[2]), table = tables11.find(function (T) { return m.index >= T.start && m.index < T.end; }) || null;
        const sp = { expr: m[2], digits: digits, page: page, ref: ref, sci: typeof ref === 'string', index: m.index, attrs: m[1], table: table };
        sp.ok = agree11(sp.page, sp.ref, sp.digits, sp.sci, sp.expr);
        sp.rule = table ? (TABLE_RULE11[table.kind] || 0) : ((RULE11.find(function (p) { return p[0].test(sp.expr); }) || [null, 0])[1]);
        sp.cell = (/data-[a-z]+-cell="([A-Za-z0-9]+)"/.exec(m[1]) || [0, null])[1];
        spans11.push(sp);
      }
    }
    const pageOff11 = function (rule) { return spans11.filter(function (sp) { return sp.rule === rule && !sp.ok; }); };
    const count11 = function (rule) { return spans11.filter(function (sp) { return sp.rule === rule; }).length; };
    const quote11 = function (list) { return list.map(function (sp) { return sp.expr + ': the page prints ' + shown11(sp.page, sp.digits, sp.sci) + ', the reference ' + shown11(sp.ref, sp.digits, sp.sci); }); };
    const hasSpan11 = function (re) { return spans11.filter(function (sp) { return re.test(sp.expr); }); };
    const withExpr = function (re) { return hasSpan11(re).length > 0; };

    // ---- rows that print their own key: every computed cell in one is recomputed for that key ----
    const lieSteps11 = function (h) { return Math.max(1, Math.floor(2.1 / h + 1e-9)); };
    const SLOT11 = { cool: 1, creep: 1, cycle: 0, lie: 1, method: 0 };
    const rowRef11 = function (kind, role, key) {
      const kn = Number(key);
      if (kind === 'cool') {
        if (role === 'factor' || role === 'map') return 1 - kn;
        return /^y[123]$/.test(role || '') ? 10 * Math.pow(1 - kn, Number(role.slice(1))) : null;
      }
      if (kind === 'creep') { const g = humpGapRef(3, 0.3, kn); return role === 'gap' ? g : role === 'root' ? g * Math.sqrt(kn) : null; }
      if (kind === 'cycle') {
        const c = cycleRef(kn);
        if (!c) return null;
        if (role === 'value0') return c[0];
        if (role === 'value1') return c[1];
        if (role === 'slope0') return kn * (1 - 2 * c[0]);
        if (role === 'slope1') return kn * (1 - 2 * c[1]);
        return null;
      }
      if (kind === 'lie') return role === 'factor' ? 1 - 10 * kn : role === 'value' ? Math.pow(1 - 10 * kn, lieSteps11(kn)) : null;
      if (kind === 'method') {
        const mth = BY11[kn], n = Number((/^e(\d+)$/.exec(role || '') || [0, 0])[1]);
        if (n) return odeErrorRef(mth, n);
        return role === 'ratio' ? odeErrorRef(mth, 20) / odeErrorRef(mth, 40) : null;
      }
      if (kind === 'lyap') return role === 'lambda' ? (key === 'settles' ? lnIndep(0.8) : LN2) : null;
      return null;
    };
    const rowFaults11 = function (kind) {
      const out = [];
      rows11.filter(function (row) { return row.kind === kind; }).forEach(function (row) {
        const key = row.key, kn = Number(key), what = kind + ' row for ' + key;
        const texts = row.cells.map(function (c) { return c.text; });
        if (kind === 'kind') {
          const joined = texts.join(' | '), isMap = key === 'map', size = /\bsize\b/.test(joined), sign = /\bsign\b/.test(joined);
          if (key !== 'map' && key !== 'flow') { out.push('a row of the table of kinds is marked "' + key + '"'); return; }
          if (isMap ? (!size || sign) : (!sign || size)) out.push('the ' + what + ' says a rest point is decided by ' + (size ? 'the size' : '') + (size && sign ? ' and ' : sign ? 'the sign' : 'nothing') + ' of the slope');
          if (isMap ? (!/\|f′\(x\*\)\| < 1/.test(joined) || /g′\(x\*\) < 0/.test(joined)) : (!/g′\(x\*\) < 0/.test(joined) || /\|f′\(x\*\)\| < 1/.test(joined))) out.push('the ' + what + ' does not give its own kind of test and only it: "' + joined + '"');
          if (isMap ? !/map x ← f\(x\)/.test(joined) : !/flow dx\/dt = g\(x\)/.test(joined)) out.push('the ' + what + ' does not name its own kind of rule: "' + joined + '"');
          return;
        }
        if ((kind === 'cool' || kind === 'creep' || kind === 'lie') && !(Number(String(row.cells[0].text).replace(/[^\d.\-]/g, '')) === kn)) out.push('the ' + what + ' prints the label "' + row.cells[0].text + '"');
        if (kind === 'method') {
          if (!BY11[kn]) { out.push('the method row is keyed ' + key + ': not a number of slopes per step the reference knows'); return; }
          if (row.cells[0].text.trim() !== { 1: 'Euler', 2: 'Heun', 4: 'Runge–Kutta' }[kn]) out.push('the ' + what + ' is named "' + row.cells[0].text + '"');
          if (Number(row.cells[1].text) !== kn) out.push('the ' + what + ' says the method reads "' + row.cells[1].text + '" slopes per step');
        }
        if (kind === 'lie') {
          const f = 1 - 10 * kn, said = Math.abs(f) < 1 ? (f < 0 ? /die out, flipping sign at every step/ : /^decay$/) : Math.abs(f) === 1 ? /swing for ever between two values/ : /grow, though the true amount only decays/;
          const cell = row.cells.find(function (c) { return /data-lie-cell="mood"/.test(c.tag); });
          if (!cell || !said.test(cell.text.trim())) out.push('the ' + what + ' says of its computed values "' + (cell ? cell.text.trim() : 'nothing') + '"; with a multiplier of ' + MP.fmt(f, 4) + ' they ' +
            (Math.abs(f) < 1 ? (f < 0 ? 'die out, flipping sign at every step' : 'decay') : Math.abs(f) === 1 ? 'swing for ever between two values' : 'grow, though the true amount only decays'));
        }
        if (kind === 'lyap') {
          const want = { settles: ['the hump at r = 2.8', 'settles onto the fixed point', 'shrinks to four fifths'], chaotic: ['the hump at r = 4', 'never settles'], 'runs off': ['x ← 2 x', 'runs off to infinity'] }[key];
          if (!want) { out.push('a row of the exponent table is keyed "' + key + '": a case the reference does not know'); return; }
          const joined = texts.join(' | ');
          want.forEach(function (s) { if (joined.indexOf(s) < 0) out.push('the ' + what + ' does not say "' + s + '": "' + joined + '"'); });
          if (key !== 'settles' && !/doubles/.test(joined)) out.push('the ' + what + ' does not say the gap doubles');
        }
        row.cells.forEach(function (cell) {
          if (!cell.calc) return;
          const tdRole = (/data-[a-z]+-cell="([A-Za-z0-9]+)"/.exec(cell.tag) || [0, null])[1];
          spans11.filter(function (sp) { return sp.index >= cell.index && sp.index < cell.end; }).forEach(function (sp) {
            const role = sp.cell || tdRole;
            if (!role) { out.push('the cell ' + sp.expr + ' in the ' + what + ' names no column the reference can recompute'); return; }
            const ref = rowRef11(kind, role, key);
            if (ref === null || !Number.isFinite(ref)) { out.push('the cell ' + sp.expr + ' in the ' + what + ' names a column the reference cannot recompute (' + role + ')'); return; }
            const ok = sp.sci
              ? sp.page === MP.sci(ref, sciDigits(sp.expr)) || (Number.isFinite(parseSci(sp.page)) && Math.abs(parseSci(sp.page) - ref) <= 0.51 * Math.pow(10, Math.floor(Math.log10(Math.abs(ref))) - sciDigits(sp.expr) + 1))
              : Math.abs(sp.page - ref) <= half11(ref, sp.digits) + 1e-9 * Math.max(1, Math.abs(ref));
            if (!ok) out.push('the cell ' + sp.expr + ' in the ' + what + ' prints ' + shown11(sp.page, sp.digits, sp.sci) + '; recomputed for ' + key + ' it is ' + shown11(sp.sci ? MP.sci(ref, sciDigits(sp.expr)) : ref, sp.digits, sp.sci));
            const args = (/\(([^()]*)\)/.exec(sp.expr) || [0, ''])[1].split(',').map(Number);
            if (SLOT11[kind] !== undefined && Number.isFinite(args[SLOT11[kind]]) && args[SLOT11[kind]] !== kn) out.push('the cell ' + sp.expr + ' sits in the ' + what + ' but is computed for ' + args[SLOT11[kind]]);
            if (kind === 'creep' && args[0] !== 3) out.push('the cell ' + sp.expr + ' is computed at r = ' + args[0] + '; the worked block is about r = 3');
            if (kind === 'lie' && args[0] !== 10) out.push('the cell ' + sp.expr + ' is computed for k = ' + args[0] + '; the worked block is about k = 10');
            if (kind === 'lie' && role === 'value' && args[2] !== lieSteps11(kn)) out.push('the cell ' + sp.expr + ' is the value after ' + args[2] + ' steps; to about 2 seconds with h = ' + key + ' there are ' + lieSteps11(kn));
            if (kind === 'method' && role === 'ratio') {
              const about = { 1: 2, 2: 4, 4: 16 }[kn];
              if (!(Math.abs(ref / about - 1) < 0.03)) out.push('reference: halving the step divides this method’s error by ' + MP.fmt(ref, 4) + ', not about ' + about);
            }
          });
        });
      });
      return out;
    };
    const tied11 = function (kind) { return rows11.filter(function (r) { return r.kind === kind; }).reduce(function (n, r) { return n + r.cells.filter(function (c) { return c.calc; }).length; }, 0); };

    // ---- what the lab printed while the drawing stage drove it: one state per readout of every panel ----
    const MARK11 = { 'lab-rule-name': 'rule', 'lab-step-mval': 'step', 'lab-lv-mval': 'lv', 'lab-ly-ruleval': 'ly', 'lab-thread-startval': 'thread' };
    const states11 = { rule: [], step: [], lv: [], ly: [], thread: [] };
    let cur11 = null;
    ((ctx && ctx.labReads11) || []).forEach(function (r) {
      if (MARK11[r[0]]) { cur11 = {}; states11[MARK11[r[0]]].push(cur11); }
      if (cur11) cur11[r[0]] = r[1];
    });
    const full11 = function (panel, last) { return states11[panel].filter(function (s) { return s[last] !== undefined; }); };
    const ruleStates = full11('rule', 'lab-rule-last'), stepStates = full11('step', 'lab-step-total'), lvStates = full11('lv', 'lab-lv-verdict'), lyStates = full11('ly', 'lab-ly-verdict'), threadStates = full11('thread', 'lab-thread-ten');
    const labels11 = (ctx && ctx.labLabels11) || [];
    const rowsOf11 = function (id) { return labels11.filter(function (l) { return l.indexOf(id + '::') === 0; }).map(function (l) { return l.slice(id.length + 2); }); };
    const RULE_KEY11 = { 'the hump, as a map': 'humpmap', 'the hump, as a flow': 'humpflow', 'the flip': 'flip', 'cooling, as a flow': 'cooling', 'cooling, solved in steps': 'stepping' };
    const V_TEXT11 = { attracts: 'it attracts', repels: 'it repels', undecided: 'the slope alone does not decide' };
    const bySize11 = function (s) { return Math.abs(s) < 1 ? 'attracts' : Math.abs(s) > 1 ? 'repels' : 'undecided'; };
    const bySign11 = function (s) { return s < 0 ? 'attracts' : s > 0 ? 'repels' : 'undecided'; };
    const ruleRef = function (key, dial, x0) {
      const map = key !== 'humpflow' && key !== 'cooling';
      let pts, sl, g;
      if (key === 'humpmap') { pts = [0, 1 - 1 / dial]; sl = [dial, 2 - dial]; g = function (x) { return dial * x * (1 - x) - x; }; }
      else if (key === 'humpflow') { pts = [0, 1]; sl = [dial, -dial]; g = function (x) { return dial * x * (1 - x); }; }
      else if (key === 'flip') { pts = [0.5]; sl = [-1]; g = function (x) { return 1 - 2 * x; }; }
      else if (key === 'cooling') { pts = [1]; sl = [-dial]; g = function (x) { return dial * (1 - x); }; }
      else { pts = [1]; sl = [1 - dial]; g = function (x) { return dial * (1 - x); }; }
      // thirty steps of the map, or the flow followed to t = 10 in fine Runge–Kutta steps. The hump is followed in 80 decimals,
      // because in double precision a chaotic orbit would go wrong together with the page it is meant to judge.
      let last = x0;
      if (key === 'humpmap') {
        const ONE = 10n ** 80n, r100 = BigInt(Math.round(dial * 100));
        let x = BigInt(Math.round(x0 * 100)) * ONE / 100n;
        for (let k = 0; k < 30; k++) x = r100 * x * (ONE - x) / (100n * ONE);
        last = Number(x) / 1e80;
      } else if (map) { for (let k = 0; k < 30; k++) last += g(last); }
      else {
        const h = 0.002;
        for (let k = 0; k < 5000; k++) { const k1 = g(last), k2 = g(last + k1 * h / 2), k3 = g(last + k2 * h / 2), k4 = g(last + k3 * h); last += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6; }
      }
      return { map: map, pts: pts, sl: sl, bySize: sl.map(bySize11), bySign: sl.map(bySign11), verdicts: sl.map(map ? bySize11 : bySign11), last: last, gap: Math.abs(last - pts[pts.length - 1]), merged: pts.length === 2 && Math.abs(pts[1] - pts[0]) < 1e-9 };
    };
    const ruleLabFaults = function (s) {
      const key = RULE_KEY11[s['lab-rule-name']];
      if (!key) return ['the rule panel shows a rule the reference does not know: "' + s['lab-rule-name'] + '"'];
      const hasDial = key !== 'flip', dial = hasDial ? numOf11(s['lab-rule-dial-val']) : 0, x0 = numOf11(s['lab-rule-start-val']);
      if (hasDial && !(dial >= 0)) return ['the rule panel prints no dial value for ' + key];
      if (!(x0 > 0 && x0 < 1)) return ['the rule panel prints no start value for ' + key];
      const r = ruleRef(key, dial, x0), bad = [], slack = r.map ? 0 : 3e-6, at = key + (hasDial ? ' at ' + MP.fmt(dial, 4) : '') + ' from ' + MP.fmt(x0, 2);
      const near = function (id, v, digits) {
        if (s[id] === undefined) { bad.push('the rule panel never printed ' + id); return; }
        if (s[id] !== numRef(v, digits) && !(Math.abs(numOf11(s[id]) - v) <= 1.1 * half11(v, digits) + 1e-9 * Math.max(1, Math.abs(v)) + slack)) bad.push('the rule panel prints ' + s[id] + ' for ' + id + ' with ' + at + '; the reference gives ' + numRef(v, digits));
      };
      const text = function (id, want) { if (s[id] !== want) bad.push('the rule panel prints "' + s[id] + '" for ' + id + ' with ' + at + '; it should say "' + want + '"'); };
      text('lab-rule-kind', r.map ? 'a map, one step at a time' : 'a flow, through time');
      text('lab-rule-decides', r.map ? 'by the size of the slope' : 'by the sign of the slope');
      const ruleText = { humpmap: 'x ← ' + MP.fmt(dial, 4) + ' x(1 − x)', humpflow: 'dx/dt = ' + MP.fmt(dial, 4) + ' x(1 − x)', flip: 'x ← 1 − x', cooling: 'dx/dt = ' + MP.fmt(dial, 4) + ' (1 − x)', stepping: 'x ← x + ' + MP.fmt(dial, 4) + ' (1 − x)' }[key];
      text('lab-rule-rule', ruleText);
      near('lab-rule-x1', r.pts[0], 4); near('lab-rule-s1', r.sl[0], 4); text('lab-rule-v1', V_TEXT11[r.verdicts[0]]);
      if (r.pts.length === 2 && !r.merged) { near('lab-rule-x2', r.pts[1], 4); near('lab-rule-s2', r.sl[1], 4); text('lab-rule-v2', V_TEXT11[r.verdicts[1]]); }
      near('lab-rule-gap', r.gap, 4); near('lab-rule-last', r.last, 4); text('lab-rule-last-n', r.map ? '30 steps' : '10 units of time');
      return bad;
    };
    const stepRef = function (mth, decay, slider, k) {
      let n, h;
      if (decay) { h = slider; n = Math.max(1, Math.floor(2.1 / h + 1e-9)); }
      else { n = Math.max(1, Math.round(1 / slider)); h = 1 / n; }
      const factor = linearFactorRef(mth, decay ? -k * h : h), last = Math.pow(factor, n), tEnd = n * h, trueEnd = decay ? expIndep(-k * tEnd) : expIndep(tEnd), size = Math.abs(factor);
      return {
        n: n, h: h, factor: factor, last: last, trueEnd: trueEnd, error: Math.abs(last - trueEnd), cost: COST11[mth], reads: n * COST11[mth], limit: 2 / k,
        mood: !decay ? 'grow, as the true values do' : size < 1 ? (factor < 0 ? 'decay, flipping sign at every step' : 'decay') : size === 1 ? 'neither decay nor grow' : 'grow'
      };
    };
    const stepLabFaults = function (s) {
      const mth = { Euler: 'euler', Heun: 'heun', RK4: 'rk4' }[s['lab-step-mval']];
      if (!mth) return ['the step panel prints the method "' + s['lab-step-mval'] + '"'];
      const decay = s['lab-step-eqval'] === 'dy/dt = −k y', growth = s['lab-step-eqval'] === 'dy/dt = y';
      if (!decay && !growth) return ['the step panel prints the equation "' + s['lab-step-eqval'] + '"'];
      const slider = numOf11(s['lab-step-h-val']);
      if (!(slider > 0)) return ['the step panel prints no step: "' + s['lab-step-h-val'] + '"'];
      const k = decay ? numOf11(s['lab-step-kval']) : 10;
      if (decay && !(k > 0)) return ['the step panel prints no rate constant: "' + s['lab-step-kval'] + '"'];
      const r = stepRef(mth, decay, slider, k), bad = [], at = NAME11[mth] + ' on ' + (decay ? 'dy/dt = −' + k + ' y' : 'dy/dt = y') + ' with the slider at ' + MP.fmt(slider, 4);
      const near = function (id, v, digits, extra) {
        if (s[id] === undefined) { bad.push('the step panel never printed ' + id); return; }
        if (s[id] !== numRef(v, digits) && !(Math.abs(numOf11(s[id]) - v) <= 1.1 * half11(v, digits) + 1e-9 * Math.max(1, Math.abs(v)) + (extra || 0))) bad.push('the step panel prints ' + s[id] + ' for ' + id + ' with ' + at + '; the reference gives ' + numRef(v, digits));
      };
      const same = function (id, want) { if (s[id] !== want) bad.push('the step panel prints "' + s[id] + '" for ' + id + ' with ' + at + '; the reference gives "' + want + '"'); };
      same('lab-step-nval', String(r.n));
      near('lab-step-hval', r.h, 4);
      near('lab-step-factor', r.factor, 6);
      same('lab-step-mood', r.mood);
      near('lab-step-end', r.last, 6);
      near('lab-step-true', r.trueEnd, 3, Math.abs(r.trueEnd) * 0.02);
      near('lab-step-error', r.error, 4, Math.abs(r.trueEnd) * 0.02);
      same('lab-step-reads', String(r.cost));
      same('lab-step-total', String(r.reads));
      if (decay) near('lab-step-limit', r.limit, 4);
      return bad;
    };
    const PERIOD = lvPeriodRef();
    // the Lotka–Volterra state after exactly T: Runge–Kutta steps of h, and a last step of what is left
    const lvToRef = function (T, h) {
      let p = [2, 1];
      const xs = [2], ys = [1], n = Math.floor(T / h);
      for (let k = 0; k <= n; k++) {
        const step = k < n ? h : T - n * h;
        if (!(step > 0)) break;
        const k1 = lvRateRef(p), k2 = lvRateRef(lvStepRef(p, k1, step / 2)), k3 = lvRateRef(lvStepRef(p, k2, step / 2)), k4 = lvRateRef(lvStepRef(p, k3, step));
        p = lvStepRef(p, [(k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6], step);
        xs.push(p[0]); ys.push(p[1]);
      }
      return { x: xs, y: ys };
    };
    const lvLabFaults = function (s, counts) {
      const mth = { Euler: 'euler', Heun: 'heun', RK4: 'rk4' }[s['lab-lv-mval']];
      if (!mth) return ['the two-species panel prints the method "' + s['lab-lv-mval'] + '"'];
      const h = numOf11(s['lab-lv-hval']), t = numOf11(s['lab-lv-tval']);
      if (!(h > 0) || !(t > 0)) return ['the two-species panel prints the step "' + s['lab-lv-hval'] + '" and the time "' + s['lab-lv-tval'] + '"'];
      counts.all++;
      const r = lvDriftRef(mth, h, t), r2 = lvDriftRef(mth, h, t, [2 * (1 + 1e-12), 1]);
      // a step so long that the computed run hangs on the twelfth digit of its start: the reference cannot reproduce it digit for digit
      if (r.died !== r2.died || (!r.died && Math.abs(r.end - r2.end) > 1e-3)) { counts.sensitive++; return []; }
      counts.checked++;
      const bad = [], at = NAME11[mth] + ' with h = ' + MP.fmt(h, 2) + ' to ' + MP.fmt(t, 2) + ' months';
      const near = function (id, v, digits, extra) {
        if (s[id] === undefined) { bad.push('the two-species panel never printed ' + id); return; }
        if (s[id] !== numRef(v, digits) && !(Math.abs(numOf11(s[id]) - v) <= 1.1 * half11(v, digits) + (extra || 0) + 1e-9 * Math.max(1, Math.abs(v)))) bad.push('the two-species panel prints ' + s[id] + ' for ' + id + ' with ' + at + '; the reference gives ' + numRef(v, digits));
      };
      const v0 = vRef(2, 1);
      if (s['lab-lv-v0'] !== MP.fmt(v0, 4)) bad.push('the two-species panel prints "' + s['lab-lv-v0'] + '" for V at the start; the reference gives ' + MP.fmt(v0, 4));
      if (s['lab-lv-period'] === undefined) bad.push('the two-species panel never printed the period');
      else if (!(Math.abs(numOf11(s['lab-lv-period']) - PERIOD) <= 1.5e-3)) bad.push('the two-species panel prints ' + s['lab-lv-period'] + ' for the period; a fine orbit of the reference gives ' + MP.fmt(PERIOD, 4));
      if (r.died) {
        ['lab-lv-vnow', 'lab-lv-drift', 'lab-lv-worst'].forEach(function (id) { if (s[id] !== '—') bad.push('the two-species panel prints "' + s[id] + '" for ' + id + ' with ' + at + ', where the computed run dies: there is no V to read'); });
        if (s['lab-lv-verdict'] !== 'a computed population has died out by ' + MP.fmt(r.t, 2) + ' months: the step did it, not the equations') bad.push('the two-species panel prints "' + s['lab-lv-verdict'] + '" with ' + at + '; the reference run dies at ' + MP.fmt(r.t, 2) + ' months');
      } else {
        ['lab-lv-vnow', 'lab-lv-drift', 'lab-lv-worst'].forEach(function (id) { if (s[id] === '—') bad.push('the two-species panel prints "—" for ' + id + ' with ' + at + ', where the reference run survives'); });
        const noise = 2e-15 * t / h;                  // the last digit of each step, accumulated: as far as two careful runs may differ
        near('lab-lv-vnow', v0 + r.end, 4); near('lab-lv-drift', Math.abs(r.end), 3, noise); near('lab-lv-worst', r.worst, 3, noise);
        const want = r.worst < 1e-6 ? 'the computed loop closes on itself: V stays within ' + numRef(r.worst, 2) + ' of its starting value'
          : 'the computed loop drifts ' + (r.end > 0 ? 'outward' : 'inward') + ': V moves by ' + numRef(Math.abs(r.end), 3) + ' over the run. The drawing spirals; the true orbit is a closed loop';
        if (s['lab-lv-verdict'] !== want) bad.push('the two-species panel prints "' + s['lab-lv-verdict'] + '" with ' + at + '; the reference run gives "' + want + '"');
      }
      return bad;
    };
    const lyRefState = function (hump, r, skip) {
      const lambda = hump ? lyapRef(r, 0.3, Math.round(skip), 10000) : LN2;
      return { lambda: lambda, bounded: hump, text: !hump ? 'it runs off to infinity' : lambda < -0.005 ? 'it settles' : lambda > 0.005 ? 'it is chaotic' : 'the exponent is too near zero to say',
        spread: lambda > 0 ? '≈ ' + MP.fmt(Math.log(0.1 / 1e-16) / lambda, 4) : null };
    };
    const lyLabFaults = function (s) {
      const hump = s['lab-ly-ruleval'] === 'the hump', dbl = s['lab-ly-ruleval'] === 'the doubling map';
      if (!hump && !dbl) return ['the stretching panel prints the rule "' + s['lab-ly-ruleval'] + '"'];
      const r = numOf11(s['lab-ly-rval']), skip = numOf11(s['lab-ly-skipval']);
      if (!(r > 0) || !(skip >= 0)) return ['the stretching panel prints the dial "' + s['lab-ly-rval'] + '" and the thrown-away steps "' + s['lab-ly-skipval'] + '"'];
      const ref = lyRefState(hump, r, skip), bad = [], at = (hump ? 'the hump at r = ' + MP.fmt(r, 2) : 'the doubling map') + ' after ' + skip + ' steps thrown away';
      if (ref.lambda === -Infinity) { if (s['lab-ly-lambda'] !== '−∞') bad.push('the stretching panel prints "' + s['lab-ly-lambda'] + '" for λ with ' + at + '; every term is ln 0'); }
      else if (s['lab-ly-lambda'] === undefined || (s['lab-ly-lambda'] !== numRef(ref.lambda, 4) && !(Math.abs(numOf11(s['lab-ly-lambda']) - ref.lambda) <= 1.1 * half11(ref.lambda, 4)))) bad.push('the stretching panel prints "' + s['lab-ly-lambda'] + '" for λ with ' + at + '; the reference average gives ' + numRef(ref.lambda, 4));
      if (s['lab-ly-bounded'] !== (hump ? 'its values stay between 0 and 1' : 'its values run off to infinity')) bad.push('the stretching panel prints "' + s['lab-ly-bounded'] + '" for what the orbit does with ' + at);
      if (s['lab-ly-verdict'] !== ref.text) bad.push('the stretching panel prints "' + s['lab-ly-verdict'] + '" with ' + at + '; λ = ' + numRef(ref.lambda, 4) + ' ' + (hump ? 'inside the range' : 'running off to infinity') + ' makes it "' + ref.text + '"');
      if (ref.spread === null) { if (s['lab-ly-spread'] !== undefined) bad.push('the stretching panel prints a time to spread of "' + s['lab-ly-spread'] + '" with ' + at + ', where the exponent is not positive'); }
      else if (s['lab-ly-spread'] !== ref.spread) bad.push('the stretching panel prints "' + s['lab-ly-spread'] + '" for the steps a gap takes to grow with ' + at + '; the reference gives "' + ref.spread + '"');
      return bad;
    };
    const threadLabFaults = function (s) {
      const x0 = numOf11(s['lab-thread-startval']), n = numOf11(s['lab-thread-nval']);
      if (!(x0 > 0) || !(n > 0)) return ['the thread panel prints the start "' + s['lab-thread-startval'] + '" and the steps "' + s['lab-thread-nval'] + '"'];
      const o = hiOrbitRef(Math.round(x0 * 100), 80), bad = [], at = 'from ' + MP.fmt(x0, 2) + ' over ' + n + ' steps';
      let first = 0;
      for (let k = 1; k <= 80; k++) if (!first && o.gap[k] > 0.1) first = k;
      if (s['lab-thread-first'] !== (first ? String(first) : 'none within 80 steps')) bad.push('the thread panel prints "' + s['lab-thread-first'] + '" for the first step more than 0.1 apart ' + at + '; the 310-digit orbit gives ' + (first ? first : 'none within 80 steps'));
      [['lab-thread-gap30', o.gap[Math.min(30, n)], 3], ['lab-thread-gap', o.gap[n], 4]].forEach(function (p) {
        if (s[p[0]] === undefined) { bad.push('the thread panel never printed ' + p[0]); return; }
        if (s[p[0]] !== numRef(p[1], p[2]) && !(Math.abs(numOf11(s[p[0]]) - p[1]) <= 1.1 * half11(p[1], p[2]) + 1e-15)) bad.push('the thread panel prints ' + s[p[0]] + ' for ' + p[0] + ' ' + at + '; the 310-digit orbit gives ' + numRef(p[1], p[2]));
      });
      if (s['lab-thread-ten'] !== MP.fmt(lnIndep(10) / LN2, 4)) bad.push('the thread panel prints "' + s['lab-thread-ten'] + '" for the steps a gap takes to grow ten times larger; ln 10 ÷ ln 2 is ' + MP.fmt(lnIndep(10) / LN2, 4));
      return bad;
    };
    // the problems of every generator over 200 seeds, generated once for the rules that read them
    const probs11 = [];
    if (mod11) {
      mod11.exercises.forEach(function (e) { for (let s = 1; s <= 200; s++) { const p = e.gen(MP.rng(s)); if (p) probs11.push([e.id, s, p]); } });
      mod11.placementGens.forEach(function (g, i) { for (let s = 1; s <= 200; s++) { const p = g(MP.rng(s)); if (p) probs11.push(['placement ' + (i + 1), s, p]); } });
    }
    const ofKind11 = function (kind) { return probs11.filter(function (r) { return r[0] === kind; }); };
    const plain11 = function (html) { return tidy(html); };

    /* ---- 11 (1) a map is judged by the size of a slope, a flow by its sign — never mixed ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['gives the map’s test, |f′(x*)| < 1', /\|f′\(x\*\)\| < 1/],
        ['gives the flow’s test, g′(x*) < 0', /g′\(x\*\) < 0/],
        ['says a map is judged by the size of the slope', /map x ← f\(x\) f\(x\*\) = x\* f′\(x\*\) \|f′\(x\*\)\| < 1 the size of the slope/],
        ['says a flow is judged by the sign of the slope', /flow dx\/dt = g\(x\) g\(x\*\) = 0 g′\(x\*\) g′\(x\*\) < 0 the sign of the slope/],
        ['says the slope −1 is the map’s boundary between settling and growing', /for a map the slope −1 is the boundary between settling and growing/],
        ['says which test applies is decided by how a rule is written', /decided by how a rule is written, never by what it describes/]
      ]);
      let cells = 0, states = 0, differ = 0, maps = 0, flows = 0;
      if (ready11) {
        rowFaults11('kind').forEach(function (q) { bad.push('the table of kinds: ' + q); });
        rowFaults11('cool').forEach(function (q) { bad.push('the cooling table: ' + q); });
        quote11(pageOff11(1)).forEach(function (q) { bad.push('the cooling table: ' + q); });
        cells = count11(1);
        if (cells < 20) bad.push('only ' + cells + ' computed cells of the cooling table were checked — too few for the rule to have seen it');
        // no sentence gives one kind of rule the other kind's test
        sentences11.forEach(function (sen) {
          const hasMap = /\bmaps?\b/i.test(sen), hasFlow = /\bflows?\b/i.test(sen);
          if (hasMap && !hasFlow && /g′\(x\*\) < 0|\bsign of the slope\b/.test(sen)) bad.push('a sentence about a map gives the flow’s test: "' + sen.trim().slice(0, 120) + '"');
          if (hasFlow && !hasMap && /\|f′\(x\*\)\| < 1|\bsize of the slope\b/.test(sen)) bad.push('a sentence about a flow gives the map’s test: "' + sen.trim().slice(0, 120) + '"');
        });
        // the problems: the verdict follows its own kind's test, the solution opens with it and states the law for that kind
        ofKind11('ds-verdict').forEach(function (r) {
          const q = r[2].params, sol = plain11(r[2].solution), size = Math.abs(q.slope);
          const graded = q.kind === 'map' ? (size < 1 ? 'it attracts' : size > 1 ? 'it repels' : 'the slope alone does not decide') : (q.slope < 0 ? 'it attracts' : q.slope > 0 ? 'it repels' : 'the slope alone does not decide');
          if (r[2].outcome !== graded) bad.push('ds-verdict seed ' + r[1] + ': a ' + q.kind + ' with slope ' + q.slope + ' is graded "' + r[2].outcome + '"');
          if (sol.indexOf(graded) !== 0) bad.push('ds-verdict seed ' + r[1] + ': the solution of a ' + q.kind + ' with slope ' + q.slope + ' does not open with "' + graded + '"');
          const law = q.kind === 'map' ? /For a map the size of the slope decides|A slope of size exactly 1 decides nothing on its own/ : /For a flow the sign of the slope decides|the slope alone does not decide/;
          if (!law.test(sol)) bad.push('ds-verdict seed ' + r[1] + ': the solution of a ' + q.kind + ' with slope ' + q.slope + ' does not state the law for its kind');
          if (q.kind === 'map' && /sign of the slope decides/.test(sol)) bad.push('ds-verdict seed ' + r[1] + ': a map’s solution gives the flow’s law');
          if (q.kind === 'flow' && /size of the slope decides/.test(sol)) bad.push('ds-verdict seed ' + r[1] + ': a flow’s solution gives the map’s law');
        });
        // the lab: every state of the rule panel, judged by the test for its own kind
        ruleStates.forEach(function (s) {
          const f = ruleLabFaults(s);
          states++;
          if (f.length) bad.push.apply(bad, f.slice(0, 2));
          const key = RULE_KEY11[s['lab-rule-name']];
          if (key) {
            if (key !== 'humpflow' && key !== 'cooling') maps++; else flows++;
            const dial = key === 'flip' ? 0 : numOf11(s['lab-rule-dial-val']), r = ruleRef(key, dial, numOf11(s['lab-rule-start-val']));
            if (r.bySize.join() !== r.bySign.join()) differ++;
          }
        });
        if (ruleStates.length < 20) bad.push('the stage reached only ' + ruleStates.length + ' states of the rule readouts — too few to have read the lab');
        if (!maps || !flows) bad.push('the stage never drove both a map and a flow through the rule panel');
        if (differ < 5) bad.push('only ' + differ + ' lab states are ones where the two tests give different verdicts — too few for the rule to have told the tests apart');
      }
      report('module 11 \u00B7 (1) a map is judged by the size of a slope, a flow by its sign (' + cells + ' page values, ' + tied11('cool') + ' of them cooling-table cells tied to the step of their row, ' + states + ' lab states, ' + differ + ' where the two tests disagree)',
        bad.length === 0,
        bad.length === 0
          ? 'the table of kinds gives each test to its own kind only; the cooling read as a flow attracts at slope −1, and in steps the same slope is the knife edge; no sentence gives a map the flow’s test or the reverse; every verdict problem follows its own kind’s test; all ' + states + ' rule-panel states (' + maps + ' as maps, ' + flows + ' as flows) agree with the reference for their kind, ' + differ + ' of them states where size and sign would have disagreed'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (2) a slope of size exactly one decides nothing by itself ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['says a slope of size exactly one decides nothing by itself', /slope of size exactly one decides nothing by itself/i],
        ['says the flip cycles for ever', /x ← 1 − x[^.]*cycles for ever/],
        ['says the hump’s slope is exactly −1 at r = 3', /2 − r[^.]*exactly −1 at r = 3/],
        ['says the gap shrinks like 1 ÷ √n', /in proportion to 1 ÷ √n/],
        ['says it would be a mistake to conclude a map on the boundary always cycles', /mistake to conclude that a map on the boundary always cycles/],
        ['says the orbit is not a cycle', /mistake the orbit for a cycle\. It is not one/]
      ]);
      let cells = 0, undecided = 0;
      const roots = [100, 10000, 100000, 1000000].map(function (n) { return humpGapRef(3, 0.3, n) * Math.sqrt(n); });
      if (ready11) {
        rowFaults11('creep').forEach(function (q) { bad.push('the creep table: ' + q); });
        quote11(pageOff11(2)).forEach(function (q) { bad.push('the creep block: ' + q); });
        cells = count11(2);
        if (cells < 9) bad.push('only ' + cells + ' computed values of the creep block were checked — too few for the rule to have seen it');
        if (!(roots[3] > 0.23 && roots[3] < 0.24)) bad.push('reference: the gap times √n a million steps in at r = 3 is ' + roots[3] + ', not about 0.235');
        if (!(Math.abs(roots[2] - roots[3]) < 0.005)) bad.push('reference: gap × √n has not settled between 100000 and a million steps: ' + roots[2] + ' against ' + roots[3]);
        const g1 = humpGapRef(3, 0.3, 100000), g2 = humpGapRef(2.8, 0.3, 30);
        if (!(g1 > 7e-4 && g1 < 8e-4)) bad.push('reference: the gap after 100000 steps at r = 3 is ' + g1 + ', not about 7.4 × 10⁻⁴');
        if (!(g2 > 6e-5 && g2 < 8e-5)) bad.push('reference: the gap after 30 steps at r = 2.8 is ' + g2 + ', not about 7 × 10⁻⁵');
        if (hasSpan11(/^mapGap\(3, 100000\)$/).length + hasSpan11(/^sci\(mapGap\(3, 100000\), 4\)$/).length < 2) bad.push('the page does not print the gap after 100000 steps at r = 3 at least twice (table and prose)');
        if (!withExpr(/^sci\(mapGap\(2\.8, 30\), 4\)$/)) bad.push('the page does not print the gap after 30 steps at r = 2.8');
        if (!withExpr(/^mapGapRoot\(3, 1000000\)$/)) bad.push('the page does not print what gap × √n settles to');
        // no sentence settles the boundary case for every map
        sentences11.forEach(function (sen) {
          if (/exactly 1\b|size exactly one|the boundary/i.test(sen) && /always cycles|never settles|never converges|always repels|always attracts|\bis unstable\b/i.test(sen) && !/mistake|wrong|to conclude/.test(sen)) bad.push('a sentence settles the boundary case for every map: "' + sen.trim().slice(0, 120) + '"');
        });
        // the problems: the undecided map has both fates in its solution
        ofKind11('ds-verdict').forEach(function (r) {
          if (r[2].params.kind !== 'map' || r[2].params.slope !== -1 && r[2].params.slope !== 1) return;
          undecided++;
          const sol = plain11(r[2].solution);
          if (!/cycles forever/.test(sol) || !/creeps in/.test(sol)) bad.push('ds-verdict seed ' + r[1] + ': a map on the boundary is explained without both of its fates');
        });
        if (undecided < 5) bad.push('only ' + undecided + ' boundary problems were read — too few');
      }
      report('module 11 \u00B7 (2) a slope of size exactly one decides nothing by itself (' + cells + ' page values, ' + undecided + ' boundary problems)',
        bad.length === 0,
        bad.length === 0
          ? 'the flip cycles for ever and the hump at r = 3, also on the boundary, creeps in: gap × √n comes to ' + MP.fmt(roots[3], 4) + ', the gap is still ' + MP.sci(humpGapRef(3, 0.3, 100000), 4) + ' after 100000 steps against ' + MP.sci(humpGapRef(2.8, 0.3, 30), 4) + ' after 30 steps at r = 2.8; every table cell recomputed for the step count of its row; no sentence settles the case for every map'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (3) a two-cycle attracts when |f′(x₁) × f′(x₂)| < 1, shown for one r; the cascade is module 12's ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['says a two-cycle is a pair of fixed points of the rule applied twice', /pair of fixed points of the rule applied twice/],
        ['gives the test for a cycle', /\|f′\(x₁\) × f′\(x₂\)\| < 1/],
        ['says the slope of f ∘ f is the product of the two slopes', /slope of f ∘ f at either of them is the product of the two slopes/],
        ['says the product counts although one slope is past one in size', /although the slope at x₂ is larger than 1 in size/],
        ['leaves the cascade, the diagram and the constant to module 12', /period-doubling cascade[^.]*bifurcation diagram[^.]*Feigenbaum's constant/]
      ]);
      let cells = 0, cycleOk = false, productOk = false, attract = 0, repel = 0;
      const r = 3.2, c = cycleRef(r), orbit = humpRef(r, c ? c[0] + 1e-3 : NaN, 4000);
      if (c) {
        const back = humpRef(r, c[0], 2);
        cycleOk = Math.abs(back[2] - c[0]) < 1e-12 && Math.abs(back[1] - c[1]) < 1e-12 && Math.abs(c[0] - c[1]) > 0.1;
        productOk = Math.abs(r * (1 - 2 * c[0]) * r * (1 - 2 * c[1]) - (5 - (r - 1) * (r - 1))) < 1e-12;
        attract = Math.min(Math.abs(orbit[4000] - c[0]), Math.abs(orbit[4000] - c[1])) + Math.min(Math.abs(orbit[3999] - c[0]), Math.abs(orbit[3999] - c[1]));
        [3.1, 3.3, 3.44].forEach(function (rr) { const cc = cycleRef(rr), o = humpRef(rr, cc[0] + 1e-3, 6000); if (!(Math.min(Math.abs(o[6000] - cc[0]), Math.abs(o[6000] - cc[1])) < 1e-6)) bad.push('reference: the two-cycle at r = ' + rr + ' does not attract, although |5 − (r − 1)²| < 1'); });
        [3.5, 3.56].forEach(function (rr) { const cc = cycleRef(rr), o = humpRef(rr, cc[0] + 1e-3, 20000); if (Math.min(Math.abs(o[20000] - cc[0]), Math.abs(o[20000] - cc[1])) > 1e-3) repel++; else bad.push('reference: an orbit started beside the two-cycle at r = ' + rr + ' is still on it after 20000 steps, although |5 − (r − 1)²| is past 1'); });
      }
      if (!cycleOk) bad.push('reference: the roots of the quadratic are not a two-cycle of the hump at r = 3.2');
      if (!productOk) bad.push('reference: the product of the slopes at the cycle is not 5 − (r − 1)²');
      if (!(attract < 1e-6)) bad.push('reference: an orbit started beside the two-cycle at r = 3.2 does not close in (' + attract + ')');
      if (ready11) {
        rowFaults11('cycle').forEach(function (q) { bad.push('the cycle table: ' + q); });
        quote11(pageOff11(3)).forEach(function (q) { bad.push('the cycle block: ' + q); });
        cells = count11(3);
        if (cells < 7) bad.push('only ' + cells + ' computed values of the cycle block were checked — too few for the rule to have seen it');
        if (!/two-cycle[^.]*r = 3\.2/.test(mainText11)) bad.push('the page does not say which r the worked cycle is shown for');
        if (!withExpr(/^cycleProduct\(3\.2\)$/)) bad.push('the page does not print the product of the slopes for r = 3.2');
        if (/4\.669/.test(mainText11)) bad.push('the page prints a value of Feigenbaum’s constant, which is module 12’s to give');
        ofKind11('ds-cycle').forEach(function (row) {
          if (!/fixed points? of f ∘ f/.test(plain11(row[2].prompt))) bad.push('ds-cycle seed ' + row[1] + ': the prompt does not say the cycle is a pair of fixed points of f ∘ f');
          if (!/product of the two slopes/.test(plain11(row[2].solution))) bad.push('ds-cycle seed ' + row[1] + ': the solution does not say the slope is the product of the two');
        });
      }
      report('module 11 \u00B7 (3) a two-cycle attracts when |f′(x₁) × f′(x₂)| < 1 (' + cells + ' page values, shown at r = 3.2; ' + ofKind11('ds-cycle').length + ' generated problems)',
        bad.length === 0,
        bad.length === 0
          ? 'x₁ = ' + MP.fmt(c[0], 6) + ' ⇄ x₂ = ' + MP.fmt(c[1], 6) + ' are fixed points of f ∘ f and of nothing shorter; their slopes ' + MP.fmt(r * (1 - 2 * c[0]), 4) + ' and ' + MP.fmt(r * (1 - 2 * c[1]), 4) + ' multiply to ' + MP.fmt(5 - (r - 1) * (r - 1), 4) + ', and an orbit started beside the cycle closes in to ' + attract.toExponential(1) + '; the cycle attracts up to r = 1 + √6 and repels beyond; nothing here prints the cascade, the diagram or the constant'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (4) Euler's method invents growth past 2 ÷ k; the growth is the method's ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['says each Euler step multiplies y by 1 − h k', /multiplies y by 1 − h k/],
        ['says the computed values shrink only while h k < 2', /shrink only while h k < 2/],
        ['says the method is unstable when h > 2 ÷ k', /unstable when h > 2 ÷ k/],
        ['gives k = 10 and the line 2 ÷ k = 0.2 seconds', /k = 10 per second[^.]*2 ÷ k = 0\.2 seconds/],
        ['says the growth comes from the method, not the system', /the growth comes from the method, not the system/]
      ]);
      let cells = 0, states = 0, grows = 0, flips = 0, sweep = 0;
      const low = -Math.pow(0.9, 11), high = Math.pow(1.1, 10);
      if (ready11) {
        rowFaults11('lie').forEach(function (q) { bad.push('the Euler table: ' + q); });
        quote11(pageOff11(4)).forEach(function (q) { bad.push('the Euler block: ' + q); });
        cells = count11(4);
        if (cells < 7) bad.push('only ' + cells + ' computed values of the Euler block were checked — too few for the rule to have seen it');
        if (!withExpr(/^eulerDecay\(10, 0\.19, 11\)$/) || !withExpr(/^eulerDecay\(10, 0\.21, 10\)$/)) bad.push('the page does not print the computed value to about 2 seconds for the steps 0.19 and 0.21 with k = 10');
        // the prose rounds the same two numbers: −0.31 and 2.6, each to two significant digits
        if (!/about \u22120\.31\b/.test(mainText11)) bad.push('the page does not give the computed value for the step 0.19 as about −0.31');
        if (!/about 2\.6\b/.test(mainText11)) bad.push('the page does not give the computed value for the step 0.21 as about 2.6');
        if (!(Math.abs(low + 0.31) <= 0.005 && Math.abs(high - 2.6) <= 0.05)) bad.push('reference: the computed values at about 2 seconds are ' + low + ' and ' + high + ', not about −0.31 and 2.6');
        // the script's own steps: a decaying quantity computed by Euler grows exactly when h k passes 2, for every k and h on the lab's sliders
        [5, 8, 10, 16, 20].forEach(function (k) {
          for (let i = 1; i <= 80; i++) {
            const h = i * 0.005, v = sim.eulerDecay(k, h, 60), shouldGrow = h * k > 2 + 1e-12;
            sweep++;
            if ((Math.abs(v) > 1) !== shouldGrow) bad.push('the script computes ' + v + ' after 60 Euler steps at k = ' + k + ', h = ' + h + ': growth ' + (shouldGrow ? 'expected' : 'not expected'));
            if (Math.abs(Math.abs(v) - Math.pow(Math.abs(1 - h * k), 60)) > 1e-9 * Math.max(1, Math.abs(v))) bad.push('the script’s Euler values at k = ' + k + ', h = ' + h + ' are not the power of the multiplier');
          }
        });
        // the lab: every state of the step panel on the decaying equation
        const decayStates = stepStates.filter(function (s) { return s['lab-step-eqval'] === 'dy/dt = −k y'; });
        decayStates.forEach(function (s) {
          const f = stepLabFaults(s);
          states++;
          if (f.length) bad.push.apply(bad, f.slice(0, 2));
          if (s['lab-step-mood'] === 'grow') grows++;
          if (/flipping sign/.test(String(s['lab-step-mood']))) flips++;
        });
        if (decayStates.length < 20) bad.push('the stage reached only ' + decayStates.length + ' states of the step panel on the decaying equation — too few to have read the lab');
        if (!grows || !flips) bad.push('the stage never drove the decaying equation into growing values (' + grows + ' states) or into flipping ones (' + flips + ')');
        const bands = rowsOf11('lab-step').join('\n');
        if (!/the growth comes from the method, not the system/.test(bands)) bad.push('no band drawn above the step canvas says that the growth comes from the method, not the system');
        if (/the system grows|the equation grows|the quantity grows, though/.test(bands)) bad.push('a band drawn above the step canvas blames the system for growth the method invented');
        // the problems
        ofKind11('ds-euler-limit').forEach(function (r) {
          const sol = plain11(r[2].solution);
          if (!/the growth comes from the method, not the system/.test(sol)) bad.push('ds-euler-limit seed ' + r[1] + ': the solution does not say the growth comes from the method');
        });
        ofKind11('ds-euler-value').forEach(function (r) {
          const f = r[2].params.factor, sol = plain11(r[2].solution);
          if (Math.abs(f) > 1 && !/growth comes from the method, not the system/.test(sol)) bad.push('ds-euler-value seed ' + r[1] + ': growing computed values are not blamed on the method');
          if (f < 0 && Math.abs(f) < 1 && !/flipped sign/.test(sol)) bad.push('ds-euler-value seed ' + r[1] + ': a decaying sign-flipping run is not said to flip sign');
          if (Math.abs(f) === 1 && !/neither decays nor grows/.test(sol)) bad.push('ds-euler-value seed ' + r[1] + ': the knife edge is not named');
        });
      }
      report('module 11 \u00B7 (4) Euler’s method invents growth past 2 ÷ k (' + cells + ' page values, ' + sweep + ' script steps swept, ' + states + ' lab states, ' + grows + ' growing and ' + flips + ' sign-flipping)',
        bad.length === 0,
        bad.length === 0
          ? 'with k = 10 the computed amount is ' + MP.fmt(low, 4) + ' after 11 steps of 0.19 seconds and ' + MP.fmt(high, 4) + ' after 10 steps of 0.21 seconds; every table cell is recomputed for the step of its row; the script grows exactly when h k passes 2; every lab state agrees with the closed form; page, lab band and every problem say the growth comes from the method, not the system'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (5) sharper methods: the error, the order, and the cost in slope readings ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['counts the cost: one reading per step for Euler, two for Heun, four for Runge–Kutta', /[Oo]ne slope reading per step for Euler, two for Heun, four for Runge–Kutta/],
        ['says halving the step divides the errors by about 2, 4 and 16', /Euler's error by about 2, Heun's by about 4 and Runge–Kutta's by about 16/],
        ['says each halving doubles the work', /each halving doubles the work/],
        ['says why sharper methods are needed', /Euler's method can go badly wrong when the step is too long/]
      ]);
      let cells = 0, states = 0, match = 0, ratio = 0;
      const orders = {};
      if (ready11) {
        rowFaults11('method').forEach(function (q) { bad.push('the method table: ' + q); });
        quote11(pageOff11(5)).forEach(function (q) { bad.push('the methods block: ' + q); });
        cells = count11(5);
        if (cells < 15) bad.push('only ' + cells + ' computed values of the methods block were checked — too few for the rule to have seen it');
        [1, 2, 4].forEach(function (c) {
          const mth = BY11[c], r1 = odeErrorRef(mth, 10) / odeErrorRef(mth, 20), r2 = odeErrorRef(mth, 20) / odeErrorRef(mth, 40), about = { 1: 2, 2: 4, 4: 16 }[c];
          orders[c] = r2;
          // from 20 steps to 40, the halving the page prints, within 3%; from 10 to 20, still only "about"
          if (!(Math.abs(r2 / about - 1) < 0.03 && Math.abs(r1 / about - 1) < 0.06)) bad.push('reference: halving the step divides ' + mth + '’s error by ' + MP.fmt(r1, 4) + ' and ' + MP.fmt(r2, 4) + ', not about ' + about);
          const loop = sim.growError(mth, 10), loop40 = sim.growError(mth, 40);
          if (!(Math.abs(loop - odeErrorRef(mth, 10)) <= 1e-12 && Math.abs(loop40 - odeErrorRef(mth, 40)) <= 1e-12)) bad.push('the script’s ' + mth + ' error on dy/dt = y disagrees with the closed form: ' + loop + ' and ' + loop40);
          [5, 25, 100].forEach(function (n) { if (!(Math.abs(sim.growError(mth, n) - odeErrorRef(mth, n)) <= 1e-12)) bad.push('the script’s ' + mth + ' error in ' + n + ' steps disagrees with the closed form'); });
        });
        if (!(odeErrorRef('euler', 10) > 0.12 && odeErrorRef('euler', 10) < 0.13 && Math.abs(odeErrorRef('heun', 10) / 4.2e-3 - 1) < 0.01 && Math.abs(odeErrorRef('rk4', 10) / 2.08e-6 - 1) < 0.01)) bad.push('reference: the errors in ten steps are not about 0.1245, 4.20 × 10⁻³ and 2.08 × 10⁻⁶');
        // how many orders of magnitude the errors span in ten steps: printed from the errors themselves, and equal to their measured ratio
        const span = Math.log10(odeErrorRef('euler', 10) / odeErrorRef('rk4', 10));
        const spanSaid = Number((/errors span (?:about )?([\d.]+) orders of magnitude/.exec(mainText11) || [0, NaN])[1]);
        if (!(Math.abs(spanSaid - span) <= 0.06)) bad.push('the page says the errors span ' + spanSaid + ' orders of magnitude; Euler\u2019s ten-step error is Runge\u2013Kutta\u2019s times ten to the ' + MP.fmt(span, 3));
        if (!withExpr(/^ln\(odeError\(1, 10\) ÷ odeError\(4, 10\)\) ÷ ln\(10\)$/)) bad.push('the page does not compute the span of the errors from the errors themselves');
        // the cost of matching: Euler's steps against Runge–Kutta's ten
        match = eulerMatchRef(10); ratio = match / 40;
        if (!withExpr(/^eulerStepsToMatch\(10\)$/) || !withExpr(/^eulerStepsToMatch\(10\) ÷ 40$/)) bad.push('the page does not compare Euler’s cost of matching Runge–Kutta’s ten steps');
        if (!(Math.abs(odeErrorRef('euler', match) - odeErrorRef('rk4', 10)) <= 1e-3 * odeErrorRef('rk4', 10) && odeErrorRef('euler', match - 1) > odeErrorRef('rk4', 10))) bad.push('reference: ' + match + ' Euler steps do not just match Runge–Kutta’s ten');
        [1, 2, 4].forEach(function (c) { if (!(sim.slopeReads(BY11[c], function (y) { return y; }, 1, 0.1) === c)) bad.push('the script counts ' + sim.slopeReads(BY11[c], function (y) { return y; }, 1, 0.1) + ' slope readings per ' + BY11[c] + ' step'); });
        // the lab: every state of the step panel, both equations
        stepStates.forEach(function (s) {
          const f = stepLabFaults(s);
          states++;
          if (f.length) bad.push.apply(bad, f.slice(0, 2));
        });
        if (stepStates.length < 40) bad.push('the stage reached only ' + stepStates.length + ' states of the step panel — too few to have read the lab');
        if (stepStates.filter(function (s) { return s['lab-step-eqval'] === 'dy/dt = y'; }).length < 3) bad.push('the stage never drove the growth equation through the step panel');
        ofKind11('ds-heun-step').forEach(function (r) {
          const q = r[2].params, want = q.y0 * (1 + q.a * q.h + q.a * q.h * (q.a * q.h) / 2);
          if (!(Math.abs(r[2].answer - want) <= 1e-9 * want)) bad.push('ds-heun-step seed ' + r[1] + ': the answer is not y₀ (1 + a h + (a h)² ÷ 2)');
          if (!/reads the slope twice/.test(plain11(r[2].solution))) bad.push('ds-heun-step seed ' + r[1] + ': the solution does not count Heun’s two readings');
        });
        // the problems: the method named follows from how far the error fell, on the reference's own errors
        ofKind11('ds-method-order').forEach(function (r) {
          const q = r[2].params, ref = odeErrorRef(q.method, 2 * q.n0) / odeErrorRef(q.method, q.n0);
          const graded = ref > 0.35 ? 'Euler' : ref > 0.1 ? 'Heun' : 'RK4';
          if (r[2].outcome !== graded) bad.push('ds-method-order seed ' + r[1] + ': an error that falls to ' + MP.fmt(ref, 4) + ' of itself from ' + q.n0 + ' to ' + 2 * q.n0 + ' steps is graded "' + r[2].outcome + '"');
        });
      }
      report('module 11 \u00B7 (5) sharper methods: error, order and cost (' + cells + ' page values, ' + states + ' lab states, Euler needs ' + match + ' steps to match)',
        bad.length === 0,
        bad.length === 0
          ? 'in ten steps on dy/dt = y the errors are ' + MP.fmt(odeErrorRef('euler', 10), 4) + ', ' + MP.sci(odeErrorRef('heun', 10), 3) + ' and ' + MP.sci(odeErrorRef('rk4', 10), 3) + '; from 20 to 40 steps they fall by ' + MP.fmt(orders[1], 4) + ', ' + MP.fmt(orders[2], 4) + ' and ' + MP.fmt(orders[4], 4) + '; one, two and four slope readings a step; Euler needs ' + match + ' steps, about ' + MP.fmt(ratio, 3) + ' times the readings, to match Runge–Kutta’s ten; every lab state agrees with the closed forms'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (6) Lotka–Volterra keeps V; the drawn loop spirals, the populations do not ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['cites Lotka 1925', /Lotka put these equations in his book of 1925/],
        ['cites Volterra 1926', /Volterra wrote them down again in 1926/],
        ['gives the conserved quantity', /V = x − ln x \+ y − ln y/],
        ['shows that it is conserved', /dV\/dt = \(1 − 1 ÷ x\) × x\(1 − y\) \+ \(1 − 1 ÷ y\) × y\(x − 1\) = 0/],
        ['says every other level curve is a closed loop', /every other level curve is a closed loop/],
        ['says the populations do not spiral', /the populations do not spiral/],
        ['says it is the drawn orbit that spirals', /it is the drawn orbit, produced by the method, that spirals/]
      ]);
      let cells = 0, all = 0, checked = 0, sensitive = 0, eulerOut = 0;
      const driftE = lvDriftRef('euler', 0.01, 50), driftR = lvDriftRef('rk4', 0.01, 50);
      if (!(driftE.end > 0.19 && driftE.end < 0.20)) bad.push('reference: Euler with h = 0.01 to t = 50 moves V by ' + driftE.end + ', not about 0.194');
      if (!(Math.abs(driftR.end) < 1e-9 && driftR.worst < 1e-9)) bad.push('reference: Runge–Kutta with h = 0.01 to t = 50 moves V by ' + driftR.worst + ', not about 3.4 × 10⁻¹¹');
      if (!(Number.isFinite(PERIOD) && PERIOD > 6.6 && PERIOD < 6.62)) bad.push('reference: the period of the true loop is ' + PERIOD);
      // the true orbit is closed: a fine orbit comes back to its start with V unchanged
      const fine = lvToRef(PERIOD, 0.0002);
      const back = Math.hypot(fine.x[fine.x.length - 1] - 2, fine.y[fine.y.length - 1] - 1);
      let worstFine = 0;
      for (let k = 0; k < fine.x.length; k++) worstFine = Math.max(worstFine, Math.abs(vRef(fine.x[k], fine.y[k]) - vRef(2, 1)));
      if (!(back < 1e-6 && worstFine < 1e-9)) bad.push('reference: a fine orbit does not close on itself (' + back.toExponential(2) + ') or does not keep V (' + worstFine.toExponential(2) + ')');
      [0.01, 0.02, 0.05].forEach(function (h) { const d = lvDriftRef('euler', h, 50); if (d.died || !(d.end > 0)) bad.push('reference: Euler at h = ' + h + ' does not drift outward'); else eulerOut++; });
      if (ready11) {
        quote11(pageOff11(6)).forEach(function (q) { bad.push('the two-species block: ' + q); });
        cells = count11(6);
        if (cells < 3) bad.push('only ' + cells + ' computed values of the two-species block were checked — too few for the rule to have seen it');
        const cell = function (name) { return spans11.find(function (sp) { return sp.cell === name; }) || null; };
        const paragraphOf = function (sp) { const a = html11.lastIndexOf('<p', sp.index), b = html11.indexOf('</p>', sp.index); return tidy(fill11(html11.slice(a, b))); };
        const bind = function (name, res, what) {
          const sp = cell(name);
          if (!sp) { bad.push('the page has no computed value marked ' + name + ': ' + what); return; }
          if (!res.every(function (re) { return re.test(paragraphOf(sp)); })) bad.push('the value marked ' + name + ' does not sit in a paragraph that says ' + what);
        };
        bind('v0', [/\(2, 1\)/, /V = 2\.3069/], 'V at the start (2, 1)');
        bind('euler', [/Euler/, /0\.01 months/, /50 months/], 'Euler, h = 0.01 months, to 50 months');
        bind('rk4', [/Runge–Kutta/, /0\.01 months/, /50 months/], 'Runge–Kutta over the same run');
        // no sentence says the populations spiral
        sentences11.forEach(function (sen) { if (/\bspirals?\b/i.test(sen) && /populations?/i.test(sen) && !/populations? do not\b/.test(sen)) bad.push('a sentence says the populations spiral: "' + sen.trim().slice(0, 120) + '"'); });
        rowsOf11('lab-lv-orbit').concat(rowsOf11('lab-lv-time')).forEach(function (l) { if (/spiral/.test(l) && !/drawing spirals/.test(l)) bad.push('a band drawn above the two-species canvas says something other than the drawing spirals: "' + l + '"'); });
        if (!rowsOf11('lab-lv-orbit').some(function (l) { return /\bV\b/.test(l); })) bad.push('no band drawn above the orbit canvas reads V');
        // the lab: every state of the two-species panel
        const counts = { all: 0, checked: 0, sensitive: 0 };
        lvStates.forEach(function (s) { const f = lvLabFaults(s, counts); if (f.length) bad.push.apply(bad, f.slice(0, 2)); });
        all = counts.all; checked = counts.checked; sensitive = counts.sensitive;
        if (checked < 20) bad.push('the stage reached only ' + checked + ' reproducible states of the two-species panel — too few to have read the lab');
        if (sensitive > checked) bad.push('more lab states hang on the last digit (' + sensitive + ') than are reproducible (' + checked + ')');
        // the problems
        ofKind11('ds-conserved').forEach(function (r) {
          const q = r[2].params;
          if (!(Math.abs(r[2].answer - vRef(q.x0, q.y0)) <= 1e-12)) bad.push('ds-conserved seed ' + r[1] + ': the answer is not x − ln x + y − ln y');
          const line = /Here V = (.+?) ≈ ([\d.]+)\. The orbit/.exec(plain11(r[2].solution));      // the sum as printed must come to the value printed after it
          const sum = line ? MP.evalCalc(line[1].replace(/ln ([\d.]+)/g, 'ln($1)').replace(/−/g, '-')) : NaN;
          if (!(Math.abs(sum - Number(line && line[2])) <= half11(sum, 4) * 1.01)) bad.push('ds-conserved seed ' + r[1] + ': the solution prints V = ' + (line ? line[1] + ' ≈ ' + line[2] + ', which comes to ' + MP.fmt(sum, 4) : 'in no form the checker can read'));
          if (q.x0 === 1 && q.y0 === 1) bad.push('ds-conserved seed ' + r[1] + ': the start is the rest point, where there is no loop');
          if (!/never changes/.test(plain11(r[2].solution))) bad.push('ds-conserved seed ' + r[1] + ': the solution does not say V never changes along a true orbit');
        });
      }
      report('module 11 \u00B7 (6) Lotka–Volterra keeps V = x − ln x + y − ln y (' + cells + ' page values, ' + checked + ' lab states checked, ' + sensitive + ' left alone as hanging on the last digit)',
        bad.length === 0,
        bad.length === 0
          ? 'V(2, 1) = ' + MP.fmt(vRef(2, 1), 4) + '; a fine orbit returns to its start within ' + back.toExponential(1) + ' with V within ' + worstFine.toExponential(1) + ', once every ' + MP.fmt(PERIOD, 4) + ' months; Euler at h = 0.01 moves V by ' + MP.fmt(driftE.end, 4) + ' to t = 50 (outward at every h tried), Runge–Kutta by ' + MP.sci(driftR.end, 3) + '; page and lab say the drawing spirals and the populations do not'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (7) the Lyapunov exponent is an average along the orbit; a positive exponent alone is not chaos ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['defines the exponent as an average along the orbit', /Lyapunov exponent is the average of that along the orbit/],
        ['says the first steps are thrown away', /once the first steps have been thrown away/],
        ['says it is an average and not a slope at one point', /an average and not a slope at one point/],
        ['says a positive exponent alone is not chaos', /A positive exponent alone is not chaos/],
        ['lists what chaos asks: positive, bounded, never settling', /the exponent is positive[^.]*stays bounded[^.]*never settles onto a cycle/],
        ['gives x ← 2 x as the counterexample', /x ← 2 x[^.]*same exponent as the hump at r = 4[^.]*runs off to infinity/]
      ]);
      let cells = 0, states = 0, settled = 0, chaotic = 0, runaway = 0;
      const at4 = lyapRef(4, 0.3, 1000, 1000000), at28 = lyapRef(2.8, 0.3, 1000, 100000), onePoint = Math.log(4 * (1 - 2 * 0.3));
      if (!(Math.abs(at4 - LN2) < 2e-4)) bad.push('reference: the average along the orbit at r = 4 is ' + at4 + ', not ln 2');
      if (!(Math.abs(at28 - lnIndep(0.8)) < 1e-9)) bad.push('reference: the average along the orbit at r = 2.8 is ' + at28 + ', not ln 0.8');
      if (!(Math.abs(onePoint - LN2) > 0.1)) bad.push('reference: the slope at the start would have passed for the exponent');
      if (ready11) {
        rowFaults11('lyap').forEach(function (q) { bad.push('the exponent table: ' + q); });
        quote11(pageOff11(7)).forEach(function (q) { bad.push('the exponent block: ' + q); });
        cells = count11(7);
        if (cells < 3) bad.push('only ' + cells + ' computed values of the exponent block were checked — too few for the rule to have seen it');
        if (spans11.some(function (sp) { return Number.isFinite(sp.page) && Math.abs(sp.page - onePoint) < 1e-3; })) bad.push('the page prints the slope at one point of the r = 4 orbit where the exponent belongs');
        // the lab: every state of the stretching panel
        lyStates.forEach(function (s) {
          const f = lyLabFaults(s);
          states++;
          if (f.length) bad.push.apply(bad, f.slice(0, 2));
          if (s['lab-ly-verdict'] === 'it settles') settled++;
          if (s['lab-ly-verdict'] === 'it is chaotic') chaotic++;
          if (s['lab-ly-verdict'] === 'it runs off to infinity') runaway++;
        });
        if (states < 30 || !settled || !chaotic || !runaway) bad.push('the stage reached too few states of the stretching panel (' + states + ': ' + settled + ' settling, ' + chaotic + ' chaotic, ' + runaway + ' running off)');
        if (lyStates.some(function (s) { return s['lab-ly-ruleval'] === 'the doubling map' && s['lab-ly-verdict'] !== 'it runs off to infinity'; })) bad.push('the lab calls the doubling map chaotic');
        // the problems: on a settled fixed point the average is ln|f′(x*)| — checked against the orbit itself
        ofKind11('ds-lyapunov').forEach(function (r) {
          const q = r[2].params;
          if (q.family === 'hump') {
            const avg = lyapRef(q.r, q.x0, 1000, 20000);
            if (!(Math.abs(avg - Math.log(Math.abs(2 - q.r))) < 1e-9)) bad.push('reference: the average along the orbit at r = ' + q.r + ' is ' + avg + ', not ln|2 − r|');
            if (!/not the slope at one point|average along the orbit/.test(plain11(r[2].solution))) bad.push('ds-lyapunov seed ' + r[1] + ': the solution does not say the exponent is an average');
          } else if (!/positive exponent alone is not chaos/.test(plain11(r[2].solution))) bad.push('ds-lyapunov seed ' + r[1] + ': the doubling family is not named as no chaos');
        });
        ofKind11('ds-lyapunov-reading').forEach(function (r) {
          const q = r[2].params, sol = plain11(r[2].solution);
          // the key follows from the exponent the prompt prints and from what the prompt says about the orbit's bounds
          const text = plain11(r[2].prompt), lambda = Number(String((/λ = (−?[\d.]+) per step/.exec(text) || [0, ''])[1]).replace(/\u2212/, '-'));
          const bounds = /grows without bound/.test(text) ? 'off' : /stays between 0 and 1/.test(text) ? 'in' : '';
          const described = !bounds || !Number.isFinite(lambda) ? '' : lambda < 0 ? 'settles' : bounds === 'off' ? 'runs off' : 'chaotic';
          const graded = { settles: 'it settles', chaotic: 'it is chaotic', 'runs off': 'it runs off to infinity' }[q.key];
          if (described && described !== q.key) bad.push('ds-lyapunov-reading seed ' + r[1] + ': the prompt (\u03BB = ' + lambda + ', orbit ' + (bounds === 'off' ? 'running off' : 'bounded') + ') describes an orbit that ' + described + ', but the problem is keyed ' + q.key);
          if (r[2].outcome !== graded) bad.push('ds-lyapunov-reading seed ' + r[1] + ': an orbit that ' + q.key + ' is graded "' + r[2].outcome + '"');
          if (q.key === 'runs off' && !/positive exponent alone is not chaos/.test(sol)) bad.push('ds-lyapunov-reading seed ' + r[1] + ': an orbit that runs off is not explained by the missing boundedness');
          if (q.key === 'chaotic' && !/stays bounded/.test(sol)) bad.push('ds-lyapunov-reading seed ' + r[1] + ': chaos is not tied to the orbit staying bounded');
          if (q.key === 'settles' && !/negative/.test(sol)) bad.push('ds-lyapunov-reading seed ' + r[1] + ': a settling orbit is not tied to a negative exponent');
        });
      }
      report('module 11 \u00B7 (7) the Lyapunov exponent is an average; a positive exponent alone is not chaos (' + cells + ' page values, ' + states + ' lab states, ' + ofKind11('ds-lyapunov').length + ' exponent problems, ' + ofKind11('ds-lyapunov-reading').length + ' reading problems)',
        bad.length === 0,
        bad.length === 0
          ? 'the average along the r = 4 orbit is ' + MP.fmt(at4, 5) + ' against ln 2 = ' + MP.fmt(LN2, 5) + ' (the slope at the start would give ' + MP.fmt(onePoint, 4) + '), and along r = 2.8 it is ' + MP.fmt(at28, 4) + ' = ln 0.8; the lab’s exponent agrees with the reference average in all ' + states + ' states (' + settled + ' settle, ' + chaotic + ' are chaotic, ' + runaway + ' run off, the doubling map among them); page and problems name boundedness and never settling as the other two conditions'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (8) a computer loses a chaotic orbit: the double-precision orbit parts from the 310-digit one ---- */
    {
      const bad = MISSING11.slice();
      says11(bad, [
        ['says a computer stores numbers in double precision with a rounding error near 10⁻¹⁶', /double precision[^.]*10⁻¹⁶/],
        ['says the gap doubles at every step on average', /10⁻¹⁶[^.]*doubles at every step on average/],
        ['says by which step the two orbits are more than 0.1 apart', /more than 0\.1 away from the exact one is step 52/],
        ['says the computer is then following its own rounding errors', /following its own rounding errors, not the rule/],
        ['holds itself to the rule about chaotic values', /no exercise in it, and no number printed on this page, offers the n-th value of a chaotic orbit past about 30 steps/]
      ]);
      let cells = 0, states = 0, from03 = 0;
      const first = hiPartRef(30, 0.1), orbit = hiOrbitRef(30, 80), spread = Math.log(0.1 / 1e-16) / LN2;
      if (first !== 52) bad.push('reference: the double-precision orbit from 0.3 is first more than 0.1 from the 310-digit orbit at step ' + first + ', not 52');
      if (!(orbit.gap[30] < 1e-6 && orbit.gap[30] > 1e-10)) bad.push('reference: the gap after 30 steps is ' + orbit.gap[30] + ', not too small to see');
      if (!(orbit.gap[50] > 0.01 && orbit.gap[50] < 0.02)) bad.push('reference: the gap after 50 steps is ' + orbit.gap[50]);
      if (ready11) {
        quote11(pageOff11(8)).forEach(function (q) { bad.push('the thread block: ' + q); });
        cells = count11(8);
        if (cells < 3) bad.push('only ' + cells + ' computed values of the thread block were checked — too few for the rule to have seen it');
        if (!withExpr(/^orbitGapStep\(0\.1\)$/) || !withExpr(/^sci\(orbitGap\(30\), 3\)$/) || !withExpr(/^stepsToSpread\(ln\(2\), 10\^\(-16\), 0\.1\)$/)) bad.push('the page does not print the parting step, the gap after 30 steps and the doubling estimate from its own functions');
        const cell = function (name) { return spans11.find(function (sp) { return sp.cell === name; }) || null; };
        const paragraphOf = function (sp) { const a = html11.lastIndexOf('<p', sp.index), b = html11.indexOf('</p>', sp.index); return tidy(fill11(html11.slice(a, b))); };
        [['steps', [/10⁻¹⁶/, /0\.1/]], ['gap30', [/30 steps/]], ['first', [/from 0\.3/, /0\.1/, /more than 0\.1 away from the exact one is step 52/]]].forEach(function (p) {
          const sp = cell(p[0]);
          if (!sp) { bad.push('the page has no computed value marked ' + p[0]); return; }
          if (!p[1].every(function (re) { return re.test(paragraphOf(sp)); })) bad.push('the value marked ' + p[0] + ' does not sit in a paragraph that gives its numbers');
        });
        // no generated problem offers a chaotic orbit's value past about step 30
        probs11.forEach(function (r) {
          const q = r[2].params || {}, rr = q.r;
          if (!(rr > 3.57)) return;
          const text = plain11(r[2].prompt + ' ' + r[2].solution), nums = (text.match(/\d+\.\d{3,}/g) || []).map(Number);
          humpRef(rr, 0.3, 120).slice(31).forEach(function (x) { nums.forEach(function (v) { if (Math.abs(v - x) < 0.5 * Math.pow(10, -Math.min(6, String(v).split('.')[1].length))) bad.push(r[0] + ' seed ' + r[1] + ' prints a value of the chaotic orbit at r = ' + rr + ' past step 30: ' + v); }); });
        });
        // the lab: every state of the thread panel
        threadStates.forEach(function (s) {
          const f = threadLabFaults(s);
          states++;
          if (f.length) bad.push.apply(bad, f.slice(0, 2));
          if (s['lab-thread-startval'] === '0.3' && s['lab-thread-first'] === '52') from03++;
        });
        if (states < 10) bad.push('the stage reached only ' + states + ' states of the thread panel — too few to have read the lab');
        if (!from03) bad.push('the lab never showed the start 0.3 part from the exact orbit at step 52');
        const bands = rowsOf11('lab-thread').join('\n');
        if (!/300 digits/.test(bands)) bad.push('no band drawn above the thread canvas says what the dark curve is carried in');
      }
      report('module 11 \u00B7 (8) a computer loses a chaotic orbit (' + cells + ' page values, ' + states + ' lab states, parting at step ' + first + ')',
        bad.length === 0,
        bad.length === 0
          ? 'against a 310-digit orbit the double-precision orbit from 0.3 is ' + MP.sci(orbit.gap[30], 3) + ' away after 30 steps, ' + MP.sci(orbit.gap[50], 3) + ' after 50, and first past 0.1 at step ' + first + ' (a gap of 10⁻¹⁶ doubling each step needs about ' + MP.fmt(spread, 3) + ' steps); the page says so and rules out quoting chaotic values past about 30 steps, and no problem does; every thread-panel state agrees with the reference'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (9) the promises module 09 made land here; every link to module 12 names only its topics ---- */
    {
      const bad = MISSING11.slice();
      const page09 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '09-rates.html'; }) || null;
      const text09 = page09 ? tidy((/<main\b[\s\S]*<\/main>/.exec(page09.content) || [0, page09.content])[0]) : '';
      const PROMISES = [
        ['sharper methods are module 11’s business', /module 11 uses sharper methods/, 'Module 09 no longer promises that module 11 uses sharper methods'],
        ['module 11 asks what such rules settle down to, and reads the answer off a slope', /module 11 \(dynamical systems\) asks what such rules settle down to, and reads the answer off a slope/, 'Module 09 no longer says that module 11 asks what such rules settle down to'],
        ['module 11 treats feedback rules in general', /Module 11 \(dynamical systems\) treats such feedback rules in general/, 'Module 09 no longer says that module 11 treats feedback rules in general']
      ];
      const KEPT = [
        ['a section on sharper methods and their cost', /Sharper methods, and what they cost/],
        ['the methods compared by error and by slope readings', /[Oo]ne slope reading per step for Euler, two for Heun, four for Runge–Kutta/],
        ['the question of what a rule settles down to', /what the rule settles down to/],
        ['the answer read off a slope', /read off the slope there/],
        ['feedback rules treated in general', /This module treats feedback rules in general/]
      ];
      let links = 0, on11 = 0, generated = 0;
      // what module 12 will cover; and what belongs to this module and must not be handed to it
      const TOPICS12 = /period[- ]doubl|bifurcation|Feigenbaum|chaos|chaotic|sensitive dependence|onset|\bdial\b|logistic|never repeats|never escapes|unpredictable|amplif|teeth/i;
      const OWN11 = /\bLyapunov\b|\bLotka\b|\bVolterra\b|\bEuler\b|\bHeun\b|\bRunge\b|\bconserved\b|double precision|\battracts?\b|\brepels?\b|\bstabilit|\bfixed points?\b|\btwo-cycle\b|\bEuler's method\b/i;
      const scan = function (text, label, own) {
        const sens = sentencesOf11(text);
        sens.forEach(function (sen, i) {
          if (!/\bmodules?\s+12\b/i.test(sen)) return;
          links++;
          if (own) on11++;
          if (OWN11.test(sen)) bad.push(label + ': a sentence hands one of module 11’s topics to module 12: "' + sen.trim().slice(0, 130) + '"');
          if (own && !TOPICS12.test(sen) && !(i > 0 && TOPICS12.test(sens[i - 1]))) bad.push(label + ': a link to module 12 names nothing module 12 will cover: "' + sen.trim().slice(0, 130) + '"');
        });
      };
      (ctx && ctx.htmlFiles || []).forEach(function (f) { if (/^\d\d-/.test(f.rel) || f.rel === 'index.html') scan(tidy((/<main\b[\s\S]*<\/main>/.exec(f.content) || [0, f.content])[0]), f.rel, f.rel === '11-dynamical-systems.html'); });
      if (ready11) {
        says11(bad, KEPT);
        if (on11 < 2) bad.push('module 11 links to module 12 only ' + on11 + ' times — too few for the rule to have read its links');
        if (!/Module 12 \(the logistic map & chaos\) turns the dial on the hump/.test(mainText11)) bad.push('the page does not point forward to module 12 (the logistic map & chaos) by name');
        probs11.forEach(function (r) { generated++; scan(plain11(r[2].prompt) + ' ' + plain11(r[2].solution), 'generated ' + r[0] + ' seed ' + r[1], true); });
      }
      if (page09) {
        PROMISES.forEach(function (p) { if (!p[1].test(text09)) bad.push(p[2]); });
      } else bad.push('09-rates.html is missing: module 09’s promises cannot be read');
      report('module 11 \u00B7 (9) module 09’s promises land, and every link to module 12 names only what it will cover (' + PROMISES.length + ' promises, ' + links + ' links to module 12 swept, ' + on11 + ' on this page and in its ' + generated + ' problems)',
        bad.length === 0,
        bad.length === 0
          ? 'module 09’s three promises are kept: sharper methods with their cost; what a rule settles down to, read off a slope; feedback rules in general; ' + links + ' sentences on the pages and in the problems name module 12, each naming only the period-doubling cascade, the bifurcation diagram, Feigenbaum’s constant, the dial, chaos or sensitive dependence, and none handing over a topic of this module'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 11 (units) every quantity prints its units ---- */
    {
      const bad = MISSING11.slice();
      let pageNumbers = 0, texts = 0, graded = 0, readouts = 0;
      if (ready11) {
        pageNumbers = numSpans(mainHtml11).length;
        unitProblems(mainHtml11).forEach(function (p) { bad.push('11-dynamical-systems.html prints a number without its unit: ' + p); });
        readoutProblems(mainHtml11).forEach(function (p) { bad.push('11-dynamical-systems.html: ' + p); });
        if (pageNumbers < 60) bad.push('only ' + pageNumbers + ' numbers were scanned on 11-dynamical-systems.html — too few for the rule to have seen the page');
        const seenIds = {};
        const BARE = /^(≈ ?)?[\u2212-]?[\d.]+(e-?\d+)?$|^(≈ ?)?[\u2212-]?[\d.]+ × 10[\u207B\u00B9\u00B2\u00B3\u2070-\u2079]+$/;         // a bare number, or the same as a power of ten
        const TEXT_READ = /^(?:Euler|Heun|RK4|—|a map, one step at a time|a flow, through time|by the (size|sign) of the slope|it attracts|it repels|the slope alone does not decide|the hump, as a map|the hump, as a flow|the flip|cooling, as a flow|cooling, solved in steps|decay|decay, flipping sign at every step|neither decay nor grow|grow|grow, as the true values do|dy\/dt = −k y|dy\/dt = y|a computed population has died out by [\d.]+ months: the step did it, not the equations|the computed loop closes on itself: V stays within .+ of its starting value|the computed loop drifts (?:outward|inward) — V moves by .+ over the run\. The drawing spirals; the true orbit is a closed loop|the hump|the doubling map|its values stay between 0 and 1|its values run off to infinity|it settles|it is chaotic|it runs off to infinity|the exponent is too near zero to say|none within 80 steps|−∞)$/;
        (ctx && ctx.labReads11 || []).forEach(function (r) {
          if (seenIds[r[0]]) return;
          seenIds[r[0]] = 1;
          if (!new RegExp('\\bid="' + r[0] + '"').test(html11)) { bad.push('the lab writes a readout ' + r[0] + ' that the page does not have'); return; }
          const m = new RegExp('<span class="num[^"]*"[^>]*>\\s*<span id="' + r[0] + '"[^>]*>([^<]*)</span>(\\s*[^<]{0,2})').exec(html11);
          if (!m) return;                                    // a label, a slider's value or a unit word: no value slot of its own
          readouts++;
          if (/%/.test(m[2]) && /%/.test(r[1])) bad.push('the readout ' + r[0] + ' prints a second % sign: "' + r[1] + m[2].trim() + '"');
          const slot = /<span class="num[^>]*>\s*$/.exec(html11.slice(0, m.index));          // a value slot that prints its own unit
          if (slot && !/data-unitless/.test(slot[0]) && !BARE.test(r[1])) bad.push('the readout ' + r[0] + ' is written "' + r[1] + '": not a bare number (its unit is printed by the page)');
          if (slot && /data-unitless/.test(slot[0]) && r[0] !== 'lab-rule-rule' && !BARE.test(r[1]) && !TEXT_READ.test(r[1])) bad.push('the readout ' + r[0] + ' is written "' + r[1] + '": neither a number nor one of its known wordings');
        });
        const unitFollows = function (after, unit) {
          const have = String(after).split(/\s+/), want = String(unit).split(/\s+/);
          const same = function (a, b) { a = String(a).replace(/s$/, ''); b = String(b).replace(/s$/, ''); return a === b; };
          return want.every(function (w, i) { return have[i] !== undefined && same(have[i], w); });
        };
        const esc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
        probs11.forEach(function (row) {
          const p = row[2];
          [p.prompt, p.solution].forEach(function (t, i) {
            texts++;
            unitProblems(t).forEach(function (x) { bad.push('11/' + row[0] + ' seed ' + row[1] + ' ' + (i ? 'solution' : 'prompt') + ': ' + x); });
          });
          if (Array.isArray(p.outcomes)) return;
          graded++;
          const exp = expectedFor(p);
          if (!exp) return;
          if (p.unitless === true) return;
          if (typeof p.unit !== 'string' || !p.unit.trim()) { bad.push('11/' + row[0] + ' seed ' + row[1] + ': a quantity is asked for but the problem neither declares a unit nor is declared a pure number'); return; }
          const sol = plainText(p.solution);
          const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v), MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3))), MP.fmt(Number(exp.v.toPrecision(4)))].filter(Boolean).sort(function (a, b) { return b.length - a.length; });     // the longest first: 0.2621 also begins 0.262144
          const re = new RegExp('(^|[^0-9.])(?:' + needles.map(esc).join('|') + ')\\s*([^\\s,.;)=×÷+−^≈]+(?:\\s+[^\\s,.;)=×÷+−^≈]+){0,2})(?![\\w/²³°])', 'g');
          let found = false, m;
          while (!found && (m = re.exec(sol)) !== null) found = unitFollows(m[2], p.unit);
          // "=" stands only before the exact value; a rounded one follows "≈"
          const eq = p.kind === 'ds-euler-value' ? /× \(−?[\d.]+\)\^\d+ = (−?[\d.]*\d)/.exec(sol) : null;
          if (eq && Math.abs(Number(eq[1].replace('−', '-')) - p.answer) > 1e-9 * Math.abs(p.answer)) bad.push('11/' + row[0] + ' seed ' + row[1] + ': the solution prints "= ' + eq[1] + '" for ' + MP.fmt(p.answer));
          if (!found) bad.push('11/' + row[0] + ' seed ' + row[1] + ': the solution does not print the answer ' + MP.fmt(exp.v) + ' followed by its unit ("' + p.unit + '")');
        });
      }
      report('module 11 \u00B7 (units) every quantity prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded quantities, ' + readouts + ' lab readouts)',
        bad.length === 0,
        bad.length === 0
          ? 'every number on the page and in ' + texts + ' generated prompts and solutions carries a unit, is declared unitless, or sits inside a formula; every lab readout carries its unit in the static page and the script writes a bare number or one of its known wordings into each; every graded quantity declares its unit and its solution prints the answer with it, or is declared a pure number'
          : bad.slice(0, 3).join('; '));
    }
    /* ============================================================
       MODULE 11 — THE ELEVEN CORRECTIONS, ONE RULE EACH
       ============================================================ */
    const sentences11b = function (text) { return String(text).split(/(?<=[.!?])\s+/); };
    const eachGenerator = function (visit) {
      Object.keys(MP.registry).forEach(function (mid) {
        const m = MP.registry[mid];
        m.exercises.forEach(function (e) { visit(mid, e.id, e.gen); });
        (m.placementGens || []).forEach(function (g, i) { visit(mid, 'placement ' + (i + 1), g); });
      });
    };

    /* ---- (a) V is smallest at (1, 1), where it is 2 ---- */
    {
      const bad = MISSING11.slice(), at = vRef(1, 1);
      if (at !== 2) bad.push('reference: V(1, 1) is ' + at + ', not 2');
      if (ready11) {
        says11(bad, [['gives the smallest value of V at (1, 1) from the page’s own function', new RegExp('smallest at \\(1, 1\\), where it equals ' + MP.fmt(at, 4) + '\\b')]]);
        if (/smallest, zero/.test(mainText11)) bad.push('the page says the smallest value of V is zero');
        if (!withExpr(/^lvV\(1, 1\)$/)) bad.push('the page does not print V at (1, 1) from its own function');
      }
      report('module 11 \u00B7 (a) V is smallest at (1, 1), where it is 2, not zero', bad.length === 0,
        bad.length === 0 ? 'V(1, 1) = 1 \u2212 ln 1 + 1 \u2212 ln 1 = 2, printed on the page from lvV(1, 1); nothing calls it zero' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (b) what the prose says of each error agrees with the table ---- */
    {
      const bad = MISSING11.slice();
      let verbal = 0;
      if (ready11) {
        const names = { Euler: 'euler', Heun: 'heun', 'Runge–Kutta': 'rk4' }, size = { tenth: 0.1, hundredth: 0.01, thousandth: 1e-3, millionth: 1e-6, billionth: 1e-9 };
        const re = /(Euler|Heun|Runge–Kutta)[^.]{0,60}?\b(less|more) than (?:a |an )?(tenth|hundredth|thousandth|millionth|billionth)\b/gi;
        sentences11b(mainText11).forEach(function (sen) {
          let m; re.lastIndex = 0;
          while ((m = re.exec(sen)) !== null) {
            verbal++;
            const err = odeErrorRef(names[m[1]], 10), limit = size[m[3].toLowerCase()];
            if (m[2].toLowerCase() === 'less' ? !(err < limit) : !(err > limit)) bad.push('"' + sen.trim().slice(0, 120) + '": ' + m[1] + '’s error in ten steps is ' + MP.sci(err, 3) + ', which is not ' + m[2].toLowerCase() + ' than ' + m[3]);
          }
        });
        if (!verbal) bad.push('the page states the size of no error in words');
        if (!withExpr(/^odeError\(4, 10\) \* 10\^6$/)) bad.push('the page does not print Runge–Kutta’s ten-step error in millionths from the error itself');
        const said = Number((/Runge–Kutta by about ([\d.]+) millionths/.exec(mainText11) || [0, NaN])[1]);
        if (!(Math.abs(said - odeErrorRef('rk4', 10) * 1e6) <= 0.06)) bad.push('the page says "Runge–Kutta by about ' + said + ' millionths"; the error in ten steps is ' + MP.fmt(odeErrorRef('rk4', 10) * 1e6, 4) + ' millionths');
      }
      report('module 11 \u00B7 (b) what the prose says of each error agrees with the table (' + verbal + ' sizes stated in words)', bad.length === 0,
        bad.length === 0 ? 'Runge–Kutta’s error in ten steps is ' + MP.sci(odeErrorRef('rk4', 10), 3) + ' = ' + MP.fmt(odeErrorRef('rk4', 10) * 1e6, 3) + ' millionths, printed on the page from the error; every verbal size holds against the reference' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (c) a gap of a chaotic orbit doubles on average only ---- */
    {
      const bad = MISSING11.slice();
      const claim = /doubl\w* at (?:every|each) step/i;
      let lo = Infinity, hi = 0;
      { let x = 0.3; for (let k = 1; k <= 52; k++) { const g = Math.abs(4 * (1 - 2 * x)); lo = Math.min(lo, g); hi = Math.max(hi, g); x = 4 * x * (1 - x); } }
      if (!(lo < 0.3 && hi > 3.9)) bad.push('reference: the one-step factors along the r = 4 orbit from 0.3 run from ' + MP.fmt(lo, 3) + ' to ' + MP.fmt(hi, 3) + ', not from about 0.2 to almost 4');
      const judged = function (text, where) { sentences11b(text).forEach(function (sen) { if (claim.test(sen) && !/average/i.test(sen)) bad.push(where + ' says something doubles at every step without "on average": "' + sen.trim().slice(0, 110) + '"'); }); };
      let onPage = 0;
      if (ready11) { judged(mainText11, 'the page'); onPage = sentences11b(mainText11).filter(function (sen) { return claim.test(sen) && /on average/.test(sen); }).length; }
      (ctx && ctx.labLabels11 || []).forEach(function (row) { judged(row.split('::').slice(1).join(' '), 'a band drawn by the lab'); });
      probs11.forEach(function (r) { [r[2].prompt, r[2].solution].forEach(function (t, i) { judged(plain11(t), r[0] + ' seed ' + r[1] + ' ' + (i ? 'solution' : 'prompt')); }); });
      if (ready11 && onPage < 2) bad.push('the page says "doubles at every step on average" in ' + onPage + ' sentences; it says it of a gap in two places and must say it in both');
      if (ofKind11('ds-precision').some(function (r) { return !/doubles at every step on average/.test(plain11(r[2].prompt)); })) bad.push('a precision prompt does not say that the gap doubles at every step on average');
      report('module 11 \u00B7 (c) a gap doubles at every step on average only, on the page, in its lab and in its problems (one-step factors ' + MP.fmt(lo, 2) + ' to ' + MP.fmt(hi, 3) + ')', bad.length === 0,
        bad.length === 0 ? 'along the r = 4 orbit from 0.3 one step multiplies a gap by anything from ' + MP.fmt(lo, 2) + ' to ' + MP.fmt(hi, 3) + '; every sentence that says "doubles at every step" says "on average"' : bad.slice(0, 4).join(' | '));
    }

    /* ---- (d) every exponent a problem states was computed for the rule it names ---- */
    {
      const bad = MISSING11.slice();
      // the exponent of the rule a prompt names: ln c for x ← c x; for the hump, the exact average over a cycle it settles onto, else a long-run average
      const trueExp = function (family, q) {
        const tol4 = function (v) { return 0.505 * Math.pow(10, Math.floor(Math.log10(Math.abs(v)) - 3)); };   // half a unit of the fourth significant digit
        if (family === 'power') return { v: Math.log(q.c), tol: tol4(Math.log(q.c)), period: 0 };
        let x = 0.3; for (let k = 0; k < 20000; k++) x = q.r * x * (1 - x);
        const pts = []; let y = x, period = 0;
        for (let k = 0; k < 4000 && !period; k++) { y = q.r * y * (1 - y); const j = pts.findIndex(function (p) { return Math.abs(p - y) < 1e-10; }); if (j >= 0) period = pts.length - j; else pts.push(y); }
        if (period && period <= 256) { const cyc = pts.slice(pts.length - period); const v = cyc.reduce(function (a, p) { return a + Math.log(Math.abs(q.r * (1 - 2 * p))); }, 0) / period; return { v: v, tol: tol4(v), period: period }; }
        const v = lyapRef(q.r, 0.3, 10000, 2000000); return { v: v, tol: 0.505 * Math.pow(10, Math.floor(Math.log10(v)) - 1) + 0.002, period: 0 };   // two significant digits, and the spread of a finite average
      };
      const at4 = trueExp('hump', { r: 4 }), at32 = trueExp('hump', { r: 3.2 });
      if (!(Math.abs(at4.v - LN2) < 0.003 && at32.period === 2 && Math.abs(at32.v - Math.log(0.4)) < 1e-9)) bad.push('reference: the hump’s exponent is ' + MP.fmt(at4.v, 4) + ' at r = 4 (ln 2 = ' + MP.fmt(LN2, 4) + ') and ' + MP.fmt(at32.v, 4) + ' on the 2-cycle at r = 3.2 (ln 0.4 = ' + MP.fmt(Math.log(0.4), 4) + ')');
      ofKind11('ds-lyapunov-reading').forEach(function (r) {
        const q = r[2].params || {}, text = plain11(r[2].prompt);
        const printed = Number(String((/λ = (−?[\d.]+) per step/.exec(text) || [0, ''])[1]).replace(/\u2212/, '-'));
        const ref = trueExp(q.family, q);
        if (!(Math.abs(printed - ref.v) <= ref.tol + 1e-9)) bad.push('ds-lyapunov-reading seed ' + r[1] + ': the prompt prints λ = ' + printed + ' for ' + (q.family === 'power' ? 'x ← ' + q.c + ' x, whose exponent is ln ' + q.c + ' = ' + MP.fmt(ref.v, 4) : 'the hump at r = ' + q.r + ', whose exponent is ' + MP.fmt(ref.v, 4) + ' (' + (ref.period ? 'a cycle of period ' + ref.period : 'a chaotic orbit') + ')'));
        if (q.family === 'hump' && q.lambda > LN2 + 1e-9) bad.push('ds-lyapunov-reading seed ' + r[1] + ': the hump is given an exponent above ln 2, which a bounded orbit of it never has');
      });
      if (ofKind11('ds-lyapunov-reading').length < 150) bad.push('only ' + ofKind11('ds-lyapunov-reading').length + ' reading problems were read');
      report('module 11 \u00B7 (d) every exponent a problem states is the exponent of the rule it names (' + ofKind11('ds-lyapunov-reading').length + ' reading problems)', bad.length === 0,
        bad.length === 0 ? 'x ← c x carries ln c; the hump carries ' + MP.fmt(trueExp('hump', { r: 2.8 }).v, 4) + ' at r = 2.8, ' + MP.fmt(at32.v, 4) + ' at 3.2, ' + MP.fmt(trueExp('hump', { r: 3.5 }).v, 4) + ' at 3.5, ' + MP.fmt(trueExp('hump', { r: 3.83 }).v, 4) + ' at 3.83, ' + MP.fmt(trueExp('hump', { r: 3.6 }).v, 4) + ' at 3.6 and ln 2 at 4; nothing above ln 2' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (e) the three choices are three fates: an orbit that settles is not chaotic too ---- */
    {
      const bad = MISSING11.slice();
      const want = ['it settles', 'it is chaotic', 'it runs off to infinity'], rows = ofKind11('ds-lyapunov-reading');
      rows.forEach(function (r) {
        if (JSON.stringify(r[2].outcomes) !== JSON.stringify(want)) bad.push('ds-lyapunov-reading seed ' + r[1] + ' offers ' + JSON.stringify(r[2].outcomes) + ' instead of ' + JSON.stringify(want));
        if (/it is not chaotic/i.test(plain11(r[2].prompt + ' ' + r[2].solution))) bad.push('ds-lyapunov-reading seed ' + r[1] + ' offers or prints "it is not chaotic", which a settling orbit is too');
      });
      if (ready11 && /it is not chaotic/i.test(mainText11)) bad.push('the page prints "it is not chaotic" as a verdict or a choice');
      (ctx && ctx.labReads11 || []).forEach(function (x) { if (/it is not chaotic/i.test(String(x[1]))) bad.push('the lab prints "it is not chaotic" into ' + x[0]); });
      const seen = {}; rows.forEach(function (r) { seen[r[2].outcome] = (seen[r[2].outcome] || 0) + 1; });
      if (want.some(function (w) { return !seen[w]; })) bad.push('a choice never comes up: ' + JSON.stringify(seen));
      report('module 11 \u00B7 (e) a drill offers three fates of their own: settles, chaotic, runs off to infinity (' + rows.length + ' problems, ' + (ctx && ctx.labReads11 || []).length + ' lab readings)', bad.length === 0,
        bad.length === 0 ? 'every prompt offers "it settles", "it is chaotic" and "it runs off to infinity"; all three come up (' + want.map(function (w) { return (seen[w] || 0) + ' ' + w; }).join(', ') + '); neither page nor lab nor problems say "it is not chaotic"' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (f) a rate per U goes with a step measured in U: in every problem of every module ---- */
    {
      const bad = [];
      const TIME = 'seconds?|minutes?|hours?|days?|weeks?|months?|years?';
      const RATE = new RegExp('\\bper (' + TIME + ')\\b', 'i'), SPAN = new RegExp('(\\d[\\d.,]*|a|an|one|two|three|four|five|six|seven|eight|nine|ten|half)\\s+(' + TIME + ')\\b', 'gi');
      const STEP = /\bsteps? of\b|\bstep h\b|\ba step of\b|\beach step\b|\bper step\b/i;
      const sing = function (u) { return u.toLowerCase().replace(/s$/, ''); };
      let prompts = 0, withStep = 0;
      eachGenerator(function (mid, label, g) {
        for (let s = 1; s <= 200; s++) {
          const p = g(MP.rng(s)); if (!p) continue;
          prompts++;
          const text = stripTags(p.prompt), rate = RATE.exec(text);
          if (!rate || !STEP.test(text)) continue;
          withStep++;
          let m; SPAN.lastIndex = 0;
          while ((m = SPAN.exec(text)) !== null) {
            if (/per\s*$/i.test(text.slice(Math.max(0, m.index - 5), m.index))) continue;     // the rate's own unit
            if (sing(m[2]) !== sing(rate[1])) { bad.push(mid + '/' + label + ' seed ' + s + ': a rate per ' + rate[1] + ' with a length of time in ' + m[2] + ': "' + text.replace(/\s+/g, ' ').slice(0, 120) + '"'); break; }
          }
        }
      });
      report('units \u00B7 (f) a rate per U is paired only with steps measured in U (' + withStep + ' problems with a rate and a step, ' + prompts + ' prompts swept, every module)', bad.length === 0,
        bad.length === 0 ? 'in every problem that gives a rate per a unit of time and takes steps, the steps are measured in that unit' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (g) doubling describes a gap only while it is small ---- */
    {
      const bad = MISSING11.slice(), rows = ofKind11('ds-precision');
      const sizes = rows.filter(function (r) { return r[2].params.family === 'size'; }).map(function (r) { return r[2].answer; });
      if (sizes.some(function (v) { return v > 0.1 || v < 0.004; })) bad.push('a gap asked for lies outside 0.004 to 0.1: from ' + Math.min.apply(null, sizes).toExponential(2) + ' to ' + Math.max.apply(null, sizes));
      if (rows.some(function (r) { return r[2].params.family === 'steps' && r[2].params.target !== 0.01 && r[2].params.target !== 0.1; })) bad.push('a target gap other than 0.01 or 0.1 is offered');
      if (new Set(rows.map(function (r) { return r[2].params.e0; })).size < 8) bad.push('too few starting gaps to give the drill variety');
      // the reference: a gap of half the range does not double in one step from 0.3, and a gap as wide as the range is off the dial altogether
      const factor = function (g) { return Math.abs(4 * (0.3 + g) * (0.7 - g) - 4 * 0.3 * 0.7) / g; };
      if (!(Math.abs(factor(0.01) - 1.6) < 0.05 && factor(0.5) < 0.5 && 0.3 + 1 > 1)) bad.push('reference: from 0.3 at r = 4 a gap of 0.01 grows by ' + MP.fmt(factor(0.01), 3) + ' and a gap of 0.5 by ' + MP.fmt(factor(0.5), 3) + ' in one step');
      rows.forEach(function (r) {
        const sol = plain11(r[2].solution);
        if (/too small for the computer to/i.test(sol)) bad.push('ds-precision seed ' + r[1] + ': says an error is too small for the computer to write down');
        if (r[2].params.family === 'size' && (!/computer can store by itself/.test(sol) || !/Between 0\.5 and 1 it stores numbers in steps of about 1\.1 × 10⁻¹⁶, so rounding alone starts a gap of about that size/.test(sol) || Math.abs(Math.pow(2, -53) / 1.1e-16 - 1) > 0.02)) bad.push('ds-precision seed ' + r[1] + ': the solution does not say that a computer can store such a difference, and how finely it stores numbers just below 1');
        if (/cannot do is keep/.test(sol)) bad.push('ds-precision seed ' + r[1] + ': says a computer cannot keep a gap this small between numbers near 1, which it can from 1.1 × 10⁻¹⁶ up');
      });
      report('module 11 \u00B7 (g) a gap is asked for only while doubling describes it: at most 0.1 (' + sizes.length + ' gaps asked for, ' + new Set(rows.map(function (r) { return r[2].params.e0; })).size + ' starting gaps)', bad.length === 0,
        bad.length === 0 ? 'gaps asked for run from ' + Math.min.apply(null, sizes).toExponential(2) + ' to ' + MP.fmt(Math.max.apply(null, sizes), 3) + '; targets are 0.01 and 0.1 only; every solution says a computer can store a tiny difference by itself, and that rounding near 1 starts a gap of about 1.1 × 10⁻¹⁶' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (h) a quantity that follows dy/dt = −k y only decays, at a rate proportional to what is left ---- */
    {
      const bad = MISSING11.slice();
      const WRONG = /\bsteady rate\b|\bconstant rate\b|\bsways?\b|\boscillat\w*|\bsprings?\b|\bbounces?\b|\bpendulum\b|\bvibrat\w*|\bswing/i;
      let read = 0;
      ['ds-euler-limit', 'ds-euler-value'].forEach(function (k) {
        ofKind11(k).forEach(function (r) {
          const text = plain11(r[2].prompt);
          if (!/−k y/.test(text)) return;
          read++;
          if (WRONG.test(text)) bad.push(k + ' seed ' + r[1] + ': a setting that changes sign, or that runs at a steady rate, is given for dy/dt = −k y: "' + text.slice(0, 110) + '"');
          if (/medicine|drug|medic/i.test(text) && !/proportional to the amount/.test(text)) bad.push(k + ' seed ' + r[1] + ': a medicine is said to leave the blood in any way but in proportion to the amount');
        });
      });
      // the reference: e^(−kt) keeps its sign, and its rate is −k times what is left
      { const y = function (t) { return Math.exp(-10 * t); }; let keeps = true; for (let t = 0; t <= 5; t += 0.01) { const h = 1e-5; if (!((y(t) > 0) && Math.abs((y(t + h) - y(t - h)) / (2 * h) + 10 * y(t)) < 1e-7 * y(t))) keeps = false; } if (!keeps) bad.push('reference: e^(−10 t) does not keep its sign, or its rate is not −10 times itself'); }
      if (ready11) sentences11b(mainText11).forEach(function (sen) { if (/−k y/.test(sen) && WRONG.test(sen)) bad.push('a sentence of the page gives a setting that changes sign for dy/dt = −k y: "' + sen.trim().slice(0, 110) + '"'); });
      if (read < 200) bad.push('only ' + read + ' decay problems were read');
      report('module 11 \u00B7 (h) dy/dt = −k y is described as a decay in proportion to what is left (' + read + ' problems)', bad.length === 0,
        bad.length === 0 ? 'no decay problem or sentence gives a sway, an oscillation or a steady rate for dy/dt = −k y, and a medicine leaves in proportion to the amount' : bad.slice(0, 3).join(' | '));
    }

    /* ---- (i) no symbol is set down twice in a row, in any generated text or on any page ---- */
    {
      const bad = [];
      const twice = /([≈=<>≤≥→%])\s*\1/;
      let texts = 0;
      eachGenerator(function (mid, label, g) {
        for (let s = 1; s <= 200; s++) {
          const p = g(MP.rng(s)); if (!p) continue;
          [p.prompt, p.solution].forEach(function (t, i) {
            texts++;
            const m = twice.exec(plainText(t));
            if (m) bad.push(mid + '/' + label + ' seed ' + s + ' ' + (i ? 'solution' : 'prompt') + ' sets down "' + m[1] + '" twice in a row: "' + plainText(t).slice(Math.max(0, m.index - 30), m.index + 20).replace(/\s+/g, ' ') + '"');
          });
        }
      });
      const pages = (ctx && ctx.htmlFiles) || [];
      pages.forEach(function (f) {
        const m = twice.exec(plainText(String(f.content).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<span\b[^>]*\bdata-calc="[^"]*"[^>]*>[\s\S]*?<\/span>/g, ' 0 ')));
        if (m) bad.push(f.rel + ' sets down "' + m[1] + '" twice in a row');
      });
      report('repeats \u00B7 (i) no symbol is set down twice in a row (' + texts + ' generated texts, ' + pages.length + ' pages, every module)', bad.length === 0,
        bad.length === 0 ? 'no "≈ ≈", "= =", "→ →" or the like anywhere' : bad.slice(0, 4).join(' | '));
    }

    /* ---- (j) graders read negations and hyphens ---- */
    {
      const bad = [];
      const genOf = function (id) { const it = mod11 && mod11.exercises.find(function (e) { return e.id === id; }); return it ? it.gen : null; };
      const at = function (id, outcome) { const g = genOf(id); if (!g) return null; for (let s = 1; s <= 400; s++) { const p = g(MP.rng(s)); if (p && p.outcome === outcome) return p; } return null; };
      // [drill, the graded answer, typed text, whether it must be accepted]
      const probes = [
        ['ds-verdict', 'it attracts', 'not stable', false], ['ds-verdict', 'it attracts', 'it does not attract', false], ['ds-verdict', 'it attracts', 'it is not attracting', false], ['ds-verdict', 'it attracts', 'stable', true], ['ds-verdict', 'it attracts', 'not unstable', true], ['ds-verdict', 'it attracts', 'it does not repel', true],
        ['ds-verdict', 'it repels', 'not stable', true], ['ds-verdict', 'it repels', 'it does not attract', true], ['ds-verdict', 'it repels', 'unstable', true], ['ds-verdict', 'it repels', 'not unstable', false], ['ds-verdict', 'it repels', 'it does not repel', false],
        ['ds-verdict', 'the slope alone does not decide', 'not stable', false], ['ds-verdict', 'the slope alone does not decide', 'it does not attract', false], ['ds-verdict', 'the slope alone does not decide', 'neither attracts nor repels', true], ['ds-verdict', 'the slope alone does not decide', 'cannot tell', true],
        ['ds-lyapunov-reading', 'it settles', 'it does not settle', false], ['ds-lyapunov-reading', 'it settles', 'never settles', false], ['ds-lyapunov-reading', 'it settles', 'aperiodic', false], ['ds-lyapunov-reading', 'it settles', 'it settles', true],
        ['ds-lyapunov-reading', 'it is chaotic', 'it does not settle', false], ['ds-lyapunov-reading', 'it is chaotic', 'never settles', false], ['ds-lyapunov-reading', 'it is chaotic', 'aperiodic', true], ['ds-lyapunov-reading', 'it is chaotic', 'not chaotic', false], ['ds-lyapunov-reading', 'it is chaotic', 'it is chaotic', true],
        ['ds-lyapunov-reading', 'it runs off to infinity', 'it does not settle', false], ['ds-lyapunov-reading', 'it runs off to infinity', 'not chaotic', false], ['ds-lyapunov-reading', 'it runs off to infinity', 'it runs off to infinity', true], ['ds-lyapunov-reading', 'it runs off to infinity', 'runs away', true],
        ['ds-method-order', 'Euler', 'first-order', true], ['ds-method-order', 'Euler', 'first order', true], ['ds-method-order', 'Euler', 'second-order', false], ['ds-method-order', 'Euler', 'not Euler', false],
        ['ds-method-order', 'Heun', 'second-order', true], ['ds-method-order', 'Heun', 'second–order', true], ['ds-method-order', 'Heun', 'improved Euler', true], ['ds-method-order', 'Heun', 'first-order', false],
        ['ds-method-order', 'RK4', 'fourth-order', true], ['ds-method-order', 'RK4', 'fourth-order Runge–Kutta', true], ['ds-method-order', 'RK4', 'second-order', false]
      ];
      let done = 0;
      probes.forEach(function (q) {
        const p = at(q[0], q[1]);
        if (!p) { bad.push('no ' + q[0] + ' problem graded "' + q[1] + '" was found in 400 seeds'); return; }
        const got = !!p.check(null, q[2]);
        done++;
        if (got !== q[3]) bad.push(q[0] + ': "' + q[2] + '" for "' + q[1] + '" is ' + (got ? 'accepted' : 'rejected') + ', and must be ' + (q[3] ? 'accepted' : 'rejected'));
      });
      // module 12: the site's own words and symbols are read, and a longer number is not the shorter one at its start
      const mod12j = MP.registry['12'];
      if (mod12j) [
        ['lc-period', 'period 1', 'period 16', false], ['lc-period', 'period 1', 'period 12', false], ['lc-period', 'period 2', 'period 24', false], ['lc-period', 'period 2', 'a thirty-two-cycle', false], ['lc-period', 'period 2', '32-cycle', false],
        ['lc-period', 'period 1', 'one', true], ['lc-period', 'period 2', 'Two', true], ['lc-period', 'period 2', 'a two-cycle', true], ['lc-period', 'period 4', '4', true], ['lc-period', 'period 4', 'one cycle of period 4', true], ['lc-period', 'period 8', 'period 8.', true], ['lc-period', 'period 8', 'two-cycle', false],
        ['lc-exponent-sign', 'zero', '0', true], ['lc-exponent-sign', 'zero', 'it is 0.5', false], ['lc-exponent-sign', 'zero', '< 0', false], ['lc-exponent-sign', 'zero', '\u03BB <= 0', false], ['lc-exponent-sign', 'zero', '\u03BB != 0', false],
        ['lc-exponent-sign', 'negative', '\u03BB<0', true], ['lc-exponent-sign', 'negative', 'negative infinity', false], ['lc-exponent-sign', 'negative', '\u2212\u221E', false],
        ['lc-exponent-sign', 'minus infinity', '-\u221E', true], ['lc-exponent-sign', 'minus infinity', '\u2212 \u221E', true], ['lc-exponent-sign', 'minus infinity', '-infinity', true], ['lc-exponent-sign', 'minus infinity', 'negative', false], ['lc-exponent-sign', 'minus infinity', 'infinity', false],
        ['lc-exponent-sign', 'positive', '> 0', true], ['lc-exponent-sign', 'positive', 'not above 0', false]
      ].forEach(function (q) {
        const g = mod12j.exercises.find(function (e) { return e.id === q[0]; }).gen;
        for (let s = 1; s <= 400; s++) {
          const p = g(MP.rng(s));
          if (!p || p.outcome !== q[1]) continue;
          done++;
          if (!!p.check(null, q[2]) !== q[3]) bad.push(q[0] + ': "' + q[2] + '" for "' + q[1] + '" is ' + (q[3] ? 'rejected' : 'accepted'));
          return;
        }
        bad.push('no ' + q[0] + ' problem graded "' + q[1] + '" was found in 400 seeds');
      });
      // and in general: in every outcome drill of modules 09 to 11, a listed phrase with a negation put in front of it is not graded as that phrase
      const table = Object.assign({}, DRILLS09, DRILLS10, DRILLS11, DRILLS12, DRILLS13, DRILLS14);
      let negated = 0;
      Object.keys(table).forEach(function (kind) {
        const mod = Object.keys(MP.registry).map(function (mid) { return MP.registry[mid]; }).find(function (m) { return m.exercises.some(function (e) { return e.id === kind; }); });
        if (!mod) return;
        table[kind].phrases.forEach(function (pair) {
          pair[1].forEach(function (ph) {
            for (let s = 1; s <= 200; s++) {
              const p = mod.exercises.find(function (e) { return e.id === kind; }).gen(MP.rng(s));
              if (!p || !p.check || p.outcome !== pair[0]) continue;
              negated++;
              if (p.check(null, 'not ' + ph)) bad.push(kind + ' seed ' + s + ': "not ' + ph + '" is graded as "' + pair[0] + '"');
              break;
            }
          });
        });
      });
      // and in every drill of every module: an option's own words with "not" in front are never graded as that option; with two
      // options offered they name the other one; with three, negating two names the third
      let options = 0, drills = 0;
      const NEGWORD = /\b(?:not|never|no|n't|without|neither|nor)\b/i;
      Object.keys(MP.registry).forEach(function (mid) {
        MP.registry[mid].exercises.forEach(function (ex) {
          for (let s = 1; s <= 300; s++) {
            const first = ex.gen(MP.rng(s));
            if (!first || !first.check || !Array.isArray(first.outcomes) || first.outcomes.length < 2) continue;
            drills++;
            const outcomes = first.outcomes, graded = {};
            for (let k = 1; k <= 400 && outcomes.some(function (o) { return !graded[o]; }); k++) { const p = ex.gen(MP.rng(k)), own = p && (p.outcome !== undefined ? p.outcome : p.fate); if (own && !graded[own]) graded[own] = p; }
            // the words of an option up to its first clause break ("round-off error" of "round-off error — nearly equal …")
            const head = function (o) { return o.split(/[,.;:\u2014]|\b(?:but|instead|rather|yet|although|though|however)\b/i)[0].trim(); };
            const plain = outcomes.filter(function (o) { return !NEGWORD.test(o) && graded[o] && graded[o].check(null, head(o)); });
            outcomes.forEach(function (o) {
              if (!graded[o]) { bad.push(ex.id + ': no problem graded "' + o + '" in 400 seeds'); return; }
              options++;
              if (!graded[o].check(null, o)) bad.push(ex.id + ': the option "' + o + '" is rejected in its own words');
              if (plain.indexOf(o) < 0) return;
              options++;
              if (graded[o].check(null, 'not ' + head(o))) bad.push(ex.id + ': "not ' + head(o) + '" is graded as "' + o + '"');
              if (outcomes.length === 2) {
                const other = outcomes.filter(function (x) { return x !== o; })[0];
                if (graded[other] && !graded[other].check(null, 'not ' + head(o))) bad.push(ex.id + ': "not ' + head(o) + '" does not name "' + other + '"');
              }
            });
            if (outcomes.length === 3 && plain.length === 3) {
              options++;
              [[0, 1, 2], [1, 0, 2], [2, 0, 1]].forEach(function (t) {
                const text = 'not ' + outcomes[t[1]] + ' or ' + outcomes[t[2]];
                if (!graded[outcomes[t[0]]].check(null, text)) bad.push(ex.id + ': "' + text + '" does not name "' + outcomes[t[0]] + '"');
              });
            }
            break;
          }
        });
      });
      if (drills < 12) bad.push('only ' + drills + ' drills were found');
      report('module 11 \u00B7 (j) graders read negations and hyphens (' + done + ' typed strings on three drills; ' + negated + ' negated phrases in every drill of modules 09 to 11; ' + options + ' negated options in ' + drills + ' drills of every module)', bad.length === 0,
        bad.length === 0 ? '"not stable", "it does not attract", "it does not settle", "never settles" and "aperiodic" are graded as what they say, and "first-order", "second-order" and "fourth-order" name their methods' : bad.slice(0, 4).join(' | '));
    }

    /* ---- (k) Heun’s step limit is Euler’s: the longer leash is Runge–Kutta’s alone ---- */
    {
      const bad = MISSING11.slice();
      const limits = { euler: methodLimitRef('euler'), heun: methodLimitRef('heun'), rk4: methodLimitRef('rk4') };
      if (!(Math.abs(limits.heun - limits.euler) < 1e-6 && limits.rk4 > limits.heun + 0.5)) bad.push('reference: the step limits are ' + JSON.stringify(limits) + ' — Heun’s is not Euler’s');
      if (ready11) {
        let leashes = 0;
        sentences11b(readText11).forEach(function (sen) {
          if (!/leash/.test(sen)) return;
          leashes++;
          if (!/Runge–Kutta/.test(sen)) bad.push('a sentence gives a longer leash without naming Runge–Kutta: "' + sen.trim().slice(0, 120) + '"');
          if (/Heun/.test(sen) && !/Heun[^.;]*leash is Euler/.test(sen)) bad.push('a sentence gives Heun a longer leash: "' + sen.trim().slice(0, 120) + '"');
          if (/sharper method buys accuracy, and a somewhat longer leash/i.test(sen)) bad.push('the longer leash is given to every sharper method: "' + sen.trim().slice(0, 120) + '"');
        });
        if (leashes < 1) bad.push('the step-limit box no longer speaks of a leash on the step');
        const box = sim ? sim.methodLimit(2) : NaN, box1 = sim ? sim.methodLimit(1) : NaN;
        if (!(Math.abs(box - box1) < 1e-6)) bad.push('the page’s own functions give Heun the step limit ' + box + ' and Euler ' + box1);
      }
      report('module 11 \u00B7 (k) the longer leash on the step is Runge–Kutta’s alone (Euler ' + MP.fmt(limits.euler, 4) + ', Heun ' + MP.fmt(limits.heun, 4) + ', Runge–Kutta ' + MP.fmt(limits.rk4, 4) + ')', bad.length === 0,
        bad.length === 0 ? 'Heun’s limit is Euler’s 2 to six decimals; the page says that Heun buys the accuracy alone and gives the longer leash to Runge–Kutta only' : bad.slice(0, 3).join(' | '));
    }
  }

  /* ---- 09 (7) over what window the square and the S-curve look alike, as their own numbers give it ----
          The page once said that all three rises looked alike over their first few days, and then that they
          never looked alike. Neither is what the numbers show: on a linear scale the square and the S-curve
          keep close for a while, the doubling culture never joins them, and the square and the S-curve part
          when the S-curve flattens. The window the page states is measured here from the three formulas. ---- */
  {
    const bad = [];
    const page = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '09-rates.html'; }) || null;
    const culture = function (t) { return Math.pow(4, t); }, square = function (t) { return t * t; }, scurve = function (t) { return 64 / (1 + 63 * Math.pow(2, -t)); };
    const gap = function (t) { return 100 * Math.abs(square(t) - scurve(t)) / Math.min(square(t), scurve(t)); };
    let worst = 0, before = 0, after = 0, bound = NaN, from = NaN, to = NaN;
    if (!page) bad.push('09-rates.html is missing');
    else {
      const text = plainText(page.content.replace(/&amp;/g, '&'));
      const m = /stay within ([\d.]+)% of each other from t = ([\d.]+) days to t = ([\d.]+) days/.exec(text);
      if (!m) bad.push('09-rates.html no longer says over what window, and within what, the square and the S-curve look alike');
      else {
        bound = Number(m[1]); from = Number(m[2]); to = Number(m[3]);
        for (let k = 0; k <= 20000; k++) worst = Math.max(worst, gap(from + (to - from) * k / 20000));
        before = gap(from - 1); after = gap(to + 1);
        if (!(worst <= bound)) bad.push('from day ' + from + ' to day ' + to + ' the square and the S-curve come as far apart as ' + worst.toFixed(1) + '%, more than the ' + bound + '% the page allows');
        if (!(bound - worst < 10)) bad.push('the page allows ' + bound + '% where the widest gap is ' + worst.toFixed(1) + '%: too loose to say anything');
        if (!(before > bound && after > bound)) bad.push('that is not the window: a day before it the gap is ' + before.toFixed(1) + '% and a day after it ' + after.toFixed(1) + '%, against an allowance of ' + bound + '%');
        const said = /data-calc="\(3\^2\/\(64\/\(1 \+ 63\*2\^\(-3\)\)\) - 1\)\*100" data-calc-digits="3"/.test(page.content);
        if (!said) bad.push('the page no longer prints how far apart the square and the S-curve are on day 3');
        else if (!(Math.abs(100 * (square(3) / scurve(3) - 1) - gap(3)) < 1e-9 && gap(3) <= bound)) bad.push('the page\u2019s day-3 figure does not agree with the window it states');
        const cultureRatio = function (t) { return culture(t) / scurve(t); };
        if (!(cultureRatio(1) >= 2 && cultureRatio(2) >= 4 && cultureRatio(3) >= 8)) bad.push('the culture is not set apart from the other two by day 1 as the page says');
      }
      if (/never looked alike/i.test(text)) bad.push('09-rates.html still says the three rises never looked alike');
      if (/all three looked alike/i.test(text)) bad.push('09-rates.html still says all three looked alike');
    }
    report('module 09 · (7) over what window the square and the S-curve look alike' + (isNaN(bound) ? '' : ' (within ' + bound + '% from day ' + from + ' to day ' + to + ')'),
      bad.length === 0,
      bad.length === 0
        ? 'the widest gap between the square and the S-curve from day ' + from + ' to day ' + to + ' is ' + worst.toFixed(1) + '% (' + gap(from).toFixed(1) + '% at the start, ' + gap(to).toFixed(1) + '% at the end); a day before the window it is ' + before.toFixed(0) + '% and a day after it ' + after.toFixed(0) + '%; the culture is ' + MP.fmt(culture(1) / scurve(1), 3) + ' times the S-curve on day 1 and ' + MP.fmt(culture(3) / scurve(3), 3) + ' times on day 3; neither "all three looked alike" nor "never looked alike" is printed'
        : bad.slice(0, 3).join('; '));
  }

  /* ============================================================
     MODULE 12 — THE LOGISTIC MAP & CHAOS
     Nine rules, one for each trap named at the module's commission, then the units rule and the rule for the promises
     other modules made. Every reference is REF12's, above the answer cases: the cascade by bisection on the critical orbit
     and on the multiplier of a cycle whose points are found by scanning for sign changes; Feigenbaum's constant in 200-bit
     fixed point; cycles read off a long orbit from a start the page does not use; shares by integrating the invariant
     density; the computer's doubling map by decomposing the stored double into whole numbers. Each computed span of the
     page is evaluated again with those references in place of the module's functions, and every table cell is recomputed
     for the key its row prints.
     ============================================================ */
  {
    const page12 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '12-chaos.html'; }) || null;
    const page05 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '05-iteration.html'; }) || null;
    const mod12 = MP.registry['12'] || null;
    const sim = mod12 && mod12.sim || null;
    const ready12 = !!(page12 && sim);
    const html12 = page12 ? page12.content : '';
    const tidy = function (s) {
      return plainText(String(s).replace(/&ensp;|&emsp;|&nbsp;/g, ' ').replace(/&amp;/g, '&')).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&[a-zA-Z]+;/g, ' ').replace(/\s+([,.;:)!?])/g, function (all, c) { return c; });
    };
    const mainOf12 = /<main\b[\s\S]*<\/main>/.exec(html12);
    const mainHtml12 = mainOf12 ? mainOf12[0] : html12;
    // the page as a reader sees it: every computed span filled with what the page's own functions give it
    const fill12 = function (html) {
      return String(html).replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>[\s\S]*?<\/span>/g, function (all, expr) {
        let v;
        try { v = MP.evalCalc(expr); } catch (e) { v = '?'; }
        return ' ' + (typeof v === 'number' ? MP.fmt(v, Number((/data-calc-digits="(\d+)"/.exec(all) || [0, 6])[1])) : String(v)) + ' ';
      });
    };
    const mainText12 = tidy(fill12(mainHtml12));
    // what the page says it says in the Read section, where the claims are argued: a caption in the playground does not stand in for them
    const readOf12 = /<section\b[^>]*\bid="read"[^>]*>[\s\S]*?(?=<section\b[^>]*\bid="play")/.exec(html12);
    const readText12 = readOf12 ? tidy(fill12(readOf12[0])) : mainText12;
    const MISSING12 = page12 ? [] : ['12-chaos.html is missing'];
    if (!sim) MISSING12.push('module 12 is not registered with its simulations');
    const says12 = function (bad, list) { list.forEach(function (p) { if (ready12 && !p[1].test(readText12)) bad.push('the Read section does not say it: ' + p[0]); }); };
    const sentences12 = function (text) { return String(text).split(/(?<=[.!?])\s+(?!\d)/); };
    const plain12 = function (h) { return tidy(String(h)); };

    /* ---- the reference, once ---- */
    const C = REF12.cascadeRef(), BIG = REF12.pileUp(), W = REF12.windows(), S = REF12.sineRef();
    const DELTA = 4.6692016091029906718532, LIMIT = 3.5699456718709449018420, LN2 = ln2Indep();
    const ratios = [1, 2, 3, 4].map(function (k) { return (C.r[k] - C.r[k - 1]) / (C.r[k + 1] - C.r[k]); });
    const sineRatios = [1, 2, 3, 4, 5, 6].map(function (k) { return (S.R[k] - S.R[k - 1]) / (S.R[k + 1] - S.R[k]); });
    const sinePile = S.R[7] + (S.R[7] - S.R[6]) / (sineRatios[5] - 1);
    const RUNS = {};
    const runAt = function (r) { if (!(r in RUNS)) RUNS[r] = REF12.lyapunov(r, 0.731, 10000, 20000000); return RUNS[r]; };
    const BANDS = REF12.bands(3.6, 20000, 1000);
    const doubComp = function (x0, k) { let x = Number(x0); for (let i = 0; i < Math.round(k); i++) x = 2 * x - Math.floor(2 * x); return x; };
    const FN12 = {
      doubling: function (k) { return C.r[Math.round(k) - 1]; },
      superstableR: function (k) { return C.R[Math.round(k)]; },
      gapRatio: function (k) { return ratios[Math.round(k) - 1]; },
      pileUp: function () { return BIG.limit; },
      feigenbaum: function () { return BIG.delta; },
      sineR: function (k) { return S.R[Math.round(k)]; },
      sineRatio: function (k) { return sineRatios[Math.round(k) - 1]; },
      sinePileUp: function () { return sinePile; },
      windowOpen: function (p) { return W[Math.round(p)].open; },
      windowSuper: function (p) { return W[Math.round(p)].super; },
      windowClose: function (p) { return W[Math.round(p)].close; },
      exponent: function (r) { r = Number(r); return r === 4 ? LN2 : runAt(r); },
      exponentCycle: function (r) { const c = REF12.cycle(Number(r)); return c ? c.lambda : NaN; },
      cyclePoint: function (r, w) { const c = REF12.cycle(Number(r)); return c ? c.pts[Math.round(w) % c.period] : NaN; },
      periodAt: function (r) { const c = REF12.cycle(Number(r)); return c ? c.period : 0; },
      gapAtThree: function (k) { return REF12.gapAt(3, 0.3, Math.round(k)); },
      sensStep: function (g) { return REF12.spreadStep(4, 0.3, Number(g), 0.1, 200); },
      stepsPerTen: function (l) { return lnIndep(10) / Number(l); },
      shareBelow: function (x) { return REF12.share(Number(x)); },
      shareOutside: function (a) { return 2 * REF12.share(Number(a)); },
      shareBetween: function (a, b) { return REF12.share(Number(b)) - REF12.share(Number(a)); },
      shareSim: function (a, b) { return REF12.shareCount(4, Number(a), Number(b), 2000000, 1000); },
      bandLow: function () { return BANDS.low; },
      bandHigh: function () { return BANDS.high; },
      bandGapLow: function () { return BANDS.gapLow; },
      bandGapHigh: function () { return BANDS.gapHigh; },
      doubleZero: function (x0) { return REF12.doubleZero(Number(x0)); },
      doubleValue: doubComp,
      trueDouble: function (num, den, k) { return REF12.trueDouble(Math.round(num), Math.round(den), Math.round(k)); },
      binaryOf: function (num, den, count) { return '0.' + REF12.binary(Math.round(num), Math.round(den), Math.round(count)); },
      exitAt: function (r) { return REF12.exit(Number(r), 0.3, 300); },
      exitValue: function (r, k) { let x = 0.3; for (let i = 0; i < Math.round(k); i++) x = REF12.hump(Number(r), x); return x; }
    };
    // how far a page value may lie from its reference: most are the same double arithmetic; a long run or a count is statistical
    const TOL12 = { exponent: 0.004, shareSim: 0.002, bandLow: 0.002, bandHigh: 0.002, bandGapLow: 0.002, bandGapHigh: 0.002, pileUp: 1e-7, feigenbaum: 1e-7, windowOpen: 1e-8, windowSuper: 1e-8, windowClose: 1e-8, sinePileUp: 1e-8 };
    const tol12 = function (expr) {
      let tol = 1e-9, m;
      const re = /([A-Za-z_]+)\(/g;
      while ((m = re.exec(expr)) !== null) if (TOL12[m[1]] !== undefined && TOL12[m[1]] > tol) tol = TOL12[m[1]];
      return tol;
    };
    // the page's own expression, evaluated with the reference's functions in place of the module's
    const refEval12 = function (expr) {
      const saved = {};
      Object.keys(FN12).forEach(function (k) { saved[k] = MP.calcFns[k]; MP.calcFns[k] = FN12[k]; });
      let v;
      try { v = MP.evalCalc(expr); } catch (e) { v = NaN; } finally { Object.keys(FN12).forEach(function (k) { MP.calcFns[k] = saved[k]; }); }
      return v;
    };

    /* ---- every computed span, with its trap ---- */
    const RULE12 = [[/^sensStep|^stepsPerTen/, 6], [/^gapAtThree/, 5], [/^binaryOf|^trueDouble|^doubleZero/, 8], [/^exitAt/, 9], [/^window/, 3], [/^exponentCycle\(3\.8/, 3],
      [/^feigenbaum|^sine/, 2], [/^exponent|^ln\(2\)$/, 4], [/share|^band/, 7], [/^doubling|^superstableR|^gapRatio|^pileUp/, 1]];
    const TABLE12 = { cascade: 1, sine: 2, width: 5, exp: 4, sens: 6 };
    const spans12 = [], rows12 = [];
    if (ready12) {
      const tables = [], open = [];
      const tRe = /<table\b[^>]*\bdata-(\w+)-rows="true"[^>]*>|<\/table>/g;
      let o;
      while ((o = tRe.exec(html12)) !== null) {
        if (o[0] === '</table>') { const top = open.pop(); if (top) tables.push({ kind: top[1], start: top[0], end: o.index }); }
        else open.push([o.index, o[1]]);
      }
      const trRe = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/g;
      let t;
      while ((t = trRe.exec(html12)) !== null) {
        const k = /data-(cascade|sine|width|exp|sens)-row="([^"]+)"/.exec(t[1]);
        if (!k) continue;
        const cells = [], tdRe = /<t[hd]\b[^>]*>[\s\S]*?<\/t[hd]>/g;
        let c;
        while ((c = tdRe.exec(t[0])) !== null) {
          const inner = c[0].replace(/^<t[hd]\b[^>]*>/, '').replace(/<\/t[hd]>$/, '');
          cells.push({ index: t.index + c.index, end: t.index + c.index + c[0].length, tag: c[0].slice(0, c[0].indexOf('>') + 1), html: inner, src: c[0], calc: /data-calc=/.test(inner), text: tidy(fill12(inner)) });
        }
        rows12.push({ kind: k[1], key: k[2], start: t.index, end: t.index + t[0].length, cells: cells });
      }
      const re = /<span\b([^>]*\bdata-calc="([^"]*)"[^>]*)>/g;
      let m;
      while ((m = re.exec(html12)) !== null) {
        const digits = Number((/data-calc-digits="(\d+)"/.exec(m[1]) || [0, 6])[1]);
        let page;
        try { page = MP.evalCalc(m[2]); } catch (e) { page = NaN; }
        const ref = refEval12(m[2]), table = tables.find(function (T) { return m.index >= T.start && m.index < T.end; }) || null;
        const sp = { expr: m[2], digits: digits, page: page, ref: ref, text: typeof page === 'number' ? MP.fmt(page, digits) : String(page), index: m.index, attrs: m[1], table: table };
        const tol = tol12(m[2]);
        sp.ok = typeof ref === 'string' ? page === ref : Number.isFinite(page) && Number.isFinite(ref) && Math.abs(page - ref) <= tol * Math.max(1, Math.abs(ref));
        sp.rule = table ? (TABLE12[table.kind] || 0) : ((RULE12.find(function (p) { return p[0].test(sp.expr); }) || [null, 0])[1]);
        sp.cell = (/data-[a-z]+-cell="([A-Za-z0-9]+)"/.exec(m[1]) || [0, null])[1];
        spans12.push(sp);
      }
    }
    const pageOff12 = function (rule) { return spans12.filter(function (sp) { return sp.rule === rule && !sp.ok; }); };
    const count12 = function (rule) { return spans12.filter(function (sp) { return sp.rule === rule; }).length; };
    const shown12 = function (v) { return typeof v === 'number' && Number.isFinite(v) ? MP.fmt(v, 7) : String(v); };
    const quote12 = function (list) { return list.map(function (sp) { return sp.expr + ': the page prints ' + shown12(sp.page) + ', the reference ' + shown12(sp.ref); }); };
    const withExpr12 = function (re) { return spans12.some(function (sp) { return re.test(sp.expr); }); };
    const spansWith12 = function (re) { return spans12.filter(function (sp) { return re.test(sp.expr); }); };

    /* ---- rows that print their own key: every computed cell in one is recomputed for that key ---- */
    const SUPD = { '\u207B': '-', '\u2070': '0', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u2074': '4', '\u2075': '5', '\u2076': '6', '\u2077': '7', '\u2078': '8', '\u2079': '9' };
    const supOf = function (n) { return String(n).split('').map(function (c) { return Object.keys(SUPD).find(function (k) { return SUPD[k] === c; }); }).join(''); };
    const unSup = function (s) { return String(s).replace(/[\u207B\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+/g, function (run) { return run.split('').map(function (c) { return SUPD[c] || c; }).join(''); }); };
    const rowRef12 = function (kind, role, kn) {
      if (kind === 'cascade') {
        if (role === 'value') return C.r[kn - 1];
        if (role === 'gap') return kn < 6 ? C.r[kn] - C.r[kn - 1] : null;
        if (role === 'ratio') return ratios[kn - 1];
        if (role === 'rest') return kn === 6 ? BIG.limit - C.r[5] : null;
      }
      if (kind === 'sine') {
        if (role === 'value') return S.R[kn];
        if (role === 'gap') return kn < 5 ? S.R[kn + 1] - S.R[kn] : null;
        if (role === 'ratio') return kn < 4 ? sineRatios[kn] : null;            // sineRatio(n) is the gap after R[n] over the next gap
        if (role === 'pile') return kn === 5 ? sinePile : null;
      }
      if (kind === 'width') return role === 'gap' && [10, 100, 1000].indexOf(kn) >= 0 ? REF12.gapAt(3, 0.3, kn) : null;
      if (kind === 'sens') return role === 'step' && [3, 6, 9, 12].indexOf(kn) >= 0 ? REF12.spreadStep(4, 0.3, Math.pow(10, -kn), 0.1, 200) : null;
      if (kind === 'exp') {
        if (role !== 'lambda' || [3.2, 3.5, 3.6, 3.7, 3.9, 4].indexOf(kn) < 0) return null;
        const cy = REF12.cycle(kn);
        return kn === 4 ? LN2 : cy ? cy.lambda : runAt(kn);
      }
      return null;
    };
    const rowFaults12 = function (kind) {
      const out = [];
      rows12.filter(function (row) { return row.kind === kind; }).forEach(function (row) {
        const key = row.key, kn = Number(key), what = kind + ' row for ' + key, texts = row.cells.map(function (c) { return c.text; });
        const label = unSup(texts[0].trim()), want = kind === 'sens' ? '10-' + kn : kind === 'sine' ? String(Math.pow(2, kn)) : String(kn);   // a sine row prints the period of its cycle
        if (label.slice(0, want.length) !== want) out.push('the ' + what + ' prints the label "' + label + '"');
        if (!row.cells.some(function (c) { return c.calc; })) out.push('the ' + what + ' computes nothing');
        row.cells.forEach(function (c) {
          if (!c.calc) return;
          const role = (/data-[a-z]+-cell="([A-Za-z0-9]+)"/.exec(c.src) || [0, null])[1];       // on the cell or on the computed span inside it
          const ref = role === null ? null : rowRef12(kind, role, kn);
          if (ref === null) { out.push('the ' + what + ' has a computed cell whose column "' + role + '" the rule does not know for that key'); return; }
          spans12.filter(function (sp) { return sp.index >= c.index && sp.index < c.end; }).forEach(function (sp) {
            const loose = (kind === 'sine' && (kn === 0 || sp.expr === 'sinePileUp()')) || (kind === 'exp' && kn === 4 && sp.expr === 'ln(2)');
            const names = loose || new RegExp('(^|[^\\d.])' + kn + '(?![\\d.])').test(sp.expr) || (kind === 'sine' && new RegExp('(^|[^\\d.])' + (kn + 1) + '(?![\\d.])').test(sp.expr));
            if (!names) out.push('the ' + what + ' computes a cell from ' + sp.expr + ', which does not name the row\u2019s key ' + key);
            if (!(Number.isFinite(sp.page) && Math.abs(sp.page - ref) <= tol12(sp.expr) * Math.max(1, Math.abs(ref)))) out.push('the ' + what + ', cell ' + role + ', prints ' + shown12(sp.page) + ' for ' + sp.expr + '; the reference for key ' + key + ' is ' + shown12(ref));
          });
        });
        const joined = texts.join(' | ');
        if (kind === 'width') {
          const mood = row.cells.find(function (c) { return /data-width-cell="mood"/.test(c.src); });
          const gap = REF12.gapAt(3, 0.3, kn);
          if (!mood) out.push('the ' + what + ' does not say what a diagram draws there');
          else if (kn === 10 ? !/a cycle that is not there/.test(mood.text) : kn === 100 ? !/narrower, and still false/.test(mood.text) : !/narrower again, and still not the single point that is the truth/.test(mood.text)) out.push('the ' + what + ' says "' + mood.text.trim() + '" of a gap of ' + MP.fmt(gap, 4));
        }
        if (kind === 'exp') {
          const cy = REF12.cycle(kn);
          if (kn === 4) { if (!/chaotic over the whole range/.test(joined) || !/exactly: ln 2, because a change of variable turns the map into the doubling map/.test(joined)) out.push('the ' + what + ' does not say the orbit is chaotic over the whole range and the exponent is exactly ln 2'); }
          else if (cy) {
            const name = { 2: 'two', 4: 'four' }[cy.period];
            if (!name || !new RegExp('settles onto a ' + name + '-cycle').test(joined)) out.push('the ' + what + ' does not say the orbit settles onto the cycle of period ' + cy.period + ' the reference finds');
            if (!/exactly, around the cycle/.test(joined)) out.push('the ' + what + ' does not say the exponent is found exactly around the cycle');
          } else {
            if (!/chaotic/.test(joined) || !/measured on a long run/.test(joined)) out.push('the ' + what + ' does not say the orbit is chaotic and the exponent measured on a long run');
            if (kn === 3.6 && !/chaotic, in two bands/.test(joined)) out.push('the ' + what + ' does not say the chaos keeps to two bands');
          }
        }
      });
      return out;
    };

    /* ---- what else the rules read: the problems, the lab ---- */
    const probs12 = [];
    if (mod12) {
      mod12.exercises.forEach(function (item) { for (let s = 1; s <= 200; s++) { const p = item.gen(MP.rng(s)); if (p) probs12.push([item.id, s, p]); } });
    }
    const ofKind12 = function (kind) { return probs12.filter(function (r) { return r[0] === kind; }); };
    const labels12 = (ctx && ctx.labLabels12) || [], reads12 = (ctx && ctx.labReads12) || [];
    const rowsOf12 = function (cid) { return labels12.filter(function (l) { return l.indexOf(cid + '::') === 0; }).map(function (l) { return l.slice(cid.length + 2); }); };
    const readSet = function (id) { const set = {}; reads12.forEach(function (r) { if (r[0] === id) set[r[1]] = 1; }); return Object.keys(set); };
    // the period an orbit settles onto, read as the lab reads it: the last three values at spacing p within 10⁻⁹
    const periodFrom = function (r, x0, n) {
      const o = [x0];
      for (let i = 0; i < n; i++) o.push(REF12.hump(r, o[i]));
      for (let p = 1; p <= 64; p++) {
        let same = true;
        for (let j = 1; j <= 3 && same; j++) same = Math.abs(o[n - j * p] - o[n]) < 1e-9;
        if (same) return p;
      }
      return 0;
    };
    // (r, start, period) as the dial panel states them in the band above its series
    const dialSays = function () {
      const out = [];
      rowsOf12('lab-dial-series').forEach(function (row) {
        // in each of its caption lengths: "... at r = 3.585, from 0.3: the first 60 steps; ... | after 6000 steps thrown away the orbit repeats with period 4", or "r = 3.2 from 0.3: ... | period 4"
        const a = /at r = ([\d.]+), from ([\d.]+):/.exec(row) || /r = ([\d.]+) from ([\d.]+):/.exec(row);
        const b = /after \d+ steps thrown away the orbit repeats with period (\d+)/.exec(row) || /\| period (\d+)/.exec(row);
        const none = /after \d+ steps thrown away the orbit has not repeated with any period up to \d+|\| no period (?:up to \d+|found)/.test(row);
        if (a && (b || none)) out.push({ r: Number(a[1]), start: Number(a[2]), period: b ? Number(b[1]) : 0 });
      });
      return out;
    };
    // what the exponent panel says at each dial value it was set to
    const expSays = function () {
      const out = [];
      // "at r = 2 the exponent is minus infinity: a cycle through the top of the hump: ..." (long) or "r = 2: λ = minus infinity" (short)
      rowsOf12('lab-exp').forEach(function (row) { const m = /at r = ([\d.]+) the exponent is ([^|]+)/.exec(row) || /r = ([\d.]+): \u03BB = ([^|]+)/.exec(row); if (m) out.push({ r: Number(m[1]), said: m[2].trim() }); });
      return out;
    };
    // how far a number printed as it stands may lie from its exact value: half a unit of its last printed decimal
    const halfUnit = function (printed) {
      const t = String(printed).replace('\u2212', ''), dec = (t.split('.')[1] || '').length;
      return 0.5 * Math.pow(10, -dec) + 1e-12;
    };
    // what the reference says of the exponent at r, by its own values (a dial value printed to seven digits is matched to a millionth)
    const expRef = function (r) {
      if ([4].some(function (v) { return Math.abs(v - r) < 1e-9; })) return 'ln 2 = ' + MP.fmt(LN2, 4) + ', exactly';
      if (C.r.concat([W[3].close]).some(function (v) { return Math.abs(v - r) < 1e-6; })) return 'exactly 0';
      if ([2].concat(C.R.slice(0, 8), [W[3].super]).some(function (v) { return Math.abs(v - r) < 1e-6; })) return 'minus infinity';
      const cy = REF12.cycle(r);
      return 'about ' + MP.fmt(cy ? cy.lambda : runAt(r), 3);
    };

    /* ---- 12 (1) the doubling values and the point they pile up at: never "3.57" ---- */
    {
      const bad = MISSING12.slice();
      const BRIEF = [3, 3.449490, 3.544090, 3.564407, 3.568759, 3.569692];
      BRIEF.forEach(function (v, k) { if (Math.abs(C.r[k] - v) > 5e-7) bad.push('reference: the doubling value r' + (k + 1) + ' is ' + C.r[k] + ', not the brief\u2019s ' + v); });
      if (!(C.r[0] === 3 && Math.abs(C.r[1] - (1 + Math.sqrt(6))) < 1e-12)) bad.push('reference: the first two doubling values are not 3 and 1 + \u221A6');
      let shrinks = true;
      for (let k = 2; k < 6; k++) if (!(C.r[k] - C.r[k - 1] < C.r[k - 1] - C.r[k - 2])) shrinks = false;
      if (!shrinks) bad.push('reference: the gaps of the cascade do not shrink');
      if (!(BIG.limit > 3.569 && BIG.limit < 3.57 && Math.abs(BIG.limit - LIMIT) < 1e-8)) bad.push('reference: the pile-up point is ' + BIG.limit + ', not the published 3.5699456718709449');
      if (!(C.r[5] < 3.5698 && 3.5698 < BIG.limit)) bad.push('reference: 3.5698 does not lie between the sixth doubling value and the pile-up point');
      let cells = 0, readings = 0;
      if (ready12) {
        rowFaults12('cascade').forEach(function (q) { bad.push('the cascade table: ' + q); });
        quote12(pageOff12(1)).forEach(function (q) { bad.push('the cascade block: ' + q); });
        cells = count12(1);
        if (cells < 20) bad.push('only ' + cells + ' computed values of the cascade block were checked \u2014 too few for the rule to have seen it');
        // printed as the brief gives them: six doubling values at seven digits, the pile-up point at six decimals
        BRIEF.forEach(function (v, k) {
          const sp = spansWith12(new RegExp('^doubling\\(' + (k + 1) + '\\)$'));
          if (!sp.length) { bad.push('the page does not print the doubling value r' + (k + 1) + ' from its own function'); return; }
          sp.forEach(function (s) { if (s.text !== MP.fmt(v, s.digits)) bad.push('the page prints r' + (k + 1) + ' as "' + s.text + '" at ' + s.digits + ' digits; the brief\u2019s value ' + v + ' prints "' + MP.fmt(v, s.digits) + '"'); });
        });
        const pile = spansWith12(/^pileUp\(\)$/);
        if (pile.length < 3) bad.push('the page prints the pile-up point only ' + pile.length + ' times \u2014 too few for the rule to have read it');
        pile.forEach(function (s) { if (s.text !== '3.569946') bad.push('the pile-up point is printed "' + s.text + '", not 3.569946'); });
        if (!withExpr12(/^pileUp\(\) - doubling\(6\)$/)) bad.push('the page does not print what is left beyond the last doubling value');
        says12(bad, [
          ['says each cycle loses hold where the product of its slopes reaches −1', /loses hold at a value where the product of its slopes reaches \u22121/],
          ['gives the closed form of the second doubling value', /1 \+ \u221A6 \u2248 3\.44949/],
          ['says the doubling values pile up', /doubling values never get past one particular value: they pile up/],
          ['says that rounding the pile-up point to 3.57 and calling it the start of unbroken chaos is tempting and wrong', /tempting to round it to 3\.57 and call that the value where chaos begins and fills the rest of the dial\. The first half is only rounded and the second is wrong/],
          ['says the cascade ends at about 3.569946, not at 3.57', /cascade ends at about 3\.569946, not at 3\.57/],
          ['says that what lies beyond is not chaos all the way', /what lies beyond it is not chaos all the way/]
        ]);
        // nowhere is 3.57 offered as where chaos begins or holds: a sentence that uses it must reject it
        sentences12(mainText12).forEach(function (sen) {
          if (/(^|[^\d.])3\.57(?![\d])/.test(sen) && !/not at 3\.57|tempting to round it to 3\.57/.test(sen)) bad.push('a sentence uses 3.57 without rejecting it: "' + sen.trim().slice(0, 140) + '"');
        });
        // the problems print the first four doubling values to six decimals, as the brief gives them
        ofKind12('lc-period').forEach(function (r) {
          const text = plain12(r[2].prompt), q = r[2].params;
          ['3.000000', '3.449490', '3.544090', '3.564407'].forEach(function (v) { if (text.indexOf(v) < 0) bad.push('lc-period seed ' + r[1] + ' does not print the doubling value ' + v); });
          const band = q.band;
          const inside = band === 0 ? q.r < C.r[0] : (C.r[band - 1] < q.r && q.r < C.r[band]);
          if (!inside) bad.push('lc-period seed ' + r[1] + ': r = ' + q.r + ' is not in band ' + band + ' of the reference cascade');
        });
        // the wording of every problem: ordinals that exist, one step in the singular, no word said twice, and the hump's doubling values numbered from r1 as on the page
        probs12.forEach(function (r) {
          const text = plain12(r[2].prompt + ' ' + r[2].solution), m = /\b(?:one|two|three|five|eight|nine)th\b|\bone steps\b|\bone more correct decimal places\b|\btimes times\b|\bto 0\.1 times\b|r\u2080|top of the cascade/.exec(text);
          if (m) bad.push(r[0] + ' seed ' + r[1] + ' says "' + m[0] + '"');
          (text.match(/r[\u2081-\u2086] = 3(?:\.\d+)?/g) || []).forEach(function (t) {
            const k = '\u2081\u2082\u2083\u2084\u2085\u2086'.indexOf(t[1]), v = Number(t.slice(5));
            if (Math.abs(v - C.r[k]) > 1e-6) bad.push(r[0] + ' seed ' + r[1] + ' prints "' + t + '", but the page numbers that value differently');
          });
        });
        // the gap and pile-up problems print the cascade's own values
        ofKind12('lc-gap-ratio').concat(ofKind12('lc-limit')).forEach(function (r) {
          const q = r[2].params, list = q.map === 'hump' ? C.r : S.R, shown = q.shown || [list[q.k - 2], list[q.k - 1], list[q.k]].map(function (v) { return Number(v.toFixed(q.digits)); });
          const from = q.i !== undefined ? q.i - 1 : q.k - 2;
          shown.forEach(function (v, j) { if (!(Math.abs(v - list[from + j]) <= 0.5 * Math.pow(10, -(q.digits || 6)) + 1e-12)) bad.push(r[0] + ' seed ' + r[1] + ' prints ' + v + ' for a cascade value the reference gives as ' + list[from + j]); });
        });
        // the lab: the dial panel reads the period an ordinary start settles onto; just short of the pile-up point it is 64
        dialSays().forEach(function (d) {
          if (!(d.r <= 4)) return;
          readings++;
          const want = periodFrom(d.r, d.start, 6000);
          if (want !== d.period) bad.push('the lab says the orbit from ' + d.start + ' at r = ' + d.r + ' ' + (d.period ? 'repeats with period ' + d.period : 'has no period up to 64') + '; the reference finds ' + (want ? 'period ' + want : 'none up to 64'));
        });
        if (readings < 20) bad.push('the stage reached only ' + readings + ' readings of the dial panel \u2014 too few to have read the lab');
        const near = dialSays().filter(function (d) { return d.r === 3.5698; });
        if (!near.length) bad.push('the lab never shows the dial at 3.5698, just short of the pile-up point');
        near.forEach(function (d) { if (d.period !== 64) bad.push('the lab reads the orbit from ' + d.start + ' at 3.5698, just short of the pile-up point, as ' + (d.period ? 'period ' + d.period : 'having no period up to 64') + '; an ordinary start settles onto a 64-cycle there'); });
        if (readSet('lab-dial-rval').indexOf('3.5698') < 0) bad.push('the dial offers no stop just short of the pile-up point');
      }
      report('module 12 \u00B7 (1) the doubling values pile up at 3.569946 \u2014 never "3.57" (' + cells + ' page values, ' + ofKind12('lc-period').length + ' period problems, ' + readings + ' lab readings)',
        bad.length === 0,
        bad.length === 0
          ? 'r\u2081 \u2026 r\u2086 print ' + BRIEF.join(', ') + ' against a reference of ' + C.r.map(function (v) { return MP.fmt(v, 7); }).join(', ') + ' (the first two 3 and 1 + \u221A6 exactly); the gaps shrink and the values pile up at ' + MP.fmt(BIG.limit, 8) + ', which the page prints as 3.569946 and never offers as 3.57; at 3.5698 an ordinary start still settles onto a 64-cycle'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (2) Feigenbaum's constant is a limit, and one shared by every one-hump map with a rounded top ---- */
    {
      const bad = MISSING12.slice();
      if (!(Math.abs(BIG.delta - DELTA) < 1e-8 && Math.abs(BIG.deltaPrev - DELTA) < 1e-7)) bad.push('reference: the ratio of the gaps at the thirteenth level is ' + BIG.delta + ', not the published constant 4.6692016091029907');
      if (!(Math.abs(BIG.delta - DELTA) < Math.abs(BIG.deltaPrev - DELTA))) bad.push('reference: the later ratio is not nearer the constant than the earlier');
      const BRIEF_R = [4.7514, 4.6563, 4.6682, 4.6687];
      ratios.forEach(function (v, k) { if (Math.abs(v - BRIEF_R[k]) > 5e-5) bad.push('reference: ratio ' + (k + 1) + ' is ' + v + ', not the brief\u2019s ' + BRIEF_R[k]); });
      if (!(ratios[0] > DELTA && Math.abs(ratios[3] - DELTA) < Math.abs(ratios[2] - DELTA) && Math.abs(ratios[2] - DELTA) < Math.abs(ratios[1] - DELTA))) bad.push('reference: the ratios do not approach the constant from either side');
      const BRIEF_S = [0.5, 0.777734, 0.846382, 0.861450, 0.864694, 0.865390], BRIEF_SR = [4.046, 4.556, 4.645, 4.664];
      S.R.slice(0, 6).forEach(function (v, k) { if (Math.abs(v - BRIEF_S[k]) > 5e-7) bad.push('reference: the sine map\u2019s parameter ' + k + ' is ' + v + ', not the brief\u2019s ' + BRIEF_S[k]); });
      sineRatios.slice(0, 4).forEach(function (v, k) { if (Math.abs(v - BRIEF_SR[k]) > 5e-4) bad.push('reference: sine ratio ' + (k + 1) + ' is ' + v + ', not the brief\u2019s ' + BRIEF_SR[k]); });
      if (!(Math.abs(sineRatios[5] - DELTA) < Math.abs(sineRatios[4] - DELTA) && Math.abs(sineRatios[4] - DELTA) < Math.abs(sineRatios[3] - DELTA) && Math.abs(sineRatios[5] - DELTA) < 3e-3)) bad.push('reference: the sine map\u2019s ratios ' + sineRatios.map(function (v) { return MP.fmt(v, 5); }).join(', ') + ' do not approach the same constant');
      let cells = 0;
      if (ready12) {
        rowFaults12('sine').forEach(function (q) { bad.push('the sine table: ' + q); });
        quote12(pageOff12(2)).forEach(function (q) { bad.push('the Feigenbaum block: ' + q); });
        cells = count12(2);
        if (cells < 17) bad.push('only ' + cells + ' computed values of the Feigenbaum block were checked \u2014 too few for the rule to have seen it');
        // the four ratios and the constant print as the brief gives them
        [['gapRatio(1)', '4.7514'], ['gapRatio(2)', '4.6563'], ['gapRatio(3)', '4.6682'], ['gapRatio(4)', '4.6687']].forEach(function (p) {
          const sp = spansWith12(new RegExp('^' + p[0].replace(/[(]/g, '\\(').replace(/[)]/g, '\\)') + '$')).filter(function (s) { return s.digits === 5; });
          if (!sp.length) bad.push('the page does not print ' + p[0] + ' to five digits');
          sp.forEach(function (s) { if (s.text !== p[1]) bad.push(p[0] + ' is printed "' + s.text + '", not ' + p[1]); });
        });
        const delta = spansWith12(/^feigenbaum\(\)$/);
        if (!delta.length) bad.push('the page does not print Feigenbaum\u2019s constant from its own function');
        delta.forEach(function (s) { if (s.text !== '4.669202') bad.push('Feigenbaum\u2019s constant is printed "' + s.text + '", not 4.669202'); });
        BRIEF_SR.forEach(function (v, k) {
          const sp = spansWith12(new RegExp('^sineRatio\\(' + (k + 1) + '\\)$'));
          if (!sp.length) bad.push('the page does not print the sine map\u2019s ratio ' + (k + 1));
          sp.forEach(function (s) { if (s.text !== String(v)) bad.push('the sine map\u2019s ratio ' + (k + 1) + ' is printed "' + s.text + '", not ' + v); });
        });
        BRIEF_S.slice(1).forEach(function (v, k) {
          const sp = spansWith12(new RegExp('^sineR\\(' + (k + 1) + '\\)$'));
          if (!sp.length) bad.push('the page does not print the sine map\u2019s parameter ' + (k + 1));
          sp.forEach(function (s) { if (s.text !== String(v)) bad.push('the sine map\u2019s parameter ' + (k + 1) + ' is printed "' + s.text + '", not ' + v + ' to six decimals'); });
        });
        says12(bad, [
          ['says the multiples approach a limit', /the multiples approach a limit/],
          ['credits Feigenbaum, 1978', /Feigenbaum showed in 1978/],
          ['prints the first four ratios beside the constant and says no gap is exactly so many times the next', /the first four ratios are [\d.]+, [\d.]+, [\d.]+ and [\d.]+, so no gap is exactly 4\.669 times the next/],
          ['says it is not a property of every rule but of one-hump maps whose top is rounded', /not a property of every rule: it is shared by one-hump maps whose top is rounded/],
          ['shows the same constant from the sine map', /sine map x \u2190 r sin\(\u03C0x\)[^.]*same constant/],
          ['says the sine map\u2019s own dial and doubling values differ from the hump\u2019s', /dial runs from 0 to 1, not from 0 to 4, and its doubling values are nowhere near the hump['\u2019]s/],
          ['says a map with a corner at the top has no cascade at all', /tent, with a corner at the top[^.]*has no cascade of doublings at all/],
          ['says the constant belongs to the shape of the top', /belongs to the shape of the top, not to chaos in general/]
        ]);
        // the lab's exponent panel marks no ratio: nothing to read there; the cascade panel marks the doubling values only
        if (!rowsOf12('lab-cascade').some(function (row) { return /thin lines mark the doubling values/.test(row); })) bad.push('no band above the cascade canvas says what its thin lines mark');
      }
      report('module 12 \u00B7 (2) Feigenbaum\u2019s constant is a limit, shared by one-hump maps with a rounded top (' + cells + ' page values; reference ' + MP.fmt(BIG.delta, 8) + ', published 4.6692016091029907)',
        bad.length === 0,
        bad.length === 0
          ? 'the hump\u2019s ratios ' + ratios.map(function (v) { return MP.fmt(v, 4); }).join(', ') + ' approach it from either side; the sine map\u2019s ' + sineRatios.map(function (v) { return MP.fmt(v, 4); }).join(', ') + ' approach the same number from parameters ' + BRIEF_S.join(', ') + '; the page prints 4.669202 and calls it a limit'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (3) windows of order: order inside the chaos, and what the Li\u2013Yorke theorem does not say ---- */
    {
      const bad = MISSING12.slice();
      const w3 = W[3];
      if (!(Math.abs(w3.found - (1 + REF12.sqrt(8))) < 1e-9)) bad.push('reference: a three-cycle first exists at ' + w3.found + ', not at 1 + \u221A8 = ' + (1 + REF12.sqrt(8)));
      if (!(Math.abs(w3.open - 3.828427) < 5e-7 && Math.abs(w3.super - 3.831874) < 5e-7 && Math.abs(w3.close - 3.841499) < 5e-7)) bad.push('reference: the period-3 window runs ' + w3.open + ' / ' + w3.super + ' / ' + w3.close);
      const c83 = REF12.cycle(3.83), c84 = REF12.cycle(3.84), c845 = REF12.cycle(3.845);
      if (!(c83 && c83.period === 3 && c84 && c84.period === 3 && c845 && c845.period === 6)) bad.push('reference: the cycles at 3.83, 3.84 and 3.845 have periods ' + [c83, c84, c845].map(function (c) { return c ? c.period : 'none'; }).join(', ') + ', not 3, 3 and 6');
      if (!(Math.abs(c83.lambda + 0.3697) < 5e-5 && Math.abs(c845.lambda + 0.3263) < 5e-5)) bad.push('reference: the exponents at 3.83 and 3.845 are ' + c83.lambda + ' and ' + c845.lambda + ', not \u22120.3697 and \u22120.3263');
      if (!(W[3].close - W[3].open > W[5].close - W[5].open && W[5].close - W[5].open > W[7].close - W[7].open)) bad.push('reference: the windows of periods 3, 5 and 7 do not narrow in that order');
      if (!(REF12.hasCycle(w3.open - 1e-6, 3) === false && REF12.hasCycle(w3.open + 1e-6, 3) === true)) bad.push('reference: a three-cycle does not come into existence at the window\u2019s opening');
      let cells = 0, readings = 0;
      if (ready12) {
        quote12(pageOff12(3)).forEach(function (q) { bad.push('the window block: ' + q); });
        cells = count12(3);
        if (cells < 5) bad.push('only ' + cells + ' computed values of the window block were checked \u2014 too few for the rule to have seen it');
        [['windowOpen(3)', '3.828427'], ['windowSuper(3)', '3.831874'], ['windowClose(3)', '3.841499'], ['exponentCycle(3.83)', '\u22120.3697'], ['exponentCycle(3.845)', '\u22120.3263']].forEach(function (p) {
          const sp = spansWith12(new RegExp('^' + p[0].replace(/[(]/g, '\\(').replace(/[)]/g, '\\)') + '$'));
          if (!sp.length) bad.push('the page does not print ' + p[0]);
          sp.forEach(function (s) { if (s.text !== p[1]) bad.push(p[0] + ' is printed "' + s.text + '", not ' + p[1]); });
        });
        if (!withExpr12(/^windowOpen\(3\)$/) || !/1 \+ \u221A8 \u2248 3\.828427/.test(readText12)) bad.push('the page does not give the opening of the period-3 window as 1 + \u221A8');
        says12(bad, [
          ['names windows of order inside the chaotic stretch', /Windows of order lie inside the chaotic stretch/],
          ['says the period-3 window is the widest', /The widest is the period-three window/],
          ['gives the opening as 1 + √8', /It opens at 1 \+ \u221A8 \u2248 3\.828427/],
          ['says the three-cycle attracts up to its doubling and the six-cycle after it', /three-cycle attracts all the way there[^.]*exponent is \u22120\.3697 per step at r = 3\.83\. After the doubling the six-cycle attracts in turn, with exponent \u22120\.3263 per step at r = 3\.845/],
          ['says there are windows of every period from three up', /There are windows of every period from three up/],
          ['credits Li and Yorke, 1975', /Li and James Yorke proved in 1975/],
          ['says their theorem is about orbits that exist', /The theorem is about orbits that exist/],
          ['says that inside the window the other orbits repel and an ordinary start settles onto the three-cycle', /Inside the period-three window those other orbits are there, but they repel: an ordinary start settles onto the attracting three-cycle/]
        ]);
        // inside the window the page never calls an ordinary start chaotic
        sentences12(readText12).forEach(function (sen) { if (/inside the period-three window|inside the period-3 window/i.test(sen) && /ordinary start[^.]*chaotic/i.test(sen)) bad.push('a sentence calls an ordinary start chaotic inside the window: "' + sen.trim().slice(0, 140) + '"'); });
        // the problems: the window's three values print to six decimals as the reference gives them, and a start inside a window settles
        ofKind12('lc-window').forEach(function (r) {
          const text = plain12(r[2].prompt), q = r[2].params, w = W[q.period];
          const printed = (text.match(/r = ([\d.]{8})/g) || []).map(function (s) { return Number(s.slice(4)); });
          if (printed.length !== 3) { bad.push('lc-window seed ' + r[1] + ' does not print the window\u2019s three values to six decimals'); return; }
          [w.open, w.super, w.close].forEach(function (v, k) { if (printed[k] !== Number(v.toFixed(6))) bad.push('lc-window seed ' + r[1] + ' prints ' + printed[k] + ' where the reference gives ' + Number(v.toFixed(6))); });
        });
        ofKind12('lc-fate').concat(ofKind12('lc-exponent-sign')).forEach(function (r) {
          const q = r[2].params;
          if (!(W[3].open < q.r && q.r < W[3].close)) return;
          const cy = REF12.cycle(q.r);
          if (!cy || Math.abs(cy.multiplier) > 1) bad.push(r[0] + ' seed ' + r[1] + ': r = ' + q.r + ' lies inside the period-3 window, where the reference finds an attracting cycle of period ' + (cy ? cy.period : 'none'));
          if (r[0] === 'lc-fate' && r[2].outcome !== 'it settles onto a cycle') bad.push('lc-fate seed ' + r[1] + ': r = ' + q.r + ' is inside the window but graded "' + r[2].outcome + '"');
        });
        // the lab: the dial panel at 3.83 reads a three-cycle
        const inWindow = dialSays().filter(function (d) { return d.r === 3.83; });
        readings = inWindow.length;
        if (!readings) bad.push('the lab never shows the dial at 3.83');
        inWindow.forEach(function (d) { if (d.period !== 3) bad.push('the lab reads the orbit from ' + d.start + ' at 3.83, inside the period-3 window, as ' + (d.period ? 'period ' + d.period : 'having no period up to 64') + '; an ordinary start settles onto a three-cycle there'); });
        if (!rowsOf12('lab-dial-web').some(function (row) { return /inside a window of order: the orbit settles onto a cycle of period 3/.test(row); })) bad.push('no band above the cobweb says the orbit at 3.83 is inside a window of order');
      }
      report('module 12 \u00B7 (3) windows of order: the period-3 window opens at 1 + \u221A8 and doubles at 3.841499; the theorem is about what exists (' + cells + ' page values, ' + ofKind12('lc-window').length + ' window problems)',
        bad.length === 0,
        bad.length === 0
          ? 'a three-cycle first exists at ' + MP.fmt(w3.found, 7) + ' = 1 + \u221A8, passes the top of the hump at ' + MP.fmt(w3.super, 7) + ' and doubles at ' + MP.fmt(w3.close, 7) + '; an ordinary start settles onto it at 3.83 and onto the six-cycle at 3.845, with exponents ' + MP.fmt(c83.lambda, 4) + ' and ' + MP.fmt(c845.lambda, 4) + ' per step; windows of periods 5 and 7 open at ' + MP.fmt(W[5].open, 6) + ' and ' + MP.fmt(W[7].open, 6) + ', narrower'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (4) the exponent through the dial: exactly 0 at a doubling value, minus infinity at the top of the hump ---- */
    {
      const bad = MISSING12.slice();
      const BRIEF = [[3.2, -0.9163], [3.5, -0.8725], [3.6, 0.183], [3.7, 0.355], [3.9, 0.496], [4, 0.6931]];
      BRIEF.forEach(function (p) {
        const v = p[0] === 4 ? LN2 : (function () { const c = REF12.cycle(p[0]); return c ? c.lambda : runAt(p[0]); })();
        if (!(Math.abs(v - p[1]) <= 0.5 * Math.pow(10, -String(p[1]).split('.')[1].length) + 1e-9)) bad.push('reference: the exponent at ' + p[0] + ' is ' + v + ', which does not print as ' + p[1]);
      });
      C.r.concat([W[3].close]).forEach(function (v) { if (sim && sim.exponentAt(v).lambda !== 0) bad.push('the module\u2019s exponent at the doubling value ' + v + ' is ' + sim.exponentAt(v).lambda + ', not exactly 0'); });
      [2, C.R[1], C.R[2], W[3].super].forEach(function (v) { if (sim && sim.exponentAt(v).lambda !== -Infinity) bad.push('the module\u2019s exponent at ' + v + ', where a cycle passes the top of the hump, is ' + sim.exponentAt(v).lambda + ', not minus infinity'); });
      if (sim && !(Math.abs(sim.exponentAt(4).lambda - LN2) < 1e-12)) bad.push('the module\u2019s exponent at 4 is not ln 2');
      if (!(Math.abs(C.R[1] - (1 + Math.sqrt(5))) < 1e-12)) bad.push('reference: the two-cycle does not pass the top of the hump at 1 + \u221A5');
      let cells = 0, readings = 0, problems = 0;
      if (ready12) {
        rowFaults12('exp').forEach(function (q) { bad.push('the exponent table: ' + q); });
        quote12(pageOff12(4)).forEach(function (q) { bad.push('the exponent block: ' + q); });
        cells = count12(4);
        if (cells < 6) bad.push('only ' + cells + ' computed values of the exponent block were checked \u2014 too few for the rule to have seen it');
        BRIEF.forEach(function (p) {
          const row = rows12.find(function (r) { return r.kind === 'exp' && Number(r.key) === p[0]; }), cell = row ? row.cells.find(function (c) { return /data-exp-cell="lambda"/.test(c.src); }) : null;
          const sp = cell ? spans12.filter(function (s) { return s.index >= cell.index && s.index < cell.end; }) : [];
          if (!sp.length) { bad.push('the exponent table has no computed exponent for r = ' + p[0]); return; }
          if (sp[0].text !== MP.fmt(p[1], sp[0].digits)) bad.push('the exponent at ' + p[0] + ' is printed "' + sp[0].text + '", not ' + MP.fmt(p[1], sp[0].digits));
        });
        const r1 = spansWith12(/^superstableR\(1\)$/);
        if (!r1.length || r1[0].text !== '3.23607') bad.push('the page does not print 1 + \u221A5 as the dial value where the two-cycle passes the top of the hump');
        says12(bad, [
          ['says the exponent is the average of ln|f′| along the orbit after the first steps are thrown away', /average of ln\|f\u2032\| along the orbit, once the first steps have been thrown away/],
          ['says that on a cycle it is exact', /On a cycle that average is exact/],
          ['says the exponent is exactly 0 at a doubling value', /At a doubling value[^.]*exponent is exactly 0/],
          ['says one slope is 0 where a cycle passes x = 0.5', /passes through x = 0\.5, the top of the hump, where one of its slopes is 0/],
          ['names r = 2 and 1 + √5 as such dial values', /At r = 2, and again at 3\.23607 \(which is 1 \+ \u221A5\)/],
          ['says no finite number of terms averages ln 0 away: the exponent is minus infinity', /no number of finite terms can average it away: the exponent is minus infinity, not a large negative number/],
          ['says a computer asked to average will print something large and negative that depends on how far it ran', /A computer asked to average the terms along the orbit will print something large and negative that depends on how far it ran/],
          ['says the lab prints −∞ there and 0 at a doubling value', /the lab prints \u2212\u221E there, and prints 0 at a doubling value, instead of a finite number as if it were exact/],
          ['says the exponent at 4 is exactly ln 2', /exactly: ln 2, because a change of variable turns the map into the doubling map/]
        ]);
        // the lab: what the exponent panel says at each dial value it was set to, and what its readout prints
        expSays().forEach(function (e) {
          readings++;
          const want = expRef(e.r);
          const said = e.said.split(':')[0].trim();
          if (said === want) return;
          if (want.indexOf('about ') === 0 && said.indexOf('about ') === 0 && Math.abs(Number(said.slice(6).replace('\u2212', '-')) - Number(want.slice(6).replace('\u2212', '-'))) <= 0.02) return;
          bad.push('the lab says: at r = ' + e.r + ' the exponent is ' + e.said + '; the reference says ' + want);
        });
        if (readings < 20) bad.push('the stage reached only ' + readings + ' readings of the exponent panel \u2014 too few to have read the lab');
        [['exactly 0', [3, C.r[1], C.r[2], C.r[5]]], ['minus infinity', [2, C.R[1], C.R[2], W[3].super]]].forEach(function (p) {
          p[1].forEach(function (v) { if (!expSays().some(function (e) { return Math.abs(e.r - v) < 1e-6 && e.said === p[0]; })) bad.push('the lab never says "the exponent is ' + p[0] + '" at r = ' + MP.fmt(v, 7)); });
        });
        if (!expSays().some(function (e) { return e.r === 4 && e.said === 'ln 2 = 0.6931, exactly'; })) bad.push('the lab never says the exponent at 4 is ln 2 exactly');
        const lambda = readSet('lab-exp-lambda');
        if (lambda.indexOf('0') < 0 || lambda.indexOf('\u2212\u221E') < 0) bad.push('the exponent readout never prints 0 and \u2212\u221E: it printed ' + lambda.slice(0, 8).join(', '));
        // the readout itself: what it printed under the dial value written just before it
        let lastR = NaN;
        reads12.forEach(function (r) {
          if (r[0] === 'lab-exp-rval') lastR = Number(r[1]);
          if (r[0] !== 'lab-exp-lambda' || String(r[1]).trim() === '') return;
          const v = String(r[1]).replace('\u2212', '-');
          if ([2].concat(C.R.slice(0, 8), [W[3].super]).some(function (x) { return Math.abs(x - lastR) < 1e-6; }) && r[1] !== '\u2212\u221E') bad.push('the exponent readout prints ' + r[1] + ' at r = ' + lastR + ', where a cycle passes the top of the hump and the exponent is minus infinity');
          if (C.r.concat([W[3].close]).some(function (x) { return Math.abs(x - lastR) < 1e-6; }) && !(v === '0' || Math.abs(Number(v)) < 5e-4)) bad.push('the exponent readout prints ' + r[1] + ' at r = ' + lastR + ', a doubling value, where the exponent is exactly 0');
        });
        // what the panel says of the orbit agrees with the sign it prints: an orbit that never settles has no negative exponent
        let lastKind = '', slow = 0;
        reads12.forEach(function (r) {
          if (r[0] === 'lab-exp-kind') lastKind = String(r[1]);
          if (r[0] !== 'lab-exp-lambda' || !lastKind || String(r[1]).trim() === '') return;
          const below = /^\u2212/.test(String(r[1]));
          if (/is settling/.test(lastKind)) slow++;
          if (below && /never settles/.test(lastKind)) bad.push('the panel says "the orbit never settles" beside the negative exponent ' + r[1]);
          if (!below && /is settling|settles onto/.test(lastKind)) bad.push('the panel says the orbit settles beside the exponent ' + r[1]);
        });
        if (!slow) bad.push('the stage never reached a dial value where the orbit settles too slowly to name its period');
        // the problems: the cycle problems state a cycle the reference finds, and every sign follows the dial value
        ofKind12('lc-exponent-cycle').forEach(function (row) {
          problems++;
          const q = row[2].params, verdict = plain12(row[2].solution);
          if (/past 1|repels/.test(verdict)) bad.push('lc-exponent-cycle seed ' + row[1] + ': the solution says a cycle the orbit settles onto repels');
          if (q.family === 'two' && !(Math.abs(5 - (q.r - 1) * (q.r - 1)) < 1 && /Its size is below 1: the cycle attracts/.test(verdict))) bad.push('lc-exponent-cycle seed ' + row[1] + ': the solution does not say that the product\u2019s size is below 1 and the cycle attracts');
          if (q.family === 'two') { if (!(3 < q.r && q.r < C.r[1])) bad.push('lc-exponent-cycle seed ' + row[1] + ': r = ' + q.r + ' is not between the first and second doubling values'); return; }
          const cy = REF12.cycle(q.r), want = q.family === 'three' ? 3 : 4;
          if (!cy || cy.period !== want) { bad.push('lc-exponent-cycle seed ' + row[1] + ': at r = ' + q.r + ' the reference finds no cycle of period ' + want); return; }
          q.shown.forEach(function (x) { if (!cy.pts.some(function (p) { return Math.abs(p - x) <= 5e-7; })) bad.push('lc-exponent-cycle seed ' + row[1] + ' prints ' + x + ', which is not a point of the cycle the reference finds at ' + q.r); });
        });
        ofKind12('lc-exponent-sign').forEach(function (row) {
          problems++;
          const q = row[2].params, want = DRILLS12['lc-exponent-sign'].want(q, row[2]);
          if (row[2].outcome !== want) bad.push('lc-exponent-sign seed ' + row[1] + ': r = ' + q.r + ' is graded "' + row[2].outcome + '"; the reference says ' + want);
          if ((want === 'zero') !== C.r.concat([W[3].close]).some(function (v) { return Math.abs(v - q.r) < 1e-9; })) bad.push('lc-exponent-sign seed ' + row[1] + ': "zero" is offered at r = ' + q.r + ', which is not a doubling value');
          if ((want === 'minus infinity') !== [2].concat(C.R.slice(0, 8), [W[3].super]).some(function (v) { return Math.abs(v - q.r) < 1e-9; })) bad.push('lc-exponent-sign seed ' + row[1] + ': "minus infinity" is offered at r = ' + q.r + ', where no cycle passes the top of the hump');
        });
        // no problem prints a finite exponent for r = 2 or 1 + √5, nor anything but 0 for a doubling value
        probs12.forEach(function (row) {
          const q = row[2].params || {};
          if (q.r !== 2 && Math.abs((q.r || 0) - C.R[1]) > 1e-9) return;
          const text = plain12(row[2].prompt + ' ' + row[2].solution);
          if (/exponent is (?:about |approximately )?\u2212?\d/.test(text) && !/minus infinity|\u2212\u221E/.test(text)) bad.push(row[0] + ' seed ' + row[1] + ' gives a finite exponent for a dial value where it is minus infinity');
        });
      }
      report('module 12 \u00B7 (4) the exponent through the dial: exactly 0 at a doubling value, minus infinity where a cycle passes the top of the hump (' + cells + ' page values, ' + readings + ' lab readings, ' + problems + ' problems)',
        bad.length === 0,
        bad.length === 0
          ? BRIEF.map(function (p) { return MP.fmt(p[0], 3) + ': ' + MP.fmt(p[1], 4); }).join(', ') + ' per step against the reference; at ' + C.r.map(function (v) { return MP.fmt(v, 6); }).join(', ') + ' and ' + MP.fmt(W[3].close, 6) + ' the module gives exactly 0, at 2, ' + MP.fmt(C.R[1], 7) + ' (1 + \u221A5) and ' + MP.fmt(C.R[2], 7) + ' minus infinity, and the lab says so'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (5) the bifurcation diagram shows what attracts, and must say how many steps it discarded ---- */
    {
      const bad = MISSING12.slice();
      const gaps = [10, 100, 1000].map(function (n) { return REF12.gapAt(3, 0.3, n); });
      if (!(gaps[0] > gaps[1] && gaps[1] > gaps[2] && gaps[2] > 0.014 && gaps[2] < 0.015)) bad.push('reference: two successive values at r = 3 from 0.3 are ' + gaps.join(', ') + ' apart after 10, 100 and 1000 steps, not shrinking to about 0.0146');
      if (!(REF12.cycle(3) === null)) bad.push('reference: an ordinary start at r = 3 is read as settled');
      let cells = 0, readings = 0;
      if (ready12) {
        rowFaults12('width').forEach(function (q) { bad.push('the width table: ' + q); });
        quote12(pageOff12(5)).forEach(function (q) { bad.push('the diagram block: ' + q); });
        cells = count12(5);
        if (cells < 4) bad.push('only ' + cells + ' computed values of the diagram block were checked \u2014 too few for the rule to have seen it');
        says12(bad, [
          ['says the diagram plots the values that remain after the first steps are thrown away', /run an orbit from an ordinary start, throw the first steps away, and plot the values that remain/],
          ['says the picture shows only what attracts, never the cycles that repel', /shows only what attracts:[^.]*never the cycles that repel/],
          ['says a diagram must say how many steps it discarded', /a diagram must say how many it discarded/],
          ['says the discarded steps matter most near a doubling value', /Near a doubling value the discarded steps matter most/],
          ['says the second panel states its count and lets you change it', /second panel of the playground states its count and lets you change it/],
          ['says that at r = 3 the truth is a single point', /still not the single point that is the truth/]
        ]);
        // the lab: each state of the cascade panel says how many steps it threw away, and how far apart two values at r = 3 still are
        // in each of its three caption lengths: "... with 100 steps thrown away first and the next 200 values kept | ... At r = 3, with these 100 steps discarded, two successive values are still 0.039 apart",
        // "... ; 100 steps thrown away first, the next 200 values kept | ... at r = 3, 100 discarded steps leave two values 0.039 apart", "from 2.5 to 4: 100 steps thrown away | ... the orbit is still 0.039 wide"
        const skips = {};
        rowsOf12('lab-cascade').forEach(function (row) {
          const a = /(\d+) steps thrown away first(?:,| and) the next (\d+) values kept/.exec(row), b = /At r = 3, with these (\d+) steps discarded, two successive values are still ([\d.]+) apart/.exec(row);
          const c = /at r = 3, (\d+) discarded steps leave two values ([\d.]+) apart/.exec(row), d = /at r = 3 the orbit is still ([\d.]+) wide/.exec(row), e = /(\d+) steps thrown away/.exec(row);
          let skip = a ? Number(a[1]) : e ? Number(e[1]) : null;
          let apart = null;
          if (a && Number(a[2]) !== 200) bad.push('the cascade panel says it keeps ' + a[2] + ' values after the thrown-away steps, not 200');
          if (b) { if (skip !== Number(b[1])) bad.push('the cascade panel says ' + skip + ' steps are thrown away and ' + b[1] + ' are discarded'); skip = Number(b[1]); apart = Number(b[2]); }
          if (c) { if (skip !== Number(c[1])) bad.push('the cascade panel says ' + skip + ' steps are thrown away and ' + c[1] + ' are discarded'); skip = Number(c[1]); apart = Number(c[2]); }
          if (d && apart === null) apart = Number(d[1]);
          if (skip === null || apart === null) return;
          skips[skip] = apart;
          readings++;
        });
        [10, 30, 100, 300, 1000, 3000, 10000].forEach(function (skip) {
          if (!(skip in skips)) { bad.push('the lab never drew the cascade with ' + skip + ' steps thrown away'); return; }
          if (Math.abs(skips[skip] - REF12.gapAt(3, 0.3, skip)) > halfUnit(skips[skip])) bad.push('with ' + skip + ' steps thrown away the lab says two values at r = 3 are ' + skips[skip] + ' apart; the reference ' + MP.fmt(REF12.gapAt(3, 0.3, skip), 4));
        });
        if (readings < 7) bad.push('the stage reached only ' + readings + ' readings of the cascade panel \u2014 too few to have read the lab');
        const skipRead = readSet('lab-cascade-skipval');
        if (skipRead.length !== 7 || [10, 30, 100, 300, 1000, 3000, 10000].some(function (v) { return skipRead.indexOf(String(v)) < 0; })) bad.push('the steps-thrown-away readout printed ' + skipRead.join(', '));
        if (readSet('lab-cascade-kept').join() !== '200') bad.push('the values-kept readout printed ' + readSet('lab-cascade-kept').join(', '));
        readSet('lab-cascade-test').forEach(function (v) { if (![10, 30, 100, 300, 1000, 3000, 10000].some(function (skip) { return Math.abs(Number(v) - REF12.gapAt(3, 0.3, skip)) <= halfUnit(v); })) bad.push('the readout "two successive values this far apart after the discarded steps" printed ' + v + ', which is not the gap at r = 3 after any number of discarded steps'); });
        // the panel throws away what it says: its own code
        const src12 = (ctx && ctx.fs && page12) ? (ctx.sources && ctx.sources['assets/js/m12.js'] ? ctx.sources['assets/js/m12.js'] : ctx.fs.readFileSync(ctx.ROOT + '/assets/js/m12.js', 'utf8')) : '';
        if (!/for \(let k = 0; k < skip; k\+\+\) x = sim\.hump\(x, r\);\s*for \(let k = 0; k < CASCADE_KEPT; k\+\+\) \{ x = sim\.hump\(x, r\); ctx\.fillRect/.test(src12)) bad.push('the cascade panel no longer throws away the steps it prints before drawing its values');
        // the dial panel states the steps it throws away before it reads a period
        if (!/steps thrown away before the period is read/.test(mainText12)) bad.push('the dial panel does not say how many steps it throws away before it reads a period');
        if (readSet('lab-dial-discarded').join() !== '6000') bad.push('the dial panel\u2019s steps-thrown-away readout printed ' + readSet('lab-dial-discarded').join(', '));
      }
      report('module 12 \u00B7 (5) the bifurcation diagram shows what attracts and says how many steps it discarded (' + cells + ' page values, ' + readings + ' lab states)',
        bad.length === 0,
        bad.length === 0
          ? 'at r = 3 two successive values from 0.3 are ' + gaps.map(function (g) { return MP.fmt(g, 4); }).join(', ') + ' apart after 10, 100 and 1000 steps and the truth is one point; the lab draws its columns after ' + [10, 30, 100, 300, 1000, 3000, 10000].join(', ') + ' steps and prints the count and the gap in every state'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (6) sensitive dependence on the start, and no chaotic value past about 30 steps offered as the value ---- */
    {
      const bad = MISSING12.slice();
      const GAPS = [1e-3, 1e-6, 1e-9, 1e-12], steps = GAPS.map(function (g) { return REF12.spreadStep(4, 0.3, g, 0.1, 200); });
      if (!(steps.join() === '7,18,28,37')) bad.push('reference: two orbits from 0.3 and 0.3 + g are first more than 0.1 apart at steps ' + steps.join(', ') + ', not 7, 18, 28, 37');
      const perTen = lnIndep(10) / LN2;
      if (!(Math.abs(perTen - 3.3219) < 1e-4)) bad.push('reference: ln 10 \u00F7 ln 2 is ' + perTen);
      let cells = 0, problems = 0;
      if (ready12) {
        rowFaults12('sens').forEach(function (q) { bad.push('the sensitive-dependence table: ' + q); });
        quote12(pageOff12(6)).forEach(function (q) { bad.push('the sensitive-dependence block: ' + q); });
        cells = count12(6);
        if (cells < 8) bad.push('only ' + cells + ' computed values of the sensitive-dependence block were checked \u2014 too few for the rule to have seen it');
        steps.forEach(function (v, k) {
          const sp = spansWith12(new RegExp('^sensStep\\(10\\^\\(-' + (3 * (k + 1)) + '\\)\\)$'));
          if (!sp.length) bad.push('the page does not print the step for a starting gap of 10^\u2212' + (3 * (k + 1)));
          sp.forEach(function (s) { if (s.text !== String(v)) bad.push('the step for a starting gap of 10^\u2212' + (3 * (k + 1)) + ' is printed "' + s.text + '", not ' + v); });
        });
        const ten = spansWith12(/^stepsPerTen\(ln\(2\)\)$/);
        if (!ten.length || ten[0].text !== '3.3') bad.push('the page does not print ln 10 \u00F7 ln 2 as 3.3');
        says12(bad, [
          ['says a positive exponent means two starts a tiny distance apart fly apart', /A positive exponent means that two starts a tiny distance apart fly apart/],
          ['says the gap doubles on average only', /it doubles at every step, though only on average/],
          ['says how long a gap stays small decides how long a forecast holds', /How long a gap stays small decides how long any forecast holds/],
          ['says each start a thousand times more exactly recorded buys about ten more steps', /Each start is recorded a thousand times more exactly than the last, and buys about ten more steps/],
          ['says no measurement, however fine, buys a long forecast', /No measurement, however fine, buys a long forecast/],
          ['holds itself to module 11\u2019s rule about chaotic values', /no number on this page offers the n-th value of a chaotic orbit past about 30 steps as the value/]
        ]);
        // no chaotic orbit's value past step 30 is quoted as such: on the page, in a problem, in the lab's bands and readouts
        const orphans = [];
        const QUOTED = /x\s?(\d+)\s*=\s*(0?\.\d+)/g;
        const texts = [[ 'page', mainText12 ]].concat(probs12.map(function (r) { return [r[0] + ' seed ' + r[1], plain12(r[2].prompt + ' ' + r[2].solution)]; })).concat(labels12.map(function (l, i) { return ['lab band ' + i, unSup(l)]; })).concat(reads12.map(function (r) { return ['readout ' + r[0], unSup(r[1])]; }));
        texts.forEach(function (pair) {
          const text = unSup(pair[1]);
          let m;
          QUOTED.lastIndex = 0;
          while ((m = QUOTED.exec(text)) !== null) {
            const step = Number(m[1]);
            if (step < 31) continue;
            const v = Number(m[2]);
            [3.6, 3.7, 3.9, 4].forEach(function (r) { let x = 0.3; for (let i = 1; i <= step; i++) x = REF12.hump(r, x); if (Math.abs(x - v) <= 0.5 * Math.pow(10, -Math.min(6, (m[2].split('.')[1] || '').length))) orphans.push(pair[0] + ' offers x\u2080 at step ' + step + ' of a chaotic orbit'); });
          }
        });
        orphans.slice(0, 3).forEach(function (q) { bad.push(q); });
        // and by module 11's own test: no problem at a chaotic dial value prints a value of that orbit past step 30
        probs12.forEach(function (r) {
          const q = r[2].params || {}, rr = q.r;
          if (!(rr > BIG.limit) || REF12.cycle(rr)) return;
          const text = plain12(r[2].prompt + ' ' + r[2].solution), nums = (text.match(/\d+\.\d{3,}/g) || []).map(Number), o = [0.3];
          for (let i = 0; i < 120; i++) o.push(REF12.hump(rr, o[i]));
          nums.forEach(function (v) { o.slice(31).forEach(function (x) { if (Math.abs(v - x) < 0.5 * Math.pow(10, -Math.min(6, String(v).split('.')[1].length))) bad.push(r[0] + ' seed ' + r[1] + ' prints a value of the chaotic orbit at r = ' + rr + ' past step 30: ' + v); }); });
        });
        // the problems on the trade of precision for steps
        ofKind12('lc-precision-trade').forEach(function (row) {
          problems++;
          const q = row[2].params, want = q.rate === 4 ? LN2 : runAt(q.rate);
          if (!(Math.abs(q.lam - want) < 0.002)) bad.push('lc-precision-trade seed ' + row[1] + ' states \u03BB = ' + q.lam + ' at r = ' + q.rate + '; the reference measures ' + MP.fmt(want, 4));
          const m = /ln 10 \u00F7 \u03BB \u2248 ([\d.]+) steps/.exec(plain12(row[2].solution));
          if (!m || Math.abs(Number(m[1]) - lnIndep(10) / q.lam) > halfUnit(m[1])) bad.push('lc-precision-trade seed ' + row[1] + ' does not print ln 10 \u00F7 \u03BB for its own \u03BB');
        });
        // the lab: the last panel's top chart reads the steps 7, 18, 28, 37 and about 3.3 steps per factor ten
        // the gap chart's band names the step for the gap drawn, in each of its caption lengths: "two orbits 10⁻⁹ apart at r = 4 | ... past 0.1 at step 28"
        const pass = {};
        rowsOf12('lab-fake-gap').forEach(function (row) {
          const m = /(?:the gap first passes|past) 0\.1 at step (\d+)/.exec(row), g = /two orbits ([\u2070-\u2079\u207B\u00B9\u00B2\u00B3]+) apart at r = 4/.exec(row), t = /buys only about ([\d.]+) more steps/.exec(row);
          if (m) pass[Number(m[1])] = g ? g[1] : pass[Number(m[1])] || '?';
          if (m && g) {
            const e = Number(unSup(g[1]).replace('10-', '')), want = REF12.spreadStep(4, 0.3, Math.pow(10, -e), 0.1, 200);
            if (Number(m[1]) !== want) bad.push('the lab says two orbits ' + g[1] + ' apart first stand more than 0.1 apart at step ' + m[1] + '; the reference says step ' + want);
          }
          if (t && Math.abs(Number(t[1]) - perTen) > 0.06) bad.push('the lab says ten times finer a start buys ' + t[1] + ' steps; ln 10 \u00F7 ln 2 is ' + MP.fmt(perTen, 3));
        });
        if (steps.some(function (v) { return !(v in pass); })) bad.push('the lab never shows the gap passing 0.1 at each of the steps 7, 18, 28, 37: it showed ' + Object.keys(pass).join(', '));
        if (readSet('lab-fake-pass').some(function (v) { return steps.indexOf(Number(v)) < 0 && v !== 'none'; })) bad.push('the readout "first step with the gap past 0.1" printed ' + readSet('lab-fake-pass').join(', '));
      }
      report('module 12 \u00B7 (6) sensitive dependence: 7, 18, 28, 37 steps for gaps 10\u207B\u00B3 \u2026 10\u207B\u00B9\u00B2, 3.3 steps per factor ten; no chaotic value past about 30 steps quoted (' + cells + ' page values, ' + problems + ' problems, ' + labels12.length + ' lab bands)',
        bad.length === 0,
        bad.length === 0
          ? 'two orbits from 0.3 and 0.3 + g first stand more than 0.1 apart at steps ' + steps.join(', ') + ' by the reference; ln 10 \u00F7 ln 2 = ' + MP.fmt(perTen, 4) + '; no page text, problem, lab band or readout quotes a chaotic orbit\u2019s value past step 30'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (7) chaotic is not random: the same start gives the same orbit, and the shares are fixed ---- */
    {
      const bad = MISSING12.slice();
      const outside = 2 * REF12.share(0.1) * 100, counted = 100 * (REF12.shareCount(4, 0, 0.1, 2000000, 1000) + REF12.shareCount(4, 0.9, 1, 2000000, 1000));
      if (!(Math.abs(outside - 41.0) < 0.05)) bad.push('reference: the share of an r = 4 orbit below 0.1 or above 0.9 is ' + outside + '%, not 41.0%');
      if (!(Math.abs(counted - outside) < 0.2)) bad.push('reference: counting two million steps gives ' + counted + '%, not the formula\u2019s ' + outside);
      if (!(REF12.cycle(3.6) === null && runAt(3.6) > 0 && BANDS.gap > 0.1)) bad.push('reference: at 3.6 the orbit is not chaotic in two bands');
      // the formula against the count in twenty bins
      let bins = 0;
      for (let b = 0; b < 20; b++) {
        const n = 400000, lo = b / 20, hi = (b + 1) / 20;
        let x = 0.731, hits = 0;
        for (let i = 0; i < 1000; i++) x = REF12.hump(4, x);
        for (let i = 0; i < n; i++) { x = REF12.hump(4, x); if (x >= lo && x < hi) hits++; }
        const share0 = b === 0 ? 0 : REF12.share(lo), share1 = b === 19 ? 1 : REF12.share(hi);   // the integral runs off to infinity at each end: the end bins are known in full
        const model = (share1 - share0) * n, sd = Math.sqrt(n * (share1 - share0) * (1 - (share1 - share0)));
        if (!(Math.abs(hits - model) < 5 * sd)) bad.push('reference: bin ' + b + ' holds ' + hits + ' of ' + n + ' steps against ' + Math.round(model) + ' predicted');
        bins++;
      }
      let cells = 0;
      if (ready12) {
        quote12(pageOff12(7)).forEach(function (q) { bad.push('the share block: ' + q); });
        cells = count12(7);
        if (cells < 6) bad.push('only ' + cells + ' computed values of the share block were checked \u2014 too few for the rule to have seen it');
        const share = spansWith12(/^100 \* shareOutside\(0\.1\)$/);
        if (!share.length || Number(share[0].text) < 40.9 || Number(share[0].text) > 41.1) bad.push('the page does not print the share below 0.1 or above 0.9 as about 41%');
        const simShare = spansWith12(/^100 \* \(shareSim/);
        if (!simShare.length || Math.abs(Number(simShare[0].text) - outside) > 0.2) bad.push('the page\u2019s counted share ' + (simShare[0] ? simShare[0].text : 'missing') + ' is not within 0.2 of the formula');
        says12(bad, [
          ['says the rule is deterministic and the same start gives the same orbit', /The rule is deterministic:[^.]*same start always gives the same orbit, step for step, on every run/],
          ['says the detail is unpredictable and the shares predictable', /In detail the orbit is unpredictable; and yet the long-run shares are predictable/],
          ['gives the share below x as (2 ÷ π) arcsin √x', /share is \(2 \u00F7 \u03C0\) arcsin \u221Ax/],
          ['says a chaotic orbit at 3.6 keeps to two bands', /At r = 3\.6 the exponent is positive, so the orbit is chaotic; it never repeats\. It is not spread over the whole range/],
          ['says the bands are the two halves of the two-cycle that doubled', /the bands are the two halves of the two-cycle that doubled/],
          ['says chaos is not patternlessness', /Chaos is not patternlessness/]
        ]);
        ['bandLow', 'bandHigh', 'bandGapLow', 'bandGapHigh'].forEach(function (name) {
          const sp = spansWith12(new RegExp('^' + name + '\\(\\)$'));
          if (!sp.length) bad.push('the page does not print ' + name);
        });
        // the problems: every share problem asks for the formula's value
        ofKind12('lc-share').forEach(function (row) {
          const q = row[2].params, x = q.x;
          const v = q.form === 'below' ? REF12.share(x) : q.form === 'above' ? 1 - REF12.share(x) : q.form === 'between' ? REF12.share(x[1]) - REF12.share(x[0]) : 2 * REF12.share(x);
          if (!(Math.abs(row[2].answer - 100 * v) < 1e-9)) bad.push('lc-share seed ' + row[1] + ': the answer is ' + row[2].answer + '%, the formula gives ' + 100 * v);
        });
        // the lab: the pattern panel counts the share, the model gives it, and the same start run twice agrees
        let counted4 = 0, bands36 = 0;
        rowsOf12('lab-pattern').forEach(function (row) {
          const a = /it spends ([\d.]+)% of its time, against ([\d.]+)% predicted/.exec(row), g = /never enters the gap from ([\d.]+) to ([\d.]+)/.exec(row);
          if (a) { counted4++; if (!(Math.abs(Number(a[1]) - outside) < 0.6 && Math.abs(Number(a[2]) - outside) < 0.06)) bad.push('the lab says ' + a[1] + '% of the time below 0.1 or above 0.9 against ' + a[2] + '% predicted; the formula gives ' + MP.fmt(outside, 3)); }
          if (g) { bands36++; if (!(Math.abs(Number(g[1]) - BANDS.gapLow) < 0.003 && Math.abs(Number(g[2]) - BANDS.gapHigh) < 0.003)) bad.push('the lab says the orbit at 3.6 never enters the gap from ' + g[1] + ' to ' + g[2] + '; the reference ' + MP.fmt(BANDS.gapLow, 4) + ' to ' + MP.fmt(BANDS.gapHigh, 4)); }
        });
        if (!counted4) bad.push('no band above the pattern canvas counts the share of time below 0.1 or above 0.9 at r = 4');
        if (!bands36) bad.push('no band above the pattern canvas names the gap the r = 3.6 orbit never enters');
        if (readSet('lab-pattern-twice').join() !== 'all 20000 values agree') bad.push('the readout for running the same start twice printed ' + readSet('lab-pattern-twice').join(' / '));
      }
      report('module 12 \u00B7 (7) chaotic is not random: the shares are fixed (41.0% below 0.1 or above 0.9 at r = 4) and at 3.6 the chaos keeps to two bands (' + cells + ' page values, ' + bins + ' bins, ' + ofKind12('lc-share').length + ' share problems)',
        bad.length === 0,
        bad.length === 0
          ? '(2 \u00F7 \u03C0) arcsin \u221A0.1 doubled gives ' + MP.fmt(outside, 3) + '%, counting two million steps gives ' + MP.fmt(counted, 3) + '% and twenty bins of four hundred thousand steps each agree; at 3.6 the orbit, chaotic with \u03BB = ' + MP.fmt(runAt(3.6), 3) + ', keeps to ' + MP.fmt(BANDS.low, 4) + '\u2013' + MP.fmt(BANDS.gapLow, 4) + ' and ' + MP.fmt(BANDS.gapHigh, 4) + '\u2013' + MP.fmt(BANDS.high, 4)
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (8) a computer fakes order: in double precision the doubling map from 0.3 reaches exactly 0 at step 54 ---- */
    {
      const bad = MISSING12.slice();
      const z03 = REF12.doubleZero(0.3), z01 = REF12.doubleZero(0.1);
      if (!(z03 === 54 && z01 === 55)) bad.push('reference: by whole numbers the computer\u2019s doubling map reaches 0 from 0.3 at step ' + z03 + ' and from 0.1 at step ' + z01 + ', not 54 and 55');
      // the stored double, shifted left one digit at a time, is exactly 0 from that step on, and not before
      [0.3, 0.1].forEach(function (x0) {
        let x = x0;
        for (let i = 1; i <= 70; i++) { x = 2 * x - Math.floor(2 * x); if (i < REF12.doubleZero(x0) && x === 0) bad.push('reference: the computer\u2019s orbit from ' + x0 + ' is already 0 at step ' + i); }
        if (x !== 0) bad.push('reference: the computer\u2019s orbit from ' + x0 + ' is not 0 at step 70');
      });
      // the true orbit of 3/10: 0.6, 0.2, 0.4, 0.8, and of 1/10: 0.2, 0.4, 0.8, 0.6 \u2014 four values, never 0
      const orbitOf = function (num, den, n) { const o = []; let r = BigInt(num) % BigInt(den); for (let i = 0; i < n; i++) { r = (2n * r) % BigInt(den); o.push(Number(r) / den); } return o; };
      const t03 = orbitOf(3, 10, 400), t01 = orbitOf(1, 10, 400);
      if (!(t03.slice(0, 4).join() === '0.6,0.2,0.4,0.8' && t03[4] === 0.6 && t03.indexOf(0) < 0)) bad.push('reference: the true orbit of 3/10 is not the four-cycle 0.6, 0.2, 0.4, 0.8');
      if (!(t01.slice(0, 4).join() === '0.2,0.4,0.8,0.6' && t01.indexOf(0) < 0)) bad.push('reference: the true orbit of 1/10 is not the four-cycle 0.2, 0.4, 0.8, 0.6');
      if (REF12.binary(3, 10, 12) !== '010011001100') bad.push('reference: 3/10 in binary does not begin 0.010011001100');
      const OFFERED = [1, 2, 3, 4, 6, 7, 8, 9];
      OFFERED.forEach(function (k) { const o = orbitOf(k, 10, 8); if (!(o.slice(0, 4).every(function (v, i) { return v === o[i + 4]; }) && o.slice(1, 4).every(function (v) { return v !== o[0]; }) && o.indexOf(0) < 0)) bad.push('reference: the true orbit of 0.' + k + ' is not a four-cycle that never reaches 0'); });
      let cells = 0;
      if (ready12) {
        quote12(pageOff12(8)).forEach(function (q) { bad.push('the computer-orbit block: ' + q); });
        cells = count12(8);
        if (cells < 7) bad.push('only ' + cells + ' computed values of the computer-orbit block were checked \u2014 too few for the rule to have seen it');
        [['doubleZero(0.3)', '54'], ['doubleZero(0.1)', '55'], ['trueDouble(3, 10, 1)', '0.6'], ['trueDouble(3, 10, 2)', '0.2'], ['trueDouble(3, 10, 3)', '0.4'], ['trueDouble(3, 10, 4)', '0.8'], ['binaryOf(3, 10, 12)', '0.010011001100']].forEach(function (p) {
          const sp = spansWith12(new RegExp('^' + p[0].replace(/[(]/g, '\\(').replace(/[)]/g, '\\)') + '$'));
          if (!sp.length) bad.push('the page does not print ' + p[0]);
          sp.forEach(function (s) { if (s.text !== p[1]) bad.push(p[0] + ' is printed "' + s.text + '", not ' + p[1]); });
        });
        says12(bad, [
          ['says the decimal 0.3 repeats for ever in binary and its true orbit goes round four values and never reaches zero', /repeating for ever, so its true orbit goes round four values for ever[\s\S]*?never reaches zero/],
          ['says a computer stores the nearest binary fraction, which ends', /computer does not hold 0\.3\. It stores the nearest binary fraction, which ends after a finite number of digits/],
          ['says the orbit reaches exactly 0 at step 54 and stays there', /started from 0\.3 reaches exactly 0 at step 54 and stays there for ever/],
          ['says this is binary storage at work, not sensitive dependence', /effect of binary storage, not sensitive dependence/],
          ['says the orbit ran out of digits', /it ran out of digits/],
          ['says the computer\u2019s orbit from 0.1 reaches 0 at step 55', /computer['\u2019]s orbit from the stored 0\.1 reaches exactly 0 at step 55/],
          ['says the last panel shows both orbits', /last panel of the playground shows both/]
        ]);
        // the problems: a dyadic start\u2019s step of arrival is its own number of binary digits, and the decimal 0.3 is quoted truly
        ofKind12('lc-dyadic').forEach(function (row) {
          const q = row[2].params, text = plain12(row[2].prompt + ' ' + row[2].solution);
          if (q.form === 'zero' && row[2].answer !== REF12.doubleZero(q.m / Math.pow(2, q.p))) bad.push('lc-dyadic seed ' + row[1] + ': the computer reaches 0 at step ' + row[2].answer + ' from ' + q.m + '/' + Math.pow(2, q.p) + ', not ' + REF12.doubleZero(q.m / Math.pow(2, q.p)));
          const m = /0\.3[^.]*?computer(?:\u2019s)? orbit lands on exactly 0 at step (\d+)/.exec(text);
          if (!m || Number(m[1]) !== 54) bad.push('lc-dyadic seed ' + row[1] + ' does not say the computer\u2019s orbit from 0.3 lands on 0 at step 54');
          if (sentences12(text).some(function (sen) { return /true orbit[^.]*reaches 0/.test(sen) && !/never/.test(sen); })) bad.push('lc-dyadic seed ' + row[1] + ' says the true orbit reaches 0');
        });
        // the lab: every start offered is a decimal whose true orbit is a four-cycle; the computer\u2019s step is the reference\u2019s
        const offered = (html12.match(/data-fake-start="(\d)"/g) || []).map(function (s) { return Number(/(\d)/.exec(s)[1]); }).sort();
        if (offered.join() !== OFFERED.join()) bad.push('the last panel offers the starts ' + offered.map(function (k) { return '0.' + k; }).join(', ') + '; it offers no dyadic fraction, whose true orbit would reach 0 as well');
        const zeros = readSet('lab-fake-zero').map(Number).sort(function (a, b) { return a - b; });
        const wantZeros = OFFERED.map(function (k) { return REF12.doubleZero(k / 10); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
        if (zeros.join() !== wantZeros.join()) bad.push('the readout "step at which the computer\u2019s value is exactly 0" printed ' + zeros.join(', ') + '; the reference gives ' + wantZeros.join(', '));
        const fours = readSet('lab-fake-four');
        if (fours.length !== 4 || fours.some(function (v) { return !/^0\.[2468] \u2192 0\.[2468] \u2192 0\.[2468] \u2192 0\.[2468]$/.test(v); })) bad.push('the readout of the true orbit\u2019s four values printed ' + fours.join(' / '));
        // the canvas's own band names the step for each start drawn, in each of its caption lengths
        const drawn = {};
        rowsOf12('lab-fake-double').forEach(function (row) {
          const m = /2x mod 1 from 0\.(\d+)/.exec(row), z = /exactly 0 (?:from|at) step (\d+)/.exec(row);
          if (m && z) drawn['0.' + m[1]] = Number(z[1]);
        });
        OFFERED.forEach(function (k) {
          if (!(('0.' + k) in drawn)) bad.push('no band above the doubling-map canvas names the step for the start 0.' + k);
          else if (drawn['0.' + k] !== REF12.doubleZero(k / 10)) bad.push('the band above the doubling-map canvas says the computer\u2019s orbit from 0.' + k + ' lands on 0 at step ' + drawn['0.' + k] + '; by whole numbers it is step ' + REF12.doubleZero(k / 10));
        });
        if (!rowsOf12('lab-fake-double').some(function (row) { return /exactly 0 at step 54; the true orbit never reaches it/.test(row); })) bad.push('no band above the doubling-map canvas says the computer\u2019s orbit lands on 0 while the true orbit never does');
      }
      // module 05: the box that demonstrates the same map
      const box05 = page05 ? /<p data-doubling-computer="true">([\s\S]*?)<\/p>/.exec(page05.content) : null;
      if (!box05) bad.push('05-iteration.html has no paragraph on the computer\u2019s own orbit of the doubling map');
      else {
        const t05 = tidy(fill12(box05[1]));
        const step05 = MP.evalCalc('doublingZeroStep(0.1)');
        if (step05 !== z01) bad.push('module 05 says the computer\u2019s orbit from 0.1 reaches 0 at step ' + step05 + '; by whole numbers it is step ' + z01);
        if (!/from 0\.1 reads exactly 0 at step 55 and stays there for ever/.test(t05)) bad.push('module 05 does not say the computer\u2019s orbit from 0.1 reads exactly 0 at step 55 and stays there for ever');
        if (!/That is an effect of storage, not sensitive dependence/.test(t05)) bad.push('module 05 does not say this is storage, not sensitive dependence');
        const values = ['2*0.1', '2*0.2', '2*0.4', '2*0.8 - 1', '2*0.6 - 1'].map(function (e) { return MP.evalCalc(e); }), truth = [0.2, 0.4, 0.8, 0.6, 0.2];
        values.forEach(function (v, k) { if (Math.abs(v - truth[k]) > 1e-12) bad.push('module 05 prints ' + v + ' as the ' + (k + 1) + 'th value of the true orbit of 0.1'); });
      }
      report('module 12 \u00B7 (8) a computer fakes order: the doubling map in double precision reaches exactly 0 at step 54 from 0.3 and 55 from 0.1 (' + cells + ' page values, ' + ofKind12('lc-dyadic').length + ' dyadic problems, ' + (page05 ? 'module 05 checked' : 'module 05 missing') + ')',
        bad.length === 0,
        bad.length === 0
          ? '0.3 is stored as a binary fraction that ends; shifting it left leaves 0 at step ' + z03 + ', by whole numbers. Its true orbit 0.6 \u2192 0.2 \u2192 0.4 \u2192 0.8 never does; module 05\u2019s box says the same of 0.1 (step ' + z01 + ')'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (9) what the map is not: it keeps the range only for r \u2264 4, and it is not a model of a population ---- */
    {
      const bad = MISSING12.slice();
      const E = [[4.1, 3], [4.01, 16]].map(function (p) { return [p[0], REF12.exit(p[0], 0.3, 300), p[1]]; });
      E.forEach(function (p) { if (p[1] !== p[2]) bad.push('reference: the orbit from 0.3 at r = ' + p[0] + ' first leaves 0 to 1 at step ' + p[1] + ', not ' + p[2]); });
      // the range is kept exactly while r \u2264 4 and lost, from any ordinary start, soon after
      let kept = 0, lost = 0;
      for (let r = 0.5; r <= 4.0001; r += 0.05) { [0.1, 0.3, 0.7].forEach(function (x0) { let x = x0, ok = true; for (let i = 0; i < 2000; i++) { x = REF12.hump(r, x); if (!(x >= -1e-12 && x <= 1 + 1e-12)) { ok = false; break; } } if (ok) kept++; else bad.push('reference: at r = ' + MP.fmt(r, 3) + ' an orbit from ' + x0 + ' leaves the range'); }); }
      for (let r = 4.001; r <= 4.2; r += 0.001) { [0.1, 0.3, 0.7].forEach(function (x0) { if (REF12.exit(r, x0, 5000) > 0) lost++; else bad.push('reference: at r = ' + MP.fmt(r, 4) + ' an orbit from ' + x0 + ' has not left the range within 5000 steps'); }); }
      // the top of the hump is r \u00F7 4: it passes 1 exactly at r = 4
      if (!(REF12.hump(4, 0.5) === 1 && REF12.hump(4.0001, 0.5) > 1 && REF12.hump(3.9999, 0.5) < 1)) bad.push('reference: the top of the hump is not r \u00F7 4');
      let cells = 0, problems = 0;
      if (ready12) {
        quote12(pageOff12(9)).forEach(function (q) { bad.push('the range block: ' + q); });
        cells = count12(9);
        if (cells < 2) bad.push('only ' + cells + ' computed values of the range block were checked \u2014 too few for the rule to have seen it');
        E.forEach(function (p) { const sp = spansWith12(new RegExp('^exitAt\\(' + String(p[0]).replace(/[(]/g, '\\(').replace(/[)]/g, '\\)') + '\\)$')); if (!sp.length) bad.push('the page does not print the exit step at r = ' + p[0]); sp.forEach(function (s) { if (s.text !== String(p[2])) bad.push('the exit step at r = ' + p[0] + ' is printed "' + s.text + '", not ' + p[2]); }); });
        says12(bad, [
          ['says the hump keeps every value between 0 and 1 only while r \u2264 4', /keeps every value between 0 and 1 only while r \u2264 4/],
          ['says past that its top stands above 1', /Past that its top stands above 1/],
          ['says an orbit from 0.3 leaves at step 3 at r = 4.1', /at r = 4\.1 an orbit from 0\.3 leaves at step 3/],
          ['says an orbit from 0.3 leaves at step 16 at r = 4.01', /at r = 4\.01 at step 16/],
          ['says the map is not a description of real animal populations', /the map is not a description of real animal populations/],
          ['names Robert May, 1976, Nature and the paper\u2019s title', /Robert May used it in a paper of 1976 in Nature, \u201CSimple mathematical models with very complicated dynamics\u201D/],
          ['says the paper shows what a simple rule can do, not what a population does', /to show what a simple rule can do, not what any particular population does/],
          ['credits May, Li and Yorke, and Feigenbaum with their years', /May for the demonstration \( ?1976\), Li and Yorke for \u201Cperiod three implies chaos\u201D \( ?1975\), and Feigenbaum for the constant \( ?1978\)/]
        ]);
        // the page never says a real population follows the map
        sentences12(mainText12).forEach(function (sen) { if (/population/i.test(sen) && /follows? the map|is described by the map|obeys the map|the map models/i.test(sen) && !/not/.test(sen)) bad.push('a sentence says a population follows the map: "' + sen.trim().slice(0, 140) + '"'); });
        // the problems: an exit step is the reference\u2019s, and an orbit is said to run off exactly when r is past 4
        ofKind12('lc-exit-step').forEach(function (row) { problems++; const q = row[2].params; if (!(q.r > 4) || row[2].answer !== REF12.exit(q.r, q.x0, 40)) bad.push('lc-exit-step seed ' + row[1] + ': r = ' + q.r + ', x\u2080 = ' + q.x0 + ', answer ' + row[2].answer + '; the reference ' + REF12.exit(q.r, q.x0, 40)); });
        ofKind12('lc-fate').forEach(function (row) { problems++; const q = row[2].params, off = row[2].outcome === 'it runs off to infinity'; if (off !== (q.r > 4)) bad.push('lc-fate seed ' + row[1] + ': r = ' + q.r + ' is graded "' + row[2].outcome + '"'); });
        // the lab: past 4 the dial panel reads the step at which the orbit leaves
        if (!rowsOf12('lab-dial-series').some(function (row) { return /until the orbit left the picture, at step \d+/.test(row); })) bad.push('the dial panel never says an orbit left the picture');
      }
      report('module 12 \u00B7 (9) the hump keeps the range only while r \u2264 4: it is left at steps 3 and 16 for r = 4.1 and 4.01; not a model of a population; May 1976, Li\u2013Yorke 1975, Feigenbaum 1978 (' + cells + ' page values, ' + problems + ' problems)',
        bad.length === 0,
        bad.length === 0
          ? kept + ' orbits up to r = 4 stayed in the range for 2000 steps and ' + lost + ' orbits past it left within 5000; the page prints the exit steps 3 and 16 from its own function and credits the three papers by year'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (10) the promises other modules made are kept; links to modules 13 and 14 name only what they will cover ---- */
    {
      const bad = MISSING12.slice();
      const pages = {};
      (ctx && ctx.htmlFiles || []).forEach(function (f) { pages[f.rel] = tidy(fill12((/<main\b[\s\S]*<\/main>/.exec(f.content) || [0, f.content])[0])); });
      const PROMISES = [
        ['01: chaos takes differences as small as rounding noise and amplifies them', '01-numbers.html', /chaos takes differences this small[^.]*and amplifies them until they decide the answer/, /A positive exponent means that two starts a tiny distance apart fly apart/],
        ['01: the machine with one dial produces chaos', '01-numbers.html', /in module 12 a rule of this kind, with one dial, produces chaos/, /Turn the dial up and the rule goes from settling on one value to chaos/],
        ['01: the logistic map needs no wrap, lives between 0 and 1, and reuses stretch, then fold', '01-numbers.html', /logistic map does not wrap, but it does something similar: it stretches the numbers between zero and one, then folds them back/, /stretch, then fold back[\s\S]*No wrap is needed: the rule lives on the plain stretch between 0 and 1/],
        ['03: every step is predictable, the long run may not be', '03-functions.html', /Every single step is predictable, but module 12 shows that the long run may not be/, /The rule is deterministic[\s\S]*?In detail the orbit is unpredictable/],
        ['03: a different bend, f(x) = r\u00B7x(1 \u2212 x), an upside-down hump on [0, 1]', '03-functions.html', /Module 12 uses a different curve, f\(x\) = r\u00B7x\(1 \u2212 x\), an upside-down hump on \[0, 1\]/, /logistic map, x \u2190 r x\(1 \u2212 x\)[\s\S]*?x is a share of a ceiling, a pure number between 0 and 1/],
        ['04: module 12 turns the r = 1.9 dial', '04-exponentials.html', /Module 12 turns that dial/, /Turn the dial up and the rule goes from settling on one value to chaos/],
        ['05: an orbit that never repeats and never escapes', '05-iteration.html', /stay within bounds and never repeat, which is what module 12 is about/, /it never repeats/],
        ['05: module 12 turns the dial further', '05-iteration.html', /module 12 turns the dial further/, /Turn the dial up and the rule goes from settling on one value to chaos/],
        ['05: sensitive dependence is what module 12 is built on', '05-iteration.html', /sensitive dependence, and module 12 is built on it/, /Sensitive dependence/],
        ['05: module 12 shows both orbits side by side', '05-iteration.html', /Module 12 shows both orbits side by side/, /last panel of the playground shows both/],
        ['06: deterministic and unpredictable, made precise', '06-cellular-automata.html', /deterministic and still hard to predict\. Module 12 makes that combination precise/, /The rule is deterministic[\s\S]*?In detail the orbit is unpredictable/],
        ['06: chaos beginning where a dial crosses a threshold', '06-cellular-automata.html', /in module 12 chaos begins when a dial passes a certain value/, /Past the pile-up point the dial is chaotic/],
        ['09: turns the dial on the logistic map until it goes chaotic', '09-rates.html', /module 12 \(the logistic map & chaos\) turns the dial on the logistic map until it goes chaotic/, /Turn the dial up and the rule goes from settling on one value to chaos[\s\S]*?past that, chaos/],
        ['11: the cascade, the bifurcation diagram and Feigenbaum\u2019s constant are module 12\u2019s story', '11-dynamical-systems.html', /That is the period-doubling cascade; it draws the bifurcation diagram; and Feigenbaum['\u2019]s constant governs the spacing\. All three are module 12['\u2019]s story/, /The cascade of doublings[\s\S]*Feigenbaum['\u2019]s constant[\s\S]*The bifurcation diagram/],
        ['11: turns the dial on the hump through cycle after cycle until it goes chaotic', '11-dynamical-systems.html', /Module 12 \(the logistic map & chaos\) turns the dial on the hump through cycle after cycle until it goes chaotic/, /Turn the dial up and the rule goes from settling on one value to chaos[\s\S]*?cycle of period four/]
      ];
      // what modules 13 and 14 will cover, from the catalogue; and what must not be handed to either
      const cat = function (id) { return (ctx && ctx.MODULES || []).find(function (m) { return m.id === id; }) || null; };
      const stems = function (c) {
        return String(c.title + ' ' + c.short + ' ' + c.interactive).toLowerCase().replace(/[^a-z&\-]+/g, ' ').split(/\s+/).filter(function (w) { return w.length >= 4 && w.indexOf('&') < 0; })
          .map(function (w) { return w.replace(/s$/, ''); }).filter(function (w, i, a) { return a.indexOf(w) === i; });
      };
      const c13 = cat('13'), c14 = cat('14');
      const w13 = c13 ? stems(c13) : [], w14 = c14 ? stems(c14) : [];
      const has = function (text, stemsIn) { return stemsIn.some(function (w) { return text.toLowerCase().indexOf(w) >= 0; }); };
      const OWN12 = /chaos|chaotic|period-doubl|bifurcation|feigenbaum|logistic|lyapunov|orbit|cycle|dial|hump|exponent|doubling map|random/;
      let links = 0, on13 = 0, on14 = 0;
      if (c13 && c14) {
        sentences12(mainText12).forEach(function (sen) {
          const to13 = /\bmodules?\s+13\b/i.test(sen), to14 = /\bmodules?\s+14\b/i.test(sen);
          if (!to13 && !to14) return;
          links++;
          if (to13) { on13++; if (!has(sen, w13)) bad.push('a link to module 13 names nothing it will cover: "' + sen.trim().slice(0, 140) + '"'); if (has(sen, w14) || OWN12.test(sen)) bad.push('a link to module 13 hands it another module\u2019s topic: "' + sen.trim().slice(0, 140) + '"'); }
          if (to14) { on14++; if (!has(sen, w14)) bad.push('a link to module 14 names nothing it will cover: "' + sen.trim().slice(0, 140) + '"'); if (has(sen, w13) || OWN12.test(sen)) bad.push('a link to module 14 hands it another module\u2019s topic: "' + sen.trim().slice(0, 140) + '"'); }
          // each thing a link says the module covers is a thing the catalogue says it covers
          const items = /: ([^.]+)\.?\s*$/.exec(sen);
          if (items) items[1].split(/,|\band\b/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (item) { if (!has(item, to13 ? w13 : w14)) bad.push('a link names "' + item + '" for module ' + (to13 ? '13' : '14') + ', which its catalogue entry does not'); });
        });
      } else bad.push('catalogue entries 13 or 14 are missing: their links cannot be judged');
      if (ready12) {
        if (!on13 || !on14) bad.push('module 12 links to module 13 ' + on13 + ' times and to module 14 ' + on14 + ' times');
        PROMISES.forEach(function (p) {
          const text = pages[p[1]];
          if (text === undefined) { bad.push(p[1] + ' is missing: its promise cannot be read'); return; }
          if (!p[2].test(text)) bad.push(p[1] + ' no longer makes the promise "' + p[0] + '"');
          if (!p[3].test(readText12)) bad.push('the Read section of module 12 does not keep the promise "' + p[0] + '"');
        });
        // the page points forward by name, as the catalogue names the modules
        if (!/Module 13 \(game theory\)/.test(mainText12) || !/Module 14 \(networks & power laws\)/.test(mainText12)) bad.push('the page does not point forward to module 13 (game theory) and module 14 (networks & power laws) by name');
      }
      report('module 12 \u00B7 (10) the promises of modules 01, 03, 04, 05, 06, 09 and 11 are kept, and links to modules 13 and 14 name only what they will cover (' + PROMISES.length + ' promises, ' + links + ' links)',
        bad.length === 0,
        bad.length === 0
          ? PROMISES.map(function (p) { return p[0]; }).join('; ') + ' \u2014 each kept in the Read section; ' + links + ' sentences name modules 13 and 14, each naming only its catalogue\u2019s topics'
          : bad.slice(0, 4).join(' | '));
    }

    /* ---- 12 (units) every quantity prints its units ---- */
    {
      const bad = MISSING12.slice();
      let pageNumbers = 0, texts = 0, graded = 0, readouts = 0;
      if (ready12) {
        pageNumbers = numSpans(mainHtml12).length;
        unitProblems(mainHtml12).forEach(function (p) { bad.push('12-chaos.html prints a number without its unit: ' + p); });
        readoutProblems(mainHtml12).forEach(function (p) { bad.push('12-chaos.html: ' + p); });
        if (pageNumbers < 60) bad.push('only ' + pageNumbers + ' numbers were scanned on 12-chaos.html \u2014 too few for the rule to have seen the page');
        const seenIds = {};
        const BARE = /^(\u2248 ?)?[\u2212-]?[\d.]+(e-?\d+)?$|^(\u2248 ?)?[\u2212-]?[\d.]+ \u00D7 10[\u207B\u00B9\u00B2\u00B3\u2070-\u2079]+$|^10[\u207B\u2070-\u2079]+$|^\u2212\u221E$/;         // a bare number, a power of ten, or minus infinity
        const UNITS12 = { 'lab-dial-period-unit': 'steps per cycle', 'lab-dial-discarded-unit': 'steps', 'lab-dial-exit-unit': 'steps', 'lab-cascade-skipval-unit': 'steps', 'lab-cascade-kept-unit': 'values', 'lab-cascade-cols-unit': 'columns',
          'lab-exp-lambda-unit': 'per step', 'lab-pattern-outside-unit': '%', 'lab-pattern-model-unit': '%', 'lab-pattern-apart-unit': 'steps', 'lab-fake-pass-unit': 'steps', 'lab-fake-ten-unit': 'steps', 'lab-fake-zero-unit': 'steps' };
        const WORDS = {
          'lab-dial-fixed': /^none besides 0$/,
          'lab-dial-period': /^(?:none up to 64|none yet: still closing in)$/,
          'lab-dial-band': /^(?:the dial is at or below zero: nothing moves toward a rest point but zero itself|below 1: every orbit falls toward zero|at the first doubling value: the orbit closes in on the fixed point, too slowly to arrive in 6000 steps|below the first doubling value: the orbit settles onto the fixed point|between the doubling values r[\u2081-\u2085] and r[\u2082-\u2086]: the orbit settles onto a cycle of period (?:2|4|8|16|32)|between the last doubling value and the pile-up point: the orbit settles onto a cycle of period 64|past the pile-up point, inside a window of order: the orbit settles onto a cycle of period \d+|past the pile-up point and outside every window: chaotic, never settling and never leaving the range|beyond 4: the top of the hump stands above 1, and the orbit leaves the range|this exact start sits on a cycle of period \d+ that repels: it stays there, and an ordinary start nearby would not)$/,
          'lab-exp-kind': /^(?:a doubling value: the exponent is exactly 0|a cycle through the top of the hump: the exponent is minus infinity|the top of the dial: the exponent is ln 2 exactly|the orbit settles onto a cycle of period \d+: the exact average around it|(?:the orbit never settles|the orbit is settling, very slowly or onto a cycle longer than 64): the average over (?:three runs of ten million steps each, after ten thousand steps thrown away|a run of 60000 steps after 500 thrown away))$/,
          'lab-cascade-range': /^(?:the whole dial, from 2\.5 to 4|the first doublings, from 2\.9 to 3\.6|the doublings piling up, from 3\.4 to 3\.575|close to the pile-up point, from 3\.54 to 3\.5705|the period-3 window, from 3\.82 to 3\.86)$/,
          'lab-pattern-twice': /^(?:all 20000 values agree|the two runs differ)$/,
          'lab-pattern-bands': /^[\d.]+ to [\d.]+$/,
          'lab-fake-four': /^[\d.]+ \u2192 [\d.]+ \u2192 [\d.]+ \u2192 [\d.]+$/,
          'lab-fake-pass': /^none$/, 'lab-fake-zero': /^none$/
        };
        reads12.forEach(function (r) {
          const key = r[0] + '\u0001' + r[1];
          if (seenIds[key]) return;
          seenIds[key] = 1;
          if (String(r[1]).trim() === '') return;                  // a readout cleared before it is written
          if (!new RegExp('\\bid="' + r[0] + '"').test(html12)) { bad.push('the lab writes a readout ' + r[0] + ' that the page does not have'); return; }
          const m = new RegExp('<span class="num[^"]*"[^>]*>\\s*<span id="' + r[0] + '"[^>]*>([^<]*)</span>(\\s*[^<]{0,2})').exec(html12);
          if (!m) return;                                    // a label or a slider\u2019s value: no value slot of its own
          readouts++;
          if (/%/.test(m[2]) && /%/.test(r[1])) bad.push('the readout ' + r[0] + ' prints a second % sign: "' + r[1] + m[2].trim() + '"');
          const slot = /<span class="num[^"]*>\s*$/.exec(html12.slice(0, m.index));          // a value slot that prints its own unit
          const words = WORDS[r[0]];
          if (slot && !/data-unitless/.test(slot[0]) && !BARE.test(r[1]) && !(words && words.test(r[1]))) bad.push('the readout ' + r[0] + ' is written "' + r[1] + '": not a bare number (its unit is printed by the page)');
          if (slot && /data-unitless/.test(slot[0]) && !BARE.test(r[1]) && !(words && words.test(r[1]))) bad.push('the readout ' + r[0] + ' is written "' + r[1] + '": neither a number nor one of its known wordings');
        });
        // a unit the script writes is the one the page shows in that place, in the singular or the plural, or nothing beside a word
        const unitIds = {};
        reads12.forEach(function (r) {
          const id = r[0], said = String(r[1]).trim();
          if (!/-unit$/.test(id) || seenIds['unit ' + id + ' ' + said]) return;
          seenIds['unit ' + id + ' ' + said] = 1;
          const m = new RegExp('id="' + id + '"[^>]*>([^<]*)<').exec(html12), shown = m ? m[1].trim() : '';
          unitIds[id] = 1;
          if (said && said.replace(/s\b/, '') !== shown.replace(/s\b/, '')) bad.push('the lab writes the unit "' + said + '" into ' + id + ', where the page shows "' + shown + '"');
          if (!UNITS12[id]) bad.push('the lab writes a unit into ' + id + ', which this rule does not know');
          else if (shown !== UNITS12[id]) bad.push('the page shows "' + shown + '" in ' + id + ', not "' + UNITS12[id] + '"');
        });
        Object.keys(UNITS12).forEach(function (id) { if (!unitIds[id]) bad.push('the lab never writes the unit ' + id); });
        const unitFollows = function (after, unit) {
          const have = String(after).split(/\s+/), want = String(unit).split(/\s+/);
          const same = function (a, b) { a = String(a).replace(/s$/, ''); b = String(b).replace(/s$/, ''); return a === b; };
          return want.every(function (w, i) { return have[i] !== undefined && same(have[i], w); });
        };
        const esc = function (s) { return String(s).replace(/[.*+?^{}()|[\]\\]/g, '\\$&'); };
        probs12.forEach(function (row) {
          const p = row[2];
          [p.prompt, p.solution].forEach(function (t, i) {
            texts++;
            unitProblems(t).forEach(function (x) { bad.push('12/' + row[0] + ' seed ' + row[1] + ' ' + (i ? 'solution' : 'prompt') + ': ' + x); });
          });
          if (Array.isArray(p.outcomes)) return;
          graded++;
          const exp = expectedFor(p);
          if (!exp || p.unitless === true) return;
          if (typeof p.unit !== 'string' || !p.unit.trim()) { bad.push('12/' + row[0] + ' seed ' + row[1] + ': a quantity is asked for but the problem neither declares a unit nor is declared a pure number'); return; }
          const sol = plainText(p.solution);
          const needles = [exp.text, MP.fmt(exp.v), MP.fmtP(exp.v), MP.fmt(Number(exp.v.toPrecision(6))), MP.fmt(Number(exp.v.toPrecision(3))), MP.fmt(Number(exp.v.toPrecision(4)))].filter(Boolean);
          const re = new RegExp('(^|[^0-9.])(?:' + needles.map(esc).join('|') + ')\\s*([^\\s,.;)=\u00D7\u00F7+\u2212^\u2248]+(?:\\s+[^\\s,.;)=\u00D7\u00F7+\u2212^\u2248]+){0,2})(?![\\w/\u00B2\u00B3\u00B0])', 'g');
          let found = false, m;
          while (!found && (m = re.exec(sol)) !== null) found = unitFollows(m[2], p.unit);
          if (!found) bad.push('12/' + row[0] + ' seed ' + row[1] + ': the solution does not print the answer ' + MP.fmt(exp.v) + ' followed by its unit ("' + p.unit + '")');
        });
      }
      report('module 12 \u00B7 (units) every quantity prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded quantities, ' + readouts + ' lab readouts)',
        bad.length === 0,
        bad.length === 0
          ? 'every number on the page and in ' + texts + ' generated prompts and solutions carries a unit, is declared unitless, or sits inside a formula; every lab readout carries its unit in the static page and the script writes a bare number or one of its known wordings into each; every graded quantity declares its unit and its solution prints the answer with it, or is declared a pure number'
          : bad.slice(0, 4).join(' | '));
    }
  }

  /* ============================================================
     MODULE 13 — GAME THEORY
     Seven rules. The references are REF13's: equilibria from the definition, programs as rules over whole histories, scores
     worked backward from the last round (and by brute force over every history for short matches). Nothing is shared with
     the module's own code.
     ============================================================ */
  {
    const page13 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '13-game-theory.html'; }) || null;
    const mod13 = MP.registry['13'] || null, sim = mod13 && mod13.sim || null;
    const html13 = page13 ? page13.content : '';
    const reads13 = (ctx && ctx.labReads13) || [];
    const ready13 = !!(page13 && sim);
    const MISSING13 = (page13 ? [] : ['13-game-theory.html is missing']).concat(sim ? [] : ['module 13 is not registered with its simulations']);
    const tidy = function (s) { return plainText(String(s).replace(/&ensp;|&emsp;|&nbsp;/g, ' ').replace(/&amp;/g, '&')).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+([,.;:)!?])/g, '$1'); };
    const fill = function (html) {
      return String(html).replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>[\s\S]*?<\/span>/g, function (all, expr) {
        let v;
        try { v = MP.evalCalc(expr); } catch (e) { v = '?'; }
        return ' ' + (typeof v === 'number' ? MP.fmt(v, Number((/data-calc-digits="(\d+)"/.exec(all) || [0, 6])[1])) : String(v)) + ' ';
      });
    };
    const mainHtml13 = (/<main\b[\s\S]*<\/main>/.exec(html13) || [html13])[0];
    const readHtml13 = (/<section\b[^>]*\bid="read"[^>]*>[\s\S]*?(?=<section\b[^>]*\bid="play")/.exec(html13) || [''])[0];
    const mainText13 = tidy(fill(mainHtml13)), readText13 = tidy(fill(readHtml13));
    const says13 = function (bad, list) { list.forEach(function (p) { if (ready13 && !p[1].test(readText13)) bad.push('the Read section does not say it: ' + p[0]); }); };
    const near13 = function (a, b, tol) { return Math.abs(a - b) <= (tol || 1e-9) * Math.max(1, Math.abs(b)); };
    const NAMES = REF13.NAMES;

    /* ---- 13 (1) the equilibrium finder, against the definition, on every game with payoffs 0, 1 and 2: every kind of tie is among them ---- */
    {
      const bad = MISSING13.slice();
      let games = 0, points = 0, ranges = 0;
      if (sim) for (let k = 0; k < 6561; k++) {
        const d = [];
        for (let x = k, i = 0; i < 8; i++) { d.push(x % 3); x = Math.floor(x / 3); }
        const g = { TL: [d[0], d[4]], TR: [d[1], d[5]], BL: [d[2], d[6]], BR: [d[3], d[7]] };
        const found = sim.equilibria({ a: [[d[0], d[1]], [d[2], d[3]]], b: [[d[4], d[5]], [d[6], d[7]]] });
        // the mixes worth trying: the ends, the crossing point, and the middle of each stretch between them
        const tries = function (z) { const s = z > 0 && z < 1 ? [0, z, 1] : [0, 1], out = s.slice(); for (let i = 1; i < s.length; i++) out.push((s[i] + s[i - 1]) / 2); return out; };
        games++;
        if (!found.length) bad.push('the finder gives the game ' + d.join(' ') + ' no equilibrium');
        if (found.some(function (e) { return e.p[0] !== e.p[1] || e.q[0] !== e.q[1]; })) ranges++;
        tries(REF13.mixOfRow(g)).forEach(function (p) {
          tries(REF13.mixOfColumn(g)).forEach(function (q) {
            points++;
            const u = REF13.mean(g, 0, p, q), v = REF13.mean(g, 1, p, q), e = 1e-9;
            const is = u >= REF13.mean(g, 0, 1, q) - e && u >= REF13.mean(g, 0, 0, q) - e && v >= REF13.mean(g, 1, p, 1) - e && v >= REF13.mean(g, 1, p, 0) - e;
            const said = found.some(function (r) { return p >= r.p[0] - e && p <= r.p[1] + e && q >= r.q[0] - e && q <= r.q[1] + e; });
            if (is !== said) bad.push('game ' + d.join(' ') + ', Top ' + MP.fmt(p, 3) + ' and Left ' + MP.fmt(q, 3) + ': ' + (is ? 'an equilibrium the finder misses' : 'no equilibrium, but the finder says so'));
          });
        });
        const cells = sim.pureEquilibria({ a: [[d[0], d[1]], [d[2], d[3]]], b: [[d[4], d[5]], [d[6], d[7]]] }).map(function (c) { return sim.cellName(c[0], c[1]); }).sort().join();
        if (cells !== REF13.cells(g).sort().join()) bad.push('game ' + d.join(' ') + ': the pure equilibria are given as ' + (cells || 'none'));
      }
      // what the lab writes: a cell called an equilibrium is one that carries both marks, and the list names the same cells
      const state = {};
      let lists = 0;
      reads13.forEach(function (r) {
        state[r[0]] = String(r[1]);
        if (r[0] !== 'lab-table-pure') return;
        const both = [['00', 'Top\u2013Left'], ['01', 'Top\u2013Right'], ['10', 'Bottom\u2013Left'], ['11', 'Bottom\u2013Right']].filter(function (c) { return state['lab-table-ma' + c[0]] === 'best' && state['lab-table-mb' + c[0]] === 'best'; });
        lists++;
        if ((both.map(function (c) { return c[1]; }).join(' and ') || 'none') !== r[1]) bad.push('the lab lists "' + r[1] + '" beside marks for ' + (both.map(function (c) { return c[1]; }).join(' and ') || 'none'));
        both.forEach(function (c) { if (!/^equilibrium/.test(state['lab-table-note-' + c[0]] || '')) bad.push('a cell with both marks is not called an equilibrium: ' + c[1]); });
      });
      if (ready13 && lists < 50) bad.push('the table panel was only seen ' + lists + ' times');
      report('module 13 \u00B7 (1) every equilibrium is found, ranges included (' + games + ' games, ' + ranges + ' with a range, ' + points + ' pairs of mixes tried, ' + lists + ' lab lists)', bad.length === 0,
        bad.length === 0 ? 'on every two-by-two game with payoffs 0, 1 and 2 the finder\u2019s set is the set in which no pure strategy pays either player more' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (2) the tournament: exact scores, and every statement about who wins ---- */
    {
      const bad = MISSING13.slice();
      let matches = 0, brute = 0, replayed = 0, worst = 0;
      if (sim) {
        if (sim.PROGRAMS.map(function (p) { return p.name; }).join('|') !== NAMES.join('|')) bad.push('the programs are not the eight known ones, in order');
        else NAMES.forEach(function (a, i) {
          NAMES.forEach(function (b, j) {
            [[5, 0], [4, 0.1], [200, 0], [200, 0.01], [37, 0.2]].forEach(function (c) {
              const got = sim.match(i, j, c[0], c[1])[0], want = REF13.match(a, b, c[0], c[1]);
              matches++;
              worst = Math.max(worst, Math.abs(got - want));
              if (!near13(got, want)) bad.push(a + ' against ' + b + ' over ' + c[0] + ' rounds: ' + got + ', the reference gives ' + want);
              if (c[0] <= 5) { brute++; const all = REF13.brute(a, b, c[0], c[1]); if (!near13(want, all)) bad.push('reference: ' + a + ' against ' + b + ' is ' + want + ' backward and ' + all + ' over every history'); }
            });
          });
        });
        // the page's claims about the winners, each from the reference
        [[255, 5, 0, 'always defect'], [255, 200, 0, 'grim trigger'], [255, 200, 0.01, 'win-stay, lose-shift'], [119, 200, 0, 'tit for tat']].forEach(function (c) {
          const w = REF13.winner(c[0], c[1], c[2]);
          if (w !== c[3]) bad.push('reference: field ' + c[0] + ' over ' + c[1] + ' rounds is won by ' + w + ', not ' + c[3]);
        });
        // tit for tat never outscores its partner, and trails by at most one temptation, when nothing slips
        ['always cooperate', 'always defect', 'grim trigger', 'tit for two tats', 'win-stay, lose-shift', 'tit for tat', 'generous tit for tat', 'coin flip'].forEach(function (b) {
          [1, 2, 7, 50, 200].forEach(function (r) {
            const mine = r * REF13.match('tit for tat', b, r, 0), yours = r * REF13.match(b, 'tit for tat', r, 0);
            if (mine > yours + 1e-9 || yours - mine > 5 + 1e-9) bad.push('reference: over ' + r + ' rounds tit for tat scores ' + mine + ' against ' + yours + ' for ' + b);
          });
        });
      }
      // the two limits of those statements: with slips it can outscore its partner, and its score against itself falls with the length
      if (!(REF13.match('tit for tat', 'always cooperate', 200, 0.01) > REF13.match('always cooperate', 'tit for tat', 200, 0.01) + 0.01)) bad.push('reference: with slips tit for tat should outscore always cooperate');
      if (!(REF13.match('tit for tat', 'tit for tat', 200, 0.01) > REF13.match('tit for tat', 'tit for tat', 1000, 0.01) + 0.1)) bad.push('reference: with slips the score of tit for tat against itself should fall with the length');
      says13(bad, [
        ['short matches are won by always defect, long ones by grim trigger, slipping ones by win-stay, lose-shift', /three different winners: always defect in short matches, grim trigger in long ones, and win-stay, lose-shift once moves slip/],
        ['without grim trigger and the coin flip, tit for tat wins', /Leave out grim trigger and the coin flip, and the winner of the long matches is tit for tat\./],
        ['tit for tat never scores more than its partner, as long as nothing slips', /Tit for tat never scores more than its partner in a match without slips: it can only draw or lose by a little/],
        ['the scores with slips are those of matches of 200 rounds', /Slips are what hurt\. Take matches of 200 rounds again\./],
        ['the winner depends on the field', /its place depends on who the others are/],
        ['a copy of itself is among the opponents', /a copy of itself included/],
        ['Axelrod\u2019s first field', /1980 the political scientist Robert Axelrod[^.]*\. In all, 14 entries and a random program met in matches of 200 rounds/],
        ['Axelrod\u2019s second field', /This time 62 entries came, and tit for tat won again/],
        ['that tit for tat is best is said only to be denied', /retold as \u201Ctit for tat is the best strategy\u201D\. It is not\./],
        ['the programs do not count rounds', /These programs do not count rounds/]
      ]);
      const praise = mainText13.replace(/\u201Ctit for tat is the best strategy\u201D\. It is not\./, '');
      if (/tit for tat (?:is|was|remains) (?:the )?(?:best|optimal|unbeatable)/i.test(praise)) bad.push('the page calls tit for tat the best strategy');
      // the lab's own readouts, for every state in which all eight programs are entered
      const seen = {}, now = {};
      reads13.forEach(function (r) {
        now[r[0]] = String(r[1]);
        if (r[0] !== 'lab-arena-slip-val' || !/ of 8/.test(now['lab-arena-tit'] || '')) return;
        const rounds = Number(now['lab-arena-rounds-val']), slip = Number(now['lab-arena-slip-val']) / 100, key = rounds + '/' + slip;
        if (seen[key]) return;
        seen[key] = true;
        replayed++;
        const score = NAMES.map(function (nm) { return REF13.average(nm, NAMES, rounds, slip); }), top = Number(Math.max.apply(null, score).toFixed(9)), low = Number(Math.min.apply(null, score).toFixed(9));
        if (now['lab-arena-winner'] !== REF13.winner(255, rounds, slip)) bad.push('at ' + key + ' the lab names ' + now['lab-arena-winner'] + ' first; the reference, ' + REF13.winner(255, rounds, slip));
        if (now['lab-arena-top'] !== MP.fmt(top, 4) || now['lab-arena-low'] !== MP.fmt(low, 4)) bad.push('at ' + key + ' the lab gives ' + now['lab-arena-top'] + ' and ' + now['lab-arena-low'] + '; the reference ' + MP.fmt(top, 4) + ' and ' + MP.fmt(low, 4));
        const place = 1 + score.filter(function (v) { return v > score[2] + 1e-9; }).length, tied = score.filter(function (v) { return Math.abs(v - score[2]) <= 1e-9; }).length > 1;
        if (now['lab-arena-tit'] !== place + ' of 8' + (tied ? ', tied' : '')) bad.push('at ' + key + ' tit for tat is given place ' + now['lab-arena-tit'] + ', not ' + place);
      });
      if (ready13 && replayed < 30) bad.push('only ' + replayed + ' tournaments of the lab were replayed');
      report('module 13 \u00B7 (2) the tournament\u2019s scores are exact and its winners are the field\u2019s doing (' + matches + ' matches, ' + brute + ' over every history, ' + replayed + ' lab tournaments replayed)', bad.length === 0,
        bad.length === 0 ? 'largest difference ' + worst.toExponential(1) + '; always defect, grim trigger and win-stay, lose-shift each win one of the three tournaments, and the page calls no program the best' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (3) the crowd: one step, forty steps, the balance point, and what is said of each ---- */
    {
      const bad = MISSING13.slice(), now = {}, seen = {};
      let states = 0;
      const kinds = {};
      const step = function (s, x) { const a = x * (x * s[0] + (1 - x) * s[1]), b = (1 - x) * (x * s[2] + (1 - x) * s[3]); return a + b > 0 ? a / (a + b) : x; };
      reads13.forEach(function (r) {
        now[r[0]] = String(r[1]);
        if (r[0] !== 'lab-crowd-bb-val') return;
        const s = ['aa', 'ab', 'ba', 'bb'].map(function (k) { return Number(now['lab-crowd-' + k + '-val']); }), x0 = Number(now['lab-crowd-start-val']) / 100, key = s.join() + '/' + x0;
        if (seen[key]) return;
        seen[key] = true;
        states++;
        let x = x0;
        for (let k = 0; k < 40; k++) x = step(s, x);
        const say = function (id, want) { if (!near13(Number(now[id]), want, 6e-4) && Math.abs(Number(now[id]) - want) > 1e-6) bad.push('payoffs ' + s.join(', ') + ' from ' + 100 * x0 + '%: ' + id + ' reads ' + now[id] + ', the reference gives ' + want); };
        say('lab-crowd-one', 100 * step(s, x0));
        say('lab-crowd-end', 100 * x);
        const e = REF13.cross(s[1], s[0], s[3], s[2]), has = e > 0 && e < 1;
        if (has) say('lab-crowd-even', 100 * e);
        else if (now['lab-crowd-even'] !== (s[0] === s[2] && s[1] === s[3] ? 'every share' : 'none')) bad.push('payoffs ' + s.join(', ') + ': the balance point reads ' + now['lab-crowd-even']);
        // which way the crowd moves just beside the balance point, or from one half where there is none
        const d = has ? Math.min(e, 1 - e) / 50 : 0, up = has ? step(s, e + d) - (e + d) : step(s, 0.5) - 0.5, text = now['lab-crowd-kind'];
        const want = s.every(function (v) { return v === 0; }) ? /nobody earns anything/ : has ? (up > 0 ? /tipping point/ : /moves toward the share/) : up > 1e-15 ? /from any start A takes over/ : up < -1e-15 ? /from any start B takes over/ : /never move/;
        kinds[String(want)] = 1;
        if (!want.test(text)) bad.push('payoffs ' + s.join(', ') + ' are described as "' + text + '"');
      });
      if (ready13 && (states < 60 || Object.keys(kinds).length < 4)) bad.push('only ' + states + ' states of the crowd, of ' + Object.keys(kinds).length + ' kinds, were seen');
      says13(bad, [
        ['the rule that moves the shares', /next share = share \u00D7 its payoff \u00F7 the average payoff/],
        ['the stag hunt\u2019s balance point is a tipping point', /(?:equal|the same) at x = 3 \u00F7 4, which is 75 ?%[\s\S]*It is a tipping point/],
        ['in the hawk\u2013dove game the crowd returns to the mix', /hawk\u2013dove game[\s\S]*moves to a mix from either side and returns after a nudge/],
        ['the link to module 05', /a rule repeated again and again, as in module 05 \(sequences & iteration\)/]
      ]);
      report('module 13 \u00B7 (3) shares follow payoffs, and tipping points and stable mixes are told apart (' + states + ' states of the lab recomputed)', bad.length === 0,
        bad.length === 0 ? 'one generation, forty generations and the balance point agree with the reference in every state; each description matches the way the crowd moves beside the balance point' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (4) every computed number of the page, again from the reference ---- */
    {
      const bad = MISSING13.slice();
      const run = function (aa, ab, ba, bb, x, k) { for (let i = 0; i < k; i++) { const a = x * (x * aa + (1 - x) * ab), b = (1 - x) * (x * ba + (1 - x) * bb); x = a / (a + b); } return x; };
      const least = function (T, R, P, S, plans) { let lo = 0, hi = 1; for (let k = 0; k < 100; k++) { const w = (lo + hi) / 2; if (plans.every(function (f) { return R / (1 - w) >= f(T, R, P, S, w); })) hi = w; else lo = w; } return hi; };
      const ever = function (T, R, P, S, w) { return T + w * P / (1 - w); }, turns = function (T, R, P, S, w) { return (T + w * S) / (1 - w * w); };
      const FN13 = {
        gtMixRow: function (a, b, c, d) { return REF13.cross(c, a, d, b); }, gtMixCol: function (a, b, c, d) { return REF13.cross(b, a, d, c); },
        gtShare: run, gtEven: function (aa, ab, ba, bb) { return REF13.cross(ab, aa, bb, ba); },
        gtGrim: function (T, R, P) { return least(T, R, P, 0, [ever]); }, gtTit: function (T, R, P, S) { return least(T, R, P, S, [ever, turns]); },
        gtMatch: function (i, j, r, e) { return REF13.match(NAMES[i - 1], NAMES[j - 1], r, e); },
        gtAverage: function (i, m, r, e) { return REF13.average(NAMES[i - 1], REF13.field(m), r, e); }, gtWinner: function (m, r, e) { return REF13.winner(m, r, e); }
      };
      let spans = 0, own = 0;
      if (ready13) {
        const keep = {};
        const exprs = []; mainHtml13.replace(/data-calc="([^"]*)"/g, function (all, x) { exprs.push(x); return all; });
        const got = exprs.map(function (x) { return MP.evalCalc(x); });
        Object.keys(FN13).forEach(function (k) { keep[k] = MP.calcFns[k]; MP.calcFns[k] = FN13[k]; });
        try {
          exprs.forEach(function (x, i) {
            spans++;
            if (/gt[A-Z]/.test(x)) own++;
            const want = MP.evalCalc(x);
            if (typeof want === 'string' ? want !== got[i] : !near13(got[i], want)) bad.push(x + ' prints ' + got[i] + ', the reference gives ' + want);
          });
        } finally { Object.keys(keep).forEach(function (k) { MP.calcFns[k] = keep[k]; }); }
        exprs.forEach(function (x) { (x.match(/gt[A-Z]\w*/g) || []).forEach(function (f) { if (!FN13[f]) bad.push('the page uses ' + f + ', for which there is no reference'); }); });
        if (own < 35) bad.push('only ' + own + ' of the module\u2019s own computed numbers were found on the page');
        // each row of the tournament table computes the program it names
        (/data-tournament-table[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html13) || [0, ''])[1].replace(/<tr><td>([^<]*)<\/td>([\s\S]*?)<\/tr>/g, function (all, name, rest) {
          const args = rest.match(/gtAverage\([^)]*\)/g) || [], k = NAMES.indexOf(name) + 1;
          if (args.join() !== [[5, '0'], [200, '0'], [200, '0.01']].map(function (c) { return 'gtAverage(' + k + ', 255, ' + c[0] + ', ' + c[1] + ')'; }).join()) bad.push('the row of ' + name + ' computes ' + args.join(' and '));
          return all;
        });
      }
      report('module 13 \u00B7 (4) every computed number of the page agrees with the reference (' + spans + ' numbers, ' + own + ' from the module\u2019s own functions)', bad.length === 0,
        bad.length === 0 ? 'mixes from crossing lines, thresholds by bisection on the totals, shares step by step, scores from the last round backward' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (5) what the page says of its three games follows from the tables it prints ---- */
    {
      const bad = MISSING13.slice();
      const shown = function (key) {
        const m = new RegExp('data-game-table="' + key + '"[\\s\\S]*?</table>').exec(html13);
        const v = m ? (tidy(m[0].slice(m[0].indexOf('<tbody>'))).match(/\u2212?\d+/g) || []).map(function (x) { return Number(x.replace('\u2212', '-')); }) : [];
        if (v.length !== 8) { bad.push('the page prints no ' + key + ' table of eight payoffs'); return null; }
        return { TL: [v[0], v[1]], TR: [v[2], v[3]], BL: [v[4], v[5]], BR: [v[6], v[7]] };
      };
      if (ready13) {
        const D = shown('dilemma'), S = shown('stag'), P = shown('pennies');
        if (D) {
          if (REF13.cells(D).join() !== 'Bottom\u2013Right') bad.push('in the printed dilemma mutual defection is not the only equilibrium: ' + REF13.cells(D).join(' and '));
          if (!(D.BL[0] > D.TL[0] && D.BR[0] > D.TR[0] && D.TR[1] > D.TL[1] && D.BR[1] > D.BL[1])) bad.push('defecting is not dominant in the printed dilemma');
          if (!(D.TL[0] > D.BR[0] && D.TL[1] > D.BR[1] && 2 * D.TL[0] > D.BL[0] + D.TR[0])) bad.push('the printed table is not a prisoner\u2019s dilemma');
          if (D.BL[0] !== 5 || D.TL[0] !== 3 || D.BR[0] !== 1 || D.TR[0] !== 0) bad.push('the printed dilemma does not use the points 5, 3, 1 and 0 of the repeated game');
        }
        if (S && REF13.cells(S).join() !== 'Top\u2013Left,Bottom\u2013Right') bad.push('the printed stag hunt has the equilibria ' + REF13.cells(S).join(' and '));
        if (P) {
          if (REF13.cells(P).length) bad.push('the printed matching pennies has a pure equilibrium');
          if (!near13(REF13.mixOfColumn(P), 1 / 3) || !near13(REF13.mixOfRow(P), 1 / 2)) bad.push('the printed matching pennies is mixed ' + REF13.mixOfRow(P) + ' and ' + REF13.mixOfColumn(P));
          if (!near13(REF13.mean(P, 0, REF13.mixOfRow(P), REF13.mixOfColumn(P)), 1 / 3)) bad.push('Row\u2019s average in the printed matching pennies is not a third of a point');
        }
      }
      says13(bad, [
        ['an equilibrium is where neither gains by switching alone', /Neither gains by switching alone[^.]*\. That is a Nash equilibrium/],
        ['there may be more than one', /A game may have more than one equilibrium/],
        ['it need not be good', /An equilibrium need not be good for anyone/],
        ['a mix makes the other player indifferent', /your mix makes the other player indifferent/],
        ['Nash\u2019s theorem with its conditions', /Every game with finitely many players and choices has at least one equilibrium, once mixing is allowed/],
        ['grim trigger needs one half', /With these points that is 0\.5: another round must be at least as likely as not/],
        ['tit for tat needs two thirds', /another round with probability at least 2 \u00F7 3, about 0\.6667/],
        ['always defecting stays an equilibrium', /Two players who always defect are also in equilibrium, however likely another round is/],
        ['a known last round unravels cooperation', /If both know which round is the last, defecting is best in it[^.]*and so on back to the first/]
      ]);
      if (/tit for tat[^.]{0,80}(?:one half|0\.5\b)/i.test(readText13)) bad.push('grim trigger\u2019s threshold is given to tit for tat');
      report('module 13 \u00B7 (5) the page\u2019s statements follow from the games it prints', bad.length === 0,
        bad.length === 0 ? 'defecting is dominant in the printed dilemma, the stag hunt has two equilibria, matching pennies none without mixing; thresholds one half for grim trigger and two thirds for tit for tat' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (6) promises kept, links honest, catalogue entry as announced ---- */
    {
      const bad = MISSING13.slice();
      const text = function (rel) { const f = (ctx && ctx.htmlFiles || []).find(function (x) { return x.rel === rel; }); return f ? tidy(f.content) : ''; };
      const cat = function (id) { return (ctx && ctx.MODULES || []).find(function (m) { return m.id === id; }) || null; };
      const c13 = cat('13');
      if (!c13 || c13.built !== true) bad.push('catalogue entry 13 is not marked built: true');
      if (c13 && c13.prereqs.join() !== '07') bad.push('catalogue entry 13 has prereqs ' + c13.prereqs.join());
      if (!/A strategy in module 13 \(game theory\) is chosen for its expected value[^.]*its long-run average payoff against each reply/.test(text('07-probability.html'))) bad.push('module 07 no longer makes its promise');
      if (!/Module 13 \(game theory\) takes up several agents at once/.test(text('12-chaos.html'))) bad.push('module 12 no longer makes its promise');
      says13(bad, [
        ['07: a strategy is worth its expected value, its long-run average payoff', /worth its expected value from module 07 \(probability & expected value\), its long-run average payoff/],
        ['12: each agent\u2019s choice depends on the others', /what you get depends on what others choose as well as on your own choice/],
        ['12: payoffs, best responses and Nash equilibria', /payoffs[\s\S]*best response[\s\S]*Nash equilibrium/]
      ]);
      const links = readText13.split(/(?<=[.!?])\s+/).filter(function (s) { return /module 14/i.test(s); });
      if (ready13 && !links.length) bad.push('the page does not point forward to module 14');
      links.forEach(function (s) { if (!/module 14 \(networks & power laws\)/.test(s) || !/hubs|growth|structure/.test(s)) bad.push('a link to module 14 names nothing it will cover: "' + s.slice(0, 120) + '"'); });
      report('module 13 \u00B7 (6) the promises of modules 07 and 12 are kept, and the link to module 14 names only what it will cover', bad.length === 0,
        bad.length === 0 ? 'expected value as a strategy\u2019s long-run average payoff; agents whose results depend on each other; payoffs, best responses, Nash equilibria' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 13 (7) units, on the page, in every generated text and in every readout ---- */
    {
      const bad = MISSING13.slice();
      let pageNumbers = 0, texts = 0, graded = 0, readouts = 0;
      if (ready13) {
        pageNumbers = numSpans(mainHtml13).length;
        unitProblems(mainHtml13).forEach(function (p) { bad.push('13-game-theory.html prints a number without its unit: ' + p); });
        readoutProblems(mainHtml13).forEach(function (p) { bad.push('13-game-theory.html: ' + p); });
        if (pageNumbers < 60) bad.push('only ' + pageNumbers + ' numbers were scanned on 13-game-theory.html');
        const CELL = '(?:Top|Bottom)\u2013(?:Left|Right)', PROG = '(?:' + NAMES.join('|') + ')', NUM = '\u2212?[\\d.]+';
        const WORDS = {
          'lab-table-pure': '(?:none|' + CELL + '(?: and ' + CELL + ')*)',
          'lab-table-mixed': '(?:none|Row plays Top with probability ' + NUM + ', Column plays Left with probability ' + NUM + '|a tie makes a whole range: Top ' + NUM + '(?: to ' + NUM + ')? with Left ' + NUM + '(?: to ' + NUM + ')?(?:; Top ' + NUM + '(?: to ' + NUM + ')? with Left ' + NUM + '(?: to ' + NUM + ')?)*)',
          'lab-table-va': '(?:none|no single mix|' + NUM + ')', 'lab-table-vb': '(?:none|no single mix|' + NUM + ')', 'lab-table-va-unit': '(?:points)?', 'lab-table-vb-unit': '(?:points)?',
          'lab-table-dominant': 'Row: (?:Top|Bottom|none); Column: (?:Left|Right|none)',
          'lab-table-path': CELL + '(?: \u2192 ' + CELL + ')*(?:: nobody wants to move|, and round again for ever| \\((?:Row|Column) moves next\\))',
          'lab-crowd-even': '(?:none|every share|' + NUM + ')', 'lab-crowd-even-unit': '%?', 'lab-crowd-kind': '[A-Za-z][^\\d]+',
          'lab-arena-winner': PROG + '(?: and ' + PROG + ')*', 'lab-arena-last': PROG + '(?: and ' + PROG + ')*', 'lab-arena-tit': '(?:not entered|\\d of \\d(?:, tied)?)'
        };
        const done = {};
        reads13.forEach(function (r) {
          const id = r[0], said = String(r[1]), key = id + '\u0001' + said;
          if (done[key]) return;
          done[key] = 1;
          if (!new RegExp('\\bid="' + id + '"').test(html13)) { bad.push('the lab writes a readout ' + id + ' that the page does not have'); return; }
          if (/^lab-table-(?:m[ab]|note-)/.test(id)) { if (!/^(?:best|equilibrium|the players are here|equilibrium, the players are here)?$/.test(said)) bad.push('a cell of the table is marked "' + said + '"'); return; }
          readouts++;
          if (!new RegExp('^' + (WORDS[id] || NUM) + '$').test(said)) bad.push('the readout ' + id + ' is written "' + said + '": neither a number nor one of its known wordings');
        });
        // the units the page prints beside the bare numbers
        [['lab-table-va-unit', 'points'], ['lab-table-vb-unit', 'points'], ['lab-crowd-even-unit', '%']].forEach(function (u) { if (!new RegExp('id="' + u[0] + '">' + u[1] + '<').test(html13)) bad.push('the page does not show "' + u[1] + '" in ' + u[0]); });
        [['lab-arena-top', ' points per round'], ['lab-arena-low', ' points per round'], ['lab-crowd-now', '%'], ['lab-crowd-one', '%'], ['lab-crowd-end', '%'], ['lab-crowd-start-val', '%'], ['lab-arena-slip-val', '%']].forEach(function (u) {
          const m = new RegExp('id="' + u[0] + '">[^<]*</span>([^<]*)</span>').exec(html13);
          if (!m || m[1] !== u[1]) bad.push('the page prints "' + (m ? m[1] : '') + '" after ' + u[0] + ', not "' + u[1] + '"');
        });
        mod13.exercises.map(function (e) { return [e.id, e.gen]; }).concat(mod13.placementGens.map(function (g, i) { return ['placement ' + (i + 1), g]; })).forEach(function (pair) {
          for (let s = 1; s <= 200; s++) {
            const p = pair[1](MP.rng(s));
            if (!p) { bad.push('13/' + pair[0] + ' seed ' + s + ' gives no problem'); continue; }
            [p.prompt, p.solution].forEach(function (t) { texts++; unitProblems(t).forEach(function (x) { bad.push('13/' + pair[0] + ' seed ' + s + ': ' + x); }); if (/(?:^|[^\d.\u2212-])1 points\b/.test(tidy(t))) bad.push('13/' + pair[0] + ' seed ' + s + ' prints "1 points"'); });
            if (Array.isArray(p.outcomes)) continue;
            graded++;
            if (p.unitless === true) { if (p.unit) bad.push('13/' + pair[0] + ': a pure number carries a unit'); continue; }
            const v = expectedFor(p), needles = [v.text, MP.fmt(v.v), MP.fmt(Number(v.v.toPrecision(4)))].filter(Boolean).map(function (x) { return String(x).replace(/[.]/g, '\\.'); });
            if (!new RegExp('(?:^|[^0-9.])(?:' + needles.join('|') + ')\\s*' + (p.unit === '%' ? '%' : 'points?\\b')).test(tidy(p.solution))) bad.push('13/' + pair[0] + ' seed ' + s + ': the solution does not print ' + MP.fmt(v.v) + ' followed by "' + p.unit + '"');
          }
        });
      }
      report('module 13 \u00B7 (7) every quantity prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded quantities, ' + readouts + ' lab readouts)', bad.length === 0,
        bad.length === 0 ? 'payoffs in points, shares and slips in %, averages in points per round; every readout is a bare number beside its unit or one of its known wordings' : bad.slice(0, 4).join(' | '));
    }
  }
  /* ============================================================
     MODULE 14 — NETWORKS & POWER LAWS
     Eight rules. The references are REF14's: networks read from their links, laws from the balance of gains and losses.
     Statements about simulated networks must hold in every one of the page's twenty, and in others the page never drew.
     ============================================================ */
  {
    const page14 = (ctx && ctx.htmlFiles || []).find(function (f) { return f.rel === '14-networks.html'; }) || null;
    const mod14 = MP.registry['14'] || null, sim = mod14 && mod14.sim || null;
    const html14 = page14 ? page14.content : '', reads14 = (ctx && ctx.labReads14) || [];
    const ready14 = !!(page14 && sim);
    const MISSING14 = (page14 ? [] : ['14-networks.html is missing']).concat(sim ? [] : ['module 14 is not registered with its simulations']);
    const tidy = function (s) { return plainText(String(s).replace(/&ensp;|&emsp;|&nbsp;/g, ' ').replace(/&amp;/g, '&')).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+([,.;:)!?%])/g, '$1'); };
    const fill = function (html) {
      return String(html).replace(/<span\b[^>]*\bdata-calc="([^"]*)"[^>]*>[\s\S]*?<\/span>/g, function (all, expr) {
        let v;
        try { v = MP.evalCalc(expr); } catch (e) { v = '?'; }
        return ' ' + (typeof v === 'number' ? MP.fmt(v, Number((/data-calc-digits="(\d+)"/.exec(all) || [0, 6])[1])) : String(v)) + ' ';
      });
    };
    const mainHtml14 = (/<main\b[\s\S]*<\/main>/.exec(html14) || [html14])[0];
    const readHtml14 = (/<section\b[^>]*\bid="read"[^>]*>[\s\S]*?(?=<section\b[^>]*\bid="play")/.exec(html14) || [''])[0];
    const readText14 = tidy(fill(readHtml14));
    const says14 = function (bad, list) { list.forEach(function (p) { if (ready14 && !p[1].test(readText14)) bad.push('the Read section does not say it: ' + p[0]); }); };
    const near14 = function (a, b, tol) { return Math.abs(a - b) <= (tol || 1e-9) * Math.max(1, Math.abs(b)); };
    const RULES14 = ['chance', 'flat', 'grown'];
    const avg = function (list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; };
    const tally = function (g) { const d = new Array(g.n).fill(0); g.links.forEach(function (l) { d[l[0]]++; d[l[1]]++; }); return d; };
    const plainly = function (g, what, bad) {                               // no loops, no doubles, every end a node
      const seen = new Set();
      g.links.forEach(function (l) {
        if (!(l[0] >= 0 && l[1] < g.n && l[0] < l[1] && Number.isInteger(l[0]) && Number.isInteger(l[1]))) bad.push(what + ' has the link ' + l.join('\u2013'));
        const k = l[0] * g.n + l[1];
        if (seen.has(k)) bad.push(what + ' has the link ' + l.join('\u2013') + ' twice');
        seen.add(k);
      });
    };

    /* ---- 14 (1) each building rule builds what it says ---- */
    {
      const bad = MISSING14.slice();
      let nets = 0, worst = 0;
      if (sim) {
        [[20, 0], [20, 0.1], [50, 0.5], [200, 0.02], [12, 1]].forEach(function (c) {
          let total = 0;
          const each = {}, runs = 200;
          for (let s = 1; s <= runs; s++) { const g = sim.byChance(c[0], c[1], MP.rng(70000 + s)); nets++; plainly(g, 'a network joined by chance', bad); total += g.links.length; g.links.forEach(function (l) { const k = l.join(); each[k] = (each[k] || 0) + 1; }); }
          const pairs = c[0] * (c[0] - 1) / 2, want = pairs * c[1] * runs, sd = Math.sqrt(want * (1 - c[1]));
          if (Math.abs(total - want) > 4.5 * sd + 1e-9) bad.push('with p = ' + c[1] + ' on ' + c[0] + ' nodes, ' + total + ' links came up where ' + want + ' are expected');
          if (c[1] >= 0.1) for (let b = 1; b < c[0]; b++) for (let a = 0; a < b; a++) if (Math.abs((each[a + ',' + b] || 0) - runs * c[1]) > 6 * Math.sqrt(runs * c[1] * (1 - c[1])) + 1e-9) bad.push('with p = ' + c[1] + ' the pair ' + a + ',' + b + ' was joined ' + (each[a + ',' + b] || 0) + ' times in ' + runs);
        });
        [true, false].forEach(function (prefer) {
          [1, 2, 3, 4].forEach(function (m) {
            [5, 6, 40, 300].forEach(function (count) {
              if (count <= m) return;
              const g = sim.grown(count, m, prefer, MP.rng(count * 10 + m)), what = 'a network grown with m = ' + m;
              nets++;
              plainly(g, what, bad);
              if (g.links.length !== m * (m + 1) / 2 + m * (count - m - 1)) bad.push(what + ' to ' + count + ' nodes has ' + g.links.length + ' links');
              for (let v = m + 1; v < count; v++) if (g.links.filter(function (l) { return l[1] === v; }).length !== m) { bad.push(what + ': newcomer ' + v + ' brings another number of links'); break; }
              if (REF14.largest(count, g.links, {}) !== count) bad.push(what + ' falls apart');
              const more = sim.grown(count + 1, m, prefer, MP.rng(count * 10 + m));
              if (JSON.stringify(more.links.slice(0, g.links.length)) !== JSON.stringify(g.links)) bad.push(what + ' is rebuilt when one more node arrives');
            });
          });
          // the first choice that preference can tilt: with m = 1, nodes 0 and 1 are joined, 2 has chosen one of them, 3 chooses
          let hub = 0;
          for (let s = 1; s <= 4000; s++) { const l = sim.grown(4, 1, prefer, MP.rng(50000 + s)).links; if (l[2][0] === l[1][0]) hub++; }
          const p = prefer ? 1 / 2 : 1 / 3;
          if (Math.abs(hub / 4000 - p) > 4.5 * Math.sqrt(p * (1 - p) / 4000)) bad.push((prefer ? 'with' : 'without') + ' preference the node with two of the four ends was chosen in a share ' + hub / 4000 + ' of the runs, not ' + p.toFixed(3));
          // large networks against the law
          [1, 2, 4].forEach(function (m) {
            const share = {};
            for (let s = 1; s <= 12; s++) { nets++; tally(sim.grown(5000, m, prefer, MP.rng(81000 + 13 * s))).forEach(function (k) { share[k] = (share[k] || 0) + 1 / 60000; }); }
            [m + 1, m + 2, 2 * m + 2, 10, 15].forEach(function (k) {
              const got = Object.keys(share).reduce(function (t, d) { return t + (Number(d) >= k ? share[d] : 0); }, 0), want = REF14.tail(prefer ? 'grown' : 'flat', m, k), gap = Math.abs(got - want);
              worst = Math.max(worst, gap);
              if (gap > 0.004 + 5 * Math.sqrt(want / 60000)) bad.push('grown ' + (prefer ? 'with' : 'without') + ' preference, m = ' + m + ': a share ' + got.toFixed(4) + ' has ' + k + ' links or more, the law gives ' + want.toFixed(4));
            });
          });
        });
        [[30, 0], [30, 0.3], [100, 1], [500, 0.05]].forEach(function (c) {
          let moved = 0;
          for (let s = 1; s <= 20; s++) {
            const g = sim.ring(c[0], 2, c[1], MP.rng(600 + s));
            nets++;
            plainly(g, 'a ring', bad);
            if (g.links.length !== 2 * c[0]) bad.push('a ring of ' + c[0] + ' nodes has ' + g.links.length + ' links');
            moved += g.links.filter(function (l) { const d = l[1] - l[0]; return Math.min(d, c[0] - d) > 2; }).length;
          }
          const want = 40 * c[0] * c[1] * (c[0] - 5) / (c[0] - 1);
          if (c[1] === 0 ? moved : Math.abs(moved - want) > 5 * Math.sqrt(want) + 0.05 * want) bad.push('a ring of ' + c[0] + ' with a share ' + c[1] + ' swung has ' + moved + ' long links in 20 runs; about ' + want.toFixed(0) + ' are expected');
        });
      }
      report('module 14 \u00B7 (1) each rule builds the network it describes (' + nets + ' networks)', bad.length === 0,
        bad.length === 0 ? 'no loops or double links; pairs joined at the stated rate; each newcomer brings its links; shares of 5000-node networks within ' + worst.toFixed(4) + ' of the law of growth' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (2) the exact laws ---- */
    {
      const bad = MISSING14.slice();
      let points = 0;
      if (sim) {
        for (let m = 1; m <= 6; m++) for (let k = 1; k <= 120; k++) RULES14.forEach(function (r) {
          const got = r === 'chance' ? sim.tailChance(2 * m, k) : r === 'flat' ? sim.tailFlat(m, k) : sim.tailGrown(m, k), want = REF14.tail(r, m, k);
          points++;
          if (Math.abs(got - want) > (r === 'chance' ? 1e-8 * want : 1e-11)) bad.push(r + ', m = ' + m + ', k = ' + k + ': ' + got + ', the reference gives ' + want);
        });
        for (let c = 0; c <= 60; c++) { points++; if (!near14(sim.giant(c / 10), REF14.giant(c / 10), 1e-8)) bad.push('the giant piece at c = ' + c / 10 + ' is ' + sim.giant(c / 10) + ', not ' + REF14.giant(c / 10)); }
        // the giant piece as networks show it
        [0.5, 1.5, 2, 4].forEach(function (c) { const s = avg([1, 2, 3, 4, 5, 6].map(function (t) { const g = sim.byChance(4000, c / 3999, MP.rng(300 + t)); return REF14.largest(4000, g.links, {}) / 4000; })); if (Math.abs(s - REF14.giant(c)) > 0.02) bad.push('at ' + c + ' links per node the largest piece holds ' + s.toFixed(3)); });
        [[30, 1], [60, 2], [61, 2], [500, 2]].forEach(function (c) { points++; const g = sim.ring(c[0], c[1], 0, MP.rng(1)); if (!near14(sim.ringSteps(c[0], c[1]), REF14.trip(c[0], g.links).mean)) bad.push('the ring of ' + c[0] + ' has another average trip'); });
        for (let s = 1; s <= 40; s++) {
          const g = sim.byChance(30, 0.07, MP.rng(s)), f = REF14.facts(30, g.links); points++;
          if (sim.pieces(g)[0].length !== f.big || !near14(sim.linksAtAnEnd(sim.degrees(g)), f.next)) bad.push('seed ' + s + ': pieces or neighbours disagree');
        }
      }
      says14(bad, [
        ['the law of the tail', /share of nodes with at least k links is m\(m \+ 1\) \u00F7 \(k\(k \+ 1\)\)/],
        ['tail exponent 2, in module 08\u2019s sense', /tail exponent \u03B1 = 2 in the sense of module 08/],
        ['doubling divides by about 4', /Doubling k divides the share by about 4/],
        ['the other convention is one larger', /exactly k links, which is one larger\. Their 3 and our 2 describe the same network/],
        ['without preference the tail is exponential', /without preference its tail is exponential: every further link divides the share by the same factor, \(m \+ 1\) \u00F7 m/],
        ['the giant piece needs one link per node', /Below an average of 1 link per node there are only small pieces/],
        ['the equation of the giant piece', /S = 1 \u2212 e ?\u2212cS/],
        ['at 5 links the three differ by less than a factor of two', /At 5 links the three differ by less than a factor of two/]
      ]);
      const five = RULES14.map(function (r) { return REF14.tail(r, 2, 5); }), forty = RULES14.map(function (r) { return REF14.tail(r, 2, 40); });
      if (!(Math.max.apply(null, five) < 2 * Math.min.apply(null, five))) bad.push('reference: at 5 links the three differ by more than a factor of two');
      if (!(forty[2] > 1 / 300 && forty[0] < 1e-6 && forty[1] < 1e-6)) bad.push('reference: the statement about 40 links is false');
      if (!(REF14.giant(1.5) > 0.5)) bad.push('reference: at 1.5 links the giant piece is not more than half');
      if (100 * forty[0] >= 1e-6 || !/<td>[^/]*40 links<\/span><\/td><td class="r"><span class="num">under 0\.000001%<\/span>/.test(html14)) bad.push('the table\u2019s cell for 40 links by chance is not "under 0.000001%"');
      report('module 14 \u00B7 (2) tails, giant piece and distances follow their laws, and the page states them (' + points + ' values recomputed)', bad.length === 0,
        bad.length === 0 ? 'tails summed from the balance of growth, the giant piece by bisection and in 4000-node networks, trips step by step' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (3) losing nodes, and what the page claims of it, in every run ---- */
    {
      const bad = MISSING14.slice();
      let replays = 0, fresh = 0;
      if (sim) {
        const cut = function (g, order, f) { const gone = {}; for (let i = 0; i < Math.round(f * g.n); i++) gone[order[i]] = 1; return REF14.largest(g.n, g.links, gone); };
        const byLinks = function (g) { const d = tally(g); return d.map(function (k, i) { return [k, i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).map(function (p) { return p[1]; }); };
        const claims = function (rule, any, hubs, what) {                    // shares left at 5, 10, 20 and 30 per cent lost
          if (rule === 'flat') return;
          [0.05, 0.1, 0.2, 0.3].forEach(function (f, i) { if (any[i] < 1 - f - 0.09) bad.push(what + ', ' + rule + ': a random loss of ' + f + ' leaves only ' + any[i]); });
          if (rule === 'grown' ? hubs[2] > 0.15 : hubs[2] < 0.55) bad.push(what + ', ' + rule + ': losing the first fifth of the hubs leaves ' + hubs[2]);
        };
        RULES14.forEach(function (rule) {
          const runs = sim.trials(rule);
          if (runs.length !== 20) bad.push('there are ' + runs.length + ' runs of ' + rule + ', not twenty');
          runs.forEach(function (r, t) {
            if (r.g.n !== 1000 || r.order.slice().sort(function (a, b) { return a - b; }).some(function (v, i) { return v !== i; })) bad.push('run ' + t + ' does not lose each of a thousand nodes once');
            const hubs = byLinks(r.g), left = [[], []];
            [0, 0.05, 0.1, 0.2, 0.3, 0.55].forEach(function (f) {
              const a = cut(r.g, r.order, f), h = cut(r.g, hubs, f);
              replays += 2;
              if (r.any[Math.round(1000 * f)] !== a || r.hubs[Math.round(1000 * f)] !== h) bad.push(rule + ', run ' + (t + 1) + ', ' + f + ' lost: ' + r.any[Math.round(1000 * f)] + ' and ' + r.hubs[Math.round(1000 * f)] + ' are left, by searching ' + a + ' and ' + h);
              if (f > 0 && f < 0.5) { left[0].push(a / 1000); left[1].push(h / 1000); }
            });
            if (r.most !== Math.max.apply(null, tally(r.g))) bad.push('run ' + t + ' misreports its best-linked node');
            claims(rule, left[0], left[1], 'run ' + (t + 1));
          });
          // twenty networks the page never drew
          for (let s = 1; s <= 20; s++) {
            const rng = MP.rng(640000 + s), g = sim.network(rule, 1000, 2, rng), o = sim.anyOrder(1000, rng), h = byLinks(g), F = [0.05, 0.1, 0.2, 0.3];
            fresh++;
            claims(rule, F.map(function (f) { return cut(g, o, f) / 1000; }), F.map(function (f) { return cut(g, h, f) / 1000; }), 'another network');
          }
        });
        // a tree is cut up by random losses: well below what spare links keep
        const tree = avg([1, 2, 3, 4, 5, 6, 7, 8].map(function (s) { const rng = MP.rng(880 + s), g = sim.grown(1000, 1, true, rng); return cut(g, sim.anyOrder(1000, rng), 0.3) / 1000; }));
        if (!(tree < 0.5)) bad.push('grown trees keep ' + tree + ' after a random loss of 30%');
        // one swung link in a hundred cuts the trip to about a third, in rings the page never drew
        const third = avg([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (s) { return REF14.trip(500, sim.ring(500, 2, 0.01, MP.rng(7100 + s)).links).mean; })) / REF14.trip(500, sim.ring(500, 2, 0, MP.rng(1)).links).mean;
        if (!(third > 0.27 && third < 0.42)) bad.push('one link in a hundred cuts the trip to ' + third.toFixed(3) + ' of its length, not about a third');
      }
      says14(bad, [
        ['the order of loss is fixed at the start', /in order of the links they had at the start/],
        ['shares are of the original network', /as a share of the original 1000 nodes/],
        ['how many networks were averaged', /averaged over twenty simulated networks of each kind/],
        ['random losses cost little more than the nodes', /at random costs either network little more than the lost nodes themselves/],
        ['a tree has no second way round', /With a single link per newcomer the grown network is a tree[^.]*\. Then random losses cut it up as well/],
        ['a model, not a power grid', /a map of its links says nothing about that/],
        ['the breaking point by chance', /breaks when f = 1 \u2212 1 \u00F7 \(\u03BA \u2212 1\)[\s\S]*with 4 links per node it takes a loss of 75%/],
        ['for random losses only', /This holds for random losses only/],
        ['one link in a hundred', /One link in a hundred is enough to cut the trip to about a third/]
      ]);
      report('module 14 \u00B7 (3) what is left when nodes are lost, by searching what remains (' + replays + ' losses replayed, ' + fresh + ' networks the page never drew)', bad.length === 0,
        bad.length === 0 ? 'every count agrees; in every single network the page\u2019s statements about random losses and hubs hold' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (4) every computed number of the page, again, and with only the files its reader has ---- */
    {
      const bad = MISSING14.slice();
      const byLinks = function (g) { const d = tally(g); return d.map(function (k, i) { return [k, i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).map(function (p) { return p[1]; }); };
      const FN14 = {
        netGiant: REF14.giant, netTail: function (r, m, k) { return REF14.tail(RULES14[r - 1], m, k); },
        netRing: function (n, side) { const l = []; for (let a = 0; a < n; a++) for (let d = 1; d <= side; d++) l.push([a, (a + d) % n]); return REF14.trip(n, l).mean; },
        netShort: function (s) { return avg(sim.rings(s).map(function (g) { const t = REF14.trip(500, g.links); if (!t.whole) bad.push('a ring with a share ' + s + ' swung falls apart, and its average trip leaves pairs out'); return t.mean; })); },
        netLoss: function (r, hubs, f) { return avg(sim.trials(RULES14[r - 1]).map(function (t) { const gone = {}; (hubs ? byLinks(t.g) : t.order).slice(0, Math.round(1000 * f)).forEach(function (v) { gone[v] = 1; }); return REF14.largest(1000, t.g.links, gone) / 1000; })); },
        netMost: function (r) { return avg(sim.trials(RULES14[r - 1]).map(function (t) { return Math.max.apply(null, tally(t.g)); })); }
      };
      let spans = 0, own = 0;
      if (ready14) {
        const exprs = [], keep = {};
        mainHtml14.replace(/data-calc="([^"]*)"/g, function (all, x) { exprs.push(x); return all; });
        const got = exprs.map(function (x) { return MP.evalCalc(x); });
        Object.keys(FN14).forEach(function (k) { keep[k] = MP.calcFns[k]; MP.calcFns[k] = FN14[k]; });
        try {
          exprs.forEach(function (x, i) { spans++; if (/net[A-Z]/.test(x)) own++; const want = MP.evalCalc(x); if (!near14(got[i], want, 1e-7)) bad.push(x + ' prints ' + got[i] + ', the reference gives ' + want); });
        } finally { Object.keys(keep).forEach(function (k) { MP.calcFns[k] = keep[k]; }); }
        if (own < 35) bad.push('only ' + own + ' of the module\u2019s own computed numbers were found on the page');
        // the reader's browser loads core.js and m14.js, not the other modules: every number must work with those alone
        const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
        const box = { console: console }; box.globalThis = box; vm.createContext(box);
        ['core', 'm14'].forEach(function (f) { vm.runInContext(read('assets/js/' + f + '.js'), box); });
        exprs.forEach(function (x, i) { let v; try { v = box.MP.evalCalc(x); } catch (e) { v = NaN; } if (v !== got[i]) bad.push(x + ' does not work on the page itself: it needs another module\u2019s script'); });
        // each row of a table computes what its first cell says
        const rows = function (attr) { return ((new RegExp('data-' + attr + '[\\s\\S]*?<tbody>([\\s\\S]*?)</tbody>').exec(html14) || [0, ''])[1].match(/<tr>[\s\S]*?<\/tr>/g) || []); };
        const calcs = function (row) { return (row.match(/data-calc="[^"]*"/g) || []).map(function (x) { return x.slice(11, -1); }).join('; '); };
        const first = function (row) { return parseFloat(tidy(row)); };
        if (!/data-loss-table[\s\S]*?<thead><tr><th>Nodes lost<\/th><th class="r">Preference, any<\/th><th class="r">Preference, hubs first<\/th><th class="r">Chance, any<\/th><th class="r">Chance, hubs first<\/th>/.test(html14)) bad.push('the columns of the loss-table are not headed in the order they are computed');
        if (!/data-tail-table[\s\S]*?<thead><tr><th>At least<\/th><th class="r">Joined by chance<\/th><th class="r">Grown, choosing at random<\/th><th class="r">Grown, preferring the well linked<\/th>/.test(html14)) bad.push('the columns of the tail-table are not headed in the order they are computed');
        [['giant-table', 6, function (v) { return '100 * netGiant(' + v + ')'; }], ['ring-table', 5, function (v) { return 'netShort(' + v / 100 + ')'; }],
          ['tail-table', 4, function (v) { return (v === 40 ? [2, 3] : [1, 2, 3]).map(function (r) { return '100 * netTail(' + r + ', 2, ' + v + ')'; }).join('; '); }],
          ['loss-table', 4, function (v) { return [[3, 0], [3, 1], [1, 0], [1, 1]].map(function (c) { return '100 * netLoss(' + c.join(', ') + ', ' + v / 100 + ')'; }).join('; '); }]].forEach(function (t) {
          const r = rows(t[0]);
          if (r.length !== t[1]) bad.push('the ' + t[0] + ' has ' + r.length + ' rows');
          r.forEach(function (x) { if (calcs(x) !== t[2](first(x))) bad.push('the row "' + first(x) + '" of the ' + t[0] + ' computes ' + calcs(x)); });
        });
      }
      report('module 14 \u00B7 (4) every computed number of the page agrees with the reference, and needs no other module\u2019s script (' + spans + ' numbers, ' + own + ' from the module\u2019s own functions)', bad.length === 0,
        bad.length === 0 ? 'each table row computes what its first cell names; losses and trips recomputed on the same networks by searching them' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (5) the six-node network: text, drawing and claims agree ---- */
    {
      const bad = MISSING14.slice();
      if (ready14) {
        const box = (/data-small-network="true"[\s\S]*?<\/div>/.exec(html14) || [''])[0], said = /The links are ((?:[A-F]\u2013[A-F](?:, | and )?)+)\./.exec(tidy(box));
        const links = said ? said[1].split(/, | and /).map(function (l) { return [l.charCodeAt(0) - 65, l.charCodeAt(2) - 65]; }) : [];
        if (links.length !== 6) bad.push('the text lists ' + links.length + ' links');
        else {
          const spot = {}; box.replace(/<circle cx="(\d+)" cy="(\d+)" r="\d+"\/><text x="\d+" y="\d+">([A-F])<\/text>/g, function (all, x, y, name) { spot[x + ' ' + y] = name.charCodeAt(0) - 65; return all; });
          const drawn = []; box.replace(/<line x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"\/>/g, function (all, a, b, c, d) { drawn.push([spot[a + ' ' + b], spot[c + ' ' + d]].sort().join()); return all; });
          if (Object.keys(spot).length !== 6 || drawn.sort().join(' ') !== links.map(function (l) { return l.slice().sort().join(); }).sort().join(' ')) bad.push('the drawing and the text do not show the same links');
          const f = REF14.facts(6, links), d = REF14.table(6, links);
          if (f.degree.join() !== '4,2,2,1,2,1' || f.mean !== 2 || f.next !== 2.5 || d[3][5] !== 3) bad.push('degrees ' + f.degree.join() + ', average ' + f.mean + ', at the end of a link ' + f.next + ', D to F ' + d[3][5]);
          const rest = REF14.table(6, links.filter(function (l) { return l[0] !== 0 && l[1] !== 0; }));
          if ([1, 2, 3, 4, 5].map(function (i) { return rest[i].map(function (v, j) { return isFinite(v) ? 'ABCDEF'[j] : ''; }).join(''); }).join() !== 'BC,BC,D,EF,EF') bad.push('without A the pieces are others');
        }
      }
      says14(bad, [
        ['the degrees', /A has 4 links; B, C and E have 2 links each; D and F have 1 link each/], ['the count of ends', /4 \+ 3 \u00D7 2 \+ 2 \u00D7 1 = 12 links, which is twice the 6 links/], ['the path', /from D to F is D\u2013A\u2013E\u2013F, 3 steps/],
        ['the pieces', /Take A away and three pieces are left: B with C, E with F, and D alone/], ['the friends', /the plain average is 2 links, and the average at the end of a link is \(4\u00B2 \+ 3 \u00D7 2\u00B2 \+ 2 \u00D7 1\u00B2\) \u00F7 12 = 2\.5 links/]
      ]);
      report('module 14 \u00B7 (5) the six-node example is one network in text, drawing and numbers', bad.length === 0, bad.length === 0 ? 'links, degrees, path, pieces and the average at the end of a link all follow from the printed list' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (6) the lab's words and counts ---- */
    {
      const bad = MISSING14.slice(), now = {}, seen = {};
      let states = 0;
      const share = function (v) { return v === 0 ? '0' : 100 * v < 1e-6 ? 'under 0.000001' : MP.fmt(100 * v, 3); };
      reads14.forEach(function (r) {
        now[r[0]] = String(r[1]);
        if (r[0] !== 'lab-tails-grown-most') return;
        const m = Number(now['lab-tails-m-val']), k = Number(now['lab-tails-at-val']);
        states++;
        RULES14.forEach(function (rule) {
          const c = /^(\d+) nodes? of (\d+)$/.exec(now['lab-tails-' + rule + '-count']) || [0, NaN, NaN], N = Number(c[2]), v = REF14.tail(rule, m, k);
          if (now['lab-tails-' + rule + '-exact'] !== share(v)) bad.push(rule + ', m = ' + m + ', ' + k + ' links: the lab prints ' + now['lab-tails-' + rule + '-exact'] + '%, the reference ' + share(v));
          if (!(Math.abs(Number(c[1]) - N * v) <= 6 * Math.sqrt(N * v) + 0.05 * N * v + 4)) bad.push(rule + ', m = ' + m + ', ' + k + ' links: ' + c[1] + ' of ' + N + ' counted, about ' + (N * v).toFixed(1) + ' expected');
          if (Number(c[1]) > 0 !== Number(now['lab-tails-' + rule + '-most']) >= k) bad.push(rule + ': ' + c[1] + ' nodes with ' + k + ' links or more, but the most is ' + now['lab-tails-' + rule + '-most']);
        });
      });
      reads14.forEach(function (r) { now[r[0]] = String(r[1]); if (r[0] === 'lab-apart-top') { const l = Number(now['lab-apart-lost-val']); if (l >= Number(now['lab-apart-any-end']) && Number(now['lab-apart-any']) >= 5 || l < Number(now['lab-apart-hubs-end']) && Number(now['lab-apart-hubs']) < 5) seen[l] = now['lab-apart-any'] + ' and ' + now['lab-apart-hubs']; } });
      Object.keys(seen).forEach(function (l) { bad.push('with ' + l + '% lost, ' + seen[l] + '% are left, which contradicts the readout of when under a twentieth is left'); });
      if (ready14 && states < 60) bad.push('only ' + states + ' states of the tails panel were seen');
      report('module 14 \u00B7 (6) the lab\u2019s tables agree with the laws (' + states + ' states)', bad.length === 0, bad.length === 0 ? 'shares to the printed digit, counts within chance of them' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (7) promises kept, claims kept modest, and the end of the path ---- */
    {
      const bad = MISSING14.slice();
      const text = function (rel) { const f = (ctx && ctx.htmlFiles || []).find(function (x) { return x.rel === rel; }); return f ? tidy(f.content) : ''; };
      const c14 = (ctx && ctx.MODULES || []).find(function (m) { return m.id === '14'; }) || null;
      if (!c14 || c14.built !== true) bad.push('catalogue entry 14 is not marked built: true');
      if (c14 && (c14.prereqs.join() !== '07,08' || (c14.soft || []).join() !== '04,12')) bad.push('catalogue entry 14 builds on ' + c14.prereqs.join() + ' and ' + (c14.soft || []).join());
      if (!/random graphs of module 14 \(networks\) start from a single probability/.test(text('07-probability.html'))) bad.push('module 07 no longer makes its promise');
      if (!/its hubs and its growth/.test(text('13-game-theory.html'))) bad.push('module 13 no longer makes its promise');
      says14(bad, [
        ['07: one probability for every pair', /toss the same biased coin for every pair: joined with probability p, not joined otherwise/],
        ['08: a random node or a hub', /Nodes are lost at random \(\u201Cany\u201D\), or in order of the links/],
        ['08: a straight line is no proof', /A straight line is not a proof[\s\S]*over a short range many curves look straight/],
        ['08: rich get richer', /rich-get-richer rule of module 08 \(normal & heavy-tailed distributions\)/],
        ['10: the same equation as an epidemic\u2019s size', /final size of an epidemic in module 10 \(feedback & epidemics\), with c in the place of R\u2080/],
        ['13: neighbours, not everyone', /Module 13 \(game theory\) let anyone meet anyone/],
        ['Broido and Clauset, as published', /tested nearly a thousand networks[^.]*2019\. Strong evidence of a power tail was rare, and for most of the networks a log-normal tail fitted as well or better/],
        ['Travers and Milgram, with the letters that never came', /asked 296 people[^.]*\. 64 of the letters arrived, through 5\.2 people in between on average; the others were never finished/],
        ['a sketch of the world, not a measurement', /this is a sketch and not a measurement/],
        ['hubs are plain, a power law needs a test', /That their tail is a power law is a much stronger claim and needs a test/],
        ['a power tail does not prove preference', /even a true power tail does not show that preference made it/],
        ['what complexity means', /Simple parts, simple rules, and a whole that has to be studied for itself: that is what people mean by complexity/]
      ]);
      if (/six degrees/i.test(readText14)) bad.push('the page repeats "six degrees" as a fact');
      if (/module (?:1[5-9]|[2-9]\d)\b|next module/i.test(readText14)) bad.push('the last page points to a module after it');
      const read = function (rel) { return (ctx.sources && ctx.sources[rel]) || ctx.fs.readFileSync(ctx.ROOT + '/' + rel, 'utf8'); };
      const call = (/MPUI\.placement\([\s\S]*?\}\);/.exec(read('assets/js/m14.js')) || [''])[0], uiJs = read('assets/js/ui.js');
      if (!call || /\bnext:/.test(call)) bad.push('the last module\u2019s placement check names a next module');
      if (!/if \(!spec\.next\)[\s\S]{0,260}href: '#play'/.test(uiJs) || !/spec\.next \? 'skip ahead to the next module\.' : 'go straight to the playground\.'/.test(uiJs)) bad.push('the placement check has no wording for the last module');
      if (/still being written|in preparation/.test(text('index.html'))) bad.push('the home page still says that modules are being written');
      report('module 14 \u00B7 (7) the promises of modules 07, 08, 10 and 13 are kept, claims about real networks stay modest, and the path ends here', bad.length === 0,
        bad.length === 0 ? 'one probability for every pair; random losses against hubs; published findings in their published strength; no link past the last module' : bad.slice(0, 3).join(' | '));
    }

    /* ---- 14 (8) units, on the page, in every generated text and in every readout ---- */
    {
      const bad = MISSING14.slice();
      let pageNumbers = 0, texts = 0, graded = 0, readouts = 0;
      if (ready14) {
        pageNumbers = numSpans(mainHtml14).length;
        unitProblems(mainHtml14).forEach(function (p) { bad.push('14-networks.html prints a number without its unit: ' + p); });
        readoutProblems(mainHtml14).forEach(function (p) { bad.push('14-networks.html: ' + p); });
        if (pageNumbers < 100) bad.push('only ' + pageNumbers + ' numbers were scanned on 14-networks.html');
        const NUM = '[\\d.]+', done = {}, last = {};
        const WORDS = {
          'lab-build-links-unit': 'links?', 'lab-build-most-unit': 'links?', 'lab-build-next': '(?:no links yet|' + NUM + ')', 'lab-build-next-unit': '(?:links)?', 'lab-build-piece-unit': 'nodes? of \\d+', 'lab-build-steps': '(?:nowhere to go|' + NUM + ')', 'lab-build-steps-unit': '(?:steps?)?'
        };
        RULES14.forEach(function (r) { WORDS['lab-tails-' + r + '-exact'] = '(?:under 0\\.000001|' + NUM + ')'; WORDS['lab-tails-' + r + '-count'] = '\\d+ nodes? of \\d+'; });
        reads14.forEach(function (r) {
          const id = r[0], said = String(r[1]), key = id + '\u0001' + said;
          last[id] = said;
          // a count and the word after it agree in number
          const m = /^(lab-build-(?:links|most|steps|piece))-unit$/.exec(id);
          if (m && said && /^(?:link|node|step)(?: |$)/.test(said) !== (last[m[1]] === '1')) bad.push('the lab prints "' + last[m[1]] + ' ' + said + '"');
          if (done[key]) return;
          done[key] = 1;
          readouts++;
          if (/^(?:1 nodes|(?!1 )\d+ node) /.test(said)) bad.push('the lab prints "' + said + '"');
          if (!new RegExp('\\bid="' + id + '"').test(html14)) bad.push('the lab writes a readout ' + id + ' that the page does not have');
          else if (!new RegExp('^(?:' + (WORDS[id] || NUM) + ')$').test(said)) bad.push('the readout ' + id + ' is written "' + said + '": neither a number nor one of its known wordings');
        });
        [['lab-build-average', ' links'], ['lab-apart-any', '%'], ['lab-apart-hubs', '%'], ['lab-apart-any-end', '%'], ['lab-apart-hubs-end', '%'], ['lab-apart-top', ' links'], ['lab-apart-lost-val', '%'], ['lab-build-swing-val', '%']].concat(RULES14.map(function (r) { return ['lab-tails-' + r + '-exact', '%']; }), RULES14.map(function (r) { return ['lab-tails-' + r + '-most', ' links']; })).forEach(function (u) {
          const m = new RegExp('id="' + u[0] + '">[^<]*</span>([^<]*)</span>').exec(html14);
          if (!m || m[1] !== u[1]) bad.push('the page prints "' + (m ? m[1] : '') + '" after ' + u[0] + ', not "' + u[1] + '"');
        });
        mod14.exercises.map(function (e) { return [e.id, e.gen]; }).concat(mod14.placementGens.map(function (g, i) { return ['placement ' + (i + 1), g]; })).forEach(function (pair) {
          for (let s = 1; s <= 200; s++) {
            const p = pair[1](MP.rng(s));
            if (!p) { bad.push('14/' + pair[0] + ' seed ' + s + ' gives no problem'); continue; }
            [p.prompt, p.solution].forEach(function (t) { texts++; unitProblems(t).forEach(function (x) { bad.push('14/' + pair[0] + ' seed ' + s + ': ' + x); }); const one = /(?:^|[^\d.\u2212-])1 (?:links|nodes|steps|cards)\b/.exec(tidy(t)); if (one) bad.push('14/' + pair[0] + ' seed ' + s + ' prints "' + one[0].trim() + '"'); });
            if (Array.isArray(p.outcomes)) continue;
            graded++;
            if (p.unitless === true) { if (p.unit) bad.push('14/' + pair[0] + ': a pure number carries a unit'); continue; }
            const v = expectedFor(p), needles = [v.text, MP.fmt(v.v), MP.fmt(Number(v.v.toPrecision(4)))].filter(Boolean).map(function (x) { return String(x).replace(/[.]/g, '\\.'); });
            const unit = { '%': '%', links: 'links?\\b', nodes: 'nodes?\\b', steps: 'steps?\\b', cards: 'cards?\\b' }[p.unit];
            if (!unit) bad.push('14/' + pair[0] + ' is graded in "' + p.unit + '"');
            else if (!new RegExp('(?:^|[^0-9.])(?:' + needles.join('|') + ')\\s*' + unit).test(tidy(p.solution))) bad.push('14/' + pair[0] + ' seed ' + s + ': the solution does not print ' + MP.fmt(v.v) + ' followed by "' + p.unit + '"');
          }
        });
      }
      report('module 14 \u00B7 (8) every quantity prints its units (' + pageNumbers + ' numbers on the page, ' + texts + ' generated texts, ' + graded + ' graded quantities, ' + readouts + ' lab readouts)', bad.length === 0,
        bad.length === 0 ? 'links, nodes and steps in singular and plural, shares in %; every readout is a bare number beside its unit or one of its known wordings' : bad.slice(0, 4).join(' | '));
    }
  }
}
