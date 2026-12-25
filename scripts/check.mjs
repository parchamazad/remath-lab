#!/usr/bin/env node
/* ============================================================
   Remath Lab verifier — zero dependencies.  Run: node scripts/check.mjs

   1. offline audit      — no network references; local targets resolve
   2. headless load      — core + catalogue + modules run without DOM
   3. recompute          — independent second implementations agree
   4. exercises          — generated answers match independent recompute
   5. data-calc          — every computed span evaluates finite
   6. report             — pass/fail table, exit 1 on any failure
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import url from 'node:url';
import { runChecks } from './checks.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const results = [];
function report(name, ok, detail) { results.push({ name, ok, detail }); }

/* ---------- shipped files (pages + assets; scripts/ is tooling) ---------- */

function walkShipped() {
  const out = [];
  const push = (rel) => out.push({
    rel,
    content: fs.readFileSync(path.join(ROOT, rel), 'utf8')
  });
  for (const f of fs.readdirSync(ROOT).sort()) {
    if (f.endsWith('.html')) push(f);
  }
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(css|js)$/.test(f)) push(path.relative(ROOT, p));
    }
  };
  walk(path.join(ROOT, 'assets'));
  return out;
}
const shipped = walkShipped();

/* ---------- 1. offline audit ---------- */

const EXTERNAL = [
  [/https?:\/\//i, 'absolute http(s) URL'],
  [/(src|href)\s*=\s*["']\/\//i, 'protocol-relative URL'],
  [/@import\b/i, 'CSS @import'],
  [/fetch\s*\(/, 'fetch()'],
  [/XMLHttpRequest/, 'XMLHttpRequest'],
  [/\bimport\s*\(/, 'dynamic import()'],
  [/\bimport\s+["']/, 'static import'],
  [/\brequire\s*\(/, 'require()']
];
/* The page names a few web addresses without loading them: links a reader may follow, and the tags that
   tell search engines and link previews where the page lives. Only these, written exactly like this. */
const SITE = 'https://parchamazad.com/remath-lab/';
const LINKS = [
  /<a(?: class="home")? href="https:\/\/(?:parchamazad\.com\/(?:remath-lab\/)?|github\.com\/parchamazad\/remath-lab|creativecommons\.org\/licenses\/by-nc\/4\.0\/|polyformproject\.org\/licenses\/noncommercial\/1\.0\.0)">/g,
  /<meta property="og:url" content="https:\/\/parchamazad\.com\/remath-lab\/[\w-]*">/g,
  /<meta property="og:image" content="https:\/\/parchamazad\.com\/assets\/share\.png">/g,
  /<link rel="canonical" href="https:\/\/parchamazad\.com\/remath-lab\/[\w-]*">/g
];
{
  const hits = [];
  for (const f of shipped) {
    const lines = f.content.split('\n');
    lines.forEach((line, i) => {
      const rest = LINKS.reduce((s, re) => s.replace(re, ''), line);
      for (const [re, label] of EXTERNAL) {
        if (re.test(rest)) hits.push(f.rel + ':' + (i + 1) + ' ' + label);
      }
    });
  }
  report('offline · no external references (' + shipped.length + ' files)', hits.length === 0,
    hits.length === 0 ? 'fully self-contained' : hits.slice(0, 6).join(' | ') + (hits.length > 6 ? ' +' + (hits.length - 6) + ' more' : ''));
}
{
  const targetRe = /(?:src|href)\s*=\s*["']([^"'#][^"']*)["']/g;
  const missing = [];
  for (const f of shipped) {
    if (!f.rel.endsWith('.html')) continue;
    let m;
    while ((m = targetRe.exec(f.content)) !== null) {
      const t = m[1];
      if (/^(https?|mailto):/i.test(t)) continue;
      if (!fs.existsSync(path.resolve(ROOT, t))) missing.push(f.rel + ' → ' + t);
    }
  }
  report('offline · every local src/href resolves', missing.length === 0,
    missing.length === 0 ? 'all targets exist' : missing.join('; '));
}

{
  const bad = [];
  for (const f of shipped) {
    if (!f.rel.endsWith('.html') || f.rel === '404.html') continue;
    const own = SITE + (f.rel === 'index.html' ? '' : f.rel.replace(/\.html$/, ''));
    for (const tag of ['<link rel="canonical" href="' + own + '">', '<meta property="og:url" content="' + own + '">']) {
      if (f.content.split(tag).length !== 2) bad.push(f.rel + ' lacks ' + tag);
    }
  }
  report('address · every page names its own web address', bad.length === 0,
    bad.length === 0 ? 'canonical and og:url match the file' : bad.slice(0, 3).join('; '));
}

/* ---------- 2. headless load (no DOM) ---------- */

const sandbox = {};
vm.createContext(sandbox);
let MP = null;
let MODULES = [];
{
  let err = null;
  try {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/core.js'), 'utf8'), sandbox, { filename: 'core.js' });
    MP = sandbox.MP;
    if (!MP || typeof MP.evalCalc !== 'function' || typeof MP.applyOp !== 'function') {
      throw new Error('MP namespace incomplete');
    }
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/ui.js'), 'utf8'), sandbox, { filename: 'ui.js' });
    if (!sandbox.MPUI || !Array.isArray(sandbox.MPUI.MODULES)) throw new Error('MPUI catalogue missing headlessly');
    MODULES = sandbox.MPUI.MODULES;
    for (const f of shipped) {
      if (/assets\/js\/m\d+\.js$/.test(f.rel)) {
        vm.runInContext(f.content, sandbox, { filename: f.rel });
      }
    }
    if (!sandbox.MP.registry['01']) throw new Error('module 01 did not register');
  } catch (e) {
    err = e;
  }
  report('headless · core + catalogue + module 01 load without DOM', !err,
    !err ? 'registry and catalogue intact' : String(err && err.message || err));
}

/* ---------- 3–5. independent recomputations, exercises, data-calc ---------- */

if (MP) {
  runChecks(MP, report, {
    ROOT,
    fs,
    MODULES,
    htmlFiles: shipped.filter(f => f.rel.endsWith('.html'))
  });
} else {
  report('recompute · skipped (load failed)', false, 'fix the headless load first');
}

/* ---------- 6. report ---------- */

const pad = Math.max(...results.map(r => r.name.length)) + 2;
let failed = 0;
console.log('\nRemath Lab verifier');
console.log('─'.repeat(pad + 14));
for (const r of results) {
  failed += r.ok ? 0 : 1;
  console.log((r.ok ? '  PASS  ' : '  FAIL  ') + r.name.padEnd(pad) + '  ' + (r.detail || ''));
}
console.log('─'.repeat(pad + 14));
console.log('  ' + (results.length - failed) + '/' + results.length + ' checks passed' +
  (failed ? ' — ' + failed + ' FAILED' : ' — computed, offline, and consistent'));
if (failed) process.exitCode = 1;
