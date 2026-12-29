// Builds ../pyapi.js (the Python editor's Pybricks suggestions) from the official Pybricks API stubs.
//
//   git clone https://github.com/pybricks/pybricks-api
//   node tools/build-pyapi.mjs path/to/pybricks-api [--ref v3.6.0] [--all]
//
// --ref   which version to describe (a git tag or branch). Default: the newest stable v3.x.y tag.
// --all   keep every hub and device, not only the ones that work with SPIKE Prime.
//
// The stubs are Python files whose docstrings start with the call form, for example
//   """run_angle(speed, rotation_angle, then=Stop.HOLD, wait=True)
//
//   Runs the motor at a constant speed by a given angle.
// The script also reads the API at every stable release tag: "since" is the first release that has a name,
// "until" the first release that no longer has it (those names are kept, so old programs still get help).
// Needs Node 18+ and git.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2);
const repo = args.find(a => !a.startsWith('--'));
if (!repo) { console.error('Usage: node tools/build-pyapi.mjs path/to/pybricks-api [--ref TAG] [--all]'); process.exit(1); }
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const ALL = args.includes('--all');

// The modules the editor knows, and where their stub lives (newer and older layouts of the repository)
const MODULES = {
  'pybricks.hubs':['src/pybricks/hubs.py', 'pybricks/hubs.py'],
  'pybricks.pupdevices':['src/pybricks/pupdevices.py', 'pybricks/pupdevices.py'],
  'pybricks.parameters':['src/pybricks/parameters.py', 'pybricks/parameters.py'],
  'pybricks.robotics':['src/pybricks/robotics.py', 'pybricks/robotics.py'],
  'pybricks.tools':['src/pybricks/tools.py', 'pybricks/tools.py'],
  'pybricks.iodevices':['src/pybricks/iodevices.py', 'pybricks/iodevices.py'],
  umath:['src/umath/__init__.py', 'src/umath.py', 'umath.py'],
  urandom:['src/urandom/__init__.py', 'src/urandom.py', 'urandom.py']
};
const COMMON = ['src/pybricks/_common.py', 'pybricks/_common.py'];
// Without --all: only what runs on SPIKE Prime (other modules keep everything)
const KEEP = {
  'pybricks.hubs':['PrimeHub'],
  'pybricks.parameters':['Axis', 'Button', 'Color', 'Direction', 'Icon', 'Port', 'Side', 'Stop'],
  'pybricks.iodevices':['XboxController', 'PUPDevice', 'LWP3Device']
};

const git = (...a) => execFileSync('git', ['-C', repo, ...a], {encoding:'utf8', stdio:['ignore', 'pipe', 'ignore'], maxBuffer:1 << 26});
const show = (ref, paths) => { for (const p of paths) { try { return git('show', ref + ':' + p); } catch (e) { /* try the next layout */ } } return null; };
const ver = (t) => t.replace(/^v/, '').split('.').map(Number);
const cmpVer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const short = (t) => ver(t).slice(0, 2).join('.');

// ---------------- reading one stub file ----------------
// Docstring text -> {sig, doc}: the call-form lines, then the first sentence of the description
function docParts(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const ind = Math.min(...lines.slice(1).filter(l => l.trim()).map(l => l.match(/^ */)[0].length), 1e9);
  const L = lines.map((l, i) => (i ? l.slice(Math.min(ind, l.match(/^ */)[0].length)) : l.trim()).trimEnd());
  while (L.length && !L[0].trim()) L.shift();
  const sig = [];
  while (L.length && /^[A-Za-z_]\w*\s*\(/.test(L[0].trim())) sig.push(L.shift().trim());
  while (L.length && !L[0].trim()) L.shift();
  const para = [];
  while (L.length && L[0].trim() && !/^(Arguments|Returns|Raises|Example|\.\.)\b/.test(L[0].trim())) para.push(L.shift().trim());
  const clean = (s) => s.replace(/:\w+:`([^`<]*?)\s*(<[^>]*>)?`/g, '$1').replace(/``([^`]*)``/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/\*([^*]+)\*/g, '$1');
  const desc = clean(para.join(' '));
  const m = /^(.*?[.!?])(\s|$)/.exec(desc);
  return {sig:sig.join(' | '), doc:m ? m[1] : desc};
}

// Python source -> {classes:{Name:{bases, attrs, members, methods, init, doc}}, funcs:{name:{sig, doc}}}
function parsePy(src) {
  const L = src.replace(/\r/g, '').split('\n'), classes = {}, funcs = {};
  let cls = null;
  // The docstring right after line i (a def or class header), or null
  const docAt = (i) => {
    let j = i; while (j < L.length && !L[j].trim()) j++;
    const m = j < L.length && /^\s*[rR]?("""|''')(.*)$/.exec(L[j]);
    if (!m) return null;
    const q = m[1]; let rest = m[2];
    if (rest.includes(q)) return rest.slice(0, rest.indexOf(q));
    const out = [rest];
    for (j++; j < L.length; j++) { const k = L[j].indexOf(q); if (k >= 0) { out.push(L[j].slice(0, k)); break; } out.push(L[j]); }
    return out.join('\n');
  };
  for (let i = 0; i < L.length; i++) {
    const line = L[i]; let m;
    if ((m = /^class\s+(\w+)\s*(?:\(([^)]*)\))?\s*:/.exec(line))) {
      cls = {bases:(m[2] || '').split(',').map(s => s.trim()).filter(s => s && !/^(object|IntEnum|Enum|_PybricksEnum)$/.test(s) && !/metaclass/.test(s)),
        attrs:{}, members:[], methods:{}, init:null, doc:''};
      const d = docAt(i + 1); if (d) cls.doc = docParts(d).doc;
      classes[m[1]] = cls; continue;
    }
    if (/^\S/.test(line) && !/^(@|#|def\b)/.test(line)) { cls = null; continue; }
    if (/^def\s/.test(line)) cls = null;
    if (cls && (m = /^ {4}([A-Za-z_]\w*)\s*(?::\s*([^=]+?))?\s*=\s*(?:\w+\.)*?([A-Z]\w*)\s*\(/.exec(line)) && !/^[A-Z0-9_]+$/.test(m[1])) { cls.attrs[m[1]] = m[3]; continue; }
    if (cls && (m = /^ {4}([A-Z][A-Z0-9_]*)\s*(?::[^=]*)?(=|$)/.exec(line))) { if (!cls.members.includes(m[1])) cls.members.push(m[1]); continue; }
    if ((m = /^( {4})?(?:async\s+)?def\s+(\w+)\s*\(/.exec(line))) {
      // The whole header, which can span lines
      let head = line, j = i;
      const depth = (s) => [...s].reduce((d, c) => d + (c === '(' ? 1 : c === ')' ? -1 : 0), 0);
      while (j + 1 < L.length && (depth(head) > 0 || !/:\s*(#.*)?$/.test(head))) head += ' ' + L[++j].trim();
      const name = m[2], inClass = !!m[1] && cls, d = docAt(j + 1);
      if (!d) { i = j; continue; }                       // @overload stubs end in "..."
      let p = docParts(d);
      if (!p.sig) {
        // No call form in the docstring: build one from the header (drop self and type hints)
        const inner = head.slice(head.indexOf('(') + 1, head.lastIndexOf(')'));
        const ps = splitTop(inner).map(s => s.trim()).filter(s => s && s !== 'self' && s !== '/' && s !== '*')
          .map(s => s.replace(/:\s*[^=]+/, '').replace(/\s*=\s*/, '='));
        p = {sig:name + '(' + ps.join(', ') + ')', doc:p.doc};
      }
      if (inClass) {
        if (name === '__init__') cls.init = p;
        else if (!name.startsWith('_') && !cls.methods[name]) cls.methods[name] = p;
      } else if (!m[1] && !name.startsWith('_') && !funcs[name]) funcs[name] = p;
      i = j;
    }
  }
  return {classes, funcs};
}
function splitTop(s) {
  const out = []; let d = 0, cur = '';
  for (const c of s) { if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; if (c === ',' && !d) { out.push(cur); cur = ''; } else cur += c; }
  if (cur.trim()) out.push(cur);
  return out;
}

// ---------------- one version of the API ----------------
function readApi(ref) {
  const common = show(ref, COMMON), files = {};
  const parsed = {_common:common ? parsePy(common) : {classes:{}, funcs:{}}};
  for (const [mod, paths] of Object.entries(MODULES)) { const s = show(ref, paths); if (s) parsed[mod] = parsePy(s); }
  // Find a class by a reference like "_common.Motor" or "Motor", seen from module mod
  const find = (mod, refName) => {
    const parts = refName.split('.'), n = parts.pop(), from = parts.length ? parts[parts.length - 1] : null;
    if (from === '_common') return parsed._common.classes[n] ? ['_common', n] : null;
    if (parsed[mod] && parsed[mod].classes[n]) return [mod, n];
    if (parsed._common.classes[n]) return ['_common', n];
    for (const m of Object.keys(parsed)) if (parsed[m].classes[n]) return [m, n];
    return null;
  };
  // A class with everything from its base classes
  const flat = (mod, n, seen = new Set()) => {
    const key = mod + ':' + n, c = parsed[mod].classes[n];
    if (seen.has(key)) return {attrs:{}, methods:{}, members:[], init:null, doc:''};
    seen.add(key);
    const out = {attrs:{}, methods:{}, members:[], init:null, doc:''};
    c.bases.forEach(b => { const f = find(mod, b); if (f) { const bc = flat(f[0], f[1], seen); Object.assign(out.attrs, bc.attrs); Object.assign(out.methods, bc.methods); out.members.push(...bc.members); out.init = bc.init || out.init; out.doc = bc.doc || out.doc; } });
    Object.assign(out.attrs, c.attrs); Object.assign(out.methods, c.methods);
    c.members.forEach(x => { if (!out.members.includes(x)) out.members.push(x); });
    out.init = c.init || out.init; out.doc = c.doc || out.doc;
    out.home = [mod, n];
    return out;
  };
  const api = {modules:{}, classes:{}};
  const want = [];
  for (const mod of Object.keys(MODULES)) {
    if (!parsed[mod]) continue;
    const P = parsed[mod], keep = ALL ? null : KEEP[mod], ok = (n) => !n.startsWith('_') && (!keep || keep.includes(n));
    const out = api.modules[mod] = {};
    for (const n of Object.keys(P.classes).filter(ok)) {
      const f = flat(mod, n), isEnum = f.members.length && !Object.keys(f.methods).length;
      out[n] = isEnum ? {kind:'enum', type:n, doc:f.doc} : {kind:'class', type:n, sig:f.init && f.init.sig ? f.init.sig.replace(/^__init__/, n) : n + '()', doc:f.doc};
      want.push([mod, n]);
    }
    for (const n of Object.keys(P.funcs).filter(ok)) out[n] = {kind:'func', sig:P.funcs[n].sig, doc:P.funcs[n].doc};
    // Module constants like umath.pi
    if (mod === 'umath' || mod === 'urandom') {
      const src = show(ref, MODULES[mod]) || '';
      for (const m of src.matchAll(/^([a-z]\w*)\s*(?::\s*\w+)?\s*=\s*([\d.]+)/gm)) out[m[1]] = {kind:'const', sig:m[1] + ' = ' + m[2], doc:''};
    }
  }
  // Classes reached from the exported ones through attributes (hub.imu -> IMU, ...)
  while (want.length) {
    const [mod, n] = want.shift();
    if (api.classes[n]) continue;
    const f = flat(mod, n), c = api.classes[n] = {};
    if (f.members.length && !Object.keys(f.methods).length) { c.members = f.members; continue; }
    c.attrs = {}; c.methods = {};
    for (const [a, t] of Object.entries(f.attrs)) { const r = find(mod, t); c.attrs[a] = t.split('.').pop(); if (r) want.push(r); }
    for (const [m, p] of Object.entries(f.methods)) c.methods[m] = {sig:p.sig, doc:p.doc};
  }
  return api;
}

// ---------------- all releases: since / until ----------------
const tags = git('tag', '--list', 'v3.*').split('\n').map(s => s.trim()).filter(t => /^v3\.\d+\.\d+$/.test(t)).sort(cmpVer);
const ref = opt('--ref') || tags[tags.length - 1];
if (!ref) { console.error('No v3.x.y tags found. Pass --ref BRANCH.'); process.exit(1); }
console.log('Describing ' + ref + ', release history from ' + tags.length + ' tags');
const final = readApi(ref);
const history = tags.filter(t => !tags.includes(ref) || cmpVer(t, ref) <= 0).map(t => [t, readApi(t)]);

const keysOf = (api) => {
  const k = new Map();
  for (const [mod, names] of Object.entries(api.modules)) for (const n of Object.keys(names)) k.set('m|' + mod + '|' + n, names[n]);
  for (const [c, def] of Object.entries(api.classes)) for (const m of Object.keys(def.methods || {})) k.set('c|' + c + '|' + m, def.methods[m]);
  return k;
};
const finalKeys = keysOf(final), since = new Map(), lastSeen = new Map();
history.forEach(([t, api]) => { for (const [k, v] of keysOf(api)) { if (!since.has(k)) since.set(k, short(t)); lastSeen.set(k, [t, v]); } });
const nextTag = (t) => tags.find(x => cmpVer(x, t) > 0);
const firstShort = history.length ? short(history[0][0]) : null;
// since: only when it isn't in the oldest release we read (then it has always been there)
for (const [k, v] of finalKeys) { const s = since.get(k); if (s && s !== firstShort) v.since = s; }
// Removed names: keep them with "until", so older programs still get help
for (const [k, [t, v]] of lastSeen) {
  if (finalKeys.has(k)) continue;
  const [kind, a, b] = k.split('|'), until = nextTag(t);
  if (!until) continue;
  const e = Object.assign({}, v, {until:short(until)});
  const s = since.get(k); if (s && s !== firstShort) e.since = s;
  if (kind === 'm') (final.modules[a] = final.modules[a] || {})[b] = e;
  else if (final.classes[a]) final.classes[a].methods[b] = e;
}

const out = '/* Pybricks API for the Python editor\'s suggestions (pyassist.js). Generated by tools/build-pyapi.mjs from\n' +
  '   pybricks-api ' + ref + ' (' + new Date().toISOString().slice(0, 10) + '). since / until: the first release with a name, and the first without it. */\n' +
  'const PY_API = ' + JSON.stringify(Object.assign({source:'pybricks-api ' + ref}, final), null, 1) + ';\n';
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'pyapi.js');
writeFileSync(target, out);
console.log('Wrote ' + target + ': ' + Object.keys(final.classes).length + ' classes, ' +
  Object.values(final.modules).reduce((n, m) => n + Object.keys(m).length, 0) + ' module names');
