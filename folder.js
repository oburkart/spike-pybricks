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
  function baseFor(p) {
    const base = safe(p.name); let cand = base, n = 1;
    const taken = (b) => Object.keys(map).some(id => id !== p.id && map[id].base === b);
    while (taken(cand)) { n++; cand = base + ' (' + n + ')'; }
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
  };

  api.choose = async () => {
    const h = await window.showDirectoryPicker({id:'spikepb', mode:'readwrite'});
    dir = h; api.name = h.name; map = {};
    await kvSet('dir', h); await kvSet('map', map);
    api.state = 'ready'; emit();
    api.syncAll();
  };

  api.reconnect = async () => {
    if (!dir) return;
    if (await perm(dir, true)) { api.state = 'ready'; emit(); api.syncAll(); }
  };

  api.disconnect = async () => { dir = null; api.state = 'none'; api.name = ''; map = {}; await kvSet('dir', null); await kvSet('map', {}); emit(); };

  api.save = (p) => {
    if (api.state !== 'ready' || importing || !dir) return;
    chain = chain.then(async () => {
      try {
        const base = baseFor(p), old = map[p.id];
        if (old && old.base !== base) { await rm(old.base + '.json'); await rm(old.base + '.py'); }
        await writeText(base + '.json', JSON.stringify(Projects.toFile(p), null, 1));
        let py = null;
        if (p.kind === 'py') py = p.code || '';
        else { try { py = generateFromState(p.workspace); } catch (e) { py = null; } }
        if (py !== null) await writeText(base + '.py', py);
        map[p.id] = {base}; await kvSet('map', map);
        if (api.onSaved) api.onSaved(new Date());
      } catch (e) { fail(e); }
    });
  };

  api.remove = (id) => {
    if (api.state !== 'ready' || !dir) return;
    chain = chain.then(async () => {
      const old = map[id]; if (!old) return;
      await rm(old.base + '.json'); await rm(old.base + '.py');
      delete map[id]; await kvSet('map', map);
    }).catch(fail);
  };

  api.syncAll = () => { Projects.list().forEach(m => { const p = Projects.get(m.id); if (p) api.save(p); }); };

  // Load programs from the folder (new ones, or ones that are newer than the browser copy)
  api.importAll = async () => {
    let added = 0, updated = 0;
    if (!dir) return {added, updated};
    importing = true;
    try {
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
        } catch (e) {}
      }
      await kvSet('map', map);
    } finally { importing = false; }
    return {added, updated};
  };

  return api;
})();
