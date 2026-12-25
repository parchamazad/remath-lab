/* ============================================================
   Remath Lab module 02 — Fractions, ratios & percentages.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM
   and recomputes every answer through its own BigInt rational
   path. The interactive wiring below the guard is browser-only.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  // a fraction as written, not reduced: a worked line shows 3/9 on the way to 1/3
  function over(a, b) { return MP.fmt(a) + '/' + MP.fmt(b); }
  // a sum counted in pieces of the same size, with the reduced form when it differs
  function pieces(a, c, d) {
    const raw = over(a + c, d), low = MP.fracStr(a + c, d);
    return n(over(a, d) + ' + ' + over(c, d) + ' = ' + raw + (raw === low ? '' : ' = ' + low));
  }
  // "as a decimal" asks for the form as well as the value
  function decimalCheck(answer) {
    return function (u, raw) { return typeof u === 'number' && Math.abs(u - answer) <= 1e-9 && /^\s*[+-]?\d*\.?\d+\s*$/.test(String(raw)); };
  }

  // Form grading for reduce-exercises: the raw input must be an explicit
  // fraction equal to m/n AND in lowest terms. "2/4" for 1/2 is the same
  // number but not the answer.
  function lowestTermsCheck(m, nn) {
    return function (u, raw) {
      const mth = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(raw));
      if (!mth) return false;
      const p = Number(mth[1]);
      const q = Number(mth[2]);
      if (q === 0 || MP.gcd(p, q) !== 1) return false;
      return p === m && q === nn;
    };
  }

  /* Practice 1 — adding fractions via a common denominator */
  function genFracAdd(rng) {
    const b = MP.rangeInt(rng, 2, 9);
    let d = MP.rangeInt(rng, 2, 9);
    if (d === b) d = (d === 9) ? 2 : d + 1;
    const a = MP.rangeInt(rng, 1, b - 1);
    const c = MP.rangeInt(rng, 1, d - 1);
    const lcm = b * d / MP.gcd(b, d);
    const na = a * lcm / b;
    const nc = c * lcm / d;
    const answer = (a * d + c * b) / (b * d);
    const prompt = 'Compute ' + n(MP.fracStr(a, b) + ' + ' + MP.fracStr(c, d)) + '.';
    if (MP.standaloneNum(prompt, answer)) return genFracAdd(rng);
    return {
      kind: 'frac-add',
      tag: 'common denominators',
      params: { a: a, b: b, c: c, d: d },
      prompt: prompt,
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>Common denominator: ' + n(MP.fmt(lcm)) + ' fits both, since ' + [[a, b, na], [c, d, nc]].filter(function (f) { return f[1] !== lcm; }).map(function (f) { return n(over(f[0], f[1]) + ' = ' + over(f[2], lcm)); }).join(' and ') +
          (b === lcm || d === lcm ? '; ' + n(b === lcm ? over(a, b) : over(c, d)) + ' already has it' : '') + '.</p>' +
        '<p>Count the pieces: ' + pieces(na, nc, lcm) + '.</p>'
    };
  }

  /* Practice 2 — multiplying fractions, with a built-in cancellation */
  function genFracMul(rng) {
    const b = MP.rangeInt(rng, 2, 6);
    const a = MP.rangeInt(rng, 1, b - 1);
    const k = MP.rangeInt(rng, 2, 4);
    const c = k * b;
    let d = MP.rangeInt(rng, 2, 9);
    while (d === c) d = MP.rangeInt(rng, 2, 9); // keep both factors ≠ 1
    const answer = (a * c) / (b * d);
    const prompt = 'Compute ' + n(MP.fracStr(a, b) + ' × ' + MP.fracStr(c, d)) + '.';
    if (MP.standaloneNum(prompt, answer)) return genFracMul(rng);
    return {
      kind: 'frac-mul',
      tag: 'multiplying',
      params: { a: a, b: b, c: c, d: d, k: k },
      prompt: prompt,
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>Straight across: ' + n(MP.fmt(a) + ' × ' + MP.fmt(c) + ' = ' + MP.fmt(a * c) + ' and ' + MP.fmt(b) + ' × ' + MP.fmt(d) + ' = ' + MP.fmt(b * d)) + '.</p>' +
        '<p>Reduce: ' + n(over(a * c, b * d) + ' = ' + MP.fracStr(a * c, b * d)) + '. The two ' + n(MP.fmt(b)) + 's cancel.</p>'
    };
  }

  /* Practice 3 — a fraction OF a quantity */
  function genFracOf(rng) {
    for (let t = 0; t < 40; t++) {
      const b = MP.rangeInt(rng, 3, 6);
      const a = MP.rangeInt(rng, 1, b - 1);
      const k = MP.rangeInt(rng, 4, 12);
      const w = b * k;
      const answer = a * k;
      const prompt = 'What is ' + n(MP.fracStr(a, b) + ' of ' + MP.fmt(w)) + '?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'frac-of',
        tag: 'fraction of',
        params: { a: a, b: b, w: w },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>One part is ' + n(MP.fmt(w) + ' ÷ ' + MP.fmt(b) + ' = ' + MP.fmt(k)) + '.</p>' +
          '<p>Take ' + n(MP.fmt(a)) + ' of those parts: ' + n(MP.fmt(k) + ' × ' + MP.fmt(a) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 4 — reducing an equivalent fraction (graded on form) */
  function genEqFrac(rng) {
    const k = MP.rangeInt(rng, 2, 5);
    const m = MP.rangeInt(rng, 1, 6);
    let nn = m + MP.rangeInt(rng, 1, 6);
    while (MP.gcd(m, nn) !== 1) nn++;
    const a = m * k;
    const b = nn * k;
    const answer = m / nn;
    return {
      kind: 'eq-frac',
      tag: 'reducing',
      params: { a: a, b: b, m: m, n: nn, k: k },
      prompt: 'Reduce ' + n(a + '/' + b) + ' to lowest terms.',
      answer: answer,
      tol: 1e-9,
      check: lowestTermsCheck(m, nn),
      solution:
        '<p>Top and bottom share ' + n(MP.fmt(k)) + '. Divide both by it: ' + n(a + '/' + b + ' = ' + MP.fracStr(m, nn)) + '.</p>' +
        '<p>They share no other factor, so this is lowest terms. ' + n((m * 2) + '/' + (nn * 2)) + ' is the same number, but the question asks for lowest terms.</p>'
    };
  }

  /* Practice 5 — scaling a ratio (parts unequal, lowest terms) */
  function genRatioScale(rng) {
    let a = MP.rangeInt(rng, 2, 6);
    let b = MP.rangeInt(rng, 2, 6);
    while (a === b || MP.gcd(a, b) !== 1) {
      a = MP.rangeInt(rng, 2, 6);
      b = MP.rangeInt(rng, 2, 6);
    }
    const k = MP.rangeInt(rng, 2, 6);
    const answer = b * k;
    return {
      kind: 'ratio-scale',
      tag: 'ratios',
      params: { a: a, b: b, k: k },
      prompt:
        'A cordial mix is ' + n(MP.fmt(a) + ' : ' + MP.fmt(b)) + '. ' +
        'Scale it so the cordial part reaches ' + n(MP.fmt(a * k)) + '. How much water does the bigger batch need?',
      answer: answer,
      solution:
        '<p>Scaling multiplies both parts: the batch grew ×' + n(MP.fmt(k)) + ', so the water goes ' + n(MP.fmt(b) + ' × ' + MP.fmt(k) + ' = ' + MP.fmt(answer)) + '.</p>' +
        '<p>The mix is still ' + n(MP.fmt(a) + ' : ' + MP.fmt(b)) + ', because equivalent ratios keep the same proportions.</p>'
    };
  }

  /* Practice 6 — a percent of a quantity */
  function genPercentOf(rng) {
    const p = MP.pick(rng, [5, 10, 15, 20, 25, 30, 40, 50, 60, 75]);
    const w = MP.rangeInt(rng, 2, 9) * 100;
    const answer = p * w / 100;
    return {
      kind: 'percent-of',
      tag: 'percents',
      params: { p: p, w: w },
      prompt: 'What is ' + n(MP.fmt(p) + '% of ' + MP.fmt(w)) + '?',
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(p) + '% = ' + MP.fracStr(p, 100)) + ' of the whole: ' + n(MP.fmt(w) + ' × ' + MP.fracStr(p, 100) + ' = ' + MP.fmt(answer)) + '.</p>' +
        '<p>Or per hundred: ' + n(MP.fmt(p)) + ' for every hundred, and there are ' + n(MP.fmt(w / 100)) + ' of those here.</p>'
    };
  }

  /* Practice 7 — fraction to terminating decimal */
  function genFracDecimal(rng) {
    const b = MP.pick(rng, [2, 4, 5, 8, 10, 16, 20, 25, 40, 50]);
    const a = MP.rangeInt(rng, 1, b - 1);
    const answer = a / b;
    return {
      kind: 'frac-decimal',
      tag: 'decimals',
      params: { a: a, b: b },
      prompt: 'Write ' + n(MP.fracStr(a, b)) + ' as a decimal.',
      answer: answer,
      tol: 1e-9,
      check: decimalCheck(answer),
      solution:
        '<p>' + n(MP.fracStr(a, b) + ' = ' + MP.fmt(answer)) + '. The only prime factors of the denominator are 2 and 5, so the decimal ends.</p>' +
        '<p>Thirds and sevenths never end; their digits repeat in a cycle.</p>'
    };
  }

  /* Practice 8 — compounding percentages (changes multiply) */
  function genPctCompound(rng) {
    for (let t = 0; t < 40; t++) {
      const STEPS = [-75, -50, -25, 25, 50, 75, 100, 200];
      const p1 = MP.pick(rng, STEPS);
      const p2 = MP.pick(rng, STEPS);
      const answer = (1 + p1 / 100) * (1 + p2 / 100) * 100 - 100;
      const verb1 = p1 >= 0 ? 'rises' : 'falls';
      const verb2 = p2 >= 0 ? 'rises' : 'falls';
      const prompt =
        'A price ' + verb1 + ' ' + n(MP.fmt(Math.abs(p1)) + '%') + ', then ' + verb2 + ' ' +
        n(MP.fmt(Math.abs(p2)) + '%') + '. What is the net change in percent? (Start from 100; negative means a loss.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'pct-compound',
        tag: 'compounding',
        params: { p1: p1, p2: p2 },
        prompt: prompt,
        answer: answer,
        unit: '%',
        tol: 1e-9,
        solution:
          '<p>Changes multiply: ' + n('100 → ' + MP.fmt(100 * (1 + p1 / 100)) + ' → ' + MP.fmt(100 * (1 + p1 / 100) * (1 + p2 / 100))) + ', which is ×' + MP.fmt(1 + p1 / 100) + ' then ×' + MP.fmt(1 + p2 / 100) + '.</p>' +
          '<p>Net: ' + n(MP.fmt(answer) + '%') + (answer === 0 ? ', back where you started.' : '.') + '</p>'
      };
    }
  }

  /* Practice 9 — unit rates (setup for module 09) */
  function genUnitRate(rng) {
    for (let t = 0; t < 40; t++) {
      const time = MP.rangeInt(rng, 2, 6);
      const k = MP.rangeInt(rng, 3, 15);
      const total = time * k;
      const answer = k;
      const prompt = 'A printer turns out ' + n(MP.fmt(total)) + ' pages in ' + n(MP.fmt(time)) + ' minutes. How many pages per minute?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'unit-rate',
        tag: 'unit rates',
        params: { total: total, time: time },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Per one minute: ' + n(MP.fmt(total) + ' ÷ ' + MP.fmt(time) + ' = ' + MP.fmt(answer)) + ' pages per minute.</p>' +
          '<p>Speeds, prices and wages are unit rates too. Module 09 takes the idea to a single instant.</p>'
      };
    }
  }

  /* Placement generators — deliberately different functions from practice */

  function p2Unit(rng) {
    const a = MP.rangeInt(rng, 2, 12);
    let b = MP.rangeInt(rng, 2, 12);
    if (b === a) b = (b === 12) ? 2 : b + 1;
    const answer = 1 / a + 1 / b;
    return {
      kind: 'p2-unit',
      params: { a: a, b: b },
      prompt: 'Compute ' + n(MP.fracStr(1, a) + ' + ' + MP.fracStr(1, b)) + '.',
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>Common denominator ' + n(MP.fmt(a * b)) + ': ' + pieces(b, a, a * b) + '.</p>'
    };
  }

  function p2Reduce(rng) {
    const k = MP.rangeInt(rng, 2, 5);
    const m = MP.rangeInt(rng, 1, 6);
    let nn = m + MP.rangeInt(rng, 1, 6);
    while (MP.gcd(m, nn) !== 1) nn++;
    const a = m * k;
    const b = nn * k;
    const answer = m / nn;
    return {
      kind: 'p2-reduce',
      params: { a: a, b: b, m: m, n: nn, k: k },
      prompt: 'Reduce ' + n(a + '/' + b) + ' to lowest terms.',
      answer: answer,
      tol: 1e-9,
      check: lowestTermsCheck(m, nn),
      solution:
        '<p>Divide top and bottom by ' + n(MP.fmt(k)) + ': ' + n(a + '/' + b + ' = ' + MP.fracStr(m, nn)) + '.</p>'
    };
  }

  function p2Of(rng) {
    const b = MP.rangeInt(rng, 3, 9);
    const k = MP.rangeInt(rng, 3, 14);
    const w = b * k;
    const answer = k;
    const prompt = 'What is ' + n(MP.fracStr(1, b) + ' of ' + MP.fmt(w)) + '?';
    if (MP.standaloneNum(prompt, answer)) return p2Of(rng);
    return {
      kind: 'p2-of',
      params: { b: b, w: w, k: k },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(w) + ' ÷ ' + MP.fmt(b) + ' = ' + MP.fmt(k)) + ', which is one part out of ' + n(MP.fmt(b)) + '.</p>'
    };
  }

  function p2Ratio(rng) {
    let a = MP.rangeInt(rng, 2, 7);
    let b = MP.rangeInt(rng, 2, 7);
    while (a === b || MP.gcd(a, b) !== 1) {
      a = MP.rangeInt(rng, 2, 7);
      b = MP.rangeInt(rng, 2, 7);
    }
    const k = MP.rangeInt(rng, 2, 5);
    const answer = b * k;
    return {
      kind: 'p2-ratio',
      params: { a: a, b: b, k: k },
      prompt: 'A mix is ' + n(MP.fmt(a) + ' : ' + MP.fmt(b)) + '. Scale the batch ×' + n(MP.fmt(k)) + '. How many of the second part?',
      answer: answer,
      solution:
        '<p>Both parts multiply by the same factor: ' + n(MP.fmt(b) + ' × ' + MP.fmt(k) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function p2Pct(rng) {
    const p = MP.pick(rng, [5, 10, 15, 20, 25, 30, 40, 50, 60, 75]);
    const w = MP.rangeInt(rng, 2, 9) * 100;
    const answer = p * w / 100;
    return {
      kind: 'p2-pct',
      params: { p: p, w: w },
      prompt: 'What is ' + n(MP.fmt(p) + '% of ' + MP.fmt(w)) + '?',
      answer: answer,
      solution:
        '<p>' + n(MP.fmt(p) + '% = ' + MP.fracStr(p, 100)) + ': ' + n(MP.fmt(w) + ' × ' + MP.fracStr(p, 100) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  MP.register('02', {
    title: 'Fractions, ratios & percentages',
    placement: true,
    placementGens: [p2Unit, p2Reduce, p2Of, p2Ratio, p2Pct],
    exercises: [
      { id: 'frac-add', gen: genFracAdd },
      { id: 'frac-mul', gen: genFracMul },
      { id: 'frac-of', gen: genFracOf },
      { id: 'eq-frac', gen: genEqFrac },
      { id: 'ratio-scale', gen: genRatioScale },
      { id: 'percent-of', gen: genPercentOf },
      { id: 'frac-decimal', gen: genFracDecimal },
      { id: 'pct-compound', gen: genPctCompound },
      { id: 'unit-rate', gen: genUnitRate }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['02'];

    MPUI.chrome({ moduleId: '02' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 951,
      pass: 4,
      next: '03'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 201,
      items: mod.exercises
    });

    /* ----- ratio mixer ----- */
    const barA = document.getElementById('mx-bar-a');
    const barB = document.getElementById('mx-bar-b');
    const countA = document.getElementById('mx-count-a');
    const countB = document.getElementById('mx-count-b');
    const outRatio = document.getElementById('mx-ratio');
    const outFrac = document.getElementById('mx-frac');
    const outDec = document.getElementById('mx-dec');
    const outPct = document.getElementById('mx-pct');
    const outEquiv = document.getElementById('mx-equiv');
    const sliderA = document.getElementById('mx-a');
    const sliderB = document.getElementById('mx-b');

    const state = { a: 3, b: 2, scale: 1 };

    function draw() {
      const A = state.a * state.scale;
      const B = state.b * state.scale;
      const whole = state.a + state.b;
      barA.style.width = (state.a / whole * 100) + '%';
      barB.style.width = (state.b / whole * 100) + '%';
      countA.textContent = MP.fmt(A);
      countB.textContent = MP.fmt(B);
      const g = MP.gcd(state.a, state.b);
      outRatio.textContent = (state.a / g) + ' : ' + (state.b / g) + '  (batch ' + MP.fmt(A) + ' : ' + MP.fmt(B) + ')';
      outFrac.textContent = MP.fracStr(state.a, whole);
      outDec.textContent = MP.fmt(state.a / whole);
      outPct.textContent = MP.fmt(state.a / whole * 100) + '%';
      outEquiv.textContent = state.a + ':' + state.b + ' = ' + (state.a * 2) + ':' + (state.b * 2) + ' = ' + (state.a * 3) + ':' + (state.b * 3);
    }

    sliderA.addEventListener('input', function () {
      state.a = Number(sliderA.value);
      document.getElementById('mx-a-val').textContent = MP.fmt(state.a);
      draw();
    });
    sliderB.addEventListener('input', function () {
      state.b = Number(sliderB.value);
      document.getElementById('mx-b-val').textContent = MP.fmt(state.b);
      draw();
    });

    document.querySelectorAll('.opseg [data-scale]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.scale = Number(btn.getAttribute('data-scale'));
        document.querySelectorAll('.opseg [data-scale]').forEach(function (other) {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        draw();
      });
    });

    draw();
    MPUI.onResize(function () { draw(); });
  });
})();
