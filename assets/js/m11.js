/* ============================================================
   Remath Lab module 11 — Dynamical systems: rules that repeat.
   Pure part (the rules, the steppers, the generators, answers
   and solutions) is defined for every environment; the headless
   checker runs it without DOM and recomputes everything through
   its own implementations (its own orbits, its own Euler, Heun
   and Runge–Kutta loops, its own 310-digit orbit).
   The interactive wiring below the guard is browser-only: four
   panels — maps against flows, steps that can lie, two species,
   and how much a rule stretches.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  // A number that is not a measured quantity (a ratio, a count): the
  // units rule leaves these alone.
  function pure(v, sig) { return '<span class="num" data-count="true">' + MP.fmt(v, sig) + '</span>'; }
  // Notation whose numbers are not measured quantities: declared unitless.
  function unitless(text) { return '<span class="num" data-unitless="true">' + text + '</span>'; }
  const fmt = MP.fmt;
  const NUM_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const TENS_WORD = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  // a count in words (a count is not a measured quantity, so it takes no unit)
  function words(v) {
    if (v < NUM_WORD.length) return NUM_WORD[v];
    if (v < 20) return { 13: 'thirteen', 15: 'fifteen', 18: 'eighteen' }[v] || NUM_WORD[v - 10] + 'teen';
    if (v < 100) return TENS_WORD[Math.floor(v / 10)] + (v % 10 ? '-' + NUM_WORD[v % 10] : '');
    return NUM_WORD[Math.floor(v / 100)] + ' hundred' + (v % 100 ? ' ' + words(v % 100) : '');
  }
  // As many significant digits as fit in six (and never more than six
  // decimal places)
  function fix(v) {
    for (let d = 6; d >= 2; d--) {
      if (Math.abs(Number(v.toPrecision(d)) * 1e6 - Math.round(Number(v.toPrecision(d)) * 1e6)) < 1e-4) return fmt(v, d);
    }
    return fmt(v, 2);
  }
  // An exact value, printed with its unit
  function at(v, unit) { return n(fix(v) + ' ' + unit); }
  // the form of a unit that agrees with its number: "1 degree Celsius", "2 degrees Celsius"
  function unitForm(v, one, many) { return Number(v.toPrecision(9)) === 1 ? one : many; }
  function atU(v, U) { return n(fix(v) + ' ' + unitForm(v, U[0], U[1])); }
  // A value with no short decimal: four significant digits, behind "≈"
  function about(v, one, many) { return n(fmt(v, 4) + ' ' + unitForm(v, one, many)); }
  // A length of time whose unit has two forms: "1 day" and "2 days" alike
  function dur(v, U) { return n(fix(v) + ' ' + (Number(v.toPrecision(6)) === 1 ? U[0] : U[1])); }
  // A formula hint is a seeded coin flip: about half the prompts state
  // the rule the question tests, the rest leave it to the solution,
  // which always shows it (checker rule FH).
  function wantsHint(rng) { return rng() < 0.5; }
  const PURE = ' (It is a pure number.)';
  const MIN = [['minute', 'minutes'], ['second', 'seconds'], ['hour', 'hours'], ['day', 'days'], ['year', 'years']];

  /* ---------- maps: a rule applied again and again ----------
     x ← f(x).  Module 05 (sequences & iteration) already gives the slope
     rule for the fixed point of a map; nothing here repeats it, only uses it. */
  function hump(x, r) { return r * x * (1 - x); }
  function humpSlope(x, r) { return r * (1 - 2 * x); }
  function humpFixed(r) { return 1 - 1 / r; }
  // the gap between the hump's orbit from 0.3 and its fixed point, after n steps
  function mapGap(r, steps) {
    let x = 0.3;
    for (let k = 0; k < steps; k++) x = r * x * (1 - x);
    return Math.abs(x - humpFixed(r));
  }
  // the two-cycle of the hump for 3 < r < 1 + √6: the two fixed points of f ∘ f that are not fixed points of f
  function cyclePair(r) {
    const d = Math.sqrt((r - 3) * (r + 1));
    return [(r + 1 - d) / (2 * r), (r + 1 + d) / (2 * r)];
  }
  // the slope of f ∘ f at a point of the cycle: the product of the two slopes
  function cycleProduct(r) { const c = cyclePair(r); return humpSlope(c[0], r) * humpSlope(c[1], r); }
  // a map's fixed point: the size of the slope decides; a flow's equilibrium: its sign
  function mapVerdict(slope) { return Math.abs(slope) < 1 ? 'attracts' : Math.abs(slope) > 1 ? 'repels' : 'undecided'; }
  function flowVerdict(slope) { return slope < 0 ? 'attracts' : slope > 0 ? 'repels' : 'undecided'; }
  // a rule read as a map or as a flow: its fixed points and the slope at each; `above(x)` says which way x moves there
  const RULES = {
    humpmap: { kind: 'map', name: 'the hump, as a map', dial: 'r', min: 1, max: 4, step: 0.05, start: 3.6,
      facts: function (r) { return { points: [0, humpFixed(r)], slopes: [r, 2 - r], above: function (x) { return hump(x, r) - x; } }; },
      rule: function (r) { return unitless('x ← ' + fmt(r, 4) + ' x(1 − x)'); } },
    humpflow: { kind: 'flow', name: 'the hump, as a flow', dial: 'k', min: 1, max: 4, step: 0.05, start: 3.6,
      facts: function (k) { return { points: [0, 1], slopes: [k, -k], above: function (x) { return k * x * (1 - x); } }; },
      rule: function (k) { return unitless('dx/dt = ' + fmt(k, 4) + ' x(1 − x)'); } },
    flip: { kind: 'map', name: 'the flip', dial: null,
      facts: function () { return { points: [0.5], slopes: [-1], above: function (x) { return 1 - 2 * x; } }; },
      rule: function () { return unitless('x ← 1 − x'); } },
    cooling: { kind: 'flow', name: 'cooling, as a flow', dial: 'b', min: 0.2, max: 3, step: 0.1, start: 1,
      facts: function (b) { return { points: [1], slopes: [-b], above: function (x) { return b * (1 - x); } }; },
      rule: function (b) { return unitless('dx/dt = ' + fmt(b, 4) + ' (1 − x)'); } },
    stepping: { kind: 'map', name: 'cooling, solved in steps', dial: 'h × b', min: 0, max: 3, step: 0.1, start: 2,
      facts: function (hb) { return { points: [1], slopes: [1 - hb], above: function (x) { return hb * (1 - x); } }; },
      rule: function (hb) { return unitless('x ← x + ' + fmt(hb, 4) + ' (1 − x)'); } }
  };
  function ruleVerdict(key, dial) {
    const rule = RULES[key], facts = rule.facts(dial);
    return { kind: rule.kind, points: facts.points, slopes: facts.slopes, verdicts: facts.slopes.map(function (s) { return rule.kind === 'map' ? mapVerdict(s) : flowVerdict(s); }), above: facts.above };
  }
  // the orbit a rule produces from a start: n steps of the map, or the same span of time for the flow
  function ruleOrbit(key, dial, x0, count) {
    const rule = RULES[key];
    const out = [x0];
    if (rule.kind === 'map') {
      let x = x0;
      for (let k = 0; k < count; k++) { x = x + rule.facts(dial).above(x); out.push(x); }
      return out;
    }
    // a flow is followed with very small Runge–Kutta steps, so that the drawing shows the flow itself
    const g = rule.facts(dial).above, dt = 0.01;
    let x = x0;
    for (let k = 0; k < count; k++) { for (let j = 0; j < 25; j++) x = stepOnce('rk4', g, x, dt); out.push(x); }
    return out;
  }

  /* ---------- steps: following dx/dt = g(x) in time ----------
     Euler reads the slope once per step, Heun twice, Runge–Kutta four times. */
  const METHODS = ['euler', 'heun', 'rk4'];
  const METHOD_NAME = { euler: 'Euler', heun: 'Heun', rk4: 'RK4' };
  const COST = { euler: 1, heun: 2, rk4: 4 };
  const BY_COST = { 1: 'euler', 2: 'heun', 4: 'rk4' };
  // one step; `count.n` grows by the number of times the slope g was read
  function stepOnce(method, g, y, h, count) {
    if (method === 'euler') { if (count) count.n++; return y + h * g(y); }
    if (method === 'heun') {
      const k1 = g(y), k2 = g(y + h * k1);
      if (count) count.n += 2;
      return y + h * (k1 + k2) / 2;
    }
    const k1 = g(y), k2 = g(y + h * k1 / 2), k3 = g(y + h * k2 / 2), k4 = g(y + h * k3);
    if (count) count.n += 4;
    return y + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
  }
  // the computed values at t = 0, h, 2h, … up to tEnd
  function solve(method, g, y0, h, tEnd) {
    const n = Math.max(1, Math.round(tEnd / h)), out = [y0];
    let y = y0;
    for (let k = 0; k < n; k++) { y = stepOnce(method, g, y, h); out.push(y); }
    return out;
  }
  function slopeReads(method, g, y, h) { const count = { n: 0 }; stepOnce(method, g, y, h, count); return count.n; }
  // dy/dt = y from 1 to t = 1 in n steps: how far the answer is from e
  function growError(method, n) {
    const ys = solve(method, function (y) { return y; }, 1, 1 / n, 1);
    return Math.abs(ys[n] - Math.E);
  }
  // what one Euler step does to dy/dt = −k y: multiply by 1 − h k
  function eulerFactor(k, h) { return 1 - h * k; }
  function eulerDecay(k, h, steps) {
    let y = 1;
    for (let j = 0; j < steps; j++) y *= 1 - h * k;
    return y;
  }
  // what Euler's computed values do on dy/dt = −k y, although the true solution only decays
  function eulerMood(k, h) {
    const f = 1 - h * k;
    return Math.abs(f) < 1 ? (f < 0 ? 'flips while it decays' : 'decays') : Math.abs(f) === 1 ? 'neither decays nor grows' : 'grows';
  }

  // the smallest number of Euler steps to t = 1 on dy/dt = y that is at least as accurate as RK4 with `n0` steps
  function eulerStepsToMatch(n0) {
    const target = growError('rk4', n0);
    let lo = 1, hi = 1;
    while (growError('euler', hi) > target) hi *= 2;
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (growError('euler', mid) > target) lo = mid; else hi = mid; }
    return hi;
  }
  // on dy/dt = −k y, the first value of h k at which a method's multiplier is not below 1 in size
  function methodLimit(method) {
    const factor = function (z) { return stepOnce(method, function (y) { return -z * y; }, 1, 1); };
    let lo = 0, hi = 6;
    for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (Math.abs(factor(mid)) < 1) lo = mid; else hi = mid; }
    return lo;
  }

  /* ---------- two species: Lotka–Volterra, every rate 1 ----------
     dx/dt = x(1 − y), dy/dt = y(x − 1).  V = x − ln x + y − ln y does not change along a true orbit. */
  const LV_X0 = 2, LV_Y0 = 1;
  function lvRate(x, y) { return [x * (1 - y), y * (x - 1)]; }
  function lvV(x, y) { return x - Math.log(x) + y - Math.log(y); }
  // the computed orbit; it stops where a method drives a population to zero or below
  function lvSolve(method, h, tEnd) {
    const n = Math.max(1, Math.round(tEnd / h)), xs = [LV_X0], ys = [LV_Y0];
    let x = LV_X0, y = LV_Y0, died = false;
    for (let k = 0; k < n; k++) {
      const k1 = lvRate(x, y);
      let dx, dy;
      if (method === 'euler') { dx = k1[0]; dy = k1[1]; }
      else if (method === 'heun') {
        const k2 = lvRate(x + h * k1[0], y + h * k1[1]);
        dx = (k1[0] + k2[0]) / 2; dy = (k1[1] + k2[1]) / 2;
      } else {
        const k2 = lvRate(x + h * k1[0] / 2, y + h * k1[1] / 2), k3 = lvRate(x + h * k2[0] / 2, y + h * k2[1] / 2), k4 = lvRate(x + h * k3[0], y + h * k3[1]);
        dx = (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6; dy = (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
      }
      x += h * dx; y += h * dy;
      if (!(x > 0 && y > 0)) { died = true; break; }
      xs.push(x); ys.push(y);
    }
    return { x: xs, y: ys, died: died, t: (xs.length - 1) * h };
  }
  // the change in V between the start and the end of a computed run
  function lvDrift(method, h, tEnd) {
    const s = lvSolve(method, h, tEnd), k = s.x.length - 1;
    return lvV(s.x[k], s.y[k]) - lvV(LV_X0, LV_Y0);
  }
  // the largest change in V anywhere along a computed run
  function lvDriftMax(method, h, tEnd) {
    const s = lvSolve(method, h, tEnd), v0 = lvV(LV_X0, LV_Y0);
    let worst = 0;
    for (let k = 0; k < s.x.length; k++) worst = Math.max(worst, Math.abs(lvV(s.x[k], s.y[k]) - v0));
    return worst;
  }
  // how long the true loop takes to close: the first time a very careful orbit comes back near the start
  function lvPeriod() {
    let x = LV_X0, y = LV_Y0;
    const h = 0.0005;
    let best = Infinity, at = 0;
    for (let k = 0; k < Math.round(7.2 / h); k++) {
      const k1 = lvRate(x, y), k2 = lvRate(x + h * k1[0] / 2, y + h * k1[1] / 2), k3 = lvRate(x + h * k2[0] / 2, y + h * k2[1] / 2), k4 = lvRate(x + h * k3[0], y + h * k3[1]);
      x += h * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6; y += h * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6;
      const d = Math.hypot(x - LV_X0, y - LV_Y0);
      if (k > 1000 && d < best) { best = d; at = (k + 1) * h; }
    }
    return { period: at, miss: best };
  }

  /* ---------- how much a rule stretches: the Lyapunov exponent ----------
     The average of ln|f′(xₙ)| along an orbit, after `skip` steps have been thrown away. */
  function lyapunov(r, x0, skip, steps) {
    let x = x0, sum = 0;
    for (let k = 0; k < skip + steps; k++) {
      x = r * x * (1 - x);
      if (k >= skip) sum += Math.log(Math.abs(r * (1 - 2 * x)));
    }
    return sum / steps;
  }
  // the running average along the orbit, for drawing: an array of `count` values after the transient
  function lyapunovTrail(r, x0, skip, count) {
    let x = x0, sum = 0;
    const terms = [], trail = [];
    for (let k = 0; k < skip + count; k++) {
      x = r * x * (1 - x);
      if (k >= skip) { const term = Math.log(Math.abs(r * (1 - 2 * x))); sum += term; terms.push(term); trail.push(sum / (k - skip + 1)); }
    }
    return { terms: terms, trail: trail };
  }
  // what the exponent, with what the orbit does, says about a rule
  function stretchVerdict(lambda, bounded) {
    if (!bounded) return 'runs off to infinity';
    return lambda < -0.005 ? 'settles onto a fixed point or a cycle' : lambda > 0.005 ? 'chaotic' : 'undecided';
  }
  // after how many steps two orbits `gap0` apart are `size` apart, when the gap grows like e^(λ n)
  function stepsToSpread(lambda, gap0, size) { return lambda > 0 ? Math.log(size / gap0) / lambda : Infinity; }

  /* ---------- the computer's orbit against a 1200-digit one ----------
     The hump at r = 4 from 0.3, carried in fixed point with 1200 binary digits,
     against the same orbit in double precision: how far apart they are at each step. */
  function orbitPair(startHundredths, steps) {
    const BITS = 1200n, S = 1n << BITS, p = BigInt(Math.round(startHundredths));
    let X = (p * S) / 100n, x = Math.round(startHundredths) / 100;
    const out = { x: [x], hi: [Number((X * 10n ** 15n) / S) / 1e15], gap: [0] };
    for (let k = 1; k <= steps; k++) {
      x = 4 * x * (1 - x);
      X = (4n * X * (S - X) + S / 2n) / S;
      const hi = Number((X * 10n ** 15n) / S) / 1e15;
      out.x.push(x); out.hi.push(hi); out.gap.push(Math.abs(x - hi));
    }
    return out;
  }
  function exactOrbitGaps(steps) { return orbitPair(30, steps).gap; }
  // two orbits of the hump, `gap0` apart: the gap after each step, until it vanishes or the arithmetic overflows
  function gapTrail(r, x0, gap0, count) {
    let a = x0, b = x0 + gap0;
    const gaps = [gap0];
    for (let k = 0; k < count; k++) {
      a = r * a * (1 - a); b = r * b * (1 - b);
      const g = Math.abs(a - b);
      if (!(g > 0) || !Number.isFinite(g)) break;
      gaps.push(g);
    }
    return gaps;
  }
  // the first step at which the two orbits are further apart than `size`
  function orbitGapStep(size) {
    const gaps = exactOrbitGaps(120);
    for (let k = 1; k < gaps.length; k++) if (gaps[k] > size) return k;
    return NaN;
  }

  /* ============================================================
     PRACTICE — twelve generators
     ============================================================ */

  /* ---------- Practice 1 — the map behind a flow that is solved in steps ---------- */
  const MS_A = [1, 2, 4, 5, 8, 10, 20], MS_B = [0.2, 0.25, 0.5, 1, 2, 4, 5, 8, 10], MS_H = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 4];
    // [setting, unit of a in the plural, unit of b, time units, unit of a in the singular]
    const MS_WHERE = [
      ['A tank holds x grams of salt, and fresh water keeps flowing through', 'grams per minute', 'per minute', MIN[0], 'gram per minute'],
      ['A greenhouse holds x grams of a vapour that the vents keep removing, while a source keeps adding some', 'grams per hour', 'per hour', MIN[2], 'gram per hour'],
      ['A pond holds x milligrams of a fertiliser that keeps washing out while a spring keeps adding some', 'milligrams per second', 'per second', MIN[1], 'milligram per second']
    ];
  function genMapSlope(rng) {
    for (let t = 0; t < 100; t++) {
      const b = MP.pick(rng, MS_B), h = MP.pick(rng, MS_H), where = MP.pick(rng, MS_WHERE), a = MP.pick(rng, MS_A), hint = wantsHint(rng);
      const answer = 1 - h * b;
      const prompt = where[0] + ', so ' + unitless('dx/dt = a − b x') + ' with ' + n('a = ' + fmt(a) + ' ' + (a === 1 ? where[4] : where[1])) + ' and ' + n('b = ' + fmt(b) + ' ' + where[2]) +
        '. Euler’s method follows it with a step of ' + dur(h, where[3]) + ', which makes every step the map ' + unitless('x ← x + h (a − b x)') + '. What is the slope of that map?' +
        (hint ? ' (' + unitless('at its fixed point the slope is 1 − h b') + ')' : '') + PURE;
      const work = n('1 − h b') + ' = ' + n('1 − ' + fmt(h) + ' × ' + fmt(b)) + ' = ' + unitless(fmt(answer));
      const mood = Math.abs(answer) < 1 ? 'below 1 in size, and the computed values close in on the fixed point, as the flow itself does.'
        : Math.abs(answer) === 1 ? 'exactly 1 in size, and a slope of that size alone does not decide.'
        : 'past 1 in size, and the computed values swing wider and wider although the flow settles.';
      const solution =
        '<p>Near the fixed point x*, a small gap e becomes ' + unitless('(1 − h b) e') + ' in one step, so the slope of the map is ' + work + '.</p>' +
        '<p>It is a map now, and for a map the size of the slope decides: this one is ' + mood + '</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-map-slope', tag: 'maps against flows', params: { a: a, b: b, h: h, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 2 — where a flow settles ---------- */
  const FE_A = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15], FE_B = [0.5, 1, 2, 2.5, 4, 5, 8];
    // [setting, unit of a in the plural, unit of b, unit of the answer in the plural, unit of a in the singular, unit of the answer in the singular]
    const FE_WHERE = [
      ['A heater keeps a student room x degrees Celsius above the corridor, adding heat steadily, while each degree above the corridor leaks away', 'degrees Celsius per minute', 'per minute', 'degrees Celsius', 'degree Celsius per minute', 'degree Celsius'],
      ['A tap keeps adding salt to a vat that holds x grams of it, and the outlet carries away a share of whatever is there', 'grams per minute', 'per minute', 'grams', 'gram per minute', 'gram'],
      ['A drip feeds a medicine into the blood, x milligrams of it, and the kidneys remove a fixed share of it each hour', 'milligrams per hour', 'per hour', 'milligrams', 'milligram per hour', 'milligram']
    ];
  const FE_ASK = [' Where does x settle?', ' At what value of x does it come to rest?', ' What is its equilibrium?'];
  function genFlowEq(rng) {
    for (let t = 0; t < 100; t++) {
      const a = MP.pick(rng, FE_A), b = MP.pick(rng, FE_B), where = MP.pick(rng, FE_WHERE), ask = MP.pick(rng, FE_ASK), hint = wantsHint(rng);
      const answer = a / b;
      const prompt = where[0] + ', so ' + unitless('dx/dt = a − b x') + ' with ' + n('a = ' + fmt(a) + ' ' + (a === 1 ? where[4] : where[1])) + ' and ' + n('b = ' + fmt(b) + ' ' + where[2]) + '.' + ask +
        (hint ? ' (' + unitless('a flow settles where its rate is zero, and stays there when the slope of the rate is negative') + ')' : '') + ' (Give it in ' + where[3] + '.)';
      const solution =
        '<p>A flow settles where its rate is zero, and stays when the slope of the rate there is negative: ' + unitless('a − b x = 0') + ' gives ' + unitless('x = a ÷ b') + ' = ' + n(fmt(a) + ' ÷ ' + fmt(b)) + ' = ' + atU(answer, [where[5], where[3]]) + '.</p>' +
        '<p>There the slope of the rate is ' + unitless('−b = ' + fmt(-b)) + ', below zero. This is the rule for a flow, not the rule for a map.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-flow-equilibrium', tag: 'where a flow settles', params: { a: a, b: b, hint: hint }, prompt: prompt, answer: answer, unit: where[3], solution: solution };
    }
  }

  /* ---------- Practice 3 — map or flow? (outcome drill) ---------- */
  const DS_KINDS = ['map', 'flow'];
  const DS_VERDICTS = ['it attracts', 'it repels', 'the slope alone does not decide'];
  const DS_KEYS = ['attracts', 'repels', 'undecided'];
  const DS_CASES = {
    map: { attracts: [0, 0.2, 0.25, 0.33, 0.5, 0.75, 0.8, 0.95, -0.2, -0.4, -0.6, -0.75, -0.8, -0.95], repels: [1.05, 1.2, 1.5, 2, 2.5, 3, -1.05, -1.25, -1.5, -2, -2.5, -3], undecided: [1, -1] },
    flow: { attracts: [-0.2, -0.25, -0.5, -0.75, -0.8, -1.2, -1.5, -2, -2.5, -3, -4], repels: [0.2, 0.25, 0.5, 0.75, 0.8, 1.2, 1.5, 2, 2.5, 3, 4], undecided: [0] }
  };
  const DS_THING = ['the temperature of a room', 'the amount of salt in a vat', 'a share of a population', 'the charge a battery still has to take'];
  const DS_ASK = [' From a start near x*, does x close in on x*, move away from it, or does the slope alone not decide?', ' Started a little away from x*, what happens to x?',
    ' Does x*, near enough, attract, repel, or is the slope alone not enough to say?'];
  const DS_PHRASES = [
    ['attracts', ['attract', 'settle', 'stable', 'converge', 'home', 'close in', 'steady', 'pull']],
    ['repels', ['repel', 'unstable', 'away', 'diverge', 'wilder', 'pushes away', 'wild', 'off']],
    ['undecided', ['not decide', 'cannot tell', 'can’t tell', "can't tell", 'either', 'depends', 'knife', 'edge', 'undecided', 'alone', 'not enough', 'neither', 'nor']]
  ];
  function dsVerdict(kind, slope) { return kind === 'map' ? mapVerdict(slope) : flowVerdict(slope); }
  const DS_TEXT = { attracts: 'it attracts', repels: 'it repels', undecided: 'the slope alone does not decide' };
  /* ---------- grading a typed phrase, for every word-answer drill of this module ----------
     A phrase counts when it begins a word: "unstable" holds "stable" but is not it, and "aperiodic" is not "periodic".
     A hyphen counts as a space, so "second-order" is "second order".
     A phrase that follows a negation is handed back as negated: "not stable" is not "stable", and "it does not settle" is not "it settles". */
  function typed(s, ph) {
    let i = s.indexOf(ph);
    while (i >= 0) {
      if (!/[a-z0-9]/i.test(s[i - 1])) return i;
      i = s.indexOf(ph, i + 1);
    }
    return -1;
  }
  // every phrase of the table that is typed, with its span; a phrase lying inside a longer one ("euler" inside "improved euler") is dropped
  function phraseHits(raw, table) {
    const s = MP.typedText(raw), hits = [];
    table.forEach(function (pair) {
      pair[1].forEach(function (ph) {
        const i = typed(s, ph.toLowerCase());
        if (i >= 0) hits.push({ label: pair[0], from: i, to: i + ph.length });
      });
    });
    // a phrase lying inside a longer one ("euler" inside "improved euler") is dropped; the rest are read under MP's negation rule
    const kept = hits.filter(function (h) { return !hits.some(function (g) { return g !== h && g.label !== h.label && g.from <= h.from && g.to >= h.to && g.to - g.from > h.to - h.from; }); });
    MP.markNegation(s, kept);
    return kept;
  }
  // the labels of the phrases typed without a negation before them
  function plainLabels(raw, table) {
    const out = [];
    phraseHits(raw, table).forEach(function (h) { if (!h.negated && out.indexOf(h.label) < 0) out.push(h.label); });
    return out;
  }
  // a drill with three labels: one plain phrase names its label; if nothing is plain and the other two labels are
  // negated, the third is named ("neither settling nor running off" is chaos); one negation alone names none
  function threeWay(raw, table) {
    const hits = phraseHits(raw, table), own = plainLabels(raw, table);
    if (own.length) return own.length === 1 ? own[0] : '';
    const negated = [];
    hits.forEach(function (h) { if (h.negated && negated.indexOf(h.label) < 0) negated.push(h.label); });
    const left = table.map(function (pair) { return pair[0]; }).filter(function (l) { return negated.indexOf(l) < 0; });
    return left.length === 1 ? left[0] : '';
  }
  function dsVerdictCheck(expected) {
    return function (u, raw) {
      const hits = phraseHits(raw, DS_PHRASES);
      if (hits.some(function (h) { return !h.negated && h.label === 'undecided'; })) return expected === DS_TEXT.undecided;
      const flipped = [];
      hits.forEach(function (h) { if (h.negated && h.label !== 'undecided' && flipped.indexOf(h.label) < 0) flipped.push(h.label); });
      if (!flipped.length) { const own = plainLabels(raw, DS_PHRASES); return own.length === 1 && DS_TEXT[own[0]] === expected; }
      // nothing but negations was typed: "it does not attract" names the other fate; "neither attracts nor repels" names neither
      return DS_TEXT[flipped.length === 2 ? 'undecided' : flipped[0] === 'attracts' ? 'repels' : 'attracts'] === expected;
    };
  }
  function genVerdict(rng) {
    const kind = MP.pick(rng, DS_KINDS), key = MP.pick(rng, DS_KEYS), slope = MP.pick(rng, DS_CASES[kind][key]);
    const want = DS_TEXT[key];
    const thing = MP.pick(rng, DS_THING), ask = MP.pick(rng, DS_ASK), turn = MP.rangeInt(rng, 0, 2);
    const shown = DS_VERDICTS.slice(turn).concat(DS_VERDICTS.slice(0, turn));
    const map = kind === 'map';
    const prompt = 'Take ' + (map ? 'a map ' + unitless('x ← f(x)') : 'a flow ' + unitless('dx/dt = g(x)')) + ', with ' + unitless('x') + ' ' + thing + '. It has ' + (map ? 'a fixed point' : 'an equilibrium') + ' ' +
      unitless('x*') + ' where the slope of ' + unitless(map ? 'f' : 'g') + ' there is ' + unitless(fmt(slope)) + '.' + ask + ' (' + shown.join(' — ') + ')';
    const size = Math.abs(slope);
    const why = key === 'undecided'
      ? (map ? 'A slope of size exactly 1 decides nothing on its own. The map ' + unitless('x ← 1 − x') + ' cycles forever, while the hump ' + unitless('x ← r x(1 − x)') + ' at ' + unitless('r = 3') + ' creeps in.'
        : 'A rate whose slope is 0 at the equilibrium says nothing about which way nearby values move: the slope alone does not decide.')
      : map
        ? 'For a map the size of the slope decides: it attracts while ' + unitless('|f′(x*)| < 1') + ', and here that size is ' + unitless(fmt(size)) + (size < 1 ? ', below 1.' : ', past 1.')
        : 'For a flow the sign of the slope decides: it attracts while ' + unitless('g′(x*) < 0') + ', and here the slope is ' + unitless(fmt(slope)) + (slope < 0 ? ', below zero.' : ', above zero.');
    return {
      kind: 'ds-verdict', tag: 'maps against flows', params: { kind: kind, slope: slope },
      outcomes: DS_VERDICTS.slice(), outcome: want, answer: 0, check: dsVerdictCheck(want),
      prompt: prompt, solution: '<p><strong>' + want + '.</strong></p><p>' + why + '</p>'
    };
  }

  /* ---------- Practice 4 — the largest step Euler can take here ---------- */
  const EL_CASES = [
    ['A cup of coffee cools toward the temperature of the room: its excess temperature y follows', 'per minute', MIN[0], [0.5, 1, 2.5, 4, 5, 8, 10]],
    ['A medicine leaves the blood at a rate proportional to the amount still there: its amount y follows', 'per hour', MIN[2], [0.25, 0.4, 0.5, 1, 1.6, 2.5, 3]],
    ['Air escapes from a tyre through a pinhole, at a rate proportional to the excess pressure left: the excess pressure y follows', 'per second', MIN[1], [4, 5, 8, 10, 16, 20, 25]],
    ['A sample of a short-lived isotope decays, each atom independently of the rest: its amount y follows', 'per day', MIN[3], [0.1, 0.125, 0.2, 0.25, 0.5, 1.6, 2.5]]
  ];
  const EL_ASK = [' What is the largest step h for which the computed values do not grow?', ' Up to what step size h do the computed values stay bounded?', ' Beyond what step h does Euler’s method invent growth?'];
  function genEulerLimit(rng) {
    for (let t = 0; t < 100; t++) {
      const cs = MP.pick(rng, EL_CASES), k = MP.pick(rng, cs[3]), ask = MP.pick(rng, EL_ASK), hint = wantsHint(rng);
      const answer = 2 / k;
      const prompt = cs[0] + ' ' + unitless('dy/dt = −k y') + ', with ' + n('k = ' + fmt(k) + ' ' + cs[1]) + '. Euler’s method with a step h multiplies y by ' + unitless('1 − h k') + ' at every step.' + ask +
        (hint ? ' (' + unitless('the computed values grow once h > 2 ÷ k') + ')' : '') + ' (Give it in ' + cs[2][1] + '.)';
      const solution =
        '<p>Each step multiplies y by ' + unitless('1 − h k') + '. The true solution only decays, but that factor is past 1 in size once ' + unitless('h k > 2') + ', and then the computed values grow: the growth comes from the method, not the system.</p>' +
        '<p>So the dividing line is ' + n('h = 2 ÷ k') + ' = ' + n('2 ÷ ' + fmt(k)) + ' = ' + dur(answer, cs[2]) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-euler-limit', tag: 'steps that can lie', params: { k: k, hint: hint }, prompt: prompt, answer: answer, unit: cs[2][1], solution: solution };
    }
  }

  /* ---------- Practice 5 — what Euler computes for a decaying quantity ---------- */
  const EV_K = [2, 4, 5, 10], EV_F = [-0.9, -0.8, -0.5, 0.5, 0.8, -1, -1.1], EV_N = [2, 3, 4, 5, 6, 8, 10, 11];
    const EV_CASES = [
      ['A cup of coffee cools toward the temperature of the room: its excess temperature y follows', 'degrees Celsius', [1, 2, 4, 5, 10, 20], MIN[0], 'degree Celsius'],
      ['A medicine leaves the blood at a rate proportional to the amount still there: its amount y follows', 'milligrams', [1, 2, 4, 5, 10, 20], MIN[2], 'milligram'],
      ['A capacitor drains through a resistor, at a rate proportional to the voltage left: its voltage y follows', 'volts', [1, 2, 4, 5, 10, 20], MIN[1], 'volt']
    ];
  const EV_ASK = [' What does the method compute for y after ', ' What value does it reach for y after ', ' What is the computed y after '];
  function genEulerValue(rng) {
    for (let t = 0; t < 100; t++) {
      const cs = MP.pick(rng, EV_CASES), k = MP.pick(rng, EV_K), f = MP.pick(rng, EV_F), steps = MP.pick(rng, EV_N), y0 = MP.pick(rng, cs[2]), ask = MP.pick(rng, EV_ASK);
      const h = (1 - f) / k;
      if (Math.abs(h * 1000 - Math.round(h * 1000)) > 1e-9) continue;
      const answer = y0 * Math.pow(f, steps);
      if (Math.abs(answer) < 1e-3) continue;                       // too small to print in six decimal places
      const clean = Number(answer.toPrecision(12));                 // the value without the last-bit noise of the power
      if (MP.terminatingShort(clean) && Math.abs(clean * 1e6 - Math.round(clean * 1e6)) > 1e-4) continue;   // exact, but longer than six decimal places
      const prompt = cs[0] + ' ' + unitless('dy/dt = −k y') + ', with ' + n('k = ' + fmt(k) + ' per ' + cs[3][0]) + ' and ' + n('y(0) = ' + fmt(y0) + ' ' + (y0 === 1 ? cs[4] : cs[1])) + '. Euler’s method takes a step of ' + dur(h, cs[3]) +
        ', which multiplies y by ' + unitless('1 − h k = ' + fmt(f, 6)) + '.' + ask + words(steps) + ' steps? (Give it in ' + cs[1] + '.)';
      const factor = unitless('(' + fmt(f, 6) + ')^' + fmt(steps));
      const work = n(fmt(y0) + ' × (' + fmt(f, 6) + ')^' + fmt(steps)) + (MP.terminatingShort(clean) ? ' = ' + n(fmt(clean) + ' ' + unitForm(clean, cs[4], cs[1])) : ' ≈ ' + about(answer, cs[4], cs[1]));
      const tail = Math.abs(f) < 1 ? (f < 0 ? ' It has flipped sign, though the true solution only ever decays.' : '')
        : Math.abs(f) === 1 ? ' It neither decays nor grows, though the true solution decays.'
        : ' It grows, though the true solution only decays: the growth comes from the method, not the system.';
      const solution = '<p>Every step multiplies y by ' + unitless('1 − h k = ' + fmt(f, 6)) + ', so after ' + words(steps) + ' steps the method has multiplied it by ' + factor + '.</p><p>' + work + '.' + tail + '</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-euler-value', tag: 'steps that can lie', params: { k: k, h: h, n: steps, y0: y0, factor: f }, prompt: prompt, answer: answer, unit: cs[1], solution: solution };
    }
  }

  /* ---------- Practice 6 — one step of Heun’s method on dy/dt = a y ---------- */
  const HS_A = [0.5, 1, 2, 4, 5], HS_Z = [0.05, 0.1, 0.2, 0.25, 0.5, 1], HS_Y0 = [1, 2, 4, 5, 8, 10, 20];
    // [setting, unit in the plural, rate unit, time units (the same unit of time as the rate), unit in the singular]
    const HS_WHERE = [
      ['A culture of bacteria grows as', 'cells', 'per minute', MIN[0], 'cell'],
      ['Money grows with continuously compounded interest as', 'dollars', 'per year', MIN[4], 'dollar'],
      ['A chain reaction grows as', 'joules', 'per second', MIN[1], 'joule'],
      ['A population of birds grows as', 'birds', 'per year', MIN[4], 'bird']
    ];
  function genHeunStep(rng) {
    for (let t = 0; t < 100; t++) {
      const where = MP.pick(rng, HS_WHERE), a = MP.pick(rng, HS_A), z = MP.pick(rng, HS_Z), y0 = MP.pick(rng, HS_Y0), hint = wantsHint(rng);
      const h = z / a, answer = y0 * (1 + z + z * z / 2);
      const prompt = where[0] + ' ' + unitless('dy/dt = a y') + ', with ' + n('a = ' + fmt(a) + ' ' + where[2]) + ', starting from ' + n('y(0) = ' + fmt(y0) + ' ' + (y0 === 1 ? where[4] : where[1])) + '. Heun’s method takes one step of ' + dur(h, where[3]) +
        '. What is y after that step?' + (hint ? ' (' + unitless('one Heun step: y ← y + h × (g(y) + g(y + h g(y))) ÷ 2') + ')' : '') + ' (Give it in ' + where[1] + '.)';
      const solution =
        '<p>Heun’s method reads the slope twice, at the start and at the end of a first Euler guess ' + unitless('y + h g(y)') + ', and averages them: ' + unitless('y ← y + h × (g(y) + g(y + h g(y))) ÷ 2') + '.</p>' +
        '<p>For ' + unitless('g(y) = a y') + ' that works out to ' + unitless('y ← y (1 + a h + (a h)² ÷ 2)') + ', and here ' + n(fmt(y0) + ' × (1 + ' + fmt(z) + ' + ' + fmt(z * z / 2) + ')') + ' = ' + atU(answer, [where[4], where[1]]) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-heun-step', tag: 'sharper methods and their cost', params: { a: a, h: h, y0: y0, hint: hint }, prompt: prompt, answer: answer, unit: where[1], solution: solution };
    }
  }

  /* ---------- Practice 7 — which method, from how its error falls? (outcome drill) ---------- */
  const MO_N0 = [5, 10, 20, 25, 40, 50, 80, 100, 125, 200, 250];
  const MO_METHODS = ['Euler', 'Heun', 'RK4'];
  const MO_ASK = [' Which method produced these numbers?', ' Which method was at work?', ' Name the method from how its error fell.'];
  const MO_PHRASES = [
    ['Euler', ['euler', 'first order', 'order 1', 'order one', 'one slope', 'single slope', 'simplest']],
    ['Heun', ['heun', 'improved euler', 'second order', 'order 2', 'order two', 'two slopes', 'predictor', 'trapez']],
    ['RK4', ['rk4', 'rk 4', 'runge', 'kutta', 'fourth order', 'order 4', 'order four', 'four slopes']]
  ];
  function moCheck(expected) {
    return function (u, raw) {
      // one plain phrase names one method; a negation ("not Euler") names none; two negated name the third
      return threeWay(raw, MO_PHRASES) === expected;
    };
  }
  const MO_HOW = {
    euler: 'The error fell to about half: first order. Euler reads the slope once per step, and its error is proportional to the step.',
    heun: 'The error fell to about a quarter: second order. Heun reads the slope twice per step, and its error is proportional to the square of the step.',
    rk4: 'The error fell to about a sixteenth: fourth order. RK4 reads the slope four times per step, and its error is proportional to the fourth power of the step.'
  };
  function genMethodOrder(rng) {
    const method = MP.pick(rng, MO_METHODS), n0 = MP.pick(rng, MO_N0), ask = MP.pick(rng, MO_ASK), turn = MP.rangeInt(rng, 0, 2);
    const low = method.toLowerCase(), ratio = growError(low, 2 * n0) / growError(low, n0);
    const shown = MO_METHODS.slice(turn).concat(MO_METHODS.slice(0, turn));
    const prompt = 'An equation is solved from ' + unitless('t = 0') + ' to ' + unitless('t = 1') + ' first with ' + pure(n0, 3) + ' steps and then with ' + pure(2 * n0, 3) + '. Halving the step multiplied the error by ' +
      unitless(fmt(ratio, 4)) + '.' + ask + ' (' + shown.join(' — ') + ')';
    return {
      kind: 'ds-method-order', tag: 'sharper methods and their cost', params: { method: low, n0: n0 },
      outcomes: MO_METHODS.slice(), outcome: method, answer: 0, check: moCheck(method),
      prompt: prompt, solution: '<p><strong>' + method + '.</strong></p><p>' + MO_HOW[low] + '</p>'
    };
  }

  /* ---------- Practice 8 — the quantity Lotka–Volterra keeps ---------- */
  const CV_X = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6], CV_Y = [0.5, 1, 1.5, 2, 3, 4, 5];
  const CV_ASK = [' What is the value there of the quantity the motion conserves?', ' Find the conserved quantity V there.', ' Evaluate the quantity that stays the same along every orbit.'];
  function genConserved(rng) {
    for (let t = 0; t < 100; t++) {
      const x0 = MP.pick(rng, CV_X), y0 = MP.pick(rng, CV_Y), ask = MP.pick(rng, CV_ASK), hint = wantsHint(rng);
      if (x0 === 1 && y0 === 1) continue;                          // the rest point: nothing moves, so there is no loop to speak of
      const answer = x0 - Math.log(x0) + y0 - Math.log(y0);
      const prompt = 'The Lotka–Volterra equations with every rate equal to ' + pure(1, 2) + ', ' + unitless('dx/dt = x(1 − y)') + ' and ' + unitless('dy/dt = y(x − 1)') + ', start from ' + n('x = ' + fmt(x0) + ' thousand prey animals') + ' and ' +
        n('y = ' + fmt(y0) + ' thousand predators') + '.' + ask + (hint ? ' (' + unitless('the motion conserves V = x − ln x + y − ln y') + ')' : '') + PURE;
      const terms = n(fmt(x0) + ' − ln ' + fmt(x0) + ' + ' + fmt(y0) + ' − ln ' + fmt(y0));
      const solution =
        '<p>These equations conserve ' + unitless('V = x − ln x + y − ln y') + ': along a true orbit its value never changes.</p>' +
        '<p>Here ' + unitless('V') + ' = ' + terms + ' ≈ ' + unitless(fmt(answer, 4)) + '. The orbit is confined to the closed loop where ' + unitless('V') + ' has this value.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-conserved', tag: 'two species', params: { x0: x0, y0: y0, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 9 — the Lyapunov exponent of a settled map ---------- */
  const LY_R = [1.2, 1.5, 1.8, 2.2, 2.4, 2.5, 2.6, 2.8, 2.9], LY_C = [1.5, 2, 3, 4], LY_START = [0.2, 0.3, 0.4, 0.6, 0.7];
  function genLyapunov(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['hump', 'double']), hint = wantsHint(rng);
      let prompt, solution, params, slope;
      if (family === 'hump') {
        const r = MP.pick(rng, LY_R), x0 = MP.pick(rng, LY_START);
        slope = 2 - r;
        params = { family: family, r: r, x0: x0, hint: hint };
        prompt = 'The map ' + unitless('x ← r x(1 − x)') + ' with ' + unitless('r = ' + fmt(r)) + ', started from ' + pure(x0, 2) + ', settles onto its fixed point ' + unitless('x* = 1 − 1 ÷ r') + '. What is its Lyapunov exponent?' +
          (hint ? ' (' + unitless('it is the average of ln|f′(xₙ)| along the orbit once the first steps are thrown away; on a settled fixed point every term is ln|f′(x*)|, and here f′(x*) = 2 − r') + ')' : '') + ' (Give it per step.)';
        solution =
          '<p>The exponent is an average along the orbit, not the slope at one point: ' + unitless('λ = the average of ln|f′(xₙ)|') + ' after the first steps are thrown away. On a settled fixed point every term is ' + unitless('ln|f′(x*)|') + '.</p>' +
          '<p>For the hump ' + unitless('f′(x) = r(1 − 2x)') + ', which at x* comes to ' + unitless('2 − r = ' + fmt(slope)) + '. So ' + unitless('λ = ln|' + fmt(slope) + '|') + ' ≈ ' + n(fmt(Math.log(Math.abs(slope)), 4) + ' per step') +
          ', negative: nearby orbits close in.</p>';
      } else {
        const c = MP.pick(rng, LY_C);
        slope = c;
        params = { family: family, c: c, hint: hint };
        prompt = 'The map ' + unitless('x ← ' + fmt(c) + ' x') + ' multiplies by ' + pure(c, 2) + ' at every step. What is its Lyapunov exponent?' +
          (hint ? ' (' + unitless('it is the average of ln|f′(xₙ)| along the orbit once the first steps are thrown away') + ')' : '') + ' (Give it per step.)';
        solution =
          '<p>The exponent is an average along the orbit, not the slope at one point: ' + unitless('λ = the average of ln|f′(xₙ)|') + '. Here the slope is ' + pure(c, 2) + ' at every point, so every term is the same: ' + unitless('λ = ln ' + fmt(c)) + ' ≈ ' +
          n(fmt(Math.log(c), 4) + ' per step') + '.</p><p>It is positive, and the orbit runs straight off to infinity: a positive exponent alone is not chaos.</p>';
      }
      const answer = Math.log(Math.abs(slope));
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-lyapunov', tag: 'how much a rule stretches', params: params, prompt: prompt, answer: answer, unit: 'per step', solution: solution };
    }
  }

  /* ---------- Practice 10 — what an exponent says about an orbit (outcome drill) ---------- */
  // Every rule named in a prompt comes with an exponent computed for that rule: the hump at a dial value of LR_HUMP
  // (on a cycle, the exact average; chaotic, the long-run average to two significant digits), or a straight multiple x ← c x, whose exponent is ln c.
  const LR_OUT = ['it settles', 'it is chaotic', 'it runs off to infinity'];
  const LR_KEYS = ['settles', 'chaotic', 'runs off'];
  const LR_TEXT = { settles: 'it settles', chaotic: 'it is chaotic', 'runs off': 'it runs off to infinity' };
  const LR_HUMP = {
    settles: [[2.8, -0.2231], [3.2, -0.9163], [3.5, -0.8725], [3.83, -0.3697]],
    chaotic: [[3.6, 0.18], [3.62, 0.21], [3.68, 0.34], [3.9, 0.5], [3.95, 0.58], [4, 0.69]]
  };
  const LR_POWER = [0.25, 0.5, 0.8, 1.1, 1.2, 1.5, 2, 2.5, 3, 4];
  const LR_ASK = [' From the exponent and what the orbit does, what is this orbit: does it settle, is it chaotic, or does it run off to infinity?',
    ' Going by the exponent together with what the orbit does, which is it?'];
  const LR_PHRASES = [
    ['settles', ['settles', 'settle', 'fixed point', 'cycle', 'periodic', 'calm', 'closes in', 'converge', 'shrinks']],
    ['chaotic', ['chaotic', 'chaos', 'aperiodic']],
    ['runs off', ['runs off', 'runs away', 'runs to infinity', 'off to infinity', 'to infinity', 'unbounded', 'escapes', 'diverges', 'blows up', 'without bound']]
  ];
  function lrCheck(expected) {
    return function (u, raw) {
      // one plain phrase names one fate; a negation alone names none, since two of the three fates never settle and two are not chaotic
      const name = threeWay(raw, LR_PHRASES);
      return !!name && LR_TEXT[name] === expected;
    };
  }
  function genLyapReading(rng) {
    const key = MP.pick(rng, LR_KEYS);
    // the rule: the hump at a dial value with a known exponent, or a straight multiple (which is never chaotic)
    const family = key === 'runs off' ? 'power' : key === 'chaotic' || rng() < 0.6 ? 'hump' : 'power';
    const r = family === 'hump' ? MP.pick(rng, LR_HUMP[key]) : null;
    const c = family === 'power' ? MP.pick(rng, LR_POWER.filter(function (v) { return key === 'runs off' ? v > 1 : v < 1; })) : null;
    const lambda = family === 'hump' ? r[1] : Math.log(c);
    const rule = (family === 'hump' ? 'The hump ' + unitless('x ← r x(1 − x)') + ' with ' + unitless('r = ' + fmt(r[0])) : 'The map ' + unitless('x ← ' + fmt(c, 4) + ' x')) +
      ' has Lyapunov exponent ' + unitless('λ = ' + fmt(lambda, 4) + ' per step') + ', measured along its orbit once the first steps were thrown away, and ' +
      (family === 'hump' || c < 1 ? 'its orbit stays between ' + unitless('0') + ' and ' + unitless('1') + '.' : 'its orbit grows without bound.');
    const ask = MP.pick(rng, LR_ASK), turn = MP.rangeInt(rng, 0, 2);
    const shown = LR_OUT.slice(turn).concat(LR_OUT.slice(0, turn));
    const prompt = rule + ask + ' (' + shown.join(' — ') + ')';
    const why = {
      settles: 'The exponent is negative: on average each step shrinks a gap, so the orbit closes in on a fixed point or a cycle.',
      chaotic: 'The exponent is positive, and the orbit stays bounded instead of running away: nearby starts fly apart until the gap is as wide as the range allows, and that is chaos.',
      'runs off': 'The exponent is positive, but a positive exponent alone is not chaos: this orbit runs off to infinity instead of staying around.'
    };
    return {
      kind: 'ds-lyapunov-reading', tag: 'how much a rule stretches', params: { key: key, family: family, r: r ? r[0] : null, c: c, lambda: lambda },
      outcomes: LR_OUT.slice(), outcome: LR_TEXT[key], answer: 0, check: lrCheck(LR_TEXT[key]),
      prompt: prompt, solution: '<p><strong>' + LR_TEXT[key] + '.</strong></p><p>' + why[key] + '</p>'
    };
  }

  /* ---------- Practice 11 — how fast a rounding error takes over a chaotic orbit ---------- */
  // The rule is stated as it holds: the gap doubles on average, and only while it is still small.  So every gap asked for is at most 0.1:
  // an orbit of the hump moves inside a range of width 1, and past that the doubling no longer describes it.
  const PR_E0 = [1e-16, 2e-16, 3e-16, 5e-16, 8e-16, 1e-15, 2e-15, 5e-15, 1e-14, 4e-16, 5e-17, 8e-17], PR_TARGET = [0.01, 0.1];
  const PR_ASK = [' About how wide is the gap after ', ' Roughly how far apart are the two orbits after ', ' Estimate the gap after '];
  const SUP_DIGIT = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  // a tiny number written as a power of ten: 1e-16 → "10⁻¹⁶", 5e-17 → "5 × 10⁻¹⁷"
  function tiny(v) {
    const e = Math.floor(Math.log10(v)), m = Math.round(v / Math.pow(10, e));
    const power = '10' + String(e).replace('-', '\u207B').split('').map(function (c) { return SUP_DIGIT[c] || c; }).join('');
    return m === 1 ? power : m + ' × ' + power;
  }
  function genPrecision(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['size', 'steps']), e0 = MP.pick(rng, PR_E0), target = MP.pick(rng, PR_TARGET), ask = MP.pick(rng, PR_ASK);
      const intro = 'Two orbits of a chaotic rule start ' + unitless(tiny(e0)) + ' apart, and the gap doubles at every step on average, as it does for a rule whose Lyapunov exponent is ' + unitless('ln 2') + '.';
      let prompt, solution, answer, params;
      if (family === 'size') {
        // the last step count whose gap is still within the target
        const steps = Math.floor(Math.log(target / e0) / Math.LN2);
        answer = e0 * Math.pow(2, steps);
        params = { family: family, e0: e0, n: steps, target: target };
        prompt = intro + ask + words(steps) + ' steps?' + PURE;
        solution = '<p>On average the gap is multiplied by ' + pure(2, 2) + ' at every step, so after ' + words(steps) + ' steps it has grown ' + unitless('2^' + fmt(steps)) + ' times: ' + unitless(tiny(e0) + ' × 2^' + fmt(steps)) + ' ≈ ' + unitless(fmt(answer, 4)) + '.</p>' +
          '<p>While the gap is that small, doubling describes it. A difference of ' + unitless(tiny(e0)) + ' is one a computer can store by itself. Between ' + unitless('0.5') + ' and ' + unitless('1') + ' it stores numbers in steps of about ' + unitless('1.1 × 10⁻¹⁶') + ', so rounding alone starts a gap of about that size between two orbits.</p>';
      } else {
        answer = Math.log(target / e0) / Math.LN2;
        params = { family: family, e0: e0, target: target };
        prompt = intro + ' About how many steps until the gap reaches ' + unitless(fmt(target, 4)) + '? (Give it in steps.)';
        solution = '<p>The gap reaches ' + unitless(fmt(target, 4)) + ' once ' + unitless('2ⁿ × ' + tiny(e0) + ' = ' + fmt(target, 4)) + ', that is after ' + n('n = ln(' + fmt(target, 4) + ' ÷ ' + (/×/.test(tiny(e0)) ? '(' + tiny(e0) + ')' : tiny(e0)) + ') ÷ ln 2') + ' ≈ ' + n(fmt(answer, 4) + ' steps') + '.</p>' +
          '<p>So a start recorded to sixteen or so digits is worth a few dozen steps, and no more: past that, a computer is following its own rounding, not the rule.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-precision', tag: 'a computer loses the thread', params: params, prompt: prompt, answer: answer, unit: family === 'size' ? undefined : 'steps', unitless: family === 'size', solution: solution };
    }
  }

  /* ---------- Practice 12 — the slope of a two-cycle ---------- */
  const CY_R = [3.02, 3.04, 3.06, 3.08, 3.1, 3.12, 3.14, 3.16, 3.18, 3.2, 3.22, 3.24, 3.26, 3.28, 3.3, 3.32, 3.34, 3.36, 3.38, 3.4, 3.42, 3.44];
  function genCycle(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, CY_R), hint = wantsHint(rng);
      const c = cyclePair(r), answer = cycleProduct(r);
      const ask = MP.pick(rng, [' What is ', ' Work out ', ' Find ']);
      const prompt = 'The map ' + unitless('x ← r x(1 − x)') + ' with ' + unitless('r = ' + fmt(r)) + ' has a two-cycle ' + unitless('x₁ = ' + fmt(c[0], 6)) + ' ⇄ ' + unitless('x₂ = ' + fmt(c[1], 6)) + ' (to six digits): each is a fixed point of ' + unitless('f ∘ f') +
        ' that is not a fixed point of ' + unitless('f') + '. Its slope is ' + unitless('f′(x) = r(1 − 2x)') + '.' + ask + unitless('f′(x₁) × f′(x₂)') + '.' +
        (hint ? ' (' + unitless('a two-cycle attracts when |f′(x₁) × f′(x₂)| < 1') + ')' : '') + PURE;
      const s1 = r * (1 - 2 * c[0]), s2 = r * (1 - 2 * c[1]);
      const solution =
        '<p>A two-cycle is a pair of fixed points of ' + unitless('f ∘ f') + ', and the slope of ' + unitless('f ∘ f') + ' at either of them is the product of the two slopes.</p>' +
        '<p>Here ' + unitless('f′(x₁) ≈ ' + fmt(s1, 4)) + ' and ' + unitless('f′(x₂) ≈ ' + fmt(s2, 4)) + ', so ' + unitless('f′(x₁) × f′(x₂)') + ' ≈ ' + unitless(fmt(answer, 4)) + (Math.abs(answer) < 1 ? ', below 1 in size: the cycle attracts.' : ', past 1 in size: the cycle repels.') + '</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'ds-cycle', tag: 'the slope of a cycle', params: { r: r, hint: hint }, prompt: prompt, answer: answer, unitless: true, tol: 0.001, solution: solution };
    }
  }

  /* ---------- placement generators — different functions from practice ---------- */

  function p11HumpSlope(rng) {
    for (let t = 0; t < 100; t++) {
      const r = MP.pick(rng, [1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9]), answer = 2 - r;
      const ask = MP.pick(rng, [', what is the slope of the map there?', ', how steep is the map at that point?', ', find the slope of the rule at x*.']);
      const prompt = 'The map ' + unitless('x ← r x(1 − x)') + ' has a fixed point at ' + unitless('x* = 1 − 1 ÷ r') + '. With ' + unitless('r = ' + fmt(r)) + ask + PURE;
      const solution = '<p>' + unitless('f′(x) = r(1 − 2x)') + ', which at ' + unitless('x* = 1 − 1 ÷ r') + ' comes to ' + unitless('2 − r') + ' = ' + unitless(fmt(answer)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p11-hump-slope', params: { r: r }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  function p11Fixed(rng) {
    for (let t = 0; t < 100; t++) {
      const a = MP.pick(rng, [-3, -2, -0.5, -0.25, 0.2, 0.25, 0.4, 0.5, 0.75, 1.5, 2, 3, 4]);
      const b = MP.pick(rng, [4, 5, 6, 8, 10, 12, 15, 20, 25].filter(function (v) { return MP.terminatingShort(v / (1 - a)); })), answer = b / (1 - a);
      const prompt = 'A rule ' + unitless('x ← a x + b') + ' has a fixed point where ' + unitless('x = a x + b') + '. With ' + unitless('a = ' + fmt(a)) + ' and ' + unitless('b = ' + fmt(b)) + ', where is it?' + PURE;
      const solution = '<p>' + unitless('x = a x + b') + ' gives ' + unitless('x = b ÷ (1 − a)') + ' = ' + unitless(fmt(b) + ' ÷ (1 − ' + (a < 0 ? '(' + fmt(a) + ')' : fmt(a)) + ')') + ' = ' + unitless(fix(answer)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p11-fixed', params: { a: a, b: b }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  function p11Euler(rng) {
    for (let t = 0; t < 100; t++) {
      const a = MP.pick(rng, [0.5, 1, 2, 4]), h = MP.pick(rng, [0.1, 0.125, 0.2, 0.25, 0.5]), y0 = MP.pick(rng, [1, 2, 4, 5, 10]), answer = y0 * (1 + a * h);
      const prompt = 'A quantity grows as ' + unitless('dy/dt = a y') + ', with ' + n('a = ' + fmt(a) + ' per hour') + ', starting from ' + n('y(0) = ' + fmt(y0) + (y0 === 1 ? ' cell' : ' cells')) + '. Euler’s method takes one step of ' + dur(h, MIN[2]) + '. What value does it give?' + ' (Give it in cells.)';
      const solution = '<p>Euler’s method follows the slope for one step: ' + unitless('y ← y + h a y') + ', so ' + unitless('y = ' + fmt(y0) + ' × (1 + ' + fmt(a) + ' × ' + fmt(h) + ')') + ' = ' + at(answer, 'cells') + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p11-euler', params: { a: a, h: h, y0: y0 }, prompt: prompt, answer: answer, unit: 'cells', solution: solution };
    }
  }
  function p11Ln(rng) {
    for (let t = 0; t < 100; t++) {
      const x = MP.pick(rng, [0.125, 0.2, 0.25, 0.3125, 0.4, 0.5, 0.625, 0.8, 1.25, 1.5, 1.6, 2, 2.5, 3.2, 4, 5, 6.4, 8, 10, 16, 20]), answer = Math.log(x);
      const ask = MP.pick(rng, ['What is ', 'Work out ', 'Find ']);
      const prompt = ask + unitless('ln x') + ' for ' + unitless('x = ' + fmt(x)) + '? (Give it to at least three significant digits. It is a pure number.)';
      const solution = '<p>' + unitless('ln ' + fmt(x)) + ' ≈ ' + unitless(fmt(answer, 4)) + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p11-ln', params: { x: x }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }
  function p11RateSlope(rng) {
    for (let t = 0; t < 100; t++) {
      const a = MP.pick(rng, [1, 1.5, 2, 3, 4, 5, 6, 8, 10]), b = MP.pick(rng, [0.2, 0.25, 0.4, 0.5, 1, 1.6, 2, 4, 5]), answer = -b;
      const prompt = 'A quantity changes at a rate ' + unitless('dx/dt = a − b x') + ', with ' + n('a = ' + fmt(a) + ' per minute') + ' and ' + n('b = ' + fmt(b) + ' per minute') + '. What is the slope of that rate with respect to x? (Give it in per minute.)';
      const solution = '<p>The rate is ' + unitless('a − b x') + ', a straight line in x with slope ' + unitless('−b') + ' = ' + n(fmt(answer) + ' per minute') + '.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'p11-rate-slope', params: { a: a, b: b }, prompt: prompt, answer: answer, unit: 'per minute', solution: solution };
    }
  }

  /* ---------- what the page's own worked examples compute ---------- */
  MP.defineCalc('mapGap', function (r, steps) { return mapGap(r, Math.round(steps)); });                                   // mapGap(r, n): the hump's gap to its fixed point after n steps from 0.3
  MP.defineCalc('mapGapRoot', function (r, steps) { return mapGap(r, Math.round(steps)) * Math.sqrt(steps); });           // mapGapRoot(r, n): that gap times √n
  MP.defineCalc('cyclePoint', function (r, which) { return cyclePair(r)[Math.round(which) === 1 ? 1 : 0]; });             // cyclePoint(r, 0|1): a point of the hump's two-cycle
  MP.defineCalc('cycleSlope', function (r, which) { const c = cyclePair(r), i = Math.round(which) === 1 ? 1 : 0; return humpSlope(c[i], r); });   // cycleSlope(r, 0|1): the hump's slope there
  MP.defineCalc('cycleProduct', function (r) { return cycleProduct(r); });                                                // cycleProduct(r): the product of the two slopes
  MP.defineCalc('eulerFactor', function (k, h) { return eulerFactor(k, h); });                                            // eulerFactor(k, h): what one Euler step multiplies y by on dy/dt = −k y
  MP.defineCalc('eulerDecay', function (k, h, steps) { return eulerDecay(k, h, Math.round(steps)); });                    // eulerDecay(k, h, n): the computed value after n steps from 1
  MP.defineCalc('odeError', function (cost, steps) { return growError(BY_COST[Math.round(cost)], Math.round(steps)); });  // odeError(1|2|4, n): the error of Euler, Heun or RK4 on dy/dt = y at t = 1
  MP.defineCalc('odeRatio', function (cost) { return growError(BY_COST[Math.round(cost)], 20) / growError(BY_COST[Math.round(cost)], 40); });   // odeRatio(1|2|4): error at 20 steps ÷ error at 40 steps
  MP.defineCalc('eulerStepsToMatch', function (n0) { return eulerStepsToMatch(Math.round(n0)); });                     // eulerStepsToMatch(n): Euler steps that match RK4's error with n steps on dy/dt = y at t = 1
  MP.defineCalc('methodLimit', function (cost) { return methodLimit(BY_COST[Math.round(cost)]); });                          // methodLimit(1|2|4): the first h k at which the method's multiplier on dy/dt = −k y is not below 1 in size
  MP.defineCalc('lvV', function (x, y) { return lvV(x, y); });                                                            // lvV(x, y): the quantity Lotka–Volterra keeps
  MP.defineCalc('lvDrift', function (cost, h, tEnd) { return lvDrift(BY_COST[Math.round(cost)], h, tEnd); });             // lvDrift(1|2|4, h, t): its change over a computed run from (2, 1)
  MP.defineCalc('lvDriftMax', function (cost, h, tEnd) { return lvDriftMax(BY_COST[Math.round(cost)], h, tEnd); });       // lvDriftMax(1|2|4, h, t): its largest change anywhere along the run
  MP.defineCalc('lyapunov', function (r) { return lyapunov(r, 0.3, 1000, 100000); });                                     // lyapunov(r): the exponent of the hump from 0.3, 1000 steps thrown away
  MP.defineCalc('orbitGap', function (steps) { return exactOrbitGaps(Math.round(steps))[Math.round(steps)]; });           // orbitGap(n): how far the computer's r = 4 orbit is from a 1200-digit one at step n
  MP.defineCalc('orbitGapStep', function (size) { return orbitGapStep(size); });                                          // orbitGapStep(size): the first step at which that gap passes `size`
  MP.defineCalc('stepsToSpread', function (lambda, gap0, size) { return stepsToSpread(lambda, gap0, size); });            // stepsToSpread(λ, gap0, size): steps until a gap grown at rate λ reaches `size`

  MP.register('11', {
    title: 'Dynamical systems: rules that repeat',
    placement: true,
    placementGens: [p11HumpSlope, p11Fixed, p11Euler, p11Ln, p11RateSlope],
    exercises: [
      { id: 'ds-map-slope', gen: genMapSlope },
      { id: 'ds-flow-equilibrium', gen: genFlowEq },
      { id: 'ds-verdict', gen: genVerdict },
      { id: 'ds-euler-limit', gen: genEulerLimit },
      { id: 'ds-euler-value', gen: genEulerValue },
      { id: 'ds-heun-step', gen: genHeunStep },
      { id: 'ds-method-order', gen: genMethodOrder },
      { id: 'ds-conserved', gen: genConserved },
      { id: 'ds-lyapunov', gen: genLyapunov },
      { id: 'ds-lyapunov-reading', gen: genLyapReading },
      { id: 'ds-precision', gen: genPrecision },
      { id: 'ds-cycle', gen: genCycle }
    ],
    sim: {
      hump: hump, humpSlope: humpSlope, humpFixed: humpFixed, mapGap: mapGap, cyclePair: cyclePair, cycleProduct: cycleProduct,
      mapVerdict: mapVerdict, flowVerdict: flowVerdict, ruleVerdict: ruleVerdict, ruleOrbit: ruleOrbit,
      stepOnce: stepOnce, solve: solve, slopeReads: slopeReads, growError: growError,
      eulerFactor: eulerFactor, eulerDecay: eulerDecay, eulerMood: eulerMood, eulerStepsToMatch: eulerStepsToMatch, methodLimit: methodLimit,
      lvRate: lvRate, lvV: lvV, lvSolve: lvSolve, lvDrift: lvDrift, lvDriftMax: lvDriftMax, lvPeriod: lvPeriod,
      lyapunov: lyapunov, lyapunovTrail: lyapunovTrail, stretchVerdict: stretchVerdict, stepsToSpread: stepsToSpread,
      exactOrbitGaps: exactOrbitGaps, orbitGapStep: orbitGapStep, orbitPair: orbitPair, gapTrail: gapTrail
    }
  });

  /* ============================================================
     BROWSER PART — the page's lab: five panels
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['11'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '11' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1401,
      pass: 4,
      next: '12'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 1101,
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
    // one row of the band above the plot, where no curve is drawn: the longest of the given
    // wordings that fits the width of the canvas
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
    const plainOf = function (html) { return String(html).replace(/<[^>]+>/g, ''); };
    // a slider's value read back on its own grid: 1 + 52 × 0.05 is 3.6000000000000005 before this
    const snap = function (v, step) {
      const d = (String(step).split('.')[1] || '').length;
      return Number((Math.round(Number(v) / step) * step).toFixed(d));
    };
    // a readout value: a plain decimal while it is neither very small nor very large, a power of ten outside that
    const num = function (v, digits) {
      return v !== 0 && Number.isFinite(v) && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e6) ? MP.sci(v, digits) : MP.fmt(v, digits);
    };
    const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
    // a power of ten written with superscripts, for text drawn on a canvas: 10⁻¹²
    const ten = function (e) { return '10' + (e < 0 ? '\u207B' : '') + String(Math.abs(e)).split('').map(function (c) { return SUP[c]; }).join(''); };
    const MARGIN = { l: 48, r: 18, t: 44, b: 30 };
    // every k-th point and always the last, so that a curve is drawn from at most `most` of them
    function thinned(arr, most) {
      const k = Math.max(1, Math.ceil(arr.length / most)), out = [];
      for (let j = 0; j < arr.length; j += k) out.push(arr[j]);
      if (out[out.length - 1] !== arr[arr.length - 1]) out.push(arr[arr.length - 1]);
      return out;
    }

    const draw = {};
    let activeTab = 'rule';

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

    /* ----- Panel 1: the same rule read as a map and as a flow -----
       Five rules. A map is read one step at a time, x ← f(x); a flow moves continuously, dx/dt = g(x).
       Each fixed point is judged by the rule for its kind: the size of the slope for a map, its sign for a flow. */
    // a map is followed for thirty steps (past that, rounding decides a chaotic orbit's value), a flow for forty points a quarter of a time unit apart
    const MAP_COUNT = 30, FLOW_COUNT = 40, FLOW_DT = 0.25;
    const RULE_HOME = { humpmap: 52, humpflow: 20, flip: 0, cooling: 8, stepping: 18 };
    const VERDICT_TEXT = { attracts: 'it attracts', repels: 'it repels', undecided: 'the slope alone does not decide' };
    const rule = { key: 'humpmap', i: RULE_HOME.humpmap, start: 0.3 };
    const ruleDial = function () { const R = RULES[rule.key]; return R.dial ? snap(R.min + rule.i * R.step, R.step) : null; };
    function ruleState() {
      const R = RULES[rule.key], dial = ruleDial(), v = sim.ruleVerdict(rule.key, dial), k = v.points.length - 1;
      const orbit = sim.ruleOrbit(rule.key, dial, rule.start, R.kind === 'map' ? MAP_COUNT : FLOW_COUNT), last = orbit[orbit.length - 1];
      return {
        R: R, dial: dial, kind: R.kind, points: v.points, slopes: v.slopes, verdicts: v.verdicts, above: v.above, orbit: orbit, last: last,
        star: v.points[k], slope: v.slopes[k], verdict: v.verdicts[k], gap: Math.abs(last - v.points[k]),
        merged: k > 0 && Math.abs(v.points[k] - v.points[0]) < 1e-9,
        single: k === 0 || Math.abs(v.points[k] - v.points[0]) < 1e-9          // one fixed point to show, not two
      };
    }
    function syncRuleDial() {
      const R = RULES[rule.key], input = el('lab-rule-dial'), has = !!R.dial;
      el('lab-rule-dial-ctl').style.display = has ? '' : 'none';
      if (!has) return;
      input.min = R.min;
      input.max = R.max;
      input.step = R.step;
      input.value = snap(R.min + rule.i * R.step, R.step);
      el('lab-rule-dial-name').textContent = R.dial;
    }
    // the series of values the rule produces
    function drawRuleSeries() {
      const s = ruleState(), map = s.kind === 'map', end = map ? MAP_COUNT : FLOW_COUNT, of = function (k) { return map ? k : k * FLOW_DT; };
      const P = MPUI.plot.frame(el('lab-rule'), { height: 320, margin: MARGIN });
      P.setDomain(0, of(end), -0.1, 1.1);
      P.clear();
      P.grid({ xTicks: map ? [0, 5, 10, 15, 20, 25, 30] : [0, 2.5, 5, 7.5, 10], yTicks: [0, 0.5, 1] });
      s.points.forEach(function (x) { P.line([{ x: 0, y: x }, { x: of(end), y: x }], { color: FAINT, width: 1, dash: [2, 4] }); });
      clipped(P, function () { P.line(s.orbit.map(function (x, k) { return { x: of(k), y: x }; }), { color: ACCENT, width: 2.2 }); });
      P.dot(0, rule.start, { r: 4, color: ACCENT, ring: true });
      const text = plainOf(s.R.rule(s.dial)), what = map ? 'a map' : 'a flow';
      band(P, 10, [s.R.name + ', read as ' + what + ': ' + text + ', from ' + MP.fmt(rule.start, 2) + (map ? ', step by step' : ', through time'),
        what + ': ' + text, text]);
      const said = 'x* = ' + MP.fmt(s.star, 4), v = VERDICT_TEXT[s.verdict];
      band(P, 25, ['at ' + said + ' the slope is ' + MP.fmt(s.slope, 4) + ': ' + v, 'slope ' + MP.fmt(s.slope, 4) + ' at x*: ' + v, v], { size: 10, color: ACCENT, mono: false });
      P.aria('The values of x under ' + s.R.name + ', ' + text + ', starting from ' + MP.fmt(rule.start, 2) + ': ' +
        s.orbit.slice(0, 13).map(function (x) { return MP.fmt(x, 3); }).join(', ') + ', and so on. At the fixed point x star ' + MP.fmt(s.star, 4) + ' the slope is ' + MP.fmt(s.slope, 4) + ' and ' + v + '.');
    }
    // the line of possible values, with the fixed points and the direction of the next change on either side of each
    function drawRuleLine() {
      const s = ruleState(), map = s.kind === 'map', L = MPUI.plot.frame(el('lab-rule-line'), { height: 150, margin: MARGIN });
      L.setDomain(-0.05, 1.05, 0, 1);
      L.clear();
      L.grid({ xTicks: [0, 0.5, 1], yLabels: false });
      const y = 0.5, py = L.sy(y), px = function (x) { return L.sx(x); };
      L.line([{ x: -0.05, y: y }, { x: 1.05, y: y }], { color: SOFT, width: 1.5 });
      const pts = s.merged ? [s.points[0]] : s.points.slice();
      const cuts = [-0.05].concat(pts.filter(function (x) { return x >= -0.05 && x <= 1.05; })).concat([1.05]);
      const ctx = L.ctx;
      for (let j = 0; j < cuts.length - 1; j++) {
        const a = px(cuts[j]) + 4, b = px(cuts[j + 1]) - 4;
        if (b - a < 16) continue;                                   // too short to carry an arrow
        const right = s.above((cuts[j] + cuts[j + 1]) / 2) > 0, tip = right ? b : a, tail = right ? a : b;
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(tail, py); ctx.lineTo(tip, py);
        ctx.moveTo(tip, py); ctx.lineTo(tip + (right ? -6 : 6), py - 4);
        ctx.moveTo(tip, py); ctx.lineTo(tip + (right ? -6 : 6), py + 4);
        ctx.stroke();
      }
      // fixed points on the line: filled where they attract, hollow where they repel, dark ink where the slope alone does not decide
      let lastBox = [null, null];                                   // the label already placed on each row: below the line, above it
      pts.forEach(function (x, j) {
        const verdict = s.merged ? 'undecided' : s.verdicts[j], colour = verdict === 'attracts' ? ACCENT : verdict === 'repels' ? PAPER : INK;
        L.dot(x, y, { r: 5.5, color: colour, ring: verdict !== 'attracts' });
        if (verdict === 'repels') {
          ctx.strokeStyle = ACCENT;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px(x), py, 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        const text = MP.fmt(x, 4);
        ctx.font = '10px ' + MONO_FONT;
        const w = ctx.measureText(text).width, x0 = px(x) - w / 2;
        const row = lastBox[0] !== null && x0 < lastBox[0][1] + 3 && lastBox[0][0] < x0 + w + 3 ? 1 : 0;
        const ly = row ? L.sy(0.8) : L.sy(0.2);
        L.label(text, px(x), ly, { size: 10, color: SOFT, align: 'center', baseline: 'middle' });
        lastBox[row] = [x0, x0 + w];
      });
      band(L, 10, ['the values x can take from 0 to 1, with its fixed points (their values written beside them) and, along the line, which way the next change moves x',
        'possible values of x, its fixed points, and which way the next change moves', 'values of x, fixed points, direction of change', 'values of x, and which way x moves']);
      const d = s.above(s.star - 0.01), u = s.above(s.star + 0.01);
      const toward = d > 0 && u < 0, away = d < 0 && u > 0;
      let move = toward ? 'x moves toward x* from both sides' : away ? 'x moves away from x* on both sides' : 'x moves the same way on both sides of x*';
      if (map && s.verdict === 'undecided') {
        move += s.slope < 0 ? (rule.key === 'flip' ? ', and every step overshoots by exactly the gap it had: the orbit cycles for ever'
          : ', and every step overshoots, by barely less each time: the orbit closes in, very slowly')
          : s.slope > 0 ? ', and every step covers only part of the gap: the orbit closes in, more and more slowly' : ', and nothing moves at all';
      } else if (map && toward && s.slope < 0) {
        // the arrows show only which way the next step moves x: for a map that step may carry the orbit straight past x*
        move += s.verdict === 'repels' ? ', but every step overshoots it, further each time' : ', and every step overshoots it, by less each time';
      }
      band(L, 25, [move, toward ? 'toward x* from both sides' : away ? 'away from x* on both sides' : 'the same way on both sides',
        toward ? 'toward x*' : away ? 'away from x*' : 'one way'], { size: 10, color: ACCENT, mono: false });
      L.aria('The fixed points of ' + s.R.name + ' are ' + pts.map(function (x) { return MP.fmt(x, 4); }).join(' and ') + '. ' + move + '.');
    }
    draw.rule = function () { drawRuleSeries(); drawRuleLine(); };
    function ruleRead() {
      const s = ruleState(), map = s.kind === 'map', one = s.single ? 1 : 2;
      put('lab-rule-name', s.R.name);
      put('lab-rule-kind', map ? 'a map, one step at a time' : 'a flow, through time');
      put('lab-rule-rule', plainOf(s.R.rule(s.dial)));
      put('lab-rule-decides', map ? 'by the size of the slope' : 'by the sign of the slope');
      put('lab-rule-x1', MP.fmt(s.points[0], 4));
      put('lab-rule-s1', MP.fmt(s.slopes[0], 4));
      put('lab-rule-v1', VERDICT_TEXT[s.merged ? 'undecided' : s.verdicts[0]]);
      ['lab-rule-row2', 'lab-rule-row2b', 'lab-rule-row2c'].forEach(function (id) { el(id).style.display = one === 2 ? '' : 'none'; });
      if (one === 2) {
        put('lab-rule-x2', MP.fmt(s.star, 4));
        put('lab-rule-s2', MP.fmt(s.slope, 4));
        put('lab-rule-v2', VERDICT_TEXT[s.verdict]);
      }
      put('lab-rule-gap', num(s.gap, 4));
      put('lab-rule-last', num(s.last, 4));
      el('lab-rule-last-n').textContent = map ? '30 steps' : '10 units of time';
      if (s.dial !== null) el('lab-rule-dial-val').textContent = MP.fmt(s.dial, 4);
      el('lab-rule-start-val').textContent = MP.fmt(rule.start, 2);
    }
    document.querySelectorAll('[data-rule]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        rule.key = btn.getAttribute('data-rule');
        rule.i = RULE_HOME[rule.key];
        document.querySelectorAll('[data-rule]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        syncRuleDial();
        draw.rule();
        ruleRead();
      });
    });
    el('lab-rule-dial').addEventListener('input', function () {
      const R = RULES[rule.key];
      if (!R.dial) return;
      rule.i = Math.max(0, Math.round((Number(el('lab-rule-dial').value) - R.min) / R.step));
      draw.rule();
      ruleRead();
    });
    el('lab-rule-start').addEventListener('input', function () { rule.start = snap(el('lab-rule-start').value, 0.05); draw.rule(); ruleRead(); });

    /* ----- Panel 2: steps that can lie -----
       A quantity that only decays, dy/dt = −k y, and one that only grows, dy/dt = y, each followed by a method with a step h.
       Euler reads the slope once per step, Heun twice, Runge–Kutta four times. */
    const STEP_END = 2.1, STEP_GROWTH_END = 1;
    const stepLab = { eq: 'decay', m: 'euler', h: 0.19, k: 10 };
    function stepState() {
      const decay = stepLab.eq === 'decay', method = stepLab.m;
      let n, h, g;
      if (decay) {
        h = stepLab.h;
        n = Math.max(1, Math.floor(STEP_END / h + 1e-9));
        g = function (y) { return -stepLab.k * y; };
      } else {
        n = Math.max(1, Math.round(STEP_GROWTH_END / stepLab.h));
        h = STEP_GROWTH_END / n;
        g = function (y) { return y; };
      }
      const ys = sim.solve(method, g, 1, h, n * h), last = ys[ys.length - 1], tEnd = n * h;
      const trueEnd = decay ? Math.exp(-stepLab.k * tEnd) : Math.exp(tEnd), factor = sim.stepOnce(method, g, 1, h), size = Math.abs(factor);
      const mood = !decay ? 'grow, as the true values do'
        : size < 1 ? (factor < 0 ? 'decay, flipping sign at every step' : 'decay')
        : size === 1 ? 'neither decay nor grow' : 'grow';
      return {
        decay: decay, method: method, n: n, h: h, ys: ys, tEnd: tEnd, last: last, trueEnd: trueEnd, factor: factor, mood: mood,
        error: Math.abs(last - trueEnd), cost: COST[method], reads: n * COST[method], limit: 2 / stepLab.k
      };
    }
    draw.step = function () {
      const s = stepState(), P = MPUI.plot.frame(el('lab-step'), { height: 330, margin: MARGIN });
      let top = 1;
      s.ys.forEach(function (y) { top = Math.max(top, Math.abs(y)); });
      top = Math.min(top * 1.12, 1e6);
      P.setDomain(0, s.tEnd, s.decay ? -top : 0, top);
      P.clear();
      P.grid({ xTicks: (s.decay ? [0, 0.5, 1, 1.5, 2] : [0, 0.25, 0.5, 0.75, 1]).filter(function (t) { return t <= s.tEnd; }) });
      if (s.decay) P.line([{ x: 0, y: 0 }, { x: s.tEnd, y: 0 }], { color: FAINT, width: 1, dash: [2, 4] });
      const truth = [];
      for (let j = 0; j <= 200; j++) { const t = s.tEnd * j / 200; truth.push({ x: t, y: s.decay ? Math.exp(-stepLab.k * t) : Math.exp(t) }); }
      clipped(P, function () { P.line(truth, { color: INK, width: 1.6 }); });
      const pts = s.ys.map(function (y, k) { return { x: k * s.h, y: y }; });
      clipped(P, function () { P.line(pts, { color: ACCENT, width: 2.2 }); });
      if (s.n <= 60) clipped(P, function () { pts.forEach(function (p) { P.dot(p.x, p.y, { r: 3.2, color: ACCENT, ring: true }); }); });
      const name = METHOD_NAME[s.method], equation = s.decay ? 'dy/dt = −' + stepLab.k + ' y' : 'dy/dt = y';
      const steps = s.decay ? 'steps of ' + MP.fmt(s.h, 4) + ' s' : s.n + ' steps of ' + MP.fmt(s.h, 4) + ' s';
      band(P, 10, [name + ' on ' + equation + ' with ' + steps + ': orange, the computed values; dark, the true solution',
        name + ', ' + equation + ', ' + steps, name + ', ' + steps + ' of ' + MP.fmt(s.h, 4) + ' s']);
      band(P, 25, [stepSay(s)[0], stepSay(s)[1], s.mood], { size: 10, color: ACCENT, mono: false });
      P.aria('The computed values of y under ' + name + ' on ' + equation + ' with ' + steps + ', from 1: ' +
        s.ys.slice(0, 13).map(function (y) { return MP.fmt(y, 3); }).join(', ') + '. At the end the computed value is ' + MP.fmt(s.last, 3) + ' and the true value is ' + num(s.trueEnd, 3) + '. The computed values ' + s.mood + '.');
    };
    // a multiplier of exactly +1 (Heun's method at h k = 2) leaves the value where it is; one of −1 flips it at every step
    function stepSay(s) { return s.mood === 'neither decay nor grow' && s.factor > 0 ? STEP_SAY['stand still'] : STEP_SAY[s.mood]; }
    const STEP_SAY = {
      'stand still': ['every step gives back the value it was given: the computed values stand still, though the true solution decays', 'each step gives the same value: they stand still', 'they stand still'],
      'decay': ['every step keeps the sign and shrinks the value: the computed values close in on zero, as the true solution does', 'each step shrinks the value: they close in on zero', 'they close in on zero'],
      'decay, flipping sign at every step': ['every step flips the sign and still shrinks the value: the computed values swing round zero and die out', 'each step flips the sign and shrinks: they die out swinging', 'they die out swinging'],
      'neither decay nor grow': ['every step keeps the size of the value: the computed values swing for ever between two values, though the true solution decays', 'each step keeps the size: they swing for ever', 'they swing for ever'],
      'grow': ['every step makes the value larger: the computed values grow, though the true solution only decays; the growth comes from the method, not the system', 'the computed values grow, though the true solution decays', 'they grow: the method’s doing'],
      'grow, as the true values do': ['the true solution grows, and so do the computed values; the smaller the step, the closer they keep to it', 'the computed values grow too; a smaller step keeps them closer', 'they grow, as the true values do']
    };
    function stepRead() {
      const s = stepState();
      put('lab-step-mval', METHOD_NAME[s.method]);
      put('lab-step-eqval', s.decay ? 'dy/dt = −k y' : 'dy/dt = y');
      put('lab-step-hval', MP.fmt(s.h, 4), 'lab-step-hval-unit', 'seconds');
      put('lab-step-nval', String(s.n), 'lab-step-nval-unit', s.n === 1 ? 'step' : 'steps');
      el('lab-step-krow').style.display = s.decay ? '' : 'none';
      el('lab-step-kctl').style.display = s.decay ? '' : 'none';                  // growth has no rate constant to set
      el('lab-step-limitrow').style.display = s.decay ? '' : 'none';
      if (s.decay) {
        put('lab-step-kval', String(stepLab.k), 'lab-step-kval-unit', 'per second');
        put('lab-step-limit', MP.fmt(s.limit, 4), 'lab-step-limit-unit', 'seconds');
      }
      put('lab-step-factor', num(s.factor, 6));
      put('lab-step-mood', s.mood);
      put('lab-step-end', num(s.last, 6));
      put('lab-step-true', num(s.trueEnd, 3));
      put('lab-step-error', num(s.error, 4));
      put('lab-step-reads', String(s.cost), 'lab-step-reads-unit', s.cost === 1 ? 'slope per step' : 'slopes per step');
      put('lab-step-total', String(s.reads), 'lab-step-total-unit', s.reads === 1 ? 'slope read' : 'slope reads');
      put('lab-step-h-val', MP.fmt(stepLab.h, 4) + (s.decay ? '' : ', taken as ' + s.n + ' steps of ' + MP.fmt(s.h, 4)), 'lab-step-h-unit', 'seconds');
      el('lab-step-k-val').textContent = stepLab.k + ' per second';
    }
    function press(sel, btn) {
      document.querySelectorAll(sel).forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
    }
    document.querySelectorAll('[data-step-eq]').forEach(function (btn) {
      btn.addEventListener('click', function () { stepLab.eq = btn.getAttribute('data-step-eq'); press('[data-step-eq]', btn); draw.step(); stepRead(); });
    });
    document.querySelectorAll('[data-step-m]').forEach(function (btn) {
      btn.addEventListener('click', function () { stepLab.m = btn.getAttribute('data-step-m'); press('[data-step-m]', btn); draw.step(); stepRead(); });
    });
    el('lab-step-h').addEventListener('input', function () { stepLab.h = snap(el('lab-step-h').value, 0.005); draw.step(); stepRead(); });
    el('lab-step-k').addEventListener('input', function () { stepLab.k = Math.round(Number(el('lab-step-k').value)); draw.step(); stepRead(); });

    /* ----- Panel 3: two species -----
       Lotka–Volterra with every rate 1: dx/dt = x(1 − y), dy/dt = y(x − 1), from (2, 1). Along a true orbit V = x − ln x + y − ln y
       never changes, so the orbit is a closed loop. A method with a step of h draws its own loop, and V says how far it wandered. */
    const lv = { m: 'euler', h: 0.01, t: 50 };
    const lvRun = function () { return sim.lvSolve(lv.m, lv.h, lv.t); };
    const LV_VERDICT = function () {
      const run = lvRun();
      if (run.died) return 'a computed population has died out by ' + MP.fmt(run.t, 2) + ' months: the step did it, not the equations';
      const drift = sim.lvDrift(lv.m, lv.h, lv.t), worst = sim.lvDriftMax(lv.m, lv.h, lv.t);
      if (worst < 1e-6) return 'the computed loop closes on itself: V stays within ' + num(worst, 2) + ' of its starting value';
      return 'the computed loop drifts ' + (drift > 0 ? 'outward' : 'inward') + ': V moves by ' + num(Math.abs(drift), 3) + ' over the run. The drawing spirals; the true orbit is a closed loop';
    };
    draw.lv = function () {
      const run = lvRun(), name = METHOD_NAME[lv.m], steps = 'steps of ' + MP.fmt(lv.h, 2) + ' months';
      let xTop = 2.6, yTop = 2.4;
      run.x.forEach(function (v, k) { xTop = Math.max(xTop, v); yTop = Math.max(yTop, run.y[k]); });
      xTop = Math.min(xTop * 1.06, 1e6);
      yTop = Math.min(yTop * 1.06, 1e6);
      const P = MPUI.plot.frame(el('lab-lv-orbit'), { height: 330, margin: { l: 52, r: 18, t: 44, b: 38 } });
      P.setDomain(0, xTop, 0, yTop);
      P.clear();
      P.grid();
      const ox = thinned(run.x, 600), oy = thinned(run.y, 600);
      clipped(P, function () { P.line(ox.map(function (v, k) { return { x: v, y: oy[k] }; }), { color: ACCENT, width: 1.8 }); });
      P.dot(LV_X0, LV_Y0, { r: 4.5, color: ACCENT, ring: true });
      band(P, 10, ['prey along, predators up: the orbit ' + name + ' computes with ' + steps + ', to ' + lv.t + ' months, from the marked start',
        name + ', ' + steps + ', to ' + lv.t + ' months', name + ', ' + steps]);
      band(P, 25, [run.died ? 'the method drove a population to zero: the equations never do that' : 'V is read after every step below: its change measures how far the drawn loop is from a closed one',
        run.died ? 'a population reached zero: the method’s doing' : 'the change in V says how far the loop is from closed', run.died ? 'a population reached zero' : 'V says how far from closed'],
        { size: 10, color: ACCENT, mono: false });
      P.aria('The orbit computed by ' + name + ' for the Lotka-Volterra equations with ' + steps + ', from 2 thousand prey and 1 thousand predators: prey between ' +
        MP.fmt(Math.min.apply(null, run.x), 3) + ' and ' + MP.fmt(Math.max.apply(null, run.x), 3) + ' thousand, predators between ' + MP.fmt(Math.min.apply(null, run.y), 3) + ' and ' + MP.fmt(Math.max.apply(null, run.y), 3) + ' thousand.');

      const Q = MPUI.plot.frame(el('lab-lv-time'), { height: 256, margin: { l: 52, r: 18, t: 44, b: 38 } });
      Q.setDomain(0, Math.max(run.t, 1), 0, Math.max(xTop, yTop));
      Q.clear();
      Q.grid();
      const ts = thinned(run.x.map(function (v, k) { return k * lv.h; }), 600), xs = thinned(run.x, 600), ys = thinned(run.y, 600);
      clipped(Q, function () { Q.line(ts.map(function (t, k) { return { x: t, y: xs[k] }; }), { color: ACCENT, width: 1.8 }); });
      clipped(Q, function () { Q.line(ts.map(function (t, k) { return { x: t, y: ys[k] }; }), { color: INK, width: 1.4, dash: [5, 3] }); });
      band(Q, 10, ['the same run against time: prey (orange) and predators (dark), in thousands, over months',
        'prey (orange) and predators (dark) over time', 'prey (orange), predators (dark)']);
      Q.aria('Prey and predators against time for the same run.');
    };
    function lvRead() {
      const run = lvRun(), v0 = sim.lvV(LV_X0, LV_Y0), k = run.x.length - 1;
      const vNow = run.died ? NaN : sim.lvV(run.x[k], run.y[k]), worst = run.died ? NaN : sim.lvDriftMax(lv.m, lv.h, lv.t);
      put('lab-lv-mval', METHOD_NAME[lv.m]);
      put('lab-lv-hval', MP.fmt(lv.h, 2), 'lab-lv-hval-unit', 'months');
      put('lab-lv-tval', String(lv.t), 'lab-lv-tval-unit', 'months');
      put('lab-lv-v0', MP.fmt(v0, 4));
      put('lab-lv-vnow', run.died ? '—' : MP.fmt(vNow, 4));
      put('lab-lv-drift', run.died ? '—' : num(Math.abs(vNow - v0), 3));
      put('lab-lv-worst', run.died ? '—' : num(worst, 3));
      put('lab-lv-period', '≈ ' + MP.fmt(sim.lvPeriod().period, 4), 'lab-lv-period-unit', 'months');
      put('lab-lv-verdict', LV_VERDICT());
      el('lab-lv-h-val').textContent = MP.fmt(lv.h, 2);
      el('lab-lv-t-val').textContent = String(lv.t);
    }
    document.querySelectorAll('[data-lv-m]').forEach(function (btn) {
      btn.addEventListener('click', function () { lv.m = btn.getAttribute('data-lv-m'); press('[data-lv-m]', btn); draw.lv(); lvRead(); });
    });
    el('lab-lv-h').addEventListener('input', function () { lv.h = snap(el('lab-lv-h').value, 0.01); draw.lv(); lvRead(); });
    el('lab-lv-t').addEventListener('input', function () { lv.t = Math.round(Number(el('lab-lv-t').value)); draw.lv(); lvRead(); });

    /* ----- Panel 4: how much a rule stretches -----
       The Lyapunov exponent: the average of ln|f′(xₙ)| along an orbit, once the first steps have been thrown away.
       A positive exponent stretches a gap; it means chaos only if the orbit also stays bounded and never settles onto a cycle. */
    const LY_COUNT = 60, LY_MANY = 10000, LY_GAP0 = 1e-12, LY_X0 = 0.3;
    const ly = { rule: 'hump', i: 58, skip: 1000 };          // r = 3.9
    function lyState() {
      const hump = ly.rule === 'hump', r = hump ? snap(1 + ly.i * 0.05, 0.05) : 2;
      const lambda = hump ? sim.lyapunov(r, LY_X0, ly.skip, LY_MANY) : Math.LN2;
      let terms, trail, gaps;
      if (hump) {
        const t = sim.lyapunovTrail(r, LY_X0, ly.skip, LY_COUNT);
        terms = t.terms;
        trail = t.trail;
        gaps = sim.gapTrail(r, LY_X0, LY_GAP0, 200);
      } else {
        terms = [];
        trail = [];
        let g = LY_GAP0;
        gaps = [g];
        for (let k = 0; k < LY_COUNT; k++) { terms.push(Math.LN2); trail.push(Math.LN2); g *= 2; gaps.push(g); }
      }
      const verdict = sim.stretchVerdict(lambda, hump);
      return {
        hump: hump, r: r, lambda: lambda, verdict: verdict, terms: terms, trail: trail, gaps: gaps,
        text: verdict === 'chaotic' ? 'it is chaotic' : verdict === 'runs off to infinity' ? 'it runs off to infinity' : /^settles/.test(verdict) ? 'it settles' : 'the exponent is too near zero to say',
        spread: sim.stepsToSpread(lambda, 1e-16, 0.1),
        floor: Number.isFinite(lambda) ? 0 : 1          // an orbit settled where the slope is zero: every term is ln 0
      };
    }
    draw.ly = function () {
      const s = lyState(), name = s.hump ? 'the hump at r = ' + MP.fmt(s.r, 3) : 'the doubling map x ← 2 x';
      const P = MPUI.plot.frame(el('lab-ly-terms'), { height: 320, margin: MARGIN });
      P.setDomain(0, LY_COUNT, -4.5, 2);
      P.clear();
      P.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60], yTicks: [-4, -3, -2, -1, 0, 1, 2] });
      const ctx = P.ctx;
      clipped(P, function () {
        ctx.strokeStyle = SOFT;
        ctx.lineWidth = 1;
        ctx.beginPath();
        s.terms.forEach(function (t, k) { if (Number.isFinite(t)) { ctx.moveTo(P.sx(k + 1), P.sy(0)); ctx.lineTo(P.sx(k + 1), P.sy(Math.max(t, -4.5))); } });
        ctx.stroke();
      });
      clipped(P, function () { s.terms.forEach(function (t, k) { if (t >= -4.5) P.dot(k + 1, t, { r: 2.4, color: SOFT }); }); });
      clipped(P, function () { P.line(s.trail.map(function (v, k) { return { x: k + 1, y: Math.max(v, -4.5) }; }), { color: ACCENT, width: 2.2 }); });
      if (s.floor === 0) P.line([{ x: 0, y: s.lambda }, { x: LY_COUNT, y: s.lambda }], { color: FAINT, width: 1, dash: [2, 4] });
      band(P, 10, [name + ': ln|f′| at each step (grey) and its running average (orange), after ' + ly.skip + ' steps thrown away',
        name + ': ln|f′| each step (grey), running average (orange)', name + ': ln|f′| and its average', 'ln|f′| (grey) and its average (orange)']);
      band(P, 25, [s.floor ? 'the orbit settles where the slope is zero, so the average runs off to minus infinity: ' + s.verdict
        : 'the average comes to ' + MP.fmt(s.lambda, 4) + ' per step: ' + s.verdict,
        s.floor ? 'the average runs off to −∞: ' + s.verdict : 'λ ≈ ' + MP.fmt(s.lambda, 4) + ' per step: ' + s.verdict, s.floor ? 'λ = −∞' : 'λ ≈ ' + MP.fmt(s.lambda, 4)], { size: 10, color: ACCENT, mono: false });
      P.aria('The logarithm of the slope at each step of ' + name + ' and their running average, which comes to ' + (s.floor ? 'minus infinity' : MP.fmt(s.lambda, 4)) + ' per step. ' + s.verdict.charAt(0).toUpperCase() + s.verdict.slice(1) + '.');

      const Q = MPUI.plot.frame(el('lab-ly-gap'), { height: 250, margin: MARGIN });
      const G0 = Math.round(Math.log10(LY_GAP0)), top = 0.5;
      Q.setDomain(0, LY_COUNT, G0, top);
      Q.clear();
      Q.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60], yLabels: false });
      [-12, -9, -6, -3, 0].forEach(function (e) { Q.label(e === 0 ? '1' : ten(e), Q.m.l - 6, Q.sy(e), { size: 10, color: FAINT, align: 'right', baseline: 'middle' }); });
      const lg = function (k) { return Math.log10(s.gaps[Math.min(k, s.gaps.length - 1)]); };
      const pts = [];
      for (let k = 0; k <= Math.min(LY_COUNT, s.gaps.length - 1); k++) pts.push({ x: k, y: lg(k) });
      clipped(Q, function () { Q.line(pts, { color: ACCENT, width: 2.2 }); });
      const grows = s.lambda > 0, by = s.floor ? 'nothing' : MP.fmt(Math.exp(s.lambda), 3);
      band(Q, 10, ['two orbits ' + ten(G0) + ' apart: the gap between them on a log scale, over steps', 'the gap between two orbits ' + ten(G0) + ' apart, on a log scale', 'gap between two orbits, log scale']);
      band(Q, 25, [grows ? 'the gap grows in a straight line: every step multiplies it by e^λ ≈ ' + by + ', until it is as wide as the whole range'
        : 'the gap shrinks in a straight line: every step multiplies it by e^λ ≈ ' + by + ', until the computer cannot tell the orbits apart',
        grows ? 'the gap multiplies by ' + by + ' a step, until it fills the range' : 'the gap multiplies by ' + by + ' a step, until it vanishes',
        grows ? '× ' + by + ' a step' : '× ' + by + ' a step'], { size: 10, color: ACCENT, mono: false });
      Q.aria('The gap between two orbits of ' + name + ' that start ' + ten(G0) + ' apart, on a logarithmic scale, over sixty steps. It ' + (grows ? 'grows' : 'shrinks') + ' in a straight line.');
    };
    function lyRead() {
      const s = lyState();
      put('lab-ly-ruleval', s.hump ? 'the hump' : 'the doubling map');
      put('lab-ly-rval', MP.fmt(s.r, 3));
      put('lab-ly-skipval', String(ly.skip), 'lab-ly-skipval-unit', 'steps');
      put('lab-ly-lambda', s.floor ? '−∞' : MP.fmt(s.lambda, 4), 'lab-ly-lambda-unit', 'per step');
      put('lab-ly-bounded', s.hump ? 'its values stay between 0 and 1' : 'its values run off to infinity');
      put('lab-ly-verdict', s.text);
      el('lab-ly-spreadrow').style.display = Number.isFinite(s.spread) ? '' : 'none';
      if (Number.isFinite(s.spread)) put('lab-ly-spread', '≈ ' + MP.fmt(s.spread, 4), 'lab-ly-spread-unit', 'steps');
      el('lab-ly-r-val').textContent = MP.fmt(s.r, 3);
      el('lab-ly-skip-val').textContent = String(ly.skip);
    }
    document.querySelectorAll('[data-ly-rule]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ly.rule = btn.getAttribute('data-ly-rule');
        press('[data-ly-rule]', btn);
        el('lab-ly-r-ctl').style.display = ly.rule === 'hump' ? '' : 'none';
        draw.ly();
        lyRead();
      });
    });
    el('lab-ly-r').addEventListener('input', function () { ly.i = Math.max(0, Math.round((Number(el('lab-ly-r').value) - 1) / 0.05)); draw.ly(); lyRead(); });
    el('lab-ly-skip').addEventListener('input', function () { ly.skip = Math.round(Number(el('lab-ly-skip').value)); draw.ly(); lyRead(); });

    /* ----- Panel 5: a computer loses the thread -----
       The hump at r = 4 from a start written with two decimals: the orbit in double precision, and the same orbit carried
       to more than three hundred digits. They agree while the rounding error is too small to see, and then they part company. */
    const thread = { start: 30, n: 60 };                  // the start in hundredths; the steps drawn
    const threadState = function () {
      const o = sim.orbitPair(thread.start, 80), N = Math.min(thread.n, 80);
      const past = function (size) { for (let k = 1; k <= 80; k++) if (o.gap[k] > size) return k; return 0; };
      return { o: o, N: N, seen: past(0.01), first: past(0.1) };
    };
    draw.thread = function () {
      const s = threadState(), o = s.o, N = s.N;
      const P = MPUI.plot.frame(el('lab-thread'), { height: 330, margin: MARGIN });
      P.setDomain(0, N, -0.05, 1.05);
      P.clear();
      P.grid({ xTicks: [0, 10, 20, 30, 40, 50, 60, 70].filter(function (t) { return t <= N; }), yTicks: [0, 0.5, 1] });
      if (s.first) P.line([{ x: s.first, y: -0.05 }, { x: s.first, y: 1.05 }], { color: FAINT, width: 1, dash: [2, 4] });
      const hi = [], mine = [];
      for (let k = 0; k <= N; k++) { hi.push({ x: k, y: o.hi[k] }); mine.push({ x: k, y: o.x[k] }); }
      clipped(P, function () { P.line(hi, { color: INK, width: 1.4 }); });
      clipped(P, function () { P.line(mine, { color: ACCENT, width: 2.2 }); });
      clipped(P, function () { mine.forEach(function (p) { P.dot(p.x, p.y, { r: 2.4, color: ACCENT }); }); });
      P.dot(0, o.x[0], { r: 4, color: ACCENT, ring: true });
      band(P, 10, ['the hump at r = 4 from ' + MP.fmt(o.x[0], 2) + ': orange, the computer’s orbit in double precision; dark, the same rule carried to more than 300 digits',
        'r = 4 from ' + MP.fmt(o.x[0], 2) + ': orange, double precision; dark, 300-digit arithmetic', 'r = 4: double precision (orange), 300 digits (dark)', 'orange: computer; dark: 300 digits']);
      const gap = num(o.gap[N], 3);
      band(P, 25, [!s.first ? 'in these steps the two orbits never come as much as 0.1 apart'
        : 'they run together until about step ' + s.seen + ', where the gap passes 0.01; by step ' + s.first + ' it is past 0.1' + (N >= s.first ? ' (' + gap + ' at step ' + N + ')' : ''),
        !s.first ? 'never more than 0.1 apart in these steps' : 'together until about step ' + s.seen + '; more than 0.1 apart by step ' + s.first,
        !s.first ? 'never 0.1 apart' : '0.1 apart by step ' + s.first], { size: 10, color: ACCENT, mono: false });
      P.aria('The hump at r = 4 from ' + MP.fmt(o.x[0], 2) + ' over ' + N + ' steps, in double precision and in 300-digit arithmetic. ' +
        (s.first ? 'They are more than 0.1 apart from step ' + s.first + ' on.' : 'They stay within 0.1 of each other.'));
    };
    function threadRead() {
      const s = threadState(), o = s.o;
      put('lab-thread-startval', MP.fmt(o.x[0], 2));
      put('lab-thread-nval', String(s.N), 'lab-thread-nval-unit', 'steps');
      put('lab-thread-first', s.first ? String(s.first) : 'none within 80 steps', 'lab-thread-first-unit', s.first === 1 ? 'step' : s.first ? 'steps' : '');
      put('lab-thread-gap30', num(o.gap[Math.min(30, s.N)], 3));
      put('lab-thread-gap', num(o.gap[s.N], 4));
      put('lab-thread-ten', MP.fmt(Math.LN10 / Math.LN2, 4), 'lab-thread-ten-unit', 'steps');
      el('lab-thread-start-val').textContent = MP.fmt(o.x[0], 2);
      el('lab-thread-start').setAttribute('aria-valuetext', MP.fmt(o.x[0], 2));
      el('lab-thread-n-val').textContent = String(s.N);
    }
    el('lab-thread-start').addEventListener('input', function () { thread.start = Math.round(Number(el('lab-thread-start').value)); draw.thread(); threadRead(); });
    el('lab-thread-n').addEventListener('input', function () { thread.n = Math.round(Number(el('lab-thread-n').value)); draw.thread(); threadRead(); });

    /* ----- arrive with every panel populated ----- */
    syncRuleDial();
    draw.rule();
    ruleRead();
    draw.step();
    stepRead();
    draw.lv();
    lvRead();
    draw.ly();
    lyRead();
    draw.thread();
    threadRead();

    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
