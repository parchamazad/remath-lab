/* ============================================================
   Remath Lab module 04 — Exponentials & logarithms.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM
   and recomputes every answer through its own BigInt path.
   The interactive wiring below the guard is browser-only.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }

  /* Practice 1 — evaluating a doubling machine */
  function genExpEval(rng) {
    const b = MP.rangeInt(rng, 3, 9);
    const t = MP.rangeInt(rng, 2, 10);
    const answer = b * Math.pow(2, t);
    return {
      kind: 'exp-eval',
      tag: 'doubling',
      params: { b: b, t: t },
      prompt: 'If f(t) = ' + n(MP.fmt(b) + ' × 2^t') + ', what is f(' + n(MP.fmt(t)) + ')?',
      answer: answer,
      solution:
        '<p>Double ' + n(MP.fmt(b)) + ' a total of ' + n(MP.fmt(t)) + ' times: ' + n(MP.fmt(b) + ' × 2^' + MP.fmt(t) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice 2 — halving machine */
  function genExpHalf(rng) {
    const a = MP.rangeInt(rng, 2, 12);
    const t = MP.rangeInt(rng, 1, 6);
    const b = a * Math.pow(2, t);
    const answer = a;
    const prompt = 'If f(t) = ' + n(MP.fmt(b) + ' × (1/2)^t') + ', what is f(' + n(MP.fmt(t)) + ')?';
    if (MP.standaloneNum(prompt, answer)) return genExpHalf(rng);
    return {
      kind: 'exp-half',
      tag: 'half-life',
      params: { b: b, t: t },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Halve ' + n(MP.fmt(b)) + (t === 1 ? ' once' : ' a total of ' + n(MP.fmt(t)) + ' times') + ': ' + n(MP.fmt(b) + ' ÷ 2^' + MP.fmt(t) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice 3 — counting doublings exactly */
  function genExpLog2(rng) {
    for (let t = 0; t < 40; t++) {
      const a = MP.rangeInt(rng, 3, 12);
      const k = MP.rangeInt(rng, 2, 9);
      const target = a * Math.pow(2, k);
      const answer = k;
      const prompt = 'How many doublings take ' + n(MP.fmt(a)) + ' to ' + n(MP.fmt(target)) + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'exp-log2',
        tag: 'doublings',
        params: { a: a, k: k },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>' + n(MP.fmt(a) + ' × 2^' + MP.fmt(k) + ' = ' + MP.fmt(target)) + '. The exponent counts the doublings: ' + n(MP.fmt(k)) + '.</p>'
      };
    }
  }

  /* Practice 4 — percent growth compounded (integer results by design) */
  function genExpRate(rng) {
    for (let t = 0; t < 40; t++) {
      const p = MP.pick(rng, [25, 50, 100, -50]);
      const years = MP.rangeInt(rng, 2, 3);
      const m = MP.rangeInt(rng, 3, 9);
      const g = MP.gcd(100 + p, 100);
      const rn = (100 + p) / g;
      const rd = 100 / g;
      const b = m * Math.pow(rd, years);
      const answer = m * Math.pow(rn, years);
      const verb = p >= 0 ? 'grows' : 'shrinks';
      const prompt =
        'A population of ' + n(MP.fmt(b)) + ' ' + verb + ' ' + n(MP.fmt(Math.abs(p)) + '%') +
        ' per year for ' + n(MP.fmt(years)) + ' years. What is its final size?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'exp-rate',
        tag: 'percent growth',
        params: { b: b, p: p, t: years },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Yearly multiplier: ' + n('1 ' + (p >= 0 ? '+ ' : '\u2212 ') + MP.fmt(Math.abs(p)) + '% = ' + MP.fmt(100 + p) + '% = ' + MP.fracStr(rn, rd)) + '.</p>' +
          '<p>Compounded ' + n(MP.fmt(years)) + ' times: ×' + n(MP.fracStr(Math.pow(rn, years), Math.pow(rd, years))) + ' → ' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 5 — halving intervals */
  function genExpHalflife(rng) {
    const h = MP.rangeInt(rng, 2, 10);
    const k = MP.rangeInt(rng, 1, 6);
    const t = h * k;
    const answer = 1 / Math.pow(2, k);
    return {
      kind: 'exp-halflife',
      tag: 'half-life',
      params: { h: h, t: t, k: k },
      prompt:
        'A sample halves every ' + n(MP.fmt(h)) + ' days. What fraction remains after ' + n(MP.fmt(t)) +
        ' days? (A decimal is fine.)',
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>' + n(MP.fmt(t) + ' days is ' + MP.fmt(k) + (k === 1 ? ' halving' : ' halvings')) + ': ' + n(MP.fracStr(1, Math.pow(2, k)) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice 6 — evaluating logarithms exactly */
  function genLogEval(rng) {
    const TABLE = [
      { base: 2, klo: 1, khi: 20 },
      { base: 3, klo: 2, khi: 9 },
      { base: 4, klo: 2, khi: 8 },
      { base: 5, klo: 2, khi: 8 },
      { base: 6, klo: 2, khi: 6 },
      { base: 8, klo: 2, khi: 7 },
      { base: 10, klo: 2, khi: 12 }
    ];
    const e = MP.pick(rng, TABLE);
    const k = MP.rangeInt(rng, e.klo, e.khi);
    if (k === e.base) return genLogEval(rng); // the base in "log2" would echo the answer
    const v = Math.pow(e.base, k);
    const answer = k;
    return {
      kind: 'log-eval',
      tag: 'logarithms',
      params: { base: e.base, v: v, k: k },
      prompt: 'What is ' + n('log' + MP.fmt(e.base) + '(' + MP.fmt(v) + ')') + '?',
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(e.base) + '^' + MP.fmt(k) + ' = ' + MP.fmt(v)) + ', so the exponent is ' + n(MP.fmt(k)) + '.</p>'
    };
  }

  /* Practice 7 — the log rules: products become sums, exponents come down */
  function genLogRules(rng) {
    const base = MP.pick(rng, [2, 3, 10]);
    for (let t = 0; t < 40; t++) {
      const variant = MP.rangeInt(rng, 0, 1);
      if (variant === 0) {
        const i = MP.rangeInt(rng, 2, 6);
        const j = MP.rangeInt(rng, 2, 6);
        const answer = i + j;
        const prompt = 'What is ' + n('log' + MP.fmt(base) + '(' + MP.fmt(Math.pow(base, i)) + ' · ' + MP.fmt(Math.pow(base, j)) + ')') + '?';
        if (MP.standaloneNum(prompt, answer)) continue;
        return {
          kind: 'log-rules',
          tag: 'log rules',
          params: { base: base, variant: 0, i: i, j: j },
          prompt: prompt,
          answer: answer,
          solution:
            '<p>A log of a product splits into a sum: ' + n('log' + MP.fmt(base) + '(' + MP.fmt(Math.pow(base, i)) + ') + log' + MP.fmt(base) + '(' + MP.fmt(Math.pow(base, j)) + ') = ' + MP.fmt(i) + ' + ' + MP.fmt(j)) + '.</p>' +
            '<p>Count the powers separately, then add: ' + n(MP.fmt(answer)) + '.</p>'
        };
      }
      const j = MP.rangeInt(rng, 1, 5);
      const k = MP.rangeInt(rng, 2, 6);
      const answer = j * k;
      const prompt = 'What is ' + n('log' + MP.fmt(base) + '(' + MP.fmt(Math.pow(base, j)) + '^' + MP.fmt(k) + ')') + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'log-rules',
        tag: 'log rules',
        params: { base: base, variant: 1, j: j, k: k },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Exponents come down: ' + n('log' + MP.fmt(base) + '(' + MP.fmt(Math.pow(base, j)) + '^' + MP.fmt(k) + ') = ' + MP.fmt(k) + ' × ' + MP.fmt(j)) + '.</p>' +
          '<p>' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 8 — doublings to reach at least a target */
  function genLogDoublings(rng) {
    const a = MP.rangeInt(rng, 1, 9) * 10;
    const k = MP.rangeInt(rng, 2, 7);
    const target = a * Math.pow(2, k - 1) + MP.rangeInt(rng, 1, a);
    const answer = k;
    return {
      kind: 'log-doublings',
      tag: 'doublings',
      params: { a: a, target: target },
      prompt: 'How many doublings take a population from ' + n(MP.fmt(a)) + ' to at least ' + n(MP.fmt(target)) + '?',
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(a) + ' × 2^' + MP.fmt(answer) + ' = ' + MP.fmt(a * Math.pow(2, answer)) + ' ≥ ' + MP.fmt(target)) +
        ', while ' + n(MP.fmt(a) + ' × 2^' + MP.fmt(answer - 1) + ' = ' + MP.fmt(a * Math.pow(2, answer - 1))) + ' falls short, so ' + n(MP.fmt(answer)) + ' doublings.</p>'
    };
  }

  /* Practice 9 — linear vs exponential, head to head */
  function genExpCompare(rng) {
    const a = MP.rangeInt(rng, 1, 6) * 10;
    const b = MP.rangeInt(rng, 1, 4) * 5;
    const c = MP.rangeInt(rng, 3, 6);
    const t = MP.rangeInt(rng, 4, 7);
    const answer = c * Math.pow(2, t) - (a + b * t);
    const prompt =
      'At t = ' + n(MP.fmt(t)) + ': f(t) = ' + n(MP.fmt(a) + ' + ' + MP.fmt(b) + '·t') + ' and g(t) = ' +
      n(MP.fmt(c) + ' × 2^t') + '. What is g(' + n(MP.fmt(t)) + ') − f(' + n(MP.fmt(t)) + ')?';
    if (MP.standaloneNum(prompt, answer)) return genExpCompare(rng);
    return {
      kind: 'exp-compare',
      tag: 'the race',
      params: { a: a, b: b, c: c, t: t },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>' + n('g(' + MP.fmt(t) + ') = ' + MP.fmt(c * Math.pow(2, t))) + ' and ' + n('f(' + MP.fmt(t) + ') = ' + MP.fmt(a + b * t)) + '.</p>' +
        '<p>So g − f = ' + n(MP.fmt(answer)) + (answer > 0 ? ': the exponential is already ahead.' : answer === 0 ? ': the two are level here.' : ': the line is still ahead here.') + '</p>'
    };
  }

  /* Placement generators — deliberately different functions from practice */

  function p4Double(rng) {
    const b = MP.rangeInt(rng, 2, 12);
    const t = MP.rangeInt(rng, 2, 8);
    const answer = b * Math.pow(2, t);
    return {
      kind: 'p4-double',
      params: { b: b, t: t },
      prompt: 'A culture of ' + n(MP.fmt(b)) + ' cells doubles every hour. After ' + n(MP.fmt(t)) + ' hours, how many cells?',
      answer: answer,
      solution: '<p>' + n(MP.fmt(b) + ' × 2^' + MP.fmt(t) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function p4Half(rng) {
    for (let t = 0; t < 40; t++) {
      const k = MP.rangeInt(rng, 1, 3);
      const m = MP.rangeInt(rng, 5, 9);
      const h = MP.rangeInt(rng, 1, 4) * 5;
      const b = m * Math.pow(2, k);
      const total = h * k;
      const answer = m;
      const prompt = 'A sample of ' + n(MP.fmt(b)) + ' g halves every ' + n(MP.fmt(h)) + ' minutes. How much remains after ' + n(MP.fmt(total)) + ' minutes?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p4-half',
        params: { b: b, h: h, t: total, k: k },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>' + n(MP.fmt(total) + ' minutes is ' + MP.fmt(k) + (k === 1 ? ' halving' : ' halvings')) + ': ' + n(MP.fmt(b) + ' ÷ 2^' + MP.fmt(k) + ' = ' + MP.fmt(answer)) + ' g.</p>'
      };
    }
  }

  function p4Mult(rng) {
    const m = MP.rangeInt(rng, 2, 9);
    const t = MP.rangeInt(rng, 2, 8);
    const answer = Math.pow(m, t);
    return {
      kind: 'p4-mult',
      params: { m: m, t: t },
      prompt: 'A value is multiplied by ' + n(MP.fmt(m)) + ' every step for ' + n(MP.fmt(t)) + ' steps. What is the overall factor?',
      answer: answer,
      solution: '<p>' + n(MP.fmt(m) + '^' + MP.fmt(t) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function p4Eval(rng) {
    const b = MP.rangeInt(rng, 2, 9) * 10;
    const t = MP.rangeInt(rng, 2, 9);
    const answer = b * Math.pow(2, t);
    return {
      kind: 'p4-eval',
      params: { b: b, t: t },
      prompt: 'If f(t) = ' + n(MP.fmt(b) + ' × 2^t') + ', what is f(' + n(MP.fmt(t)) + ')?',
      answer: answer,
      solution: '<p>' + n(MP.fmt(b) + ' × 2^' + MP.fmt(t) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function p4Dblcount(rng) {
    const a = MP.rangeInt(rng, 1, 9) * 10;
    const k = MP.rangeInt(rng, 2, 7);
    const target = a * Math.pow(2, k - 1) + MP.rangeInt(rng, 1, a);
    const answer = k;
    return {
      kind: 'p4-dblcount',
      params: { a: a, target: target },
      prompt: 'How many doublings take ' + n(MP.fmt(a)) + ' to at least ' + n(MP.fmt(target)) + '?',
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(a) + ' × 2^' + MP.fmt(k - 1) + ' = ' + MP.fmt(a * Math.pow(2, k - 1))) + ' falls short; ' +
        n(MP.fmt(a) + ' × 2^' + MP.fmt(k) + ' = ' + MP.fmt(a * Math.pow(2, k))) + ' reaches it, so ' + n(MP.fmt(k)) + '.</p>'
    };
  }

  MP.register('04', {
    title: 'Exponentials & logarithms',
    placement: true,
    placementGens: [p4Double, p4Half, p4Mult, p4Eval, p4Dblcount],
    exercises: [
      { id: 'exp-eval', gen: genExpEval },
      { id: 'exp-half', gen: genExpHalf },
      { id: 'exp-log2', gen: genExpLog2 },
      { id: 'exp-rate', gen: genExpRate },
      { id: 'exp-halflife', gen: genExpHalflife },
      { id: 'log-eval', gen: genLogEval },
      { id: 'log-rules', gen: genLogRules },
      { id: 'log-doublings', gen: genLogDoublings },
      { id: 'exp-compare', gen: genExpCompare }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['04'];

    MPUI.chrome({ moduleId: '04' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1051,
      pass: 4,
      next: '05'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 401,
      items: mod.exercises
    });

    /* ----- growth race: linear vs exponential, log-scale toggle ----- */
    const canvas = document.getElementById('gr-canvas');
    const rdLin = document.getElementById('rd-lin');
    const rdExp = document.getElementById('rd-exp');
    const rdDbl = document.getElementById('rd-dbl');
    const rdCross = document.getElementById('rd-cross');
    const sliderM = document.getElementById('gr-m');
    const sliderS = document.getElementById('gr-s');
    const valM = document.getElementById('gr-m-val');
    const valS = document.getElementById('gr-s-val');
    const logBtn = document.getElementById('gr-log');

    const A = 100;
    const T = 20;
    const state = { m: 1.5, s: 100, log: false };

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    function lin(t) { return A + state.s * t; }
    function exp(t) { return A * Math.pow(state.m, t); }
    function lg(v) { return Math.log(v) / Math.LN10; }

    const SUP = { '0': '\u2070', '1': '\u00B9', '2': '\u00B2', '3': '\u00B3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
    // 10^k as a rail label: in digits while they fit the margin, as a power of ten above that
    function tenTo(k) {
      const digits = MP.fmt(Math.pow(10, k));
      return digits.length <= 7 ? digits : '10' + String(k).split('').map(function (c) { return SUP[c]; }).join('');
    }

    function draw() {
      // what the race shows is written in a band above the plot, where no curve can run through it
      const P = MPUI.plot.frame(canvas, { height: 372, margin: { l: 56, r: 16, t: 54, b: 28 } });
      const t2 = Math.log(2) / Math.log(state.m);

      if (state.log) {
        const ylo = lg(A * 0.6);
        // both curves end inside the window
        const yhi = lg(Math.max(exp(T), lin(T)) * 1.3);
        P.setDomain(0, T, ylo, yhi);
        P.clear();
        P.grid({ xTicks: MP.niceTicks(0, T, 8), yTicks: [] });
        // power-of-ten rails: the whole point of the log scale
        for (let k = Math.ceil(ylo - 1e-9); k <= Math.floor(yhi + 1e-9); k++) {
          const y = P.sy(k);
          P.ctx.strokeStyle = css('--line-soft');
          P.ctx.lineWidth = 1;
          P.ctx.beginPath();
          P.ctx.moveTo(P.m.l, y); P.ctx.lineTo(P.W - P.m.r, y);
          P.ctx.stroke();
          P.label(tenTo(k), P.m.l - 6, y, { align: 'right', size: 10, color: css('--ink-faint') });
        }
        // on a log scale each curve is drawn as the logarithm of its own amount
        P.line(pts(function (t) { return lg(lin(t)); }), { color: css('--ink-soft'), width: 1.8 });
        P.line(pts(function (t) { return lg(exp(t)); }), { color: css('--accent'), width: 2 });
      } else {
        const yhi = Math.max(A + state.s * T, A * 4) * 1.15;
        P.setDomain(0, T, 0, yhi);
        P.clear();
        P.grid();
        P.line(pts(lin), { color: css('--ink-soft'), width: 1.8 });
        P.line(pts(exp), { color: css('--accent'), width: 2 });
      }

      // first-doubling marker: where the exponential has doubled once
      if (t2 <= T) {
        P.line([{ x: t2, y: state.log ? lg(A) : A }, { x: t2, y: state.log ? lg(2 * A) : 2 * A }], { color: css('--ink'), width: 1.3, dash: [4, 4] });
        P.dot(t2, state.log ? lg(2 * A) : 2 * A, { r: 3.5, color: css('--ink') });
      }

      const band = P.m.l + 8;
      P.label('linear: +' + MP.fmt(state.s) + ' each period', band, 14, { size: 11, color: css('--ink-soft'), mono: false });
      P.label('exponential: ×' + MP.fmt(state.m) + ' each period', band, 28, { size: 11, color: css('--accent-deep'), mono: false });
      P.label('dashed: first ×2 at t ≈ ' + MP.fmt(t2, 3), band, 43, { size: 10, color: css('--ink') });

      P.aria('Growth race: a linear rule against an exponential multiplier over ' + MP.fmt(T) + ' periods' +
        (state.log ? ', on a log scale where the exponential is a straight line.' : '.') +
        ' First doubling at t ≈ ' + MP.fmt(t2, 3) + '.');
      return P;
    }

    function pts(mapY) {
      const out = [];
      for (let k = 0; k <= 120; k++) {
        const t = T * (k / 120);
        out.push({ x: t, y: mapY(t) });
      }
      return out;
    }

    function readouts() {
      rdLin.textContent = MP.fmt(lin(T));
      rdExp.textContent = MP.fmt(exp(T), 6);
      rdDbl.textContent = MP.fmt(T * Math.log(state.m) / Math.LN2, 4);
      rdCross.textContent = 't ≈ ' + MP.fmt(Math.log(2) / Math.log(state.m), 4);
    }

    function fullDraw() { draw(); readouts(); }

    sliderM.addEventListener('input', function () {
      state.m = Number(sliderM.value);
      valM.textContent = MP.fmt(state.m);
      fullDraw();
    });
    sliderS.addEventListener('input', function () {
      state.s = Number(sliderS.value);
      valS.textContent = MP.fmt(state.s);
      fullDraw();
    });
    logBtn.addEventListener('click', function () {
      state.log = !state.log;
      logBtn.setAttribute('aria-pressed', state.log ? 'true' : 'false');
      fullDraw();
    });

    fullDraw();
    MPUI.onResize(fullDraw);
  });
})();
