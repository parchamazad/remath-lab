/* ============================================================
   Remath Lab module 10 — Feedback & epidemics.
   Pure part (simulations, generators, answers, solutions) is
   defined for every environment; the headless checker runs it
   without DOM and recomputes every answer and every simulation
   through its own implementations (its own Runge–Kutta loop, its
   own root-finding for the final size and for the incidence peak,
   its own delayed loop and its own replay of the chance outbreak).
   The interactive wiring below the guard is browser-only: the
   feedback and epidemic lab.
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
  // A value with no short decimal (ln 2 ÷ k and the like): four significant digits
  function about(v, unit) { return n('≈ ' + fmt(v, 4) + ' ' + unit); }
  // A length of time whose unit has two forms: "1 day" and "2 days" alike
  function dur(v, U) { return n(fix(v) + ' ' + (v === 1 ? U[0] : U[1])); }
  function durAbout(v, U) { return n('≈ ' + fmt(v, 4) + ' ' + (Number(v.toPrecision(4)) === 1 ? U[0] : U[1])); }
  // ln 2 at six significant digits, so a hand computation from it agrees
  const LN2 = fmt(Math.LN2, 6);
  // A formula hint is a seeded coin flip: about half the prompts state
  // the rule the question tests, the rest leave it to the solution,
  // which always shows it (checker rule FH).
  function wantsHint(rng) { return rng() < 0.5; }
  const PCT = ' (Give it as a percentage.)';
  const PURE = ' (It is a pure number.)';

  /* ---------- the SIR model, in shares of a population ----------
     s, i and r are the shares of the population susceptible, infectious
     and removed (recovered). While infectious, a person passes the
     infection on at rate β × s and recovers at rate γ:
       ds/dt = −β·s·i,   di/dt = β·s·i − γ·i,   dr/dt = γ·i
     γ is 1 ÷ the infectious period, and R₀ is β ÷ γ. With γ = 0 nobody
     recovers: that is the SI model. One run is recorded at every step of
     the fixed step dt. */
  function sirRun(beta, gamma, i0, dt, tMax) {
    const s = [1 - i0], i = [i0], r = [0], t = [0], inc = [beta * (1 - i0) * i0];
    let S = 1 - i0, I = i0, R = 0, gap = 0;
    const flow = function (S, I) { return beta * S * I; };
    const steps = Math.round(tMax / dt);
    for (let k = 1; k <= steps; k++) {
      // one classical Runge–Kutta step
      const f1 = flow(S, I), g1 = gamma * I;
      const f2 = flow(S - dt / 2 * f1, I + dt / 2 * (f1 - g1)), g2 = gamma * (I + dt / 2 * (f1 - g1));
      const f3 = flow(S - dt / 2 * f2, I + dt / 2 * (f2 - g2)), g3 = gamma * (I + dt / 2 * (f2 - g2));
      const f4 = flow(S - dt * f3, I + dt * (f3 - g3)), g4 = gamma * (I + dt * (f3 - g3));
      const dS = -dt / 6 * (f1 + 2 * f2 + 2 * f3 + f4);
      const dI = dt / 6 * ((f1 - g1) + 2 * (f2 - g2) + 2 * (f3 - g3) + (f4 - g4));
      const dR = dt / 6 * (g1 + 2 * g2 + 2 * g3 + g4);
      S += dS; I += dI; R += dR;
      gap = Math.max(gap, Math.abs(S + I + R - 1));
      t.push(k * dt); s.push(S); i.push(I); r.push(R); inc.push(flow(S, I));
    }
    let kI = 0, kInc = 0;
    for (let k = 0; k < i.length; k++) {
      if (i[k] > i[kI]) kI = k;
      if (inc[k] > inc[kInc]) kInc = k;
    }
    // Where a curve really turns, between its samples: a parabola through the largest sample and
    // its two neighbours places the turning point, and the other curves are read there. Without
    // this the peak would sit on the step's grid, a little before or after the true one.
    const turn = function (k, arr) {
      if (k === 0 || k === arr.length - 1) return { t: t[k], top: arr[k], s: s[k], i: i[k], inc: inc[k] };
      const a = arr[k - 1], b = arr[k], c = arr[k + 1], den = a - 2 * b + c;
      if (den >= 0) return { t: t[k], top: b, s: s[k], i: i[k], inc: inc[k] };
      const u = Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den));            // how far past the sample, in steps
      const at = function (v) { return u >= 0 ? v[k] + u * (v[k + 1] - v[k]) : v[k] + u * (v[k] - v[k - 1]); };
      return { t: t[k] + u * dt, top: b - (a - c) * (a - c) / (8 * den), s: at(s), i: at(i), inc: at(inc) };
    };
    const pI = turn(kI, i), pC = turn(kInc, inc);
    return {
      t: t, s: s, i: i, r: r, inc: inc, dt: dt,
      peakI: pI.top, tPeakI: pI.t, sPeakI: pI.s,
      peakInc: pC.top, tPeakInc: pC.t, sPeakInc: pC.s,
      final: r[r.length - 1], left: i[i.length - 1], gap: gap
    };
  }

  // A whole outbreak: the run is lengthened until hardly anyone is left infectious
  // (or nothing ever grew), so that its final size is the outbreak's and not a
  // snapshot's. The first guess at the length grows with R₀ ÷ (R₀ − 1), which is
  // how long a slow outbreak takes to get going.
  function sirSolve(beta, gamma, i0, dt) {
    const R0 = beta / gamma;
    let tMax = R0 > 1 ? Math.round(60 * R0 / (R0 - 1) + 40) : 80;
    for (let k = 0; k < 8; k++) {
      const run = sirRun(beta, gamma, i0, dt, tMax);
      if (run.left < 1e-10 || run.peakI < 1e-9) return run;
      tMax *= 2;
    }
    return sirRun(beta, gamma, i0, dt, tMax);
  }

  // The share of the population infected over the whole outbreak (its
  // "final size"), starting from i0: s∞ = s₀·e^(−R₀·(s₀ − s∞)) has, for
  // R₀·s₀ above 1, a second root besides s₀; found by bisection.
  function sirFinal(R0, i0) {
    const s0 = 1 - (i0 || 0);
    if (R0 * s0 <= 1) return 1 - s0;
    const f = function (s) { return s - s0 * Math.exp(-R0 * (s0 - s)); };
    let lo = 1e-15, hi = s0 * (1 - 1e-14);
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) hi = mid; else lo = mid;
    }
    return 1 - lo;
  }

  // The share still susceptible when the number infected is at its peak:
  // new infections balance recoveries where β·s = γ.
  function sirPeakS(R0) { return 1 / R0; }
  // …and the peak itself (starting from a trace of infection)
  function sirPeakI(R0) { return 1 - 1 / R0 - Math.log(R0) / R0; }

  // The share still susceptible when the new infections per day (β·s·i)
  // peak. They peak where s − i = 1 ÷ R₀, and along the way
  // i = C − s + (1 ÷ R₀)·ln s with C = i₀ + s₀ − (1 ÷ R₀)·ln s₀: solve
  // 2·R₀·s − R₀·C + ln s − 1 = 0 between 1 ÷ R₀ and s₀.
  function sirIncPeakS(R0, i0) {
    const s0 = 1 - (i0 || 0), C = (i0 || 0) + s0 - Math.log(s0) / R0;
    if (R0 * s0 <= 1) return s0;
    const F = function (s) { return 2 * R0 * s - R0 * C - Math.log(s) - 1; };
    let lo = 1 / R0, hi = s0 * (1 - 1e-14);
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (F(mid) < 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // While nearly everyone is susceptible, the number infected grows like
  // (β − γ)·I: it doubles every ln 2 ÷ (β − γ).
  function sirDoubling(beta, gamma) { return Math.LN2 / (beta - gamma); }

  // The number of new infections one infection causes right now, the
  // effective reproduction number: R₀ times the share still susceptible.
  function rEff(R0, share) { return R0 * share; }

  // SI, without recovery: di/dt = β·i·(1 − i), exactly the logistic curve.
  function siCurve(beta, i0, t) { return 1 / (1 + (1 / i0 - 1) * Math.exp(-beta * t)); }

  /* ---------- a feedback loop acting on an error ----------
     e is the gap between a set value and the actual one. At each step the
     loop changes the error by `gain` times the error it measured `delay`
     steps before the step it is about to take (and it had measured nothing
     before the start): with the same sign in a reinforcing loop, with the
     opposite sign in a balancing one. Returns e₀ … e_steps. */
  function loopRun(kind, gain, delay, steps, e0) {
    const e = [e0];
    for (let k = 1; k <= steps; k++) {
      const seen = k - 1 - delay;
      const past = seen < 0 ? 0 : e[seen];
      e.push(e[k - 1] + (kind === 'reinforcing' ? gain : -gain) * past);
    }
    return e;
  }
  // how often the error changes sign (zero to zero does not count)
  function loopSignChanges(e) {
    let changes = 0, last = 0;
    e.forEach(function (v) {
      const sgn = v > 0 ? 1 : v < 0 ? -1 : 0;
      if (sgn && last && sgn !== last) changes++;
      if (sgn) last = sgn;
    });
    return changes;
  }
  // what a loop does: grows, settles, settles after overshooting, or keeps oscillating.
  // Decided on a long run, because swings that will die out can die out slowly: a gain of 0.6
  // with a delay of 2 loses under one per cent a swing, and is still large after 36 steps.
  // A balancing loop's swings die out only while the gain is below 2 sin(π ÷ (2(2d + 1))).
  function loopVerdict(kind, gain, delay, e0) {
    if (kind === 'reinforcing') return 'grows';
    const far = loopRun('balancing', gain, delay, 3200, e0);
    const amp = function (a, b) { let m = 0; for (let k = a; k <= b; k++) m = Math.max(m, Math.abs(far[k])); return m; };
    if (amp(3000, 3200) < 1e-9 * e0) return loopSignChanges(far) ? 'settles after overshooting' : 'settles';
    return 'oscillates';       // never crossing is not settling when the error is as large as ever
  }

  /* ---------- one case in a large town: chance decides ----------
     Who infects whom is drawn at random. With S susceptible and I
     infectious among N people, the next event is an infection at rate
     β·I·S ÷ N or a recovery at rate γ·I; the waiting time to the next
     event is exponential, so infectious periods are exponentially
     distributed (some short, a few long). A run that reaches `big`
     infectious people at once has taken off; one that reaches none has
     died out. Each event uses two draws from rng. */
  function outbreakRun(beta, gamma, rng, big, N) {
    big = big || 40;
    N = N || 100000;
    let S = N - 1, I = 1, T = 0, most = 1;
    const events = [];
    while (I > 0 && I < big) {
      const infect = beta * I * S / N, rec = gamma * I, total = infect + rec;
      const dt = -Math.log(rng()) / total;
      T += dt;
      if (rng() * total < infect) { S--; I++; events.push({ dt: dt, kind: 'infect' }); }
      else { I--; events.push({ dt: dt, kind: 'recover' }); }
      if (I > most) most = I;
    }
    return { events: events, tookOff: I >= big, extinct: I === 0, t: T, most: most };
  }
  // the share of `runs` runs (seeds seed, seed + 1, …) from one case that take off
  function outbreakChance(beta, gamma, runs, seed, big) {
    let tookOff = 0;
    for (let k = 0; k < runs; k++) if (outbreakRun(beta, gamma, MP.rng(seed + k), big).tookOff) tookOff++;
    return tookOff / runs;
  }
  // what the theory says for a run counted as taken off once `big` people are infectious at once: the chance
  // that the chain of cases from one reaches that size before dying out (a birth-and-death walk on the count
  // of infectious people, by gambler's ruin). Above 1 it is a hair above the rule 1 − 1 ÷ R₀ and comes down
  // to it as the take-off size grows; at exactly 1 it is one run in `big`; below it, a small chance indeed.
  function outbreakTheory(R0, big) {
    big = big || 40;
    if (R0 === 1) return 1 / big;
    return Math.max(0, (1 - 1 / R0) / (1 - Math.pow(R0, -big)));
  }

  /* ============================================================
     EXERCISES
     ============================================================ */

  // Every disease in this module is invented: R₀ depends on how people
  // mix, so a number for a real one would need its setting and a source.
  const DISEASES = ['Harbour fever', 'Cobalt cough', 'Lantern rash', 'Saltmarsh fever', 'Emberpox', 'Willow ague', 'Glasshouse fever', 'Thistle sneeze'];
  const PLACES = ['a town', 'a city', 'an island', 'a garrison', 'a campus', 'a fishing port'];

  /* ---------- Practice 1 — reinforcing or balancing? (outcome drill) ----------
     A described loop and the two names as options: nothing in the wording
     names the answer; only the direction of the loop does. */
  const FB_KINDS = ['reinforcing', 'balancing'];
  const FB_LOOPS = [
    ['reinforcing', [12, 20, 30, 45, 60, 80], function (x) { return 'A rumour has reached ' + pure(x, 4) + ' people in an office, and the more have heard it, the more retell it'; }],
    ['reinforcing', [200, 400, 600, 800, 1200], function (x) { return 'A savings account holds ' + n(fmt(x) + ' dollars') + ', and the more it holds, the more interest it adds each year'; }],
    ['reinforcing', [2, 3, 5, 8, 10], function (x) { return 'A loudspeaker feeds ' + n(fmt(x) + ' watts') + ' into a microphone that picks the sound up and feeds it back to the same speaker'; }],
    ['reinforcing', [30, 50, 80, 120, 200], function (x) { return pure(x, 4) + ' people have withdrawn their money from a bank, and the more withdraw, the more others want to'; }],
    ['reinforcing', [1, 2, 4, 5, 8], function (x) { return n(fmt(x) + ' kilometres') + ' of ice have broken up in a fjord; the open water absorbs sunlight that the ice reflected, so the more breaks up, the faster the rest goes'; }],
    ['reinforcing', [10, 15, 20, 30, 40], function (x) { return 'A learner has studied ' + n(fmt(x) + ' minutes') + ' of a language every day for a year; the more words she already knows, the faster new ones stick'; }],
    ['reinforcing', [1, 2, 3, 5, 10], function (x) { return 'A fire has burned along ' + n(fmt(x) + ' kilometres') + ' of forest edge, and the longer its front, the more trees it reaches at once'; }],
    ['reinforcing', [1000, 2000, 4000, 6000, 8000], function (x) { return pure(x, 5) + ' people live in a town with homes and work to spare, and the more people live there, the more children are born'; }],
    ['balancing', [1, 2, 3, 4, 5], function (x) { return 'A room is ' + n(fmt(x) + ' °C') + ' below its set temperature, and the thermostat heats against whatever gap is left'; }],
    ['balancing', [1, 2, 3, 4, 5], function (x) { return 'The water from a shower comes out ' + n(fmt(x) + ' °C') + ' too hot, so it is turned down at the tap'; }],
    ['balancing', [2, 4, 6, 8, 10], function (x) { return 'A stock of flour is ' + n(fmt(x) + ' kilograms') + ' below its usual level in a bakery, and the lower it runs, the more is ordered'; }],
    ['balancing', [5, 10, 15, 20, 25], function (x) { return 'A toy sells for ' + n(fmt(x) + ' dollars') + ' more than it costs to make, so more makers make it, and the extra supply pushes the price down'; }],
    ['balancing', [0.5, 1, 1.5, 2, 3], function (x) { return 'A runner’s body is ' + n(fmt(x) + ' °C') + ' above its usual temperature, and the hotter it gets, the more it sweats'; }],
    ['balancing', [200, 400, 600, 800, 1200], function (x) { return 'A road into a city carries ' + n(fmt(x) + ' people per hour') + ' at its busiest, and the more crowded it is, the more drivers leave it for another route'; }],
    ['balancing', [4, 6, 8, 10, 12], function (x) { return 'A fuel tank is ' + n(fmt(x) + ' litres') + ' below full, and the emptier it runs, the sooner it is refilled'; }],
    ['balancing', [10, 15, 20, 25, 30], function (x) { return pure(x, 4) + ' people are waiting at one counter, and the longer the queue grows, the more people give up and leave it'; }]
  ];
  const FB_ASKS = [' Is this loop reinforcing or balancing feedback?', ' Which kind of feedback is this loop?', ' Name the feedback in this loop.'];
  // with two kinds offered, a negation alone names the other: "not balancing" is reinforcing
  const FB_CUES = [
    [FB_KINDS[1], /balanc|negative|oppos|against|correct|counter|stabil/],
    [FB_KINDS[0], /reinforc|positiv|amplif|snowball|compound|vicious|virtuous/]
  ];
  function fbKindCheck(expected) { return function (u, raw) { return MP.readCues(raw, FB_CUES) === expected; }; }
  function genFbKind(rng) {
    const which = MP.rangeInt(rng, 0, FB_LOOPS.length - 1), story = FB_LOOPS[which];
    const x = MP.pick(rng, story[1]), ask = MP.pick(rng, FB_ASKS);
    const label = story[0];
    const turn = MP.rangeInt(rng, 0, 1);
    const shown = FB_KINDS.slice(turn).concat(FB_KINDS.slice(0, turn));
    const prompt = story[2](x) + '.' + ask + ' (' + shown.join(' — ') + ')';
    const how = label === 'reinforcing'
      ? 'The loop pushes the same way it was pushed: each change brings a larger change of the same kind. “Positive” names that direction and does not mean good. Compound interest works this way, and so does a panic.'
      : 'The loop pushes against whatever moved the system: each change provokes a change in the opposite direction. “Negative” names that direction and does not mean bad. A thermostat works this way, and so does a shortage that calls forth supply.';
    return {
      kind: 'fb-kind', tag: 'feedback: reinforcing or balancing',
      params: { loop: which, x: x, ask: ask.length },
      outcomes: FB_KINDS.slice(), outcome: label,
      answer: 0, check: fbKindCheck(label),
      prompt: prompt,
      solution: '<p><strong>' + label + '</strong>.</p><p>' + how + '</p>'
    };
  }

  /* ---------- Practice 2 — a delayed balancing loop, step by step ---------- */
  // every error of these loops is a short decimal: with no delay a gain of 0.25 would soon print seven digits
  const FB_CASES = [[0.5, 0], [0.5, 1], [0.5, 2], [0.25, 1], [0.25, 2]];
  const FB_K = [2, 3, 4, 5, 6];
  const FB_E0 = [4, 6, 8, 12, 16];
  const FB_WHEN = ['at that same moment', 'one step earlier', 'two steps earlier'];
  function genFbStep(rng) {
    for (let t = 0; t < 100; t++) {
      const pair = MP.pick(rng, FB_CASES), g = pair[0], d = pair[1], k = MP.pick(rng, FB_K), e0 = MP.pick(rng, FB_E0);
      const hint = wantsHint(rng);
      const e = loopRun('balancing', g, d, k, e0);
      const answer = e[k];
      const hintF = n('e ← e − ' + fmt(g) + ' × the error measured ' + FB_WHEN[d]);
      const prompt = 'A balancing loop acts on an error of ' + n(fmt(e0) + ' °C') + ' (a room above its set temperature, which a chiller cools). Each step it subtracts ' + unitless(fmt(g) + ' ×') +
        ' the error it measured ' + FB_WHEN[d] + ', and before the start it had measured nothing.' + (hint ? ' (' + hintF + ')' : '') + ' What is the error after ' + words(k) + ' steps? (Give it in °C.)';
      let lines = '';
      for (let j = 1; j <= k; j++) {
        const seen = j - 1 - d;
        lines += seen < 0
          ? '<p>Step ' + pure(j, 2) + ': nothing has been measured yet, so the error stays ' + at(e[j], '°C') + '.</p>'
          : '<p>Step ' + pure(j, 2) + ': ' + n(fmt(e[j - 1]) + ' − ' + fmt(g) + ' × ' + fmt(e[seen])) + ' = ' + at(e[j], '°C') + '.</p>';
      }
      const solution =
        '<p>Each step: ' + hintF + '.</p>' + lines +
        '<p>After ' + words(k) + ' steps the error is ' + at(answer, '°C') + (answer < 0 ? '. That is below zero: the loop has overshot and the room is now too cold' : '') + '.</p>';
      if (MP.standaloneNum(prompt, answer)) continue;
      return { kind: 'fb-step', tag: 'feedback with delay', params: { g: g, d: d, k: k, e0: e0, hint: hint }, prompt: prompt, answer: answer, unit: '°C', solution: solution };
    }
  }

  /* ---------- Practice 3 — R₀ = β ÷ γ ---------- */
  const SIR_BETA = [0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 1, 1.2, 1.5, 2];
  const SIR_GAMMA = [0.5, 0.25, 0.2, 0.125, 0.1, 0.05, 0.4, 0.3];
  const SIR_PERIODS = [2, 3, 4, 5, 7, 8, 10, 14];
  const SIR_CONTACTS = [4, 5, 8, 10, 12, 16, 20, 25];
  const SIR_CHANCE = [0.02, 0.025, 0.05, 0.1, 0.125, 0.2, 0.25];
  const R0_LIST = [1.25, 1.6, 2, 2.5, 4, 5, 10];
  function genSirR0(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['rates', 'period', 'contacts']);
      const name = MP.pick(rng, DISEASES);
      const hint = wantsHint(rng);
      const hintF = unitless('R₀ = β ÷ γ');
      let prompt, beta, gamma, given, work;
      if (family === 'rates') {
        beta = MP.pick(rng, SIR_BETA); gamma = MP.pick(rng, SIR_GAMMA);
        given = 'One infectious person passes it on at rate ' + n('β = ' + fmt(beta) + ' per day') + ', and infectious people recover at rate ' + n('γ = ' + fmt(gamma) + ' per day') + '.';
        work = n('β ÷ γ') + ' = ' + n(fmt(beta) + ' ÷ ' + fmt(gamma));
      } else if (family === 'period') {
        const D = MP.pick(rng, SIR_PERIODS);
        beta = MP.pick(rng, SIR_BETA); gamma = 1 / D;
        given = 'One infectious person passes it on at rate ' + n('β = ' + fmt(beta) + ' per day') + ', and an infectious period lasts ' + n(fmt(D) + ' days') + '.';
        work = n('γ = 1 ÷ ' + fmt(D)) + ' per day, so ' + n('β ÷ γ') + ' = ' + n(fmt(beta) + ' ÷ (1 ÷ ' + fmt(D) + ')');
      } else {
        const c = MP.pick(rng, SIR_CONTACTS), p = MP.pick(rng, SIR_CHANCE);
        beta = Number((c * p).toPrecision(12)); gamma = MP.pick(rng, SIR_GAMMA);
        given = 'One infectious person meets ' + n(fmt(c) + ' people per day') + ' and passes it on to each with probability ' + pure(p, 4) + '; infectious people recover at rate ' + n('γ = ' + fmt(gamma) + ' per day') + '.';
        work = n('β = ' + fmt(c) + ' per day × ' + fmt(p)) + ' = ' + at(beta, 'per day') + ', so ' + n('β ÷ γ') + ' = ' + n(fmt(beta) + ' ÷ ' + fmt(gamma));
      }
      prompt = name + ' spreads in a town. ' + given + ' What is ' + n('R₀') + ', its basic reproduction number?' +
        (hint ? ' (' + unitless('R₀ = β ÷ γ' + (family === 'period' ? ', with γ = 1 ÷ the infectious period' : family === 'contacts' ? ', with β = the contact rate × the chance per contact' : '')) + ')' : '') + PURE;
      const answer = beta / gamma;
      const solution =
        '<p>' + hintF + (family === 'period' ? ', and the recovery rate is one over the infectious period' : family === 'contacts' ? ', where β is the rate at which one infectious person passes it on' : '') + '.</p>' +
        '<p>' + work + ' = ' + pure(answer, 4) + '.</p>' +
        '<p>It is the average number of people one infectious person would pass it to while everyone is susceptible, in this setting. With fewer contacts it would be smaller: ' + n('R₀') + ' is not a fixed property of the germ.</p>';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'sir-r0', tag: 'R₀ = β ÷ γ', params: { family: family, beta: beta, gamma: gamma, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 4 — from R₀ and the infectious period back to β ---------- */
  function genSirBeta(rng) {
    for (let t = 0; t < 100; t++) {
    const R0 = MP.pick(rng, R0_LIST), D = MP.pick(rng, SIR_PERIODS), name = MP.pick(rng, DISEASES), place = MP.pick(rng, PLACES);
    const hint = wantsHint(rng);
    const answer = R0 / D;
    const prompt = name + ' has ' + unitless('R₀ = ' + fmt(R0)) + ' in ' + place + ', and an infectious period lasts ' + n(fmt(D) + ' days') + '. At what rate does one infectious person pass it on?' +
      (hint ? ' (' + n('R₀ = β ÷ γ') + ', with ' + n('γ = 1 ÷ the infectious period') + ')' : '') + ' (Give it in per day.)';
    const solution =
      '<p>' + n('R₀ = β ÷ γ') + ' with ' + n('γ = 1 ÷ ' + fmt(D)) + ' per day' + ', so ' + n('β = R₀ × γ') + ' = ' + n(fmt(R0) + ' × (1 ÷ ' + fmt(D) + ')') + ' ' + about(answer, 'per day') + '.</p>' +
      '<p>' + n('R₀') + ' is not a fixed property of the germ: with the same infectious period, half as many contacts halves this rate, and halves ' + n('R₀') + '.</p>';
    if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
    return { kind: 'sir-beta', tag: 'R₀ = β ÷ γ', params: { R0: R0, D: D, hint: hint }, prompt: prompt, answer: answer, unit: 'per day', solution: solution };
    }
  }

  /* ---------- Practice 5 — the early doubling time is ln 2 ÷ (β − γ) ---------- */
  function genSirDoubling(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['direct', 'inverse']);
      const name = MP.pick(rng, DISEASES);
      const hint = wantsHint(rng);
      const beta = MP.pick(rng, [0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 1]), gamma = MP.pick(rng, [0.05, 0.1, 0.125, 0.2, 0.25]);
      let prompt, answer, unit, params, solution;
      const hintF = n('it doubles every ln 2 ÷ (β − γ)');
      if (family === 'direct') {
        answer = sirDoubling(beta, gamma);
        unit = 'days';
        params = { family: family, beta: beta, gamma: gamma, hint: hint };
        prompt = 'While nearly everyone is still susceptible, ' + name.toLowerCase() + ' spreads at rate ' + n('β = ' + fmt(beta) + ' per day') + ', and infectious people recover at rate ' + n('γ = ' + fmt(gamma) + ' per day') +
          '. How long does the number of people infected take to double?' + (hint ? ' (' + hintF + ')' : '') + ' (Give it in days.)';
        solution =
          '<p>At first nearly everyone is susceptible, so ' + n('di/dt ≈ (β − γ) × i') + ': the number infected grows in proportion to itself, at rate ' + n(fmt(beta) + ' − ' + fmt(gamma)) + ' = ' +
          unitless(fmt(beta - gamma)) + ' per day.</p>' +
          '<p>So ' + hintF + ' = ' + n(LN2 + ' ÷ (' + fmt(beta) + ' − ' + fmt(gamma) + ')') + ' ' + durAbout(answer, ['day', 'days']) + '.</p>' +
          '<p>Not ' + n('ln 2 ÷ β') + ': people recover while it spreads. And once many have had it, the share still susceptible falls and the doubling slows.</p>';
      } else {
        const T = MP.pick(rng, [3, 4, 5, 7, 10, 14]);
        answer = gamma + Math.LN2 / T;
        unit = 'per day';
        params = { family: family, T: T, gamma: gamma, hint: hint };
        prompt = 'While nearly everyone is still susceptible, the number of people infected with ' + name.toLowerCase() + ' doubles every ' + n(fmt(T) + ' days') + ', and infectious people recover at rate ' +
          n('γ = ' + fmt(gamma) + ' per day') + '. At what rate does one infectious person pass it on?' + (hint ? ' (' + hintF + ')' : '') + ' (Give it in per day.)';
        solution =
          '<p>At first nearly everyone is susceptible, so ' + n('di/dt ≈ (β − γ) × i') + ': the number infected grows in proportion to itself, at rate ' + unitless('ln 2 ÷ ' + fmt(T)) + ' = ' +
          unitless(fmt(Math.LN2 / T, 4)) + ' per day.</p>' +
          '<p>So ' + hintF + ' gives ' + n('β = γ + ln 2 ÷ ' + fmt(T)) + ' = ' + n(fmt(gamma) + ' + ' + fmt(Math.LN2 / T, 4)) + ' ' + about(answer, 'per day') + '.</p>' +
          '<p>Not ' + n('ln 2 ÷ β') + ': people recover while it spreads.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'sir-doubling', tag: 'the early doubling time', params: params, prompt: prompt, answer: answer, unit: unit, solution: solution };
    }
  }

  /* ---------- Practice 6 — the number infected peaks where S ÷ N = 1 ÷ R₀ ---------- */
  function genSirPeakS(rng) {
    for (let t = 0; t < 100; t++) {
    const R0 = MP.pick(rng, [1.25, 1.5, 2, 2.5, 3, 4, 5, 8]), name = MP.pick(rng, DISEASES);
    const hint = wantsHint(rng);
    const answer = 100 / R0;
    const hintF = unitless('the number infected peaks where R₀ × S ÷ N = 1');
    const prompt = 'In the SIR model, ' + name.toLowerCase() + ' has ' + unitless('R₀ = ' + fmt(R0)) + '. At the moment the number of people infected is at its peak, what share of the population is still susceptible?' +
      (hint ? ' (' + hintF + ')' : '') + PCT;
    const solution =
      '<p>New infections balance recoveries at the peak, which is where ' + unitless('R₀ × S ÷ N = 1') + ': ' + n('S ÷ N = 1 ÷ R₀') + ' = ' + n('1 ÷ ' + fmt(R0)) + ' = ' + unitless(fmt(answer / 100, 4)) + '.</p>' +
      '<p>Before that point each infection causes more than one further infection and the number infected grows; after it, fewer than one, and it falls. That is ' + n(fmt(answer, 4) + '%') + '.</p>';
    if (MP.standaloneNum(prompt, answer)) continue;
    return { kind: 'sir-peak-s', tag: 'where the number infected peaks', params: { R0: R0, hint: hint }, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- Practice 7 — the herd-immunity threshold is 1 − 1 ÷ R₀ ---------- */
  function genSirThreshold(rng) {
    for (let t = 0; t < 100; t++) {
    const R0 = MP.pick(rng, [1.25, 1.5, 2, 2.5, 3, 4, 5, 8]), name = MP.pick(rng, DISEASES);
    const hint = wantsHint(rng);
    const answer = 100 * (1 - 1 / R0);
    const hintF = n('the threshold is 1 − 1 ÷ R₀');
    const prompt = 'In a population, ' + name.toLowerCase() + ' has ' + unitless('R₀ = ' + fmt(R0)) + '. What share of the population must be immune before an outbreak can no longer take off (its herd-immunity threshold)?' +
      (hint ? ' (' + hintF + ')' : '') + PCT;
    const solution =
      '<p>With the share ' + n('1 − 1 ÷ R₀') + ' immune, each infection causes one further infection at most: ' + n('1 − 1 ÷ ' + fmt(R0)) + ' = ' + unitless(fmt(answer / 100, 4)) + ', that is ' + n(fmt(answer, 4) + '%') + ' of the population. That share is the herd-immunity threshold.</p>' +
      '<p>The threshold is where the outbreak loses its footing, not where it stops. An outbreak that is already running sweeps on well past it: for ' + unitless('R₀ = ' + fmt(R0)) + ' the final size is about ' +
      n(fmt(100 * sirFinal(R0), 2) + '%') + '.</p>';
    if (MP.standaloneNum(prompt, answer)) continue;
    return { kind: 'sir-threshold', tag: 'the herd-immunity threshold', params: { R0: R0, hint: hint }, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- Practice 8 — the final size against the threshold ---------- */
  function genSirFinalSize(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['town', 'overshoot']);
      const R0 = MP.pick(rng, [1.5, 2, 2.5, 3, 4, 5]);
      const z = Number(sirFinal(R0).toPrecision(4)), name = MP.pick(rng, DISEASES);
      const setup = 'The final size ' + n('z') + ' of an SIR outbreak (the share of the population ever infected) solves ' + n('z = 1 − e^(−R₀ z)') + '. For ' + unitless('R₀ = ' + fmt(R0)) + ' its solution is ' + unitless('z ≈ ' + fmt(z, 4)) + '.';
      let prompt, answer, unit, solution, params;
      if (family === 'town') {
        const N = MP.pick(rng, [10000, 20000]), place = MP.pick(rng, PLACES);
        answer = z * N;
        unit = 'people';
        params = { family: family, R0: R0, z: z, N: N };
        prompt = 'An outbreak of ' + name.toLowerCase() + ' reaches ' + place + ' of ' + pure(N, 5) + ' people. ' + setup + ' How many people catch it in the end? (Give a number of people.)';
        solution =
          '<p>The final size is a share: ' + n(fmt(z, 4) + ' × ' + fmt(N)) + ' = ' + at(answer, 'people') + '.</p>' +
          '<p>More than the herd-immunity threshold of ' + n(fmt(100 * (1 - 1 / R0), 4) + '%') + ': the many people infectious at the peak keep passing it on after the threshold is passed.</p>';
      } else {
        answer = 100 * (z - (1 - 1 / R0));
        unit = '%';
        params = { family: family, R0: R0, z: z };
        prompt = 'An outbreak of ' + name.toLowerCase() + ' runs until it dies out. ' + setup + ' By how many percentage points does the share ever infected run past its herd-immunity threshold?' + PCT;
        solution =
          '<p>The herd-immunity threshold is ' + n('1 − 1 ÷ R₀') + ' = ' + unitless(fmt(1 - 1 / R0, 4)) + '.</p>' +
          '<p>The final size runs past it by ' + n(fmt(z, 4) + ' − ' + fmt(1 - 1 / R0, 4)) + ' = ' + unitless(fmt(answer / 100, 4)) + ', which is ' + n(fmt(answer, 4) + '%') + ' of the population.</p>' +
          '<p>At the threshold the outbreak does not stop: the people infectious at that moment have their whole infectious period still to run.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
      return { kind: 'sir-final-size', tag: 'threshold is not final size', params: params, prompt: prompt, answer: answer, unit: unit, solution: solution };
    }
  }

  /* ---------- Practice 9 — Rₜ = R₀ × S ÷ N ---------- */
  function genSirRt(rng) {
    for (let t = 0; t < 100; t++) {
    const R0 = MP.pick(rng, [1.5, 2, 2.5, 3, 4, 5]), share = MP.pick(rng, [0.2, 0.25, 0.4, 0.5, 0.6, 0.8]), name = MP.pick(rng, DISEASES);
    const hint = wantsHint(rng);
    const answer = rEff(R0, share);
    const hintF = n('Rₜ = R₀ × S ÷ N');
    const prompt = 'An outbreak of ' + name.toLowerCase() + ' has ' + unitless('R₀ = ' + fmt(R0)) + ' and the share of the population still susceptible is ' + unitless('S ÷ N = ' + fmt(share)) +
      '. What is the effective reproduction number ' + n('Rₜ') + ' right now?' + (hint ? ' (' + hintF + ')' : '') + PURE;
    const solution =
      '<p>' + hintF + ' = ' + n(fmt(R0) + ' × ' + fmt(share)) + ' = ' + pure(answer, 4) + '.</p>' +
      '<p>' + n('R₀') + ' describes the start, when everyone is susceptible; ' + n('Rₜ') + ' describes now, and falls as people run out who could catch it.</p>';
    if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3))) || MP.standaloneNum(prompt, Number(answer.toPrecision(6)))) continue;
    return { kind: 'sir-rt', tag: 'R₀ against Rₜ', params: { R0: R0, share: share, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 10 — growing, shrinking or flat? (outcome drill) ----------
     The two numbers alone decide it: Rₜ is above 1, below it, or equal to it. */
  const GROWTH_KINDS = ['the number infected is growing', 'the number infected is shrinking', 'the number infected is roughly flat'];
  const GROWTH_FLAT = [[2, 0.5], [2.5, 0.4], [4, 0.25], [5, 0.2], [1.25, 0.8]];
  const GROWTH_CUES = [
    [GROWTH_KINDS[0], /grow|increas|rising|spread(?:ing)? fast|more than one|up\b/],
    [GROWTH_KINDS[1], /shrink|decreas|fall|declin|dying|fewer|down\b|less than one/],
    [GROWTH_KINDS[2], /flat|steady|stable|constant|neither|about one|level/]
  ];
  function growthCheck(expected) { return function (u, raw) { return MP.readCues(raw, GROWTH_CUES) === expected; }; }
  function genSirGrowth(rng) {
    {
    const which = MP.rangeInt(rng, 0, 2), name = MP.pick(rng, DISEASES);
    let R0, share;
    if (which === 2) {
      const pair = MP.pick(rng, GROWTH_FLAT);
      R0 = pair[0]; share = pair[1];
    } else {
      // numbers to suit the outcome: clearly above 1 for growing, clearly below it for shrinking
      R0 = MP.pick(rng, [1.5, 2, 2.5, 3, 4, 5]);
      share = MP.pick(rng, [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
      while (which === 0 ? rEff(R0, share) < 1.2 : rEff(R0, share) > 0.8) {
        R0 = MP.pick(rng, [1.5, 2, 2.5, 3, 4, 5]);
        share = MP.pick(rng, [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
      }
    }
      const rt = rEff(R0, share);
      const turn = MP.rangeInt(rng, 0, 2);
      const shown = GROWTH_KINDS.slice(turn).concat(GROWTH_KINDS.slice(0, turn));
      const prompt = 'An outbreak of ' + name.toLowerCase() + ' has ' + unitless('R₀ = ' + fmt(R0)) + ', and the share of the population still susceptible is ' + unitless('S ÷ N = ' + fmt(share)) +
        '. Right now, is the number of people infected growing, shrinking, or roughly flat? (' + shown.join(' — ') + ')';
      const label = GROWTH_KINDS[which];
      const why = which === 0 ? 'above 1: on average each infection causes more than one further infection'
        : which === 1 ? 'below 1: on average each infection causes fewer than one further infection'
        : 'exactly 1: on average each infection causes exactly one further infection';
      const solution =
        '<p><strong>' + label + '.</strong></p><p>' + n('Rₜ = R₀ × S ÷ N') + ' = ' + n(fmt(R0) + ' × ' + fmt(share)) + ' = ' + pure(rt, 4) + ', ' + why + '.</p>';
      return {
        kind: 'sir-growth', tag: 'does it grow?',
        params: { R0: R0, share: share, which: which },
        outcomes: GROWTH_KINDS.slice(), outcome: label,
        answer: 0, check: growthCheck(label),
        prompt: prompt, solution: solution
      };
    }
  }

  /* ---------- Practice 11 — S + I + R = N ---------- */
  function genSirConserve(rng) {
    for (let t = 0; t < 100; t++) {
      const N = MP.pick(rng, [1000, 2000, 5000, 10000, 20000, 50000]), place = MP.pick(rng, PLACES), name = MP.pick(rng, DISEASES);
      const sShare = MP.pick(rng, [0.3, 0.4, 0.45, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8]);
      const iShare = MP.pick(rng, [0.01, 0.02, 0.04, 0.05, 0.08, 0.1]);
      const S = N * sShare, I = N * iShare;
      const answer = N - S - I;
      const prompt = 'An outbreak of ' + name.toLowerCase() + ' in ' + place + ' of ' + pure(N, 5) + ' people is followed with the SIR model. One morning ' + pure(S, 5) + ' people are susceptible and ' + pure(I, 5) +
        ' are infectious. How many people are recovered? (Give a number of people.)';
      const solution =
        '<p>Everyone is in exactly one of the three groups, so ' + n('S + I + R = N') + '.</p>' +
        '<p>' + n('R = ' + fmt(N) + ' − ' + fmt(S) + ' − ' + fmt(I)) + ' = ' + at(answer, 'people') + '.</p>' +
        '<p>The model is a closed population: nobody is born, dies of other causes or travels while the outbreak runs.</p>';
      if (MP.standaloneNum(prompt, answer)) continue;
      return { kind: 'sir-conserve', tag: 'S + I + R = N', params: { N: N, S: S, I: I }, prompt: prompt, answer: answer, unit: 'people', solution: solution };
    }
  }

  /* ---------- Practice 12 — the chance that one case takes off ---------- */
  function genSirOutbreak(rng) {
    for (let t = 0; t < 100; t++) {
      const family = MP.pick(rng, ['single', 'several', 'none']);
      const name = MP.pick(rng, DISEASES);
      const hint = wantsHint(rng);
      const hintF = n('from one case the chance of a major outbreak is 1 − 1 ÷ R₀');
      let prompt, answer, solution, params;
      if (family === 'none') {
        const R0 = MP.pick(rng, [0.5, 0.7, 0.8, 0.9]);
        answer = 0;
        params = { family: family, R0: R0, k: 1, hint: hint };
        prompt = 'One case of ' + name.toLowerCase() + ' arrives in a large city. It has ' + unitless('R₀ = ' + fmt(R0)) + '. Rounded to the nearest whole percent, what is the chance of a major outbreak?' + (hint ? ' (' + hintF + ')' : '') + PCT;
        solution =
          '<p>From one case the chance of a major outbreak is ' + n('1 − 1 ÷ R₀') + ', which for ' + unitless('R₀ = ' + fmt(R0)) + ' is below zero, so the chance is taken as zero: about ' + pure(0, 2) + '%.</p>' +
          '<p>Below 1 each infection causes less than one further infection on average, so the chain of infections thins out with every generation. It is not impossible for a handful of cases to appear first; a major outbreak is another matter.</p>';
      } else if (family === 'single') {
        const R0 = MP.pick(rng, R0_LIST);
        answer = 100 * (1 - 1 / R0);
        params = { family: family, R0: R0, k: 1, hint: hint };
        prompt = 'One case of ' + name.toLowerCase() + ' arrives in a large city. It has ' + unitless('R₀ = ' + fmt(R0)) + '. What is the chance that it leads to a major outbreak?' + (hint ? ' (' + hintF + ')' : '') + PCT;
        solution =
          '<p>One case grows into a major outbreak with probability ' + n('1 − 1 ÷ R₀') + ' = ' + n('1 − 1 ÷ ' + fmt(R0)) + ' = ' + unitless(fmt(1 - 1 / R0, 4)) + ', which is ' + n(fmt(answer, 4) + '%') + '.</p>' +
          '<p>The smooth SIR equations always take off when ' + n('R₀') + ' is above 1; chance is what decides whether one case is enough to get them started. This needs the model’s assumption that infectious periods are exponentially distributed.</p>';
      } else {
        const R0 = MP.pick(rng, [1.25, 2, 2.5, 4]), k = MP.pick(rng, [2, 3, 4]);
        answer = 100 * (1 - Math.pow(1 / R0, k));
        params = { family: family, R0: R0, k: k, hint: hint };
        const hintK = n('with ' + pure(k, 2) + ' independent introductions it is 1 − (1 ÷ R₀)^' + fmt(k));
        prompt = pure(k, 2) + ' unrelated cases of ' + name.toLowerCase() + ' arrive in a large city at the same time. The infection has ' + unitless('R₀ = ' + fmt(R0)) + '. What is the chance that at least one of them leads to a major outbreak?' +
          (hint ? ' (' + hintF + '; ' + hintK + ')' : '') + PCT;
        solution =
          '<p>From one case the chance of a major outbreak is ' + n('1 − 1 ÷ R₀') + ', so one introduction fails to take off with probability ' + unitless('1 ÷ R₀ = ' + fmt(1 / R0, 4)) + '. For ' + pure(k, 2) + ' independent introductions all to fail: ' +
          unitless(fmt(1 / R0, 4) + '^' + fmt(k) + ' = ' + fmt(Math.pow(1 / R0, k), 4)) + '.</p>' +
          '<p>So at least one takes off with probability ' + unitless('1 − ' + fmt(Math.pow(1 / R0, k), 4) + ' = ' + fmt(1 - Math.pow(1 / R0, k), 4)) + ', which is ' + n(fmt(answer, 4) + '%') + '.</p>';
      }
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return { kind: 'sir-outbreak-chance', tag: 'does one case take off?', params: params, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- placement generators — different functions from practice ---------- */

  function p10Ratio(rng) {
    for (let t = 0; t < 100; t++) {
      const beta = MP.pick(rng, [0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8]), gamma = MP.pick(rng, [0.05, 0.1, 0.125, 0.2, 0.25, 0.3, 0.4, 0.5]);
      const answer = beta / gamma;
      const prompt = 'An infection would spread at rate ' + n('β = ' + fmt(beta) + ' per day') + ' if everyone were susceptible, and infectious people recover at rate ' + n('γ = ' + fmt(gamma) + ' per day') +
        '. What is the ratio of the spreading rate to the recovery rate?' + PURE;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p10-ratio', params: { beta: beta, gamma: gamma }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>' + n(fmt(beta) + ' ÷ ' + fmt(gamma)) + ' = ' + pure(answer, 4) + '.</p>'
      };
    }
  }

  function p10Percent(rng) {
    for (let t = 0; t < 100; t++) {
      const N = MP.pick(rng, [500, 1000, 2000, 2500, 5000, 10000]), share = MP.pick(rng, [0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 0.9]);
      const part = N * share, answer = 100 * share;
      const prompt = 'A town has ' + pure(N, 5) + ' people, and ' + pure(part, 5) + ' of them are still susceptible to an infection. What percentage of the town is that?' + PCT;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p10-percent', params: { N: N, share: share }, prompt: prompt, answer: answer, unit: '%',
        solution: '<p>' + n(fmt(part) + ' ÷ ' + fmt(N)) + ' = ' + unitless(fmt(share)) + ', and ' + n(fmt(share) + ' × 100%') + ' = ' + n(fmt(answer) + '%') + '.</p>'
      };
    }
  }

  function p10Doubling(rng) {
    for (let t = 0; t < 100; t++) {
      const k = MP.pick(rng, [0.05, 0.1, 0.125, 0.2, 0.25, 0.4, 0.5, 0.8]), U = MP.pick(rng, [['day', 'days'], ['hour', 'hours'], ['year', 'years']]);
      const thing = MP.pick(rng, ['A population', 'A bacterial culture', 'Money in an account', 'A rumour’s audience']);
      const answer = Math.LN2 / k;
      const prompt = thing + ' grows continuously, at a rate ' + n('k = ' + fmt(k) + ' per ' + U[0]) + ' proportional to its size. How long does it take to double? (Give it in ' + U[1] + '.)';
      if (MP.standaloneNum(prompt, answer) || MP.standaloneNum(prompt, Number(answer.toPrecision(3)))) continue;
      return {
        kind: 'p10-doubling', params: { k: k }, prompt: prompt, answer: answer, unit: U[1],
        solution: '<p>Growth in proportion to the size doubles every ' + n('ln 2 ÷ k') + ' = ' + n(LN2 + ' ÷ ' + fmt(k)) + ' ' + durAbout(answer, U) + '.</p>'
      };
    }
  }

  function p10Chain(rng) {
    for (let t = 0; t < 100; t++) {
      const c = MP.pick(rng, [4, 5, 8, 10, 12, 16, 20, 25]), p = MP.pick(rng, [0.02, 0.025, 0.05, 0.1, 0.125, 0.2, 0.25]);
      const answer = c * p;
      const prompt = 'While infectious, a person meets ' + n(fmt(c) + ' people per day') + ' and passes an infection to each with probability ' + pure(p, 4) + '. At what rate does one infectious person pass it on? (Give it in per day.)';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p10-chain', params: { c: c, p: p }, prompt: prompt, answer: answer, unit: 'per day',
        solution: '<p>' + n(fmt(c) + ' per day × ' + fmt(p)) + ' = ' + at(answer, 'per day') + '.</p>'
      };
    }
  }

  function p10Share(rng) {
    for (let t = 0; t < 100; t++) {
    const R0 = MP.pick(rng, [1.25, 1.5, 2, 2.5, 3, 4, 5, 8]), share = MP.pick(rng, [0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8]);
    const answer = R0 * share;
    const prompt = 'An infection has ' + unitless('R₀ = ' + fmt(R0)) + ' and the share of the population still susceptible is ' + unitless('S ÷ N = ' + fmt(share)) + '. On average, how many further infections does one infection cause right now?' + PURE;
    return {
      kind: 'p10-share', params: { R0: R0, share: share }, prompt: prompt, answer: answer, unitless: true,
      solution: '<p>' + n(fmt(R0) + ' × ' + fmt(share)) + ' = ' + pure(answer, 4) + '.</p>'
    };
    }
  }

  /* ---------- what the page's own worked examples compute ---------- */
  MP.defineCalc('sirFinal', function (R0) { return sirFinal(R0); });                 // sirFinal(R0): the final size, share of the population ever infected
  MP.defineCalc('sirPeakI', function (R0) { return sirPeakI(R0); });                 // sirPeakI(R0): the largest share infectious at one moment
  MP.defineCalc('sirIncPeakS', function (R0) { return sirIncPeakS(R0); });           // sirIncPeakS(R0): the share still susceptible when the new infections per day peak
  MP.defineCalc('sirDoubling', function (beta, gamma) { return sirDoubling(beta, gamma); });   // sirDoubling(beta, gamma): the early doubling time
  // for the page's worked examples: the lab's numbers (a 7-day infectious period, one case in 100,000)
  const PAGE_GAMMA = 1 / 7, PAGE_I0 = 1e-5, PAGE_BIG = 40;
  function pageRun(R0, dt) { return sirSolve(R0 * PAGE_GAMMA, PAGE_GAMMA, PAGE_I0, dt); }
  MP.defineCalc('sirPeakDay', function (R0) { return pageRun(R0, 0.05).tPeakI; });                 // sirPeakDay(R0): the day the number infectious peaks
  MP.defineCalc('sirIncPeakDay', function (R0) { return pageRun(R0, 0.05).tPeakInc; });           // sirIncPeakDay(R0): the day the new infections per day peak
  MP.defineCalc('sirRunPeakS', function (R0) { return pageRun(R0, 0.05).sPeakI; });              // sirRunPeakS(R0): the share still susceptible at that first peak, as simulated
  MP.defineCalc('sirRunIncPeakS', function (R0) { return pageRun(R0, 0.05).sPeakInc; });         // sirRunIncPeakS(R0): … and at the second
  MP.defineCalc('sirRunPeakI', function (R0) { return pageRun(R0, 0.05).peakI; });              // sirRunPeakI(R0): the largest share infectious at one moment
  MP.defineCalc('sirRunFinal', function (R0) { return pageRun(R0, 0.05).final; });              // sirRunFinal(R0): the final size, as simulated
  MP.defineCalc('sirPeakAt', function (R0, dt) { return pageRun(R0, dt).peakI; });              // sirPeakAt(R0, dt): the peak share infectious with a step of dt days
  MP.defineCalc('sirFinalAt', function (R0, dt) { return pageRun(R0, dt).final; });            // sirFinalAt(R0, dt): the final size with a step of dt days
  MP.defineCalc('sirConserveGap', function (R0) { return pageRun(R0, 0.1).gap; });             // sirConserveGap(R0): the most that S + I + R departs from 1 in a run
  MP.defineCalc('sirCurveAt', function (R0, t) { return pageRun(R0, 0.05).i[Math.round(t / 0.05)]; });   // sirCurveAt(R0, t): the share infectious on day t
  MP.defineCalc('fbStep', function (g, d, k, e0) { return loopRun('balancing', g, d, Math.round(k), e0)[Math.round(k)]; });   // fbStep(g, d, k, e0): the error after k steps of a delayed balancing loop
  MP.defineCalc('siRunAt', function (beta, i0, t) { return sirRun(beta, 0, i0, 0.01, t).i[Math.round(t / 0.01)]; });          // siRunAt(beta, i0, t): the SI model, simulated
  MP.defineCalc('siFormulaAt', function (beta, i0, t) { return siCurve(beta, i0, t); });                                     // siFormulaAt(beta, i0, t): the logistic curve
  MP.defineCalc('outbreakShare', function (R0, runs, seed) { return outbreakChance(R0 * PAGE_GAMMA, PAGE_GAMMA, Math.round(runs), Math.round(seed), PAGE_BIG); });   // outbreakShare(R0, runs, seed): the share of runs from one case that take off
  MP.defineCalc('outbreakTheory', function (R0) { return outbreakTheory(R0, PAGE_BIG); });                                 // outbreakTheory(R0): the chance one case reaches 40 infectious people before dying out
  MP.defineCalc('outbreakReach', function (R0, big) { return outbreakTheory(R0, Math.round(big)); });                     // outbreakReach(R0, big): the same chance for a take-off size of big
  MP.defineCalc('outbreakLimit', function (R0) { return R0 > 1 ? 1 - 1 / R0 : 0; });                                       // outbreakLimit(R0): the rule 1 − 1 ÷ R₀, nothing at or below 1

  MP.register('10', {
    title: 'Feedback & epidemics',
    placement: true,
    placementGens: [p10Ratio, p10Percent, p10Doubling, p10Chain, p10Share],
    exercises: [
      { id: 'fb-kind', gen: genFbKind },
      { id: 'fb-step', gen: genFbStep },
      { id: 'sir-r0', gen: genSirR0 },
      { id: 'sir-beta', gen: genSirBeta },
      { id: 'sir-doubling', gen: genSirDoubling },
      { id: 'sir-peak-s', gen: genSirPeakS },
      { id: 'sir-threshold', gen: genSirThreshold },
      { id: 'sir-final-size', gen: genSirFinalSize },
      { id: 'sir-rt', gen: genSirRt },
      { id: 'sir-growth', gen: genSirGrowth },
      { id: 'sir-conserve', gen: genSirConserve },
      { id: 'sir-outbreak-chance', gen: genSirOutbreak }
    ],
    sim: {
      sirRun: sirRun, sirFinal: sirFinal, sirPeakS: sirPeakS, sirPeakI: sirPeakI, sirIncPeakS: sirIncPeakS,
      sirDoubling: sirDoubling, rEff: rEff, siCurve: siCurve,
      sirSolve: sirSolve,
      loopRun: loopRun, loopSignChanges: loopSignChanges, loopVerdict: loopVerdict,
      outbreakRun: outbreakRun, outbreakChance: outbreakChance, outbreakTheory: outbreakTheory
    }
  });

  /* ============================================================
     BROWSER PART
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['10'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '10' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1351,
      pass: 4,
      next: '11'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 1001,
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
    // a shortfall too small for two decimal places to show is printed as nothing
    const short = function (v, digits) { return 100 * v < 0.005 ? '0' : pc(v, digits); };
    const pct = function (v, digits) { return MP.fmt(100 * v, digits) + '%'; };          // for text drawn on a canvas
    const pc = function (v, digits) { return MP.fmt(100 * v, digits); };                    // for a readout whose % is printed by the page itself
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
    const DAY = ['day', 'days'];
    const dayText = function (t) { return MP.fmt(t, 3) + (Number(t.toPrecision(3)) === 1 ? ' day' : ' days'); };
    const putDay = function (id, t) {
      put(id, MP.fmt(t, 3), id + '-unit', Number(t.toPrecision(3)) === 1 ? 'day' : 'days');
    };

    const draw = {};
    let activeTab = 'loop';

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

    /* ----- Panel 1: a loop with a delay -----
       An error of 8 °C (a room above its set point). At each step the loop changes the error by
       `gain` times the error it measured `delay` steps before, the same way round in a reinforcing
       loop and the opposite way round in a balancing one. */
    const LOOP_E0 = 8, LOOP_STEPS = 36;
    const DELAY_WORD = ['none', 'one step', 'two steps', 'three steps'];
    const VERDICT = {
      'grows': ['each step adds to the error: the loop reinforces whatever started it', 'grows: each step adds to the error', 'grows'],
      'settles': ['the error closes without ever crossing the set point', 'settles, without overshooting', 'settles'],
      'settles after overshooting': ['the loop pushes back late, crosses the set point, and only then closes in', 'overshoots the set point, then settles', 'overshoots, then settles'],
      'oscillates': ['the error keeps swinging to and fro, and the swinging does not die out', 'the swinging never dies out', 'keeps oscillating']
    };
    const loop = { kind: 'balancing', d: 2, g: 0.5 };
    const loopVerdict = function () { return sim.loopVerdict(loop.kind, loop.g, loop.d, LOOP_E0); };
    draw.loop = function () {
      const P = MPUI.plot.frame(el('lab-loop'), { height: 312, margin: { l: 48, r: 18, t: 40, b: 30 } });
      const e = sim.loopRun(loop.kind, loop.g, loop.d, LOOP_STEPS, LOOP_E0);
      const reinforcing = loop.kind === 'reinforcing';
      const top = LOOP_E0 * (reinforcing ? 8 : 1.25);
      P.setDomain(0, LOOP_STEPS, reinforcing ? 0 : -top, top);
      P.clear();
      P.grid({ xTicks: [0, 6, 12, 18, 24, 30, 36] });
      P.line([{ x: 0, y: reinforcing ? LOOP_E0 : 0 }, { x: LOOP_STEPS, y: reinforcing ? LOOP_E0 : 0 }], { color: FAINT, width: 1, dash: [2, 4] });
      if (!reinforcing) P.line([{ x: 0, y: LOOP_E0 }, { x: LOOP_STEPS, y: LOOP_E0 }], { color: FAINT, width: 1, dash: [2, 4] });
      const pts = e.map(function (v, k) { return { x: k, y: v }; });
      clipped(P, function () { P.line(pts, { color: ACCENT, width: 2.2 }); });
      clipped(P, function () { for (let k = 0; k <= 12; k++) P.dot(k, e[k], { r: 3.6, color: ACCENT, ring: true }); });
      band(P, 10, [reinforcing ? 'a reinforcing loop, gain ' + MP.fmt(loop.g) + ', acting on an error of 8 °C' : 'a balancing loop with a delay of ' + DELAY_WORD[loop.d] + ', gain ' + MP.fmt(loop.g),
        reinforcing ? 'reinforcing loop, gain ' + MP.fmt(loop.g) : 'balancing loop, delay ' + DELAY_WORD[loop.d] + ', gain ' + MP.fmt(loop.g),
        reinforcing ? 'reinforcing, gain ' + MP.fmt(loop.g) : 'balancing, delay ' + DELAY_WORD[loop.d]]);
      band(P, 25, VERDICT[loopVerdict()], { size: 10, color: ACCENT, mono: false });
      P.aria('The error of a ' + loop.kind + ' feedback loop over ' + LOOP_STEPS + ' steps, with gain ' + MP.fmt(loop.g) + ' and a delay of ' + DELAY_WORD[loop.d] +
        '. The first thirteen errors, in degrees Celsius, are ' + e.slice(0, 13).map(function (v) { return MP.fmt(v, 3); }).join(', ') + '. It ' + loopVerdict() + '.');
    };
    function loopRead() {
      const e = sim.loopRun(loop.kind, loop.g, loop.d, LOOP_STEPS, LOOP_E0);
      const low = Math.min.apply(null, e);
      el('lab-loop-d-val').textContent = DELAY_WORD[loop.d];
      el('lab-loop-g-val').textContent = MP.fmt(loop.g);
      put('lab-loop-verdict', loopVerdict());
      put('lab-loop-changes', MP.fmt(sim.loopSignChanges(e)));
      put('lab-loop-overshoot', low < 0 ? MP.fmt(-low, 3) : '0', 'lab-loop-overshoot-unit', low < 0 ? '°C' : '°C');
      put('lab-loop-last', MP.fmt(e[LOOP_STEPS], 3), 'lab-loop-last-unit', '°C');
      put('lab-loop-first', e.slice(0, 7).map(function (v) { return MP.fmt(v, 3); }).join(', '), 'lab-loop-first-unit', '°C');
    }
    document.querySelectorAll('[data-loop]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        loop.kind = btn.getAttribute('data-loop');
        document.querySelectorAll('[data-loop]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        draw.loop();
        loopRead();
      });
    });
    el('lab-loop-d').addEventListener('input', function () { loop.d = Number(el('lab-loop-d').value); draw.loop(); loopRead(); });
    el('lab-loop-g').addEventListener('input', function () { loop.g = Number(el('lab-loop-g').value); draw.loop(); loopRead(); });

    /* ----- Panel 2: an epidemic in shares of a population, by the SIR equations -----
       A 7-day infectious period (γ = 1 ÷ 7 per day); R₀ sets β = R₀ × γ. One case in 100,000 starts it. */
    const SIR_GAMMA = 1 / 7, SIR_I0 = 1e-5, SIR_N = 100000;
    const SIR_DT = [0.2, 0.1, 0.05, 0.025];
    const sir = { i: 28, dti: 0, logi: false };
    const sirR0 = function () { return Number((1.2 + 0.1 * sir.i).toPrecision(12)); };
    function sirCalc() {
      const R0 = sirR0(), beta = R0 * SIR_GAMMA, dt = SIR_DT[sir.dti];
      const run = sim.sirSolve(beta, SIR_GAMMA, SIR_I0, dt), half = sim.sirSolve(beta, SIR_GAMMA, SIR_I0, dt / 2);
      return { R0: R0, beta: beta, dt: dt, tMax: run.t[run.t.length - 1], tShow: shownUntil(run), run: run, half: half };
    }
    // a run goes on until hardly anyone is left infectious, so that its final size is the outbreak's; the drawing
    // stops where the outbreak is over: the first moment after the peak at which the new infections per day
    // have fallen to a hundredth of their peak
    function shownUntil(run) {
      let kPeak = 0;
      for (let k = 0; k < run.inc.length; k++) if (run.inc[k] > run.inc[kPeak]) kPeak = k;
      for (let k = kPeak; k < run.inc.length; k++) if (run.inc[k] < 0.01 * run.peakInc) return run.t[k];
      return run.t[run.t.length - 1];
    }
    // every k-th recorded point and always the last, so that a curve is drawn from at most 500 of them;
    // the same positions for every curve (a curve that has flattened would otherwise lose its last point)
    function thinned(arr, k) {
      const out = [];
      for (let j = 0; j < arr.length; j += k) out.push(arr[j]);
      if ((out.length - 1) * k !== arr.length - 1) out.push(arr[arr.length - 1]);
      return out;
    }
    draw.sir = function () {
      const c = sirCalc(), run = c.run, until = c.tShow;
      // only the part of the run inside the drawn window is drawn
      const cut = function (arr) { const k = run.t.findIndex(function (x) { return x > until; }); return k < 0 ? arr : arr.slice(0, k + 1); };
      const T = cut(run.t), S = cut(run.s), I = cut(run.i), R = cut(run.r), C = cut(run.inc), every = Math.max(1, Math.ceil(T.length / 500));
      const t = thinned(T, every);
      const P = MPUI.plot.frame(el('lab-sir'), { height: 348, margin: { l: 48, r: 18, t: 40, b: 30 } });
      P.setDomain(0, until, 0, 1);
      P.clear();
      P.grid();
      P.line(t.map(function (x, k) { return { x: x, y: thinned(S, every)[k] }; }), { color: SOFT, width: 1.8 });
      P.line(t.map(function (x, k) { return { x: x, y: thinned(R, every)[k] }; }), { color: INK, width: 1.2, dash: [5, 4] });
      P.line(t.map(function (x, k) { return { x: x, y: thinned(I, every)[k] }; }), { color: ACCENT, width: 2.4 });
      if (sir.logi) {
        P.line(t.map(function (x, k) { const e1 = Math.exp((c.beta - SIR_GAMMA) * x) - 1; return { x: x, y: SIR_I0 * (e1 + 1) / (1 + SIR_I0 * e1) }; }), { color: FAINT, width: 1.6, dash: [2, 3] });
      }
      P.line([{ x: run.tPeakI, y: 0 }, { x: run.tPeakI, y: run.peakI }], { color: FAINT, width: 1, dash: [2, 4] });
      P.dot(run.tPeakI, run.peakI, { r: 4.5, color: ACCENT, ring: true });
      band(P, 10, ['shares of the population: susceptible, infectious (orange) and recovered, over days', 'susceptible, infectious (orange) and recovered', 'S, I (orange) and R']);
      band(P, 25, ['the number infectious peaks on ' + dayText(run.tPeakI) + ', when ' + pct(run.sPeakI, 1) + ' are still susceptible',
        'infectious (orange): peak on ' + dayText(run.tPeakI) + ', ' + pct(run.sPeakI, 1) + ' still susceptible',
        'infectious peak: ' + dayText(run.tPeakI) + ', S/N ' + pct(run.sPeakI, 2)], { size: 10, color: ACCENT, mono: false });
      P.aria('Susceptible, infectious and recovered shares of a population over ' + MP.fmt(until, 3) + ' days for an infection with R nought ' + MP.fmt(c.R0) + '. The share infectious peaks at ' +
        pct(run.peakI, 2) + ' on ' + dayText(run.tPeakI) + ', when ' + pct(run.sPeakI, 1) + ' are still susceptible.');

      const Q = MPUI.plot.frame(el('lab-sir-inc'), { height: 256, margin: { l: 48, r: 18, t: 40, b: 30 } });
      Q.setDomain(0, until, 0, run.peakInc * 1.15);
      Q.clear();
      Q.grid();
      Q.line(t.map(function (x, k) { return { x: x, y: thinned(C, every)[k] }; }), { color: ACCENT, width: 2 });
      Q.line([{ x: run.tPeakInc, y: 0 }, { x: run.tPeakInc, y: run.peakInc }], { color: FAINT, width: 1, dash: [2, 4] });
      Q.dot(run.tPeakInc, run.peakInc, { r: 4.5, color: ACCENT, ring: true });
      band(Q, 10, ['new infections per day, as a share of the population', 'new infections per day']);
      band(Q, 25, ['the new infections per day peak on ' + dayText(run.tPeakInc) + ', when ' + pct(run.sPeakInc, 1) + ' are still susceptible, before the number infectious does',
        'new infections: peak on ' + dayText(run.tPeakInc) + ', ' + pct(run.sPeakInc, 1) + ' still susceptible',
        'new infections peak: ' + dayText(run.tPeakInc) + ', S/N ' + pct(run.sPeakInc, 2)], { size: 10, color: ACCENT, mono: false });
      Q.aria('New infections per day for the same outbreak. They peak on ' + dayText(run.tPeakInc) + ', when ' + pct(run.sPeakInc, 1) + ' are still susceptible.');
    };
    function sirRead() {
      const c = sirCalc(), run = c.run, half = c.half, R0 = c.R0;
      const eq = sim.sirFinal(R0, SIR_I0);
      el('lab-sir-r0-val').textContent = MP.fmt(R0);
      put('lab-sir-beta', MP.fmt(c.beta, 4), 'lab-sir-beta-unit', 'per day');
      put('lab-sir-growth', MP.fmt(sim.rEff(R0, 1 - SIR_I0), 4));
      put('lab-sir-doubling', '≈ ' + MP.fmt(sim.sirDoubling(c.beta, SIR_GAMMA), 4), 'lab-sir-doubling-unit', 'days');
      putDay('lab-sir-peak-day', run.tPeakI);
      put('lab-sir-peak-s', pc(run.sPeakI, 3));
      put('lab-sir-peak-rule', pc(sim.sirPeakS(R0), 3));
      putDay('lab-sir-inc-day', run.tPeakInc);
      put('lab-sir-inc-s', pc(run.sPeakInc, 3));
      put('lab-sir-peak-i', pc(run.peakI, 3));
      put('lab-sir-threshold', pc(1 - 1 / R0, 3));
      put('lab-sir-final-eq', pc(eq, 3));
      put('lab-sir-final-run', pc(run.final, 3));
      put('lab-sir-overshoot', pc(run.final - (1 - 1 / R0), 3));
      putDay('lab-sir-dt', c.dt);
      put('lab-sir-step-peak', short(Math.abs(run.peakI - half.peakI), 4));
      put('lab-sir-step-final', short(Math.abs(run.final - half.final), 4));
      put('lab-sir-conserve', short(Math.max(run.gap, half.gap), 2));
      put('lab-sir-diff', short(Math.abs(run.final - eq), 2));
      // the logistic curve with the same start and the same early growth, on the day the number infectious
      // peaks: it is already far above, and it goes on rising while the infectious curve turns and falls
      put('lab-sir-logi-at', pc(sim.siCurve(c.beta - SIR_GAMMA, SIR_I0, run.tPeakI), 3));
    }
    el('lab-sir-r0').addEventListener('input', function () { sir.i = Number(el('lab-sir-r0').value); draw.sir(); sirRead(); });
    function sirStep(di) { sir.dti = Math.max(0, Math.min(SIR_DT.length - 1, sir.dti + di)); draw.sir(); sirRead(); }
    el('lab-sir-halve').addEventListener('click', function () { sirStep(1); });
    el('lab-sir-double').addEventListener('click', function () { sirStep(-1); });
    el('lab-sir-logi').addEventListener('click', function () {
      sir.logi = !sir.logi;
      el('lab-sir-logi').setAttribute('aria-pressed', sir.logi ? 'true' : 'false');
      draw.sir();
    });

    /* ----- Panel 3: one case, and chance decides -----
       Runs from a single case in a town of 100,000, until the infection dies out or 40 people are
       infectious at once. Infectious periods are exponentially distributed, with a mean of 7 days. */
    const CHANCE_R0 = [0.5, 0.8, 0.9, 1, 1.2, 1.5, 2, 3, 4], CHANCE_RUNS = 48, CHANCE_BIG = 40;
    const chance = { i: 6, seed: 1, paths: [] };
    function chanceRun() {
      const R0 = CHANCE_R0[chance.i];
      chance.paths = [];
      for (let k = 0; k < CHANCE_RUNS; k++) {
        const r = sim.outbreakRun(R0 * SIR_GAMMA, SIR_GAMMA, MP.rng(chance.seed * 1000 + k), CHANCE_BIG, SIR_N);
        const pts = [{ x: 0, y: 1 }];
        let T = 0, I = 1;
        r.events.forEach(function (ev) { T += ev.dt; I += ev.kind === 'infect' ? 1 : -1; pts.push({ x: T, y: I }); });
        chance.paths.push({ pts: pts, tookOff: r.tookOff });
      }
    }
    const chanceTookOff = function () { return chance.paths.filter(function (p) { return p.tookOff; }).length; };
    draw.chance = function () {
      const P = MPUI.plot.frame(el('lab-chance'), { height: 340, margin: { l: 48, r: 18, t: 40, b: 30 } });
      const R0 = CHANCE_R0[chance.i];
      let tMax = 0;
      chance.paths.forEach(function (p) { tMax = Math.max(tMax, p.pts[p.pts.length - 1].x); });
      tMax = Math.min(80, Math.max(20, Math.ceil(tMax / 10) * 10));
      P.setDomain(0, tMax, 0, CHANCE_BIG);
      P.clear();
      P.grid();
      P.line([{ x: 0, y: CHANCE_BIG }, { x: tMax, y: CHANCE_BIG }], { color: FAINT, width: 1, dash: [2, 4] });
      clipped(P, function () {
        chance.paths.forEach(function (p) { P.line(p.pts, { color: p.tookOff ? ACCENT : SOFT, width: p.tookOff ? 1.6 : 1 }); });
      });
      const tookOff = chanceTookOff(), share = tookOff / CHANCE_RUNS;
      const reach = sim.outbreakTheory(R0, CHANCE_BIG), rule = R0 > 1 ? 1 - 1 / R0 : 0;
      // the chance of reaching the take-off size is a little above the rule 1 − 1 ÷ R₀ (which is nothing at or below 1),
      // and comes down to it as the take-off size grows
      const said = function (v) { return 100 * v < 0.005 ? 'about nothing' : pct(v, 2); };
      const reachText = 'the chance of reaching ' + CHANCE_BIG + ' before dying out is ' + said(reach) + '; 1 − 1 ÷ R₀ gives ' + said(rule);
      band(P, 10, [CHANCE_RUNS + ' runs from one case in a town of ' + MP.fmt(SIR_N) + ', R₀ = ' + MP.fmt(R0) + ' (orange: took off)', CHANCE_RUNS + ' runs from one case, R₀ = ' + MP.fmt(R0), CHANCE_RUNS + ' runs, R₀ = ' + MP.fmt(R0)]);
      band(P, 25, [tookOff + ' of ' + CHANCE_RUNS + ' took off: ' + pct(share, 2) + '; ' + reachText,
        tookOff + ' of ' + CHANCE_RUNS + ' took off, ' + pct(share, 2) + ' (reaching ' + CHANCE_BIG + ': ' + said(reach) + '; 1 − 1 ÷ R₀: ' + said(rule) + ')',
        tookOff + ' of ' + CHANCE_RUNS + ': ' + pct(share, 2)], { size: 10, color: ACCENT, mono: false });
      P.aria(CHANCE_RUNS + ' chance runs from a single case with R nought ' + MP.fmt(R0) + ': ' + tookOff + ' reached ' + CHANCE_BIG + ' infectious people, the rest died out.');
    };
    function chanceRead() {
      const R0 = CHANCE_R0[chance.i], tookOff = chanceTookOff();
      el('lab-chance-r0-val').textContent = MP.fmt(R0);
      put('lab-chance-tookoff', tookOff + ' of ' + CHANCE_RUNS);
      put('lab-chance-share', pc(tookOff / CHANCE_RUNS, 2));
      put('lab-chance-reach', pc(sim.outbreakTheory(R0, CHANCE_BIG), 3));
      put('lab-chance-theory', pc(R0 > 1 ? 1 - 1 / R0 : 0, 3));
      put('lab-chance-big', MP.fmt(CHANCE_BIG), 'lab-chance-big-unit', 'people');
      put('lab-chance-mean', MP.fmt(1 / SIR_GAMMA), 'lab-chance-mean-unit', 'days');
    }
    el('lab-chance-r0').addEventListener('input', function () { chance.i = Number(el('lab-chance-r0').value); chanceRun(); draw.chance(); chanceRead(); });
    el('lab-chance-again').addEventListener('click', function () { chance.seed++; chanceRun(); draw.chance(); chanceRead(); });

    /* ----- arrive with every panel populated ----- */
    draw.loop();
    loopRead();
    draw.sir();
    sirRead();
    chanceRun();
    draw.chance();
    chanceRead();

    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
