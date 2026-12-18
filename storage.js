/* Program storage (localStorage) + library lookups */
const Projects = (() => {
  const IDX = 'spikepb.index.v1', PFX = 'spikepb.p.';
  const rd = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const wr = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const api = {currentId: null};

  api.newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  api.list = () => rd(IDX) || [];
  api.get = (id) => (id ? rd(PFX + id) : null);

  api.put = (p) => {
    try {
      wr(PFX + p.id, p);
      const l = api.list(), m = {id:p.id, name:p.name, kind:p.kind, modified:p.modified};
      const i = l.findIndex(x => x.id === p.id);
      if (i < 0) l.push(m); else l[i] = m;
      wr(IDX, l);
      if (api.onPut) api.onPut(p);
      return true;
    } catch (e) { console.error('Save failed', e); return false; }
  };

  api.remove = (id) => {
    localStorage.removeItem(PFX + id);
    wr(IDX, api.list().filter(x => x.id !== id));
    if (api.onRemove) api.onRemove(id);
  };

  // Serializable form used for backups and the autosave folder
  api.toFile = (p) => ({format:'spike-pybricks-project', version:2, id:p.id, name:p.name, kind:p.kind,
    modified:p.modified, workspace:p.workspace, code:p.code, exports:p.exports || [], importedVars:p.importedVars || []});

  api.create = (name, kind, extra) => {
    const p = Object.assign({id:api.newId(), name, kind, modified:Date.now(), exports:[], importedVars:[]}, extra || {});
    api.put(p);
    return p;
  };

  api.duplicate = (id) => {
    const p = api.get(id); if (!p) return null;
    const c = JSON.parse(JSON.stringify(p));
    c.id = api.newId(); c.name = p.name + ' copy'; c.modified = Date.now();
    api.put(c); return c;
  };

  // programs that import the given program
  api.usedBy = (id) => api.list().filter(m => m.id !== id && m.kind === 'blocks').filter(m => {
    const p = api.get(m.id);
    return p && p.workspace && JSON.stringify(p.workspace).includes('"PROG":"' + id + '"');
  });

  // Public items of a block program: {vars:[], lists:[], procs:[{name,args}]}
  api.exportsOf = (id) => {
    const p = api.get(id);
    if (!p || p.kind !== 'blocks' || !p.workspace) return null;
    const ex = new Set(p.exports || []), st = p.workspace;
    const vars = [], lists = [], procs = [];
    (st.variables || []).forEach(v => {
      if (v.type === 'List') { if (ex.has('list:' + v.name)) lists.push(v.name); }
      else if (ex.has('var:' + v.name)) vars.push(v.name);
    });
    const top = (st.blocks && st.blocks.blocks) || [];
    top.forEach(b => {
      if (b.type === 'procedures_defnoreturn' && b.fields && ex.has('proc:' + b.fields.NAME)) {
        const params = (b.extraState && b.extraState.params) || [];
        procs.push({name:b.fields.NAME, args:params.map(x => x.name)});
      }
    });
    return {vars, lists, procs};
  };

  return api;
})();

// App settings (Settings menu), kept in this browser. onChange listeners run when a setting changes.
const AppSettings = (() => {
  const KEY = 'appSettings', listeners = [];
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  return {
    get(k, d) { const v = all()[k]; return v === undefined ? d : v; },
    set(k, v) { const a = all(); a[k] = v; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} listeners.forEach(f => f(k, v)); },
    onChange(f) { listeners.push(f); }
  };
})();
