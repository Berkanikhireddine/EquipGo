/* EQUIPGO — data adapter. Uses the Node API when available, otherwise a full in-browser demo (localStorage). */
(function () {
  'use strict';
  const KEY = 'equipgo_db_v1', SESSION = 'equipgo_session_v1';
  const C = window.EquipCore;
  // Demo-only hash (the real server uses scrypt). Never used when the API server is reachable.
  function demoHash(pw) { let h = 2166136261; for (const ch of 'equipgo:' + pw) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return 'demo$' + h.toString(16); }
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return store.mem[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { store.mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete store.mem[k]; } }, mem: {}
  };

  const API = {
    mode: 'local', token: null, db: null, userId: null,
    async init(forceLocal) {
      if (!forceLocal && !window.EQUIPGO_DEMO && location.protocol.startsWith('http')) {
        try {
          const r = await fetch('/api/health', { cache: 'no-store' });
          const j = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
          if (j && j.app === 'equipgo') { API.mode = 'server'; API.token = store.get(SESSION + '_tok'); return API.view(); }
        } catch (e) { /* fall back to demo */ }
      }
      API.mode = 'local';
      const raw = store.get(KEY);
      try { API.db = raw ? JSON.parse(raw) : null; } catch (e) { API.db = null; }
      if (!API.db || API.db.version !== 1) { API.db = C.seed(demoHash); API.persist(); }
      API.userId = store.get(SESSION);
      return API.localView();
    },
    persist() { store.set(KEY, JSON.stringify(API.db)); },
    me() { return API.db && API.db.users.find(u => u.id === API.userId) || null; },
    localView() { return C.view(API.db, API.me()); },
    async http(path, body, method) {
      const r = await fetch(path, { method: method || 'POST', headers: { 'Content-Type': 'application/json', ...(API.token ? { Authorization: 'Bearer ' + API.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({ error: 'خطأ في الاتصال' }));
      if (r.status === 401 && path === '/api/rpc') { API.logout(); }
      if (!r.ok) throw new Error(j.error || 'خطأ');
      return j;
    },
    async view() {
      if (API.mode === 'local') return API.localView();
      const j = await API.http('/api/view', null, 'GET'); return j.view;
    },
    async login(email, password) {
      if (API.mode === 'server') { const j = await API.http('/api/auth/login', { email, password }); API.token = j.token; store.set(SESSION + '_tok', j.token); return j.view; }
      const u = API.db.users.find(x => x.email === String(email).toLowerCase().trim());
      if (!u || u.passHash !== demoHash(password)) throw new Error('البريد أو كلمة المرور غير صحيحة');
      u.lastLogin = new Date().toISOString(); API.userId = u.id; store.set(SESSION, u.id); API.persist();
      return API.localView();
    },
    async register(data) {
      if (API.mode === 'server') { const j = await API.http('/api/auth/register', data); API.token = j.token; store.set(SESSION + '_tok', j.token); return j.view; }
      const u = C.createUser(API.db, data, demoHash); API.userId = u.id; store.set(SESSION, u.id); API.persist(); return API.localView();
    },
    logout() { API.token = null; API.userId = null; store.del(SESSION); store.del(SESSION + '_tok'); },
    async call(action, args) {
      if (API.mode === 'server') return API.http('/api/rpc', { action, args });
      const result = C.run(API.db, API.me(), action, JSON.parse(JSON.stringify(args || {})));
      if (action !== 'quote') API.persist();
      return { result, view: action === 'quote' ? undefined : API.localView() };
    },
    reset() { store.del(KEY); API.logout(); }
  };
  window.API = API;
})();
