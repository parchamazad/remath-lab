// Required Notice: Copyright (c) 2026 Mahdi Parcham Azad. PolyForm Noncommercial License 1.0.0, see LICENSE.
/* ============================================================
   Remath Lab ui — page chrome, placement & exercise engines,
   and the shared plot layer. Browser-only: the headless checker
   never reaches past the document guard.
   Plot layer is designed around module 12 (chaos) needs —
   time series, cobweb, bifurcation with zoom — and module 01's
   number line is built from the same primitives.
   ============================================================ */
(function () {
  'use strict';
  const globalScope = typeof window !== 'undefined' ? window : globalThis;
  const UI = {};
  globalScope.MPUI = UI;

  /* ============================================================
     Module catalogue — defined before the browser guard so the
     headless checker can audit ids, prereqs and file targets.
     ============================================================ */

  const svgOpen = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  UI.icons = {
    chev: svgOpen + '<path d="M6 3l5 5-5 5"/></svg>',
    check: svgOpen + '<path d="M2.5 8.5l3.5 3.5 7-8"/></svg>',
    cross: svgOpen + '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
    left: svgOpen + '<path d="M10 3L5 8l5 5"/></svg>',
    right: svgOpen + '<path d="M6 3l5 5-5 5"/></svg>'
  };

  const WORDMARK = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 19c4.5 0 3-7.5 8-7.5 4 0 3.5-6 8-8.5"/><circle cx="19" cy="3" r="1.7" fill="currentColor" stroke="none"/></svg>';

  UI.MODULES = [
    { id: '01', file: '01-numbers.html', title: 'Numbers & the number line', short: 'The four operations as motions', interactive: 'Number-line playground', prereqs: [], soft: [], placement: true, built: true,
      why: 'Every later system is updated by arithmetic.' },
    { id: '02', file: '02-fractions.html', title: 'Fractions, ratios & percentages', short: 'Parts of wholes, scaled recipes', interactive: 'Ratio mixer', prereqs: ['01'], soft: [], placement: true, built: true,
      why: 'Probabilities are fractions of outcomes, and power laws are about ratios.' },
    { id: '03', file: '03-functions.html', title: 'Functions & graphs', short: 'Rules that turn x into f(x)', interactive: 'Function plotter', prereqs: ['01', '02'], soft: [], placement: true, built: true,
      why: 'Update rules are functions, and later modules read them off graphs.' },
    { id: '04', file: '04-exponentials.html', title: 'Exponentials & logarithms', short: 'Repeated multiplication and how to count it', interactive: 'Growth race', prereqs: ['03'], soft: [], placement: true, built: true,
      why: 'Used for growth, for errors in chaotic systems, and for power laws.' },
    { id: '05', file: '05-iteration.html', title: 'Sequences & iteration', short: 'x\u2099\u208A\u2081 = f(x\u2099)', interactive: 'Iteration machine', prereqs: ['03', '04'], soft: [], placement: true, built: true,
      why: 'Dynamical systems, chaos and repeated games all repeat a rule.' },
    { id: '06', file: '06-cellular-automata.html', title: 'Cellular automata & emergence', short: 'Simple local rules, complex patterns', interactive: 'CA playground', prereqs: ['05'], soft: ['03'], placement: true, built: true,
      why: 'Shows emergence at small scale; rule 30 leads into probability.' },
    { id: '07', file: '07-probability.html', title: 'Probability & expected value', short: 'Counting and simulating chance', interactive: 'Probability lab', prereqs: ['02', '03'], soft: ['06'], placement: true, built: true,
      why: 'Needed for mixed strategies and random networks.' },
    { id: '08', file: '08-distributions.html', title: 'Normal & heavy-tailed distributions', short: 'When an average misleads', interactive: 'Distribution explorer', prereqs: ['07'], soft: ['04'], placement: true, built: true,
      why: 'The kind of distribution decides which methods you can use.' },
    { id: '09', file: '09-rates.html', title: 'Rates of change', short: 'The slope at one instant', interactive: 'Tangent explorer', prereqs: ['03', '04'], soft: [], placement: true, built: true,
      why: 'Stability is read off a slope, and chaos is measured by a rate.' },
    { id: '10', file: '10-feedback.html', title: 'Feedback & epidemics', short: 'Reinforcing and balancing loops, and the SIR model', interactive: 'Feedback and epidemic lab', prereqs: ['04', '09'], soft: [], placement: true, built: true,
      why: 'Reinforcing feedback amplifies and balancing feedback opposes, and a balancing loop with a delay can overshoot and oscillate. An epidemic has both loops.' },
    { id: '11', file: '11-dynamical-systems.html', title: 'Dynamical systems: rules that repeat', short: 'Fixed points, cycles and stability', interactive: '1-D playground', prereqs: ['05', '09'], soft: ['10'], placement: true, built: true,
      why: 'Gives the tools for chaos: fixed points, stability, attractors.' },
    { id: '12', file: '12-chaos.html', title: 'The logistic map & chaos', short: 'One dial, from order to chaos', interactive: 'Logistic explorer', prereqs: ['05', '11'], soft: ['09'], placement: true, built: true,
      why: 'Period doubling, sensitive dependence and the onset of chaos.' },
    { id: '13', file: '13-game-theory.html', title: 'Game theory', short: 'Payoffs, best responses, Nash', interactive: 'Game arena', prereqs: ['07'], soft: ['05', '08'], placement: true, built: true,
      why: 'Players who react to each other form a dynamical system.' },
    { id: '14', file: '14-networks.html', title: 'Networks & power laws', short: 'Hubs, growth, scale-free structure', interactive: 'Network lab', prereqs: ['07', '08'], soft: ['04', '12'], placement: true, built: true,
      why: 'Brings together emergence, power laws and simple rules.' }
  ];

  UI.moduleById = function (id) {
    for (const m of UI.MODULES) if (m.id === id) return m;
    return null;
  };

  if (typeof document === 'undefined') return; // everything below is browser-only

  const MP = window.MP;

  /* ---------- tiny DOM helper ---------- */

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        if (k === 'class') e.className = attrs[k];
        else if (k === 'text') e.textContent = attrs[k];
        else e.setAttribute(k, attrs[k]);
      }
    }
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ---------- progress (localStorage, offline) ---------- */

  const KEY = 'mathpath.progress'; // the project's first name, kept so saved progress is not lost

  let held = null;                       // the list when the browser refuses to store it: it then lasts until the page is left
  function store(a) {
    try { localStorage.setItem(KEY, JSON.stringify(a)); held = null; } catch (e) { held = a; }
  }

  UI.progress = {
    held: function () { return held !== null; },
    all: function () {
      if (held) return held.slice();
      try {
        const v = JSON.parse(localStorage.getItem(KEY) || '[]');
        return Array.isArray(v) ? v : [];
      } catch (e) { return []; }
    },
    has: function (id) { return UI.progress.all().indexOf(id) >= 0; },
    mark: function (id) {
      const a = UI.progress.all();
      if (a.indexOf(id) < 0) {
        a.push(id);
        store(a);
      }
      UI.refreshDots();
    },
    unmark: function (id) {
      const a = UI.progress.all().filter(function (x) { return x !== id; });
      store(a);
      UI.refreshDots();
    },
    toggle: function (id) { UI.progress.has(id) ? UI.progress.unmark(id) : UI.progress.mark(id); }
  };

  /* ---------- chrome: topbar + footer ---------- */

  UI.refreshDots = function () {
    const done = UI.progress.all().length;
    document.querySelectorAll('.dots').forEach(function (d) {
      const here = d.getAttribute('data-here');
      d.setAttribute('aria-label', 'Course progress: ' + done + ' of ' + UI.MODULES.length + ' modules complete');
      d.querySelectorAll('.dot').forEach(function (dot) {
        const id = dot.getAttribute('data-dot');
        dot.setAttribute('data-done', UI.progress.has(id) ? 'true' : 'false');
        dot.setAttribute('data-here', id === here ? 'true' : 'false');
      });
    });
  };

  UI.chrome = function (opts) {
    const moduleId = opts && opts.moduleId;
    const mod = moduleId ? UI.moduleById(moduleId) : null;
    const top = document.getElementById('site-top');
    const foot = document.getElementById('site-foot');

    if (top) {
      const dots = el('span', { class: 'dots', role: 'img', 'data-here': moduleId || '' });
      dots.setAttribute('aria-label', 'Course progress: ' + UI.progress.all().length + ' of ' + UI.MODULES.length + ' modules complete');
      UI.MODULES.forEach(function (m) {
        dots.appendChild(el('span', {
          class: 'dot', 'data-dot': m.id,
          title: Number(m.id) + '. ' + m.title
        }));
      });

      const meta = el('span', { class: 'topbar-meta' });
      if (mod) {
        meta.appendChild(el('span', { text: 'Module ' + Number(mod.id) + ' of ' + UI.MODULES.length }));
      } else {
        meta.appendChild(el('span', { text: UI.MODULES.length + '-module path' }));
      }
      meta.appendChild(dots);

      const brand = el('div', { class: 'brand' }, '<a class="home" href="https://parchamazad.com/"><picture><source media="(max-width: 720px)" srcset="assets/logo-symbol.svg"><img src="assets/logo.svg" alt="Mahdi Parcham Azad, home page" width="209" height="32"></picture></a>');
      brand.appendChild(el('a', { class: 'wordmark', href: 'index.html', 'aria-label': 'Remath Lab home' }, WORDMARK + '<span>Remath Lab</span>'));
      top.appendChild(brand);
      top.appendChild(meta);
    }

    if (foot && mod) {
      const idx = UI.MODULES.indexOf(mod);
      const nav = el('nav', { class: 'pagenav', 'aria-label': 'Module navigation' });

      if (idx > 0) {
        const prev = UI.MODULES[idx - 1];
        nav.appendChild(el('span', { class: 'dir', 'aria-hidden': 'true' }, UI.icons.left));
        nav.appendChild(el('a', { href: prev.file, text: prev.title }));
      }
      if (idx < UI.MODULES.length - 1) {
        const next = UI.MODULES[idx + 1];
        if (next.built) {
          nav.appendChild(el('a', { href: next.file, text: next.title }));
        } else {
          nav.appendChild(el('span', { class: 'dir', text: next.title + ' (in preparation)' }));
        }
        nav.appendChild(el('span', { class: 'dir', 'aria-hidden': 'true' }, UI.icons.right));
      }
      foot.appendChild(nav);

      const done = UI.progress.has(mod.id);
      const markBtn = el('button', {
        class: 'btn btn--ghost', type: 'button',
        'aria-pressed': done ? 'true' : 'false',
        text: done ? 'Completed' : 'Mark complete'
      });
      markBtn.addEventListener('click', function () {
        UI.progress.toggle(mod.id);
        const now = UI.progress.has(mod.id);
        markBtn.textContent = !now ? 'Mark complete' : UI.progress.held() ? 'Completed, but this browser will not save it' : 'Completed';
        markBtn.setAttribute('aria-pressed', now ? 'true' : 'false');
      });
      foot.appendChild(markBtn);
    }

    if (foot && !mod) {
      foot.appendChild(el('span', { class: 'colophon', text: 'Works offline. Your browser computes every answer.' }));
    }
    if (foot) {
      foot.appendChild(el('p', { class: 'colophon byline' }, 'Hobby research by <a href="https://parchamazad.com/">Mahdi Parcham Azad</a>, board advisor in cosmetics and personal care. The lessons and their checks are <a href="https://github.com/parchamazad/remath-lab">on GitHub</a>.'));
      foot.appendChild(el('p', { class: 'colophon licence' }, '© 2026 Mahdi Parcham Azad. Free to use, share and adapt for noncommercial purposes, with credit. Terms: <a href="https://creativecommons.org/licenses/by-nc/4.0/">lessons</a>, <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">code</a>.'));
    }

    // the module's own title, from the same list as the map and the footer
    const main = document.querySelector('main');
    if (mod && main) {
      const head = el('header', { class: 'mod-head' });
      head.appendChild(el('h1', { text: mod.title }));
      main.insertBefore(head, main.firstChild);
    }

    // on-this-page nav, built from the page's own sections
    if (mod) {
      const secs = document.querySelectorAll('main section[id]');
      if (secs.length > 1) {
        const nav = el('nav', { class: 'pathnav', 'aria-label': 'On this page' });
        let added = 0;
        secs.forEach(function (s) {
          const h = s.querySelector('.section-head h2');
          if (!h) return;
          nav.appendChild(el('a', { href: '#' + s.id, text: h.textContent }));
          added++;
        });
        if (added) top.after(nav);
      }
    }

    UI.refreshDots();
    renderCalc(document);
    // a playground panel that opens later, or a table that fills up, changes size without the window doing so
    if (window.ResizeObserver) {
      const seen = new ResizeObserver(reachTables);
      document.querySelectorAll('.tbl-wrap, .tbl-wrap > table').forEach(function (n) { seen.observe(n); });
    } else UI.onResize(reachTables);
    announceCharts();
    // charts write their labels in the page's fonts, which can arrive after the first drawing: draw once more then
    if (document.fonts && document.fonts.load) {
      Promise.all(['500 11px Archivo', '11px "IBM Plex Mono"', '11px "Remath Symbols Sans"', '11px "Remath Symbols Mono"'].map(function (f) { return document.fonts.load(f, 'x\u03bb'); }))
        .then(function () { window.dispatchEvent(new Event('resize')); }, function () { /* the fallback fonts stay */ });
    }
  };

  // a table wider than its box scrolls sideways: the box takes the keyboard's focus then, and only then
  function reachTables() {
    document.querySelectorAll('.tbl-wrap').forEach(function (w) {
      if (w.scrollWidth > w.clientWidth + 1) {
        w.setAttribute('tabindex', '0');
        w.setAttribute('role', 'region');
        w.setAttribute('aria-label', 'Table, scrolls sideways');
      } else {
        ['tabindex', 'role', 'aria-label'].forEach(function (k) { w.removeAttribute(k); });
      }
    });
  }

  // for a screen reader: a moment after a slider or button in a playground is used, say what its chart shows now
  function announceCharts() {
    const main = document.querySelector('main');
    if (!main) return;
    const say = el('div', { class: 'sr-only', role: 'status' });
    main.appendChild(say);
    let t = 0;
    function later(ev) {
      const wrap = ev.target.closest && ev.target.closest('.stage-wrap');
      if (!wrap || (ev.type === 'click' && !ev.target.closest('button'))) return;
      clearTimeout(t);
      t = setTimeout(function () {
        const c = Array.from(wrap.querySelectorAll('canvas[role="img"]')).filter(function (v) { return v.offsetWidth > 0; })[0];
        if (c) say.textContent = c.getAttribute('aria-label') || '';
      }, 900);
    }
    main.addEventListener('change', later);
    main.addEventListener('click', later);
  }

  /* ---------- data-calc: computed numbers only, never handwritten ---------- */

  // Some numbers are the result of a whole simulation (modules 08 and 12). The work stops every
  // 40 ms to let the browser draw the page, and goes on where it left off.
  function renderCalc(root) {
    const nodes = Array.from(root.querySelectorAll('[data-calc]'));
    let at = 0;
    (function some() {
      const start = performance.now();
      while (at < nodes.length) {
        fillCalc(nodes[at++]);
        if (at < nodes.length && performance.now() - start > 40) { setTimeout(some, 0); return; }
      }
      reachTables();
    })();
  }

  function fillCalc(node) {
    const expr = node.getAttribute('data-calc');
    const sig = node.getAttribute('data-calc-digits');
    try {
      node.textContent = MP.fmt(MP.evalCalc(expr), sig ? Number(sig) : undefined);
      node.classList.add('num');
      node.setAttribute('title', '= ' + expr);
    } catch (e) {
      node.textContent = '\u2014';
      node.setAttribute('data-calc-error', String(e && e.message || e));
    }
  }

  /* ---------- placement check (every module) ---------- */

  // spec: { gens: [fn(rng) -> prob], pass: 4, next: moduleId } — no `next` in the last module
  UI.placement = function (mount, spec) {
    const card = el('div', { class: 'placement-card', 'data-done': 'false' });
    card.appendChild(el('p', { class: 'ex-no', text: 'Placement check, ' + spec.gens.length + ' questions' }));
    card.appendChild(el('p', { class: 'ex-prompt', text: 'If these are routine, you can ' + (spec.next ? 'skip ahead to the next module.' : 'go straight to the playground.') }));

    const rows = [];
    const seedBase = spec.seedBase || 901;
    spec.gens.forEach(function (gen, i) {
      const prob = gen(MP.rng(seedBase + i));
      const row = el('div', { class: 'placement-q' });
      row.appendChild(el('span', { class: 'qno', text: String(i + 1) }));
      const qtext = el('span', { class: 'qtext' });
      qtext.innerHTML = prob.prompt;
      row.appendChild(qtext);
      const input = el('input', { type: 'text', inputmode: 'text', 'aria-label': 'Placement answer ' + (i + 1), autocomplete: 'off' });
      row.appendChild(input);
      const mark = el('span', { class: 'qmark', role: 'status' });
      row.appendChild(mark);
      card.appendChild(row);
      rows.push({ prob: prob, row: row, input: input, mark: mark });
    });

    const verdict = el('div', { class: 'placement-verdict', 'aria-live': 'polite' });
    const actions = el('div', { class: 'verdict-actions' });
    verdict.appendChild(el('p', { class: 'verdict-text' }));
    verdict.appendChild(actions);
    card.appendChild(verdict);

    const checkBtn = el('button', { class: 'btn', type: 'button', text: 'Check my answers' });
    card.insertBefore(checkBtn, verdict);

    function grade() {
      if (checkBtn.disabled) return;                                             // Enter in a field after the check has been graded
      let score = 0;
      rows.forEach(function (r) {
        let ok = false;
        let u = null, parseErr = null;
        try { u = MP.evalCalc(r.input.value); } catch (e) { parseErr = e; }
        if (r.prob.check) {
          ok = !!r.prob.check(parseErr ? null : u, r.input.value);
        } else if (!parseErr) {
          const tol = r.prob.tol !== undefined ? r.prob.tol : 1e-9 * Math.max(1, Math.abs(r.prob.answer));
          ok = MP.accept(r.prob, u, r.input.value, tol) !== '';
        }
        r.mark.innerHTML = (ok ? UI.icons.check : UI.icons.cross) + '<span class="sr-only">' + (ok ? 'right' : 'not right') + '</span>';
        r.mark.setAttribute('data-mark', ok ? 'ok' : 'no');
        r.input.readOnly = true;
        const sol = el('details', { class: 'sol' });
        sol.appendChild(el('summary', { text: 'Show worked solution' }));
        sol.appendChild(el('div', { class: 'sol-body' }, r.prob.solution));
        r.row.appendChild(sol);
        if (ok) score++;
      });
      card.setAttribute('data-done', 'true');
      const text = verdict.querySelector('.verdict-text');
      const nextMod = UI.moduleById(spec.next);
      if (score >= (spec.pass || 4)) {
        text.textContent = score + ' of ' + rows.length + '. You are current. ' + (spec.next ? 'Skip ahead' : 'Go straight to the playground') + '; the refresher below stays here for later.';
        if (!spec.next) {                                                        // the last module: nothing to skip ahead to
          actions.appendChild(el('a', { class: 'btn btn--accent', href: '#play', text: 'Go to the playground' }));
        } else if (nextMod && nextMod.built) {
          actions.appendChild(el('a', { class: 'btn btn--accent', href: nextMod.file, text: 'Go to module ' + Number(nextMod.id) + ', ' + nextMod.title }));
        } else {
          actions.appendChild(el('span', { class: 'colophon', text: nextMod ? 'Next (' + nextMod.title + ') is still in preparation. The refresher below is there meanwhile.' : '' }));
        }
      } else {
        text.textContent = score + ' of ' + rows.length + '. The refresher is worth reading: the read section below is short, and the playground makes the rules visible.';
        const go = el('a', { class: 'btn', href: '#read', text: 'Start the refresher' });
        actions.appendChild(go);
      }
      const again = el('button', { class: 'btn btn--ghost', type: 'button', text: 'Try five others' });
      again.addEventListener('click', function () {                              // the answers are on the page now, so a second try gets new questions
        const next = Object.assign({}, spec, { seedBase: seedBase + 10 });
        mount.removeChild(card);
        UI.placement(mount, next).querySelector('input').focus();
      });
      actions.appendChild(again);
      checkBtn.disabled = true;
      checkBtn.textContent = 'Checked';
    }

    checkBtn.addEventListener('click', grade);
    rows.forEach(function (r) {
      r.input.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        // on to the next empty answer; the check runs only once none is left
        const at = rows.indexOf(r), empty = rows.slice(at + 1).concat(rows.slice(0, at + 1)).filter(function (q) { return !q.input.value.trim(); })[0];
        if (empty) empty.input.focus(); else grade();
      });
    });

    mount.appendChild(card);
    return card;
  };

  /* ---------- exercise engine ---------- */

  // spec: { seedBase: number, items: [{ id, gen }] } — gen(rng) -> prob
  // prob: { prompt (html), answer, tol?, check?(u, raw), percent?, solution (html) }
  // check receives the parsed value AND the raw input string, so
  // form-graded exercises (lowest terms) can inspect what was typed.
  // percent marks a probability asked "as a percentage": a bare "16.67"
  // is then read as 16.67%.
  UI.exercises = function (mount, spec) {
    spec.items.forEach(function (item, i) {
      const prob = item.gen(MP.rng((spec.seedBase || 100) + i * 7 + 1));
      const box = el('div', { class: 'exercise' });
      box.appendChild(el('p', { class: 'ex-no', text: 'Problem ' + (i + 1) + (item.tag ? ': ' + item.tag : '') }));
      const prompt = el('p', { class: 'ex-prompt' });
      prompt.innerHTML = prob.prompt;
      box.appendChild(prompt);

      const row = el('div', { class: 'ex-row' });
      const input = el('input', {
        type: 'text', inputmode: 'text', autocomplete: 'off',
        'aria-label': 'Answer for exercise ' + (i + 1)
      });
      row.appendChild(input);
      const check = el('button', { class: 'btn', type: 'button', text: 'Check' });
      row.appendChild(check);
      const feedback = el('p', { class: 'feedback', 'data-state': 'wait', role: 'status', 'aria-live': 'polite' });
      feedback.id = 'ex-fb-' + (spec.seedBase || 100) + '-' + i;
      input.setAttribute('aria-describedby', feedback.id);
      row.appendChild(feedback);
      box.appendChild(row);

      const sol = el('details', { class: 'sol' });
      sol.appendChild(el('summary', { text: 'Show worked solution' }));
      const solBody = el('div', { class: 'sol-body' });
      solBody.innerHTML = prob.solution;
      sol.appendChild(solBody);
      box.appendChild(sol);

      function grade() {
        let u = null, parseErr = null;
        try { u = MP.evalCalc(input.value); } catch (e) { parseErr = e; }
        let ok, precise = true;
        if (prob.check) {
          // check-based exercises grade the raw input; u may be null when
          // the input isn't a numeric expression (e.g. word answers)
          ok = !!prob.check(parseErr ? null : u, input.value);
        } else {
          if (parseErr) {
            const msg = String(parseErr && parseErr.message || parseErr)
              .replace(/^evalCalc:\s*/, '')
              .replace(/\s*\(at [^)]*\)\s*$/, '');
            feedback.textContent = msg.indexOf('ambiguous') >= 0
              ? msg
              : 'That does not read as a number. Try digits, or an expression like 2^10.';
            feedback.setAttribute('data-state', 'wait');
            return;
          }
          const tol = prob.tol !== undefined ? prob.tol : 1e-9 * Math.max(1, Math.abs(prob.answer));
          const how = MP.accept(prob, u, input.value, tol);
          ok = how !== '';
          if (how === 'rounded') precise = false;
        }
        if (ok) {
          feedback.textContent = precise ? 'Correct.' : 'Correct, at the precision you gave.';
          feedback.setAttribute('data-state', 'ok');
          check.disabled = true;
          input.readOnly = true;
        } else {
          feedback.textContent = 'Not yet. Change your answer and check again, or open the worked solution.';
          feedback.setAttribute('data-state', 'no');
        }
      }

      check.addEventListener('click', grade);
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); grade(); }
      });

      mount.appendChild(box);
    });
  };

  /* ---------- map page ---------- */

  UI.map = function (mount) {
    const list = el('ol', { class: 'mod-list' });
    const here = UI.MODULES.find(function (m) { return m.built && !UI.progress.has(m.id); }) || null;

    UI.MODULES.forEach(function (m, idx) {
      const li = el('li', { class: 'mod-item', 'data-mod': m.id });
      li.appendChild(el('span', { class: 'mod-node', 'aria-hidden': 'true' }));

      const card = el('div', { class: 'mod-card' + (m.built ? '' : ' mod-card--tba') });
      const topRow = el('div', { class: 'mod-card-top' });
      topRow.appendChild(el('span', { class: 'mod-no', text: String(Number(m.id)) }));
      topRow.appendChild(el('h2', { class: 'mod-title', text: m.title }));
      topRow.appendChild(el('span', { class: 'mod-tag', text: m.interactive }));
      card.appendChild(topRow);
      card.appendChild(el('p', { class: 'mod-line', text: m.why }));

      const meta = el('div', { class: 'mod-meta' });
      m.prereqs.forEach(function (p) {
        meta.appendChild(el('span', { class: 'chip chip--prereq', 'data-prereq': p, text: 'Needs module ' + Number(p) }));
      });
      m.soft.forEach(function (p) {
        meta.appendChild(el('span', { class: 'chip chip--prereq', 'data-prereq': p, text: 'Module ' + Number(p) + ' helps' }));
      });
      if (!m.built) meta.appendChild(el('span', { class: 'chip', text: 'in preparation' }));
      card.appendChild(meta);

      if (m.built) {
        const a = el('a', { class: 'mod-link', href: m.file, 'aria-label': 'Open module ' + m.id + ': ' + m.title });
        a.appendChild(card);
        li.appendChild(a);
      } else {
        li.appendChild(card);
      }

      if (UI.progress.has(m.id)) li.setAttribute('data-done', 'true');
      if (here && here.id === m.id) li.setAttribute('data-here', 'true');

      // prereq highlighting on hover / focus
      function glow(on) {
        const targets = m.prereqs.concat(m.soft);
        document.querySelectorAll('.mod-item').forEach(function (other) {
          const oid = other.getAttribute('data-mod');
          other.setAttribute('data-prereq-glow', on && targets.indexOf(oid) >= 0 ? 'true' : 'false');
        });
      }
      li.addEventListener('mouseenter', function () { glow(true); });
      li.addEventListener('mouseleave', function () { glow(false); });
      const link = li.querySelector('a');
      if (link) {
        link.addEventListener('focus', function () { glow(true); });
        link.addEventListener('blur', function () { glow(false); });
      }

      list.appendChild(li);
      void idx;
    });

    mount.appendChild(list);
    const rail = el('span', { class: 'path-rail', 'aria-hidden': 'true' });
    mount.appendChild(rail);
    UI.refreshDots();
  };

  /* ---------- animation ---------- */

  // Returns a cancel handle. Honors prefers-reduced-motion (single final frame).
  UI.anim = function (durationMs, onFrame, onDone) {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { onFrame(1); if (onDone) onDone(); return function () {}; }
    const t0 = performance.now();
    let raf = 0;
    function step(now) {
      const t = Math.min(1, (now - t0) / durationMs);
      onFrame(t);
      if (t < 1) raf = requestAnimationFrame(step);
      else if (onDone) onDone();
    }
    raf = requestAnimationFrame(step);
    return function cancel() { if (raf) cancelAnimationFrame(raf); raf = 0; };
  };

  UI.onResize = function (fn) {
    let t = 0;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(fn, 120);
    });
  };

  /* ============================================================
     PLOT LAYER
     Pure math lives in core.js (MP.*); everything here draws.
     Shared look: paper background, graph-paper grid, mono labels.
     ============================================================ */

  UI.plot = {};

  const cssCache = {};
  function cssVar(name) {
    if (!(name in cssCache)) {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      cssCache[name] = v || '#000';
    }
    return cssCache[name];
  }

  function makePlot(canvas, opts) {
    const o = opts || {};
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(200, canvas.clientWidth || canvas.parentElement.clientWidth || 640);
    const cssH = o.height || 320;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const m = Object.assign({ l: 40, r: 16, t: 14, b: 28 }, o.margin);
    const plot = {
      canvas: canvas, ctx: ctx, W: cssW, H: cssH, m: m,
      dom: { x0: 0, x1: 1, y0: 0, y1: 1 },

      setDomain: function (x0, x1, y0, y1) {
        plot.dom = { x0: x0, x1: x1, y0: y0, y1: y1 };
      },

      sx: function (x) { return m.l + (x - plot.dom.x0) / (plot.dom.x1 - plot.dom.x0) * (cssW - m.l - m.r); },
      sy: function (y) { return cssH - m.b - (y - plot.dom.y0) / (plot.dom.y1 - plot.dom.y0) * (cssH - m.t - m.b); },
      ux: function (px) { return plot.dom.x0 + (px - m.l) / (cssW - m.l - m.r) * (plot.dom.x1 - plot.dom.x0); },
      uy: function (py) { return plot.dom.y0 + (cssH - m.b - py) / (cssH - m.t - m.b) * (plot.dom.y1 - plot.dom.y0); },

      clear: function () {
        ctx.clearRect(0, 0, cssW, cssH);
        ctx.fillStyle = cssVar('--paper');
        ctx.fillRect(0, 0, cssW, cssH);
      },

      // graph-paper grid + mono tick labels
      grid: function (g) {
        const xt = g && g.xTicks || MP.niceTicks(plot.dom.x0, plot.dom.x1, 8);
        const yt = g && g.yTicks || MP.niceTicks(plot.dom.y0, plot.dom.y1, 6);
        ctx.strokeStyle = cssVar('--line-soft');
        ctx.lineWidth = 1;
        ctx.beginPath();
        xt.forEach(function (t) {
          const x = Math.round(plot.sx(t)) + 0.5;
          ctx.moveTo(x, m.t); ctx.lineTo(x, cssH - m.b);
        });
        yt.forEach(function (t) {
          const y = Math.round(plot.sy(t)) + 0.5;
          ctx.moveTo(m.l, y); ctx.lineTo(cssW - m.r, y);
        });
        ctx.stroke();

        // where tick labels would run into their neighbours, only every second, third … is written: the
        // rounder ones, multiples of the wider step (the grid lines are all kept)
        const thinned = function (ticks, lo, hi, pos, room) {
          const shown = ticks.filter(function (t) { return t >= lo && t <= hi; });
          if (shown.length < 2) return shown;
          const widest = Math.max.apply(null, shown.map(function (t) { return ctx.measureText(MP.fmt(t, 6)).width; }));
          const step = Math.abs(shown[1] - shown[0]);
          let every = 1;
          while (every < shown.length && Math.abs(pos(shown[1]) - pos(shown[0])) * every < widest + room) every++;
          if (every === 1 || !(step > 0)) return shown;
          const big = step * every;
          const round = shown.filter(function (t) { return Math.abs(t / big - Math.round(t / big)) < 1e-6; });
          return round.length ? round : shown.filter(function (t, i) { return i % every === 0; });
        };
        ctx.fillStyle = cssVar('--ink-faint');
        ctx.font = '10px ' + cssVar('--font-mono');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        if (!(g && g.xLabels === false)) {
          thinned(xt, plot.dom.x0, plot.dom.x1, plot.sx, 8).forEach(function (t) {
            ctx.fillText(MP.fmt(t, 6), plot.sx(t), cssH - m.b + 5);
          });
        }
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        if (!(g && g.yLabels === false)) {
          thinned(yt, plot.dom.y0, plot.dom.y1, plot.sy, 3).forEach(function (t) {
            ctx.fillText(MP.fmt(t, 6), m.l - 6, plot.sy(t));
          });
        }

        // frame
        ctx.strokeStyle = cssVar('--line');
        ctx.strokeRect(m.l + 0.5, m.t + 0.5, cssW - m.l - m.r - 1, cssH - m.t - m.b - 1);
        return plot;
      },

      line: function (pts, style) {
        const s = style || {};
        // a point without x and y (a simulation's {t, y}, say) is dropped by the canvas without a word
        if (pts.some(function (p) { return p.x === undefined || p.y === undefined; })) {
          console.error('plot.line: ' + pts.length + ' points, at least one without x and y — that stretch of the line is not drawn');
        }
        ctx.strokeStyle = s.color || cssVar('--ink');
        ctx.lineWidth = s.width || 1.8;
        ctx.setLineDash(s.dash || []);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach(function (p, k) {
          const x = plot.sx(p.x), y = plot.sy(p.y);
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        return plot;
      },

      dot: function (x, y, style) {
        const s = style || {};
        ctx.beginPath();
        ctx.arc(plot.sx(x), plot.sy(y), s.r || 4, 0, Math.PI * 2);
        ctx.fillStyle = s.color || cssVar('--accent');
        ctx.fill();
        if (s.ring) {
          ctx.strokeStyle = cssVar('--paper');
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        return plot;
      },

      label: function (text, x, y, style) {
        const s = style || {};
        // small lettering needs the darker accent to be readable on the paper; lines and dots keep the bright one
        ctx.fillStyle = s.color === cssVar('--accent') ? cssVar('--accent-deep') : s.color || cssVar('--ink');
        ctx.font = (s.size || 11) + 'px ' + (s.mono === false ? cssVar('--font-ui') : cssVar('--font-mono'));
        ctx.textAlign = s.align || 'left';
        ctx.textBaseline = s.baseline || 'middle';
        ctx.fillText(text, x, y);
        return plot;
      },

      aria: function (text) {
        canvas.setAttribute('role', canvas.getAttribute('data-role') || 'img');
        canvas.setAttribute('aria-label', text);
      }
    };
    canvas.__plotRef = plot; // zoom/pan handlers read geometry from here
    return plot;
  }

  // Public primitive: modules that need a custom drawing (module 03's
  // function grapher) build on the same frame/grid/line/dot stack.
  UI.plot.frame = makePlot;

  /* ----- number line (module 01; same primitives as everything below) ----- */

  // opts: { domain {lo,hi}, height, markers [{x, kind, label}], ariaLabel }
  // Returns handle { plot, redraw(markers, domain), pxToX, xToPx }.
  UI.plot.numberline = function (canvas, opts) {
    const handle = {
      domain: opts.domain || { lo: -20, hi: 20 },
      markers: opts.markers || [],
      plot: null,
      redraw: function (markers, domain) {
        if (markers) handle.markers = markers;
        if (domain) handle.domain = domain;
        const d = handle.domain;
        const P = makePlot(canvas, {
          height: opts.height || 150,
          margin: { l: 26, r: 26, t: 10, b: 18 }
        });
        handle.plot = P;
        P.setDomain(d.lo, d.hi, -1, 1);
        P.clear();

        // graph paper backdrop rows (the line draws its own labels)
        P.grid({ xTicks: MP.niceTicks(d.lo, d.hi, 10), yTicks: [], xLabels: false });

        // the line itself
        const yMid = P.sy(0);
        P.line([{ x: d.lo, y: 0 }, { x: d.hi, y: 0 }], { color: cssVar('--ink'), width: 1.6 });

        // arrowhead at the high end
        const pxEnd = P.sx(d.hi);
        P.ctx.beginPath();
        P.ctx.strokeStyle = cssVar('--ink');
        P.ctx.lineWidth = 1.6;
        P.ctx.moveTo(pxEnd - 9, yMid - 4);
        P.ctx.lineTo(pxEnd, yMid);
        P.ctx.lineTo(pxEnd - 9, yMid + 4);
        P.ctx.stroke();

        // integer ticks + labels
        const ticks = MP.niceTicks(d.lo, d.hi, 10);
        ticks.forEach(function (t) {
          const x = P.sx(t);
          P.ctx.strokeStyle = cssVar('--ink-faint');
          P.ctx.lineWidth = 1;
          P.ctx.beginPath();
          P.ctx.moveTo(x, yMid - 5); P.ctx.lineTo(x, yMid + 5);
          P.ctx.stroke();
          P.ctx.fillStyle = cssVar('--ink-faint');
          P.ctx.font = '10px ' + cssVar('--font-mono');
          P.ctx.textAlign = 'center';
          P.ctx.textBaseline = 'top';
          P.ctx.fillText(MP.fmt(t, 6), x, yMid + 7);
        });

        // markers. One outside the view is not drawn; a label near an end of the line slides in so that it
        // stays whole; two labels that would sit on top of each other take separate rows
        const placed = [];
        (handle.markers || []).forEach(function (mk) {
          if (mk.x < d.lo || mk.x > d.hi) return;
          const x = P.sx(mk.x);
          const y = yMid;
          if (mk.kind === 'target') {
            P.ctx.beginPath();
            P.ctx.arc(x, y, 8, 0, Math.PI * 2);
            P.ctx.strokeStyle = cssVar('--ink-soft');
            P.ctx.lineWidth = 2;
            P.ctx.setLineDash([3, 3]);
            P.ctx.stroke();
            P.ctx.setLineDash([]);
          } else {
            P.dot(mk.x, 0, { r: 6.5, color: cssVar('--accent'), ring: true });
          }
          if (mk.label) {
            P.ctx.font = '11px ' + cssVar('--font-mono');
            const half = P.ctx.measureText(mk.label).width / 2;
            const lx = Math.max(P.m.l + half, Math.min(P.W - P.m.r - half, x));
            let row = 0;
            while (placed.some(function (b) { return b.row === row && Math.abs(b.x - lx) < b.half + half + 4; })) row++;
            placed.push({ x: lx, half: half, row: row });
            P.label(mk.label, lx, yMid - 22 - 14 * row, { align: 'center', size: 11, color: mk.kind === 'target' ? cssVar('--ink-soft') : cssVar('--ink') });
          }
        });

        if (opts.ariaLabel) P.aria(opts.ariaLabel);
        return handle;
      },
      pxToX: function (px) { return handle.plot ? handle.plot.ux(px) : handle.domain.lo; },
      xToPx: function (x) { return handle.plot ? handle.plot.sx(x) : 0; }
    };
    handle.redraw();
    return handle;
  };

  /* ----- time series ----- */

  // canvas, series: [{ pts: [{x,y}], color, width, dash }], opts: { xDomain, yDomain, height, ariaLabel }
  UI.plot.timeseries = function (canvas, series, opts) {
    const o = opts || {};
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    series.forEach(function (s) {
      s.pts.forEach(function (p) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      });
    });
    if (!isFinite(x0)) { x0 = 0; x1 = 1; y0 = 0; y1 = 1; }
    const padY = (y1 - y0) * 0.08 || 0.1;
    const P = makePlot(canvas, { height: o.height || 300, margin: o.margin });
    P.setDomain(
      o.xDomain ? o.xDomain[0] : x0,
      o.xDomain ? o.xDomain[1] : x1,
      o.yDomain ? o.yDomain[0] : y0 - padY,
      o.yDomain ? o.yDomain[1] : y1 + padY
    );
    P.clear();
    P.grid();
    series.forEach(function (s) {
      P.line(s.pts, { color: s.color || cssVar('--ink'), width: s.width || 1.8, dash: s.dash });
    });
    if (o.xLabel) P.label(o.xLabel, P.W - P.m.r, P.H - 8, { align: 'right', size: 10, color: cssVar('--ink-faint'), mono: false });
    if (o.ariaLabel) P.aria(o.ariaLabel);
    return P;
  };

  /* ----- cobweb diagram ----- */

  // opts: { f, x0, n, domain [lo, hi], curvePts, showDiagonal, ariaLabel, height, marker }
  UI.plot.cobweb = function (canvas, opts) {
    const o = opts || {};
    const d = o.domain || [0, 1];
    const P = makePlot(canvas, { height: o.height || 320, margin: o.margin });
    P.setDomain(d[0], d[1], d[0], d[1]);
    P.clear();
    P.grid();

    // curve
    const N = o.curvePts || 220;
    const curve = [];
    for (let k = 0; k <= N; k++) {
      const x = d[0] + (d[1] - d[0]) * (k / N);
      curve.push({ x: x, y: o.f(x) });
    }
    P.line(curve, { color: cssVar('--ink'), width: 1.8 });

    // diagonal
    if (o.showDiagonal !== false) {
      P.line([{ x: d[0], y: d[0] }, { x: d[1], y: d[1] }], { color: cssVar('--ink-faint'), width: 1.2, dash: [5, 4] });
    }

    // staircase
    const path = MP.cobwebPath(o.f, o.x0, o.n || 0);
    const pts = path.map(function (p) { return { x: p.x, y: p.y }; });
    P.line(pts, { color: cssVar('--ink-soft'), width: 1.6 });

    // live point
    const last = path[path.length - 1];
    P.dot(last.x, last.y, { r: 4.5, color: cssVar('--accent'), ring: true });

    if (o.ariaLabel) P.aria(o.ariaLabel);
    return P;
  };

  /* ----- bifurcation diagram (self-zooming on the r axis) ----- */

  // opts: { f, domain {r0, r1}, yRange [lo, hi], height, steps, skip, keep, x0,
  //        onHover (r, x) -> void, ariaLabel }
  // Returns { redraw(), view() }.
  UI.plot.bifurcation = function (canvas, opts) {
    const o = opts || {};
    const full = o.domain || { r0: 2.4, r1: 4 };
    let view = { r0: full.r0, r1: full.r1 };
    const yR = o.yRange || [-0.05, 1.05];
    let pending = 0;

    function draw() {
      const P = makePlot(canvas, { height: o.height || 360, margin: { l: 44, r: 16, t: 14, b: 28 } });
      handle.plot = P;
      P.setDomain(view.r0, view.r1, yR[0], yR[1]);
      P.clear();
      P.grid({ yTicks: MP.niceTicks(yR[0], yR[1], 5) });

      const steps = o.steps || 600;
      const data = MP.bifurcationData(o.f, view.r0, view.r1, Math.max(40, Math.round(steps * (view.r1 - view.r0) / (full.r1 - full.r0))), {
        skip: o.skip || 300, keep: o.keep || 110, x0: o.x0 === undefined ? 0.4 : o.x0
      });
      const ctx = P.ctx;
      ctx.fillStyle = cssVar('--ink');
      ctx.globalAlpha = 0.32;
      data.forEach(function (row) {
        const px = P.sx(row.r);
        row.ys.forEach(function (y) {
          if (y < yR[0] || y > yR[1]) return;
          ctx.fillRect(px, P.sy(y), 1, 1);
        });
      });
      ctx.globalAlpha = 1;

      if (o.ariaLabel) P.aria(o.ariaLabel);
    }

    function queueDraw() {
      if (pending) return;
      pending = requestAnimationFrame(function () { pending = 0; draw(); });
    }

    const handle = {
      redraw: draw,
      view: function () { return { r0: view.r0, r1: view.r1 }; },
      plot: null
    };

    UI.plot.zoomable(canvas, function (v) {
      // zoomable reports view in abstract units; map them onto r
      const t0 = v.x0, t1 = v.x1;
      view.r0 = t0; view.r1 = t1;
      queueDraw();
    }, {
      domain: [full.r0, full.r1],
      minSpan: (full.r1 - full.r0) / 4000,
      onHover: function (x) { if (o.onHover) o.onHover(x); },
      yDragPan: false
    });

    draw();
    return handle;
  };

  /* ----- zoomable/pannable wrapper ----- */

  // render(view) is called with { x0, x1 } whenever the view changes (and once at start).
  // opts: { domain [d0, d1], minSpan, onHover(x), yDragPan }
  UI.plot.zoomable = function (canvas, render, opts) {
    const o = opts || {};
    const dom = o.domain || [0, 1];
    const start = o.initial || dom;
    let view = { x0: start[0], x1: start[1] };
    let dragFrom = null;

    canvas.setAttribute('tabindex', '0');
    canvas.addEventListener('wheel', function (ev) {
      if (!ev.ctrlKey && !ev.metaKey) return;                                    // a plain wheel scrolls the page, over a chart as anywhere else
      ev.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const P = canvas.__plotRef;
      let f;
      if (P && P.W) f = (px - P.m.l) / (P.W - P.m.l - P.m.r);
      else f = 0.5;
      f = MP.clamp(f, 0, 1);
      const cx = view.x0 + (view.x1 - view.x0) * f;
      const k = ev.deltaY > 0 ? 1.12 : 1 / 1.12;
      const span = MP.clamp((view.x1 - view.x0) * k, o.minSpan || 1e-6, dom[1] - dom[0]);
      let x0 = cx - (cx - view.x0) * (span / (view.x1 - view.x0));
      let x1 = x0 + span;
      if (x0 < dom[0]) { x0 = dom[0]; x1 = dom[0] + span; }
      if (x1 > dom[1]) { x1 = dom[1]; x0 = dom[1] - span; }
      view = { x0: x0, x1: x1 };
      render(view);
    }, { passive: false });

    canvas.addEventListener('pointerdown', function (ev) {
      if (o.dragPan === false) return;
      dragFrom = { px: ev.clientX, view: view };
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (o.onHover && !dragFrom) {
        const rect = canvas.getBoundingClientRect();
        const px = ev.clientX - rect.left;
        const P = canvas.__plotRef;
        const f = P && P.W ? MP.clamp((px - P.m.l) / (P.W - P.m.l - P.m.r), 0, 1) : 0.5;
        o.onHover(view.x0 + (view.x1 - view.x0) * f);
      }
      if (!dragFrom || o.dragPan === false) return;
      const rect = canvas.getBoundingClientRect();
      const P = canvas.__plotRef;
      const plotW = (P && P.W ? P.W - P.m.l - P.m.r : rect.width) || 1;
      const dxPx = ev.clientX - dragFrom.px;
      const dxData = dxPx / plotW * (dragFrom.view.x1 - dragFrom.view.x0);
      let x0 = dragFrom.view.x0 - dxData;
      const span = dragFrom.view.x1 - dragFrom.view.x0;
      if (x0 < dom[0]) x0 = dom[0];
      if (x0 + span > dom[1]) x0 = dom[1] - span;
      view = { x0: x0, x1: x0 + span };
      render(view);
    });
    canvas.addEventListener('pointerup', function (ev) {
      try { canvas.releasePointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      dragFrom = null;
    });
    canvas.addEventListener('pointercancel', function () { dragFrom = null; });
    canvas.addEventListener('dblclick', function () {
      view = { x0: dom[0], x1: dom[1] };
      render(view);
    });
    canvas.addEventListener('keydown', function (ev) {
      const span = view.x1 - view.x0;
      const step = span * 0.15;
      let v = null;
      if (ev.key === '+' || ev.key === '=') v = { x0: view.x0 + span * 0.125, x1: view.x1 - span * 0.125 };
      else if (ev.key === '-') v = { x0: view.x0 - span * 0.15, x1: view.x1 + span * 0.15 };
      else if (ev.key === 'ArrowLeft') v = { x0: view.x0 - step, x1: view.x1 - step };
      else if (ev.key === 'ArrowRight') v = { x0: view.x0 + step, x1: view.x1 + step };
      else return;
      ev.preventDefault();
      if (ev.key.indexOf('Arrow') === 0) {                                       // a pan keeps the width of the view, at the edge too
        const by = Math.max(dom[0] - v.x0, 0) + Math.min(dom[1] - v.x1, 0);
        v = { x0: v.x0 + by, x1: v.x1 + by };
      }
      v.x0 = MP.clamp(v.x0, dom[0], dom[1]);
      v.x1 = MP.clamp(v.x1, dom[0], dom[1]);
      if (v.x1 - v.x0 < (o.minSpan || 1e-6)) return;
      view = v;
      render(view);
    });

    const api = {
      view: function () { return view; },
      set: function (x0, x1) {
        const span = dom[1] - dom[0];
        let s = x1 - x0;
        if (s < (o.minSpan || 1e-6)) s = o.minSpan || 1e-6;
        if (s > span) s = span;
        let a = MP.clamp(x0, dom[0], dom[1] - s);
        view = { x0: a, x1: a + s };
        render(view);
      }
    };
    render(view);
    return api;
  };

  /* ---------- export ---------- */

  window.MPUI = UI;
})();
