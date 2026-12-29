/* Autosave programs to a folder on this computer (File System Access API: Chrome / Edge) */
const FolderSync = (() => {
  const supported = typeof window.showDirectoryPicker === 'function';
  const api = {supported, state:'none', name:'', onState:null, onSaved:null, onError:null};
  let dir = null, map = {}, chain = Promise.resolve(), importing = false;
  const emit = () => { if (api.onState) api.onState(api); };

  // --- tiny IndexedDB key/value store (directory handles can be stored there) ---
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('spikepb-fs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const kvGet = async (k) => { const db = await idb();
    return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
  const kvSet = async (k, v) => { const db = await idb();
    return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); };

  const safe = (n) => (String(n).replace(/[^\w\- ]+/g, '').trim() || 'program');
  async function perm(h, ask) {
    const o = {mode:'readwrite'};
    if ((await h.queryPermission(o)) === 'granted') return true;
    return ask ? (await h.requestPermission(o)) === 'granted' : false;
  }
  async function writeText(name, text) {
    const fh = await dir.getFileHandle(name, {create:true});
    const w = await fh.createWritable(); await w.write(text); await w.close();
  }
  async function rm(name) { try { await dir.removeEntry(name); } catch (e) {} }
  async function readJson(name) {
    try { return JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text()); } catch (e) { return null; }
  }
  // The folder may be shared with other computers, so check the file itself, not just this browser's map
  async function owns(b, id) { const j = await readJson(b + '.json'); return !!(j && j.id === id); }
  async function taken(b, id) {
    if (Object.keys(map).some(k => k !== id && map[k].base === b)) return true;
    const j = await readJson(b + '.json');
    return !!(j && j.id !== id);
  }
  async function baseFor(p) {
    const base = safe(p.name); let cand = base, n = 1;
    while (await taken(cand, p.id)) { n++; cand = base + ' (' + n + ')'; }
    return cand;
  }
  function fail(e) {
    if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { api.state = 'needs'; emit(); }
    else if (api.onError) api.onError((e && e.message) || String(e));
  }

  api.init = async () => {
    if (!supported) { emit(); return; }
    try {
      const h = await kvGet('dir'); map = (await kvGet('map')) || {};
      if (h) { dir = h; api.name = h.name; api.state = (await perm(h, false)) ? 'ready' : 'needs'; }
    } catch (e) {}
    emit();
    if (api.state === 'ready') api.importAll().catch(fail);
  };

  api.choose = async () => {
    const h = await window.showDirectoryPicker({id:'spikepb', mode:'readwrite'});
    dir = h; api.name = h.name; map = {};
    await kvSet('dir', h); await kvSet('map', map);
    api.state = 'ready'; emit();
    pullThenSync().catch(fail);
  };

  api.reconnect = async () => {
    if (!dir) return;
    if (await perm(dir, true)) { api.state = 'ready'; emit(); pullThenSync().catch(fail); }
  };

  api.disconnect = async () => { dir = null; api.state = 'none'; api.name = ''; map = {}; await kvSet('dir', null); await kvSet('map', {}); emit(); };

  api.save = (p) => {
    if (api.state !== 'ready' || importing || !dir) return;
    chain = chain.then(async () => {
      try {
        const base = await baseFor(p), old = map[p.id];
        // Another computer sharing the folder saved a newer copy: keep it
        const disk = await readJson(base + '.json');
        if (disk && (disk.modified || 0) > (p.modified || 0)) {
          if (api.onError) api.onError('“' + p.name + '” not saved: the folder has a newer copy (use Load programs from this folder)');
          return;
        }
        if (old && old.base !== base && await owns(old.base, p.id)) { await rm(old.base + '.json'); await rm(old.base + '.py'); }
        await writeText(base + '.json', JSON.stringify(Projects.toFile(p), null, 1));
        let py = null, given = {};
        if (p.kind === 'py') py = p.code || '';
        else { try { py = generateFromState(p.workspace); given = window.__genModules || {}; } catch (e) { py = null; } }
        if (py !== null) { await writeText(base + '.py', py); await writeModules(py, given); }
        map[p.id] = {base}; await kvSet('map', map);
        if (api.onSaved) api.onSaved(new Date());
      } catch (e) { fail(e); }
    });
  };

  // Hub modules a program imports (fll_paths.py), written next to it so the folder also runs in Pybricks Code.
  // A planner that can't be loaded is skipped: the program itself is still saved.
  const written = {};
  async function writeModules(py, given) {
    let m = {};
    try { m = await HubModules.forCode(py, given); } catch (e) { return; }
    for (const n of Object.keys(m)) if (written[n] !== m[n]) { await writeText(n + '.py', m[n]); written[n] = m[n]; }
  }

  api.remove = (id) => {
    if (api.state !== 'ready' || !dir) return;
    chain = chain.then(async () => {
      const old = map[id]; if (!old) return;
      if (await owns(old.base, id)) { await rm(old.base + '.json'); await rm(old.base + '.py'); }
      delete map[id]; await kvSet('map', map);
    }).catch(fail);
  };

  api.syncAll = () => { Projects.list().forEach(m => { const p = Projects.get(m.id); if (p) api.save(p); }); };

  // Load programs from the folder (new ones, or ones that are newer than the browser copy)
  api.importAll = async () => {
    let added = 0, updated = 0;
    const ids = [];
    if (!dir || importing) return {added, updated, ids};
    importing = true;
    try {
      await chain;   // let pending saves finish first
      for await (const h of dir.values()) {
        if (h.kind !== 'file' || !/\.json$/i.test(h.name)) continue;
        try {
          const j = JSON.parse(await (await h.getFile()).text());
          if (j.format !== 'spike-pybricks-project' || !j.id) continue;
          const local = Projects.get(j.id);
          if (local && (local.modified || 0) >= (j.modified || 0)) continue;
          map[j.id] = {base:h.name.replace(/\.json$/i, '')};
          Projects.put({id:j.id, name:j.name, kind:j.kind || 'blocks', modified:j.modified || Date.now(),
            workspace:j.workspace, code:j.code, exports:j.exports || [], importedVars:j.importedVars || []});
          if (local) updated++; else added++;
          ids.push(j.id);
        } catch (e) {}
      }
      await kvSet('map', map);
    } finally { importing = false; }
    if (ids.length && api.onImported) api.onImported(ids);
    return {added, updated, ids};
  };

  // Load newer programs from the folder before writing, so an old copy here never replaces a newer one from another computer
  async function pullThenSync() { await api.importAll(); api.syncAll(); }

  // Pick up programs saved by another computer sharing the folder when this window gets focus again
  window.addEventListener('focus', () => { if (api.state === 'ready') api.importAll().catch(fail); });

  return api;
})();
