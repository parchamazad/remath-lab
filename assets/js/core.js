// Required Notice: Copyright (c) 2026 Mahdi Parcham Azad. PolyForm Noncommercial License 1.0.0, see LICENSE.
/* ============================================================
   Remath Lab core — pure computation, no DOM.
   Runs in the browser (window.MP) and headlessly in Node's vm
   (scripts/check.mjs loads this file and every module's pure
   section). Every number shown on any page comes from here or
   from a module's pure section — never from handwritten text.
   ============================================================ */
(function (global) {
  'use strict';

  const MP = { version: '0.1.0' };

  /* ---------- deterministic RNG ---------- */

  // mulberry32: small, fast, seedable — same seed, same problems.
  MP.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  MP.rangeInt = function (rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  };

  MP.pick = function (rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  };

  /* ---------- formatting ---------- */

  // Round off binary-float noise (0.30000000000000004 -> 0.3).
  // Negatives print with a real minus sign (U+2212), never a hyphen.
  MP.fmt = function (x, sig) {
    if (typeof x !== 'number') return String(x);
    if (!isFinite(x)) return String(x);
    let s;
    if (Number.isInteger(x) && Math.abs(x) < 1e15) s = String(x);
    else s = String(Number(x.toPrecision(sig || 12)));
    return s.replace(/^-/, '\u2212');
  };

  // Like fmt, but negative values wear parentheses for mid-expression use:
  // 5 × (−3), k = 15 − (−4). Non-negative values print bare.
  MP.fmtP = function (x) {
    const s = MP.fmt(x);
    return (typeof x === 'number' && x < 0) ? '(' + s + ')' : s;
  };

  // A number too small or too large to read as a plain decimal, as
  // "mantissa × 10^exponent" with Unicode superscripts:
  // sci(0.000453, 3) → "4.53 × 10⁻⁴". (Numbers on a page stay data-calc:
  // an expression may return this text.)
  MP.sci = function (x, digits) {
    if (typeof x !== 'number') return String(x);
    if (!isFinite(x)) return String(x);
    if (x === 0) return '0';
    const d = Math.max(1, Math.min(12, Math.round(digits || 3)));
    let e = Math.floor(Math.log10(Math.abs(x)));
    let m = Number((x / Math.pow(10, e)).toPrecision(d));
    if (Math.abs(m) >= 10) { m = Number((m / 10).toPrecision(d)); e += 1; } // 9.996 rounded up to 10
    const supDigits = { '0': '\u2070', '1': '\u00B9', '2': '\u00B2', '3': '\u00B3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
    const sup = String(Math.abs(e)).split('').map(function (c) { return supDigits[c]; }).join('');
    return MP.fmt(m, d) + ' \u00D7 10' + (e < 0 ? '\u207B' : '') + sup;
  };

  MP.clamp = function (x, lo, hi) {
    return x < lo ? lo : x > hi ? hi : x;
  };

  MP.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  /* ---------- exact small-integer fraction helpers ---------- */
  /* Numerators/denominators stay well inside the safe-integer range,
     so Number arithmetic here is exact — and the checker re-derives
     every result through its own BigInt rational path. */

  function gcdNum(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }

  MP.gcd = gcdNum;

  // Reduced "n/d" (improper forms kept: 19/12), integers collapse to "n",
  // negatives carry a real minus sign. Denominator zero throws.
  MP.fracStr = function (n, d) {
    if (!Number.isInteger(n) || !Number.isInteger(d)) {
      throw new Error('frac needs integers');
    }
    if (d === 0) throw new Error('zero denominator');
    if (n === 0) return '0';
    const g = gcdNum(n, d);
    n /= g;
    d /= g;
    if (d < 0) { n = -n; d = -d; }
    const s = d === 1 ? String(n) : n + '/' + d;
    return s.replace(/^-/, '\u2212');
  };

  // Exact small-integer ratio → terminating decimal when the reduced
  // denominator is built from 2s and 5s (printed in full, it terminates),
  // otherwise the reduced fraction ("−2/3"): non-terminating decimals are
  // never printed as decimals by solutions.
  MP.ratioText = function (num, den) {
    if (!Number.isInteger(num) || !Number.isInteger(den) || den === 0) {
      throw new Error('ratio needs integers and a nonzero denominator');
    }
    if (num === 0) return '0';
    const g = gcdNum(num, den);
    let n = num / g;
    let d = den / g;
    if (d < 0) { n = -n; d = -d; }
    let dd = d;
    let a = 0;
    let b5 = 0;
    while (dd % 2 === 0) { dd /= 2; a++; }
    while (dd % 5 === 0) { dd /= 5; b5++; }
    if (dd !== 1 || Math.max(a, b5) > 15) return MP.fracStr(num, den);
    const neg = n < 0;
    const abs = n < 0 ? -n : n;
    let out = String(Math.floor(abs / d));
    let rem = abs % d;
    if (rem !== 0) {
      out += '.';
      const len = Math.max(a, b5);
      for (let k = 0; k < len && rem !== 0; k++) {
        rem *= 10;
        out += Math.floor(rem / d);
        rem %= d;
      }
    }
    return (neg ? '\u2212' : '') + out;
  };

  // Significant digits of a plain typed decimal: "−0.67" → 2, "0.670" → 3,
  // "0.0067" → 2, "120" → 3, "16.67%" → 4, "7/9" → 0 (not a decimal literal).
  MP.sigDigits = function (raw) {
    const s = String(raw).replace(/[\s\u2212-]/g, '').replace(/%$/, '');
    if (!/^\d*\.?\d+$/.test(s)) return 0;
    const t = s.replace('.', '');
    const first = t.search(/[1-9]/);
    if (first < 0) return 0;
    return t.length - first;
  };

  // True when the value prints exactly within 6 significant digits — such
  // answers must be typed exactly; rounding acceptance is reserved for
  // non-terminating (or longer) expansions.
  MP.terminatingShort = function (x) {
    if (!isFinite(x)) return false;
    if (Number.isInteger(x)) return true;
    return x === Number(x.toPrecision(6));
  };

  // True when u matches the true answer rounded to the significant digits
  // the learner actually gave — and only for answers whose expansion does
  // not terminate within 6 significant digits (those must be exact), and
  // only at two or more significant digits: −0.67 for −2/3 is right;
  // −0.7, 0.3, 0.1-for-0.125 and 3-for-2.6 are not.
  MP.roundsTo = function (u, answer, raw) {
    const s = MP.sigDigits(raw);
    if (s < 2 || s > 12) return false;
    if (!isFinite(u) || !isFinite(answer)) return false;
    if (MP.terminatingShort(answer)) return false;
    return MP.fmt(Number(answer.toPrecision(s))) === MP.fmt(u);
  };

  // How an engine accepts a typed answer — the ONE place the rule lives, so
  // both engines and the checker agree by construction:
  //   'exact'   right to 12 significant digits, or within tolerance
  //   'rounded' right at the precision the learner gave (see roundsTo)
  //   ''        wrong
  MP.howAccepted = function (u, answer, raw, tol) {
    if (typeof u !== 'number' || !isFinite(u) || !isFinite(answer)) return '';
    if (MP.fmt(u) === MP.fmt(answer) || Math.abs(u - answer) <= tol) return 'exact';
    return MP.roundsTo(u, answer, raw) ? 'rounded' : '';
  };

  // A probability asked "as a percentage": "16.67" means 16.67%. A value that
  // fails as a probability is read again as a percentage — unless it was
  // already typed with a % sign.
  MP.howAcceptedPercent = function (u, answer, raw, tol) {
    const direct = MP.howAccepted(u, answer, raw, tol);
    if (direct) return direct;
    if (/%/.test(String(raw))) return '';
    return MP.howAccepted(u / 100, answer, raw, tol);
  };

  // How a problem accepts a typed number. A problem marked `percent` stores a fraction (see above); one whose unit
  // is % stores the percentage itself, so "16.67" and "16.67%" are the same answer to it.
  MP.accept = function (prob, u, raw, tol) {
    if (prob.percent) return MP.howAcceptedPercent(u, prob.answer, raw, tol);
    return MP.howAccepted(prob.unit === '%' && /%/.test(String(raw)) ? 100 * u : u, prob.answer, raw, tol);
  };

  // True when the answer appears in the text as a standalone number —
  // generators rejection-sample to avoid prompts that give themselves away.
  MP.standaloneNum = function (text, v) {
    const esc = MP.fmt(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^0-9.])' + esc + '(?![0-9])').test(text);
  };

  /* ---------- distribution functions (module 08) ---------- */
  /* erf by its Maclaurin series where that converges gently; erfc by a
     continued fraction for larger arguments, so small tail probabilities
     keep their RELATIVE accuracy (1 − Φ(5) must not be a subtraction of
     nearly equal numbers). Agrees with libm to about 1e-14 relative. */
  const SQRT_PI = Math.sqrt(Math.PI);
  function erfSeries(x) {
    let term = x, sum = x;
    for (let n = 0; n < 200; n++) {
      const next = -term * x * x / (n + 1) * (2 * n + 1) / (2 * n + 3);
      sum += next;
      term = next;
      if (Math.abs(next) < 1e-17 * Math.abs(sum)) break;
    }
    return 2 / SQRT_PI * sum;
  }
  function erfcFrac(x) {
    // erfc(x) = e^(−x²)/(√π·x) · 1/(1 + (1a)/(1 + (2a)/(1 + (3a)/(1 + …)))),  a = 1/(2x²)
    const a = 1 / (2 * x * x);
    let d = 1;
    for (let k = 400; k >= 1; k--) d = 1 + (k * a) / d;
    return Math.exp(-x * x) / (SQRT_PI * x * d);
  }
  MP.erfc = function (x) {
    if (x >= 0) return x <= 1.5 ? 1 - erfSeries(x) : erfcFrac(x);
    return 2 - MP.erfc(-x);
  };
  MP.erf = function (x) { return 1 - MP.erfc(x); };
  // Standard normal: density, cumulative distribution and its inverse
  MP.normpdf = function (z) { return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI); };
  MP.normcdf = function (z) { return 0.5 * MP.erfc(-z / Math.SQRT2); };
  MP.norminv = function (p) {
    if (!(p > 0 && p < 1)) throw new Error('norminv needs a probability strictly between 0 and 1');
    let lo = -40, hi = 40, z = p >= 0.5 ? 1 : -1;
    for (let it = 0; it < 200; it++) {
      const e = MP.normcdf(z) - p;
      if (e > 0) hi = z; else lo = z;           // keep the root bracketed
      let next = z - e / MP.normpdf(z);        // Newton, falling back to bisection
      if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
      const done = Math.abs(next - z) <= 1e-16 * Math.max(1, Math.abs(z));
      z = next;
      if (done) break;
    }
    return z;
  };

  // Lognormal: ln X ~ Normal(mu, sigma). The tail is evaluated as a single
  // cumulative value, never as 1 − (nearly 1).
  function lnArgs(x, mu, sigma) {
    if (!(x > 0) || !(sigma > 0)) throw new Error('lognormal needs x > 0 and sigma > 0');
    return (Math.log(x) - mu) / sigma;
  }
  MP.lncdf = function (x, mu, sigma) { return MP.normcdf(lnArgs(x, mu, sigma)); };
  MP.lntail = function (x, mu, sigma) { return MP.normcdf(-lnArgs(x, mu, sigma)); };
  MP.lninv = function (p, mu, sigma) {
    if (!(sigma > 0)) throw new Error('lognormal needs sigma > 0');
    return Math.exp(mu + sigma * MP.norminv(p));
  };
  MP.lnmean = function (mu, sigma) { return Math.exp(mu + 0.5 * sigma * sigma); };
  MP.lnsd = function (mu, sigma) {
    const s2 = sigma * sigma;
    return Math.sqrt((Math.exp(s2) - 1) * Math.exp(2 * mu + s2));
  };

  /* Pareto with tail exponent alpha and scale xm, the convention module 08
     states: P(X > x) = (xm/x)^alpha for x ≥ xm. Mean, variance and the top
     share are "∞" (a string, printed as such) exactly where they fail to
     exist: the mean for alpha ≤ 1, the variance for alpha ≤ 2. */
  function paretoArgs(alpha, xm) {
    if (!(alpha > 0) || !(xm > 0)) throw new Error('Pareto needs alpha > 0 and xm > 0');
  }
  MP.paretoTail = function (alpha, xm, x) {
    paretoArgs(alpha, xm);
    if (!(x > 0)) throw new Error('Pareto needs x > 0');
    return x <= xm ? 1 : 1 / Math.pow(x / xm, alpha);
  };
  // the value that a fraction p of draws exceeds
  MP.paretoQuantile = function (alpha, xm, p) {
    paretoArgs(alpha, xm);
    if (!(p > 0 && p < 1)) throw new Error('paretoQuantile needs a probability strictly between 0 and 1');
    return xm * Math.exp(-Math.log(p) / alpha);
  };
  MP.paretoMean = function (alpha, xm) { paretoArgs(alpha, xm); return alpha > 1 ? alpha * xm / (alpha - 1) : '∞'; };
  MP.paretoVar = function (alpha, xm) {
    paretoArgs(alpha, xm);
    return alpha > 2 ? xm * xm * alpha / ((alpha - 1) * (alpha - 1) * (alpha - 2)) : '∞';
  };
  MP.paretoMedian = function (alpha, xm) { paretoArgs(alpha, xm); return xm * Math.exp(Math.LN2 / alpha); };
  // share of the total held by the top fraction p (alpha > 1); for alpha ≤ 1
  // the total has no average and the top's share tends to 1 as samples grow
  MP.paretoTopShare = function (alpha, p) {
    paretoArgs(alpha, 1);
    if (!(p > 0 && p < 1)) throw new Error('paretoTopShare needs a fraction strictly between 0 and 1');
    return alpha > 1 ? Math.exp((1 - 1 / alpha) * Math.log(p)) : '→ 1';
  };
  // the tail exponent at which the top fraction p holds `share` of the total
  MP.paretoAlphaFor = function (share, p) {
    if (!(share > 0 && share < 1) || !(p > 0 && p < 1)) throw new Error('paretoAlphaFor needs a share and a fraction strictly between 0 and 1');
    return 1 / (1 - Math.log(share) / Math.log(p));
  };

  /* Sums of n fair dice: exact counts. 6^20 < 2^53, so the integers stay
     exact up to twenty dice. */
  MP.diceWays = function (n) {
    if (!Number.isInteger(n) || n < 1 || n > 20) throw new Error('diceWays needs 1 to 20 dice');
    let ways = [1];
    for (let d = 0; d < n; d++) {
      const next = new Array(ways.length + 6).fill(0);
      for (let k = 0; k < ways.length; k++) {
        if (!ways[k]) continue;
        for (let f = 1; f <= 6; f++) next[k + f] += ways[k];
      }
      ways = next;
    }
    return ways;
  };
  MP.diceSumCount = function (n, s) {
    if (!Number.isInteger(s)) throw new Error('diceSumCount needs an integer sum');
    const ways = MP.diceWays(n);
    return s < 0 || s >= ways.length ? 0 : ways[s];
  };
  MP.diceSumCdf = function (n, s) {
    let c = 0;
    for (let k = 0; k <= s; k++) c += MP.diceSumCount(n, k);
    return c / Math.pow(6, n);
  };
  MP.diceSumTail = function (n, s) { return 1 - MP.diceSumCdf(n, s - 1); };
  MP.diceMean = function (n) { return 3.5 * n; };
  MP.diceSd = function (n) { return Math.sqrt(35 * n / 12); };

  // Least-squares line through the lognormal tail on log-log axes between
  // x1 and x2: slope, intercept and r² of ln S(x) against ln x.
  MP.lnTailFit = function (mu, sigma, x1, x2) {
    if (!(sigma > 0) || !(x1 > 0) || !(x2 > x1)) throw new Error('lnTailFit needs x2 > x1 > 0');
    const N = 200;
    let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    for (let k = 0; k <= N; k++) {
      const lx = Math.log(x1) + (k / N) * Math.log(x2 / x1);
      const ly = Math.log(MP.lntail(Math.exp(lx), mu, sigma));
      sx += lx; sy += ly; sxx += lx * lx; sxy += lx * ly; syy += ly * ly;
    }
    const M = N + 1;
    const cov = sxy / M - (sx / M) * (sy / M);
    const vx = sxx / M - (sx / M) * (sx / M);
    const vy = syy / M - (sy / M) * (sy / M);
    return { slope: cov / vx, intercept: sy / M - (cov / vx) * (sx / M), r2: (cov * cov) / (vx * vy) };
  };

  /* ---------- safe expression evaluator (data-calc) ---------- */
  /* Recursive-descent parser for arithmetic expressions. Supports
     + - * / ^ (right-assoc), parentheses, unary minus, postfix
     percent (5%, and "of" for 5% of 80; bare % after + or − is
     rejected as ambiguous), implicit multiplication (2(3), 2pi,
     (2)(3)), constants (pi, e, tau, phi), and calls: sqrt, abs,
     log(x) | log(x, base), ln, log2, log10, exp, floor, ceil, round,
     min, max, mod, gcd, bin(x) -> binary string, frac(n, d),
     fracAdd(a, b, c, d), fracMul(a, b, c, d) -> reduced strings,
     ncr(n, k) -> binomial coefficient, fact(n),
     birthday(n) -> chance that at least two of n people share a birthday
     (365 equally likely days, no leap day),
     sin, cos, tan. Accepts × · ÷ − as input aliases.
     Module 08 adds: normpdf(z), normcdf(z), norminv(p), lncdf(x, mu, sigma),
     lntail, lninv, lnmean, lnsd, paretoTail(alpha, xm, x), paretoQuantile,
     paretoMean, paretoVar, paretoMedian, paretoTopShare, paretoAlphaFor,
     diceSumCount(n, s), diceSumCdf, diceSumTail, diceSd(n), lnTailSlope,
     lnTailR2, sin, cos, tan, and sci(x, digits) → "4.53 × 10⁻⁴" as text —
     and a module may register more with MP.defineCalc(name, fn)
     (pure and deterministic: the same expression must print the same number
     in the browser and in the checker).
     Throws on anything malformed. */

  MP.evalCalc = function (expr, vars) {
    const src = String(expr)
      .replace(/[×·]/g, '*')
      .replace(/[÷]/g, '/')
      .replace(/[−–]/g, '-');
    const n = src.length;
    let i = 0;

    function err(msg) { return new Error('evalCalc: ' + msg + ' (at ' + i + ' in "' + src + '")'); }
    function skipWs() { while (i < n && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++; }

    const BIN = { '+': 10, '-': 10, '*': 20, '/': 20, '^': 25 };
    const UNARY_BP = 21; // looser than ^, so -3^2 = -(3^2) = -9; tighter than × and ÷, so 12/-2*3 = -18 and 2^-3*2 = 0.25

    function applyBin(op, a, b) {
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': if (b === 0) throw err('division by zero'); return a / b;
        case '^': return Math.pow(a, b);
        default: throw err('unknown operator ' + op);
      }
    }

    const FN = {
      sqrt: (x) => Math.sqrt(x),
      abs: (x) => Math.abs(x),
      exp: (x) => Math.exp(x),
      log: (x, base) => (base === undefined ? Math.log(x) : Math.log(x) / Math.log(base)),
      log2: (x) => Math.log2(x),
      log10: (x) => Math.log10(x),
      ln: (x) => Math.log(x),
      floor: (x) => Math.floor(x),
      ceil: (x) => Math.ceil(x),
      round: (x) => Math.round(x),
      min: (...a) => Math.min(...a),
      max: (...a) => Math.max(...a),
      mod: (a, b) => { if (b === 0) throw err('modulo by zero'); return a % b; },
      bin: (x) => {
        if (!Number.isInteger(x)) throw err('bin needs an integer');
        const s = Math.abs(x).toString(2);
        return x < 0 ? '-' + s : s;
      },
      gcd: (a, b) => gcdNum(a, b),
      frac: (n, d) => MP.fracStr(n, d),
      fracAdd: (a, b, c, d) => MP.fracStr(a * d + c * b, b * d),
      fracMul: (a, b, c, d) => MP.fracStr(a * c, b * d),
      ncr: (n, k) => {
        if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0) throw err('ncr needs non-negative integers');
        if (k > n) return 0;
        let r = 1;
        for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
        return Math.round(r);
      },
      fact: (n) => {
        if (!Number.isInteger(n) || n < 0) throw err('fact needs a non-negative integer');
        if (n > 170) throw err('fact overflows above 170');
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
      },
        birthday: (n) => {
          if (!Number.isInteger(n) || n < 0) throw err('birthday needs a non-negative integer');
          let q = 1;
          for (let d = 1; d < n && q > 0; d++) q *= (365 - d) / 365;
          return 1 - q;
        },
        normpdf: (z) => MP.normpdf(z),
        normcdf: (z) => MP.normcdf(z),
        norminv: (p) => MP.norminv(p),
        lncdf: (x, mu, sigma) => MP.lncdf(x, mu, sigma),
        lntail: (x, mu, sigma) => MP.lntail(x, mu, sigma),
        lninv: (p, mu, sigma) => MP.lninv(p, mu, sigma),
        lnmean: (mu, sigma) => MP.lnmean(mu, sigma),
        lnsd: (mu, sigma) => MP.lnsd(mu, sigma),
        paretoTail: (alpha, xm, x) => MP.paretoTail(alpha, xm, x),
        paretoQuantile: (alpha, xm, p) => MP.paretoQuantile(alpha, xm, p),
        paretoMean: (alpha, xm) => MP.paretoMean(alpha, xm),
        paretoVar: (alpha, xm) => MP.paretoVar(alpha, xm),
        paretoMedian: (alpha, xm) => MP.paretoMedian(alpha, xm),
        paretoTopShare: (alpha, p) => MP.paretoTopShare(alpha, p),
        paretoAlphaFor: (share, p) => MP.paretoAlphaFor(share, p),
        diceSumCount: (n, s) => MP.diceSumCount(n, s),
        diceSumCdf: (n, s) => MP.diceSumCdf(n, s),
        diceSumTail: (n, s) => MP.diceSumTail(n, s),
        diceSd: (n) => MP.diceSd(n),
        lnTailSlope: (mu, sigma, x1, x2) => MP.lnTailFit(mu, sigma, x1, x2).slope,
        lnTailR2: (mu, sigma, x1, x2) => MP.lnTailFit(mu, sigma, x1, x2).r2,
      sin: (x) => Math.sin(x),
      cos: (x) => Math.cos(x),
      tan: (x) => Math.tan(x),
      // scientific notation as text: sci(0.000453, 3) → "4.53 × 10⁻⁴"
      sci: (x, digits) => MP.sci(x, digits)
    };
    const CONST = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

    let pctTail = false; // true when the value just parsed ended in a bare % (a closing bracket settles it: 10 - (5%) is 9.95)
    let numEnd = -1;     // where the last number written in digits ended
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

    function parseExpr(minBp) {
      let lhs = parseUnary();
      for (;;) {
        skipWs();
        const c = i < n ? src[i] : null;
        if (c === '%') { i++; lhs = lhs / 100; pctTail = true; continue; } // postfix percent
        const bp = c ? BIN[c] : undefined;
        if (bp !== undefined) {
          if (bp < minBp) break;
          i++;
          pctTail = false;
          const rhs = parseExpr(c === '^' ? bp : bp + 1); // ^ is right-associative
          // "10 − 5%" is ambiguous: plain math says 9.95, most calculators
          // say 9.5 (a percent OF the running total). Reject rather than guess.
          if ((c === '+' || c === '-') && pctTail) {
            throw err('a bare percent after + or − is ambiguous: write it out, e.g. 10 − 10 × 5% or 10 − 0.05');
          }
          lhs = applyBin(c, lhs, rhs);
          pctTail = false;
          continue;
        }
        // implicit multiplication: 2(3), 2pi, (2)(3), 5% of 80 —
        // binds like *, so it never swallows an exponent
        if (numEnd >= 0 && /[0-9.]/.test(c || '') && /^\s*$/.test(src.slice(numEnd, i))) {
          throw err('two numbers side by side are ambiguous: write 4000 without a space, 1 1/2 for one and a half, or put a sign between them');
        }
        if (minBp <= 20 && (c === '(' || /[A-Za-z_0-9.]/.test(c || ''))) {
          if (/^of(?![A-Za-z_0-9])/.test(src.slice(i))) i += 2;
          pctTail = false;
          const rhs = parseExpr(21);
          lhs = lhs * rhs;
          pctTail = false;
          continue;
        }
        break;
      }
      return lhs;
    }

    function parseUnary() {
      skipWs();
      if (src[i] === '-') { i++; return -parseExpr(UNARY_BP); }
      if (src[i] === '+') { i++; return parseExpr(UNARY_BP); }
      return parsePrimary();
    }

    function parsePrimary() {
      skipWs();
      if (i >= n) throw err('unexpected end of expression');

      if (src[i] === '(') {
        i++;
        const v = parseExpr(0);
        skipWs();
        if (src[i] !== ')') throw err('missing ")"');
        i++;
        pctTail = false;
        return v;
      }

      const num = /^((?:\d+\.(?!\d)|\d*\.?\d+)(?:[eE][+-]?\d+)?)/.exec(src.slice(i)); // 5, 0.5, .5 and 5.
      if (num && num[1]) {
        i += num[1].length;
        const v = Number(num[1]);
        if (!isFinite(v)) throw err('bad number ' + num[1]);
        // a mixed number: 1 1/2 is one and a half, not 1 × 1/2
        const part = /^\d+$/.test(num[1]) ? /^[ \t]+(\d+)[ \t]*\/[ \t]*(\d+)(?![\d.])/.exec(src.slice(i)) : null;
        if (part && Number(part[1]) < Number(part[2]) && !/[\^/]\s*$/.test(src.slice(0, i - num[1].length))) {
          i += part[0].length;
          skipWs();
          if (src[i] === '^') throw err('a power of a mixed number is ambiguous: put the number in brackets');
          numEnd = i;
          return v + Number(part[1]) / Number(part[2]);
        }
        numEnd = i;
        return v;
      }

      const id = /^([A-Za-z_][A-Za-z_0-9]*)/.exec(src.slice(i));
      if (id && id[1]) {
        const name = id[1];
        i += name.length;
        skipWs();
        if (src[i] === '(') {
          const fn = has(FN, name) ? FN[name] : MP.calcFns && MP.calcFns[name];
          if (!fn) throw err('unknown function "' + name + '"');
          i++;
          const args = [];
          skipWs();
          if (src[i] !== ')') {
            args.push(parseExpr(0));
            skipWs();
            while (src[i] === ',') {
              i++;
              args.push(parseExpr(0));
              skipWs();
            }
          }
          if (src[i] !== ')') throw err('missing ")" after ' + name + '(...');
          i++;
          pctTail = false;
          return fn(...args);
        }
        if (vars && has(vars, name)) return vars[name];
        if (has(CONST, name)) return CONST[name];
        throw err('unknown name "' + name + '"');
      }

      throw err('unexpected character "' + src[i] + '"');
    }

    const value = parseExpr(0);
    skipWs();
    if (i < n) throw err('trailing input "' + src.slice(i) + '"');
    return value;
  };

  /* ---------- module registry ---------- */

  MP.registry = Object.create(null);
  MP.register = function (id, def) {
    MP.registry[id] = def;
    return def;
  };

  // Extra data-calc functions registered by a module (pure, deterministic)
  MP.calcFns = Object.create(null);
  MP.defineCalc = function (name, fn) {
    MP.calcFns[name] = fn;
    return fn;
  };

  /* ---------- pure plot math (ui.js draws it; this file computes it) ---------- */

  MP.linspace = function (a, b, count) {
    const out = [];
    for (let k = 0; k < count; k++) out.push(a + (b - a) * (k / (count - 1)));
    return out;
  };

  // Nice axis ticks: steps are 1, 2 or 5 × 10^k.
  MP.niceTicks = function (lo, hi, targetCount) {
    if (!isFinite(lo) || !isFinite(hi) || hi <= lo) return [lo];
    const count = Math.max(1, targetCount || 6);
    const raw = (hi - lo) / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const mant = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
    const step = mant * mag;
    const eps = step * 1e-9;
    const ticks = [];
    for (let k = Math.ceil((lo - eps) / step); k * step <= hi + eps; k++) {
      const t = Number((k * step).toPrecision(12));
      ticks.push(Object.is(t, -0) ? 0 : t);
    }
    return ticks;
  };

  MP.iterate = function (f, x0, n) {
    const out = [x0];
    let x = x0;
    for (let k = 0; k < n; k++) { x = f(x); out.push(x); }
    return out;
  };

  MP.logistic = function (r) {
    return function (x) { return r * x * (1 - x); };
  };

  // Orbit with transient skipped: { pre: [...], post: [...] }
  MP.orbit = function (f, x0, skip, keep) {
    let x = x0;
    const pre = [x0];
    for (let k = 0; k < skip; k++) { x = f(x); pre.push(x); }
    const post = [];
    for (let k = 0; k < keep; k++) { x = f(x); post.push(x); }
    return { pre: pre, post: post };
  };

  // Bifurcation dataset: for each r, the attractor samples after transient.
  MP.bifurcationData = function (f, rLo, rHi, rSteps, opts) {
    const o = opts || {};
    const skip = o.skip || 300;
    const keep = o.keep || 120;
    const x0 = o.x0 === undefined ? 0.4 : o.x0;
    const out = [];
    for (let k = 0; k < rSteps; k++) {
      const r = rLo + (rHi - rLo) * (k / (rSteps - 1));
      const g = f(r);
      const ob = MP.orbit(g, x0, skip, keep);
      out.push({ r: r, ys: ob.post });
    }
    return out;
  };

  // Base-2 Lyapunov exponent, two-orbit estimate with renormalisation.
  MP.lyapunov2 = function (f, x0, n) {
    const eps = 1e-8;
    let x = x0;
    let y = x0 + eps;
    let sum = 0;
    for (let k = 0; k < n; k++) {
      x = f(x);
      y = f(y);
      let d = Math.abs(x - y);
      if (d === 0 || !isFinite(d)) d = 1e-16;
      sum += Math.log2(d / eps);
      y = x + ((y - x) / d) * eps;
    }
    return sum / n;
  };

  // Cycle length of a sequence tail, 0 if aperiodic within tol.
  MP.detectPeriod = function (seq, tol) {
    const t = tol === undefined ? 1e-6 : tol;
    const len = seq.length;
    const maxP = Math.floor(len / 2);
    const K = Math.min(60, len - 2);
    if (K <= 0) return 0;
    for (let p = 1; p <= maxP; p++) {
      let ok = true;
      for (let k = len - K; k < len; k++) {
        const a = seq[k];
        const b = seq[k - p];
        if (Math.abs(a - b) > t * Math.max(1, Math.abs(a))) { ok = false; break; }
      }
      if (ok) return p;
    }
    return 0;
  };

  // Cobweb staircase for x_{next} = f(x): 2n + 1 points,
  // starting at (x0, 0), alternating vertical / horizontal moves.
  MP.cobwebPath = function (f, x0, n) {
    const pts = [{ x: x0, y: 0 }];
    let x = x0;
    for (let k = 0; k < n; k++) {
      const y = f(x);
      pts.push({ x: x, y: y });
      pts.push({ x: y, y: y });
      x = y;
    }
    return pts;
  };

  MP.histogram = function (values, bins, lo, hi) {
    const counts = new Array(bins).fill(0);
    const w = (hi - lo) / bins;
    for (let k = 0; k < values.length; k++) {
      const v = values[k];
      if (v < lo || v > hi) continue;
      let b = Math.floor((v - lo) / w);
      if (b >= bins) b = bins - 1;
      counts[b]++;
    }
    return { counts: counts, lo: lo, hi: hi, width: w };
  };

  MP.mean = function (xs) {
    let s = 0;
    for (let k = 0; k < xs.length; k++) s += xs[k];
    return s / xs.length;
  };

  MP.variance = function (xs) {
    const m = MP.mean(xs);
    let s = 0;
    for (let k = 0; k < xs.length; k++) s += (xs[k] - m) * (xs[k] - m);
    return s / xs.length;
  };

  /* ---------- arithmetic operations (module 01's update rule) ---------- */

  MP.applyOp = function (op, x, k) {
    switch (op) {
      case '+': return x + k;
      case '-': return x - k;
      case '*': return x * k;
      case '/':
        if (k === 0) throw new Error('division by zero');
        return x / k;
      default:
        throw new Error('unknown operation "' + op + '"');
    }
  };

  /* ---------- typed answers: reading cues under a negation (pure) ----------
     A drill's grader reads a typed answer through cue patterns. A cue names its behaviour only
     where no negation governs it. A negation ("not", "never", "no", "n't", "without", "neither",
     "nor") governs the next cue after it, the rest of that same phrase, and — when "or" or "nor"
     joins them — the next cue of another kind; punctuation, or any other wording, ends it. So in
     "it does not settle or run away" both cues are negated, and in "it does not settle, it runs
     away" only the first is. Hyphens count as spaces, so "second-order" reads as "second order". */
  const NEGATION = /\b(?:not|never|no|nope|none|neither|nor|without|cannot|fails?|failed)\b|n't\b/;
  const CUE_JOIN = /\b(?:or|nor)\b/; // tested on the wording, within the clause, that separates two cues
  const CUE_BREAK = /[,.;:!?()[\]\u2026\u2014\u2015]|\b(?:but|instead|rather|yet|although|though|however)\b/;
  MP.typedText = function (raw) {
    return ' ' + String(raw).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2013]/g, ' ').replace(/[\u2014\u2015]/g, ' \u2014 ').replace(/-/g, ' ').replace(/\s+/g, ' ') + ' ';
  };
  // marks each span { from, to } of the typed text s as negated or not. A negation governs from
  // where it stands (or from the end of the last clause) up to the cue it negates; having negated
  // one cue, it is spent, and reaches a later one only through the joining rule.
  MP.markNegation = function (s, hits) {
    const breaks = new RegExp(CUE_BREAK.source, 'g');
    const ordered = hits.slice().sort(function (a, b) { return a.from - b.from; });
    let end = 0, spent = 0, wasNegated = false, wasLabel;
    ordered.forEach(function (h) {
      if (h.from < end) { h.negated = wasNegated; return; } // inside the span just read: it shares that reading
      const before = s.slice(0, h.from), cuts = before.match(breaks);
      const last = cuts ? cuts[cuts.length - 1] : '';
      const clauseAt = last ? before.lastIndexOf(last) + last.length : 0; // where the clause containing the cue begins
      const between = s.slice(Math.max(end, clauseAt), h.from);
      h.negated = NEGATION.test(s.slice(Math.max(spent, clauseAt), h.from)) || (wasNegated && (CUE_JOIN.test(between) || (clauseAt <= end && h.label === wasLabel)));
      end = h.to; wasNegated = h.negated; wasLabel = h.label;
      if (h.negated) spent = Math.max(spent, h.to);
    });
  };
  // whether a pattern is met by a cue that no negation governs
  MP.cue = function (raw, re) {
    const s = MP.typedText(raw), scan = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags), hits = [];
    let m;
    while ((m = scan.exec(s)) !== null) { hits.push({ from: m.index, to: m.index + m[0].length }); if (!m[0].length) scan.lastIndex++; }
    MP.markNegation(s, hits);
    return hits.some(function (h) { return !h.negated; });
  };
  // whether a pattern is met only by cues that the words right after them take back: "Top is not dominant",
  // "a giant piece does not form". ("Top is never worse" takes nothing back.)
  const TAKEN_BACK = /^(?: (?!and\b|or\b|but\b|because\b|since\b)[a-z']+){0,2}? (?:(?:is|are|was|were|does|do|did|will|would|can|could|has|have) (?:not|never)|(?:is|are|was|were|does|do|did|wo|would|ca|could|has|have)n't|cannot|never|fails?)\b(?! (?:\w+ )?(?:worse|worst|beaten|dominated|lower|less|fewer)\b)/;
  MP.takenBack = function (raw, re) {
    const s = MP.typedText(raw), scan = new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags);
    let m, met = 0, back = 0;
    while ((m = scan.exec(s)) !== null) {
      met++;
      if (TAKEN_BACK.test(s.slice(m.index + m[0].length).replace(/^\s*/, ' '))) back++;
      if (!m[0].length) scan.lastIndex++;
    }
    return met > 0 && back === met;
  };
  // the label a typed answer names, from rows [label, pattern] in priority order: the first label with an
  // unnegated cue; if every cue is negated and only one label is left unnamed, that one ("not A or B" names C)
  MP.readCues = function (raw, table) {
    const s = MP.typedText(raw), hits = [];
    table.forEach(function (row) {
      const re = new RegExp(row[1].source, row[1].flags.indexOf('g') < 0 ? row[1].flags + 'g' : row[1].flags);
      let m;
      while ((m = re.exec(s)) !== null) { hits.push({ label: row[0], from: m.index, to: m.index + m[0].length }); if (!m[0].length) re.lastIndex++; }
    });
    if (!hits.length) return '';
    MP.markNegation(s, hits);
    const plain = [];
    hits.forEach(function (h) { if (!h.negated && plain.indexOf(h.label) < 0) plain.push(h.label); });
    if (plain.length) return plain[0];
    const negated = [];
    hits.forEach(function (h) { if (negated.indexOf(h.label) < 0) negated.push(h.label); });
    const labels = [];
    table.forEach(function (row) { if (labels.indexOf(row[0]) < 0) labels.push(row[0]); });
    const left = labels.filter(function (l) { return negated.indexOf(l) < 0; });
    return left.length === 1 ? left[0] : '';
  };

  /* ---------- easing (pure; ui.js drives the frames) ---------- */

  MP.easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  MP.easeInOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

  /* ---------- export: browser global and Node module ---------- */

  global.MP = MP;
  if (typeof module !== 'undefined' && module.exports) module.exports = MP;
})(typeof window !== 'undefined' ? window : globalThis);
