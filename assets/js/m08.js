/* ============================================================
   Remath Lab module 08 — Normal & heavy-tailed distributions.
   Pure part (generators, answers, solutions, simulations) is
   defined for every environment; the headless checker runs it
   without DOM and recomputes every answer through its own
   implementations (a second normal CDF, exact Pareto formulas,
   its own seeded simulations). The interactive wiring below the
   guard is browser-only: the distribution explorer.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  const DEC = ' (Give a decimal or a fraction.)';
  const PCT = ' (Give it as a percentage.)';
  // The rule's name. Its three numbers are never typed as facts here or on
  // the page: wherever they matter they are computed from the normal curve.
  const RULE = 'the 68\u201395\u201399.7 rule';
  const NUM_WORD = ['', 'one', 'two', 'three'];
  function sdWord(k) { return k === 1 ? 'standard deviation' : 'standard deviations'; }

  // Proportions in (0, 1) from the standard normal curve
  const withinShare = function (k) { return MP.normcdf(k) - MP.normcdf(-k); };
  const beyondShare = function (k) { return 1 - MP.normcdf(k); };
  const pctOf = function (p, digits) { return n(MP.fmt(100 * p, digits) + '%'); };
  // The three rounded percentages the rule uses (68, 95, 99.7), derived from the curve
  function rulePct(k) {
    const p = 100 * withinShare(k);
    return k === 3 ? Math.round(p * 10) / 10 : Math.round(p);
  }
  // A value in a solution: exact when its decimal fits within 6 decimal places,
  // otherwise 3 sig digits below 1 (keeping total decimal places ≤ 6) and 6 at ≥ 1.
  function fitsSix(v) {
    if (!MP.terminatingShort(v)) return false;
    const s = MP.fmt(v);
    const dot = s.indexOf('.');
    return dot < 0 || s.length - dot - 1 <= 6;
  }
  function valueText(v) {
    return fitsSix(v) ? n(MP.fmt(v)) : n('≈ ' + MP.fmt(v, Math.abs(v) < 1 ? 3 : 6));
  }
  function eqValue(v) { return (fitsSix(v) ? ' = ' : ' ') + valueText(v); }
  // the same after an expression: "= 0.5", but "≈ 0.0956" rather than "= ≈ 0.0956"
  function eqProb(v) { return (fitsSix(v) ? ' = ' : ' ') + showProb(v); }
  function showProb(v) { return fitsSix(v) ? n(MP.fmt(v)) : n('≈ ' + MP.fmt(Number(v.toPrecision(3)))); }
  function showPct(p) {
    const pct = 100 * p;
    return MP.terminatingShort(pct) ? n(MP.fmt(pct) + '%') : n(MP.fmt(pct, 4) + '%');
  }

  /* ---------- formula hints ---------- */
  // A prompt that states the rule its question tests turns the exercise into
  // a plug-in, so the hint is a seeded coin flip: about half the prompts
  // carry it, the rest leave the formula to the solution, which always
  // shows it. The checker holds both halves to that (rule FH).
  function wantsHint(rng) { return rng() < 0.5; }

  /* ---------- the Pareto convention, stated in every Pareto problem ---------- */
  // P(X > x) ∝ x^−α above the minimum x_m, i.e. P(X > x) = (x_m/x)^α. With it:
  // mean = αx_m/(α − 1) for α > 1 and ∞ otherwise; the variance is finite
  // for α > 2 only.
  function paretoSetup(alpha, xm) {
    return 'A quantity has a Pareto tail: ' + n('P(X &gt; x) ∝ x<sup>−α</sup>') + ' above its minimum ' + n('x<sub>m</sub> = ' + MP.fmt(xm)) +
      ', with exponent ' + n('α = ' + MP.fmt(alpha)) + '. ';
  }

  /* ---------- approximately normal quantities ---------- */
  // Every sd is at most mean / 4 so even 3 standard deviations below the mean stays positive.
  const NORMAL_THINGS = [
    { what: 'heights of plants of one variety', one: 'cm', unit: 'cm', means: [40, 60, 80, 120, 150, 180], sds: [3, 4, 5, 6, 8, 10, 12, 15] },
    { what: 'weights of cereal boxes', one: 'gram', unit: 'grams', means: [300, 400, 500, 600, 750], sds: [4, 5, 8, 10, 12, 20, 25] },
    { what: 'times one task takes', one: 'minute', unit: 'minutes', means: [12, 15, 20, 24, 30, 45, 60], sds: [1, 1.5, 2, 2.5, 3, 4, 5] },
    { what: 'daily delivery counts at a depot', one: 'package', unit: 'packages', means: [120, 150, 200, 240, 300, 480, 600, 900], sds: [8, 10, 12, 15, 20, 24, 30, 40] },
    { what: 'scores on a standardised test', one: 'point', unit: 'points', means: [60, 70, 75, 80, 90, 100, 110, 120, 150], sds: [4, 5, 6, 8, 10, 12, 15] },
    { what: 'diameters of machined bolts', one: 'mm', unit: 'mm', means: [4, 5, 6, 8, 10, 12, 20, 30], sds: [0.05, 0.1, 0.2, 0.25, 0.5] },
    { what: 'battery lives', one: 'hour', unit: 'hours', means: [40, 50, 60, 80, 100, 120, 200, 400], sds: [2, 4, 5, 8, 10, 12, 15] },
    { what: 'monthly rainfall totals', one: 'mm', unit: 'mm', means: [40, 50, 60, 80, 100, 120], sds: [4, 5, 6, 8, 10, 12] },
    { what: 'heights of the adults in a town', one: 'cm', unit: 'cm', means: [160, 168, 170, 172, 175, 178, 180], sds: [6, 7, 8, 9, 10] },
    { what: 'commute times along a bus route', one: 'minute', unit: 'minutes', means: [24, 30, 36, 40, 45, 50, 60], sds: [2, 3, 4, 5, 6] }
  ];
  function unitFor(t, v) { return Math.abs(v) === 1 ? (t.one || t.unit) : t.unit; }
  function normalThing(rng) {
    const t = MP.pick(rng, NORMAL_THINGS);
    const mean = MP.pick(rng, t.means);
    const ok = t.sds.filter(function (s) { return 4 * s <= mean; });
    const sd = MP.pick(rng, ok.length ? ok : [t.sds[0]]);
    return { what: t.what, one: t.one, unit: t.unit, mean: mean, sd: sd };
  }
  function normalSetup(th) {
    return 'The ' + th.what + ' are approximately normal, with mean ' + n('μ = ' + MP.fmt(th.mean)) + ' ' + unitFor(th, th.mean) +
      ' and standard deviation ' + n('σ = ' + MP.fmt(th.sd)) + ' ' + unitFor(th, th.sd) + '. ';
  }

  /* Practice 1 — how many standard deviations: the z-score */
  const Z_VALUES = [[1, 1], [2, 1], [3, 1], [-1, 1], [-2, 1], [-3, 1], [1, 2], [-1, 2], [3, 2], [-3, 2], [5, 2], [-5, 2],
    [1, 3], [-1, 3], [2, 3], [-2, 3], [4, 3], [-4, 3], [1, 4], [-1, 4], [3, 4], [-3, 4], [5, 4], [-5, 4], [7, 4], [-7, 4]];
  function genDistZscore(rng) {
    for (let t = 0; t < 200; t++) {
      const th = normalThing(rng);
      const z = MP.pick(rng, Z_VALUES);
      const x = th.mean + z[0] * th.sd / z[1];
      if (x <= 0 || Math.abs(x * 100 - Math.round(x * 100)) > 1e-6) continue;
      const answer = z[0] / z[1];
      const k = Math.abs(answer);
      const prompt = normalSetup(th) + 'What is the z-score of a value of ' + n(MP.fmt(x)) + ' ' + unitFor(th, x) +
        ' (its signed distance from the mean, in standard deviations, negative when below the mean)?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'dist-zscore', tag: 'the bell',
        params: { mean: th.mean, sd: th.sd, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Count in standard deviations: z = ' + n('(' + MP.fmt(x) + ' − ' + MP.fmt(th.mean) + ') ÷ ' + MP.fmt(th.sd)) + ' = ' + n(MP.ratioText(z[0], z[1])) + '.</p>' +
          (Number.isInteger(k) && k <= 3
            ? '<p>The shape is normal, so ' + RULE + ' applies: ' + pctOf(withinShare(k), 4) + ' of values lie within ' + NUM_WORD[k] + ' ' + sdWord(k) +
              ' of the mean, and only ' + pctOf(beyondShare(k), 3) + ' lie further out on the same side.</p>'
            : '')
      };
    }
  }

  /* Practice 2 — the shares of a normal quantity, from the curve itself */
  const EMPIRICAL = {
    within: function (k) { return { q: 'lie within ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' of the mean', share: withinShare }; },
    outside: function (k) { return { q: 'lie more than ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' away from the mean', share: function (j) { return 1 - withinShare(j); } }; },
    above: function (k) { return { q: 'lie more than ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' above the mean', share: beyondShare }; },
    below: function (k) { return { q: 'lie more than ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' below the mean', share: beyondShare }; },
    between: function (k) { return { q: 'lie between the mean and ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' above it', share: function (j) { return 0.5 * withinShare(j); } }; }
  };
  function genDistEmpirical(rng) {
    for (let t = 0; t < 100; t++) {
      const th = normalThing(rng);
      const variant = MP.pick(rng, Object.keys(EMPIRICAL));
      const k = MP.rangeInt(rng, 1, 3);
      const ask = EMPIRICAL[variant](k);
      const answer = ask.share(k);
      const hint = wantsHint(rng);
      const prompt = normalSetup(th) + 'About what percentage of values ' + ask.q + '?' +
        (variant === 'within'
          ? (hint ? ' (Give it as a percentage. ' + RULE + ' is close enough, or use the normal curve.)' : ' (Give it as a percentage.)')
          : (hint
            ? ' (Give it as a percentage, from the normal curve itself. The answer box accepts expressions such as ' + n('1 − normcdf(1.5)') + '.)'
            : ' (Give it as a percentage, from the normal curve itself.)'));
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      const w = withinShare(k);
      const rest = {
        within: 'So ' + pctOf(1 - w, 4) + ' lie outside that band.',
        outside: 'Subtracting from ' + n('1') + ' gives ' + showProb(answer) + ', or ' + showPct(answer) + '.',
        above: 'That is the upper half of the ' + pctOf(1 - w, 4) + ' outside the band of ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ': ' + showProb(answer) + ', or ' + showPct(answer) + '.',
        below: 'By symmetry, the lower tail matches the upper half of the ' + pctOf(1 - w, 4) + ' outside the band: ' + showProb(answer) + ', or ' + showPct(answer) + '.',
        between: 'Half of the symmetric band lies above the mean: ' + n(MP.fmt(w, 4) + ' ÷ 2') + ' ' + showProb(answer) + ', or ' + showPct(answer) + '.'
      };
      return {
        kind: 'dist-empirical', tag: 'the bell', prob: true, percent: true,
        params: { k: k, variant: variant, hint: hint },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>The shape is normal, so the normal curve gives the share. Within ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' of the mean lie ' +
          n('normcdf(' + MP.fmt(k) + ') − normcdf(−' + MP.fmt(k) + ')') + ' = ' + n(MP.fmt(w, 4)) + ' (' + pctOf(w, 4) + ').</p>' +
          '<p>' + rest[variant] + (variant === 'within' ? ' The share is ' + showProb(answer) + ', or ' + showPct(answer) + '.' : '') + '</p>' +
          '<p>' + RULE + ' rounds these normal shares to ' + n(MP.fmt(rulePct(1)) + '%') + ', ' + n(MP.fmt(rulePct(2)) + '%') + ' and ' + n(MP.fmt(rulePct(3)) + '%') +
          '. These figures describe the normal curve only.</p>'
      };
    }
  }

  /* Practice 3 — cut-off values of a normal quantity */
  const EXACT_PERCENTILES = [0.2, 0.25, 0.3, 0.4, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99];
  function genDistPercentile(rng) {
    for (let t = 0; t < 200; t++) {
      const th = normalThing(rng);
      const family = rng() < 0.55 ? 'rule' : 'exact';
      let k = 0, p = 0, above = true, answer, ask, hint;
      if (family === 'rule') {
        k = MP.rangeInt(rng, 1, 3);
        const top = (100 - rulePct(k)) / 2;            // what the rule leaves on each side beyond k sd
        above = rng() < 0.5;
        answer = th.mean + (above ? k : -k) * th.sd;
        ask = 'Using ' + RULE + ', about what value ' + (above ? 'is exceeded by only ' : 'has only ') + n(MP.fmt(top) + '%') + ' of values' + (above ? '?' : ' below it?') + DEC;
      } else {
        p = MP.pick(rng, EXACT_PERCENTILES);
        const z = MP.norminv(p);
        answer = th.mean + th.sd * z;
        hint = wantsHint(rng);
        ask = 'What is the ' + n(MP.fmt(Math.round(100 * p)) + 'th') + ' percentile? (Use the normal curve' +
          (hint ? ': the answer box knows ' + n('norminv(p)') + ', the z-score with a fraction p of a standard normal below it' : '') + '.) (Give a decimal.)';
      }
      const prompt = normalSetup(th) + ask;
      if (answer <= 0 || MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(4)))) continue;
      const z = family === 'exact' ? MP.norminv(p) : (above ? k : -k);
      return {
        kind: 'dist-percentile', tag: 'the bell',
        params: { mean: th.mean, sd: th.sd, family: family, k: k, above: above, p: p, hint: hint },
        prompt: prompt,
        answer: answer,
        solution: family === 'rule'
          ? '<p>By ' + RULE + ', ' + n(MP.fmt(100 - rulePct(k)) + '%') + ' of values lie more than ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' from the mean, half on each side: ' +
            n(MP.fmt((100 - rulePct(k)) / 2) + '%') + '. So the cut-off sits ' + NUM_WORD[k] + ' ' + sdWord(k) + (above ? ' above ' : ' below ') + 'the mean.</p>' +
            '<p>Value = ' + n(MP.fmt(th.mean) + (above ? ' + ' : ' − ') + MP.fmt(k) + ' × ' + MP.fmt(th.sd)) + ' = ' + n(MP.fmt(answer)) + '.</p>' +
            '<p>The quantity is normal, and the rule holds only for that shape.</p>'
          : '<p>Read the cut-off off the normal curve: the value with a fraction ' + n(MP.fmt(p)) + ' below it sits at ' + n('z = norminv(' + MP.fmt(p) + ')') + ' = ' +
            n(MP.fmt(z, 4)) + ' standard deviations from the mean.</p>' +
            '<p>Value = ' + n(MP.fmt(th.mean) + ' + ' + MP.fmtP(Number(z.toPrecision(4))) + ' × ' + MP.fmt(th.sd)) + ' ≈ ' + n(MP.fmt(answer, 6)) + '.</p>' +
            '<p>Compare ' + RULE + ': ' + n(MP.fmt(rulePct(1)) + '%') + ', ' + n(MP.fmt(rulePct(2)) + '%') + ' and ' + n(MP.fmt(rulePct(3)) + '%') +
            ' of a normal quantity lie within one, two and three standard deviations.</p>'
      };
    }
  }

  /* Practice 4 — independent contributions add their variances */
  const ADD_THINGS = [
    { item: 'a delivery', many: 'deliveries', one: 'minute', unit: 'minutes', means: [4, 5, 8, 10, 12, 15, 20], sds: [1, 2, 3, 4, 5, 6] },
    { item: 'a manufactured part', many: 'manufactured parts', one: 'gram', unit: 'grams', means: [50, 100, 120, 200, 250, 500], sds: [2, 4, 5, 10, 20, 25] },
    { item: 'a sales day', many: 'sales days', one: 'dollar', unit: 'dollars', means: [200, 300, 500, 800, 1000], sds: [20, 30, 40, 50, 80, 100] },
    { item: 'a bus trip', many: 'bus trips', one: 'minute', unit: 'minutes', means: [10, 15, 20, 25, 30], sds: [1, 2, 3, 4, 5, 6] },
    { item: 'a page of a manuscript', many: 'pages of a manuscript', one: 'word', unit: 'words', means: [250, 300, 400, 500], sds: [10, 15, 20, 25, 30] },
    { item: 'a night of rain', many: 'nights of rain', one: 'mm', unit: 'mm', means: [6, 8, 10, 12, 15, 20], sds: [2, 3, 4, 5, 6, 8] }
  ];
  const MEAN_THINGS = [
    { what: 'a laboratory scale', one: 'gram', unit: 'grams', sds: [2, 4, 5, 8, 10, 20, 25] },
    { what: 'a stopwatch', one: 'second', unit: 'seconds', sds: [0.2, 0.4, 0.5, 1, 2, 3, 5] },
    { what: 'a surveyor\'s tape', one: 'mm', unit: 'mm', sds: [3, 6, 10, 12, 15, 20, 30] },
    { what: 'a thermometer', one: 'degree', unit: 'degrees', sds: [0.1, 0.2, 0.25, 0.5, 1, 1.5] },
    { what: 'a light meter', one: 'lux', unit: 'lux', sds: [4, 8, 15, 20, 25, 40] }
  ];
  const SQUARES = [4, 9, 16, 25, 36, 49, 64, 100, 144, 400];
  const COUNTS = [3, 5, 8, 10, 12, 20, 27, 32, 50, 64, 75, 128, 150, 300];
  function genDistSpread(rng) {
    const family = MP.pick(rng, ['sum', 'mean', 'dice']);
    if (family === 'dice') {
      const k = MP.rangeInt(rng, 2, 20);
      const variance = 35 * k / 12;
      const answer = Math.sqrt(variance);
      return {
        kind: 'dist-spread', tag: 'variances add',
        params: { family: 'dice', n: k },
        prompt: 'A fair die has mean ' + n(MP.ratioText(7, 2)) + ' and variance ' + n(MP.fracStr(35, 12)) + '. What is the standard deviation of the sum of ' +
          n(MP.fmt(k)) + ' independent dice?' + DEC,
        answer: answer,
        solution:
          '<p>Variances add for independent quantities: the sum has variance ' + n(MP.fmt(k) + ' × ' + MP.fracStr(35, 12)) + ' = ' + n(MP.fracStr(35 * k, 12)) + '.</p>' +
          '<p>Its standard deviation is the square root: ' + n('√(' + MP.fracStr(35 * k, 12) + ')') + ' ≈ ' + n(MP.fmt(answer, 6)) + '.</p>' +
          '<p>Standard deviations do not add; only their squares do.</p>'
      };
    }
    const thing = MP.pick(rng, family === 'sum' ? ADD_THINGS : MEAN_THINGS);
    for (let t = 0; t < 100; t++) {
      const mean = family === 'sum' ? MP.pick(rng, thing.means) : 0;
      const sd = MP.pick(rng, thing.sds);
      const count = family === 'sum' ? MP.pick(rng, [2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 20]) : MP.pick(rng, rng() < 0.5 ? SQUARES : COUNTS);
      const answer = family === 'sum' ? sd * Math.sqrt(count) : sd / Math.sqrt(count);
      const prompt = family === 'sum'
        ? 'Each of ' + n(MP.fmt(count)) + ' independent ' + thing.many + ' adds on average ' + n(MP.fmt(mean) + ' ' + unitFor(thing, mean)) + ', with standard deviation ' +
          n(MP.fmt(sd) + ' ' + unitFor(thing, sd)) + '. What is the standard deviation of the total over all ' + n(MP.fmt(count)) + '?' + DEC
        : 'Measurements with ' + thing.what + ' have a standard deviation of ' + n(MP.fmt(sd) + ' ' + unitFor(thing, sd)) + '. You take ' + n(MP.fmt(count)) +
          ' independent measurements and average them. What is the standard deviation of that average?' + DEC;
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(4)))) continue;
      return {
        kind: 'dist-spread', tag: 'variances add',
        params: { family: family, n: count, sd: sd, mean: mean },
        prompt: prompt,
        answer: answer,
        solution: family === 'sum'
          ? '<p>Variances add: ' + n(MP.fmt(count) + ' × ' + MP.fmt(sd) + '²') + ' = ' + n(MP.fmt(count * sd * sd)) + '. The standard deviation is its square root, ' +
            n('√' + MP.fmt(count * sd * sd)) + eqValue(answer) + '.</p>' +
            '<p>Standard deviations do not add: the total is ' + n('√' + MP.fmt(count)) + ' times the spread of one item, not ' + n(MP.fmt(count)) + ' times.</p>'
          : '<p>Variances add, so the ' + n(MP.fmt(count)) + ' measurements together have variance ' + n(MP.fmt(count) + ' × ' + MP.fmt(sd) + '²') + ' = ' + n(MP.fmt(count * sd * sd)) +
            '. Dividing by ' + n(MP.fmt(count)) + ' divides that variance by ' + n(MP.fmt(count * count)) + ', leaving ' + n(MP.fmt(sd * sd) + ' ÷ ' + MP.fmt(count)) + '.</p>' +
            '<p>The standard deviation of the average is ' + n(MP.fmt(sd) + ' ÷ √' + MP.fmt(count)) + eqValue(answer) + '. Averaging narrows the spread like ' + n('1/√n') +
            ', the rate at which averages of finite-variance quantities settle.</p>'
      };
    }
  }

  /* Practice 5 — multiplicative growth lands in a lognormal */
  const GROWTH_FACTORS = [1.5, 2, 3, 4, 5];
  const ASYM_PAIRS = [[1.5, 0.5], [1.6, 0.5], [1.8, 0.5], [2, 0.4], [2.4, 0.5], [2.5, 0.5], [3, 0.5], [3, 0.25], [1.5, 0.8], [1.25, 0.8], [2.5, 0.4]];
  function genDistLognormal(rng) {
    for (let t = 0; t < 100; t++) {
      const variant = MP.pick(rng, ['above', 'below', 'logsd', 'median']);
      if (variant === 'median') {
        const pair = MP.pick(rng, ASYM_PAIRS);
        const u = pair[0], d = pair[1];
        const m = MP.rangeInt(rng, 2, 5);
        const years = 2 * m;
        const prod = Number((u * d).toPrecision(12));
        if (Math.abs(prod - 1) < 1e-9) continue;          // skip trivial break-even
        const answer = Math.pow(prod, m);
        const prompt = 'Each year a quantity is multiplied by ' + n(MP.fmt(u)) + ' half the time and by ' + n(MP.fmt(d)) +
          ' half the time, independently of every other year. After ' + n(MP.fmt(years)) + ' years, what is the median growth factor?' + DEC;
        if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(4)))) continue;
        return {
          kind: 'dist-lognormal', tag: 'multiplicative growth',
          params: { variant: 'median', u: u, d: d, m: m },
          prompt: prompt,
          answer: answer,
          solution:
            '<p>The median run has as many up-years as down-years: ' + n(MP.fmt(m)) + ' of each. Each pair multiplies by ' + n(MP.fmt(u) + ' × ' + MP.fmt(d)) + ' = ' + n(MP.fmt(prod)) + '.</p>' +
            '<p>After ' + n(MP.fmt(years)) + ' years the median growth factor is ' + n(MP.fmt(prod) + '^' + MP.fmt(m)) + eqValue(answer) + '.</p>' +
            '<p>Notice the gap between multiplicative and additive intuition: the average of the two factors is ' + n(MP.fmt((u + d) / 2)) +
            ', yet the median run follows their geometric product. A few lucky runs end far above it.</p>'
        };
      }
      const f = MP.pick(rng, GROWTH_FACTORS);
      const k = MP.rangeInt(rng, 2, 7);
      const years = k * k;
      const answer = variant === 'above' ? Math.pow(f, k) : variant === 'below' ? Math.pow(f, -k) : k * Math.log(f);
      if (variant === 'below' && answer < 0.008) continue;
      const hint = variant === 'logsd' ? wantsHint(rng) : undefined;
      const setup = 'Each year a quantity is multiplied by ' + n(MP.fmt(f)) + ' half the time and divided by ' + n(MP.fmt(f)) +
        ' half the time, independently of every other year. After ' + n(MP.fmt(years)) + ' years the natural log of its growth factor is approximately normal, with standard deviation ' +
        n('√' + MP.fmt(years) + ' × ln ' + MP.fmt(f)) + '.';
      const asks = {
        above: ' By what factor has a run one log-standard-deviation above the median grown?' + DEC,
        below: ' By what factor has a run one log-standard-deviation below the median grown?' + DEC,
        logsd: ' What is that standard deviation of the log? (Give a decimal' + (hint ? ', or an expression such as ' + n('k × ln(f)') : '') + '; ' + n('ln ' + MP.fmt(f) + ' ≈ ' + MP.fmt(Math.log(f), 4)) + '.)'
      };
      const prompt = setup + asks[variant];
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(4)))) continue;
      const tail = '<p>Multiplying many random factors adds their logs, and a sum of many small independent contributions is bell-shaped. So the log of the growth is normal, and the growth factor itself is lognormal, a right-skewed shape with a heavy tail.</p>';
      return {
        kind: 'dist-lognormal', tag: 'multiplicative growth',
        params: { f: f, k: k, variant: variant, hint: hint },
        prompt: prompt,
        answer: answer,
        solution: variant === 'above' || variant === 'below'
          ? '<p>One log-standard-deviation ' + (variant === 'above' ? 'up' : 'down') + ' from the median is a factor of ' + n('e^' + (variant === 'above' ? '' : '−') + '(√' + MP.fmt(years) + ' × ln ' + MP.fmt(f) + ')') +
            ' = ' + n(MP.fmt(f) + (variant === 'above' ? '^' : '^(−') + MP.fmt(k) + (variant === 'above' ? '' : ')')) + eqValue(answer) + '.</p>' + tail
          : '<p>Each year adds ' + n('±ln ' + MP.fmt(f)) + ' to the log, so its variance grows by ' + n('(ln ' + MP.fmt(f) + ')²') + ' a year. The standard deviation is ' + n('√N × ln f') + ' with ' +
            n('N = ' + MP.fmt(years) + ' = ' + MP.fmt(k) + '²') + ', that is ' + n(MP.fmt(k) + ' × ln ' + MP.fmt(f)) + ' = ' + n(MP.fmt(k) + ' × ' + MP.fmt(Math.log(f), 4)) + ' ≈ ' +
            n(MP.fmt(answer, 6)) + '.</p>' + tail
      };
    }
  }

  /* Practice 6 — reading a Pareto tail */
  const PARETO_MINS = [1, 2, 5, 10];
  const PARETO_MULTIPLES = [[2, 0.5], [2, 1], [2, 1.5], [2, 2], [2, 3], [2, 4], [4, 0.5], [4, 1], [4, 1.5], [4, 2], [4, 3], [4, 4],
    [5, 0.5], [5, 1], [5, 2], [5, 3], [5, 4], [8, 0.5], [8, 1], [8, 1.5], [8, 2], [8, 3], [10, 0.5], [10, 1], [10, 1.5], [10, 2], [10, 3], [10, 4],
    [16, 0.5], [16, 1], [16, 1.5], [16, 2], [16, 3], [20, 0.5], [20, 1], [20, 1.5], [20, 2], [20, 3],
    [25, 0.5], [25, 1], [25, 2], [25, 3], [50, 0.5], [50, 1], [50, 1.5], [50, 2], [100, 0.5], [100, 1], [100, 1.5], [100, 2]];
  const PARETO_GIVEN = [[2, 1], [4, 1], [5, 1], [8, 1], [10, 1], [20, 1], [2, 2], [4, 2], [5, 2], [4, 0.5], [16, 0.5], [25, 0.5], [2, 3], [10, 3], [2, 4], [4, 1.5]];
  function genDistParetoTail(rng) {
    for (let t = 0; t < 100; t++) {
      const xm = MP.pick(rng, PARETO_MINS);
      if (rng() < 0.6) {
        const pair = MP.pick(rng, PARETO_MULTIPLES);
        const m = pair[0], alpha = pair[1];
        const answer = MP.paretoTail(alpha, 1, m);
        const prompt = paretoSetup(alpha, xm) + 'What is the probability that a value exceeds ' + n(MP.fmt(m)) + ' times the minimum?' + DEC;
        if (MP.standaloneNum(prompt, answer)) continue;
        return {
          kind: 'dist-pareto-tail', tag: 'power-law tails', prob: true,
          params: { family: 'multiple', alpha: alpha, xm: xm, m: m },
          prompt: prompt,
          answer: answer,
          solution:
            '<p>By the convention, ' + n('P(X &gt; x) = (x_m/x)^α') + '. At ' + n(MP.fmt(m) + ' × x_m') + ' that is ' + n(MP.fmt(m) + '^(−' + MP.fmt(alpha) + ')') +
            (Number.isInteger(alpha) ? ' = ' + n(MP.fracStr(1, Math.pow(m, alpha))) : '') + eqProb(answer) + '.</p>' +
            '<p>Doubling any threshold multiplies the probability by ' + n('2^(−' + MP.fmt(alpha) + ')') + ', wherever you start from: the tail is scale-free, which is what a straight line on log-log axes means.</p>'
        };
      }
      const pair = MP.pick(rng, PARETO_GIVEN);
      const multiple = pair[0], alpha = pair[1];
      const c = multiple * xm;
      const q = MP.paretoTail(alpha, xm, c);
      const answer = MP.paretoTail(alpha, xm, 2 * c);
      const prompt = paretoSetup(alpha, xm) + 'You are told that ' + n('P(X &gt; ' + MP.fmt(c) + ') = ' + MP.fmt(q)) + '. What is ' + n('P(X &gt; ' + MP.fmt(2 * c) + ')') + '?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'dist-pareto-tail', tag: 'power-law tails', prob: true,
        params: { family: 'ratio', alpha: alpha, xm: xm, m: multiple },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Doubling the threshold divides the tail probability by ' + n('2^' + MP.fmt(alpha)) + ', whatever the threshold: ' + n(MP.fmt(q) + ' × 2^(−' + MP.fmt(alpha) + ')') +
          eqProb(answer) + '.</p>' +
          '<p>That is the scale-free property of a power-law tail: the same factor at every scale.</p>'
      };
    }
  }

  /* Practice 7 — the mean and the quantiles of a Pareto */
  const PARETO_MEAN_ALPHAS = [1.2, 1.25, 1.5, 1.6, 1.75, 2, 2.4, 2.5, 3, 4, 5, 6];
  const PARETO_XM = [1, 2, 4, 5, 10, 20, 50, 100, 1000];
  const PARETO_QUANTILE_PAIRS = [[1, 0.5], [1, 0.2], [1, 0.1], [1, 0.05], [1, 0.25], [2, 0.25], [2, 0.04], [2, 0.01], [2, 0.5], [0.5, 0.5], [0.5, 0.2],
    [0.5, 0.1], [3, 0.125], [4, 0.0625], [1.5, 0.25], [1.5, 0.5], [2.5, 0.1], [3, 0.1], [1.2, 0.5], [1.25, 0.25], [5, 0.2], [0.8, 0.5], [0.8, 0.25]];
  function genDistParetoMean(rng) {
    for (let t = 0; t < 100; t++) {
      const xm = MP.pick(rng, PARETO_XM);
      if (rng() < 0.55) {
        const alpha = MP.pick(rng, PARETO_MEAN_ALPHAS);
        const answer = xm * alpha / (alpha - 1);
        const hint = wantsHint(rng);
        const prompt = paretoSetup(alpha, xm) + 'What is the mean of this quantity?' +
          (hint ? ' (For ' + n('α &gt; 1') + ' the mean is ' + n('x_m × α/(α − 1)') + '.)' : '') + DEC;
        if (MP.standaloneNum(prompt, answer)) continue;
        return {
          kind: 'dist-pareto-mean', tag: 'the α convention',
          params: { family: 'mean', alpha: alpha, xm: xm, hint: hint },
          prompt: prompt,
          answer: answer,
          solution:
            '<p>Mean = ' + n('x_m × α/(α − 1)') + ' = ' + n(MP.fmt(xm) + ' × ' + MP.fmt(alpha) + '/' + MP.fmt(alpha - 1)) + eqValue(answer) + '.</p>' +
            '<p>The mean exists here only because ' + n('α &gt; 1') + '. ' + (alpha > 2
              ? 'With ' + n('α &gt; 2') + ' the variance is finite too.'
              : 'The variance is not: it needs ' + n('α &gt; 2') + ', so a few huge values dominate any sample average.') + '</p>'
        };
      }
      const pair = MP.pick(rng, PARETO_QUANTILE_PAIRS);
      const alpha = pair[0], p = pair[1];
      const answer = MP.paretoQuantile(alpha, xm, p);
      const hint = wantsHint(rng);
      const prompt = paretoSetup(alpha, xm) + 'What value is exceeded by only the top ' + n(MP.fmt(Number((100 * p).toPrecision(9))) + '%') + ' of values?' +
        (hint ? ' (The value exceeded by a fraction ' + n('p') + ' is ' + n('x_m × p^(−1/α)') + '.)' : '') + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'dist-pareto-mean', tag: 'the α convention',
        params: { family: 'quantile', alpha: alpha, xm: xm, p: p, hint: hint },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Value = ' + n('x_m × p^(−1/α)') + ' = ' + n(MP.fmt(xm) + ' × ' + MP.fmt(p) + '^(−' + MP.fmt(Number((1 / alpha).toPrecision(4))) + ')') + eqValue(answer) + '.</p>' +
          '<p>A hundred times rarer is not a hundred times larger: it is larger by ' + n('100^(1/' + MP.fmt(alpha) + ')') + eqValue(Math.pow(100, 1 / alpha)) + '.</p>'
      };
    }
  }

  /* Practice 8 — who holds what: the top share, computed for the exponent shown */
  const TOP_ALPHAS = [1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 2, 2.5, 3, 4, 5];
  const TOP_PS = [0.01, 0.02, 0.04, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];
  function genDistTopShare(rng) {
    for (let t = 0; t < 100; t++) {
      const alpha = MP.pick(rng, TOP_ALPHAS);
      const p = MP.pick(rng, TOP_PS);
      const xm = MP.pick(rng, PARETO_MINS);
      const share = MP.paretoTopShare(alpha, p);
      const hint = wantsHint(rng);
      const prompt = paretoSetup(alpha, xm) + 'In a very large sample, what share of the total do the largest ' + n(MP.fmt(Math.round(100 * p)) + '%') +
        ' of values hold?' + (hint ? ' (That share is ' + n('p^(1 − 1/α)') + ' when the top fraction is p.)' : '') + PCT;
      if (MP.standaloneNum(prompt, share) || MP.standaloneNum(prompt, 100 * share)) continue;
      return {
        kind: 'dist-top-share', tag: '80/20 is a rule of thumb', prob: true, percent: true,
        params: { alpha: alpha, p: p, xm: xm, hint: hint },
        prompt: prompt,
        answer: share,
        solution:
          '<p>Share = ' + n('p^(1 − 1/α)') + ' = ' + n(MP.fmt(p) + '^' + MP.fmt(Number((1 - 1 / alpha).toPrecision(4)))) + eqProb(share) + ', so the top ' +
          n(MP.fmt(Math.round(100 * p)) + '%') + ' hold ' + showPct(share) + ' of the total (the minimum ' + n('x<sub>m</sub>') + ' cancels out).</p>' +
          '<p>Only one exponent makes the top fifth hold ' + n('80%') + ': ' + n('α = ' + MP.fmt(MP.paretoAlphaFor(0.8, 0.2), 3)) +
          '. At any other exponent the split is different, so "80/20" is a rule of thumb, not a law.</p>'
      };
    }
  }

  /* Practice 9 — which moments exist: a drill on the α convention */
  const MOMENT_OUTCOMES = ['both', 'mean only', 'neither'];
  const MOMENT_WORDS = { both: 'the mean and the variance both exist', 'mean only': 'the mean exists and the variance does not', neither: 'neither the mean nor the variance exists' };
  const MOMENT_ALPHAS = {
    both: [2.1, 2.2, 2.4, 2.5, 2.8, 3, 3.5, 4, 5, 6, 8],
    'mean only': [1.05, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.75, 1.8, 1.9, 2],
    neither: [0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]
  };
  function momentLabel(alpha) { return alpha > 2 ? 'both' : alpha > 1 ? 'mean only' : 'neither'; }
  // rows in priority order; a negated cue is not read ("not both" does not name both)
  const MOMENT_CUES = [
    ['neither', /neither|none\b|no (?:mean|moment)|not even the mean|mean (?:is (?:also )?(?:infinite|undefined|unbounded|missing|not (?!infinite))|isn'?t|does not|doesn'?t|never|diverges|infinite(?! variance))|(?:infinite|undefined) mean|both infinite|(?:mean|variance) (?:and|&) (?:the )?(?:mean|variance) (?:are )?(?:both )?infinite/],
    ['mean only', /mean (?:only|but not)|only (?:the )?mean|just (?:the )?mean|variance (?:is (?:also )?(?:infinite|undefined|unbounded|not (?!infinite))|isn'?t|does not|doesn'?t|never|diverges|infinite)|(?:infinite|undefined) variance|no variance|variance:? no|but (?:the )?variance|variance (?:is )?missing|not (?:the )?variance/],
    ['both', /both|all (?:of them|moments)|exist|\bfinite\b|yes|mean and variance/]
  ];
  function momentRead(raw) {
    const s = MP.typedText(raw);
    if (/\bmean (?:exists|is finite)\b/.test(s) && !/variance/.test(s) && MP.readCues(raw, MOMENT_CUES) === 'both') return 'mean only';       // "the mean exists", and no word of the variance
    return MP.readCues(raw, MOMENT_CUES);
  }
  function momentsCheck(expected) { return function (u, raw) { return momentRead(raw) === expected; }; }
  function genDistMoments(rng) {
    const outcome = MP.pick(rng, MOMENT_OUTCOMES);
    const alpha = MP.pick(rng, MOMENT_ALPHAS[outcome]);
    const xm = MP.pick(rng, [1, 2, 4, 5, 10, 20]);
    return {
      kind: 'dist-moments', tag: 'the α convention',
      params: { alpha: alpha, xm: xm },
      outcomes: MOMENT_OUTCOMES.slice(),
      outcome: outcome,
      answer: alpha,
      check: momentsCheck(outcome),
      prompt: paretoSetup(alpha, xm) + 'With this convention, which of its moments exist? (both — mean only — neither)',
      solution:
        '<p>With tail exponent ' + n('α') + ', the mean is finite exactly when ' + n('α &gt; 1') + ' and the variance exactly when ' + n('α &gt; 2') + '. Here ' + n('α = ' + MP.fmt(alpha)) + ': ' +
        MOMENT_WORDS[outcome] + (outcome === 'neither'
          ? ', because the tail is too heavy to average.'
          : outcome === 'mean only'
            ? ' (the mean is ' + n(MP.fmt(alpha * xm / (alpha - 1), 6)) + '), but a few huge values dominate any sample average.'
            : ' (the mean is ' + n(MP.fmt(alpha * xm / (alpha - 1), 6)) + ').') + '</p>'
    };
  }

  /* Practice 10 — what happens to sample means: a drill on finite variance */
  const CLT_OUTCOMES = ['shrinks like 1/√n', 'does not shrink at all', 'shrinks, but slower than 1/√n', 'never settles: no mean'];
  const CAUCHY_LOCS = [-10, -5, -2, 0, 1, 2, 5, 10, 20, 50];
  const CAUCHY_SCALES = [0.5, 1, 2, 3, 5, 10];
  const UNIFORM_RANGES = [[0, 1], [0, 5], [0, 10], [-1, 1], [-5, 5], [2, 8], [10, 20], [0, 100], [5, 15], [1, 7]];
  function cltLabel(source, alpha) {
    if (source === 'pareto') return alpha <= 1 ? CLT_OUTCOMES[3] : alpha <= 2 ? CLT_OUTCOMES[2] : CLT_OUTCOMES[0];
    return source === 'cauchy' ? CLT_OUTCOMES[1] : CLT_OUTCOMES[0];
  }
  const CLT_CUES = [
    [CLT_OUTCOMES[3], /never settles|no mean|without a mean|mean (?:is (?:infinite|undefined|unbounded|not (?:finite|defined))|does not exist|doesn'?t exist)|(?:infinite|undefined) mean|drifts|keeps growing|wanders off|does not converge|doesn'?t converge/],
    [CLT_OUTCOMES[2], /slower|more slowly|not (?:as |quite )?fast|less quickly/],
    [CLT_OUTCOMES[0], /1\s*\/\s*(?:√\s*n|sqrt\s*\(?\s*n|root\s*n)|one over (?:the )?(?:square )?root|root\s*n\b|halv/],
    [CLT_OUTCOMES[1], /does not shrink|doesn'?t shrink|no shrink|not at all|stays the same|unchanged|constant|flat|same spread|never narrows|same as a single/]
  ];
  function cltCheck(expected) { return function (u, raw) { return MP.readCues(raw, CLT_CUES) === expected; }; }
  function genDistCltFate(rng) {
    const outcome = MP.pick(rng, CLT_OUTCOMES);
    let source, alpha = 0, text, extra = {};
    if (outcome === CLT_OUTCOMES[0]) {
      source = MP.pick(rng, ['die', 'normal', 'uniform', 'pareto']);
      if (source === 'die') {
        const sides = MP.pick(rng, [4, 6, 8, 10, 12, 20]);
        extra.sides = sides;
        text = 'a fair ' + n(MP.fmt(sides)) + '-sided die';
      } else if (source === 'normal') {
        const th = normalThing(rng);
        extra.mean = th.mean; extra.sd = th.sd;
        text = 'a normal quantity with mean ' + n('μ = ' + MP.fmt(th.mean)) + ' and standard deviation ' + n('σ = ' + MP.fmt(th.sd));
      } else if (source === 'uniform') {
        const pair = MP.pick(rng, UNIFORM_RANGES);
        extra.lo = pair[0]; extra.hi = pair[1];
        text = 'a quantity spread uniformly between ' + n(MP.fmt(pair[0])) + ' and ' + n(MP.fmt(pair[1]));
      } else {
        alpha = MP.pick(rng, [2.2, 2.5, 3, 3.5, 4, 5, 6]);
        const xm = MP.pick(rng, [1, 2, 5, 10]);
        extra.xm = xm;
        text = 'a Pareto quantity with ' + n('P(X &gt; x) ∝ x<sup>−α</sup>') + ' above ' + n('x<sub>m</sub> = ' + MP.fmt(xm)) + ' and ' + n('α = ' + MP.fmt(alpha));
      }
    } else if (outcome === CLT_OUTCOMES[1]) {
      source = 'cauchy';
      const loc = MP.pick(rng, CAUCHY_LOCS), scale = MP.pick(rng, CAUCHY_SCALES);
      extra.loc = loc; extra.scale = scale;
      text = 'a Cauchy quantity centered at ' + n(MP.fmt(loc)) + ' with half-width ' + n(MP.fmt(scale)) + ' (bell-shaped, with tails ' + n('P(|X| &gt; x) ∝ x<sup>−1</sup>') + ')';
    } else if (outcome === CLT_OUTCOMES[2]) {
      source = 'pareto';
      alpha = MP.pick(rng, [1.1, 1.15, 1.2, 1.25, 1.3, 1.4, 1.5, 1.6, 1.75, 1.8, 1.9, 2]);
      const xm = MP.pick(rng, [1, 2, 4, 5, 10]);
      extra.xm = xm;
      text = 'a Pareto quantity with ' + n('P(X &gt; x) ∝ x<sup>−α</sup>') + ' above ' + n('x<sub>m</sub> = ' + MP.fmt(xm)) + ' and ' + n('α = ' + MP.fmt(alpha));
    } else {
      source = 'pareto';
      alpha = MP.pick(rng, [0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]);
      const xm = MP.pick(rng, [1, 2, 4, 5, 10]);
      extra.xm = xm;
      text = 'a Pareto quantity with ' + n('P(X &gt; x) ∝ x<sup>−α</sup>') + ' above ' + n('x<sub>m</sub> = ' + MP.fmt(xm)) + ' and ' + n('α = ' + MP.fmt(alpha));
    }
    // Nominal numeric data carried for rule K: α for Pareto, 1 for Cauchy, 0.5 for non-Pareto finite variance
    const answer = source === 'pareto' ? alpha : source === 'cauchy' ? 1 : 0.5;
    return {
      kind: 'dist-clt-fate', tag: 'finite variance',
      params: Object.assign({ source: source, alpha: alpha }, extra),
      outcomes: CLT_OUTCOMES.slice(),
      outcome: outcome,
      answer: answer,
      check: cltCheck(outcome),
      prompt: 'You draw ' + n('n') + ' independent values from ' + text + ' and average them. As ' + n('n') + ' grows, what happens to the spread of that average from one batch of draws to the next?' +
        ' (' + CLT_OUTCOMES.join(' — ') + ')',
      solution:
        '<p>' + (outcome === CLT_OUTCOMES[0]
          ? (source === 'pareto'
            ? 'Here ' + n('α = ' + MP.fmt(alpha) + ' &gt; 2') + ', so even though the tail is a power law, its variance is finite. Variances add, so the spread of the average shrinks like ' + n('1/√n') + ', the central limit theorem\'s rate.'
            : 'This quantity has a finite variance. Variances add, so the average has a spread that shrinks like ' + n('n^(−' + MP.fmt(answer) + ')') + ' = ' + n('1/√n') +
              ', the rate in the central limit theorem.')
          : outcome === CLT_OUTCOMES[1]
            ? 'A Cauchy quantity has no mean and no variance: its tails fall with exponent ' + n('α = ' + MP.fmt(answer)) +
              '. Averaging ' + n('n') + ' of them gives another Cauchy quantity with exactly the same spread, however large ' + n('n') + ' is: nothing settles.'
            : outcome === CLT_OUTCOMES[2]
              ? 'Here ' + n('α = ' + MP.fmt(alpha)) + ', so ' + n('1 &lt; α ≤ 2') + ': the mean exists and the average does approach it, but the variance is infinite. The spread shrinks more slowly than ' + n('1/√n') +
                ' and never at the central limit theorem\'s rate; one huge draw can move the average.'
              : 'Here ' + n('α = ' + MP.fmt(alpha)) + ', so ' + n('α ≤ 1') + ': no mean exists, and the average has nothing to settle to. One huge value dominates the total and the average wanders off.') + '</p>' +
        '<p>The central limit theorem needs a finite variance. Without it the bell does not appear.</p>'
    };
  }

  /* Practice 11 — reading a straight line on log-log axes */
  function genDistLoglogSlope(rng) {
    for (let t = 0; t < 100; t++) {
      const alpha = MP.pick(rng, [0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4]);
      const family = MP.pick(rng, ['points', 'decade', 'slope']);
      const setup = 'On log-log axes the survival function of a heavy-tailed quantity is a straight line';
      if (family === 'points') {
        const decade = MP.pick(rng, [10, 100]);
        const x1 = MP.pick(rng, [1, 2, 5, 10]);
        const x2 = x1 * decade;
        const p2 = MP.pick(rng, [0.001, 0.0001, 0.01]);
        const p1 = p2 * Math.pow(decade, alpha);
        if (p1 >= 1 || p1 <= p2 || p1 < 0.001) continue;
        const p1s = Number(p1.toPrecision(3)), p2s = Number(p2.toPrecision(3));
        const answer = Math.log(p1s / p2s) / Math.log(decade);
        const prompt = 'On log-log axes the survival function of a heavy-tailed quantity is a straight line through ' + n('(' + MP.fmt(x1) + ', ' + MP.fmt(p1s) + ')') + ' and ' +
          n('(' + MP.fmt(x2) + ', ' + MP.fmt(p2s) + ')') + ': at ' + n('x = ' + MP.fmt(x1)) + ' the fraction above it is ' + n(MP.fmt(p1s)) + ', and at ' + n('x = ' + MP.fmt(x2)) +
          ' it is ' + n(MP.fmt(p2s)) + '. What is the tail exponent ' + n('α') + '?' + DEC;
        if (MP.standaloneNum(prompt, answer)) continue;
        return {
          kind: 'dist-loglog-slope', tag: 'reading log-log plots',
          params: { family: 'points', decade: decade, x1: x1, p1: p1s, p2: p2s },
          prompt: prompt,
          answer: answer,
          solution:
            '<p>The slope of the line is ' + n('(ln ' + MP.fmt(p2s) + ' − ln ' + MP.fmt(p1s) + ') ÷ ln(' + MP.fmt(x2) + '/' + MP.fmt(x1) + ')') + eqValue(-answer) +
            ', and the tail exponent is minus that slope: ' + n('α') + eqValue(answer) + '.</p>' +
            '<p>Over a factor of ' + n(MP.fmt(decade)) + ' in x the tail probability falls by ' + n(MP.fmt(decade) + '^α') + '.</p>'
        };
      }
      if (family === 'slope') {
        const xm = MP.pick(rng, [1, 2, 5, 10, 20]);
        const prompt = paretoSetup(alpha, xm) + 'What is the slope of its survival curve ' + n('P(X &gt; x)') + ' on log-log axes?' + DEC;
        const answer = -alpha;
        if (MP.standaloneNum(prompt, answer)) continue;
        return {
          kind: 'dist-loglog-slope', tag: 'reading log-log plots',
          params: { family: 'slope', alpha: alpha, xm: xm },
          prompt: prompt,
          answer: answer,
          solution: '<p>' + n('ln P(X &gt; x)') + ' = ' + n('α × ln x<sub>m</sub> − α × ln x') + ': a straight line whose slope is ' + n('−α') + ' = ' + n(MP.fmt(answer)) + '.</p>' +
            '<p>The slope is the tail exponent with a minus sign, the same at every scale.</p>'
        };
      }
      const ratio = MP.pick(rng, [2, 4, 5, 10, 100]);
      const answer = 1 / MP.paretoTail(alpha, 1, ratio);
      const prompt = setup + ' for a Pareto quantity with ' + n('α = ' + MP.fmt(alpha)) + '. By what factor does the tail probability fall when ' + n('x') + ' is multiplied by ' + n(MP.fmt(ratio)) + '?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'dist-loglog-slope', tag: 'reading log-log plots',
        params: { family: 'decade', alpha: alpha, ratio: ratio },
        prompt: prompt,
        answer: answer,
        solution: '<p>Multiplying ' + n('x') + ' by ' + n(MP.fmt(ratio)) + ' multiplies ' + n('P(X &gt; x)') + ' by ' + n(MP.fmt(ratio) + '^(−' + MP.fmt(alpha) + ')') + ', so the probability falls by a factor ' +
          n(MP.fmt(ratio) + '^' + MP.fmt(alpha)) + eqValue(answer) + '.</p>' +
          '<p>The same factor at every scale: that is what a straight line on log-log axes records.</p>'
      };
    }
  }

  /* Practice 12 — with no mean (α < 1), the average of n draws grows with n */
  function genDistMeanGrowth(rng) {
    for (let t = 0; t < 100; t++) {
      const alpha = MP.pick(rng, [0.4, 0.5, 0.6, 0.625, 0.75, 0.8, 0.9]);
      const ratio = MP.pick(rng, [2, 4, 8, 10, 100, 1000]);
      const exponent = 1 / alpha - 1;
      const answer = Math.pow(ratio, exponent);
      const base = MP.pick(rng, [50, 100, 200, 500, 1000]);
      const hint = wantsHint(rng);
      const prompt = paretoSetup(alpha, 1) + 'Because ' + n('α &lt; 1') + ' the mean does not exist, and the typical size of the average of ' + n('n') + ' draws ' +
        (hint ? 'grows like ' + n('n^(' + MP.fmt(Number(exponent.toPrecision(4))) + ')') : 'keeps growing as the sample grows') + '. By what factor does it grow when ' + n('n') + ' goes from ' +
        n(MP.fmt(base)) + ' to ' + n(MP.fmt(base * ratio)) + '?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'dist-mean-growth', tag: 'finite variance',
        params: { alpha: alpha, ratio: ratio, base: base, hint: hint },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>The typical size grows like ' + n('n^(1/α − 1)') + ', so a sample ' + n(MP.fmt(ratio)) + ' times as large has a typical average ' +
            n(MP.fmt(ratio) + '^(1/α − 1)') + ' = ' + n(MP.fmt(ratio) + '^' + MP.fmt(Number(exponent.toPrecision(4)))) + ' times as large.</p>' +
          '<p>Factor' + eqValue(answer) + '.</p>' +
          '<p>The average of any finite sample exists, but it has no limit to settle to: every time the sample grows this much, its typical size grows by this factor. One huge draw is enough to move it.</p>'
      };
    }
  }

  /* ---------- placement generators — different functions from practice ---------- */

  function p8DiceVar(rng) {
    for (let t = 0; t < 100; t++) {
      const k = MP.rangeInt(rng, 2, 95);
      const answer = 35 * k / 12;
      const prompt = 'A fair die has variance ' + n(MP.fracStr(35, 12)) + '. What is the variance of the sum of ' + n(MP.fmt(k)) + ' independent dice?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p8-dice-var', params: { n: k },
        prompt: prompt,
        answer: answer,
        solution: '<p>Variances add: ' + n(MP.fmt(k) + ' × ' + MP.fracStr(35, 12)) + ' = ' + n(MP.fracStr(35 * k, 12)) + ' (' + valueText(answer) + ').</p>'
      };
    }
  }

  function p8Share(rng) {
    for (let t = 0; t < 100; t++) {
      const th = normalThing(rng);
      const k = MP.rangeInt(rng, 1, 3);
      const answer = withinShare(k);
      const prompt = normalSetup(th) + 'About what percentage of values lie within ' + n(MP.fmt(k)) + ' ' + sdWord(k) + ' of the mean?' + PCT;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p8-share', prob: true, percent: true, params: { k: k },
        prompt: prompt,
        answer: answer,
        solution: '<p>The shape is normal, so the normal curve gives ' + showProb(answer) + ' (' + pctOf(answer, 4) + '), the figure ' + RULE + ' rounds to ' + n(MP.fmt(rulePct(k)) + '%') + '.</p>'
      };
    }
  }

  function p8ParetoTail(rng) {
    for (let t = 0; t < 100; t++) {
      const alpha = MP.pick(rng, [0.5, 1, 1.5, 2, 2.5, 3, 4]);
      const xm = MP.pick(rng, [1, 2, 4, 5, 10]);
      const m = MP.pick(rng, [2, 4, 5, 8, 10, 20]);
      const x = m * xm;
      const answer = MP.paretoTail(alpha, xm, x);
      if (answer < 1e-4) continue;
      const prompt = paretoSetup(alpha, xm) + 'What is ' + n('P(X &gt; ' + MP.fmt(x) + ')') + '?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p8-pareto-tail', prob: true, params: { alpha: alpha, xm: xm, x: x },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n('P(X &gt; x) = (x<sub>m</sub>/x)^α') + ' = ' + n('(' + MP.fmt(xm) + '/' + MP.fmt(x) + ')^' + MP.fmt(alpha)) + eqProb(answer) + '.</p>'
      };
    }
  }

  // yes/no drill: does the variance exist?
  const VARIANCE_ALPHAS = { yes: [2.1, 2.5, 3, 3.5, 4, 5, 6], no: [0.5, 0.8, 1, 1.2, 1.5, 1.8, 2] };
  // "not finite" and "it is not infinite" name the other answer of the two
  const VARIANCE_CUES = [['no', /\bno\b|\bnope\b|\bn\b|n't|\bnot\b|does not|never|infinite|fails? to/], ['yes', /\byes\b|\byep\b|\by\b|\bit does\b|finite|exists?\b/]];
  function varianceCheck(expected) { return function (u, raw) { return MP.readCues(raw, VARIANCE_CUES) === expected; }; }
  function p8Moments(rng) {
    const outcome = MP.pick(rng, ['yes', 'no']);
    const alpha = MP.pick(rng, VARIANCE_ALPHAS[outcome]);
    const xm = MP.pick(rng, [1, 2, 5, 10]);
    return {
      kind: 'p8-moments', params: { alpha: alpha, xm: xm },
      outcomes: ['yes', 'no'], outcome: outcome, answer: alpha, check: varianceCheck(outcome),
      prompt: paretoSetup(alpha, xm) + 'Does the variance of this quantity exist? (yes or no)',
      solution: '<p>The variance is finite exactly when ' + n('α &gt; 2') + '. Here ' + n('α = ' + MP.fmt(alpha)) + ', so ' + (outcome === 'yes' ? 'it does.' : 'it does not.') + '</p>'
    };
  }

  // Inverse averaging question: how many measurements bring the average's spread down to a target?
  function p8AvgCount(rng) {
    for (let t = 0; t < 200; t++) {
      const thing = MP.pick(rng, MEAN_THINGS);
      const sd = MP.pick(rng, thing.sds);
      const root = MP.pick(rng, [2, 3, 4, 5, 6, 8, 10]);
      const target = sd / root;
      if (!MP.terminatingShort(target) || Math.abs(target * 1000 - Math.round(target * 1000)) > 1e-9) continue;
      const answer = root * root;
      const prompt = 'Measurements with ' + thing.what + ' have a standard deviation of ' + n(MP.fmt(sd) + ' ' + unitFor(thing, sd)) +
        '. How many independent measurements, averaged together, bring the standard deviation of that average down to ' + n(MP.fmt(target) + ' ' + unitFor(thing, target)) + '?' + DEC;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p8-avg-count', params: { sd: sd, root: root },
        prompt: prompt,
        answer: answer,
        solution: '<p>The average of n measurements has standard deviation ' + n('σ ÷ √n') + '. It must shrink by a factor of ' + n(MP.fmt(root)) + ', so ' + n('√n = ' + MP.fmt(root)) +
          ' and ' + n('n = ' + MP.fmt(root) + '²') + ' = ' + n(MP.fmt(answer)) + '.</p><p>Averaging buys precision slowly: each halving of the spread costs four times the measurements.</p>'
      };
    }
  }

  /* ----- simulations (pure, seeded) — the lab runs them and the checker
             re-runs its own versions against the same laws ----- */
  function drawDie(rng) { return 1 + Math.floor(rng() * 6); }
  function drawUniform(rng) { return rng(); }
  // Box–Muller: one uniform pair gives a standard normal value
  function drawNormal(rng) {
    let u = rng();
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  }
  const DRAW = {
    die: drawDie,
    uniform: drawUniform,
    normal: drawNormal,
    cauchy: function (rng) { return Math.tan(Math.PI * (rng() - 0.5)); }
  };
  // Pareto with minimum 1 and the module's convention: P(X > x) = x^(−α)
  function drawPareto(alpha, rng) { return Math.pow(1 - rng(), -1 / alpha); }
  function drawFrom(source, alpha, rng) { return source === 'pareto' ? drawPareto(alpha, rng) : DRAW[source](rng); }

  // Rolls of n dice: counts[sum − n] tallied over `rolls` rolls
  function simDice(n, rolls, rng, counts) {
    for (let i = 0; i < rolls; i++) {
      let s = 0;
      for (let d = 0; d < n; d++) s += drawDie(rng);
      counts[s - n]++;
    }
    return counts;
  }
  // `runs` sample means, each the average of n independent draws
  function sampleMeans(source, n, runs, rng, alpha) {
    const out = new Float64Array(runs);
    for (let r = 0; r < runs; r++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += drawFrom(source, alpha, rng);
      out[r] = s / n;
    }
    return out;
  }
  function quantileOf(sorted, q) {
    const at = (sorted.length - 1) * q;
    const lo = Math.floor(at), hi = Math.ceil(at);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
  }
  function spreadOf(values) {
    const sorted = Float64Array.from(values).sort();
    return { median: quantileOf(sorted, 0.5), iqr: quantileOf(sorted, 0.75) - quantileOf(sorted, 0.25) };
  }

  const SPREAD_MARKS = [10, 100, 1000];
  const SPREAD_RUNS = 4000;
  const SPREAD_SEEDS = { die: 8811, normal: 8813, cauchy: 8817, pareto: 8821 };
  const spreadCache = Object.create(null);
  // How far sample means scatter from one batch of draws to the next, at
  // each mark: deterministic (one seed per source and exponent).
  function spreadTable(source, alpha) {
    const key = source + ':' + alpha;
    if (spreadCache[key]) return spreadCache[key];
    const sums = new Float64Array(SPREAD_RUNS);
    const at = SPREAD_MARKS.map(function () { return new Float64Array(SPREAD_RUNS); });
    const rng = MP.rng(SPREAD_SEEDS[source] + (source === 'pareto' ? Math.round(alpha * 10) : 0));
    let mark = 0;
    for (let i = 1; i <= SPREAD_MARKS[SPREAD_MARKS.length - 1]; i++) {
      const here = mark < SPREAD_MARKS.length && SPREAD_MARKS[mark] === i;
      for (let r = 0; r < SPREAD_RUNS; r++) {
        sums[r] += drawFrom(source, alpha, rng);
        if (here) at[mark][r] = sums[r] / i;
      }
      if (here) mark++;
    }
    const table = { n: SPREAD_MARKS.slice(), iqr: [], median: [] };
    at.forEach(function (vals) {
      const s = spreadOf(vals);
      table.iqr.push(s.iqr);
      table.median.push(s.median);
    });
    spreadCache[key] = table;
    return table;
  }
  function spreadAt(source, alpha, n, field) {
    const t = spreadTable(source, alpha);
    const i = t.n.indexOf(n);
    return i < 0 ? NaN : t[field || 'iqr'][i];
  }
  // Printed on the page through data-calc: deterministic, so the checker can
  // re-run the same seeded simulation and compare.
  MP.defineCalc('dieSpread', function (n) { return spreadAt('die', 0, n, 'iqr'); });
  MP.defineCalc('normalSpread', function (n) { return spreadAt('normal', 0, n, 'iqr'); });
  MP.defineCalc('cauchySpread', function (n) { return spreadAt('cauchy', 0, n, 'iqr'); });
  MP.defineCalc('paretoSpread', function (alpha, n) { return spreadAt('pareto', alpha, n, 'iqr'); });
  MP.defineCalc('paretoSampleMed', function (alpha, n) { return spreadAt('pareto', alpha, n, 'median'); });

  // Multiplicative growth: each of k values is up^(ups − downs) over `rounds` fair coin flips
  function simMultiply(rounds, up, k, rng, values) {
    for (let b = 0; b < k; b++) {
      let h = 0;
      for (let r = 0; r < rounds; r++) h += rng() < 0.5 ? 1 : -1;
      values.push(Math.pow(up, h));
    }
    return values;
  }
  // Rich-get-richer: each new coin goes to an account picked with probability proportional to its balance
  function simRicher(balances, coins, rng) {
    let total = 0;
    for (let a = 0; a < balances.length; a++) total += balances[a];
    for (let c = 0; c < coins; c++) {
      let pick = rng() * total, a = 0;
      while (a < balances.length - 1 && pick >= balances[a]) { pick -= balances[a]; a++; }
      balances[a]++;
      total++;
    }
    return balances;
  }
  function newRicher(accounts) { return new Array(accounts).fill(1); }

  // Order statistics a heavy-tailed sample is read by
  function tailStats(values) {
    const sorted = Float64Array.from(values).sort();
    const len = sorted.length;
    let total = 0, top = 0;
    for (let i = 0; i < len; i++) total += sorted[i];
    for (let i = Math.floor(len * 0.8); i < len; i++) top += sorted[i];
    return {
      n: len, mean: total / len, median: quantileOf(sorted, 0.5), max: sorted[len - 1],
      top20: top / total, maxShare: sorted[len - 1] / total, sorted: sorted
    };
  }

  MP.register('08', {
    title: 'Normal & heavy-tailed distributions',
    placement: true,
    placementGens: [p8DiceVar, p8Share, p8ParetoTail, p8Moments, p8AvgCount],
    exercises: [
      { id: 'dist-zscore', gen: genDistZscore },
      { id: 'dist-empirical', gen: genDistEmpirical },
      { id: 'dist-percentile', gen: genDistPercentile },
      { id: 'dist-spread', gen: genDistSpread },
      { id: 'dist-lognormal', gen: genDistLognormal },
      { id: 'dist-pareto-tail', gen: genDistParetoTail },
      { id: 'dist-pareto-mean', gen: genDistParetoMean },
      { id: 'dist-top-share', gen: genDistTopShare },
      { id: 'dist-moments', gen: genDistMoments },
      { id: 'dist-clt-fate', gen: genDistCltFate },
      { id: 'dist-loglog-slope', gen: genDistLoglogSlope },
      { id: 'dist-mean-growth', gen: genDistMeanGrowth }
    ],
    sim: { dice: simDice, sampleMeans: sampleMeans, spreadTable: spreadTable, multiply: simMultiply, richer: simRicher, newRicher: newRicher, tailStats: tailStats }
  });

  /* ============================================================
     INTERACTIVE — browser only: the distribution explorer
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['08'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '08' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1251,
      pass: 4,
      next: '09'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 801,
      items: mod.exercises
    });

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    const ACCENT = css('--accent'), INK = css('--ink'), SOFT = css('--ink-soft'), FAINT = css('--ink-faint'), LINE = css('--line-soft');
    // a title at the left and a tag at the right share the top row of a plot; where the two would run
    // into each other, on a narrow canvas, each takes its shorter form, and then its shortest if one is given
    function topRow(P, title, titleShort, tag, tagShort, tagColor, shortest, tagSize) {
      const font = css('--font-ui');
      const wide = function (text, px) { P.ctx.font = px + 'px ' + font; return P.ctx.measureText(text).width; };
      const room = P.W - P.m.l - P.m.r - 24;   // 16 px from each end, 8 px between the two labels
      const size = tagSize || 10;
      const fits = function (pair) { return wide(pair[0], 11) + 8 + wide(pair[1], size) <= room; };
      let pair = [title, tag];
      if (!fits(pair)) pair = [titleShort, tagShort || tag];
      if (shortest && !fits(pair)) pair = shortest;
      P.label(pair[0], P.m.l + 8, P.m.t + 4, { size: 11, color: SOFT, mono: false });
      P.label(pair[1], P.W - P.m.r - 8, P.m.t + 4, { align: 'right', size: size, color: tagColor, mono: false });
    }

    const draw = {};
    let activeTab = 'dice';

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

    /* ----- Panel 1: Dice sums → the bell emerges ----- */
    const dice = { n: 5, rolls: 0, counts: new Array(26).fill(0) };
    const rdDiceN = document.getElementById('lab-dice-n');
    const rdDiceRolls = document.getElementById('lab-dice-rolls');
    const rdDiceMean = document.getElementById('lab-dice-mean');
    const rdDiceSd = document.getElementById('lab-dice-sd');
    const rdDiceWithin = document.getElementById('lab-dice-within');

    function diceReset() {
      dice.rolls = 0;
      dice.counts = new Array(5 * dice.n + 1).fill(0);
      draw.dice();
      readDice();
    }
    function diceRoll(k) {
      sim.dice(dice.n, k, Math.random, dice.counts);
      dice.rolls += k;
      draw.dice();
      readDice();
    }
    draw.dice = function () {
      const k = dice.n;
      const lo = k, hi = 6 * k;
      const mu = MP.diceMean(k), sd = MP.diceSd(k);
      const peakCurve = MP.normpdf(0) / sd;
      let peakEmp = 0;
      if (dice.rolls > 0) {
        for (let i = 0; i < dice.counts.length; i++) {
          const h = dice.counts[i] / dice.rolls;
          if (h > peakEmp) peakEmp = h;
        }
      }
      const top = Math.max(peakCurve, peakEmp) * 1.18;
      const P = MPUI.plot.frame(document.getElementById('lab-dice'), { height: 280, margin: { l: 48, r: 16, t: 18, b: 30 } });
      P.setDomain(lo - 0.8, hi + 0.8, 0, top);
      P.clear();
      P.grid();

      // ±1 sd guide lines
      [-1, 1].forEach(function (s) {
        const xv = mu + s * sd;
        if (xv >= lo - 0.5 && xv <= hi + 0.5) {
          P.line([{ x: xv, y: 0 }, { x: xv, y: top }], { color: LINE, width: 1.2, dash: [4, 4] });
        }
      });

      // Empirical bars
      const ctx = P.ctx;
      if (dice.rolls > 0) {
        const span = hi - lo + 1;
        const pad = span > 40 ? 0.08 : 0.16;
        ctx.fillStyle = INK;
        for (let i = 0; i < dice.counts.length; i++) {
          const h = dice.counts[i] / dice.rolls;
          if (!h) continue;
          const x0 = P.sx(lo + i - 0.5 + pad), x1 = P.sx(lo + i + 0.5 - pad);
          ctx.fillRect(x0, P.sy(h), Math.max(1.5, x1 - x0), P.sy(0) - P.sy(h));
        }
      }

      // Normal density overlay with matching mean and sd
      const pts = [];
      for (let j = 0; j <= 200; j++) {
        const x = (lo - 0.6) + (j / 200) * (hi - lo + 1.2);
        pts.push({ x: x, y: MP.normpdf((x - mu) / sd) / sd });
      }
      P.line(pts, { color: ACCENT, width: 2.2 });
      const sumOf = 'sum of ' + MP.fmt(k) + (k === 1 ? ' die' : ' dice');
      topRow(P, sumOf, sumOf, 'normal curve (same μ, σ)', 'normal curve', ACCENT, null, 11);
      P.aria('Histogram of ' + dice.rolls + ' rolls of ' + k + ' dice with mean ' + MP.fmt(mu, 4) + ' and standard deviation ' + MP.fmt(sd, 4) + ', overlaid with the matching normal curve.');
    };
    function readDice() {
      const k = dice.n;
      const mu = MP.diceMean(k), sd = MP.diceSd(k);
      rdDiceN.textContent = MP.fmt(k);
      rdDiceRolls.textContent = MP.fmt(dice.rolls);
      rdDiceMean.textContent = MP.fmt(mu, 4);
      rdDiceSd.textContent = MP.fmt(sd, 4);
      if (dice.rolls > 0) {
        let inside = 0;
        for (let i = 0; i < dice.counts.length; i++) {
          if (Math.abs((k + i) - mu) <= sd) inside += dice.counts[i];
        }
        rdDiceWithin.textContent = MP.fmt(100 * inside / dice.rolls, 3) + '% (normal: ' + MP.fmt(100 * withinShare(1), 4) + '%)';
      } else {
        rdDiceWithin.textContent = '—';
      }
    }
    document.querySelectorAll('[data-dn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dice.n = Number(btn.getAttribute('data-dn'));
        document.querySelectorAll('[data-dn]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        diceReset();
        diceRoll(2000);
      });
    });
    document.querySelectorAll('[data-roll]').forEach(function (btn) {
      btn.addEventListener('click', function () { diceRoll(Number(btn.getAttribute('data-roll'))); });
    });
    document.getElementById('lab-dice-reset').addEventListener('click', diceReset);

    /* ----- Panel 2: Heavy tails — multiplicative growth, Pareto, rich-get-richer ----- */
    const tails = {
      source: 'pareto',
      axes: 'loglog',
      rounds: 24,
      alpha: 1.5,
      values: [],
      balances: sim.newRicher(200),
      runMean: [],
      runMed: []
    };
    const rdTailK = document.getElementById('lab-tails-k');
    const rdTailMean = document.getElementById('lab-tails-mean');
    const rdTailMed = document.getElementById('lab-tails-median');
    const rdTailMax = document.getElementById('lab-tails-max');
    const rdTailTop20 = document.getElementById('lab-tails-top20');
    const rdTailMaxShare = document.getElementById('lab-tails-maxshare');
    const roundsCtl = document.getElementById('lab-tails-rounds-ctl');
    const alphaCtl = document.getElementById('lab-tails-alpha-ctl');

    function syncTailControls() {
      roundsCtl.style.display = tails.source === 'multiply' ? '' : 'none';
      alphaCtl.style.display = tails.source === 'pareto' ? '' : 'none';
    }
    function rebuildRunning() {
      const vals = tails.source === 'richer' ? tails.balances : tails.values;
      tails.runMean = [];
      tails.runMed = [];
      if (!vals.length) return;
      let sum = 0;
      const step = Math.max(1, Math.floor(vals.length / 240));
      const seen = [];
      for (let i = 0; i < vals.length; i++) {
        sum += vals[i];
        seen.push(vals[i]);
        if ((i + 1) % step === 0 || i === vals.length - 1) {
          const sorted = Float64Array.from(seen).sort();
          tails.runMean.push({ x: i + 1, y: sum / (i + 1) });
          tails.runMed.push({ x: i + 1, y: quantileOf(sorted, 0.5) });
        }
      }
    }
    function tailsReset() {
      tails.values = [];
      tails.balances = sim.newRicher(200);
      tails.runMean = [];
      tails.runMed = [];
      draw.tails();
      readTails();
    }
    function tailsDraw(k) {
      if (tails.source === 'pareto') {
        for (let i = 0; i < k; i++) tails.values.push(drawPareto(tails.alpha, Math.random));
      } else if (tails.source === 'multiply') {
        sim.multiply(tails.rounds, 1.35, k, Math.random, tails.values);
      } else {
        sim.richer(tails.balances, k, Math.random);
      }
      rebuildRunning();
      draw.tails();
      readTails();
    }
    draw.tails = function () {
      const vals = tails.source === 'richer' ? tails.balances : tails.values;
      const S = MPUI.plot.frame(document.getElementById('lab-tails-surv'), { height: 260, margin: { l: 54, r: 16, t: 18, b: 30 } });
      if (!vals.length) {
        S.setDomain(0, 10, 0, 1);
        S.clear();
        S.grid();
        S.aria('Survival curve: no draws yet.');
      } else {
        const st = sim.tailStats(vals);
        const sorted = st.sorted;
        const len = sorted.length;
        // Sample at most 300 points along the empirical survival curve P(X >= x)
        const pts = [];
        const step = Math.max(1, Math.floor(len / 300));
        for (let i = 0; i < len; i += step) {
          const x = sorted[i], p = (len - i) / len;
          if (x > 0 && p > 0) pts.push({ x: x, y: p });
        }
        if (sorted[len - 1] > 0) pts.push({ x: sorted[len - 1], y: 1 / len });

        if (tails.axes === 'loglog') {
          const logPts = pts.map(function (pt) { return { x: Math.log10(pt.x), y: Math.log10(pt.y) }; });
          const xMin = logPts[0].x, xMax = Math.max(xMin + 0.5, logPts[logPts.length - 1].x);
          const yMin = Math.min(-1, logPts[logPts.length - 1].y - 0.15);
          S.setDomain(xMin - 0.08, xMax + 0.1, yMin, 0.08);
          S.clear();
          S.grid();
          if (tails.source === 'pareto') {
            const ref = [];
            for (let j = 0; j <= 80; j++) {
              const lx = xMin + (j / 80) * (xMax - xMin);
              const ly = -tails.alpha * lx;
              if (ly >= yMin) ref.push({ x: lx, y: ly });
            }
            S.line(ref, { color: FAINT, width: 1.4, dash: [6, 4] });
          }
          S.line(logPts, { color: ACCENT, width: 2 });
          if (tails.source === 'pareto') topRow(S, 'log10 P(X ≥ x) vs log10 x', 'P(X ≥ x), log-log', 'exact slope −' + MP.fmt(tails.alpha), null, FAINT);
          else S.label('log10 P(X ≥ x) vs log10 x', S.m.l + 8, S.m.t + 4, { size: 11, color: SOFT, mono: false });
        } else {
          const cut = quantileOf(sorted, 0.99);
          const xMin = Math.min(0, sorted[0]), xMax = Math.max(cut * 1.1, sorted[0] + 1);
          S.setDomain(xMin, xMax, 0, 1.05);
          S.clear();
          S.grid();
          S.line(pts.filter(function (pt) { return pt.x <= xMax; }), { color: ACCENT, width: 2 });
          const long = 'P(X ≥ x) on linear axes (to 99th percentile)';
          S.ctx.font = '11px ' + css('--font-ui');
          S.label(S.ctx.measureText(long).width <= S.W - S.m.l - S.m.r - 16 ? long : 'linear axes, to 99th percentile', S.m.l + 8, S.m.t + 4, { size: 11, color: SOFT, mono: false });
        }
        S.aria('Survival plot for ' + tails.source + ' after ' + len + ' values, mean ' + MP.fmt(st.mean, 4) + ', median ' + MP.fmt(st.median, 4) + ', top 20% hold ' + MP.fmt(100 * st.top20, 3) + '%.');
      }

      const R = MPUI.plot.frame(document.getElementById('lab-tails-run'), { height: 210, margin: { l: 54, r: 16, t: 18, b: 28 } });
      if (!tails.runMean.length) {
        R.setDomain(0, 100, 0, 10);
        R.clear();
        R.grid();
        R.aria('Running average vs running median: no draws yet.');
      } else {
        let hiY = 1;
        tails.runMean.forEach(function (pt) { if (pt.y > hiY) hiY = pt.y; });
        tails.runMed.forEach(function (pt) { if (pt.y > hiY) hiY = pt.y; });
        const maxX = tails.runMean[tails.runMean.length - 1].x;
        R.setDomain(0, Math.max(10, maxX), 0, hiY * 1.15);
        R.clear();
        R.grid();
        if (tails.source === 'pareto' && tails.alpha > 1) {
          const tm = MP.paretoMean(tails.alpha, 1);
          if (tm <= hiY * 1.15) R.line([{ x: 0, y: tm }, { x: maxX, y: tm }], { color: FAINT, width: 1.2, dash: [5, 4] });
        }
        R.line(tails.runMed, { color: INK, width: 1.8 });
        R.line(tails.runMean, { color: ACCENT, width: 2 });
        R.label('running mean (orange) vs median (ink)', R.m.l + 8, R.m.t + 4, { size: 11, color: SOFT, mono: false });
        R.aria('Running sample mean compared with running median across ' + maxX + ' items.');
      }
    };
    function readTails() {
      const vals = tails.source === 'richer' ? tails.balances : tails.values;
      if (!vals.length) {
        rdTailK.textContent = '0';
        rdTailMean.textContent = rdTailMed.textContent = rdTailMax.textContent = rdTailTop20.textContent = rdTailMaxShare.textContent = '—';
        return;
      }
      const st = sim.tailStats(vals);
      rdTailK.textContent = MP.fmt(st.n);
      rdTailMean.textContent = MP.fmt(st.mean, 4);
      rdTailMed.textContent = MP.fmt(st.median, 4);
      rdTailMax.textContent = MP.fmt(st.max, 4);
      rdTailTop20.textContent = MP.fmt(100 * st.top20, 3) + '%';
      rdTailMaxShare.textContent = MP.fmt(100 * st.maxShare, 3) + '%';
    }

    document.querySelectorAll('[data-tail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        tails.source = btn.getAttribute('data-tail');
        document.querySelectorAll('[data-tail]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        syncTailControls();
        tailsReset();
        tailsDraw(tails.source === 'richer' ? 4000 : 2000);
      });
    });
    document.querySelectorAll('[data-axes]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        tails.axes = btn.getAttribute('data-axes');
        document.querySelectorAll('[data-axes]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        draw.tails();
      });
    });
    document.querySelectorAll('[data-draw]').forEach(function (btn) {
      btn.addEventListener('click', function () { tailsDraw(Number(btn.getAttribute('data-draw'))); });
    });
    document.getElementById('lab-tails-reset').addEventListener('click', tailsReset);
    const roundsSlider = document.getElementById('lab-tails-rounds');
    roundsSlider.addEventListener('input', function () {
      tails.rounds = Number(roundsSlider.value);
      document.getElementById('lab-tails-rounds-val').textContent = MP.fmt(tails.rounds);
      tailsReset();
      tailsDraw(2000);
    });
    const tailAlphaSlider = document.getElementById('lab-tails-alpha');
    tailAlphaSlider.addEventListener('input', function () {
      tails.alpha = Number(tailAlphaSlider.value);
      document.getElementById('lab-tails-alpha-val').textContent = MP.fmt(tails.alpha);
      tailsReset();
      tailsDraw(2000);
    });

    /* ----- Panel 3: Sample means — when the central limit theorem holds and when it breaks ----- */
    const means = { source: 'pareto', alpha: 1.5, seed: 8901, paths: [], marks: [10, 30, 100, 300, 1000], iqrs: [] };
    const meansAlphaCtl = document.getElementById('lab-means-alpha-ctl');
    const rdMeansS10 = document.getElementById('lab-means-s10');
    const rdMeansS100 = document.getElementById('lab-means-s100');
    const rdMeansS1000 = document.getElementById('lab-means-s1000');
    const rdMeansSlope = document.getElementById('lab-means-slope');

    function runMeans() {
      meansAlphaCtl.style.display = means.source === 'pareto' ? '' : 'none';
      const rng = MP.rng(means.seed);
      // 5 running-mean trajectories up to n = 1000
      means.paths = [];
      for (let p = 0; p < 5; p++) {
        const pts = [];
        let sum = 0;
        for (let i = 1; i <= 1000; i++) {
          sum += drawFrom(means.source, means.alpha, rng);
          if (i <= 40 || i % 5 === 0) pts.push({ x: i, y: sum / i });
        }
        means.paths.push(pts);
      }
      // Spread (IQR) across 600 independent batches at each mark
      const runs = 600;
      const sums = new Float64Array(runs);
      means.iqrs = [];
      let mIdx = 0;
      for (let i = 1; i <= 1000; i++) {
        const here = mIdx < means.marks.length && means.marks[mIdx] === i;
        for (let r = 0; r < runs; r++) {
          sums[r] += drawFrom(means.source, means.alpha, rng);
        }
        if (here) {
          const vals = new Float64Array(runs);
          for (let r = 0; r < runs; r++) vals[r] = sums[r] / i;
          means.iqrs.push(spreadOf(vals).iqr);
          mIdx++;
        }
      }
      draw.means();
      readMeans();
    }
    draw.means = function () {
      const P = MPUI.plot.frame(document.getElementById('lab-means-paths'), { height: 230, margin: { l: 54, r: 16, t: 18, b: 28 } });
      // Trim extreme vertical spikes at the 98th percentile so structure stays readable
      const allY = [];
      means.paths.forEach(function (pts) { pts.forEach(function (pt) { allY.push(pt.y); }); });
      const sY = Float64Array.from(allY).sort();
      let yLo = quantileOf(sY, 0.01), yHi = quantileOf(sY, 0.99);
      if (yHi - yLo < 1e-6) { yLo -= 1; yHi += 1; }
      const pad = 0.14 * (yHi - yLo);
      P.setDomain(0, 1000, yLo - pad, yHi + pad);
      P.clear();
      P.grid();
      // True mean reference line when one exists
      const trueMean = means.source === 'die' ? 3.5 : means.source === 'normal' ? 0
        : (means.source === 'pareto' && means.alpha > 1 ? MP.paretoMean(means.alpha, 1) : null);
      if (trueMean !== null && trueMean >= yLo - pad && trueMean <= yHi + pad) {
        P.line([{ x: 0, y: trueMean }, { x: 1000, y: trueMean }], { color: FAINT, width: 1.4, dash: [6, 4] });
      }
      means.paths.forEach(function (pts, idx) {
        P.line(pts, { color: idx === 0 ? ACCENT : SOFT, width: idx === 0 ? 2 : 1.1 });
      });
      topRow(P, 'five running sample means (n = 1 to 1000)', 'five running sample means',
        trueMean === null ? 'no finite mean' : 'true mean ' + MP.fmt(trueMean, 3), null, FAINT,
        ['five running means', trueMean === null ? 'no finite mean' : 'true mean ' + MP.fmt(trueMean, 3)]);
      P.aria('Five running sample means for ' + means.source + ' over 1000 draws.');

      // Log-log spread vs n with 1/√n guide
      const S = MPUI.plot.frame(document.getElementById('lab-means-spread'), { height: 220, margin: { l: 54, r: 16, t: 18, b: 30 } });
      const pts = means.marks.map(function (m, i) { return { x: Math.log10(m), y: Math.log10(Math.max(1e-6, means.iqrs[i])) }; });
      const guide = means.marks.map(function (m) {
        return { x: Math.log10(m), y: Math.log10(Math.max(1e-6, means.iqrs[0])) - 0.5 * Math.log10(m / means.marks[0]) };
      });
      let lyMin = Infinity, lyMax = -Infinity;
      pts.concat(guide).forEach(function (pt) { if (pt.y < lyMin) lyMin = pt.y; if (pt.y > lyMax) lyMax = pt.y; });
      S.setDomain(0.9, 3.1, lyMin - 0.2, lyMax + 0.2);
      S.clear();
      S.grid();
      S.line(guide, { color: FAINT, width: 1.4, dash: [6, 4] });
      S.line(pts, { color: ACCENT, width: 2.2 });
      pts.forEach(function (pt) { S.dot(pt.x, pt.y, { r: 3.5, fill: ACCENT }); });
      topRow(S, 'log10 spread (IQR) vs log10 n', 'spread (IQR) vs n, log-log', 'dashed: 1/√n (slope −0.5)', 'dashed: 1/√n', FAINT);
      S.aria('Log-log plot of interquartile range of sample means against sample size n = 10 to 1000, compared with the 1 over root n reference.');
    };
    function readMeans() {
      rdMeansS10.textContent = MP.fmt(means.iqrs[0], 3);
      rdMeansS100.textContent = MP.fmt(means.iqrs[2], 3);
      rdMeansS1000.textContent = MP.fmt(means.iqrs[4], 3);
      const slope = (Math.log10(means.iqrs[4]) - Math.log10(means.iqrs[0])) / 2;
      rdMeansSlope.textContent = MP.fmt(slope, 3);
    }
    document.querySelectorAll('[data-source]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        means.source = btn.getAttribute('data-source');
        document.querySelectorAll('[data-source]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        runMeans();
      });
    });
    const meansAlphaSlider = document.getElementById('lab-means-alpha');
    meansAlphaSlider.addEventListener('input', function () {
      means.alpha = Number(meansAlphaSlider.value);
      document.getElementById('lab-means-alpha-val').textContent = MP.fmt(means.alpha);
      runMeans();
    });
    document.getElementById('lab-means-rerun').addEventListener('click', function () {
      means.seed += 17;
      runMeans();
    });

    /* ----- Panel 4: Log-log detective — lognormal vs Pareto over a window ----- */
    const fit = { axes: 'loglog', sigma: 1.0, alpha: 1.5, x1: 3, x2: 30 };
    const rdLnSlope = document.getElementById('lab-fit-ln-slope');
    const rdLnR2 = document.getElementById('lab-fit-ln-r2');
    const rdPSlope = document.getElementById('lab-fit-p-slope');
    const rdPR2 = document.getElementById('lab-fit-p-r2');

    draw.fit = function () {
      const F = MPUI.plot.frame(document.getElementById('lab-fit'), { height: 290, margin: { l: 54, r: 16, t: 18, b: 30 } });
      const res = MP.lnTailFit(0, fit.sigma, fit.x1, fit.x2);
      const N = 160;
      const lnPts = [], pPts = [], linePts = [];
      const lx1 = Math.log10(fit.x1), lx2 = Math.log10(fit.x2);
      if (fit.axes === 'loglog') {
        for (let k = 0; k <= N; k++) {
          const lx = lx1 + (k / N) * (lx2 - lx1);
          const x = Math.pow(10, lx);
          const lns = MP.lntail(x, 0, fit.sigma);
          const ps = MP.paretoTail(fit.alpha, 1, x);
          if (lns > 0) lnPts.push({ x: lx, y: Math.log10(lns) });
          if (ps > 0) pPts.push({ x: lx, y: Math.log10(ps) });
          // Least-squares line converted from natural log to base-10 log
          const fitLy = (res.intercept + res.slope * Math.log(x)) / Math.LN10;
          linePts.push({ x: lx, y: fitLy });
        }
        let yMin = Infinity, yMax = -Infinity;
        lnPts.concat(pPts).forEach(function (pt) { if (pt.y < yMin) yMin = pt.y; if (pt.y > yMax) yMax = pt.y; });
        F.setDomain(lx1 - 0.05, lx2 + 0.05, yMin - 0.25, yMax + 0.25);
        F.clear();
        F.grid();
        F.line(pPts, { color: INK, width: 2 });
        F.line(lnPts, { color: ACCENT, width: 2.2 });
        F.line(linePts, { color: SOFT, width: 1.3, dash: [5, 4] });
        topRow(F, 'log10 P(X > x) over x ∈ [' + MP.fmt(fit.x1) + ', ' + MP.fmt(fit.x2) + ']', 'log10 P(X > x)',
          'lognormal (orange) + line fit, Pareto (ink)', 'lognormal (orange), Pareto (ink)', ACCENT, ['log P(X > x)', 'orange lognormal, ink Pareto']);
      } else {
        for (let k = 0; k <= N; k++) {
          const x = fit.x1 + (k / N) * (fit.x2 - fit.x1);
          lnPts.push({ x: x, y: MP.lntail(x, 0, fit.sigma) });
          pPts.push({ x: x, y: MP.paretoTail(fit.alpha, 1, x) });
        }
        const yMax = Math.max(lnPts[0].y, pPts[0].y) * 1.1;
        F.setDomain(fit.x1, fit.x2, 0, yMax);
        F.clear();
        F.grid();
        F.line(pPts, { color: INK, width: 2 });
        F.line(lnPts, { color: ACCENT, width: 2.2 });
        F.label('P(X > x) on linear axes over [' + MP.fmt(fit.x1) + ', ' + MP.fmt(fit.x2) + ']', F.m.l + 8, F.m.t + 4, { size: 11, color: SOFT, mono: false });
      }
      rdLnSlope.textContent = MP.fmt(res.slope, 4);
      rdLnR2.textContent = MP.fmt(res.r2, 5);
      rdPSlope.textContent = MP.fmt(-fit.alpha, 4);
      rdPR2.textContent = '1';
      F.aria('Survival curves of lognormal (sigma ' + MP.fmt(fit.sigma) + ') and Pareto (alpha ' + MP.fmt(fit.alpha) + ') over ' + fit.x1 + ' to ' + fit.x2 +
        '. Lognormal straight-line fit has slope ' + MP.fmt(res.slope, 4) + ' and r squared ' + MP.fmt(res.r2, 5) + '; Pareto has constant slope ' + MP.fmt(-fit.alpha, 4) + '.');
    };
    document.querySelectorAll('[data-fit-axes]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        fit.axes = btn.getAttribute('data-fit-axes');
        document.querySelectorAll('[data-fit-axes]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        draw.fit();
      });
    });
    const fitSigma = document.getElementById('lab-fit-sigma');
    fitSigma.addEventListener('input', function () {
      fit.sigma = Number(fitSigma.value);
      document.getElementById('lab-fit-sigma-val').textContent = MP.fmt(fit.sigma);
      draw.fit();
    });
    const fitAlpha = document.getElementById('lab-fit-alpha');
    fitAlpha.addEventListener('input', function () {
      fit.alpha = Number(fitAlpha.value);
      document.getElementById('lab-fit-alpha-val').textContent = MP.fmt(fit.alpha);
      draw.fit();
    });
    document.querySelectorAll('[data-fit-window]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const parts = btn.getAttribute('data-fit-window').split(',').map(Number);
        fit.x1 = parts[0]; fit.x2 = parts[1];
        document.querySelectorAll('[data-fit-window]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        draw.fit();
      });
    });

    /* ----- arrive with every experiment populated ----- */
    syncTailControls();
    diceRoll(2000);
    tailsDraw(2000);
    runMeans();
    draw.fit();
    draw.dice();

    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
