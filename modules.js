/* Hub modules: Python files sent to the hub together with the program, so the program can import them.
   Pybricks keeps no files between downloads, so they go along with every run (packed next to __main__).
   fll_paths is the Path Plotter's planner (Robot, Path, ...). "planner" is the same module under the name
   the plotter's own main.py imports. Loaded after compile.js; PLOTTER_URL comes from path.js. */
const HubModules = (() => {
  const KEY = 'hubModule.fll_paths';
  const NAMES = ['fll_paths', 'planner'];
  let saved = null, live = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}

  // Keep the newest planner we have seen, for when the plotter page can't be read (offline, file://)
  function remember(src) {
    if (!src || !/^class Robot\b/m.test(src) || src === saved) return;
    saved = src;
    try { localStorage.setItem(KEY, src); } catch (e) { /* storage full: still kept for this session */ }
  }

  // The planner lives in the plotter page: PLANNER_CORE = "…" (one JSON-style string) plus the coordinate
  // options PLANNER_FRAMES = `…` (plain Python). Older plotter pages had it all in PLANNER_SRC = "…".
  async function planner() {
    if (live) return live;
    try {
      const html = await (await fetch(PLOTTER_URL)).text();
      const m = /const PLANNER_(?:CORE|SRC)=("(?:\\.|[^"\\])*")/.exec(html), f = /const PLANNER_FRAMES=`([^`]*)`/.exec(html);
      if (!m) throw new Error('no PLANNER_CORE');
      live = JSON.parse(m[1]) + (f ? f[1] : '');
      remember(live);
      return live;
    } catch (e) {
      if (saved) return saved;
      throw new Error('The path planner (fll_paths) could not be loaded from ' + PLOTTER_URL + '. Open a path plan block once, or check that the plotter folder is next to index.html.');
    }
  }

  // Names of the hub modules this code imports
  const imports = (code) => NAMES.filter(n => new RegExp('^\\s*(from\\s+' + n + '\\s+import\\b|import\\s+' + n + '\\b)', 'm').test(code));

  // {name: source} for the modules the code imports; given overrides (a block program's own planner)
  async function forCode(code, given) {
    const out = {};
    for (const n of imports(code)) out[n] = (given && given[n]) || (given && given.fll_paths) || await planner();
    return out;
  }
  return {NAMES, remember, planner, imports, forCode};
})();
