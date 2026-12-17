/* EQUIPGO — data adapter.
 * 1) server : Node API + SQLite (production)
 * 2) hosted : the artifact's hosted database (claude.use("db")) + asset storage for photos
 * 3) local  : in-browser fallback for offline preview only
 * Every business action runs through EquipCore and is persisted as row-level changes. */
(function () {
  'use strict';
  const C = window.EquipCore;
  const SESSION = 'equipgo_session_v2', LOCAL = 'equipgo_db_v2', LOCAL_MEDIA = 'equipgo_media_v2';
  function demoHash(pw) { let h = 2166136261; for (const ch of 'equipgo:' + pw) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return 'demo$' + h.toString(16); }
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return ls.mem[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { ls.mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete ls.mem[k]; } }, mem: {}
  };
  const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  const ALL = C.COLLECTIONS.concat(['meta']);

  const API = {
    mode: 'local', token: null, db: null, index: null, userId: null, hdb: null, assets: null, cache: null, empty: false, readOnly: false, onRemote: null,

    async init() {
      // 1. Node server?
      if (!window.EQUIPGO_HOSTED && location.protocol.startsWith('http')) {
        try {
          const r = await fetch('/api/health', { cache: 'no-store' });
          const j = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
          if (j && j.app === 'equipgo') { API.mode = 'server'; API.token = ls.get(SESSION + '_tok'); return API.view(); }
        } catch (e) { }
      }
      // 2. hosted database?
      if (window.claude && typeof window.claude.use === 'function') {
        const hdb = await withTimeout(window.claude.use('db'), 12000);
        if (hdb) { API.mode = 'hosted'; API.hdb = hdb; API.assets = await withTimeout(window.claude.use('assets'), 4000); return API.loadHosted(); }
        if (window.EQUIPGO_HOSTED) { API.mode = 'offline'; throw new Error('تعذّر الاتصال بقاعدة البيانات. سجّل الدخول إلى claude.ai ثم أعد فتح الصفحة.'); }
      }
      // 3. local preview
      API.mode = 'local';
      let raw = ls.get(LOCAL); try { API.db = raw ? JSON.parse(raw) : null; } catch (e) { API.db = null; }
      if (!API.db || API.db.version !== 2) { API.db = C.seed(demoHash); ls.set(LOCAL, JSON.stringify(API.db)); }
      API.userId = ls.get(SESSION);
      return API.localView();
    },

    // ---------- hosted database ----------
    async loadHosted() {
      API.cache = {};
      await Promise.all(ALL.map(async c => {
        const snap = await API.hdb.collection(c).get();
        API.cache[c] = new Map(snap.docs.map(d => [d.id, d.data()]));
      }));
      API.rebuild();
      API.userId = ls.get(SESSION);
      // live updates from other devices / viewers
      let first = {}, timer = null;
      ALL.forEach(c => {
        API.hdb.collection(c).onSnapshot(snap => {
          snap.docChanges().forEach(ch => { if (ch.type === 'removed') API.cache[c].delete(ch.doc.id); else API.cache[c].set(ch.doc.id, ch.doc.data()); });
          if (!first[c]) { first[c] = true; return; }
          if (snap.metadata.hasPendingWrites) return;
          clearTimeout(timer); timer = setTimeout(() => { API.rebuild(); if (API.onRemote) API.onRemote(); }, 500);
        }, () => { });
      });
      return API.localView();
    },
    rebuild() {
      const rows = {}; ALL.forEach(c => { rows[c] = [...(API.cache[c] || new Map()).values()].map(r => ({ ...r })); });
      API.empty = !rows.users.length;
      API.db = C.fromRows(rows); API.index = C.toIndex(API.db);
    },
    async persistHosted() {
      const d = C.diff(API.index, API.db);
      const ops = d.up.map(u => () => API.hdb.doc(u.coll + '/' + u.id).set(u.coll === 'meta' ? { id: u.id, ...u.row } : u.row))
        .concat(d.del.map(x => () => API.hdb.doc(x.coll + '/' + x.id).delete()));
      try {
        for (let i = 0; i < ops.length; i += 8) await Promise.all(ops.slice(i, i + 8).map(f => f()));
        API.index = d.next;
      } catch (e) {
        API.rebuild(); // restore what is really stored
        if (e && e.code === 'invalid_argument') { API.readOnly = true; throw new Error('ليست لديك صلاحية الكتابة في قاعدة البيانات. اطلب من المالك صلاحية «Contributor».'); }
        if (e && e.code === 'quota_exceeded') throw new Error('قاعدة البيانات ممتلئة: ' + e.message);
        throw new Error('تعذّر الحفظ في قاعدة البيانات، حاول مجدداً.');
      }
    },
    async initialiseHosted() { // owner action: write the catalogue into an empty hosted database
      API.db = C.seed(demoHash); API.index = {}; await API.persistHosted(); API.empty = false; return API.localView();
    },

    // ---------- common ----------
    me() { return API.db && API.db.users.find(u => u.id === API.userId) || null; },
    localView() { return C.view(API.db, API.me()); },
    async persist() { if (API.mode === 'hosted') return API.persistHosted(); ls.set(LOCAL, JSON.stringify(API.db)); },
    async http(path, body, method, raw) {
      const headers = API.token ? { Authorization: 'Bearer ' + API.token } : {};
      if (!raw) headers['Content-Type'] = 'application/json'; else headers['Content-Type'] = raw;
      const r = await fetch(path, { method: method || 'POST', headers, body: raw ? body : body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({ error: 'خطأ في الاتصال' }));
      if (r.status === 401 && path === '/api/rpc') API.logout();
      if (!r.ok) throw new Error(j.error || 'خطأ');
      return j;
    },
    async view() { if (API.mode === 'server') return (await API.http('/api/view', null, 'GET')).view; return API.localView(); },
    async login(email, password) {
      if (API.mode === 'server') { const j = await API.http('/api/auth/login', { email, password }); API.token = j.token; ls.set(SESSION + '_tok', j.token); return j.view; }
      const u = API.db.users.find(x => x.email === String(email).toLowerCase().trim());
      if (!u || u.passHash !== demoHash(password)) throw new Error('البريد أو كلمة المرور غير صحيحة');
      API.userId = u.id; ls.set(SESSION, u.id);
      return API.localView();
    },
    async register(data) {
      if (API.mode === 'server') { const j = await API.http('/api/auth/register', data); API.token = j.token; ls.set(SESSION + '_tok', j.token); return j.view; }
      const u = C.createUser(API.db, data, demoHash);
      try { await API.persist(); } catch (e) { API.db.users = API.db.users.filter(x => x.id !== u.id); throw e; }
      API.userId = u.id; ls.set(SESSION, u.id); return API.localView();
    },
    logout() { API.token = null; API.userId = null; ls.del(SESSION); ls.del(SESSION + '_tok'); },
    async call(action, args) {
      if (API.mode === 'server') return API.http('/api/rpc', { action, args });
      if (action === 'track' && (API.mode !== 'hosted' || API.readOnly)) return { result: true };
      const result = C.run(API.db, API.me(), action, JSON.parse(JSON.stringify(args || {})), { hash: demoHash });
      if (action !== 'quote') {
        try { await API.persist(); } catch (e) { if (action === 'track') return { result: true, view: API.localView() }; throw e; }
      }
      return { result, view: action === 'quote' ? undefined : API.localView() };
    },

    // ---------- media (product photos, partner logos) ----------
    canUpload() { return API.mode === 'server' || API.mode === 'local' || !!API.assets; },
    canUploadPrivate() { return API.mode === 'server' || API.mode === 'local' || !!API.assets; },
    async upload(file, isPrivate) {
      const blob = await API.resize(file, 1400);
      if (API.mode === 'server') return (await API.http('/api/media' + (isPrivate ? '?private=1' : ''), blob, 'POST', blob.type)).id;
      if (API.mode === 'hosted') { if (!API.assets) throw new Error('رفع الصور متاح لمالك المنصة ومحرّريها فقط'); const a = await API.assets.upload(blob); return a.id; }
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      const map = JSON.parse(ls.get(LOCAL_MEDIA) || '{}'); const id = 'm_' + Date.now().toString(36); map[id] = url; ls.set(LOCAL_MEDIA, JSON.stringify(map)); return id;
    },
    mediaUrl(id) {
      if (!id) return '';
      if (API.mode === 'server') return '/media/' + encodeURIComponent(id) + (String(id).startsWith('p_') && API.token ? '?t=' + encodeURIComponent(API.token) : '');
      if (API.mode === 'hosted') return '/_blob/' + encodeURIComponent(id);
      return (JSON.parse(ls.get(LOCAL_MEDIA) || '{}'))[id] || '';
    },
    resize(file, max) {
      return new Promise((resolve, reject) => {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('صيغة الصورة: JPEG أو PNG أو WebP'));
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(b => b ? resolve(b) : reject(new Error('تعذّرت معالجة الصورة')), 'image/jpeg', 0.86);
        };
        img.onerror = () => reject(new Error('ملف صورة غير صالح'));
        img.src = url;
      });
    }
  };
  window.API = API;
})();
