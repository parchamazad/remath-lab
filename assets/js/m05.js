/* ============================================================
   Remath Lab module 05 — Sequences & iteration.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM
   and recomputes every answer through its own BigInt/rational
   path. The interactive wiring below the guard is browser-only:
   the iteration machine draws a time series and a cobweb side
   by side, built on the shared plot layer.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }

  // Subscript digits for x-steps: 3 → "₃", 100 → "₁₀₀"
  function sub(num) {
    const D = { 0: '\u2080', 1: '\u2081', 2: '\u2082', 3: '\u2083', 4: '\u2084', 5: '\u2085', 6: '\u2086', 7: '\u2087', 8: '\u2088', 9: '\u2089' };
    return String(num).split('').map(function (ch) { return D[ch] || ch; }).join('');
  }

  /* The four fates of an orbit started near a fixed point, read off the
     slope there — and the words a typed answer may use for each behaviour.
     "flips" on its own is ambiguous (settling or escaping?), so it is
     accepted for no fate. */
  const FATES = ['settles', 'flips while settling', 'escapes', 'flips and escapes'];
  const ESCAPE = /escap|diverg|repel|grow|away/;
  const FLIP = /flip|overshoot|alternat|oscillat|bounc|swing/;
  const SETTLE = /settl|converg|attract|shrink|damp|approach/; // "settl": settles, settling, settled

  function classifyFate(raw) {
    // a cue counts only where no negation governs it: in "escapes without flipping" the flip is not read
    const e = MP.cue(raw, ESCAPE), f = MP.cue(raw, FLIP), t = MP.cue(raw, SETTLE);
    if (e && f) return 'flips and escapes';
    if (e) return 'escapes';
    if (f && t) return 'flips while settling';
    if (t) return 'settles';
    return '';
  }

  function fateCheck(expected) {
    return function (u, raw) { return classifyFate(raw) === expected; };
  }

  function fateOfSlope(s) {
    if (s > 1) return 'escapes';
    if (s >= 0) return 'settles';
    return s > -1 ? 'flips while settling' : 'flips and escapes';
  }

  /* Practice 1 — cranking a linear chain (halving plus offset) */
  function genItNext(rng) {
    for (let t = 0; t < 40; t++) {
      const b = MP.rangeInt(rng, 1, 15);
      const steps = MP.rangeInt(rng, 2, 4);
      const x0 = Math.pow(2, steps + 1) * (rng() < 0.5 ? 1 : 2);
      let v = x0;
      for (let k = 0; k < steps; k++) v = v / 2 + b;
      const a = v;
      const prompt = 'The rule ' + n('f(x) = x/2 + ' + MP.fmt(b)) + ' starts at ' + n('x\u2080 = ' + MP.fmt(x0)) + '. What is x' +
        (steps === 2 ? '\u2082' : steps === 3 ? '\u2083' : '\u2084') + '?';
      if (MP.standaloneNum(prompt, a)) continue;
      return {
        kind: 'it-next',
        tag: 'iterating',
        params: { b: b, x0: x0, steps: steps },
        prompt: prompt,
        answer: a,
        solution:
          '<p>Step by step: ' + n('x\u2081 = ' + MP.fmt(x0) + '/2 + ' + MP.fmt(b) + ' = ' + MP.fmt(x0 / 2 + b)) + ', then ' +
          n('x\u2082 = ' + MP.fmt(x0 / 2 + b) + '/2 + ' + MP.fmt(b) + ' = ' + MP.fmt(x0 / 4 + b * 1.5)) +
          (steps === 2 ? '' : ', then ' + n('x\u2083 = ' + MP.fmt(x0 / 4 + b * 1.5) + '/2 + ' + MP.fmt(b) + ' = ' + MP.fmt(x0 / 8 + b * 1.75))) +
          (steps < 4 ? '' : ', then ' + n('x\u2084 = ' + MP.fmt(x0 / 8 + b * 1.75) + '/2 + ' + MP.fmt(b) + ' = ' + MP.fmt(a))) + '.</p>'
      };
    }
  }

  /* Practice 2 — the fixed point of a halving machine */
  function genItFixed(rng) {
    for (let t = 0; t < 40; t++) {
      const b = MP.rangeInt(rng, 1, 80);
      const answer = 2 * b;
      const prompt = 'Repeat the rule ' + n('f(x) = x/2 + ' + MP.fmt(b)) + ' and it settles onto a fixed point. Where?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'it-fixed',
        tag: 'fixed point',
        params: { b: b },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Solve ' + n('x = x/2 + ' + MP.fmt(b)) + ': half of x must carry the offset, so ' + n('x = 2 × ' + MP.fmt(b) + ' = ' + MP.fmt(answer)) + '.</p>' +
          '<p>Every start leads to it, because the slope 1/2 is smaller than one.</p>'
      };
    }
  }

  /* Practice 3 — the period-2 orbit, asked at odd steps ONLY: an even step
     hands back the start, which the prompt already prints. x0 = 1 (the
     fixed point, where nothing flips) is dodged. */
  function genItCycle(rng) {
    for (let t = 0; t < 40; t++) {
      const steps = MP.pick(rng, [3, 5, 7, 101]);
      const x0 = MP.rangeInt(rng, -48, 48) / 4;
      if (x0 === 1) continue;
      const answer = 2 - x0; // odd step: the far side of the two-cycle
      const prompt = 'For ' + n('f(x) = 2 \u2212 x') + ' starting at ' + n('x\u2080 = ' + MP.fmt(x0)) + ', what is x' + n(sub(steps)) + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'it-cycle',
        tag: 'period two',
        params: { x0: x0, steps: steps },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Each flip swaps sides: odd steps land on ' + n('2 \u2212 x\u2080 = ' + MP.fmt(answer)) + ', even steps return to ' + n('x\u2080 = ' + MP.fmt(x0)) + '.</p>' +
          '<p>' + n(MP.fmt(steps)) + ' is odd, so x' + n(sub(steps)) + ' = ' + n(MP.fmt(answer)) + '. Every even step returns to the start.</p>'
      };
    }
  }

  /* Practice 4 — geometric iteration */
  function genItOrbit(rng) {
    const x0 = MP.rangeInt(rng, 2, 15);
    const steps = MP.rangeInt(rng, 2, 5);
    const answer = x0 * Math.pow(3, steps);
    return {
      kind: 'it-orbit',
      tag: 'geometric',
      params: { x0: x0, steps: steps },
      prompt: 'With ' + n('x\u2080 = ' + MP.fmt(x0)) + ' and ' + n('x\u2099\u208A\u2081 = 3x\u2099') + ', what is x\u2099 after ' + n(MP.fmt(steps)) + ' steps?',
      answer: answer,
      solution:
        '<p>Each step triples: ' + n(MP.fmt(x0) + ' × 3^' + MP.fmt(steps) + ' = ' + MP.fmt(answer)) + '. This is module 04\'s exponential growth.</p>'
    };
  }

  /* Practice 5 — one turn of the hump */
  function genItHumpNext(rng) {
    for (let t = 0; t < 40; t++) {
      const r = MP.rangeInt(rng, 13, 37) / 10;
      const x = MP.pick(rng, [0.25, 0.5, 0.75]);
      const answer = r * x * (1 - x);
      const prompt = 'The hump ' + n('f(x) = ' + MP.fmt(r) + '·x(1 \u2212 x)') + ' at ' + n('x = ' + MP.fmt(x)) + ': what is f(x)?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'it-hump-next',
        tag: 'the hump',
        params: { r: r, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>' + n(MP.fmt(r) + ' × ' + MP.fmt(x) + ' × (1 \u2212 ' + MP.fmt(x) + ') = ' + MP.fmt(r * x) + ' × ' + MP.fmt(1 - x) + ' = ' + MP.fmt(answer)) + '.</p>' +
          '<p>Growth times room: one turn of module 12\'s dial.</p>'
      };
    }
  }

  /* Practice 6 — arithmetic iteration */
  function genItSteps(rng) {
    const x0 = MP.rangeInt(rng, 1, 9);
    const d = MP.rangeInt(rng, 2, 6);
    const steps = MP.rangeInt(rng, 2, 4);
    const answer = x0 + d * steps;
    return {
      kind: 'it-steps',
      tag: 'arithmetic',
      params: { x0: x0, d: d, steps: steps },
      prompt: 'With ' + n('x\u2080 = ' + MP.fmt(x0)) + ' and ' + n('x\u2099\u208A\u2081 = x\u2099 + ' + MP.fmt(d)) + ', what is x\u2099 after ' + n(MP.fmt(steps)) + ' steps?',
      answer: answer,
      solution:
        '<p>Each step adds ' + n(MP.fmt(d)) + ': ' + n(MP.fmt(x0) + ' + ' + MP.fmt(d) + ' × ' + MP.fmt(steps) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice 7 — affine iteration two steps deep */
  function genItLin2(rng) {
    for (let t = 0; t < 40; t++) {
      const a = MP.rangeInt(rng, 2, 4);
      const b = MP.rangeInt(rng, 1, 9);
      const x0 = MP.rangeInt(rng, 1, 9);
      const steps = MP.rangeInt(rng, 1, 2);
      let v = x0;
      for (let k = 0; k < steps; k++) v = a * v + b;
      const answer = v;
      const prompt = 'With ' + n('x\u2080 = ' + MP.fmt(x0)) + ' and ' + n('x\u2099\u208A\u2081 = ' + MP.fmt(a) + 'x\u2099 + ' + MP.fmt(b)) + ', what is x\u2099 after ' + n(MP.fmt(steps)) + ' step' + (steps === 1 ? '' : 's') + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'it-lin2',
        tag: 'affine',
        params: { a: a, b: b, x0: x0, steps: steps },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Step by step: ' + n('x\u2081 = ' + MP.fmt(a) + ' × ' + MP.fmt(x0) + ' + ' + MP.fmt(b) + ' = ' + MP.fmt(a * x0 + b)) +
          (steps === 2 ? ', then ' + n('x\u2082 = ' + MP.fmt(a) + ' × ' + MP.fmt(a * x0 + b) + ' + ' + MP.fmt(b) + ' = ' + MP.fmt(answer)) + '.</p>' : '.</p>')
      };
    }
  }

  /* Practice 8 — read the fate off the slope at the fixed point. The fate is
     drawn first (one of four, uniformly), then a slope size in tenths on
     that fate's side of ±1 — so all four fates are exactly equally likely.
     The knife edges (slope exactly ±1, 0) are left out: 0 is a superstable
     orbit and ±1 are not decided by slope alone. */
  function genItFate(rng) {
    const fate = MP.pick(rng, FATES);
    const k = MP.rangeInt(rng, 1, 9);
    const near = fate === 'settles' || fate === 'flips while settling';
    const s = (fate === 'flips while settling' || fate === 'flips and escapes' ? -1 : 1) * (near ? k / 10 : (10 + k) / 10);
    if (fateOfSlope(s) !== fate) throw new Error('slope ' + s + ' does not give the fate ' + fate);
    return {
      kind: 'it-fate',
      tag: 'the slope decides',
      params: { s: s },
      outcomes: FATES.slice(),
      fate: fate,
      answer: s,
      check: fateCheck(fate),
      prompt:
        'At a rule\'s fixed point the slope is ' + n(MP.fmt(s)) +
        '. What happens to orbits started nearby? (' + FATES.join(' / ') + ')',
      solution:
        '<p>Each step multiplies the distance to the fixed point by ' + n(MP.fmt(s)) + ': size ' + n(MP.fmt(Math.abs(s))) + '.</p>' +
        '<p>' + (fate === 'settles'
          ? 'Smaller than one, so the orbit settles onto the fixed point.'
          : fate === 'flips while settling'
            ? 'Smaller than one in size, but negative, so the orbit settles onto the fixed point while changing sides each step.'
            : fate === 'escapes'
              ? 'Bigger than one, so the orbit moves away from the fixed point.'
              : 'Bigger than one in size, and negative, so the orbit changes sides each step while the swings grow, and it escapes the fixed point. The hump at ' +
                n('r = 3.2') + ' does this (slope ' + n(MP.fmt(2 - 3.2)) + '): the swings grow into its two-beat cycle.') + '</p>'
    };
  }

  /* Practice 9 — the hump's fixed point, 1 − 1/r. The question asks only
     WHERE the fixed point is: above r = 3 it repels (slope 2 − r is below
     −1), and the solution says so instead of claiming the orbit settles.
     r = 3 exactly (slope −1, the period-doubling knife edge) is dodged. */
  function genItHumpFixed(rng) {
    let r2 = MP.rangeInt(rng, 22, 78);
    if (r2 === 60) r2 = 61;
    const r = r2 / 20;
    const answer = 1 - 20 / r2;
    const repels = r > 3;
    return {
      kind: 'it-hump-fixed',
      tag: 'the hump\'s fixed point',
      params: { r: r, num: r2 - 20, den: r2 },
      prompt: 'The hump ' + n(MP.fmt(r) + '·x(1 \u2212 x)') + ' has a fixed point at ' + n('x* = 1 \u2212 1/r') + '. Where is it for ' + n('r = ' + MP.fmt(r)) + '?',
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>' + n('x* = 1 \u2212 1/' + MP.fmt(r) + ' = 1 \u2212 ' + MP.fmt(20 / r2, 4) + ' = ' + MP.ratioText(r2 - 20, r2)) + ' ≈ ' + n(MP.fmt(Number(answer.toPrecision(3)))) + '.</p>' +
        '<p>The slope there is ' + n('2 \u2212 r = ' + MP.fmt(2 - r)) + '. ' + (repels
          ? 'Bigger than one in size, and negative, so this fixed point repels: orbits started nearby do not settle on it.'
          : 2 - r < 0
            ? 'Negative, but smaller than one in size, so the fixed point attracts: orbits settle onto it while changing sides.'
            : 'Smaller than one, so the fixed point attracts: orbits settle onto it.') + '</p>'
    };
  }

  /* Placement generators — deliberately different functions from practice */

  function p5Next(rng) {
    for (let t = 0; t < 40; t++) {
      const c = MP.rangeInt(rng, 1, 15);
      const k = MP.rangeInt(rng, 1, 8);
      const x0 = 4 * k;
      const answer = k + c;
      const prompt = 'The rule ' + n('f(x) = x/4 + ' + MP.fmt(c)) + ' starts at ' + n('x\u2080 = ' + MP.fmt(x0)) + '. What is x\u2081?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p5-next',
        params: { c: c, x0: x0 },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(MP.fmt(x0) + '/4 + ' + MP.fmt(c) + ' = ' + MP.fmt(x0 / 4) + ' + ' + MP.fmt(c) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Odd steps only: x₂ would just hand back the start the prompt prints.
     x0 = 1 (the fixed point) is dodged. */
  function p5Cycle(rng) {
    for (let t = 0; t < 40; t++) {
      const x0 = MP.rangeInt(rng, -32, 32) / 4;
      if (x0 === 1) continue;
      const steps = MP.pick(rng, [3, 5, 7]);
      const answer = 2 - x0;
      const prompt = 'For ' + n('f(x) = 2 \u2212 x') + ' starting at ' + n('x\u2080 = ' + MP.fmt(x0)) + ', what is x' + n(sub(steps)) + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p5-cycle',
        params: { x0: x0, steps: steps },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Each flip swaps sides: odd steps land on ' + n('2 \u2212 x\u2080 = ' + MP.fmt(answer)) + ', even steps are back on ' + n(MP.fmt(x0)) + '.</p>' +
          '<p>' + n(MP.fmt(steps)) + ' is odd, and in a period-two orbit every odd step gives the second value.</p>'
      };
    }
  }

  function p5Orbit(rng) {
    const x0 = MP.rangeInt(rng, 2, 15);
    const steps = MP.rangeInt(rng, 1, 5);
    const answer = x0 * Math.pow(3, steps);
    return {
      kind: 'p5-orbit',
      params: { x0: x0, steps: steps },
      prompt: 'With ' + n('x\u2080 = ' + MP.fmt(x0)) + ' and ' + n('x\u2099\u208A\u2081 = 3x\u2099') + ', what is x\u2099 after ' + n(MP.fmt(steps)) + ' step' + (steps === 1 ? '' : 's') + '?',
      answer: answer,
      solution: '<p>' + n(MP.fmt(x0) + ' × 3^' + MP.fmt(steps) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function p5Fixed(rng) {
    for (let t = 0; t < 40; t++) {
      const q = MP.pick(rng, [2, 4, 5]);
      const c = MP.rangeInt(rng, 1, 20);
      const answer = c * q / (q - 1);
      const prompt = 'The rule ' + n('f(x) = x/' + MP.fmt(q) + ' + ' + MP.fmt(c)) + ' settles onto a fixed point. Where?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p5-fixed',
        params: { q: q, c: c },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Solve ' + n('x = x/' + MP.fmt(q) + ' + ' + MP.fmt(c)) + ': ' + n('x(1 \u2212 1/' + MP.fmt(q) + ') = ' + MP.fmt(c)) + ', so ' + n('x = ' + MP.ratioText(c * q, q - 1)) + '.</p>'
      };
    }
  }

  function p5Hump(rng) {
    for (let t = 0; t < 40; t++) {
      const r = MP.rangeInt(rng, 11, 39) / 10;
      const x = MP.rangeInt(rng, 2, 8) / 10;
      const answer = r * x * (1 - x);
      const prompt = 'The hump ' + n('f(x) = ' + MP.fmt(r) + '·x(1 \u2212 x)') + ' at ' + n('x = ' + MP.fmt(x)) + ': what is f(x)?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p5-hump',
        params: { r: r, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>' + n(MP.fmt(r) + ' × ' + MP.fmt(x) + ' × (1 \u2212 ' + MP.fmt(x) + ') = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  // The step at which a computer's own doubling-map orbit first reads exactly 0. The stored
  // start is a binary fraction with finitely many digits; each step shifts one digit out.
  MP.defineCalc('doublingZeroStep', function (x0) {
    let x = x0;
    for (let k = 1; k <= 400; k++) {
      x = 2 * x - Math.floor(2 * x);
      if (x === 0) return k;
    }
    return NaN;
  });

  MP.register('05', {
    title: 'Sequences & iteration',
    placement: true,
    placementGens: [p5Next, p5Cycle, p5Orbit, p5Fixed, p5Hump],
    exercises: [
      { id: 'it-next', gen: genItNext },
      { id: 'it-fixed', gen: genItFixed },
      { id: 'it-cycle', gen: genItCycle },
      { id: 'it-orbit', gen: genItOrbit },
      { id: 'it-hump-next', gen: genItHumpNext },
      { id: 'it-steps', gen: genItSteps },
      { id: 'it-lin2', gen: genItLin2 },
      { id: 'it-fate', gen: genItFate },
      { id: 'it-hump-fixed', gen: genItHumpFixed }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['05'];

    MPUI.chrome({ moduleId: '05' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1101,
      pass: 4,
      next: '06'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 501,
      items: mod.exercises
    });

    /* ----- iteration machine: time series + cobweb ----- */
    const tsCanvas = document.getElementById('it-ts');
    const cwCanvas = document.getElementById('it-cw');
    const rdN = document.getElementById('rd-n');
    const rdX = document.getElementById('rd-x');
    const rdFixed = document.getElementById('rd-fixed');
    const rdSlope = document.getElementById('rd-slope');
    const rdOrbit = document.getElementById('rd-orbit');
    const sliderR = document.getElementById('it-r');
    const sliderX0 = document.getElementById('it-x0');
    const valR = document.getElementById('it-r-val');
    const valX0 = document.getElementById('it-x0-val');
    const stepBtn = document.getElementById('it-step');
    const runBtn = document.getElementById('it-run');
    const resetBtn = document.getElementById('it-reset');

    const RULES = {
      halve: { label: 'x/2 + 1', lo: -2, hi: 10, start: { min: -2, max: 10, step: 0.25, home: 8 }, f: function (x) { return x / 2 + 1; }, fixed: function () { return 2; } },
      hump: { label: 'r·x(1−x)', lo: 0, hi: 1, start: { min: 0.05, max: 0.95, step: 0.05, home: 0.4 }, f: function (x) { return state.r * x * (1 - x); }, fixed: function () { return 1 - 1 / state.r; } },
      flip: { label: '2 − x', lo: -2, hi: 4, start: { min: -2, max: 4, step: 0.25, home: 3 }, f: function (x) { return 2 - x; }, fixed: function () { return 1; } }
    };
    const HUMP_MAX_N = 80;
    const state = { rule: 'halve', r: 2.9, x0: 8, n: 0 };

    function rule() { return RULES[state.rule]; }
    function orbit() { return MP.iterate(rule().f, state.x0, state.n); }
    function last() { const o = orbit(); return o[o.length - 1]; }
    // The slope of f at the machine's own fixed point — the number that
    // decides the fate (module 03's diagonal, made quantitative).
    function slopeAtFixed() {
      if (state.rule === 'halve') return MP.fmt(0.5) + ', attracts';
      if (state.rule === 'flip') return MP.fmt(-1) + ', cycles';
      return MP.fmt(2 - state.r, 6) + ' (= 2 − r)';
    }

    function draw() {
      const o = orbit();
      const seq = o;

      /* time series */
      const P1 = MPUI.plot.frame(tsCanvas, { height: 300, margin: { l: 44, r: 14, t: 14, b: 28 } });
      let lo = Infinity, hi = -Infinity;
      seq.forEach(function (v) { if (v < lo) lo = v; if (v > hi) hi = v; });
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      const pad = (hi - lo) * 0.15 + 0.1;
      P1.setDomain(0, Math.max(state.n, 1), lo - pad, hi + pad);
      P1.clear();
      P1.grid();
      const ts = seq.map(function (v, k) { return { x: k, y: v }; });
      P1.line(ts, { color: css('--accent'), width: 2 });
      ts.forEach(function (p) { P1.dot(p.x, p.y, { r: 2.5, color: css('--ink-soft') }); });
      P1.aria('Time series of the orbit: ' + seq.length + ' values from ' + MP.fmt(seq[0]) + ' to ' + MP.fmt(seq[seq.length - 1]) + '.');

      /* cobweb */
      const P2 = MPUI.plot.frame(cwCanvas, { height: 300, margin: { l: 44, r: 14, t: 14, b: 28 } });
      const d = rule();
      P2.setDomain(d.lo, d.hi, d.lo, d.hi);
      P2.clear();
      P2.grid();
      const curve = [];
      for (let k = 0; k <= 200; k++) {
        const x = d.lo + (d.hi - d.lo) * (k / 200);
        curve.push({ x: x, y: d.f(x) });
      }
      P2.line(curve, { color: css('--ink'), width: 1.8 });
      P2.line([{ x: d.lo, y: d.lo }, { x: d.hi, y: d.hi }], { color: css('--ink-faint'), width: 1.2, dash: [6, 5] });
      if (state.n > 0) {
        P2.line(MP.cobwebPath(d.f, state.x0, state.n).map(function (p) { return { x: p.x, y: p.y }; }),
          { color: css('--accent'), width: 1.6 });
      }
      const fp = d.fixed();
      if (fp >= d.lo && fp <= d.hi) {
        P2.ctx.beginPath();
        P2.ctx.arc(P2.sx(fp), P2.sy(fp), 6, 0, Math.PI * 2);
        P2.ctx.strokeStyle = css('--ink');
        P2.ctx.lineWidth = 1.5;
        P2.ctx.stroke();
      }
      P2.dot(state.x0, 0, { r: 3.5, color: css('--ink') });
      P2.aria('Cobweb diagram for ' + d.label + ' with the diagonal y = x, the curve, a ringed fixed point, and the staircase of the orbit so far.');

      /* readouts */
      rdN.textContent = MP.fmt(state.n);
      rdX.textContent = MP.fmt(last());
      rdFixed.textContent = MP.fmt(fp, 6);
      rdSlope.textContent = slopeAtFixed();
      statusOrbit(seq);
    }

    function statusOrbit(seq) {
      const tail = seq.slice(-Math.min(40, seq.length - 1) - 1);
      const last = seq[seq.length - 1];
      if (Math.abs(last) > 1e8) {
        rdOrbit.textContent = 'diverged';
        return;
      }
      const p = MP.detectPeriod(tail, 1e-6);
      if (state.n === 0) rdOrbit.textContent = 'no steps yet';
      else if (p === 1) rdOrbit.textContent = 'settled at a fixed point';
      else if (p >= 2) rdOrbit.textContent = 'cycling with period ' + p;
      else rdOrbit.textContent = 'no cycle yet, keep stepping';
    }

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    // the start slider covers the values the chosen rule is drawn for, and always shows the start in use
    function fitStart() {
      const s = rule().start;
      sliderX0.min = String(s.min);
      sliderX0.max = String(s.max);
      sliderX0.step = String(s.step);
      const k = Math.round((state.x0 - s.min) / s.step);
      if (state.x0 < s.min || state.x0 > s.max) state.x0 = s.home;
      else state.x0 = Number((s.min + k * s.step).toFixed(2));
      sliderX0.value = String(state.x0);
      valX0.textContent = MP.fmt(state.x0);
    }

    function reset() {
      state.n = 0;
      draw();
    }

    function step() {
      if (state.rule === 'hump' && Math.abs(last()) > 1e8) return;
      state.n++;
      draw();
    }

    stepBtn.addEventListener('click', function () {
      stopRun();
      step();
    });

    let timer = 0;
    function stopRun() {
      if (timer) { clearInterval(timer); timer = 0; runBtn.textContent = 'Run'; }
    }
    runBtn.addEventListener('click', function () {
      if (timer) { stopRun(); return; }
      runBtn.textContent = 'Pause';
      timer = setInterval(function () {
        step();
        if (state.n >= HUMP_MAX_N || Math.abs(last()) > 1e8) stopRun();
      }, 280);
    });

    resetBtn.addEventListener('click', function () {
      stopRun();
      reset();
    });

    document.querySelectorAll('.opseg [data-rule]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        stopRun();
        state.rule = btn.getAttribute('data-rule');
        document.querySelectorAll('.opseg [data-rule]').forEach(function (other) {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        sliderR.disabled = state.rule !== 'hump';
        fitStart();
        state.n = 0;
        draw();
      });
    });

    sliderR.addEventListener('input', function () {
      state.r = Number(sliderR.value);
      valR.textContent = MP.fmt(state.r);
      state.n = 0;
      draw();
    });
    sliderX0.addEventListener('input', function () {
      state.x0 = Number(sliderX0.value);
      valX0.textContent = MP.fmt(state.x0);
      state.n = 0;
      draw();
    });

    MPUI.onResize(draw);
    draw();
  });
})();
