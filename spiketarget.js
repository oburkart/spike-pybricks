/* LEGO firmware build step (build plan Phase 3). The generator keeps writing Pybricks Python, and the Python panel
   keeps showing it. This turns it into the files for a LEGO hub's slot: program.py, the shim spike_compat.py
   (Pybricks names on top of the LEGO API) and each hub module (fll_paths, ...) as its own file.
   Every rewritten line stays one line, so the hub's error line numbers match the editor. Loaded after modules.js. */
const SpikeTarget = (() => {
  const URL = 'spike_compat.py', KEY = 'hubModule.spike_compat';
  let live = null, saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}

  // The shim's source, kept like the planner (modules.js) for when the file can't be fetched (offline)
  async function shim() {
    if (live) return live;
    try {
      const r = await fetch(URL, {cache:'no-cache'});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      live = await r.text();
      if (live !== saved) { saved = live; try { localStorage.setItem(KEY, live); } catch (e) { /* storage full */ } }
      return live;
    } catch (e) {
      if (saved) return saved;
      throw new Error('The LEGO firmware support file (spike_compat.py) could not be loaded. Check that it is next to index.html, and that the app is not opened as a file.');
    }
  }

  // Pybricks imports -> the shim, umath/urandom -> math/random (Hub OS has no u-names). The first shim import
  // also brings in the shim's print, which paces output so the hub's console buffer doesn't overflow.
  const USES = /^[ \t]*from[ \t]+spike_compat[ \t]+import\b/m;
  function rewrite(text) {
    let first = true;
    return String(text)
      .replace(/^([ \t]*)from[ \t]+pybricks(?:\.\w+)*[ \t]+import\b/gm, (m, ind) => {
        const s = ind + (first ? 'from spike_compat import print; ' : '') + 'from spike_compat import';
        first = false;
        return s;
      })
      .replace(/^([ \t]*)import[ \t]+u(math|random)[ \t]+as\b/gm, '$1import $2 as')
      .replace(/^([ \t]*)import[ \t]+u(math|random)(?=[ \t]*(#|$))/gm, '$1import $2 as u$2')
      .replace(/^([ \t]*)from[ \t]+u(math|random)[ \t]+import\b/gm, '$1from $2 import');
  }

  // code: the program; modules: {name: source} (HubModules.forCode). Returns {files:[{name, text}]}: the shim
  // first (only when something imports it), then the modules, then program.py.
  async function build(code, modules) {
    const files = Object.keys(modules || {}).map(n => ({name:n + '.py', text:rewrite(modules[n])}));
    files.push({name:'program.py', text:rewrite(code)});
    if (files.some(f => USES.test(f.text))) files.unshift({name:'spike_compat.py', text:await shim()});
    return {files};
  }

  // One .py for the SPIKE App, which takes a single file per program. The shim and the modules go in as text:
  // each is run into a stand-in module (a class holding its names) in sys.modules, so the program's own
  // imports ("from spike_compat import ...", "import fll_paths as _fp") find them. JSON strings are valid Python.
  async function bundle(code, modules, title) {
    const {files} = await build(code, modules), prog = files.pop();
    const head = ['# ' + (title || 'program') + ': for the SPIKE App (LEGO firmware). Paste it into a new Python project there.'];
    if (!files.length) return head.concat([prog.text]).join('\n');
    return head.concat([
      '# It includes the Pybricks support and the modules it imports: ' + files.map(f => f.name.replace(/\.py$/, '')).join(', ') + '.',
      'import sys',
      'def _module(name, src):',
      '    g = {"__name__": name}',
      '    exec(src, g)',
      '    class M:',
      '        pass',
      '    for k in g:',
      '        if not k.startswith("__"):',
      '            setattr(M, k, g[k])',
      '    sys.modules[name] = M'
    ], files.map(f => '_module(' + JSON.stringify(f.name.replace(/\.py$/, '')) + ', ' + JSON.stringify(f.text) + ')'),
    ['del _module', '', prog.text]).join('\n');
  }

  return {build, bundle, rewrite, shim};
})();
