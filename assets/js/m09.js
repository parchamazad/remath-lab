/* ============================================================
   Remath Lab module 09 — Rates of change.
   Pure part (generators, answers, solutions, simulations) is
   defined for every environment; the headless checker runs it
   without DOM and recomputes every answer through its own
   implementations (exact rational arithmetic, a series-built ln,
   exp and pi, its own Euler loop and difference quotients). The
   interactive wiring below the guard is browser-only: the
   tangent explorer.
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
  // Notation whose numbers are not measured quantities (a check that some
  // factor equals 2, an instant of an abstract clock): declared unitless.
  function unitless(text) { return '<span class="num" data-unitless="true">' + text + '</span>'; }
  const fmt = MP.fmt;
  const NUM_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const TENS_WORD = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  // a step count in words (a count is not a measured quantity, so it takes no unit)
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
  // A value with no short decimal (ln 2 ÷ k and the like): four significant digits
  function about(v, unit) { return n('≈ ' + fmt(v, 4) + ' ' + unit); }
  // A length of time whose unit has two forms: "1 year" and "2 years" alike
  function dur(v, U) { return n(fix(v) + ' ' + (v === 1 ? U[0] : U[1])); }
  function durAbout(v, U) { return n('≈ ' + fmt(v, 4) + ' ' + (Number(v.toPrecision(4)) === 1 ? U[0] : U[1])); }
  // ln 2 at six significant digits, so a hand computation from it agrees
  const LN2 = fmt(Math.LN2, 6);
  // A formula hint is a seeded coin flip: about half the prompts state
  // the rule the question tests, the rest leave it to the solution,
  // which always shows it (checker rule FH).
  function wantsHint(rng) { return rng() < 0.5; }

  /* ---------- Practice 1 — the average rate over an interval ---------- */
  function genRateAverage(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['fall', 'drone', 'tank']);
      let prompt, answer, params, solution, unit;
      if (family === 'fall') {
        const a = MP.rangeInt(rng, 0, 4), b = MP.rangeInt(rng, a + 2, 8);
        answer = 4.9 * (a + b);
        unit = 'm/s';
        params = { family: 'fall', a: a, b: b };
        const sa = 4.9 * a * a, sb = 4.9 * b * b;
        prompt = 'A stone is dropped from a cliff. After ' + n('t') + ' seconds it has fallen ' + n('s(t) = 4.9 t²') + ' metres. What is its average speed from ' +
          n('t = ' + fmt(a) + ' s') + ' to ' + n('t = ' + fmt(b) + ' s') + '? (Give it in m/s.)';
        solution =
          '<p>It falls from ' + at(sa, 'metres') + ' to ' + at(sb, 'metres') + ', covering ' + at(sb - sa, 'metres') + ' in ' + at(b - a, 'seconds') + '.</p>' +
          '<p>Average speed = ' + n(fmt(sb - sa, 6) + ' ÷ ' + fmt(b - a)) + ' = ' + at(answer, unit) + '.</p>' +
          '<p>That is an average over the whole interval, not the speed at any single instant. The stone speeds up from ' + at(9.8 * a, unit) + ' to ' + at(9.8 * b, unit) +
          '; its instantaneous speed equals the average only somewhere in between.</p>';
      } else if (family === 'drone') {
        const p = MP.pick(rng, [5, 10, 15, 20]), q = MP.pick(rng, [20, 30, 40, 50]);
        const a = MP.rangeInt(rng, 0, 3), b = MP.rangeInt(rng, a + 1, 6);
        answer = p * (a + b) + q;
        unit = 'km/h';
        params = { family: 'drone', p: p, q: q, a: a, b: b };
        const da = p * a * a + q * a, db = p * b * b + q * b;
        const expr = 'd(t) = ' + fmt(p) + ' t² + ' + fmt(q) + ' t';
        prompt = 'A delivery drone flies a straight outbound leg. After ' + n('t') + ' hours it is ' + n(expr) + ' km from its base. What is its average speed from ' +
          n('t = ' + fmt(a) + ' h') + ' to ' + n('t = ' + fmt(b) + ' h') + '? (Give it in km/h.)';
        solution =
          '<p>It travels from ' + at(da, 'km') + ' to ' + at(db, 'km') + ', covering ' + at(db - da, 'km') + ' in ' + at(b - a, b - a === 1 ? 'hour' : 'hours') + '.</p>' +
          '<p>Average speed = ' + n(fmt(db - da, 6) + ' ÷ ' + fmt(b - a)) + ' = ' + at(answer, unit) + '.</p>' +
          '<p>That is an average over the whole interval, not the speed at any single instant. The drone moves at ' + at(2 * p * a + q, unit) + ' at the start and ' +
          at(2 * p * b + q, unit) + ' at the end; its instantaneous speed equals the average only somewhere in between.</p>';
      } else {
        const times = [0, 2, 5, 10, 15, 20, 30];
        const i1 = MP.rangeInt(rng, 0, 3);
        const i3 = Math.min(6, i1 + 2 + MP.rangeInt(rng, 0, 2));
        const i2 = MP.rangeInt(rng, i1 + 1, i3 - 1);
        const t1 = times[i1], t2 = times[i2], t3 = times[i3];
        const rates = [0.5, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10, 12.5];
        answer = MP.pick(rng, rates);
        let other = MP.pick(rng, rates);
        while (other === answer) other = MP.pick(rng, rates);
        const v1 = MP.pick(rng, [20, 40, 50, 80, 100, 120, 150, 200]);
        const v2 = v1 + other * (t2 - t1), v3 = v1 + answer * (t3 - t1);
        unit = 'litres per minute';
        params = { family: 'tank', t1: t1, t2: t2, t3: t3, v1: v1, v2: v2, v3: v3, other: other };
        prompt = 'Water flows into a tank and is drawn off again. A logger records the volume three times: at ' + n('t = ' + fmt(t1) + ' min') + ' it holds ' + at(v1, 'litres') + ', at ' +
          n('t = ' + fmt(t2) + ' min') + ' it holds ' + at(v2, 'litres') + ' and at ' + n('t = ' + fmt(t3) + ' min') + ' it holds ' + at(v3, 'litres') +
          '. What is the average rate of change of the volume between the first and the last reading? (Give it in litres per minute.)';
        solution =
          '<p>From the first reading to the last the volume grows by ' + n(fmt(v3, 6) + ' − ' + fmt(v1, 6)) + ' = ' + at(v3 - v1, 'litres') + ' while ' +
          n(fmt(t3) + ' − ' + fmt(t1)) + ' = ' + at(t3 - t1, 'minutes') + ' pass.</p>' +
          '<p>Average rate = ' + n(fmt(v3 - v1, 6) + ' ÷ ' + fmt(t3 - t1)) + ' = ' + at(answer, unit) + '.</p>' +
          '<p>That is the average over those ' + n(fmt(t3 - t1) + ' minutes') + ', not the rate at any one moment. The middle reading shows the flow differed in between: over the first ' +
          n(fmt(t2 - t1) + ' minutes') + ' the average was ' + at(other, unit) + '.</p>';
      }
      if (MP.standaloneNum(prompt, answer)) continue;
      return { kind: 'rate-average', tag: 'average is not instantaneous', params: params, prompt: prompt, answer: answer, unit: unit, solution: solution };
    }
  }

  /* ---------- Practice 2 — the instantaneous rate is the derivative ---------- */
  function genRateInstant(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['fall', 'drone', 'cube', 'ripple']);
      let prompt, answer, params, solution, unit;
      if (family === 'fall' || family === 'drone') {
        const fall = family === 'fall';
        const c = fall ? 4.9 : MP.pick(rng, [5, 10, 15, 20]);
        const q = fall ? 0 : MP.pick(rng, [20, 30, 40, 50]);
        const t0 = fall ? MP.pick(rng, [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6]) : MP.pick(rng, [0.5, 1, 2, 3, 4, 5, 6]);
        answer = 2 * c * t0 + q;
        unit = fall ? 'm/s' : 'km/h';
        params = { family: family, c: c, q: q, t: t0 };
        const fn = fall ? 's(t) = 4.9 t²' : 'd(t) = ' + fmt(c) + ' t² + ' + fmt(q) + ' t';
        prompt = fall
          ? 'A stone is dropped from a cliff. After ' + n('t') + ' seconds it has fallen ' + n(fn) + ' metres. What is its speed at the instant ' + n('t = ' + fmt(t0) + ' s') + '? (Give it in m/s.)'
          : 'A delivery drone flies a straight outbound leg. After ' + n('t') + ' hours it is ' + n(fn) + ' km from its base. What is its speed at the instant ' + n('t = ' + fmt(t0) + ' h') + '? (Give it in km/h.)';
        const clock = fall ? 's' : 'h', dist = fall ? 'metres' : 'km';
        const at0 = fall ? n('t = ' + fmt(t0) + ' s') : n('t = ' + fmt(t0) + ' h');
        const rule = fall ? n('s′(t) = 2 × 4.9 × t') : n('d′(t) = 2 × ' + fmt(c) + ' × t + ' + fmt(q));
        const line = fall ? n('2 × 4.9 × ' + fmt(t0)) : n('2 × ' + fmt(c) + ' × ' + fmt(t0) + ' + ' + fmt(q));
        const avg = c * t0 + q;
        solution =
          '<p>The speed at one instant is the slope of the tangent line, the derivative. Bring the power down: ' + rule + '.</p>' +
          '<p>At ' + at0 + ': ' + line + ' = ' + at(answer, unit) + '.</p>' +
          '<p>Compare the average speed over the first ' + n(fmt(t0) + ' ' + clock) + ': ' + at(avg, unit) + ', from ' + at(0, dist) + ' to ' + at(c * t0 * t0 + q * t0, dist) +
          '. The ' + (fall ? 'stone' : 'drone') + ' starts slowest' + (fall ? '' : ', at ' + at(q, unit)) + ' and only reaches that pace at the end, so the average is not the final speed.</p>';
      } else if (family === 'cube') {
        const s0 = MP.pick(rng, [2, 3, 4, 5, 6, 8, 10]);
        answer = 3 * s0 * s0;
        unit = 'cm³ per cm';
        params = { family: 'cube', s: s0 };
        prompt = 'A crystal grows as a cube. When its side is ' + n('s') + ' centimetres its volume is ' + n('V = s³') + ' cubic centimetres. At what rate does the volume change as the side grows, when ' +
          n('s = ' + fmt(s0) + ' cm') + '? (Give it in cm³ per cm.)';
        solution =
          '<p>The rate of change of the volume with the side is the derivative: ' + n('dV/ds = 3 s²') + '.</p>' +
          '<p>At ' + n('s = ' + fmt(s0) + ' cm') + ': ' + n('3 × ' + fmt(s0) + '²') + ' = ' + at(answer, unit) + '.</p>' +
          '<p>A bigger crystal gains more volume for every centimetre of side, so the rate itself grows with the side: the average rate over a stretch of growth is not the instantaneous rate at either end of it.</p>';
      } else {
        const r = MP.pick(rng, [1, 2, 3, 4, 5, 6, 8, 10]);
        answer = 2 * Math.PI * r;
        unit = 'm² per metre';
        params = { family: 'ripple', r: r };
        prompt = 'A circular ripple spreads on a pond. When its radius is ' + n('r') + ' metres its area is ' + n('A = π r²') + ' square metres. At what rate does the area grow with the radius when ' +
          n('r = ' + fmt(r) + ' m') + '? (Give it in m² per metre.)';
        solution =
          '<p>The rate of change of the area with the radius is the derivative: ' + n('dA/dr = 2 π r') + '.</p>' +
          '<p>At ' + n('r = ' + fmt(r) + ' m') + ': ' + n('2 × π × ' + fmt(r)) + ' ' + about(answer, unit) + '.</p>' +
          '<p>The answer keeps π: type ' + n('2 × π × ' + fmt(r)) + ' as ' + n('2*pi*' + fmt(r)) + ' or round it. The rate grows with the radius, so an average rate over a range of radii is not the instantaneous rate.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(4)))) continue;
      return { kind: 'rate-instant', tag: 'the derivative', params: params, prompt: prompt, answer: answer, unit: unit, solution: solution };
    }
  }

  /* ---------- Practice 3 — average minus instantaneous, over a small interval ---------- */
  function genRateSecant(rng) {
    for (let t = 0; t < 100; t++) {
      const fall = rng() < 0.5;
      const c = fall ? 4.9 : MP.pick(rng, [5, 10, 20]);
      const q = fall ? 0 : MP.pick(rng, [20, 40, 50]);
      const side = MP.pick(rng, ['after', 'before']);
      const x = MP.pick(rng, [1, 2, 3, 4, 5, 6]);
      const h = MP.pick(rng, [1, 0.5, 0.25, 0.1, 0.05, 0.02, 0.01]);
      const u = side === 'after' ? x + h : x - h;
      const lo = Math.min(x, u), hi = Math.max(x, u);
      const pos = function (v) { return c * v * v + q * v; };
      const avg = c * (x + u) + q, inst = 2 * c * x + q;
      const answer = avg - inst;
      const unit = fall ? 'm/s' : 'km/h', clock = fall ? 's' : 'h', dist = fall ? 'metres' : 'km', gain = fall ? 'm/s²' : 'km/h²';
      const fn = fall ? 's(t) = 4.9 t²' : 'd(t) = ' + fmt(c) + ' t² + ' + fmt(q) + ' t';
      const tOf = function (v) { return n('t = ' + fmt(v) + ' ' + clock); };
      const what = fall
        ? 'A stone is dropped from a cliff. After ' + n('t') + ' seconds it has fallen ' + n(fn) + ' metres.'
        : 'A delivery drone flies a straight outbound leg. After ' + n('t') + ' hours it is ' + n(fn) + ' km from its base.';
      const prompt = what + ' Take the small interval from ' + tOf(lo) + ' to ' + tOf(hi) + ' and work out the average speed over it. Then work out the speed at the instant ' + tOf(x) +
        '. What is the average speed minus the instantaneous speed? (Give it in ' + unit + '.)';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      const name = fall ? 'stone' : 'drone';
      const deriv = fall ? n('2 × 4.9 × ' + fmt(x)) : n('2 × ' + fmt(c) + ' × ' + fmt(x) + ' + ' + fmt(q));
      const solution =
        '<p>Average speed over the interval = ' + n('(' + fmt(pos(hi), 6) + ' − ' + fmt(pos(lo), 6) + ') ÷ ' + fmt(hi - lo)) + ' = ' + at(avg, unit) + '.</p>' +
        '<p>Instantaneous speed at ' + tOf(x) + ': ' + deriv + ' = ' + at(inst, unit) + '.</p>' +
        '<p>Average − instantaneous = ' + n(fmt(avg, 6) + ' − ' + fmt(inst, 6)) + ' = ' + at(answer, unit) + '.</p>' +
        '<p>An average rate over an interval is not the instantaneous rate. The ' + name + ' is speeding up, so an interval after the instant averages faster and one before it averages slower. ' +
        'Shrinking the interval narrows the gap: it is the interval’s length times ' + at(c, gain) + '.</p>';
      return {
        kind: 'rate-secant', tag: 'average is not instantaneous',
        params: { family: fall ? 'fall' : 'drone', c: c, q: q, x: x, h: h, side: side },
        prompt: prompt, answer: answer, unit: unit, solution: solution
      };
    }
  }

  /* ---------- Practice 4 — what does an expression measure? (drill) ---------- */
  const MEANINGS = ['the average rate of change over an interval', 'the rate of change at a single instant', 'the total change over an interval'];
  const MEANING_CUES = [
    [MEANINGS[2], /total|overall|net change|amount of change|how much (?:it )?changed/],
    [MEANINGS[1], /instantaneous|at (?:one|a single|that) (?:instant|point|moment)|tangent|derivative|at that moment/],
    [MEANINGS[0], /average|mean rate|secant|over the interval/]
  ];
  function meaningCheck(expected) { return function (u, raw) { return MP.readCues(raw, MEANING_CUES) === expected; }; }
  function genRateMeaning(rng) {
    const which = MP.rangeInt(rng, 0, 2);
    const a = MP.rangeInt(rng, 1, 8), b = a + MP.rangeInt(rng, 1, 9);
    const forms = [
      ['(f(' + b + ') − f(' + a + ')) ÷ (' + b + ' − ' + a + ')', '(f(' + b + ') − f(' + a + ')) ÷ ' + (b - a)],
      ['f′(' + a + ')', 'df/dt at t = ' + a, '(f(' + a + ' + h) − f(' + a + ')) ÷ h as h → 0'],
      ['f(' + b + ') − f(' + a + ')']
    ][which];
    const picked = MP.pick(rng, forms);
    const expr = /^df\/dt at t = /.test(picked) ? unitless(picked) : n(picked);
    const label = MEANINGS[which];
    const because = [
      ' divides a change in f by the time that change took. It is the slope of a secant line: one number for the whole interval, not the rate at any one instant.',
      ' is the derivative at one point: the slope of the tangent line there, rather than of any secant through two points.',
      ' subtracts two values of f. Nothing is divided by time, so it is an amount of change, not a rate.'
    ][which];
    return {
      kind: 'rate-meaning', tag: 'average is not instantaneous',
      params: { family: which, a: a, b: b },
      outcomes: MEANINGS.slice(), outcome: label,
      answer: 0, check: meaningCheck(label),
      prompt: 'For a changing quantity ' + n('f(t)') + ', what does the expression ' + n(expr) + ' measure? (' + MEANINGS.join(' — ') + ')',
      solution: '<p><strong>' + label + '</strong>.</p><p>' + n(expr) + because + '</p>'
    };
  }

  /* ---------- Practice 5 — numerical derivatives from three readings ---------- */
  const SENSORS = [
    { what: 'the temperature θ of a chip', sym: 'θ', unit: '°C', time: ['s', 's'], rate: '°C per second', verb: 'rising',
      base: [18.4, 21.7, 25.5, 30.2, 36.8, 41.3, 45.9, 52.4, 58.6, 63.1, 67.5, 72.9, 78.2],
      d: [1.4, 1.9, 2.3, 2.6, 3.1, 3.7, 4.4, 5.2, 6.8, 7.5, 8.3], k: [0.4, 0.6, 0.8, 1.2, 1.5, 2.4], hs: [0.25, 0.5, 1, 2], xs: [2, 3, 4, 5, 6, 8, 10] },
    { what: 'the pressure P in a tank', sym: 'P', unit: 'kPa', time: ['min', 'min'], rate: 'kPa per minute', verb: 'rising',
      base: [101.2, 103.5, 108.4, 112.6, 118.3, 124.9, 131.7, 140.2],
      d: [0.5, 0.8, 1.1, 1.6, 2.2, 2.9], k: [0.2, 0.3, 0.5, 0.9], hs: [0.5, 1, 2], xs: [2, 4, 5, 6, 8, 10] },
    { what: 'the length L of a seedling', sym: 'L', unit: 'cm', time: ['day', 'days'], rate: 'cm per day', verb: 'growing',
      base: [2.4, 3.1, 4.6, 5.8, 7.2, 9.5],
      d: [0.4, 0.6, 0.7, 0.9, 1.2, 1.5], k: [0.02, 0.05, 0.08, 0.12], hs: [0.25, 0.5, 1, 2], xs: [2, 3, 4, 5, 6, 8, 10, 12] }
  ];
  function sigLen(x) {
    const s = String(Number(x.toPrecision(12)));
    const m = /^-?(\d+)(?:\.(\d+))?$/.exec(s);
    if (!m) return 99;
    return (/^0+$/.test(m[1]) ? 0 : m[1].length) + (m[2] ? m[2].length : 0);
  }
  function genNumDifference(rng) {
    for (let t = 0; t < 100; t++) {
      const S = MP.pick(rng, SENSORS);
      const method = MP.pick(rng, ['forward', 'central']);
      const x = MP.pick(rng, S.xs), h = MP.pick(rng, S.hs);
      const y0 = MP.pick(rng, S.base), d = MP.pick(rng, S.d), k = MP.pick(rng, S.k);
      const yP = Number((y0 + d * h + k * h * h).toPrecision(12)), yM = Number((y0 - d * h + k * h * h).toPrecision(12));
      if ([yP, yM].some(function (v) { return sigLen(v) > 6 || v <= 0; })) continue;
      if (!(yM < y0 && y0 < yP)) continue;              // the readings rise from left to right
      const answer = method === 'forward' ? (yP - y0) / h : (yP - yM) / (2 * h);
      const hint = wantsHint(rng);
      const sym = S.sym, unit = S.unit, rate = S.rate;
      const tOf = function (v) { return fmt(v) + ' ' + (v === 1 ? S.time[0] : S.time[1]); };
      const prompt = 'A sensor logs ' + S.what + ' three times: at ' + n('t = ' + tOf(x - h)) + ' it reads ' + at(yM, unit) + ', at ' + n('t = ' + tOf(x)) + ' it reads ' + at(y0, unit) +
        ' and at ' + n('t = ' + tOf(x + h)) + ' it reads ' + at(yP, unit) + '. Estimate how fast ' + sym + ' is ' + S.verb + ' at ' + n('t = ' + tOf(x)) + ' with a ' + method +
        ' difference' + (hint ? ' ' + n(method === 'forward' ? '(y(x + h) − y(x)) ÷ h' : '(y(x + h) − y(x − h)) ÷ (2h)') : '') + ', using ' + n('h = ' + tOf(h)) + '. (Give it in ' + rate + '.)';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      const central = (yP - yM) / (2 * h);
      const solution =
        '<p>' + n(method === 'forward' ? '(y(x + h) − y(x)) ÷ h' : '(y(x + h) − y(x − h)) ÷ (2h)') + ': ' +
        n(method === 'forward' ? '(' + fmt(yP, 6) + ' − ' + fmt(y0, 6) + ') ÷ ' + fmt(h) : '(' + fmt(yP, 6) + ' − ' + fmt(yM, 6) + ') ÷ ' + fmt(2 * h)) + ' = ' + at(answer, rate) + '.</p>' +
        (method === 'forward'
          ? '<p>The central difference over the same three readings gives ' + n('(' + fmt(yP, 6) + ' − ' + fmt(yM, 6) + ') ÷ ' + fmt(2 * h)) + ' = ' + at(central, rate) +
            '. The readings follow a quadratic curve, for which the central difference is exact. The forward estimate overshoots it by ' + at(k * h, rate) + '.</p>'
          : '<p>The forward difference from the same readings, ' + n('(' + fmt(yP, 6) + ' − ' + fmt(y0, 6) + ') ÷ ' + fmt(h)) + ' = ' + at(central + k * h, rate) +
            ', overshoots by ' + at(k * h, rate) + '. The readings follow a quadratic curve, for which the central difference is exact.</p>') +
        '<p>Both are estimates from a table. The exact rate is the derivative of the underlying curve.</p>';
      return { kind: 'num-difference', tag: 'finite differences', params: { method: method, x: x, h: h, y0: y0, yM: yM, yP: yP, hint: hint }, prompt: prompt, answer: answer, unit: rate, solution: solution };
    }
  }

  /* ---------- Practice 6 — how the error scales with the step (outcome drill) ---------- */
  // the law: a central difference has truncation error proportional to h², a forward difference or Euler's method to h,
  // so halving the step divides the error by 4 or by 2, taking a tenth of it by 100 or by 10
  const SCALINGS = ['falls to about one half', 'falls to about one quarter', 'falls to about one tenth', 'falls to about one hundredth'];
  const SCALE_CASES = [
    [['forward', 2], ['euler', 2]],
    [['central', 2], ['forward', 4], ['euler', 4]],
    [['forward', 10], ['euler', 10]],
    [['central', 10]]
  ];
  const SCALE_DIVISOR = { half: 2, halves: 2, halved: 2, halving: 2, two: 2, twice: 2, quarter: 4, fourth: 4, four: 4, tenth: 10, ten: 10, hundredth: 100, hundred: 100 };
  function scalingCheck(expected) {
    return function (u, raw) {
      // "1/10", "÷ 10", "divided by ten", "a tenth", "ten times smaller": all name the same divisor
      // the first of these forms that is met by a cue no negation governs gives the divisor
      const s = MP.typedText(raw).replace(/[÷/]/g, ' / ').replace(/\b(?:one|a|an)\b/g, ' ');
      const forms = [/(?:^|[^\d.\/])1\s*\/\s*(\d+)/, /(?:^|[^\d.\s])\s*\/\s*(\d+)/, /(?:divides?|divided|reduced?|cut)\s+by\s+(\d+|[a-z]+)/, /(\d+)\s+times\s+smaller/, /\b(halves|halved|halving|half|twice|two|quarter|fourth|four|tenth|ten|hundredth|hundred)\b/];
      const found = [];
      forms.forEach(function (re, k) { const m = re.exec(s); if (m) found.push({ form: k, word: m[1], from: m.index, to: m.index + m[0].length }); });
      MP.markNegation(s, found);
      found.sort(function (a, b) { return a.form - b.form; });
      const m = found.filter(function (h) { return !h.negated; })[0];
      let divisor = m ? (SCALE_DIVISOR[m.word] || Number(m.word)) : 0;
      const label = divisor === 2 ? SCALINGS[0] : divisor === 4 ? SCALINGS[1] : divisor === 10 ? SCALINGS[2] : divisor === 100 ? SCALINGS[3] : '';
      return label === expected;
    };
  }
  const SLOPE_THINGS = ['the slope of a rocket’s altitude', 'the rate at which a reactant is used up', 'the speed of a cyclist from distance readings', 'the growth rate of a culture from cell counts',
    'the current in a wire from charge readings', 'the speed of a falling hailstone from altitude readings', 'the rate at which water fills a tank', 'the rate of pressure change from barometer readings'];
  const SCALE_THINGS = {
    forward: SLOPE_THINGS,
    central: SLOPE_THINGS,
    euler: ['the temperature of a cooling cup', 'the altitude of a falling hailstone', 'the mass of a decaying isotope', 'the speed of a braking train', 'the depth of a diving whale',
      'the charge on a capacitor', 'the concentration of a reactant', 'the spread of a rumour']
  };
  const SCALE_UNITS = [['s', 's'], ['ms', 'ms'], ['minute', 'minutes'], ['hour', 'hours']];
  const SCALE_STEPS = [0.05, 0.2, 0.5, 1, 2];
  const DIVISOR_SAY = { 2: 'half', 4: 'four', 10: 'ten' };
  // a step of 1 minute, two of 2 minutes
  function stepText(h, u) { return 'h = ' + fmt(h) + ' ' + u[h === 1 ? 0 : 1]; }
  function genNumErrorScaling(rng) {
    const labelIndex = MP.rangeInt(rng, 0, SCALINGS.length - 1);
    const label = SCALINGS[labelIndex];
    const cs = MP.pick(rng, SCALE_CASES[labelIndex]);
    const method = cs[0], D = cs[1], square = method === 'central';
    // the four outcomes, in a turning order
    const turn = MP.rangeInt(rng, 0, SCALINGS.length - 1);
    const shown = SCALINGS.slice(turn).concat(SCALINGS.slice(0, turn));
    const what = method === 'euler' ? 'Euler’s method for ' + MP.pick(rng, SCALE_THINGS.euler) + ' at a fixed end time'
      : 'the ' + method + '-difference estimate of ' + MP.pick(rng, SLOPE_THINGS);
    const u = MP.pick(rng, SCALE_UNITS), h = MP.pick(rng, SCALE_STEPS);
    const law = square ? 'A central difference has truncation error proportional to ' + n('h²') + ': '
      : (method === 'forward' ? 'A forward difference' : 'Euler’s method') + ' has truncation error proportional to ' + n('h') + ': ';
    const effect = D === 2 ? 'halve the step and the error ' + (square ? 'divides by ' + unitless('2² = 4') : 'halves') + '.'
      : 'take a ' + (D === 4 ? 'quarter' : 'tenth') + ' of the step and the error divides by ' + (square ? unitless(D + '² = ' + D * D) : pure(D)) + '.';
    return {
      kind: 'num-error-scaling', tag: 'finite differences',
      params: { method: method, step: D === 2 ? 'halve' : D === 4 ? 'quarter' : 'tenth', div: D },
      outcomes: SCALINGS.slice(), outcome: label,
      answer: 0, check: scalingCheck(label),
      prompt: 'In a numerical calculation, the error of ' + what + ' is measured with a step of ' + n(stepText(h, u)) + '. Then ' +
        (D === 2 ? 'the step is halved' : 'the step is divided by ' + DIVISOR_SAY[D]) + ', to ' + n(stepText(h / D, u)) + '. What happens to the error? (' + shown.join(' — ') + ')',
      solution: '<p><strong>' + label + '</strong>.</p><p>' + law + effect.charAt(0).toUpperCase() + effect.slice(1) + '</p><p>That holds while truncation dominates. Far smaller steps are limited by floating-point round-off instead.</p>'
    };
  }

  /* ---------- Practice 7 — truncation or round-off? (outcome drill) ---------- */
  const SOURCES = ['truncation error — the formula itself is only an approximation', 'round-off error — nearly equal numbers are subtracted'];
  // with two sources offered, a negation alone names the other: "not round-off" is truncation
  const SOURCE_CUES = [
    [SOURCES[1], /round.?off|rounding|cancellat|floating.?point|nearly equal|almost equal|lost digits|finite precision/],
    [SOURCES[0], /truncat|formula itself|only an approximation|step is (?:too )?large|h is (?:too )?large|bends|bending|curvature|misses the curve|straight line|not small enough/]
  ];
  function sourceCheck(expected) { return function (u, raw) { return MP.readCues(raw, SOURCE_CUES) === expected; }; }
  const SUP = { '\u2212': '\u207B', '0': '\u2070', '1': '\u00B9', '2': '\u00B2', '3': '\u00B3', '4': '\u2074', '5': '\u2075', '6': '\u2076', '7': '\u2077', '8': '\u2078', '9': '\u2079' };
  function sup(s) { return String(s).split('').map(function (ch) { return SUP[ch] || ch; }).join(''); }
  const DIFF_THINGS = ['the slope of a hillside from height readings', 'the speed of a runner from position readings', 'the rate of a chemical reaction from concentration readings',
    'the current in a wire from charge readings', 'the growth rate of a plant from height readings', 'the rate of cooling from temperature readings',
    'the acceleration of a lift from speed readings', 'the rate of pressure change from barometer readings'];
  const DIFF_UNITS = [['s', 's'], ['ms', 'ms'], ['minute', 'minutes'], ['hour', 'hours'], ['cm', 'cm'], ['m', 'm']];
  function genNumRoundoff(rng) {
    const which = MP.rangeInt(rng, 0, 1);
    const method = MP.pick(rng, ['forward', 'central']);
    const thing = MP.pick(rng, DIFF_THINGS);
    let unit = MP.pick(rng, DIFF_UNITS);
    // along a hillside the step is a length; everything else here is read against time
    const length = unit[0] === 'cm' || unit[0] === 'm', hill = /hillside/.test(thing);
    if (hill !== length) unit = hill ? ['m', 'm'] : ['s', 's'];
    let hText, label, h;
    if (which === 0) {
      h = MP.pick(rng, [0.25, 0.5, 1, 2, 5]);
      hText = stepText(h, unit);
      label = SOURCES[0];
    } else {
      const e = MP.pick(rng, [11, 12, 13, 14]);
      const five = !(rng() < 0.5);
      h = Number((five ? 5 : 1) + 'e-' + e);
      hText = 'h = ' + (five ? '5 × ' : '') + '10' + sup('−' + e) + ' ' + unit[1];
      label = SOURCES[1];
    }
    const why = which === 0
      ? '<p>With a step of ' + n(hText) + ' the straight line through two widely separated points misses the curve’s bending. This error shrinks with the step, in proportion to ' + n('h') +
        ' for a forward difference, to ' + n('h²') + ' for a central one.</p>'
      : '<p>With a step of ' + n(hText) + ' the two function values agree almost entirely: subtracting them cancels the leading digits and leaves floating-point noise. Smaller steps make this worse, roughly in proportion to ' +
        n('1 ÷ h') + '.</p>';
    const prompt = thing.charAt(0).toUpperCase() + thing.slice(1) + ' is estimated with a ' + method + ' difference and a step of ' + n(hText) +
      '. The estimate is far less accurate than hoped. What is the main source of the error? (' + SOURCES.join(' — ') + ')';
    return {
      kind: 'num-roundoff', tag: 'finite differences',
      params: { source: which === 0 ? 'truncation' : 'roundoff', method: method, h: h },
      outcomes: SOURCES.slice(), outcome: label,
      answer: 0, check: sourceCheck(label),
      prompt: prompt,
      solution: '<p><strong>' + label + '</strong>.</p>' + why
    };
  }

  /* ---------- Practice 8 — dy/dt = ky: the doubling time is ln 2 ÷ k ---------- */
  const GROWTH_UNITS = [['per year', 'years'], ['per day', 'days'], ['per hour', 'hours'], ['per minute', 'minutes']];
  const GROWTH_THINGS = ['A population', 'A bacterial culture', 'An investment', 'A rumour', 'The number of cells in a tumour', 'The mass of a crystal'];
  function genExpDoubling(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['doubling', 'inverse', 'factor', 'half-life']);
      const U = MP.pick(rng, GROWTH_UNITS);
      const thing = MP.pick(rng, GROWTH_THINGS);
      const hint = wantsHint(rng);
      const kList = [0.02, 0.025, 0.04, 0.05, 0.07, 0.08, 0.1, 0.125, 0.2, 0.25, 0.005, 0.0125];
      let prompt, answer, params, solution, unit = U[1];
      if (family === 'doubling' || family === 'factor') {
        const k = MP.pick(rng, kList);
        const F = MP.pick(rng, [3, 4, 5, 8, 10, 16, 20]);
        const isD = family === 'doubling';
        answer = Math.log(isD ? 2 : F) / k;
        params = { family: family, k: k, F: isD ? 2 : F, hint: hint };
        prompt = thing + ' grows with a rate proportional to its size: ' + n('dy/dt = k y') + ' with ' + n('k = ' + fmt(k) + ' ' + U[0]) + '. ' +
          (isD ? 'How long does it take to double?' : 'How long until it is ' + words(F) + ' times its starting size?') +
          (hint ? ' (' + n(isD ? 'the doubling time is ln 2 ÷ k' : 'reaching F times the start takes ln F ÷ k') + ')' : '') + ' (Give it in ' + unit + '.)';
        const L = isD ? 'ln 2' : 'ln ' + F;
        const head = '<p>A rate proportional to the amount is exponential growth: ' + n('y = y₀ e^(kt)') + '. ' +
          (isD ? 'Doubling takes ' + n('T = ln 2 ÷ k') : 'Reaching ' + words(F) + ' times the start takes ' + n('T = ln F ÷ k')) + ' = ' +
          n(L + ' ÷ ' + fmt(k)) + ' = ' + n((isD ? LN2 : fmt(Math.log(F), 6)) + ' ÷ ' + fmt(k)) + ' ' + about(answer, unit) + '.</p>';
        const check = unitless('e^(k × T) = ' + fmt(Math.exp(k * answer), 4));
        solution = head + '<p>Check: ' + check + '.</p><p>It is the same at every size, which is what exponential means.</p>';
      } else if (family === 'inverse') {
        const T = MP.pick(rng, [7, 10, 14, 20, 23, 28, 35, 50]);
        answer = Math.LN2 / T;
        unit = U[0];
        params = { family: family, T: T, hint: hint };
        prompt = thing + ' grows at a rate proportional to its size and doubles every ' + n(fmt(T) + ' ' + U[1]) + '. In ' + n('dy/dt = k y') + ', what is ' + n('k') + '?' +
          (hint ? ' (' + n('the doubling time is ln 2 ÷ k') + ')' : '') + ' (Give it ' + U[0] + '.)';
        solution =
          '<p>Exponential growth has a constant doubling time ' + n('T = ln 2 ÷ k') + '. Solve for ' + n('k') + ': ' + n('k = ln 2 ÷ T') + ' = ' + n(LN2 + ' ÷ ' + fmt(T)) + ' ' + about(answer, unit) + '.</p>' +
          '<p>Check: ' + unitless('e^(k × T) = ' + fmt(Math.exp(answer * T), 4)) + '.</p>';
      } else {
        const k = -MP.pick(rng, [0.005, 0.01, 0.0125, 0.02, 0.025, 0.05, 0.1, 0.25, 0.5]);
        answer = Math.LN2 / -k;
        params = { family: family, k: k, hint: hint };
        prompt = 'A radioactive isotope decays so that ' + n('dN/dt = k N') + ' with ' + n('k = ' + fmt(k) + ' ' + U[0]) + '. What is its half-life?' +
          (hint ? ' (' + n('the half-life is ln 2 ÷ (−k)') + ')' : '') + ' (Give it in ' + unit + '.)';
        solution =
          '<p>With ' + n('k &lt; 0') + ' the amount decays exponentially: ' + n('N = N₀ e^(kt)') + '. The half-life is ' + n('ln 2 ÷ (−k)') + ' = ' + n(LN2 + ' ÷ ' + fmt(-k)) + ' ' + about(answer, unit) + '.</p>' +
          '<p>Check: after that time the fraction remaining is ' + unitless('e^(k × T) = ' + fmt(Math.exp(k * answer), 4)) + '.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'exp-doubling', tag: 'rate ∝ amount', params: params, prompt: prompt, answer: answer, unit: unit, solution: solution };
    }
  }

  /* ---------- Practice 9 — the rule of seventy against the exact doubling time ---------- */
  const R70_LISTS = { rule: [5, 7, 10, 14, 35, 70], exact: [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 100], gap: [5, 7, 10, 14, 20, 25, 28, 35, 50, 70, 100] };
  const R70_THINGS = ['An investment', 'A population', 'A culture of bacteria', 'The number of users of an app', 'A savings account', 'A herd of animals'];
  function genExpRule70(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['rule', 'exact', 'gap']);
      const r = MP.pick(rng, R70_LISTS[family]);
      const thing = MP.pick(rng, R70_THINGS);
      const U = MP.pick(rng, [['year', 'years'], ['day', 'days'], ['hour', 'hours']]);
      const hint = family === 'rule' ? undefined : wantsHint(rng);
      const rule = 70 / r, exact = Math.LN2 / Math.log(1 + r / 100);
      let prompt, answer, solution;
      const setup = thing + ' grows by ' + n(fmt(r) + '% each ' + U[0]) + ', compounded once per ' + U[0] + '. ';
      const formula = n('ln 2 ÷ ln(1 + r ÷ 100)');
      if (family === 'rule') {
        answer = rule;
        prompt = setup + 'What does the rule of seventy give for its doubling time? (Give it in ' + U[1] + '.)';
        solution =
          '<p>The rule of seventy divides seventy by the growth rate in percent: ' + n('70 ÷ ' + fmt(r)) + ' = ' + dur(answer, U) + '.</p>' +
          '<p>It is a shortcut. Each ' + U[0] + ' the amount is multiplied by a factor ' + n('1 + r ÷ 100') + ', and such a factor doubles in ' + formula + ', which here is ' + durAbout(exact, U) +
          ', so the rule is ' + durAbout(exact - rule, U) + ' short.</p>';
      } else if (family === 'exact') {
        answer = exact;
        prompt = setup + 'What is its exact doubling time?' + (hint ? ' (' + n('a growth factor g doubles in ln 2 ÷ ln g') + ')' : '') + ' (Give it in ' + U[1] + '.)';
        solution =
          '<p>Each ' + U[0] + ' the amount is multiplied by ' + n('g = 1 + ' + fmt(r / 100, 4)) + ', so after ' + n('t') + ' ' + U[1] + ' it is ' + n('g^t') + ' times its start. Doubling takes ' +
          n('t = ln 2 ÷ ln g') + ' = ' + n(LN2 + ' ÷ ' + fix(Math.log(1 + r / 100))) + ' ' + durAbout(answer, U) + '.</p>' +
          '<p>The rule of seventy would say ' + dur(rule, U) + '. The larger the growth rate, the further off it is.</p>';
      } else {
        answer = exact - rule;
        prompt = setup + 'The rule of seventy puts its doubling time at ' + dur(rule, U) + '. By how many ' + U[1] + ' does the rule fall short of the exact doubling time?' +
          (hint ? ' (' + n('a growth factor g doubles in ln 2 ÷ ln g') + ')' : '') + ' (Give it in ' + U[1] + '.)';
        solution =
          '<p>Exact doubling time: ' + n('t = ln 2 ÷ ln g') + ' = ' + n(LN2 + ' ÷ ' + fix(Math.log(1 + r / 100))) + ' ' + durAbout(exact, U) + ' with ' + n('g = 1 + ' + fmt(r / 100, 4)) + '.</p>' +
          '<p>The rule of seventy gives ' + dur(rule, U) + '. It falls short by ' + durAbout(answer, U) + ', or ' + pure(100 * answer / exact, 3) + '% of the true time.</p>' +
          '<p>The rule assumes a small growth rate; the larger the rate, the further it drifts.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return {
        kind: 'exp-rule70', tag: 'rule of seventy',
        params: { family: family, r: r, hint: hint }, prompt: prompt, answer: answer, unit: U[1],
        solution: solution
      };
    }
  }

  /* ---------- Practice 10 — exponential, a power of time, or an S-curve? (outcome drill) ----------
     A bare record of five equally spaced counts, and the three family names as options:
     nothing in the wording tells the family; only the numbers do. */
  const SHAPE_KINDS = ['exponential', 'power of time', 'S-curve'];
  const SHAPE_THINGS = [
    ['the mass of a growing crystal', 'grams'], ['the number of tickets sold for a film', 'tickets'], ['the volume of water in a filling tank', 'litres'],
    ['the number of cells in a culture', 'cells'], ['the population of a new town', 'people'], ['the height of a bean plant', 'centimetres'],
    ['the weight of a growing puppy', 'kilograms'], ['the total snowfall of a storm', 'centimetres'], ['the depth of water in a lock as it fills', 'metres']
  ];
  const SHAPE_TIMES = [['hour', 'hours'], ['day', 'days'], ['week', 'weeks'], ['month', 'months']];
  const SHAPE_GAPS = [1, 2, 3, 5];
  // an S-curve that levels off: C ÷ (1 + (C ÷ a − 1) × e^(−k·j)) at the j-th count, from a start of a
  const SHAPE_S_CURVES = [[1, 64, 1.6], [2, 200, 1.5], [5, 400, 1.4], [1, 1000, 2], [3, 150, 1.3], [1, 32, 1.5]];
  const SHAPE_CUES = [
    [SHAPE_KINDS[2], /s[\s-]?curve|sigmoid|logistic|levels? off|flattens?|saturat|ceiling|runs out/],
    [SHAPE_KINDS[1], /power|polynomial|quadratic|parabol|squar|cub(?:e|ic)|t²|t\^2|t³|t\^3/],
    [SHAPE_KINDS[0], /exponential|geometric/]
  ];
  function shapeCheck(expected) { return function (u, raw) { return MP.readCues(raw, SHAPE_CUES) === expected; }; }
  function genShapeKind(rng) {
    for (let t = 0; t < 100; t++) {
      const which = MP.rangeInt(rng, 0, 2);
      const thing = MP.pick(rng, SHAPE_THINGS), when = MP.pick(rng, SHAPE_TIMES), gap = MP.pick(rng, SHAPE_GAPS);
      let readings, params, how;
      if (which === 0) {
        const r = MP.pick(rng, [2, 3, 4]), a = MP.pick(rng, [1, 2, 3, 5]);
        readings = [0, 1, 2, 3, 4].map(function (j) { return a * Math.pow(r, j); });
        params = { family: 0, a: a, r: r };
        how = '<p>Each count is ' + n('×' + fmt(r)) + ' the one before it: the same factor every ' + n(fmt(gap) + ' ' + when[gap === 1 ? 0 : 1]) +
          '. A rate proportional to the amount makes the doubling time constant, the defining property of exponential growth.</p>';
      } else if (which === 1) {
        const p = MP.pick(rng, [2, 3]), a = MP.pick(rng, [1, 2, 3]);
        readings = [1, 2, 3, 4, 5].map(function (k) { return a * Math.pow(k, p); });
        params = { family: 1, a: a, p: p };
        how = '<p>The count grows with the ' + (p === 2 ? 'square' : 'cube') + ' of the time: each doubling takes longer than the last. So it is not exponential, and it is straight only on log-log axes.</p>';
      } else {
        const sc = MP.pick(rng, SHAPE_S_CURVES), a = sc[0], C = sc[1], k = sc[2];
        readings = [1, 2, 3, 4, 5].map(function (j) { return Math.round(C / (1 + (C / a - 1) * Math.exp(-k * j))); });
        params = { family: 2, a: a, ceiling: C, k: k };
        how = '<p>Slow, then fast, then flat: the readings level off near ' + n(fmt(C)) + ' ' + thing[1] +
          ' because the room to grow runs out, which an exponential never does. “S-curve” describes only the shape; it does not by itself mean the logistic curve.</p>';
      }
      const turn = MP.rangeInt(rng, 0, 2);
      const shown = SHAPE_KINDS.slice(turn).concat(SHAPE_KINDS.slice(0, turn));
      const prompt = thing[0].charAt(0).toUpperCase() + thing[0].slice(1) + ' is measured every ' + n(fmt(gap) + ' ' + when[gap === 1 ? 0 : 1]) + '. Its five readings, in ' + thing[1] +
        ', were ' + n(readings.join(', ')) + '. Which family does it belong to? (' + shown.join(' — ') + ')';
      if (MP.standaloneNum(prompt, 0)) continue;
      return {
        kind: 'shape-kind', tag: 'name the curve correctly',
        params: params,
        outcomes: SHAPE_KINDS.slice(), outcome: SHAPE_KINDS[which],
        answer: 0, check: shapeCheck(SHAPE_KINDS[which]),
        prompt: prompt,
        solution: '<p><strong>' + SHAPE_KINDS[which] + '</strong>.</p>' + how
      };
    }
  }

  /* ---------- Practice 11 — Euler's method, step by step ---------- */
  const EULER_PAIRS = {
    grow: [[0.5, 2], [0.5, 3], [0.5, 4], [0.5, 5], [0.4, 2], [0.4, 3], [0.4, 4], [0.4, 5], [0.25, 2], [0.2, 2], [0.2, 3], [0.2, 4], [0.2, 5], [0.1, 2], [0.1, 3], [0.1, 4], [0.1, 5], [0.05, 2]],
    faster: [[0.25, 2], [0.25, 3], [0.25, 4], [0.25, 5], [0.2, 2], [0.2, 3], [0.2, 4], [0.2, 5], [0.1, 2], [0.1, 3], [0.1, 4], [0.1, 5], [0.05, 2], [0.05, 3], [0.05, 4], [0.05, 5]],
    ramp: [[0.5, 2], [0.5, 4], [0.5, 6], [0.25, 4], [0.25, 8], [0.25, 12], [0.2, 5], [0.2, 10], [0.1, 5], [0.1, 10], [0.4, 2], [0.4, 5]]
  };
  function genEulerStep(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['grow', 'faster', 'ramp']);
      const pair = MP.pick(rng, EULER_PAIRS[family]);
      const h = pair[0], count = pair[1], tEnd = Number((h * count).toPrecision(12));
      const hint = wantsHint(rng);
      let y = family === 'ramp' ? 0 : 1;
      const chain = [y];
      for (let i = 0; i < count; i++) { y = y + h * (family === 'ramp' ? h * i : (family === 'grow' ? y : 2 * y)); chain.push(y); }   // t = h·i at step i
      const answer = y;
      const exact = family === 'ramp' ? tEnd * tEnd / 2 : Math.exp((family === 'grow' ? 1 : 2) * tEnd);
      const rule = family === 'grow' ? 'dy/dt = y' : family === 'faster' ? 'dy/dt = 2y' : 'dy/dt = t';
      const exactRule = family === 'ramp' ? 'y = t² ÷ 2' : 'y = e^' + (family === 'grow' ? 't' : '(2t)');
      const prompt = 'A quantity ' + n('y') + ' (in grams) changes with ' + n('t') + ' (in seconds) so that ' + n(rule) + '. Starting from ' + n('y = ' + fmt(family === 'ramp' ? 0 : 1) + (family === 'ramp' ? ' grams' : ' gram')) +
        ' at ' + n('t = 0 s') + ', Euler’s method takes ' + NUM_WORD[count] + ' steps of size ' + n('h = ' + fmt(h) + ' s') + '. What estimate does it give for ' + n('y') + ' at ' +
        n('t = ' + fmt(tEnd) + ' s') + '?' + (hint ? ' (' + n('each step: y ← y + h × dy/dt') + ')' : '') + ' (Give it in grams.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      const chainText = chain.map(function (v) { return fmt(v, 6); }).join(' → ');
      const err = exact - answer;
      const by = family === 'ramp' ? 'Adding ' + n('h × t') + ' at every step misses the growing slope in between' : 'Each step multiplies ' + n('y') + ' by ' + n('1 + ' + fmt(family === 'grow' ? h : 2 * h)) +
        ', which falls short of multiplying by ' + n('e^' + (family === 'grow' ? '' : '(') + fmt(family === 'grow' ? h : 2 * h) + (family === 'grow' ? '' : ')'));
      const solution =
        '<p>Euler’s method follows the slope for one step, then re-reads it: ' + n('y ← y + h × dy/dt') + '. Step by step: ' + n(chainText) + ' grams.</p>' +
        '<p>The exact solution is ' + n(exactRule) + ', which gives ' + at(exact, 'grams') + ' at ' + n('t = ' + fmt(tEnd) + ' s') + '. Euler’s estimate is ' + n(fix(Math.abs(err)) + ' grams') +
        (err > 0 ? ' too low' : ' too high') + '. ' + by + '.</p>';
      return {
        kind: 'euler-step', tag: 'Euler’s method',
        params: { family: family, h: h, n: count, hint: hint }, prompt: prompt, answer: answer, unit: 'grams', solution: solution
      };
    }
  }

  /* ---------- Practice 12 — halving Euler's step halves its error ---------- */
  const HALVING_STEPS = [20, 25, 32, 40, 50, 64, 80, 100, 128, 160];
  const HALVING_UNITS = [['grams', 's', 's'], ['grams', 'min', 'min'], ['metres', 's', 's'], ['litres', 'h', 'h'], ['watts', 'min', 'min'], ['cells', 'day', 'days']];
  function genEulerHalving(rng) {
    for (let t = 0; t < 100; t++) {
      const count = MP.pick(rng, HALVING_STEPS);
      const U = MP.pick(rng, HALVING_UNITS);
      const unit = U[0], tOf = function (v) { return n('t = ' + fmt(v) + ' ' + (v === 1 ? U[1] : U[2])); };
      const est = Math.pow(1 + 1 / count, count), est2 = Math.pow(1 + 1 / (2 * count), 2 * count);
      const err = Math.E - est, err2 = Math.E - est2;
      const answer = err / 2;
      const off = 100 * (err2 / answer - 1);
      const prompt = 'Euler’s method approximates ' + n('y(1 ' + U[1] + ')') + ' for ' + n('dy/dt = y') + ' with ' + n('y = 1 ' + unit.replace(/s$/, '')) + ' at ' + tOf(0) + '. The exact value is ' +
        n('e = ' + fmt(Math.E, 6) + ' ' + unit) + '. With ' + n(words(count)) + ' equal steps the estimate is ' + at(est, unit) + '. Assuming the error is proportional to the step size, estimate the error with ' +
        n(words(2 * count)) + ' equal steps. (Give it in ' + unit + '.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      const solution =
        '<p>With ' + n(words(count)) + ' steps the error is ' + n(fmt(Math.E, 6) + ' − ' + fmt(est, 6)) + ', about ' + n(fmt(err, 4) + ' ' + unit) + '.</p>' +
        '<p>Euler’s method has step-size error proportional to the step: halving the step halves the error. So with ' + n(words(2 * count)) + ' steps expect about ' +
        n(fix(err) + ' ÷ 2') + ' ' + about(answer, unit) + '.</p>' +
        '<p>The actual error with ' + n(words(2 * count)) + ' steps is ' + about(err2, unit) + ', which is ' + pure(off, 3) + '% above the prediction, and the shortfall shrinks at every halving.</p>';
      return {
        kind: 'euler-halving', tag: 'Euler’s method', tol: 0.03 * answer,
        params: { n: count }, prompt: prompt, answer: answer, unit: unit, solution: solution
      };
    }
  }

  /* ---------- placement generators — different functions from practice ---------- */

  function p9Speed(rng) {
    for (let t = 0; t < 100; t++) {
      const speed = MP.pick(rng, [40, 45, 50, 60, 64, 72, 75, 80, 90, 96, 100, 120]);
      const hours = MP.pick(rng, [1.5, 2, 2.5, 3, 4, 5, 6, 8]);
      const answer = speed, dist = speed * hours;
      const prompt = 'A train covers ' + n(fmt(dist, 6) + ' km') + ' in ' + n(fmt(hours) + ' hours') + '. What is its average speed? (Give it in km/h.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p9-speed', params: { dist: dist, hours: hours }, prompt: prompt, answer: answer, unit: 'km/h',
        solution: '<p>Average speed = distance ÷ time = ' + n(fmt(dist, 6) + ' ÷ ' + fmt(hours)) + ' = ' + n(fmt(answer) + ' km/h') + '.</p>'
      };
    }
  }

  function p9Line(rng) {
    for (let t = 0; t < 100; t++) {
      const speed = MP.pick(rng, [5, 8, 10, 12, 15, 20, 24, 25, 30, 40, 45, 50, 60]);
      const t1 = MP.rangeInt(rng, 1, 6), t2 = t1 + MP.pick(rng, [2, 3, 4, 5, 6]);
      const d1 = MP.rangeInt(rng, 0, 20) * 10, d2 = d1 + speed * (t2 - t1);
      const answer = speed;
      const prompt = 'A runner’s distance from the start plots as a straight line against time: she is at ' + n(fmt(d1) + ' m') + ' after ' + n(fmt(t1) + ' s') + ' and at ' + n(fmt(d2) + ' m') +
        ' after ' + n(fmt(t2) + ' s') + '. What is her speed? (Give it in m/s.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p9-line', params: { speed: speed, t1: t1, t2: t2, d1: d1, d2: d2 }, prompt: prompt, answer: answer, unit: 'm/s',
        solution: '<p>On a straight-line graph the average rate over any interval equals the instantaneous rate at every instant. Speed = ' + n('(' + fmt(d2) + ' − ' + fmt(d1) + ') ÷ (' + fmt(t2) + ' − ' + fmt(t1) + ')') + ' = ' +
          n(fmt(d2 - d1) + ' ÷ ' + fmt(t2 - t1)) + ' = ' + n(fmt(answer) + ' m/s') + '.</p>'
      };
    }
  }

  function p9Deriv(rng) {
    for (let t = 0; t < 100; t++) {
      const power = MP.pick(rng, [2, 3]);
      const c = MP.pick(rng, [1, 2, 3, 4, 5, 0.5]);
      const x = MP.pick(rng, [1, 2, 3, 4, 5, 6, 10]);
      const answer = c * power * Math.pow(x, power - 1);
      const fn = 'y = ' + (c === 1 ? '' : fmt(c) + ' ') + 't' + (power === 2 ? '²' : '³');
      const prompt = 'A ball’s height is ' + n(fn) + ' metres after ' + n('t') + ' seconds. What is the slope of its graph at ' + n('t = ' + fmt(x) + ' s') + '? (Give it in m/s.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p9-deriv', params: { c: c, power: power, x: x }, prompt: prompt, answer: answer, unit: 'm/s',
        solution: '<p>Bring the power down and lower it by one: the slope is ' + n((c === 1 ? '' : fmt(c) + ' × ') + fmt(power) + ' t' + (power === 2 ? '' : '²')) + '. At ' + n('t = ' + fmt(x) + ' s') + ': ' +
          n(fmt(c) + ' × ' + fmt(power) + ' × ' + fmt(x) + (power === 2 ? '' : '²')) + ' = ' + n(fmt(answer, 6) + ' m/s') + '.</p>'
      };
    }
  }

  function p9Doubling(rng) {
    const T = MP.pick(rng, [4, 5, 7, 8, 10, 11, 14, 16, 20, 23, 25, 28, 35, 40, 50]);
    const U = MP.pick(rng, GROWTH_UNITS);
    const thing = MP.pick(rng, ['A population', 'A culture of bacteria', 'An investment', 'The number of infected cells in a plant']);
    const answer = Math.LN2 / T;
    const prompt = thing + ' grows continuously and doubles every ' + n(fmt(T) + ' ' + U[1]) + '. What is ' + n('k') + ' in ' + n('dP/dt = k P') + '? (Give it ' + U[0] + '.)';
    return {
      kind: 'p9-doubling', params: { T: T }, prompt: prompt, answer: answer, unit: U[0],
      solution: '<p>Doubling takes ' + n('T = ln 2 ÷ k') + ', so ' + n('k = ln 2 ÷ T') + ' = ' + n(LN2 + ' ÷ ' + fmt(T)) + ' ' + about(answer, U[0]) + '.</p>'
    };
  }

  function p9Euler(rng) {
    for (let t = 0; t < 100; t++) {
      const y0 = MP.pick(rng, [1, 2, 4, 5, 10]);
      const h = MP.pick(rng, [0.25, 0.5, 0.2, 0.1, 1]);
      const t0 = MP.pick(rng, [0, 1, 2]);
      const answer = y0 * (1 + h);
      const prompt = 'A quantity ' + n('y') + ' (in grams) changes with ' + n('t') + ' (in seconds) so that ' + n('dy/dt = y') + ', and ' + n('y = ' + fmt(y0) + (y0 === 1 ? ' gram' : ' grams')) + ' at ' +
        n('t = ' + fmt(t0) + ' s') + '. Euler’s method takes one step of size ' + n('h = ' + fmt(h) + ' s') + '. What estimate does it give for ' + n('y') + ' at ' +
        n('t = ' + fmt(t0 + h) + ' s') + '? (Give it in grams.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p9-euler', params: { y0: y0, h: h, t0: t0 }, prompt: prompt, answer: answer, unit: 'grams',
        solution: '<p>One Euler step follows the slope at the start: ' + n('y + h × y') + '. Here ' + n(fmt(y0) + ' + ' + fmt(h) + ' × ' + fmt(y0)) + ' = ' + n(fmt(answer, 6) + ' grams') + '.</p>'
      };
    }
  }

  /* ----- simulations (pure, deterministic where the checker replays them) ----- */
  const FALL_C = 4.9, BALL_B = 20;
  // s(t) = c t² + b t: slope of the secant over [x, x + h], and of the tangent at x
  function quadAt(c, b, t) { return c * t * t + b * t; }
  function secantSlope(c, b, x, h) { return (quadAt(c, b, x + h) - quadAt(c, b, x)) / h; }
  function tangentSlope(c, b, x) { return 2 * c * x + b; }
  // Difference quotients for y = e^t at t = 1, in real floating-point arithmetic
  function diffEstimate(method, h) {
    return method === 'forward' ? (Math.exp(1 + h) - Math.exp(1)) / h : (Math.exp(1 + h) - Math.exp(1 - h)) / (2 * h);
  }
  function diffError(method, h) { return Math.abs(diffEstimate(method, h) - Math.exp(1)); }
  const ERR_PER_DECADE = 20, ERR_DECADES = 16;
  function errorCurve(method) {
    const pts = [];
    for (let k = 0; k <= ERR_PER_DECADE * ERR_DECADES; k++) {
      const h = Math.pow(10, -ERR_DECADES + k / ERR_PER_DECADE);
      pts.push({ h: h, e: diffError(method, h) });
    }
    return pts;
  }
  // the smallest error on the curve
  function minError(method) {
    let best = Infinity;
    errorCurve(method).forEach(function (p) { if (p.e < best) best = p.e; });
    return best;
  }
  // the power of ten nearest the step with the smallest error
  function bestStep(method) {
    let best = { h: 1, e: Infinity };
    errorCurve(method).forEach(function (p) { if (p.e < best.e) best = p; });
    return Number('1e' + Math.round(Math.log10(best.h)));   // an exact power of ten
  }
  // Euler's method from (t0, y0): `count` steps of size h along dy/dt = slopeFn(t, y)
  function eulerSteps(slopeFn, t0, y0, h, count) {
    const pts = [{ t: t0, y: y0 }];
    let t = t0, y = y0;
    for (let i = 0; i < count; i++) { y = y + h * slopeFn(t, y); t = t0 + (i + 1) * h; pts.push({ t: t, y: y }); }
    return pts;
  }
  // Time for fn to double from its value at t0 (bisection); null if it never does before tMax
  function doubleTime(fn, t0, tMax) {
    const target = 2 * fn(t0);
    if (!(fn(tMax) >= target) || !(target > fn(t0))) return null;
    let lo = t0, hi = tMax;
    for (let i = 0; i < 80; i++) {
      const mid = 0.5 * (lo + hi);
      if (fn(mid) >= target) hi = mid; else lo = mid;
    }
    return hi - t0;
  }

  // data-calc functions for the page: every slope and error it prints is computed
  // the S-curve of the worked example, and the normal cumulative curve of module 08 placed beside it:
  // its middle where the logistic curve reaches half, its spread matched to the steepest climb
  function logiCells(t) { return 64 / (1 + 63 * Math.pow(2, -t)); }
  const NC = { mid: Math.log(63) / Math.LN2, sd: 4 / (Math.LN2 * Math.sqrt(2 * Math.PI)) };
  function ncCells(t) { return 64 * MP.normcdf((t - NC.mid) / NC.sd); }
  MP.defineCalc('logiCells', logiCells);            // logiCells(t): the logistic S-curve, 64 ÷ (1 + 63 × 2⁻ᵗ)
  MP.defineCalc('ncCells', ncCells);                // ncCells(t): 64 × Φ((t − t₀) ÷ σ), a normal cumulative curve that settles at the same 64 cells
  MP.defineCalc('secSlope', secantSlope);          // secSlope(c, b, x, h): slope of the chord of c·t² + b·t from x to x + h
  MP.defineCalc('tangentSlope', tangentSlope);    // tangentSlope(c, b, x): slope of the tangent at x
  MP.defineCalc('fwdError', function (h) { return diffError('forward', h); });
  MP.defineCalc('ctrError', function (h) { return diffError('central', h); });
  MP.defineCalc('fwdMinError', function () { return minError('forward'); });
  MP.defineCalc('ctrMinError', function () { return minError('central'); });
  MP.defineCalc('fwdBestStep', function () { return bestStep('forward'); });
  MP.defineCalc('ctrBestStep', function () { return bestStep('central'); });

  MP.register('09', {
    title: 'Rates of change',
    placement: true,
    placementGens: [p9Speed, p9Line, p9Deriv, p9Doubling, p9Euler],
    exercises: [
      { id: 'rate-average', gen: genRateAverage },
      { id: 'rate-instant', gen: genRateInstant },
      { id: 'rate-secant', gen: genRateSecant },
      { id: 'rate-meaning', gen: genRateMeaning },
      { id: 'num-difference', gen: genNumDifference },
      { id: 'num-error-scaling', gen: genNumErrorScaling },
      { id: 'num-roundoff', gen: genNumRoundoff },
      { id: 'exp-doubling', gen: genExpDoubling },
      { id: 'exp-rule70', gen: genExpRule70 },
      { id: 'shape-kind', gen: genShapeKind },
      { id: 'euler-step', gen: genEulerStep },
      { id: 'euler-halving', gen: genEulerHalving }
    ],
    sim: {
      secant: secantSlope, tangent: tangentSlope, diffError: diffError, errorCurve: errorCurve, bestStep: bestStep, minError: minError,
      euler: eulerSteps, doubleTime: doubleTime
    }
  });

  /* ============================================================
     INTERACTIVE — browser only: the tangent explorer
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['09'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '09' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1301,
      pass: 4,
      next: '10'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 901,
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
    // a plot title, in the band above the plot (no label is ever drawn over the data):
    // the longest of the given wordings that fits the width of the plot
    function head(P, options) {
      const ctx = P.ctx, room = P.W - P.m.l - P.m.r - 16;
      ctx.font = '11px ' + UI_FONT;
      let text = options[options.length - 1];
      for (let k = 0; k < options.length; k++) {
        if (ctx.measureText(options[k]).width <= room) { text = options[k]; break; }
      }
      tag(P, text, P.m.l + 8, 10, { size: 11, color: SOFT, mono: false });
    }
    const el = function (id) { return document.getElementById(id); };
    const log10 = function (v) { return Math.log(v) / Math.LN10; };
    // "10⁻⁵" for a log axis; 10⁰ prints as 1
    const pow10 = function (e) { return e === 0 ? '1' : '10' + sup(String(e).replace('-', '\u2212')); };
    // paint inside the frame only: a tangent or a secant may leave the plot vertically
    function clipped(P, paint) {
      const ctx = P.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(P.m.l, P.m.t, P.W - P.m.l - P.m.r, P.H - P.m.t - P.m.b);
      ctx.clip();
      paint();
      ctx.restore();
    }

    const draw = {};
    let activeTab = 'secant';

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

    /* ----- Panel 1: the secant turns into the tangent as the interval shrinks ----- */
    const SEC_HS = [2, 1.5, 1, 0.75, 0.5, 0.3, 0.2, 0.1, 0.05, 0.02, 0.01];
    // s(t) = c·t² + b·t for each curve: a stone falling from rest, a ball thrown upward
    const CURVES = {
      stone: { what: 'distance fallen', c: FALL_C, b: 0, tMax: 6, xMin: 0.5, xMax: 4, x0: 2, yMin: -8, yMax: 195, f: function (t) { return FALL_C * t * t; } },
      ball: { what: 'height', c: -FALL_C, b: BALL_B, tMax: 4.1, xMin: 0.5, xMax: 1.5, x0: 1, yMin: -2, yMax: 24, f: function (t) { return BALL_B * t - FALL_C * t * t; } }
    };
    const sec = { curve: 'stone', x: 2, hi: 0 };
    function secRead() {
      const C = CURVES[sec.curve], h = SEC_HS[sec.hi];
      const avg = sim.secant(C.c, C.b, sec.x, h), inst = sim.tangent(C.c, C.b, sec.x);
      el('lab-sec-t-val').textContent = MP.fmt(sec.x) + ' s';
      el('lab-sec-h-val').textContent = MP.fmt(h) + ' s';
      el('lab-sec-avg').textContent = MP.fmt(avg, 4);
      el('lab-sec-inst').textContent = MP.fmt(inst, 4);
      el('lab-sec-gap').textContent = MP.fmt(avg - inst, 4);
    }
    draw.secant = function () {
      const C = CURVES[sec.curve];
      const x = sec.x, h = SEC_HS[sec.hi], u = x + h;
      const yx = C.f(x), yu = C.f(u);
      const inst = sim.tangent(C.c, C.b, x), avg = sim.secant(C.c, C.b, x, h);

      const P = MPUI.plot.frame(el('lab-secant'), { height: 330, margin: { l: 56, r: 16, t: 50, b: 34 } });
      P.setDomain(0, C.tMax, C.yMin, C.yMax);
      P.clear();
      P.grid();
      const curve = [];
      for (let k = 0; k <= 180; k++) { const t = (C.tMax * k) / 180; curve.push({ x: t, y: C.f(t) }); }
      // the interval the average is taken over, as a band
      P.ctx.save();
      P.ctx.globalAlpha = 0.09;
      P.ctx.fillStyle = ACCENT;
      P.ctx.fillRect(P.sx(x), P.m.t, P.sx(u) - P.sx(x), P.H - P.m.t - P.m.b);
      P.ctx.restore();
      clipped(P, function () {
        P.line(curve, { color: SOFT, width: 2 });
        P.line([{ x: 0, y: yx - avg * x }, { x: C.tMax, y: yx + avg * (C.tMax - x) }], { color: INK, width: 1.6, dash: [6, 4] });
        P.line([{ x: 0, y: yx - inst * x }, { x: C.tMax, y: yx + inst * (C.tMax - x) }], { color: ACCENT, width: 2.2 });
      });
      P.dot(x, yx, { r: 5, color: ACCENT, ring: true });
      P.dot(u, yu, { r: 4.5, color: INK, ring: true });
      head(P, [C.what + ' in metres against time in seconds; drag to move the point', C.what + ' against time in seconds; drag the point', C.what + ' against time']);
      tag(P, 'tangent at t = ' + MP.fmt(x) + ' s', P.m.l + 8, P.m.t - 23, { size: 10, color: ACCENT, mono: false });
      tag(P, 'secant over ' + MP.fmt(h) + ' s', P.m.l + 8, P.m.t - 9, { size: 10, color: INK, mono: false });
      P.aria('Graph of ' + C.what + ' against time with the secant line through the points at ' + MP.fmt(x) + ' seconds and ' + MP.fmt(u) +
        ' seconds (slope ' + MP.fmt(avg, 4) + ' metres per second) and the tangent at ' + MP.fmt(x) + ' seconds (slope ' + MP.fmt(inst, 4) + ' metres per second).');

      // the same slopes against the interval they are taken over: the dots close on the tangent
      const Q = MPUI.plot.frame(el('lab-trace'), { height: 232, margin: { l: 56, r: 16, t: 30, b: 34 } });
      const slopes = SEC_HS.map(function (hh) { return sim.secant(C.c, C.b, x, hh); });
      let lo = inst, hi = inst;
      slopes.forEach(function (s) { lo = Math.min(lo, s); hi = Math.max(hi, s); });
      const pad = Math.max(1, 0.12 * (hi - lo));
      Q.setDomain(0, 2.1, lo - pad, hi + pad);
      Q.clear();
      Q.grid();
      Q.line([{ x: 0, y: inst }, { x: 2.1, y: inst }], { color: ACCENT, width: 1.6, dash: [6, 4] });
      Q.line(SEC_HS.map(function (hh, k) { return { x: hh, y: slopes[k] }; }), { color: SOFT, width: 1.2 });
      SEC_HS.forEach(function (hh, k) { Q.dot(hh, slopes[k], { r: k === sec.hi ? 5 : 3.2, color: k === sec.hi ? INK : SOFT, ring: true }); });
      head(Q, ['slope of each secant (dots, m/s) against its interval h in seconds', 'slope of each secant (dots, m/s) against h in seconds', 'secant slope (m/s) against h']);
      tag(Q, 'tangent ' + MP.fmt(inst, 4) + ' m/s', Q.sx(0.36), Q.sy(inst) - 10, { size: 10, color: ACCENT, mono: false });
      Q.aria('Slopes of secants over intervals from ' + MP.fmt(SEC_HS[0]) + ' down to ' + MP.fmt(SEC_HS[SEC_HS.length - 1]) +
        ' seconds, approaching the tangent slope ' + MP.fmt(inst, 4) + ' metres per second.');
    };
    (function () {
      const canvas = el('lab-secant');
      canvas.classList.add('drag-x');
      let dragging = false, before = 0;                     // `before`: the instant as it was, for a touch that turns out to be a scroll
      function move(ev) {
        const P = canvas.__plotRef;
        if (!P) return;
        const rect = canvas.getBoundingClientRect();
        const C = CURVES[sec.curve];
        show(Math.round(MP.clamp(P.ux(ev.clientX - rect.left), C.xMin, C.xMax) * 10) / 10);
      }
      function show(x) {
        sec.x = x;
        el('lab-sec-t').value = String(sec.x);
        draw.secant();
        secRead();
      }
      canvas.addEventListener('pointerdown', function (ev) { dragging = true; before = sec.x; canvas.setPointerCapture(ev.pointerId); move(ev); });
      canvas.addEventListener('pointermove', function (ev) { if (dragging) move(ev); });
      canvas.addEventListener('pointerup', function () { dragging = false; });
      canvas.addEventListener('pointercancel', function () { if (dragging) { dragging = false; show(before); } });
    })();
    document.querySelectorAll('[data-curve]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        sec.curve = btn.getAttribute('data-curve');
        document.querySelectorAll('[data-curve]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        const C = CURVES[sec.curve];
        sec.x = C.x0;
        sec.hi = 0;
        el('lab-sec-t').min = String(C.xMin);
        el('lab-sec-t').max = String(C.xMax);
        el('lab-sec-t').value = String(C.x0);
        el('lab-sec-h').value = '0';
        draw.secant();
        secRead();
      });
    });
    el('lab-sec-t').addEventListener('input', function () {
      sec.x = Number(el('lab-sec-t').value);
      draw.secant();
      secRead();
    });
    el('lab-sec-h').addEventListener('input', function () {
      sec.hi = Number(el('lab-sec-h').value);
      draw.secant();
      secRead();
    });

    /* ----- Panel 2: error of a numerical derivative against the step, on log-log axes ----- */
    const err = { k: 44 };            // quarter-decades from 10⁰ down to 10⁻¹⁶: 10⁻¹⁶ × 10^(k/4)
    function errH() { return Math.pow(10, -16 + err.k / 4); }
    // a readout in plain decimals while they stay readable, in powers of ten below
    const readout = function (x, digits) { return Math.abs(x) >= 1e-3 ? MP.fmt(x, digits) : MP.sci(x, digits); };
    function errRead() {
      const h = errH();
      el('lab-err-h-val').textContent = readout(h, 2) + ' hours';
      el('lab-err-fwd').textContent = readout(sim.diffError('forward', h), 3);
      el('lab-err-ctr').textContent = readout(sim.diffError('central', h), 3);
    }
    draw.err = function () {
      const E = MPUI.plot.frame(el('lab-err'), { height: 342, margin: { l: 60, r: 18, t: 30, b: 40 } });
      const fwd = sim.errorCurve('forward'), ctr = sim.errorCurve('central');
      const pt = function (p) { return { x: log10(p.h), y: log10(p.e) }; };
      E.setDomain(-16.4, 0.4, -17.6, 2.2);
      E.clear();
      E.grid({ xTicks: [-16, -12, -8, -4, 0], yTicks: [-16, -12, -8, -4, 0], xLabels: false, yLabels: false });
      [-16, -12, -8, -4, 0].forEach(function (e) {
        E.label(pow10(e), E.sx(e), E.H - E.m.b + 12, { align: 'center', size: 10, color: FAINT });
        E.label(pow10(e), E.m.l - 8, E.sy(e), { align: 'right', size: 10, color: FAINT });
      });
      clipped(E, function () {
        E.line(fwd.map(pt), { color: INK, width: 1.8 });
        E.line(ctr.map(pt), { color: ACCENT, width: 2 });
        E.line([{ x: log10(errH()), y: -17.6 }, { x: log10(errH()), y: 2.2 }], { color: FAINT, width: 1, dash: [2, 4] });
      });
      E.dot(log10(errH()), log10(sim.diffError('forward', errH())), { r: 4.5, color: INK, ring: true });
      E.dot(log10(errH()), log10(sim.diffError('central', errH())), { r: 4.5, color: ACCENT, ring: true });
      head(E, ['error of the slope (grams per hour) against step h (hours), log-log', 'slope error (grams per hour) against step h (hours), log-log', 'slope error (grams per hour) against h']);
      tag(E, 'forward difference ∝ h', E.W - E.m.r - 8, E.H - E.m.b - 26, { align: 'right', size: 10, color: INK, mono: false });
      tag(E, 'central difference ∝ h²', E.W - E.m.r - 8, E.H - E.m.b - 12, { align: 'right', size: 10, color: ACCENT, mono: false });
      E.aria('Log-log plot of the error of forward and central difference estimates of a derivative against the step size from 10 to the power minus 16 to 1. ' +
        'Both fall in straight lines, the central one twice as steep, reach a smallest error near steps of ' + MP.sci(sim.bestStep('forward'), 0) + ' and ' + MP.sci(sim.bestStep('central'), 0) +
        ' hours, then rise again as round-off takes over.');
      el('lab-err-best-fwd').textContent = MP.sci(sim.bestStep('forward'), 2);
      el('lab-err-best-ctr').textContent = MP.sci(sim.bestStep('central'), 2);
    };
    el('lab-err-h').addEventListener('input', function () {
      err.k = Number(el('lab-err-h').value);
      draw.err();
      errRead();
    });

    /* ----- Panel 3: Euler's method on dy/dt = y against the exact curve ----- */
    const EUL_STEPS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
    const eul = { i: 2 };             // 4 steps: the chords are visibly straight and short of the curve
    function eulerRatio(n) {
      const at = function (k) { return Math.abs(Math.exp(1) - sim.euler(function (t, y) { return y; }, 0, 1, 1 / k, k)[k].y); };
      return at(n) / at(2 * n);
    }
    function eulRead() {
      const n = EUL_STEPS[eul.i], h = 1 / n;
      const est = sim.euler(function (t, y) { return y; }, 0, 1, h, n)[n].y;
      el('lab-euler-n-val').textContent = MP.fmt(n);
      el('lab-euler-n-unit').textContent = n === 1 ? 'step' : 'steps';
      el('lab-euler-step').textContent = MP.fmt(h, 4);
      el('lab-euler-est').textContent = MP.fmt(est, 6);
      el('lab-euler-exact').textContent = MP.fmt(Math.exp(1), 6);
      el('lab-euler-err').textContent = MP.fmt(Math.abs(Math.exp(1) - est), 4);
      el('lab-euler-ratio').textContent = MP.fmt(eulerRatio(n), 4);
      el('lab-euler-halve').disabled = eul.i >= EUL_STEPS.length - 1;
      el('lab-euler-double').disabled = eul.i <= 0;
    }
    draw.euler = function () {
      const n = EUL_STEPS[eul.i], h = 1 / n;
      const U = MPUI.plot.frame(el('lab-euler'), { height: 312, margin: { l: 56, r: 16, t: 30, b: 34 } });
      const exact = [];
      for (let k = 0; k <= 100; k++) { const t = k / 100; exact.push({ x: t, y: Math.exp(t) }); }
      const steps = sim.euler(function (t, y) { return y; }, 0, 1, h, n);
      U.setDomain(0, 1.05, 0.8, 3);
      U.clear();
      // a narrow plot cannot hold eleven tick labels
      U.grid(U.W - U.m.l - U.m.r < 260 ? { xTicks: [0, 0.25, 0.5, 0.75, 1] } : undefined);
      clipped(U, function () {
        // the steps come back keyed {t, y}: the plot layer draws {x, y}
        U.line(steps.map(function (p) { return { x: p.t, y: p.y }; }), { color: INK, width: 2.2 });
        U.line(exact, { color: ACCENT, width: 2, dash: [6, 4] });
      });
      if (n <= 20) steps.forEach(function (p) { U.dot(p.t, p.y, { r: 3.5, color: INK, ring: true }); });
      U.dot(1, Math.exp(1), { r: 4.5, color: ACCENT, ring: true });
      U.dot(1, steps[n].y, { r: 4.5, color: INK, ring: true });
      head(U, ['y in grams against t in hours, dy/dt = y from y = 1 gram', 'y in grams against t in hours, dy/dt = y', 'y (grams) against t (hours)']);
      tag(U, 'exact curve', U.W - U.m.r - 8, U.H - U.m.b - 26, { align: 'right', size: 10, color: ACCENT, mono: false });
      tag(U, 'Euler, ' + n + (n === 1 ? ' step' : ' steps'), U.W - U.m.r - 8, U.H - U.m.b - 12, { align: 'right', size: 10, color: INK, mono: false });
      U.aria('Euler\u2019s method for dy by dt equals y with ' + n + ' steps against the exact curve: estimate ' + MP.fmt(steps[n].y, 6) +
        ' grams at 1 hour, exact value ' + MP.fmt(Math.exp(1), 6) + ' grams.');
    };
    function eulSet(i) {
      eul.i = MP.clamp(i, 0, EUL_STEPS.length - 1);
      el('lab-euler-n').value = String(eul.i);
      draw.euler();
      eulRead();
    }
    el('lab-euler-n').addEventListener('input', function () { eulSet(Number(el('lab-euler-n').value)); });
    el('lab-euler-halve').addEventListener('click', function () { eulSet(eul.i + 1); });
    el('lab-euler-double').addEventListener('click', function () { eulSet(eul.i - 1); });

    /* ----- Panel 4: which rises are exponential? Time to double, from where you stand ----- */
    // cells against days: a culture that doubles every half day (4^t); a quantity growing as the
    // square of time; an S-curve that levels off at 64 cells
    const SHAPE_FNS = {
      doubling: function (t) { return Math.pow(4, t); },
      square: function (t) { return t * t; },
      scurve: function (t) { return 64 / (1 + 63 * Math.pow(2, -t)); },
      normal: ncCells
    };
    const SHAPE_T_MAX = 6;
    const shape = { t0: 1 };
    function shapeRead() {
      const t0 = shape.t0;
      el('lab-shape-t-val').textContent = MP.fmt(t0) + (t0 === 1 ? ' day' : ' days');
      const set = function (id, unitId, kind) {
        const T = sim.doubleTime(SHAPE_FNS[kind], t0, 500);
        if (T === null) {
          el(id).textContent = 'never';
          el(unitId).style.display = 'none';
        } else {
          el(id).textContent = MP.fmt(T, 4);
          el(unitId).style.display = '';
        }
      };
      set('lab-shape-dbl', 'lab-shape-dbl-unit', 'doubling');
      set('lab-shape-sq', 'lab-shape-sq-unit', 'square');
      set('lab-shape-sc', 'lab-shape-sc-unit', 'scurve');
      set('lab-shape-nc', 'lab-shape-nc-unit', 'normal');
    }
    draw.shapes = function () {
      const S = MPUI.plot.frame(el('lab-shapes'), { height: 332, margin: { l: 56, r: 18, t: 30, b: 40 } });
      const T = SHAPE_T_MAX;
      const line = function (fn, from) {
        const pts = [];
        for (let k = 0; k <= 160; k++) { const t = from + ((T - from) * k) / 160; pts.push({ x: t, y: log10(fn(t)) }); }
        return pts;
      };
      S.setDomain(0, T, -1.35, 3.9);       // the strip under the zero line belongs to the legend
      S.clear();
      S.grid({ xTicks: [0, 1, 2, 3, 4, 5, 6], yTicks: [0, 1, 2, 3], yLabels: false });
      // the vertical scale is a power of ten: label it in cells, not in bare exponents
      ['1', '10', '100', '1000'].forEach(function (cells, k) { S.label(cells, S.m.l - 8, S.sy(k), { align: 'right', size: 10, color: FAINT }); });
      clipped(S, function () {
        S.line(line(SHAPE_FNS.square, 1), { color: INK, width: 1.8 });
        S.line(line(SHAPE_FNS.doubling, 0), { color: ACCENT, width: 2.2 });
        S.line(line(SHAPE_FNS.scurve, 0), { color: SOFT, width: 2 });
        S.line(line(SHAPE_FNS.normal, 0), { color: SOFT, width: 2, dash: [2, 3] });
        S.line([{ x: shape.t0, y: -1.35 }, { x: shape.t0, y: 3.9 }], { color: FAINT, width: 1, dash: [2, 4] });
      });
      [['doubling', ACCENT], ['square', INK], ['scurve', SOFT], ['normal', SOFT]].forEach(function (pair) {
        S.dot(shape.t0, log10(SHAPE_FNS[pair[0]](shape.t0)), { r: 4.5, color: pair[1], ring: true });
      });
      head(S, ['cells (log scale) against days']);
      tag(S, 'doubling every half day: 4^t', S.W - S.m.r - 8, S.H - S.m.b - 58, { align: 'right', size: 10, color: ACCENT, mono: false });
      tag(S, 'square of time: t²', S.W - S.m.r - 8, S.H - S.m.b - 44, { align: 'right', size: 10, color: INK, mono: false });
      tag(S, 'S-curve: 64 ÷ (1 + 63 × 2⁻ᵗ)', S.W - S.m.r - 8, S.H - S.m.b - 30, { align: 'right', size: 10, color: SOFT, mono: false });
      tag(S, 'normal cumulative curve', S.W - S.m.r - 8, S.H - S.m.b - 16, { align: 'right', size: 10, color: SOFT, mono: false });
      S.aria('Four rising curves on a log vertical scale from 1 to 4096 cells over 6 days: a culture, 4^t, that doubles every half day is a straight line, the square of time bends downward, and an S-curve and a normal cumulative curve level off at 64 cells');
    };
    el('lab-shape-t').addEventListener('input', function () {
      shape.t0 = Number(el('lab-shape-t').value);
      draw.shapes();
      shapeRead();
    });

    /* ----- arrive with every panel populated ----- */
    el('lab-err-best-fwd').textContent = MP.sci(sim.bestStep('forward'), 2);
    el('lab-err-best-ctr').textContent = MP.sci(sim.bestStep('central'), 2);
    draw.secant();
    secRead();
    draw.err();
    errRead();
    draw.euler();
    eulRead();
    draw.shapes();
    shapeRead();

    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
