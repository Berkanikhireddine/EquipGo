/* EQUIPGO — Single Page Application (client • admin • partner) */
(function () {
  'use strict';
  const C = window.EquipCore, API = window.API;
  const S = { ph: {}, view: null, after: [], lastPath: null, bk: null, gpsTimer: null, adminFilter: 'all', acctTab: 'bookings', mktTab: 'campaigns' };
  const app = document.getElementById('app');
  try { S.lang = localStorage.getItem('equipgo_lang') === 'fr' ? 'fr' : 'ar'; } catch (e) { S.lang = 'ar'; }
  let _lsrc = null, _lv = null;
  function localize(v) {
    if (S.lang !== 'fr' || !v) return v;
    if (_lsrc === v) return _lv;
    const L = window.I18N, isAr = t => /[\u0600-\u06FF]/.test(t || '');
    const fb = b => ({ ...b, ...(L.BRAND[b.id] || {}) });
    const lv = { ...v, content: v.contentFr || v.content,
      categories: v.categories.map(c => ({ ...c, name: c.fr || c.name })),
      communes: v.communes.map(c => ({ ...c, ar: c.fr })),
      equipment: v.equipment.map(e => ({ ...e, name: e.nameFr || e.name, description: isAr(e.description) && L.DESC[e.categoryId] ? L.DESC[e.categoryId] : e.description, accessories: L.t(e.accessories) })),
      brands: v.brands.map(fb) };
    if (v.brand) lv.brand = fb(v.brand);
    if (v.admin) {
      const catFr = Object.fromEntries(v.categories.map(c => [c.id, c.fr || c.name]));
      const k = v.admin.kpis;
      lv.admin = { ...v.admin, brands: v.admin.brands.map(fb), kpis: { ...k, byCat: k.byCat.map(x => ({ ...x, name: catFr[x.id] || x.name })), byCommune: k.byCommune.map(x => ({ ...x, name: (C.commune(x.id) || {}).fr || x.name })) } };
    }
    _lsrc = v; _lv = lv; return lv;
  }
  const V = () => localize(S.view);
  const RAW = () => S.view;
  const TR = h => S.lang === 'fr' ? I18N.tr(h) : h;

  // ---------- utils ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => '<span style="white-space:nowrap"><span class="num">' + Math.round(n || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + '</span> دج</span>';
  const nf = n => Math.round(n || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
  const dshort = d => d ? '<span class="num">' + d.slice(8, 10) + '/' + d.slice(5, 7) + '</span>' : '—';
  const dtime = d => d ? '<span class="num">' + d.slice(8, 10) + '/' + d.slice(5, 7) + ' ' + d.slice(11, 16) + '</span>' : '—';
  const eqById = id => V().equipment.find(e => e.id === id) || { name: '—', icon: '❔', categoryId: '' };
  const catById = id => V().categories.find(c => c.id === id) || { name: '—', color: '#64748B', icon: '🔧' };
  const allBrands = () => (V().admin ? V().admin.brands : V().brands);
  const brandById = id => allBrands().find(b => b.id === id);
  const comAr = id => { const c = C.commune(id); return c ? (S.lang === 'fr' ? c.fr : c.ar) : (id || '—'); };
  const starsH = r => '<span class="stars">' + '★'.repeat(Math.round(r || 0)) + '<span style="color:#E2E8F0">' + '★'.repeat(5 - Math.round(r || 0)) + '</span></span>';
  const role = () => V().me && V().me.role;
  const today = () => V().today;
  const tierBadge = s => { const t = C.tierOf(s); const cls = { gold: 'y', silver: 'b', bronze: '', risk: 'r' }[t.id]; return `<span class="badge ${cls}">${t.ar} · ${s}</span>`; };
  const STATUS = { pending: ['قيد المراجعة', 'y'], confirmed: ['مؤكد', 'b'], out_for_delivery: ['في الطريق', 'v'], ready: ['جاهز للاستلام', 'v'], active: ['جارٍ', 't'], returned: ['مُرجَع', 'g'], closed: ['مغلق', ''], cancelled: ['ملغى', ''], rejected: ['مرفوض', 'r'] };
  const isOverdue = b => b.status === 'active' && b.end < today();
  const stBadge = b => isOverdue(b) ? `<span class="badge r">⚠ متأخر ${C.diffDays(b.end, today())} يوم</span>` : `<span class="badge ${STATUS[b.status][1]}">${STATUS[b.status][0]}</span>`;
  const FLAGS = { kyc_pending: ['هوية غير موثقة', 'y'], low_trust: ['ثقة منخفضة', 'r'], high_value: ['قيمة مرتفعة', 'v'], gps_drift: ['GPS', 'r'] };
  const flagsH = b => (b.flags || []).map(f => FLAGS[f] ? `<span class="badge ${FLAGS[f][1]}">${FLAGS[f][0]}</span>` : '').join(' ');
  const PAY = { cash: ['💵', 'نقداً عند الاستلام'], cib: ['💳', 'بطاقة CIB'], edahabia: ['🟨', 'الذهبية'], baridimob: ['📱', 'BaridiMob'] };
  const userById = id => (V().admin ? V().admin.users.find(u => u.id === id) : null) || { name: '—', trustScore: 0 };
  const logoSvg = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 7h11l-2.5-3M20 17H9l2.5 3" stroke="#FFC531" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.3" fill="#fff"/></svg>';

  const ic = (n, sz, c) => ICON(n, sz, c);
  const mediaUrl = id => API.mediaUrl(id);
  function pic(e, cls) {
    const c = catById(e.categoryId);
    if (e.images && e.images[0]) return `<img class="ph ${cls || ''}" src="${esc(mediaUrl(e.images[0]))}" alt="${esc(e.nameFr || e.name)}" loading="lazy">`;
    return `<div class="ph-ic ${cls || ''}" style="color:${c.color}">${ic(e.icon || c.icon, cls === 'sm' ? 30 : 70)}${cls !== 'sm' && e.ref ? `<span class="ref">${esc(e.ref)}</span>` : ''}</div>`;
  }
  function gallery(e) {
    const imgs = e.images || [];
    if (!imgs.length) return pic(e) + (role() === 'admin' ? `<button class="btn sm add-photo" data-act="eqEdit" data-id="${e.id}">${ic('image')} إضافة صور المنتج</button>` : '');
    return `<img class="ph" id="gMain" src="${esc(mediaUrl(imgs[0]))}" alt="${esc(e.nameFr || e.name)}">${imgs.length > 1 ? `<div class="gthumbs">${imgs.map(id => `<img src="${esc(mediaUrl(id))}" data-act="gal" data-src="${esc(mediaUrl(id))}" alt="">`).join('')}</div>` : ''}`;
  }
  function brandMark(b, h) {
    if (!b) return '';
    if (b.logo) return `<img class="blogo" src="${esc(mediaUrl(b.logo))}" alt="${esc(b.name)}" style="height:${h || 22}px">`;
    return `<span class="bword" style="color:${b.color};border-color:${b.color}">${esc(b.name)}</span>`;
  }
  const CT = () => V().content || {};
  function toast(msg, type) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = S.lang === 'fr' ? I18N.t(msg) : msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), type === 'err' ? 4500 : 3000);
  }
  function modal(html, wide) {
    closeModal();
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'mbg';
    bg.innerHTML = TR(DEEMOJI(`<div class="modal ${wide ? 'wide' : ''}"><button class="x" data-act="closeModal">×</button>${html}</div>`));
    bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
    document.body.appendChild(bg);
  }
  function closeModal() { const m = document.getElementById('mbg'); if (m) m.remove(); if (S.dirty) { S.dirty = false; setTimeout(render, 0); } }
  async function act(action, args, okMsg, opts) {
    try {
      const r = await API.call(action, args);
      if (r.view) S.view = r.view;
      if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r.result) : okMsg, 'ok');
      if (!(opts && opts.keepModal)) closeModal();
      if (!(opts && opts.noRender)) render();
      return r.result;
    } catch (e) { toast(e.message, 'err'); return undefined; }
  }
  const go = h => { S.route = h; if (!window.EQUIPGO_DEMO) { try { if (location.hash !== h) history.pushState(null, '', h); } catch (e) { } } render(); };
  // in-page confirm / prompt (native dialogs are blocked in sandboxed frames)
  function ask(title, opt) {
    opt = opt || {};
    return new Promise(res => {
      modal(`<h3>${esc(title)}</h3>${opt.input != null ? `<input class="in" id="askIn" value="${esc(opt.input)}">` : ''}<div class="row mt"><button class="btn ${opt.danger ? 'bad' : 'pri'}" id="askOk">${opt.ok || 'تأكيد'}</button><button class="btn" id="askNo">رجوع</button></div>`);
      const done = v => { closeModal(); res(v); };
      document.getElementById('askOk').onclick = () => done(opt.input != null ? document.getElementById('askIn').value : true);
      document.getElementById('askNo').onclick = () => done(opt.input != null ? null : false);
      const i = document.getElementById('askIn'); if (i) i.focus();
    });
  }

  // ---------- charts ----------
  function barChart(data, key, opt) {
    opt = opt || {}; const W = 700, H = opt.h || 180, pad = 24, max = Math.max(1, ...data.map(d => d[key]));
    const bw = (W - pad) / data.length;
    let s = `<svg viewBox="0 0 ${W} ${H + 24}" style="width:100%;height:auto">`;
    [0.25, .5, .75, 1].forEach(f => { const y = H - H * f + 4; s += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#EEF1F5"/>`; });
    data.forEach((d, i) => {
      const h = Math.max(d[key] ? 3 : 0, (d[key] / max) * (H - 10)); const x = i * bw + 3;
      s += `<rect x="${x}" y="${H - h + 4}" width="${bw - 6}" height="${h}" rx="4" fill="${opt.color || '#F5A400'}"><title>${d.date || d.name}: ${nf(d[key])}</title></rect>`;
      if (i % (opt.every || 5) === 0) s += `<text x="${x + bw / 2 - 3}" y="${H + 20}" font-size="11" fill="#94A3B8" text-anchor="middle">${d.date ? d.date.slice(8, 10) + '/' + d.date.slice(5, 7) : esc(d.name)}</text>`;
    });
    return s + '</svg>';
  }
  function hbars(list, key, fmt, color) {
    const max = Math.max(1, ...list.map(x => x[key]));
    return list.map(x => `<div class="mb" style="margin-bottom:10px"><div class="row between small"><span class="b">${x.icon ? ic(x.icon, 15) + ' ' : ''}${esc(x.name)}</span><span>${fmt ? fmt(x[key]) : nf(x[key])}</span></div><div class="bar"><i style="width:${x[key] / max * 100}%;background:${color || 'var(--brand)'}"></i></div></div>`).join('') || '<div class="muted small">لا توجد بيانات</div>';
  }

  // ---------- layout ----------
  function demoBar() {
    if (!V().settings.demoBar) return '';
    const modeTxt = { server: 'متصل بالخادم وقاعدة البيانات', hosted: 'متصل بقاعدة البيانات', local: 'نسخة العرض — البيانات محفوظة في متصفحك' }[API.mode];
    return `<div class="demobar noprint"><div class="wrap"><b>● ${modeTxt}</b><span>حسابات العرض:</span>
      ${Object.entries(DEMO).map(([k, d]) => `<button class="chip-btn" data-act="quick" data-u="${k}">${d[2]}</button>`).join('')}
      ${API.mode === 'local' ? '<button class="chip-btn" data-act="resetDemo" style="margin-inline-start:auto">إعادة تعيين المعاينة</button>' : ''}</div></div>`;
  }
  function header() {
    const v = V(), p = S.r.parts[0] || '';
    const unread = (v.notifications || []).filter(n => !n.read).length;
    const links = [['', 'الرئيسية'], ['catalog', 'المعدات'], ['b2b', 'للشركات والمصنّعين']];
    if (role() === 'client') links.push(['account', 'حسابي']);
    if (role() === 'admin') links.push(['admin', 'لوحة التحكم']);
    if (role() === 'partner') links.push(['partner', 'بوابة الشريك']);
    return `<header class="top noprint"><div class="wrap">
      <a href="#/" class="logo"><span class="mark">${logoSvg}</span><span>EQUIP<em>GO</em></span></a>
      <nav class="main" id="nav">${links.map(([h, t]) => `<a href="#/${h}" class="${p === h ? 'on' : ''}">${t}</a>`).join('')}</nav>
      <div class="grow"></div>
      <div class="loc"><i></i> ولاية باتنة <span class="muted small">· ${v.communes.length} بلدية</span></div>
      ${v.me ? `<button class="bell" data-act="notifs" title="الإشعارات">🔔${unread ? `<b>${unread}</b>` : ''}</button>
        <div class="row" style="gap:8px"><div class="avatar">${esc(v.me.name.trim()[0])}</div><button class="btn sm" data-act="logout">خروج</button></div>`
        : `<button class="btn" data-act="login">دخول</button><button class="btn pri" data-act="register">إنشاء حساب</button>`}
      <button class="btn sm langbtn" data-act="lang" title="Langue / اللغة">${S.lang === 'fr' ? 'العربية' : 'Français'}</button>
      <button class="bell burger" data-act="burger">☰</button>
    </div></header>`;
  }
  function footer() {
    const ct = CT();
    return `<footer class="noprint"><div class="wrap grid g4">
      <div><div class="logo" style="color:#fff"><span class="mark" style="background:#1E293B">${logoSvg}</span><span>EQUIP<em>GO</em></span></div><p class="small">${esc(ct.about || '')}</p></div>
      <div><b>المنصة</b><br><a href="#/catalog">كل المعدات</a><br><a href="#/b2b">برنامج الشركاء</a><br><a href="#/account">حسابي</a></div>
      <div><b>الشركاء</b><br>${V().brands.map(b => `<a href="#/catalog?brand=${b.id}">${esc(b.name)}</a>`).join('<br>')}</div>
      <div><b>تواصل</b><br>${esc(ct.address || '')}${ct.phone ? '<br><span class="num">' + esc(ct.phone) + '</span>' : ''}${ct.email ? '<br><span class="num">' + esc(ct.email) + '</span>' : ''}</div>
    </div><div class="wrap small" style="margin-top:20px;border-top:1px solid #1E293B;padding-top:14px">© ${today().slice(0, 4)} EQUIPGO</div></footer>`;
  }

  // ---------- equipment card ----------
  function freeToday(eqId) { return C.freeUnits(V(), eqId, today(), today()).length; }
  function eqCard(e, campaignId) {
    const c = catById(e.categoryId), br = e.brandId && brandById(e.brandId);
    const free = freeToday(e.id), total = V().units.filter(u => u.equipmentId === e.id && u.status !== 'retired').length;
    const av = free === 0 ? '<span class="avail no">● غير متوفر اليوم</span>' : free === 1 ? '<span class="avail low">● وحدة واحدة متبقية</span>' : `<span class="avail ok">● متوفر (${free}/${total})</span>`;
    return `<div class="eq" data-act="open" data-id="${e.id}" ${campaignId ? `data-camp="${campaignId}"` : ''}>
      <div class="pic">${pic(e)}
        ${br ? `<span class="tag badge" style="background:${br.color};color:#fff">${esc(br.name)}</span>` : ''}
        ${e.heavy ? '<span class="tag2 badge d">📡 GPS</span>' : e.featured ? '<span class="tag2 badge y">⭐ مميز</span>' : ''}</div>
      <div class="body"><h4>${esc(e.name)}</h4><div class="fr">${esc(e.nameFr || '')}</div>
        <div class="row small" style="gap:6px">${e.reviewsCount ? starsH(e.rating) + `<span class="muted">(${e.reviewsCount})</span>` : '<span class="muted small">جديد</span>'}</div>
        ${av}
        <div class="price"><div><b class="num">${nf(e.dailyPrice)}</b> <span class="muted small">دج / اليوم</span></div><span class="muted tiny">ضمان ${nf(e.deposit)}</span></div>
      </div></div>`;
  }

  // ---------- HOME ----------
  function home() {
    const v = V(), ct = CT();
    const featured = v.equipment.filter(e => e.featured).slice(0, 8);
    const top = featured.find(e => e.images && e.images.length) || featured[0];
    const camp = v.campaigns[0];
    if (camp) S.after.push(() => API.call('track', { type: 'impression', id: camp.id }).catch(() => { }));
    const cb = camp && brandById(camp.brandId);
    const promo = v.publicPromos.find(p => !p.brandId);
    const brandsCount = v.brands.length;
    return `
    <section class="hero"><div class="wrap">
      <div>
        ${ct.heroBadge ? `<span class="badge y">${ic('rocket', 14)} ${esc(ct.heroBadge)}</span>` : ''}
        <h1 class="mt">${esc(ct.heroTitle || '')}</h1>
        <p class="lead">${esc(ct.heroSub || '')}</p>
        <form class="searchbox" data-form="search">
          <select class="in" name="cat"><option value="">كل الفئات</option>${v.categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
          <select class="in" name="commune">${v.communes.map(c => `<option value="${c.id}">${c.ar}</option>`).join('')}</select>
          <input class="in" type="date" name="start" value="${today()}" min="${today()}">
          <input class="in" type="date" name="end" value="${C.addDays(today(), 1)}" min="${today()}">
          <button class="btn pri">${ic('search', 16)} ابحث</button>
        </form>
        <div class="hero-stats">
          <div><b class="num">${v.equipment.length}</b><span>منتج في الكتالوج</span></div>
          <div><b class="num">${v.stats.units}</b><span>وحدة مرقّمة</span></div>
          <div><b class="num">${v.communes.length}</b><span>بلدية مغطاة</span></div>
          <div><b class="num">${brandsCount}</b><span>علامات شريكة</span></div>
        </div>
      </div>
      ${top ? `<div class="hero-visual"><div class="hv-prod" data-act="open" data-id="${top.id}">
          <div class="hv-img">${pic(top)}</div>
          <div class="hv-info"><div class="row between">${brandMark(brandById(top.brandId), 20)}${top.ref ? `<span class="tiny muted num">${esc(top.ref)}</span>` : ''}</div>
          <b>${esc(top.name)}</b><div class="muted small" style="direction:ltr;text-align:right">${esc(top.nameFr || '')}</div>
          <div class="row between mt"><div><b class="num" style="font-size:24px">${nf(top.dailyPrice)}</b> <span class="muted small">دج / اليوم</span></div><span class="btn pri sm">احجز</span></div></div></div>
        <div class="hv-brands">${v.brands.map(b => `<a href="#/catalog?brand=${b.id}">${brandMark(b, 26)}</a>`).join('')}</div></div>` : ''}
    </div></section>

    ${camp ? `<div class="wrap" style="margin-top:28px"><div class="promo-banner" data-act="campaign" data-id="${camp.id}" style="background:linear-gradient(110deg,${cb ? cb.color : '#0E1726'},#0E1726)">
      <div style="position:relative;z-index:1"><span class="badge" style="background:rgba(255,255,255,.2);color:#fff">${cb ? 'بالشراكة مع ' + esc(cb.name) : 'عرض خاص'}</span>
      <h2 style="color:#fff;margin:10px 0 4px;font-size:24px">${esc(camp.headline)}</h2><div style="opacity:.8" class="small">العرض ساري حتى ${dshort(camp.end)}</div></div>
      <div style="position:relative;z-index:1;text-align:center">${camp.promoCode ? `<div class="code">${esc(camp.promoCode)}</div><div class="tiny" style="margin-top:6px;opacity:.8">استعمل الكود عند الحجز</div>` : '<span class="btn pri">اكتشف العرض</span>'}</div></div></div>` : ''}

    <section class="section"><div class="wrap">
      <div class="sec-head"><div><h2>العلامات الشريكة</h2><div class="muted">منتجات أصلية من شركائنا، متوفرة للكراء في كل بلديات باتنة</div></div></div>
      <div class="grid g3">${v.brands.map(b => { const n = v.equipment.filter(e => e.brandId === b.id).length; return `<a class="brand-card" href="#/catalog?brand=${b.id}" style="border-top:4px solid ${b.color}"><div class="row between">${brandMark(b, 34)}<span class="badge">${n} منتج</span></div><p class="small muted">${esc(b.description || b.tagline || '')}</p><span class="small b" style="color:${b.color}">تصفح المنتجات ←</span></a>`; }).join('')}</div>
    </div></section>

    <section class="section" style="padding-top:0"><div class="wrap">
      <div class="sec-head"><div><h2>تصفّح حسب الفئة</h2></div><a class="btn" href="#/catalog">كل المعدات ←</a></div>
      <div class="cats">${v.categories.map(c => { const n = v.equipment.filter(e => e.categoryId === c.id).length; return n ? `<div class="cat" data-act="goCat" data-id="${c.id}"><div class="ic" style="background:${c.color}14;color:${c.color}">${ic(c.icon, 26)}</div><b>${c.name}</b><span class="tiny muted" style="direction:ltr;text-align:right">${c.fr}</span><span class="tiny muted">${n} منتجات</span></div>` : ''; }).join('')}</div>
    </div></section>

    <section class="section" style="padding-top:0"><div class="wrap">
      <div class="sec-head"><div><h2>المنتجات المميزة</h2><div class="muted">السعر ينخفض كلما طالت المدة: ‎-5% من 3 أيام، ‎-15% من أسبوع، ‎-30% من شهر</div></div></div>
      <div class="eqgrid">${featured.map(e => eqCard(e)).join('')}</div>
    </div></section>

    ${(ct.steps || []).length ? `<section class="section" style="background:#fff;border-block:1px solid var(--line)"><div class="wrap">
      <h2>كيف يعمل EQUIPGO؟</h2>
      <div class="steps mt2">${ct.steps.map(s => `<div><h3>${esc(s.t)}</h3><p class="muted small">${esc(s.d)}</p></div>`).join('')}</div>
    </div></section>` : ''}

    <section class="section"><div class="wrap"><div class="shield">
      <div class="row between wrap-r"><div><span class="badge y">${ic('shield', 14)} EQUIPGO Shield</span><h2 class="mt">${esc(ct.shieldTitle || '')}</h2><p style="max-width:640px;color:#94A3B8">${esc(ct.shieldSub || '')}</p></div>
      ${v.stats.returnsCount ? `<div style="text-align:center"><div style="font-size:44px;font-weight:900;color:var(--brand2)" class="num">${v.stats.returnRate}%</div><div class="small">نسبة الإرجاع في الوقت (${v.stats.returnsCount} عملية)</div></div>` : ''}</div>
      <div class="grid g4 mt2">${(ct.shield || []).map(l => `<div class="layer"><span class="lic">${ic(l.i || 'shield', 22)}</span><b>${esc(l.t)}</b><span class="small">${esc(l.d)}</span></div>`).join('')}</div></div></div></section>

    <section class="section" style="padding-top:0"><div class="wrap grid g2">
      <div class="card sh"><span class="badge b">${ic('factory', 14)} للمُصنّعين والموزعين</span><h2 class="mt">${esc(ct.b2bTitle || '')}</h2><p class="muted">${esc(ct.b2bSub || '')}</p>
        <a class="btn dark" href="#/b2b">برنامج الشراكة ←</a></div>
      <div class="card sh"><span class="badge g">${ic('building', 14)} للمؤسسات والمقاولين</span><h2 class="mt">${esc(ct.companyTitle || '')}</h2><p class="muted">${esc(ct.companySub || '')}</p>
        ${promo ? `<div class="small">${ic('gift', 14)} الكود <b class="num">${esc(promo.code)}</b> — ${esc(promo.label)}</div>` : ''}
        <button class="btn pri mt" data-act="register" data-type="company">سجّل مؤسستك</button></div>
    </div></section>`;
  }

  // ---------- CATALOG ----------
  function catalog(q) {
    const v = V();
    let list = v.equipment.slice();
    if (q.cat) list = list.filter(e => e.categoryId === q.cat);
    if (q.brand) list = list.filter(e => e.brandId === q.brand);
    if (q.q) { const s = q.q.toLowerCase(); list = list.filter(e => (e.name + ' ' + (e.nameFr || '') + ' ' + (e.specs || '')).toLowerCase().includes(s)); }
    if (q.max) list = list.filter(e => e.dailyPrice <= Number(q.max));
    if (q.ids) { const ids = q.ids.split(','); list = list.filter(e => ids.includes(e.id)); }
    const start = q.start || today(), end = q.end || start;
    if (q.onlyFree === '1') list = list.filter(e => C.freeUnits(v, e.id, start, end).length);
    const sort = q.sort || 'pop';
    list.sort((a, b) => sort === 'cheap' ? a.dailyPrice - b.dailyPrice : sort === 'exp' ? b.dailyPrice - a.dailyPrice : sort === 'rating' ? b.rating - a.rating : (b.featured - a.featured) || (b.views - a.views));
    const qs = (patch) => '#/catalog?' + new URLSearchParams(Object.entries({ ...q, ...patch }).filter(([, val]) => val !== '' && val != null)).toString();
    return `<div class="wrap layout-cat">
      <aside class="filters card"><form data-form="filter">
        <h3>تصفية</h3>
        <label class="f"><span>بحث</span><input class="in" name="q" value="${esc(q.q || '')}" placeholder="مثقاب، soudure…"></label>
        <label class="f"><span>الفئة</span><select class="in" name="cat"><option value="">الكل</option>${v.categories.map(c => `<option value="${c.id}" ${q.cat === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label class="f"><span>العلامة (الشريك)</span><select class="in" name="brand"><option value="">الكل</option>${v.brands.map(b => `<option value="${b.id}" ${q.brand === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
        <label class="f"><span>السعر الأقصى لليوم</span><select class="in" name="max"><option value="">بدون حد</option>${[500, 1000, 2000, 5000].map(m => `<option value="${m}" ${q.max == m ? 'selected' : ''}>${nf(m)} دج</option>`).join('')}</select></label>
        <label class="f"><span>من</span><input class="in" type="date" name="start" value="${start}" min="${today()}"></label>
        <label class="f"><span>إلى</span><input class="in" type="date" name="end" value="${end}" min="${today()}"></label>
        <label class="check"><input type="checkbox" name="onlyFree" ${q.onlyFree === '1' ? 'checked' : ''}> المتوفر فقط في هذه الفترة</label>
        <button class="btn pri block">تطبيق</button> <a class="btn block mt" href="#/catalog" style="margin-top:8px">مسح</a>
      </form></aside>
      <div>
        <div class="row between mb wrap-r"><div><h2 style="margin:0">${q.cat ? ic(catById(q.cat).icon, 22) + ' ' + catById(q.cat).name : q.ids ? 'منتجات العرض' : 'كل المعدات'}</h2><span class="muted small">${list.length} نتيجة • ${dshort(start)} ← ${dshort(end)}</span></div>
          <div class="seg">${[['pop', 'الأكثر طلباً'], ['cheap', 'الأرخص'], ['rating', 'الأعلى تقييماً']].map(([k, t]) => `<a href="${qs({ sort: k })}" style="padding:6px 12px;border-radius:9px;font-weight:700;font-size:13px;${sort === k ? 'background:#fff;box-shadow:var(--sh)' : ''}">${t}</a>`).join('')}</div></div>
        <div class="eqgrid">${list.map(e => eqCard(e, q.camp)).join('') || '<div class="empty">لا توجد نتائج</div>'}</div>
      </div></div>`;
  }

  // ---------- ITEM ----------
  function item(id) {
    const v = V(), e = v.equipment.find(x => x.id === id);
    if (!e) return '<div class="wrap empty">المعدة غير موجودة</div>';
    if (!S.bk || S.bk.equipmentId !== id) {
      S.bk = { equipmentId: id, start: S.search && S.search.start || today(), end: S.search && S.search.end || C.addDays(today(), 1), deliveryMode: 'delivery', commune: (v.me && v.me.commune) || (S.search && S.search.commune) || 'batna', promo: S.promo || '', usePoints: false, quote: null, err: null, campaignId: S.campaignId || null };
      S.after.push(() => API.call('track', { type: 'view', id }).catch(() => { }));
    }
    S.after.push(refreshQuote);
    const c = catById(e.categoryId), br = e.brandId && brandById(e.brandId);
    const cal = C.availabilityCalendar(v, e.id, today(), 30);
    const total = v.units.filter(u => u.equipmentId === e.id && !['retired'].includes(u.status)).length;
    const reviews = v.reviews.filter(r => r.equipmentId === e.id);
    const similar = v.equipment.filter(x => x.categoryId === e.categoryId && x.id !== e.id).slice(0, 4);
    const camp = v.campaigns.find(x => x.equipmentIds.includes(e.id));
    const bk = S.bk;
    return `<div class="wrap">
      <div class="small muted" style="padding-top:18px"><a href="#/catalog">المعدات</a> / <a href="#/catalog?cat=${c.id}">${c.name}</a> / ${esc(e.name)}</div>
      <div class="item-layout">
      <div>
        <div class="bigpic">${gallery(e)}
          ${br ? `<span class="bigtag">${brandMark(br, 24)}</span>` : ''}
          ${e.heavy ? '<span class="badge d" style="position:absolute;top:16px;inset-inline-end:16px;font-size:13px;padding:4px 12px">📡 مجهزة بـ GPS + كفيل مطلوب</span>' : ''}</div>
        <h1 class="mt" style="font-size:30px">${esc(e.name)}</h1>
        <div class="row wrap-r"><span class="muted" style="direction:ltr">${esc(e.nameFr || '')}</span>${e.ref ? `<span class="badge num">REF ${esc(e.ref)}</span>` : ''}${e.reviewsCount ? starsH(e.rating) + ` <b>${e.rating}</b> <span class="muted small">(${e.reviewsCount} تقييم)</span>` : ''}<span class="badge">${ic(c.icon)} ${c.name}</span></div>
        <p class="mt">${esc(e.description || '')}</p>
        <div class="card mt"><h3>المواصفات</h3><dl class="spec">
          <dt>المواصفات التقنية</dt><dd style="direction:ltr;text-align:right">${esc(e.specs || '—')}</dd>
          <dt>الملحقات المرفقة</dt><dd>${esc(e.accessories || '—')}</dd>
          <dt>مبلغ الضمان الأساسي</dt><dd>${money(e.deposit)} <span class="muted small">(يُسترجع كاملاً عند الإرجاع السليم)</span></dd>
          <dt>الأسطول</dt><dd>${total} وحدات مرقّمة ${e.heavy ? '• تتبع GPS' : ''}</dd>
          <dt>غرامة التأخير</dt><dd>${v.settings.lateMultiplier * 100}% من السعر اليومي عن كل يوم</dd></dl></div>
        <div class="card mt"><div class="row between"><h3 style="margin:0">التوفر خلال 30 يوماً</h3><div class="row tiny"><span class="badge g">متوفر</span><span class="badge y">وحدة واحدة</span><span class="badge r">محجوز</span></div></div>
          <div class="cal mt">${cal.map(d => `<div class="${d.free === 0 ? 'n' : d.free === 1 ? 'l' : 'f'}" title="${d.free} وحدات متاحة"><span class="num">${d.date.slice(8, 10)}/${d.date.slice(5, 7)}</span><br>${d.free}</div>`).join('')}</div></div>
        ${br ? `<div class="card mt" style="border:2px solid ${br.color}"><div class="row between wrap-r"><div>${brandMark(br, 28)}<h3 class="mt">جرّبتها وأعجبتك؟ اطلب عرض شراء من ${esc(br.name)}</h3><p class="muted small" style="margin:0">${esc(br.description || '')}${e.salePrice ? ' — سعر الشراء المرجعي: ' + money(e.salePrice) : ''}</p></div><button class="btn dark" data-act="purchase" data-id="${e.id}">أريد عرض شراء</button></div></div>` : ''}
        <div class="card mt"><h3>تقييمات الحرفيين (${reviews.length})</h3>
          ${reviews.slice(0, 6).map(r => `<div style="border-bottom:1px solid #F1F5F9;padding:10px 0"><div class="row between"><b>${esc(r.userName)}</b>${starsH(r.stars)}</div><div class="small">${esc(r.text)}</div><div class="tiny muted">${dshort(r.at.slice(0, 10))}</div></div>`).join('') || '<div class="muted small">كن أول من يقيّم هذه المعدة.</div>'}</div>
        ${similar.length ? `<h3 class="mt2">معدات مشابهة</h3><div class="eqgrid">${similar.map(x => eqCard(x)).join('')}</div>` : ''}
      </div>
      <div><div class="card sh sticky">
        <div class="row between"><div><b style="font-size:30px" class="num">${nf(e.dailyPrice)}</b> <span class="muted">دج / اليوم</span></div>${camp ? '<span class="badge r">🔥 عرض</span>' : ''}</div>
        <div class="grid g2 mt" style="gap:8px">
          <label class="f"><span>من</span><input class="in" type="date" data-live="bk" name="start" value="${bk.start}" min="${today()}"></label>
          <label class="f"><span>إلى</span><input class="in" type="date" data-live="bk" name="end" value="${bk.end}" min="${today()}"></label></div>
        <div class="seg mb"><label><input type="radio" name="deliveryMode" value="delivery" data-live="bk" ${bk.deliveryMode === 'delivery' ? 'checked' : ''}>🚚 توصيل</label><label><input type="radio" name="deliveryMode" value="pickup" data-live="bk" ${bk.deliveryMode === 'pickup' ? 'checked' : ''}>🏪 استلام من الوكالة</label></div>
        <label class="f"><span>منطقتك (البلدية)</span><select class="in" name="commune" data-live="bk">${v.communes.map(cm => `<option value="${cm.id}" ${bk.commune === cm.id ? 'selected' : ''}>${cm.ar} — ${cm.fr}</option>`).join('')}</select></label>
        <label class="f"><span>كود الخصم</span><input class="in" name="promo" data-live="bk" value="${esc(bk.promo)}" placeholder="${camp && camp.promoCode ? camp.promoCode : 'BATNA10'}" style="text-transform:uppercase;direction:ltr"></label>
        ${v.me && v.me.role === 'client' && v.me.points ? `<label class="check"><input type="checkbox" name="usePoints" data-live="bk" ${bk.usePoints ? 'checked' : ''}> استعمل نقاط الولاء (${nf(v.me.points)} نقطة)</label>` : ''}
        <div id="quoteBox" class="mt"><div class="muted small">… حساب السعر</div></div>
        <button class="btn pri lg block mt" data-act="checkout">احجز الآن</button>
        <div class="tiny muted mt" style="text-align:center">🔒 دفع آمن • ضمان قابل للاسترجاع • إلغاء مجاني قبل التأكيد</div>
      </div></div>
      </div></div>`;
  }
  let qTimer = null;
  function refreshQuote() {
    clearTimeout(qTimer);
    qTimer = setTimeout(async () => {
      const box = document.getElementById('quoteBox'); if (!box || !S.bk) return;
      try {
        const r = await API.call('quote', { ...S.bk, promo: S.bk.promo });
        S.bk.quote = r.result; S.bk.err = null;
      } catch (e) { S.bk.quote = null; S.bk.err = e.message; }
      if (box) box.innerHTML = TR(DEEMOJI(quoteHtml(S.bk)));
    }, 120);
  }
  function quoteHtml(bk) {
    if (bk.err) return `<div class="badge r" style="white-space:normal">${esc(bk.err)}</div>`;
    const q = bk.quote; if (!q) return '';
    const free = C.freeUnits(V(), bk.equipmentId, bk.start, bk.end).length;
    return `${free ? `<div class="avail ok mb">✔ ${free} وحدات متاحة في هذه الفترة</div>` : '<div class="avail no mb">✖ غير متوفر في هذه الفترة — جرّب تواريخ أخرى</div>'}
      <div class="qline"><span>${nf(q.rate)} × ${q.days} يوم</span><span>${money(q.base)}</span></div>
      ${q.durationDiscount ? `<div class="qline" style="color:var(--green)"><span>خصم المدة (${Math.round(q.durationRate * 100)}%)</span><span>-${money(q.durationDiscount)}</span></div>` : ''}
      ${q.promoMsg ? `<div class="qline" style="color:${q.promoCode ? 'var(--green)' : 'var(--red)'}"><span>${esc(q.promoMsg)} ${q.promoCode ? '(' + q.promoCode + ')' : ''}</span><span>${q.promoDiscount ? '-' + money(q.promoDiscount) : ''}</span></div>` : ''}
      ${q.pointsUsed ? `<div class="qline" style="color:var(--green)"><span>نقاط الولاء</span><span>-${money(q.pointsUsed)}</span></div>` : ''}
      ${q.deliveryMode === 'delivery' ? `<div class="qline"><span>توصيل + استرجاع (${q.km} كم)</span><span>${q.freeDelivery ? '<b style="color:var(--green)">مجاني (ذهبي)</b>' : money(q.deliveryFee)}</span></div>` : ''}
      <div class="qline tot"><span>المجموع</span><span>${money(q.total)}</span></div>
      <div class="qline small"><span>🛡️ ضمان قابل للاسترجاع ${q.depositFactor !== 1 ? `<span class="badge ${q.depositFactor < 1 ? 'g' : 'y'}">×${q.depositFactor}</span>` : ''}</span><span>${money(q.deposit)}</span></div>
      ${!V().me ? '<div class="tiny muted">💡 الزبائن الموثّقون ذوو التقييم العالي يدفعون ضماناً أقل حتى 50%</div>' : ''}
      <div class="tiny muted">🎁 ستربح ${q.pointsEarned} نقطة ولاء</div>`;
  }

  // ---------- CHECKOUT ----------
  function checkoutModal() {
    const v = V(), bk = S.bk, q = bk.quote, e = eqById(bk.equipmentId), me = v.me;
    const kycOk = me.kyc && me.kyc.status === 'verified';
    modal(`<h2>تأكيد الحجز</h2><div class="muted small mb">${ic(e.icon)} ${esc(e.name)} • ${dshort(bk.start)} ← ${dshort(bk.end)} • ${q.days} أيام</div>
      <form data-form="book">
      <div class="sect"><h4><i>1</i> التوصيل</h4>
        ${bk.deliveryMode === 'delivery' ? `<div class="grid g2" style="gap:10px"><label class="f"><span>العنوان في ${comAr(bk.commune)}</span><input class="in" name="address" required placeholder="الحي، الشارع، رقم البناية" maxlength="200"></label>
        <label class="f"><span>الفترة المفضلة</span><select class="in" name="slot"><option value="morning">صباحاً 8:00 – 12:00</option><option value="afternoon">مساءً 13:00 – 17:00</option><option value="early">باكراً 6:30 – 8:00 (للورشات)</option></select></label></div>`
        : '<div class="small">📍 الاستلام من وكالة EQUIPGO باتنة — حي 1000 مسكن. أحضر بطاقة التعريف.</div>'}</div>
      <div class="sect"><h4><i>2</i> الهوية والعقد</h4>
        ${kycOk ? '<div class="badge g">✔ هويتك موثّقة</div>' : `<div class="badge y" style="white-space:normal">⚠ هويتك غير موثّقة: سيُراجع الحجز يدوياً وسيكون الضمان ×${q.depositFactor}. ${e.heavy ? '' : 'يمكنك المتابعة.'}</div> <a class="small" href="#/account?tab=kyc" data-act="closeModal">وثّق الآن</a>`}
        ${e.heavy ? `<div class="grid g3 mt" style="gap:8px"><label class="f"><span>اسم الكفيل</span><input class="in" name="gName" required></label><label class="f"><span>هاتف الكفيل</span><input class="in" name="gPhone" required></label><label class="f"><span>رقم هوية الكفيل</span><input class="in" name="gNin"></label></div>` : ''}
        <div class="contract mt"><b>عقد كراء معدات — EQUIPGO</b><br>
        1. يستأجر الزبون المعدة «${esc(e.name)}»${e.ref ? ' (' + esc(e.ref) + ')' : ''} من ${bk.start} إلى ${bk.end} مقابل ${nf(q.total)} دج، بضمان قدره ${nf(q.deposit)} دج.<br>
        2. غرامة التأخير: ${v.settings.lateMultiplier * 100}% من السعر اليومي عن كل يوم.<br>
        ${(CT().contract || []).map((x, k) => (k + 3) + '. ' + esc(x)).join('<br>')}</div>
        <label class="f mt"><span>التوقيع الإلكتروني (اكتب اسمك الكامل)</span><input class="in" name="contractName" required value="" placeholder="${esc(me.name)}"></label>
        <label class="check"><input type="checkbox" name="acceptTerms" required> قرأت العقد وأوافق على شروط الكراء وسياسة الضمان</label></div>
      <div class="sect"><h4><i>3</i> الدفع</h4>
        <div class="pay">${Object.entries(PAY).map(([k, [ic, t]], i) => `<label><input type="radio" name="payMethod" value="${k}" ${i === 0 ? 'checked' : ''}><span>${ic}</span>${t}</label>`).join('')}</div>
        <div class="qline tot"><span>المجموع</span><span>${money(q.total)}</span></div>
        <div class="qline small"><span>ضمان يُدفع عند الاستلام (قابل للاسترجاع)</span><span>${money(q.deposit)}</span></div></div>
      <button class="btn pri lg block">تأكيد الحجز وتوقيع العقد</button></form>`);
  }

  // ---------- ACCOUNT (client) ----------
  const STEPS = ['pending', 'confirmed', 'out_for_delivery', 'active', 'returned'];
  function account(q) {
    const v = V(), me = v.me;
    if (!me) return needLogin('client');
    if (me.role !== 'client') return `<div class="wrap empty">هذه الصفحة للزبائن. <a href="#/${me.role}">اذهب إلى لوحتك</a></div>`;
    const tab = q.tab || S.acctTab;
    const t = C.tierOf(me.trustScore);
    const tabs = [['bookings', 'حجوزاتي'], ['score', 'تقييمي ومستواي'], ['loyalty', 'نقاط الولاء والإحالة'], ['kyc', 'توثيق الهوية'], ['notifs', 'الإشعارات']];
    let body = '';
    if (tab === 'bookings') {
      const list = (v.myBookings || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      body = list.map(b => {
        const e = eqById(b.equipmentId); const si = STEPS.indexOf(b.status === 'ready' ? 'out_for_delivery' : b.status === 'closed' ? 'returned' : b.status);
        return `<div class="card mb"><div class="row between wrap-r"><div class="row"><div class="thumb">${pic(e, 'sm')}</div><div><b>${esc(e.name)}</b><div class="small muted"><span class="num">${b.code}</span> • ${dshort(b.start)} ← ${dshort(b.end)} • ${b.days} أيام • ${b.deliveryMode === 'delivery' ? '🚚 ' + comAr(b.commune) : '🏪 استلام'}</div></div></div><div style="text-align:left">${stBadge(b)}<div class="b mt" style="margin-top:4px">${money(b.total)}</div></div></div>
          ${['cancelled', 'rejected'].includes(b.status) ? '' : `<div class="stepper">${['مراجعة', 'تأكيد', 'توصيل', 'قيد الاستعمال', 'إرجاع'].map((s, i) => `<div class="${i <= si ? 'on' : ''}">${s}</div>`).join('')}</div>`}
          <div class="row wrap-r between">
            <div class="row wrap-r">${['confirmed', 'out_for_delivery', 'ready'].includes(b.status) ? `<div><div class="tiny muted">كود الاستلام — قدّمه للسائق فقط</div><span class="otp">${b.handoverOtp}</span></div>` : ''}
            ${b.status === 'active' ? `<div><div class="tiny muted">كود الإرجاع</div><span class="otp">${b.returnOtp}</span></div><div class="small">الضمان المحجوز: <b>${money(b.deposit)}</b>${isOverdue(b) ? `<br><span style="color:var(--red)" class="b">تأخر! الغرامة الحالية ≈ ${money(C.diffDays(b.end, today()) * e.dailyPrice * v.settings.lateMultiplier)}</span>` : ''}</div>` : ''}
            ${b.returnInfo ? `<div class="small">الضمان المسترجع: <b style="color:var(--green)">${money(b.returnInfo.refunded)}</b>${b.returnInfo.withheld ? ` • مخصوم: ${money(b.returnInfo.withheld)}` : ''}</div>` : ''}</div>
            <div class="row">${['pending', 'confirmed'].includes(b.status) ? `<button class="btn sm bad" data-act="cancelMine" data-id="${b.id}">إلغاء</button>` : ''}
              ${['confirmed', 'active'].includes(b.status) ? `<button class="btn sm" data-act="extend" data-id="${b.id}">تمديد</button>` : ''}
              ${['returned', 'closed'].includes(b.status) && !b.review ? `<button class="btn sm pri" data-act="rate" data-id="${b.id}">⭐ قيّم (+50 نقطة)</button>` : ''}
              ${b.review ? '<span class="badge g">✔ تم التقييم</span>' : ''}
              <button class="btn sm" data-act="bookingTimeline" data-id="${b.id}">التفاصيل</button></div></div></div>`;
      }).join('') || `<div class="empty card">لا توجد حجوزات بعد. <a class="b" href="#/catalog">تصفح المعدات</a></div>`;
    }
    if (tab === 'score') {
      const pct = me.trustScore, col = { gold: '#F5A400', silver: '#2563EB', bronze: '#A16207', risk: '#DC2626' }[t.id];
      body = `<div class="grid g2"><div class="card" style="text-align:center"><div class="gauge" style="background:conic-gradient(${col} ${pct * 3.6}deg,#F1F5F9 0)"><div><div><b>${pct}</b><div class="tiny muted">/100</div></div></div></div>
        <h3 class="mt">المستوى ${t.ar}</h3><p class="muted small">${t.perks}</p>
        <div class="row" style="justify-content:center;gap:6px">${[['risk', 'مراقب', '<40'], ['bronze', 'برونزي', '40+'], ['silver', 'فضي', '65+'], ['gold', 'ذهبي', '85+']].map(([id, n, r]) => `<span class="badge ${id === t.id ? 'y' : ''}">${n} ${r}</span>`).join('')}</div></div>
        <div class="card"><h3>كيف ترفع تقييمك؟</h3><div class="small">✔ توثيق الهوية: <b>+10</b><br>✔ إرجاع في الوقت وبحالة جيدة: <b>+5</b> لكل كراء<br>✖ تأخير: <b>-5 إلى -30</b><br>✖ ضرر في المعدة: <b>-15</b></div>
        <h4 class="mt">السجل</h4>${(me.trustHistory || []).map(h => `<div class="row between small" style="border-bottom:1px solid #F1F5F9;padding:5px 0"><span>${esc(h.reason)}</span><b style="color:${h.delta > 0 ? 'var(--green)' : 'var(--red)'}" class="num">${h.delta > 0 ? '+' : ''}${h.delta}</b></div>`).join('') || '<div class="muted small">لا يوجد سجل بعد</div>'}</div></div>`;
    }
    if (tab === 'loyalty') {
      body = `<div class="grid g2"><div class="card"><span class="muted b small">رصيد النقاط</span><div style="font-size:44px;font-weight:900" class="num">${nf(me.points)}</div><div class="muted small">1 نقطة = 1 دج خصم (حتى 20% من الكراء). تربح نقطة عن كل 100 دج، +50 لكل تقييم، +300 لكل صديق.</div></div>
        <div class="card"><span class="muted b small">كود الإحالة الخاص بك</span><div class="otp mt" style="font-size:24px;letter-spacing:4px">${me.referralCode}</div><p class="small muted mt">شارك الكود مع الحرفيين: يحصل صديقك على 200 نقطة وتحصل أنت على 300 نقطة.</p>
        <button class="btn sm" data-act="copy" data-text="سجّل في EQUIPGO لكراء المعدات بكود ${me.referralCode} واحصل على 200 نقطة هدية!">📋 نسخ رسالة الدعوة</button></div></div>
        <h3 class="mt2">العروض الحالية</h3><div class="grid g3">${v.publicPromos.map(p => `<div class="card"><div class="otp" style="font-size:18px;letter-spacing:2px">${esc(p.code)}</div><div class="small mt">${esc(p.label)}</div></div>`).join('')}</div>`;
    }
    if (tab === 'kyc') {
      const k = me.kyc || { status: 'none' };
      const stTxt = { none: ['غير موثّق', 'r'], submitted: ['قيد المراجعة', 'y'], verified: ['موثّق ✔', 'g'], rejected: ['مرفوض — أعد الإرسال', 'r'] }[k.status];
      body = `<div class="card"><div class="row between"><h3 style="margin:0">توثيق الهوية (KYC)</h3><span class="badge ${stTxt[1]}">${stTxt[0]}</span></div>
        <p class="muted small">التوثيق يخفّض مبلغ الضمان، يرفع تقييمك +10، ويفتح لك المعدات الثقيلة. بياناتك مشفّرة ولا تُشارك مع أي طرف.</p>
        ${k.status === 'verified' ? `<div class="small">رقم التعريف: <span class="num">${esc(String(k.nin || '').replace(/^(\d{4})\d+(\d{3})$/, '$1•••••••••••$2'))}</span></div>` : k.status === 'submitted' ? '<div class="small">وثائقك قيد المراجعة من طرف فريقنا (عادة أقل من ساعتين).</div>' : `
        <form data-form="kyc"><label class="f"><span>رقم التعريف الوطني (18 رقماً)</span><input class="in num" name="nin" required pattern="\\d{18}" maxlength="18" placeholder="1099XXXXXXXXXXXXXX"></label>
        <div class="grid g3">${kycSlots(me).map(sl => `<div class="kycslot" id="kyc_${sl[0]}">${kycSlotFull(sl)}</div>`).join('')}</div>
        <div class="tiny muted mb">${ic('lock', 13)} تُحفظ الوثائق في قاعدة البيانات ولا يطّلع عليها إلا فريق التوثيق.</div>
        ${me.accountType === 'company' ? '<label class="f"><span>رقم السجل التجاري</span><input class="in" name="rc"></label>' : ''}
        <button class="btn pri">إرسال للتوثيق</button></form>`}</div>`;
    }
    if (tab === 'notifs') body = `<div class="card" style="padding:0">${notifList()}</div>`;
    return `<div class="wrap" style="padding-top:24px"><div class="row between wrap-r mb"><div><h1 style="margin:0">مرحباً ${esc(me.name.split(' ')[0])} 👋</h1><div class="muted small">${me.accountType === 'company' ? '🏢 حساب مؤسسة' : '👤 حساب فردي'} • 📍 ${comAr(me.commune)}</div></div>
      <div class="row">${tierBadge(me.trustScore)}<span class="badge y">🎁 ${nf(me.points)} نقطة</span>${me.blacklisted ? '<span class="badge r">حساب موقوف</span>' : ''}</div></div>
      <div class="tabs">${tabs.map(([k, n]) => `<a data-act="acctTab" data-id="${k}" class="${tab === k ? 'on' : ''}">${n}</a>`).join('')}</div>${body}</div>`;
  }
  function kycSlots(me) {
    const a = [['idFront', 'بطاقة التعريف — الوجه', 'environment'], ['idBack', 'بطاقة التعريف — الظهر', 'environment'], ['selfie', 'صورة شخصية', 'user'], ['proofAddress', 'شهادة الإقامة / فاتورة', '']];
    if (me.accountType === 'company') a.push(['rcDoc', 'نسخة السجل التجاري', '']);
    return a;
  }
  function kycSlotHtml(k, label) {
    const id = (S.kycDocs || {})[k];
    return `<div class="small b">${label}</div>${id ? `<img class="kycimg" src="${esc(mediaUrl(id))}" alt=""><div class="tiny" style="color:var(--green)">${ic('check', 13)} تم الرفع</div>` : `<div class="kycph">${ic('image', 28)}</div>`}`;
  }
  function kycSlotFull([k, label, cap]) {
    return kycSlotHtml(k, label) + `<label class="btn sm mt">${ic('image')} اختيار صورة<input type="file" accept="image/jpeg,image/png,image/webp" ${cap ? 'capture="' + cap + '"' : ''} data-upload="kyc" data-field="${k}" hidden></label>`;
  }
  function photoStrip(ids, title) {
    if (!ids || !ids.length) return '';
    return `<div class="mt"><div class="tiny muted b">${title} (${ids.length})</div><div class="pstrip">${ids.map(id => `<a href="${esc(mediaUrl(id))}" target="_blank" rel="noopener"><img src="${esc(mediaUrl(id))}" alt=""></a>`).join('')}</div></div>`;
  }
  function photoPicker(kind, label, min) {
    const list = S.ph[kind] || [];
    return `<div class="sect" style="margin:8px 0"><div class="row between"><b class="small">${ic('image')} ${label}</b>${min ? `<span class="badge ${list.length >= min ? 'g' : 'y'}">${list.length}/${min}+</span>` : `<span class="badge">${list.length}</span>`}</div>
      <div class="pstrip" id="ph_${kind}">${list.map(id => `<img src="${esc(mediaUrl(id))}" alt="">`).join('')}</div>
      <label class="btn sm mt">${ic('plus')} التقاط / إضافة صور<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple data-upload="${kind}" hidden></label></div>`;
  }
  function notifList() {
    const ns = V().notifications || [];
    S.after.push(() => { if (ns.some(n => !n.read)) setTimeout(() => API.call('readNotifs', {}).then(r => { S.view = r.view; }).catch(() => { }), 1500); });
    return ns.map(n => `<div class="notif ${n.read ? '' : 'un'}"><div class="row between"><b>${esc(n.title)}</b><span class="tiny muted">${dtime(n.at)}</span></div><div class="small muted">${esc(n.body)}</div></div>`).join('') || '<div class="empty">لا توجد إشعارات</div>';
  }
  function needLogin(r) {
    S.after.push(() => H.login({ role: r }));
    return `<div class="wrap empty"><h2>يجب تسجيل الدخول</h2><button class="btn pri" data-act="login">دخول</button></div>`;
  }

  // ---------- B2B / PARTNER PROGRAM ----------
  function b2b() {
    const v = V(), ct = CT(), cs = v.stats.campaigns;
    const ctr = cs.impressions ? (cs.clicks / cs.impressions * 100).toFixed(1) + '%' : '—';
    return `<section class="hero"><div class="wrap" style="grid-template-columns:1fr">
      <div style="max-width:860px"><span class="badge b">${ic('factory', 14)} برنامج شركاء EQUIPGO</span><h1 class="mt">${esc(ct.b2bTitle || '')}</h1>
      <p class="lead">${esc(ct.b2bSub || '')}</p><div class="row wrap-r mt">${v.brands.map(b => brandMark(b, 30)).join('')}</div></div></div></section>
      <div class="wrap section">
      <h2>نماذج الشراكة</h2>
      <div class="grid g4 mt">${(ct.b2bModels || []).map(m => `<div class="card sh"><span class="lic dark">${ic(m.i || 'box', 26)}</span><h3 class="mt">${esc(m.t)}</h3><p class="small muted">${esc(m.d)}</p>${m.p ? `<span class="badge y">${esc(m.p)}</span>` : ''}</div>`).join('')}</div>
      <div class="grid g2 mt2">
        <div class="card"><h3>ما يحصل عليه الشريك</h3>${(ct.b2bBenefits || []).map(x => `<div class="small row" style="align-items:flex-start;margin:6px 0">${ic('check', 16, 'okc')}<span>${esc(x)}</span></div>`).join('')}</div>
        <div class="card" style="background:var(--ink);color:#E2E8F0;border:none"><h3 style="color:#fff">أرقام المنصة الآن (من قاعدة البيانات)</h3>
          <div class="grid g2 mt">${[['منتجات الشركاء', v.equipment.filter(e => e.brandId).length], ['وحدات في الأسطول', v.stats.units], ['ظهور الحملات', nf(cs.impressions)], ['نسبة النقر', ctr], ['حجوزات من الحملات', nf(cs.bookings)], ['عملاء شراء محتملون', nf(v.stats.leads)]].map(([k, val]) => `<div><div style="font-size:28px;font-weight:900;color:var(--brand2)" class="num">${val}</div><div class="small">${k}</div></div>`).join('')}</div></div></div>
      <div class="card sh mt2" id="contact"><h2>اطلب شراكة أو حساب مؤسسة</h2>
        <form data-form="contact" class="grid g2" style="gap:0 16px">
          <label class="f"><span>أنا</span><select class="in" name="kind"><option value="manufacturer">مُصنّع / موزّع معدات</option><option value="company">مؤسسة / مقاول</option><option value="other">آخر</option></select></label>
          <label class="f"><span>الاسم الكامل</span><input class="in" name="name" required maxlength="80"></label>
          <label class="f"><span>المؤسسة</span><input class="in" name="org" maxlength="100"></label>
          <label class="f"><span>الهاتف</span><input class="in" name="phone" required maxlength="20"></label>
          <label class="f" style="grid-column:1/-1"><span>رسالتك</span><textarea class="in" name="message" maxlength="600" placeholder="عدد المنتجات، الفئات، الولايات المستهدفة…"></textarea></label>
          <div><button class="btn pri lg">إرسال الطلب</button></div></form></div></div>`;
  }

  // ---------- PARTNER PORTAL ----------
  function partnerPortal() {
    const v = V(); if (!v.me) return needLogin('partner');
    if (v.me.role !== 'partner') return `<div class="wrap empty">هذه البوابة مخصصة للشركاء المُصنّعين.</div>`;
    const s = v.partnerStats, b = v.brand;
    const ctr = s.impressions ? (s.clicks / s.impressions * 100).toFixed(1) : 0;
    return `<div class="wrap" style="padding-top:24px">
      <div class="card" style="background:linear-gradient(110deg,${b.color},#0E1726);color:#fff;border:none"><div class="row between wrap-r"><div><span class="badge" style="background:rgba(255,255,255,.2);color:#fff">بوابة الشريك • ${{ gold: 'شريك ذهبي', silver: 'شريك فضي', platinum: 'بلاتيني', prospect: 'قيد التفاوض' }[b.tier]}</span><div class="pbrand">${brandMark(b, 40)}</div><div style="opacity:.8">${esc(b.tagline)} • نموذج: ${{ consignment: 'إيداع واقتسام', sponsored: 'ظهور مموّل', trial: 'جرّب واشترِ' }[b.model] || b.model} • عمولة ${b.commission}%</div></div><button class="btn" data-act="print" style="color:var(--ink)">🖨 طباعة التقرير</button></div></div>
      <div class="grid g4 mt">
        ${[['كراءات منتجاتك', nf(s.rentals)], ['أيام استعمال فعلي', nf(s.rentalDays)], ['مداخيل الكراء', money(s.revenue)], ['حصتك المقدّرة', money(s.revenue * b.commission / 100)], ['زبائن فريدون', nf(s.uniqueCustomers) + ` <small class="muted">(${s.companies} مؤسسات)</small>`], ['مشاهدات المنتجات', nf(s.views)], ['ظهور / نقرات الحملات', '<span class="num">' + nf(s.impressions) + ' / ' + nf(s.clicks) + '</span>' + ` <small class="muted">CTR ${ctr}%</small>`], ['عملاء شراء محتملون', nf(s.leads) + ` <small style="color:var(--green)">${s.leadsWon} بيع = ${money(s.salesFromLeads)}</small>`]]
          .map(([k, val]) => `<div class="kpi"><span>${k}</span><b>${val}</b></div>`).join('')}</div>
      <div class="grid g2 mt"><div class="card"><h3>أداء المنتجات</h3><div class="tbl"><table class="t"><tr><th>المنتج</th><th>كراءات</th><th>أيام</th><th>مداخيل</th><th>تقييم</th><th>Leads</th></tr>
        ${s.byEquipment.map(e => `<tr><td>${ic(e.icon)} ${esc(e.name)}</td><td>${e.rentals}</td><td>${e.days}</td><td>${money(e.revenue)}</td><td>${e.reviews ? '⭐ ' + e.rating : '—'}</td><td>${e.leads}</td></tr>`).join('')}</table></div></div>
        <div class="card"><h3>الطلب حسب البلدية</h3>${hbars(Object.entries(s.byCommune).map(([k, n]) => ({ name: comAr(k), n })).sort((a, c) => c.n - a.n), 'n', null, b.color)}</div></div>
      <div class="card mt"><h3>العملاء المحتملون للشراء (بموافقتهم)</h3><div class="tbl"><table class="t"><tr><th>التاريخ</th><th>الاسم</th><th>الهاتف</th><th>البلدية</th><th>المنتج</th><th>ملاحظة</th><th>الحالة</th></tr>
        ${v.leads.map(l => `<tr><td>${dshort(l.at.slice(0, 10))}</td><td>${esc(l.name)}</td><td class="num">${esc(l.phone)}</td><td>${comAr(l.commune)}</td><td>${esc(eqById(l.equipmentId).name)}</td><td class="small">${esc(l.note || '')}</td><td><select class="in" style="padding:4px 8px" data-live="lead" data-id="${l.id}">${[['new', 'جديد'], ['contacted', 'تم الاتصال'], ['won', 'تم البيع'], ['lost', 'لم يتم']].map(([k, n]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td colspan="7" class="empty">لا يوجد بعد</td></tr>'}</table></div></div>
      <div class="grid g2 mt"><div class="card"><h3>حملاتك</h3>${s.campaigns.map(c => `<div class="row between" style="border-bottom:1px solid #F1F5F9;padding:8px 0"><div><b>${esc(c.name)}</b><div class="tiny muted">${dshort(c.start)} ← ${dshort(c.end)} • ميزانية ${money(c.budget)}</div></div><div class="small num">${nf(c.impressions)} 👁 • ${nf(c.clicks)} 🖱 • ${c.bookings} ✔</div><span class="badge ${c.status === 'active' ? 'g' : 'y'}">${{ active: 'نشطة', review: 'قيد المراجعة', paused: 'متوقفة', rejected: 'مرفوضة' }[c.status]}</span></div>`).join('') || '<div class="muted">لا توجد حملات</div>'}</div>
        <div class="card"><h3>اطلب حملة جديدة</h3><form data-form="partnerCampaign">
          <label class="f"><span>اسم الحملة</span><input class="in" name="name" required></label><label class="f"><span>الرسالة للحرفيين</span><input class="in" name="headline" required></label>
          <div class="grid g3" style="gap:8px"><label class="f"><span>النوع</span><select class="in" name="type"><option value="trial">جرّب واشترِ</option><option value="featured">ظهور مميز</option><option value="banner">لافتة</option><option value="sms">SMS</option></select></label><label class="f"><span>البداية</span><input class="in" type="date" name="start" value="${today()}"></label><label class="f"><span>الميزانية (دج)</span><input class="in" type="number" name="budget" value="50000"></label></div>
          <button class="btn pri">إرسال للمراجعة</button></form></div></div></div>`;
  }

  // ================= ADMIN =================
  const ADMIN_NAV = [
    ['h', 'التشغيل'], ['', '📊', 'لوحة القيادة'], ['bookings', '📋', 'الحجوزات', a => a.kpis.pending], ['delivery', '🚚', 'التوصيل والفرز', a => a.kpis.toDeliver], ['gps', '📡', 'تتبع GPS', a => a.kpis.openIncidents],
    ['h', 'الأصول والزبائن'], ['inventory', '🧰', 'المخزون والوحدات'], ['clients', '👥', 'الزبائن', a => a.kpis.kycPending], ['protection', '🛡️', 'مركز الحماية', a => a.kpis.overdue],
    ['h', 'النمو'], ['partners', '🤝', 'الشركاء المُصنّعون', a => (a.contacts || []).filter(c => c.status === 'new').length + a.campaigns.filter(c => c.status === 'review').length], ['marketing', '📣', 'التسويق'], ['reports', '📈', 'التقارير'], ['expansion', '🗺️', 'التوسع الوطني'],
    ['h', 'النظام'], ['content', '📄', 'محتوى الموقع'], ['accounts', '👥', 'الحسابات'], ['audit', '🧾', 'سجل العمليات'], ['settings', '⚙️', 'الإعدادات']
  ];
  function adminPage(r) {
    const v = V(); if (!v.me) return needLogin('admin');
    if (v.me.role !== 'admin') return '<div class="wrap empty">غير مسموح</div>';
    const a = v.admin, sec = r.parts[1] || '';
    const fn = { '': aDash, bookings: aBookings, delivery: aDelivery, gps: aGps, inventory: aInventory, clients: aClients, protection: aProtection, partners: aPartners, marketing: aMarketing, reports: aReports, expansion: aExpansion, audit: aAudit, settings: aSettings, content: aContent, accounts: aAccounts }[sec] || aDash;
    return `<div class="admin"><aside class="side">${ADMIN_NAV.map(n => n[0] === 'h' ? `<h6>${n[1]}</h6>` : `<a href="#/admin/${n[0]}" class="${sec === n[0] ? 'on' : ''}"><span>${n[1]}</span>${n[2]}${n[3] && n[3](a) ? `<span class="cnt">${n[3](a)}</span>` : ''}</a>`).join('')}</aside>
      <main class="main-a">${fn(a, r)}</main></div>`;
  }
  const kpi = (label, val, sub, alert) => `<div class="kpi ${alert ? 'alert' : ''}"><span>${label}</span><b>${val}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</div>`;
  const ttl = (t, sub, right) => `<div class="row between wrap-r mb"><div><h1 style="margin:0;font-size:26px">${t}</h1>${sub ? `<div class="muted small">${sub}</div>` : ''}</div><div class="row wrap-r">${right || ''}</div></div>`;
  function bookingRow(b) {
    const e = eqById(b.equipmentId), u = userById(b.userId);
    return `<tr data-act="bookingAdmin" data-id="${b.id}" style="cursor:pointer"><td class="num b">${b.code}</td><td>${esc(u.name)}<br>${tierBadge(u.trustScore)}</td><td>${ic(e.icon)} ${esc(e.name)}</td><td>${dshort(b.start)} ← ${dshort(b.end)}<div class="tiny muted">${b.days} أيام</div></td><td>${b.deliveryMode === 'delivery' ? '🚚 ' + comAr(b.commune) : '🏪 وكالة'}</td><td>${money(b.total)}</td><td>${money(b.deposit)}<div class="tiny muted">${{ pending: 'لم يُحصّل', held: 'محجوز', released: 'مُسترجع', partial: 'جزئي', withheld: 'مُصادَر' }[b.payment.depositStatus] || ''}</div></td><td>${stBadge(b)} ${flagsH(b)}</td></tr>`;
  }
  const bookingTable = list => `<div class="tbl"><table class="t"><tr><th>الكود</th><th>الزبون</th><th>المعدة</th><th>الفترة</th><th>التوصيل</th><th>المبلغ</th><th>الضمان</th><th>الحالة</th></tr>${list.map(bookingRow).join('') || '<tr><td colspan="8" class="empty">لا توجد حجوزات</td></tr>'}</table></div>`;

  function aDash(a) {
    const k = a.kpis, t = today();
    const overdue = a.bookings.filter(isOverdue), dueToday = a.bookings.filter(b => b.status === 'active' && b.end === t);
    return ttl('لوحة القيادة', 'ولاية باتنة • ' + dshort(t), `<a class="btn" href="#/admin/reports">التقارير</a><a class="btn pri" href="#/admin/bookings">إدارة الحجوزات</a>`) +
      `<div class="grid g4">${kpi('مداخيل الشهر', money(k.revenueMonth), k.bookingsMonth + ' حجز هذا الشهر')}${kpi('كراءات جارية', k.active, 'استغلال الأسطول ' + k.utilization + '%')}${kpi('حجوزات متأخرة', k.overdue, 'تتطلب تصعيداً', k.overdue > 0)}${kpi('ضمانات محجوزة', money(k.depositsHeld), 'سيولة مؤمَّنة')}
        ${kpi('إرجاع في الوقت', a.bookings.some(b => b.returnInfo) ? k.returnRate + '%' : '—', 'مؤشر الحماية')}${kpi('متوسط التقييم', k.avgRating ? '⭐ ' + k.avgRating : '—', 'رضا الزبائن')}${kpi('زبائن', k.clients, k.companies + ' مؤسسات')}${kpi('عملاء شراء للشركاء', k.leads, 'Lead generation')}</div>
      <div class="grid g2 mt" style="grid-template-columns:1.6fr 1fr"><div class="card"><div class="row between"><h3 style="margin:0">مداخيل آخر 30 يوماً</h3><b>${money(k.series.reduce((s, d) => s + d.revenue, 0))}</b></div>${barChart(k.series, 'revenue')}</div>
        <div class="card"><h3>⚡ يتطلب انتباهك</h3>
          ${overdue.map(b => `<div class="row between small" style="padding:6px 0;border-bottom:1px solid #F1F5F9"><span>🔴 ${esc(eqById(b.equipmentId).name)} — ${esc(userById(b.userId).name)}</span><button class="btn sm bad" data-act="bookingAdmin" data-id="${b.id}">متأخر ${C.diffDays(b.end, t)} ي</button></div>`).join('')}
          ${dueToday.map(b => `<div class="small" style="padding:6px 0;border-bottom:1px solid #F1F5F9">🟡 إرجاع اليوم: ${esc(eqById(b.equipmentId).name)} (${comAr(b.commune)})</div>`).join('')}
          ${k.pending ? `<div class="small" style="padding:6px 0;border-bottom:1px solid #F1F5F9">🟠 ${k.pending} حجوزات تنتظر المراجعة <a class="b" href="#/admin/bookings">راجع</a></div>` : ''}
          ${k.kycPending ? `<div class="small" style="padding:6px 0;border-bottom:1px solid #F1F5F9">🪪 ${k.kycPending} طلبات توثيق هوية <a class="b" href="#/admin/clients">راجع</a></div>` : ''}
          ${a.incidents.filter(i => i.status === 'open').map(i => `<div class="small" style="padding:6px 0;border-bottom:1px solid #F1F5F9">🚨 ${esc(i.note)} <a class="b" href="#/admin/gps">GPS</a></div>`).join('')}
          ${k.toDeliver ? `<div class="small" style="padding:6px 0">🚚 ${k.toDeliver} عمليات توصيل/تحضير <a class="b" href="#/admin/delivery">لوحة التوصيل</a></div>` : ''}</div></div>
      <div class="grid g2 mt"><div class="card"><h3>المداخيل حسب الفئة</h3>${hbars(k.byCat.slice(0, 6), 'revenue', money)}</div><div class="card"><h3>الطلب حسب البلدية</h3>${hbars(k.byCommune.slice(0, 6), 'count', n => n + ' حجز', 'var(--teal)')}</div></div>
      <h3 class="mt2">آخر الحجوزات</h3>${bookingTable(a.bookings.slice().sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 8))}`;
  }

  function aBookings(a) {
    const f = S.adminFilter;
    const groups = { all: ['الكل', () => true], pending: ['قيد المراجعة', b => b.status === 'pending'], confirmed: ['مؤكد', b => b.status === 'confirmed'], transit: ['توصيل', b => ['out_for_delivery', 'ready'].includes(b.status)], active: ['جارية', b => b.status === 'active' && !isOverdue(b)], overdue: ['متأخرة', isOverdue], done: ['منتهية', b => ['returned', 'closed'].includes(b.status)], cancelled: ['ملغاة', b => ['cancelled', 'rejected'].includes(b.status)] };
    const list = a.bookings.filter(groups[f][1]).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    return ttl('الحجوزات', a.bookings.length + ' حجز إجمالاً', `<button class="btn" data-act="exportCsv">⬇ تصدير CSV</button>`) +
      `<div class="tabs">${Object.entries(groups).map(([k, [n, fn]]) => `<a data-act="aFilter" data-id="${k}" class="${f === k ? 'on' : ''}">${n} <span class="badge">${a.bookings.filter(fn).length}</span></a>`).join('')}</div>${bookingTable(list)}`;
  }

  function bookingAdminModal(id) {
    const a = V().admin, b = a.bookings.find(x => x.id === id); if (!b) return;
    if (S.phFor !== id) { S.ph = {}; S.phFor = id; }
    const e = eqById(b.equipmentId), u = userById(b.userId), unit = a.units.find(x => x.id === b.unitId) || {};
    const q = b.quote || {};
    let actions = '';
    if (b.status === 'pending') actions = `<button class="btn ok" data-act="aConfirm" data-id="${b.id}">✔ تأكيد الحجز</button><button class="btn bad" data-act="aReject" data-id="${b.id}">رفض</button>`;
    if (b.status === 'confirmed') actions = `${b.deliveryMode === 'delivery' ? `<select class="in" id="drvSel" style="width:auto">${a.drivers.map(d => `<option value="${d.id}" ${b.driver === d.id ? 'selected' : ''}>${esc(d.name)} — ${esc(d.zone)}</option>`).join('')}</select><button class="btn" data-act="aAssign" data-id="${b.id}">إسناد</button>` : ''}<button class="btn dark" data-act="aDispatch" data-id="${b.id}">${b.deliveryMode === 'delivery' ? '🚚 إرسال للتوصيل' : '📦 جاهز للاستلام'}</button><button class="btn bad" data-act="aReject" data-id="${b.id}">إلغاء</button>`;
    if (['out_for_delivery', 'ready'].includes(b.status)) actions = `<form data-form="handover" data-id="${b.id}" class="sect" style="width:100%"><h4>🔐 محضر التسليم</h4>
      <div class="grid g2" style="gap:8px"><label class="f"><span>كود الاستلام من الزبون</span><input class="in num" name="otp" required maxlength="4" placeholder="••••" style="font-size:20px;letter-spacing:6px"></label><div class="small muted">الكود لدى الزبون فقط (للعرض التجريبي: <b class="num">${b.handoverOtp}</b>)</div></div>
      ${[['serial', 'مطابقة الرقم التسلسلي ' + (unit.serial || '')], ['accessories', 'الملحقات كاملة: ' + (e.accessories || '—')], ['working', 'تجربة التشغيل أمام الزبون'], ['idChecked', 'التحقق من بطاقة التعريف الأصلية']].map(([k, t]) => `<label class="check"><input type="checkbox" name="${k}"> ${esc(t)}</label>`).join('')}
      <div id="pp_handover">${photoPicker('handover', 'صور المعدة عند التسليم (دليل حالتها)', 2)}</div>
      <label class="check"><input type="checkbox" name="depositCollected"> تم تحصيل الضمان ${nf(b.deposit)} دج ${b.payment.method === 'cash' ? '+ مبلغ الكراء ' + nf(b.total) + ' دج' : ''}</label>
      <button class="btn ok">✔ تأكيد التسليم</button></form>`;
    if (b.status === 'active') {
      const late = Math.max(0, C.diffDays(b.end, today()));
      actions = `<form data-form="returnForm" data-id="${b.id}" class="sect" style="width:100%"><h4>📥 استرجاع المعدة وفحصها</h4>
        <div class="grid g3" style="gap:8px"><label class="f"><span>تاريخ الإرجاع</span><input class="in" type="date" name="date" value="${today()}"></label><label class="f"><span>الحالة (1-5)</span><select class="in" name="condition">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)} ${n}</option>`).join('')}</select></label><label class="f"><span>رسوم الضرر (دج)</span><input class="in" type="number" name="damageFee" value="0" min="0"></label></div>
        <label class="f"><span>ملاحظات الفحص</span><input class="in" name="notes"></label>
        <div id="pp_return">${photoPicker('return', 'صور المعدة عند الإرجاع (إجبارية إذا وُجد ضرر)', 0)}</div>
        <div class="small">${late ? `<b style="color:var(--red)">تأخير ${late} يوم ⇒ غرامة ${money(late * e.dailyPrice * V().settings.lateMultiplier)}</b>` : '✔ في الوقت'} • الضمان المحجوز ${money(b.deposit)}</div>
        <button class="btn ok mt">✔ تأكيد الإرجاع وتسوية الضمان</button></form>${late ? `<button class="btn bad" data-act="aEscalate" data-id="${b.id}">⚠ تصعيد (المرحلة ${(b.escalation || 0) + 1})</button>` : ''}`;
    }
    if (b.status === 'returned') actions = `<button class="btn dark" data-act="aClose" data-id="${b.id}">إغلاق الملف</button>`;
    modal(`<div class="row between wrap-r"><div><h2 style="margin:0">حجز <span class="num">${b.code}</span></h2><div class="muted small">أنشئ ${dtime(b.createdAt)}</div></div><div>${stBadge(b)} ${flagsH(b)}</div></div>
      <div class="grid g3 mt"><div class="card"><div class="tiny muted b">الزبون</div><b>${esc(u.name)}</b><div class="small num">${esc(u.phone || '')}</div>${tierBadge(u.trustScore)} <span class="badge ${u.kyc && u.kyc.status === 'verified' ? 'g' : 'y'}">KYC: ${u.kyc ? u.kyc.status : '—'}</span>${u.accountType === 'company' ? '<div class="tiny mt">🏢 ' + esc(u.company) + '</div>' : ''}</div>
        <div class="card"><div class="tiny muted b">المعدة</div><b>${ic(e.icon)} ${esc(e.name)}</b><div class="small num">${esc(unit.serial || '')}</div>${unit.gps ? `<span class="badge d">📡 ${unit.gps.trackerId}</span>` : ''}</div>
        <div class="card"><div class="tiny muted b">التوصيل</div><b>${b.deliveryMode === 'delivery' ? '🚚 ' + comAr(b.commune) : '🏪 استلام من الوكالة'}</b><div class="small">${esc(b.address || '')}</div><div class="small">السائق: ${b.driver ? esc((a.drivers.find(d => d.id === b.driver) || {}).name) : '—'}</div></div></div>
      <div class="grid g2 mt"><div class="card"><div class="tiny muted b">المالية</div>
        <div class="qline"><span>${nf(q.rate)} × ${b.days}</span><span>${money(q.base)}</span></div>${q.durationDiscount ? `<div class="qline"><span>خصم المدة</span><span>-${money(q.durationDiscount)}</span></div>` : ''}${q.promoDiscount ? `<div class="qline"><span>كود ${esc(q.promoCode)}</span><span>-${money(q.promoDiscount)}</span></div>` : ''}${q.deliveryFee ? `<div class="qline"><span>توصيل</span><span>${money(q.deliveryFee)}</span></div>` : ''}
        <div class="qline tot"><span>المجموع</span><span>${money(b.total)}</span></div><div class="qline small"><span>${PAY[b.payment.method][0]} ${PAY[b.payment.method][1]}</span><span>${b.payment.status === 'paid' ? '<span class="badge g">مدفوع</span>' : '<span class="badge y">عند الاستلام</span>'}</span></div>
        <div class="qline small"><span>الضمان</span><span>${money(b.deposit)}</span></div>
        ${b.returnInfo ? `<div class="qline small"><span>غرامة/ضرر</span><span>${money(b.returnInfo.lateFee + b.returnInfo.damageFee)}</span></div><div class="qline small"><span>مُسترجع للزبون</span><span>${money(b.returnInfo.refunded)}</span></div>${b.returnInfo.extraDue ? `<div class="qline small" style="color:var(--red)"><span>مستحق إضافي</span><span>${money(b.returnInfo.extraDue)}</span></div>` : ''}` : ''}</div>
        <div class="card"><div class="tiny muted b">العقد والمسار</div><div class="small">✍️ موقّع: <b>${esc(b.contract.signedName)}</b> • ${dtime(b.contract.at)} • ${b.contract.version}</div>${b.guarantor ? `<div class="small">👥 الكفيل: ${esc(b.guarantor.name)} <span class="num">${esc(b.guarantor.phone)}</span></div>` : ''}
        <div class="timeline mt">${b.timeline.map(x => `<div><b>${STATUS[x.status] ? STATUS[x.status][0] : x.status}</b> — ${esc(x.note)} <div class="tiny muted">${dtime(x.at)} ${x.by ? '• ' + esc(x.by) : ''}</div></div>`).join('')}</div></div></div>
      ${(b.handover && b.handover.photos) || (b.returnInfo && b.returnInfo.photos && b.returnInfo.photos.length) ? `<div class="card mt">${photoStrip(b.handover && b.handover.photos, 'صور التسليم')}${photoStrip(b.returnInfo && b.returnInfo.photos, 'صور الإرجاع')}</div>` : ''}
      <div class="row wrap-r mt">${actions}</div>`, true);
  }

  function aDelivery(a) {
    const t = today(), tm = C.addDays(t, 1);
    const toPrep = a.bookings.filter(b => b.status === 'confirmed').sort((x, y) => x.start.localeCompare(y.start));
    const transit = a.bookings.filter(b => ['out_for_delivery', 'ready'].includes(b.status));
    const returns = a.bookings.filter(b => b.status === 'active' && b.end <= tm).sort((x, y) => x.end.localeCompare(y.end));
    const closed = a.bookings.filter(b => b.status === 'returned');
    const tk = b => { const e = eqById(b.equipmentId), u = userById(b.userId), d = a.drivers.find(x => x.id === b.driver); return `<div class="tk" data-act="bookingAdmin" data-id="${b.id}"><div class="row between"><b>${ic(e.icon)} ${esc(e.name)}</b>${b.start === t ? '<span class="badge r">اليوم</span>' : b.start === tm ? '<span class="badge y">غداً</span>' : ''}</div><div class="tiny muted">${esc(u.name)} • ${b.deliveryMode === 'delivery' ? '📍 ' + comAr(b.commune) : '🏪 وكالة'} • ${dshort(b.status === 'active' ? b.end : b.start)}</div><div class="tiny">${d ? '🚚 ' + esc(d.name) : b.deliveryMode === 'delivery' ? '<span style="color:var(--red)">⚠ بدون سائق</span>' : ''} ${isOverdue(b) ? '<span class="badge r">متأخر</span>' : ''}</div></div>`; };
    // sorting by zone / route (nearest neighbour from depot)
    const deliveries = a.bookings.filter(b => b.deliveryMode === 'delivery' && (['confirmed', 'out_for_delivery'].includes(b.status) && b.start <= tm || (b.status === 'active' && b.end <= tm)));
    const byDriver = a.drivers.map(d => {
      let pts = deliveries.filter(b => b.driver === d.id).map(b => ({ b, c: C.commune(b.commune) }));
      const route = []; let cur = C.COMMUNES[0], km = 0;
      while (pts.length) { pts.sort((x, y) => C.haversine(cur, x.c) - C.haversine(cur, y.c)); const n = pts.shift(); km += C.haversine(cur, n.c); route.push(n); cur = n.c; }
      km += C.haversine(cur, C.COMMUNES[0]);
      return { d, route, km: Math.round(km) };
    });
    const unassigned = deliveries.filter(b => !b.driver);
    return ttl('التوصيل والفرز', 'تحضير، توصيل، استرجاع — مع فرز المسارات حسب المنطقة', '<button class="btn" data-act="print">🖨 طباعة ورقة الطريق</button>') +
      `<div class="kanban"><div class="col"><h5>📦 للتحضير <span class="badge">${toPrep.length}</span></h5>${toPrep.map(tk).join('')}</div><div class="col"><h5>🚚 في الطريق / جاهز <span class="badge">${transit.length}</span></h5>${transit.map(tk).join('')}</div><div class="col"><h5>📥 للاسترجاع (اليوم/غداً) <span class="badge">${returns.length}</span></h5>${returns.map(tk).join('')}</div><div class="col"><h5>🔍 فحص بعد الإرجاع <span class="badge">${closed.length}</span></h5>${closed.map(tk).join('')}</div></div>
      <h2 class="mt2">🧭 الفرز حسب المسار (اليوم وغداً)</h2><p class="muted small">ترتيب تلقائي للمحطات انطلاقاً من مستودع باتنة (أقرب محطة أولاً) لتقليل الوقود والوقت.</p>
      ${unassigned.length ? `<div class="card mb" style="border-color:#FCA5A5"><b style="color:var(--red)">⚠ ${unassigned.length} عمليات بدون سائق:</b> ${unassigned.map(b => `<a class="badge r" data-act="bookingAdmin" data-id="${b.id}" style="cursor:pointer">${b.code} • ${comAr(b.commune)}</a>`).join(' ')}</div>` : ''}
      <div class="grid g3">${byDriver.map(({ d, route, km }) => `<div class="card"><div class="row between"><div><b>🚚 ${esc(d.name)}</b><div class="tiny muted">${esc(d.vehicle)} • <span class="num">${esc(d.phone)}</span></div></div><span class="badge b">${route.length} محطات • ${km} كم</span></div><div class="tiny muted">المنطقة: ${esc(d.zone)}</div>
        <div class="timeline mt"><div><b>🏭 المستودع — باتنة</b></div>${route.map(({ b, c }, i) => `<div><b>${i + 1}. ${comAr(c.id)}</b> — ${b.status === 'active' ? '📥 استرجاع' : '📦 توصيل'} ${ic(eqById(b.equipmentId).icon)} ${esc(eqById(b.equipmentId).name)}<div class="tiny muted">${esc(userById(b.userId).name)} • ${esc(b.address || '')} • ${b.deliverySlot === 'afternoon' ? 'مساءً' : 'صباحاً'}</div></div>`).join('')}<div><b>🏭 العودة للمستودع</b></div></div></div>`).join('')}</div>`;
  }

  // ---------- GPS ----------
  const MAPW = 800, MAPH = 600;
  const px = (lat, lng) => [((lng - 4.95) / 1.95) * MAPW, ((36.05 - lat) / 1.2) * MAPH];
  function aGps(a) {
    const tracked = a.units.filter(u => u.gps);
    S.after.push(startGps);
    const simBtn = `<button class="btn sm ${S.gpsSim ? 'bad' : ''}" data-act="gpsSim">${S.gpsSim ? 'إيقاف المحاكاة' : 'تشغيل المحاكاة'}</button>`;
    const poly = V().geofence.map(([la, ln]) => px(la, ln).join(',')).join(' ');
    return ttl('تتبع GPS والسياج الجغرافي', tracked.length + ' وحدة مزودة بجهاز تتبع • المواقع تُستقبل من الأجهزة عبر POST /api/gps (Teltonika / Concox) وتُخزَّن في قاعدة البيانات', simBtn) +
      `<div class="grid" style="grid-template-columns:1.5fr 1fr;gap:16px"><div class="map"><svg viewBox="0 0 ${MAPW} ${MAPH}" id="gpsMap">
        <polygon points="${poly}" fill="#FFFFFF88" stroke="#0F766E" stroke-width="2.5" stroke-dasharray="8 6"/>
        <text x="${MAPW - 20}" y="30" font-size="16" font-weight="800" fill="#0F766E">حدود ولاية باتنة (السياج الجغرافي)</text>
        ${V().communes.map(c => { const [x, y] = px(c.lat, c.lng); return `<circle cx="${x}" cy="${y}" r="3.5" fill="#64748B"/><text x="${x + 6}" y="${y - 6}" font-size="12" fill="#475569" font-weight="600">${c.ar}</text>`; }).join('')}
        <g id="gpsDots"></g></svg></div>
        <div class="card" style="padding:0;max-height:620px;overflow:auto" id="gpsList"></div></div>
      <h3 class="mt2">الحوادث والإنذارات</h3><div class="tbl"><table class="t"><tr><th>الوقت</th><th>النوع</th><th>الوصف</th><th>الحالة</th><th></th></tr>${a.incidents.map(i => `<tr><td>${dtime(i.at)}</td><td><span class="badge r">${{ geofence: 'خروج من النطاق', overdue: 'تأخير', theft: 'سرقة' }[i.type] || i.type}</span></td><td>${esc(i.note)}</td><td>${i.status === 'open' ? '<span class="badge y">مفتوح</span>' : '<span class="badge g">محلول</span>'}</td><td>${i.status === 'open' ? `<button class="btn sm" data-act="resolveInc" data-id="${i.id}">تمّ الحل</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">لا توجد حوادث</td></tr>'}</table></div>`;
  }
  function drawGps() {
    const a = V().admin, g = document.getElementById('gpsDots'), list = document.getElementById('gpsList'); if (!g || !a) return;
    const tracked = a.units.filter(u => u.gps);
    g.innerHTML = tracked.map(u => {
      const [x, y] = px(u.gps.lat, u.gps.lng); const b = a.bookings.find(k => k.unitId === u.id && k.status === 'active');
      const col = !u.gps.inFence ? '#DC2626' : b ? '#F5A400' : '#16A34A';
      return `${!u.gps.inFence ? `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#DC2626" stroke-width="2" class="pulse"/>` : ''}<circle cx="${x}" cy="${y}" r="8" fill="${col}" stroke="#fff" stroke-width="2.5"><title>${u.serial}</title></circle><text x="${x}" y="${y + 22}" font-size="11" text-anchor="middle" font-weight="800" fill="${col}">${u.serial.slice(-7)}</text>`;
    }).join('');
    list.innerHTML = TR(DEEMOJI(tracked.map(u => {
      const e = eqById(u.equipmentId), b = a.bookings.find(k => k.unitId === u.id && k.status === 'active'), gp = u.gps;
      return `<div class="notif" style="${!gp.inFence ? 'background:#FEF2F2' : ''}"><div class="row between"><b>${ic(e.icon)} ${esc(e.name)}</b>${!gp.inFence ? '<span class="badge r">🚨 خارج الولاية</span>' : b ? '<span class="badge y">مُستأجرة</span>' : '<span class="badge g">في المستودع</span>'}</div>
        <div class="tiny muted num">${u.serial} • ${gp.trackerId} • ${gp.lat.toFixed(4)}, ${gp.lng.toFixed(4)}</div>
        <div class="row tiny" style="gap:12px">🔋 ${Math.round(gp.battery)}% • 🚀 ${gp.speed || 0} كم/س • ⏱ ${gp.engineHours || 0} ساعة تشغيل ${b ? '• 👤 ' + esc(userById(b.userId).name) : ''}</div></div>`;
    }).join('') || '<div class="empty">لا توجد وحدات مزودة بجهاز تتبع. فعّل GPS من «المخزون والوحدات».</div>'));
  }
  function startGps() {
    drawGps(); clearInterval(S.gpsTimer);
    S.gpsTimer = setInterval(async () => {
      if (!document.getElementById('gpsMap')) { clearInterval(S.gpsTimer); return; }
      if (!S.gpsSim) return;
      try { const r = await API.call('gpsTick', {}); S.view = r.view; drawGps(); if (r.result && r.result.length) { toast('🚨 إنذار: ' + r.result.join(', ') + ' خرجت من ولاية باتنة!', 'err'); render(); } } catch (e) { }
    }, 5000);
  }

  // ---------- inventory ----------
  function aInventory(a) {
    const v = V();
    return ttl('المخزون والوحدات', v.equipment.length + ' نوع • ' + a.units.length + ' وحدة مرقّمة', '<button class="btn pri" data-act="eqEdit">+ إضافة معدة</button>') +
      `<div class="tbl"><table class="t"><tr><th>المعدة</th><th>الفئة</th><th>العلامة</th><th>سعر/يوم</th><th>الضمان</th><th>الوحدات</th><th>متاح</th><th>مؤجر</th><th>صيانة</th><th>تقييم</th><th>مشاهدات</th><th></th></tr>
      ${v.equipment.map(e => { const us = a.units.filter(u => u.equipmentId === e.id); const br = e.brandId && brandById(e.brandId); return `<tr><td>${ic(e.icon)} <b>${esc(e.name)}</b>${e.heavy ? ' <span class="badge d">GPS</span>' : ''}</td><td class="small">${catById(e.categoryId).name}</td><td>${br ? `<span class="badge" style="background:${br.color};color:#fff">${esc(br.name)}</span>` : '<span class="muted small">EQUIPGO</span>'}</td><td>${money(e.dailyPrice)}</td><td>${money(e.deposit)}</td><td>${us.length}</td><td style="color:var(--green)" class="b">${us.filter(u => u.status === 'available').length}</td><td>${us.filter(u => ['rented', 'reserved'].includes(u.status)).length}</td><td style="color:#B45309">${us.filter(u => u.status === 'maintenance').length}</td><td>${e.reviewsCount ? '⭐ ' + e.rating : '—'}</td><td>${nf(e.views)}</td><td><button class="btn sm" data-act="units" data-id="${e.id}">الوحدات</button> <button class="btn sm" data-act="eqEdit" data-id="${e.id}">تعديل</button></td></tr>`; }).join('')}</table></div>`;
  }
  function unitsModal(id) {
    const a = V().admin, e = eqById(id), us = a.units.filter(u => u.equipmentId === id);
    const ST = { available: ['متاحة', 'g'], rented: ['مؤجرة', 't'], reserved: ['محجوزة', 'b'], maintenance: ['صيانة', 'y'], retired: ['خارج الخدمة', 'r'] };
    modal(`<h2>${ic(e.icon)} ${esc(e.name)} — الوحدات</h2><div class="tbl"><table class="t"><tr><th>الرقم التسلسلي</th><th>الحالة</th><th>الوضع الفني</th><th>عدد الكراءات</th><th>GPS</th><th></th></tr>
      ${us.map(u => `<tr><td class="num b">${u.serial}</td><td><span class="badge ${ST[u.status][1]}">${ST[u.status][0]}</span></td><td>${'★'.repeat(u.condition || 0)}</td><td>${u.rentals || 0}</td><td>${u.gps ? `<span class="badge d">${u.gps.trackerId}</span>` : `<button class="btn sm" data-act="unitSet" data-id="${u.id}" data-gps="1">+ تركيب GPS</button>`}</td>
      <td>${u.status === 'available' ? `<button class="btn sm" data-act="unitSet" data-id="${u.id}" data-st="maintenance">🔧 صيانة</button>` : u.status === 'maintenance' ? `<button class="btn sm ok" data-act="unitSet" data-id="${u.id}" data-st="available">✔ جاهزة</button>` : ''}</td></tr>`).join('')}</table></div>
      <button class="btn mt" data-act="addUnit" data-id="${id}">+ إضافة وحدة جديدة</button>`, true);
  }
  function eqEditModal(id) {
    const v = RAW(), e = id ? RAW().equipment.find(x => x.id === id) : { name: '', nameFr: '', ref: '', categoryId: 'drill', dailyPrice: 1000, deposit: 8000, icon: '', specs: '', description: '', accessories: '', images: [] };
    S.editImages = (e.images || []).slice();
    modal(`<h2>${id ? 'تعديل منتج' : 'إضافة منتج جديد'}</h2><form data-form="eqSave" data-id="${id || ''}">
      <div class="sect"><h4>${ic('image')} صور المنتج (تُخزَّن في قاعدة البيانات)</h4>
        <div class="imgs" id="imgList">${imgListHtml()}</div>
        ${API.canUpload() ? `<label class="btn mt">${ic('plus')} رفع صور (JPEG / PNG / WebP)<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-upload="eq" hidden></label><div class="tiny muted mt">استعمل الصور الرسمية من ملف الوسائط (Media kit) الذي يرسله الشريك. أول صورة هي الصورة الرئيسية.</div>` : '<div class="small muted">رفع الصور متاح لمالك المنصة ومحرّريها.</div>'}</div>
      <div class="grid g2" style="gap:0 12px"><label class="f"><span>الاسم بالعربية</span><input class="in" name="name" required value="${esc(e.name)}"></label><label class="f"><span>الاسم التجاري (بالفرنسية)</span><input class="in" name="nameFr" value="${esc(e.nameFr)}"></label>
      <label class="f"><span>مرجع المُصنّع</span><input class="in num" name="ref" value="${esc(e.ref || '')}" placeholder="TH110286"></label>
      <label class="f"><span>الفئة</span><select class="in" name="categoryId">${v.categories.map(c => `<option value="${c.id}" ${e.categoryId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
      <label class="f"><span>العلامة / الشريك</span><select class="in" name="brandId"><option value="">أسطول EQUIPGO</option>${V().admin.brands.map(b => `<option value="${b.id}" ${e.brandId === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
      <label class="f"><span>الأيقونة البديلة (عند غياب الصورة)</span><select class="in" name="icon"><option value="">حسب الفئة</option>${['drill', 'sds', 'breaker', 'grinder', 'saw', 'sander', 'router', 'laser', 'measure', 'impact', 'mixer', 'plate', 'tile', 'welder', 'generator', 'compressor', 'washer', 'scaffold', 'ladder', 'wrench', 'loader'].map(k => `<option value="${k}" ${e.icon === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="f"><span>السعر اليومي (دج)</span><input class="in" type="number" name="dailyPrice" value="${e.dailyPrice}" required></label><label class="f"><span>مبلغ الضمان (دج)</span><input class="in" type="number" name="deposit" value="${e.deposit}" required></label>
      <label class="f"><span>سعر البيع لدى الشريك (اختياري)</span><input class="in" type="number" name="salePrice" value="${e.salePrice || ''}"></label></div>
      <label class="f"><span>المواصفات</span><input class="in" name="specs" value="${esc(e.specs)}"></label><label class="f"><span>الملحقات</span><input class="in" name="accessories" value="${esc(e.accessories)}"></label><label class="f"><span>الوصف</span><textarea class="in" name="description">${esc(e.description)}</textarea></label>
      <div class="row wrap-r"><label class="check"><input type="checkbox" name="heavy" ${e.heavy ? 'checked' : ''}> معدة ثقيلة (GPS + كفيل)</label><label class="check"><input type="checkbox" name="featured" ${e.featured ? 'checked' : ''}> مميزة في الرئيسية</label>${!id ? '<label class="f" style="margin:0"><span>عدد الوحدات</span><input class="in" type="number" name="addUnits" value="2" min="0" max="50" style="width:90px"></label>' : ''}</div>
      <div class="row mt"><button class="btn pri">حفظ في قاعدة البيانات</button>${id ? `<button type="button" class="btn bad" data-act="eqDelete" data-id="${id}">حذف</button>` : ''}</div></form>`, true);
  }
  function imgListHtml() {
    return S.editImages.map((id, i) => `<div class="imgbox"><img src="${esc(mediaUrl(id))}" alt=""><button type="button" class="btn sm bad" data-act="rmImg" data-i="${i}">×</button>${i === 0 ? '<span class="badge g">رئيسية</span>' : `<button type="button" class="btn sm" data-act="mainImg" data-i="${i}">رئيسية</button>`}</div>`).join('') || '<div class="small muted">لا توجد صور بعد.</div>';
  }

  // ---------- clients ----------
  function aClients(a) {
    const cl = a.users.filter(u => u.role === 'client').sort((x, y) => ((y.kyc && y.kyc.status === 'submitted') - (x.kyc && x.kyc.status === 'submitted')) || y.trustScore - x.trustScore);
    const KY = { none: ['غير موثق', ''], submitted: ['بانتظار المراجعة', 'y'], verified: ['موثّق', 'g'], rejected: ['مرفوض', 'r'] };
    return ttl('الزبائن ونظام التنقيط', cl.length + ' زبون • ' + cl.filter(u => u.accountType === 'company').length + ' مؤسسات') +
      `<div class="tbl"><table class="t"><tr><th>الزبون</th><th>النوع</th><th>البلدية</th><th>الهوية</th><th>درجة الثقة</th><th>حجوزات</th><th>إنفاق</th><th>نقاط</th><th></th></tr>
      ${cl.map(u => { const bs = a.bookings.filter(b => b.userId === u.id && !['cancelled', 'rejected'].includes(b.status)); const k = KY[(u.kyc || {}).status || 'none']; return `<tr style="${u.blacklisted ? 'background:#FEF2F2' : ''}"><td><b>${esc(u.name)}</b>${u.blacklisted ? ' <span class="badge r">قائمة سوداء</span>' : ''}<div class="tiny muted num">${esc(u.email)} • ${esc(u.phone)}</div></td><td>${u.accountType === 'company' ? '🏢 ' + esc(u.company) : '👤 فرد'}</td><td>${comAr(u.commune)}</td><td><span class="badge ${k[1]}">${k[0]}</span></td>
      <td style="min-width:130px"><div class="row" style="gap:6px"><div class="bar grow"><i style="width:${u.trustScore}%;background:${u.trustScore >= 85 ? 'var(--brand)' : u.trustScore >= 65 ? 'var(--blue)' : u.trustScore >= 40 ? '#A16207' : 'var(--red)'}"></i></div><b class="num">${u.trustScore}</b></div><span class="tiny muted">${C.tierOf(u.trustScore).ar}</span></td><td>${bs.length}</td><td>${money(bs.reduce((s, b) => s + b.total, 0))}</td><td class="num">${nf(u.points)}</td>
      <td style="white-space:nowrap">${u.kyc && u.kyc.status === 'submitted' ? `<button class="btn sm ok" data-act="kycOk" data-id="${u.id}">✔ توثيق</button><button class="btn sm bad" data-act="kycKo" data-id="${u.id}">✖</button>` : ''}<button class="btn sm" data-act="clientInfo" data-id="${u.id}">ملف</button></td></tr>`; }).join('')}</table></div>`;
  }
  function clientModal(id) {
    const a = V().admin, u = a.users.find(x => x.id === id), bs = a.bookings.filter(b => b.userId === id);
    modal(`<div class="row between"><div><h2 style="margin:0">${esc(u.name)}</h2><div class="muted small num">${esc(u.email)} • ${esc(u.phone)}</div></div>${tierBadge(u.trustScore)}</div>
      <div class="grid g3 mt">${kpi('الحجوزات', bs.length)}${kpi('إرجاع في الوقت', bs.filter(b => b.returnInfo && !b.returnInfo.lateDays).length + '/' + bs.filter(b => b.returnInfo).length)}${kpi('نقاط', nf(u.points))}</div>
      <div class="card mt"><h4>هوية KYC</h4><div class="small">الحالة: <b>${(u.kyc || {}).status}</b> • NIN: <span class="num">${esc((u.kyc || {}).nin || '—')}</span> ${(u.kyc || {}).rc ? '• RC: ' + esc(u.kyc.rc) : ''}</div>
        ${u.kyc && u.kyc.docs ? `<div class="grid g4 mt">${Object.entries({ idFront: 'البطاقة — الوجه', idBack: 'البطاقة — الظهر', selfie: 'صورة شخصية', proofAddress: 'إثبات السكن', rcDoc: 'السجل التجاري' }).filter(([k]) => u.kyc.docs[k]).map(([k, n]) => `<a class="kycdoc" href="${esc(mediaUrl(u.kyc.docs[k]))}" target="_blank" rel="noopener"><img src="${esc(mediaUrl(u.kyc.docs[k]))}" alt=""><span class="tiny b">${n}</span></a>`).join('')}</div>` : '<div class="small muted mt">لا توجد وثائق مرفوعة.</div>'}
        ${u.kyc && u.kyc.status === 'submitted' ? `<div class="row mt"><button class="btn ok sm" data-act="kycOk" data-id="${u.id}">✔ مطابقة — توثيق</button><button class="btn bad sm" data-act="kycKo" data-id="${u.id}">✖ رفض</button></div>` : ''}</div>
      <div class="card mt"><h4>سجل التنقيط</h4>${(u.trustHistory || []).map(h => `<div class="row between small"><span>${esc(h.reason)}</span><b class="num" style="color:${h.delta > 0 ? 'var(--green)' : 'var(--red)'}">${h.delta > 0 ? '+' : ''}${h.delta}</b></div>`).join('') || '<span class="muted small">—</span>'}
        <div class="row mt"><button class="btn sm" data-act="trust" data-id="${u.id}" data-d="5">+5</button><button class="btn sm" data-act="trust" data-id="${u.id}" data-d="-10">-10</button></div></div>
      <div class="row mt">${u.blacklisted ? `<button class="btn ok" data-act="blacklist" data-id="${u.id}" data-v="0">رفع الحظر</button>` : `<button class="btn bad" data-act="blacklist" data-id="${u.id}" data-v="1">⛔ إضافة للقائمة السوداء</button>`}</div>`);
  }

  // ---------- protection ----------
  function riskOf(b, a) {
    const u = userById(b.userId), unit = a.units.find(x => x.id === b.unitId) || {}, e = eqById(b.equipmentId);
    let r = (100 - u.trustScore) * 0.45;
    if (!(u.kyc && u.kyc.status === 'verified')) r += 15;
    if (isOverdue(b)) r += 15 + C.diffDays(b.end, today()) * 6;
    if (unit.gps && !unit.gps.inFence) r += 30;
    if (e.heavy) r += 8;
    if (b.deposit < e.deposit * 0.6) r += 5;
    return Math.min(100, Math.round(r));
  }
  function aProtection(a) {
    const active = a.bookings.filter(b => ['active', 'out_for_delivery'].includes(b.status)).map(b => ({ b, r: riskOf(b, a) })).sort((x, y) => y.r - x.r);
    const overdue = a.bookings.filter(isOverdue), k = a.kpis;
    const verified = a.users.filter(u => u.role === 'client' && u.kyc && u.kyc.status === 'verified').length, clients = a.users.filter(u => u.role === 'client').length;
    const layers = [['🪪', 'توثيق الهوية', Math.round(verified / clients * 100) + '% من الزبائن موثّقون'], ['💰', 'ضمانات محجوزة', money(k.depositsHeld)], ['✍️', 'عقود موقّعة إلكترونياً', a.bookings.length + ' عقد'], ['👥', 'كفلاء للمعدات الثقيلة', a.bookings.filter(b => b.guarantor).length + ' كفيل'],
      ['📡', 'وحدات مزودة بـ GPS', a.units.filter(u => u.gps).length + ' وحدة'], ['🔐', 'تسليم بكود OTP', a.bookings.filter(b => b.handover).length + ' تسليم موثّق'], ['⭐', 'زبائن تحت المراقبة', a.users.filter(u => u.role === 'client' && u.trustScore < 40).length + ' زبون'], ['⛔', 'القائمة السوداء', a.users.filter(u => u.blacklisted).length + ' محظور']];
    return ttl('مركز الحماية — EQUIPGO Shield', 'إدارة مخاطر عدم الإرجاع') +
      `<div class="grid g4">${layers.map(([i, t, val]) => `<div class="kpi"><span>${i} ${t}</span><b style="font-size:19px">${val}</b></div>`).join('')}</div>
      <div class="grid g2 mt"><div class="card"><h3>🎯 درجة المخاطرة للكراءات الجارية</h3><div class="tiny muted mb">محسوبة من: درجة الثقة، التوثيق، التأخير، موقع GPS، قيمة المعدة والضمان</div>
        ${active.map(({ b, r }) => `<div class="row" style="padding:7px 0;border-bottom:1px solid #F1F5F9;cursor:pointer" data-act="bookingAdmin" data-id="${b.id}"><span style="width:28px">${ic(eqById(b.equipmentId).icon)}</span><div class="grow"><div class="small b">${esc(userById(b.userId).name)} — ${esc(eqById(b.equipmentId).name)}</div><div class="bar"><i style="width:${r}%;background:${r > 60 ? 'var(--red)' : r > 35 ? '#F59E0B' : 'var(--green)'}"></i></div></div><b class="num" style="width:40px;text-align:center;color:${r > 60 ? 'var(--red)' : 'inherit'}">${r}</b></div>`).join('') || '<div class="muted">لا توجد كراءات جارية</div>'}</div>
        <div class="card"><h3>⚖️ سلّم التصعيد الآلي</h3>${['📩 رسالة تذكير SMS (يوم 1)', '📞 اتصال هاتفي (يوم 2)', '👥 إشعار الكفيل (يوم 3)', '📜 إعذار رسمي عبر محضر قضائي (يوم 5)', '⚖️ إيداع شكوى + قائمة سوداء (يوم 7)'].map((s, i) => `<div class="small" style="padding:6px 0;border-bottom:1px solid #F1F5F9"><b>${i + 1}.</b> ${s}</div>`).join('')}
          <h4 class="mt">الحجوزات المتأخرة</h4>${overdue.map(b => `<div class="row between small" style="padding:6px 0"><span>${esc(userById(b.userId).name)} — ${esc(eqById(b.equipmentId).name)} <span class="badge r">${C.diffDays(b.end, today())} يوم</span> ${b.escalation ? `<span class="badge">مرحلة ${b.escalation}</span>` : ''}</span><button class="btn sm bad" data-act="aEscalate" data-id="${b.id}">تصعيد</button></div>`).join('') || '<div class="muted small">✔ لا توجد تأخيرات</div>'}</div></div>`;
  }

  // ---------- partners ----------
  function aPartners(a) {
    const TIER = { platinum: ['بلاتيني', 'v'], gold: ['ذهبي', 'y'], silver: ['فضي', 'b'], prospect: ['قيد التفاوض', ''] };
    const MODEL = { consignment: 'إيداع واقتسام', sponsored: 'ظهور مموّل', trial: 'جرّب واشترِ' };
    const reviewC = a.campaigns.filter(c => c.status === 'review');
    return ttl('الشركاء المُصنّعون', 'Crown, Total, Soficlef… كل علامة تحصل على بوابة وتقارير خاصة', '<button class="btn pri" data-act="brandEdit">+ شريك جديد</button>') +
      `${reviewC.length ? `<div class="card mb" style="border-color:#FCD34D"><h3>حملات بانتظار الموافقة</h3>${reviewC.map(c => `<div class="row between"><span><b>${esc(c.name)}</b> — ${esc((brandById(c.brandId) || {}).name)} • ${money(c.budget)}</span><span><button class="btn sm ok" data-act="campApprove" data-id="${c.id}" data-v="1">موافقة</button> <button class="btn sm bad" data-act="campApprove" data-id="${c.id}" data-v="0">رفض</button></span></div>`).join('')}</div>` : ''}
      <div class="grid g2">${a.brandStats.map(s => { const b = a.brands.find(x => x.id === s.brandId); return `<div class="card" style="border-top:5px solid ${b.color}"><div class="row between"><div><h3 style="margin:0">${esc(b.name)}</h3><div class="small muted">${esc(b.tagline)} • ${esc(b.contact)}</div></div><div><span class="badge ${TIER[b.tier][1]}">${TIER[b.tier][0]}</span> <span class="badge">${MODEL[b.model] || b.model}</span></div></div>
        <div class="grid g4 mt" style="gap:8px">${[['منتجات', s.products], ['وحدات', s.units], ['كراءات', s.rentals], ['مداخيل', nf(s.revenue)], ['مشاهدات', nf(s.views)], ['CTR', s.impressions ? (s.clicks / s.impressions * 100).toFixed(1) + '%' : '—'], ['Leads', s.leads], ['مبيعات', nf(s.salesFromLeads)]].map(([k, val]) => `<div><div class="tiny muted">${k}</div><b class="num">${val}</b></div>`).join('')}</div>
        <div class="row mt"><button class="btn sm dark" data-act="brandReport" data-id="${b.id}">📄 تقرير الشريك</button><button class="btn sm" data-act="brandEdit" data-id="${b.id}">تعديل</button><span class="small muted">عمولة ${b.commission}% • منذ ${dshort(b.since)}</span></div></div>`; }).join('')}</div>
      <h3 class="mt2">طلبات الشراكة والتواصل</h3><div class="tbl"><table class="t"><tr><th>التاريخ</th><th>النوع</th><th>الاسم</th><th>المؤسسة</th><th>الهاتف</th><th>الرسالة</th></tr>${(a.contacts || []).map(c => `<tr><td>${dtime(c.at)}</td><td><span class="badge ${c.kind === 'manufacturer' ? 'b' : ''}">${{ manufacturer: 'مُصنّع', company: 'مؤسسة', other: 'آخر' }[c.kind]}</span></td><td>${esc(c.name)}</td><td>${esc(c.org)}</td><td class="num">${esc(c.phone)}</td><td class="small">${esc(c.message)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">لا توجد طلبات بعد — جرّب نموذج صفحة «للشركات»</td></tr>'}</table></div>`;
  }
  function brandReportModal(id) {
    const a = V().admin, s = a.brandStats.find(x => x.brandId === id), b = a.brands.find(x => x.id === id);
    modal(`<div class="row between"><div><span class="badge" style="background:${b.color};color:#fff">تقرير شريك</span><h2 class="mt">${esc(b.name)} × EQUIPGO</h2><div class="muted small">ولاية باتنة • حتى ${dshort(today())}</div></div><button class="btn" data-act="print">🖨 طباعة</button></div>
      <div class="grid g4 mt">${kpi('كراءات', s.rentals)}${kpi('أيام استعمال', s.rentalDays)}${kpi('مداخيل الكراء', money(s.revenue))}${kpi('حصة الشريك', money(s.revenue * b.commission / 100))}${kpi('زبائن فريدون', s.uniqueCustomers)}${kpi('ظهور الحملات', nf(s.impressions))}${kpi('Leads شراء', s.leads)}${kpi('مبيعات محققة', money(s.salesFromLeads))}</div>
      <div class="grid g2 mt"><div class="card"><h4>أداء المنتجات</h4>${hbars(s.byEquipment.map(e => ({ name: e.name, icon: e.icon, rentals: e.rentals })), 'rentals', n => n + ' كراء', b.color)}</div><div class="card"><h4>التوزيع الجغرافي</h4>${hbars(Object.entries(s.byCommune).map(([k, n]) => ({ name: comAr(k), n })).sort((x, y) => y.n - x.n), 'n', null, b.color)}</div></div>
      <p class="small muted mt">متوسط تقييم المنتجات: ⭐ ${s.avgRating || '—'} — كل وحدة مؤمّنة بالضمان والعقد الإلكتروني، والوحدات الثقيلة متتبعة بـ GPS.</p>`, true);
  }
  function brandEditModal(id) {
    const b = id ? RAW().admin.brands.find(x => x.id === id) : { name: '', tagline: '', color: '#0F766E', tier: 'prospect', model: 'consignment', commission: 25, contact: '', country: '', description: '', logo: null };
    S.editLogo = b.logo || null;
    modal(`<h2>${id ? 'تعديل شريك' : 'شريك جديد'}</h2><form data-form="brandSave" data-id="${id || ''}">
      <div class="sect"><h4>${ic('image')} الشعار الرسمي</h4><div id="logoBox">${logoBoxHtml(b)}</div>
      ${API.canUpload() ? `<label class="btn mt">${ic('plus')} رفع الشعار<input type="file" accept="image/jpeg,image/png,image/webp" data-upload="logo" hidden></label><div class="tiny muted mt">استعمل ملف الشعار الرسمي الذي يرسله الشريك (يُستعمل باتفاقية الشراكة).</div>` : ''}</div>
      <div class="grid g2" style="gap:0 12px">
      <label class="f"><span>اسم العلامة</span><input class="in" name="name" required value="${esc(b.name)}"></label><label class="f"><span>الشعار النصي</span><input class="in" name="tagline" value="${esc(b.tagline)}"></label>
      <label class="f"><span>المستوى</span><select class="in" name="tier">${[['prospect', 'قيد التفاوض (مخفي)'], ['silver', 'فضي'], ['gold', 'ذهبي'], ['platinum', 'بلاتيني']].map(([k, n]) => `<option value="${k}" ${b.tier === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f"><span>نموذج الشراكة</span><select class="in" name="model">${[['consignment', 'إيداع واقتسام'], ['sponsored', 'ظهور مموّل'], ['trial', 'جرّب واشترِ']].map(([k, n]) => `<option value="${k}" ${b.model === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f"><span>نسبة الشريك %</span><input class="in" type="number" name="commission" value="${b.commission}"></label><label class="f"><span>اللون</span><input class="in" type="color" name="color" value="${b.color}" style="height:42px"></label>
      <label class="f"><span>المسؤول / الاتصال</span><input class="in" name="contact" value="${esc(b.contact)}"></label><label class="f"><span>المقر</span><input class="in" name="country" value="${esc(b.country)}"></label></div>
      <label class="f"><span>تعريف الشريك (يظهر للزبائن)</span><textarea class="in" name="description">${esc(b.description || '')}</textarea></label>
      <button class="btn pri">حفظ</button></form>`);
  }
  function logoBoxHtml(b) { return S.editLogo ? `<img src="${esc(mediaUrl(S.editLogo))}" alt="" style="max-height:70px;max-width:220px"> <button type="button" class="btn sm bad" data-act="rmLogo">إزالة</button>` : `<span class="bword" style="color:${(b && b.color) || '#333'};border-color:${(b && b.color) || '#333'}">${esc((b && b.name) || 'LOGO')}</span> <span class="small muted">بدون شعار: يظهر الاسم.</span>`; }

  // ---------- marketing ----------
  function aMarketing(a) {
    const tab = S.mktTab;
    const tabs = [['campaigns', 'الحملات'], ['promos', 'أكواد الخصم'], ['broadcast', 'رسائل SMS / إشعارات'], ['leads', 'عملاء الشراء (Leads)'], ['loyalty', 'الولاء والإحالة']];
    let body = '';
    if (tab === 'campaigns') body = `<div class="row between mb"><span></span><button class="btn pri" data-act="campEdit">+ حملة جديدة</button></div><div class="tbl"><table class="t"><tr><th>الحملة</th><th>الشريك</th><th>النوع</th><th>الفترة</th><th>الميزانية</th><th>ظهور</th><th>نقرات</th><th>CTR</th><th>حجوزات</th><th>الحالة</th><th></th></tr>
      ${a.campaigns.map(c => `<tr><td><b>${esc(c.name)}</b><div class="tiny muted">${esc(c.headline)}</div></td><td>${c.brandId ? esc((brandById(c.brandId) || {}).name) : 'EQUIPGO'}</td><td><span class="badge">${{ banner: 'لافتة', featured: 'مميز', sms: 'SMS', trial: 'جرّب واشترِ' }[c.type]}</span></td><td>${dshort(c.start)} ← ${dshort(c.end)}</td><td>${money(c.budget)}</td><td class="num">${nf(c.impressions)}</td><td class="num">${nf(c.clicks)}</td><td class="num">${c.impressions ? (c.clicks / c.impressions * 100).toFixed(1) : 0}%</td><td class="num b">${c.bookings}</td><td><span class="badge ${c.status === 'active' ? 'g' : 'y'}">${{ active: 'نشطة', paused: 'متوقفة', review: 'مراجعة', rejected: 'مرفوضة' }[c.status]}</span></td><td><button class="btn sm" data-act="campToggle" data-id="${c.id}">${c.status === 'active' ? '⏸' : '▶'}</button></td></tr>`).join('')}</table></div>`;
    if (tab === 'promos') body = `<div class="grid" style="grid-template-columns:1.6fr 1fr;gap:16px"><div class="tbl"><table class="t"><tr><th>الكود</th><th>الوصف</th><th>القيمة</th><th>شريك</th><th>استخدام</th><th>الصلاحية</th><th></th></tr>${a.promos.map(p => `<tr><td class="num b">${esc(p.code)}</td><td class="small">${esc(p.label)}${p.public ? ' <span class="badge b">عام</span>' : ''}</td><td>${p.type === 'percent' ? p.value + '%' : money(p.value)}</td><td>${p.brandId ? esc((brandById(p.brandId) || {}).name) : '—'}</td><td class="num">${p.uses}${p.maxUses ? '/' + p.maxUses : ''}</td><td>${dshort(p.expires)}</td><td><button class="btn sm" data-act="promoToggle" data-id="${esc(p.code)}">${p.active ? '<span style="color:var(--green)">● فعّال</span>' : '○ معطّل'}</button></td></tr>`).join('')}</table></div>
      <div class="card"><h3>كود جديد</h3><form data-form="promo"><label class="f"><span>الكود</span><input class="in" name="code" required style="text-transform:uppercase;direction:ltr" placeholder="RAMADAN15"></label><div class="grid g2" style="gap:0 8px"><label class="f"><span>النوع</span><select class="in" name="type"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت</option></select></label><label class="f"><span>القيمة</span><input class="in" type="number" name="value" required value="10"></label>
      <label class="f"><span>ينتهي في</span><input class="in" type="date" name="expires" value="${C.addDays(today(), 30)}"></label><label class="f"><span>حد الاستخدام</span><input class="in" type="number" name="maxUses" value="100"></label></div>
      <label class="f"><span>خاص بشريك</span><select class="in" name="brandId"><option value="">كل المعدات</option>${a.brands.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label><label class="f"><span>الوصف</span><input class="in" name="label"></label><label class="check"><input type="checkbox" name="public" checked> إظهاره للزبائن</label><button class="btn pri">إنشاء</button></form></div></div>`;
    if (tab === 'broadcast') body = `<div class="grid g2"><div class="card"><h3>إرسال حملة رسائل</h3><form data-form="broadcast">
      <label class="f"><span>القناة</span><select class="in" name="channel"><option value="sms">SMS</option><option value="app">إشعار التطبيق</option><option value="whatsapp">WhatsApp Business</option></select></label>
      <div class="grid g2" style="gap:0 8px"><label class="f"><span>الشريحة</span><select class="in" name="segment"><option value="all">كل الزبائن</option><option value="companies">المؤسسات</option><option value="gold">الزبائن الذهبيون</option><option value="inactive">غير النشطين (30 يوم)</option></select></label><label class="f"><span>البلدية</span><select class="in" name="commune"><option value="">كل البلديات</option>${V().communes.map(c => `<option value="${c.id}">${c.ar}</option>`).join('')}</select></label></div>
      <label class="f"><span>العنوان</span><input class="in" name="title" required value="عرض نهاية الأسبوع 🔥"></label><label class="f"><span>النص</span><textarea class="in" name="body" required maxlength="300">اكرِ أي معدة لمدة 3 أيام واحصل على -10% بالكود BATNA10. التوصيل لكل بلديات باتنة.</textarea></label><button class="btn pri">إرسال</button></form></div>
      <div class="card"><h3>السجل</h3>${a.broadcasts.map(b => `<div class="notif"><div class="row between"><b>${esc(b.title)}</b><span class="badge">${b.channel}</span></div><div class="tiny muted">${dtime(b.at)} • ${b.count} مستلم • ${b.segment}</div></div>`).join('') || '<div class="muted small">لم تُرسل حملات بعد</div>'}</div></div>`;
    if (tab === 'leads') body = `<p class="muted small">زبائن جرّبوا المعدة وطلبوا عرض شراء — تُحوَّل تلقائياً إلى الشريك المُصنّع (بموافقة الزبون). هذا هو مصدر القيمة الأكبر للشركات.</p><div class="tbl"><table class="t"><tr><th>التاريخ</th><th>الشريك</th><th>الزبون</th><th>المنتج</th><th>البلدية</th><th>الحالة</th><th>مبلغ البيع</th></tr>${a.leads.map(l => `<tr><td>${dshort(l.at.slice(0, 10))}</td><td>${esc((brandById(l.brandId) || {}).name)}</td><td>${esc(l.name)}</td><td>${esc(eqById(l.equipmentId).name)}</td><td>${comAr(l.commune)}</td><td><span class="badge ${{ new: 'y', contacted: 'b', won: 'g', lost: 'r' }[l.status]}">${{ new: 'جديد', contacted: 'تم الاتصال', won: 'تم البيع', lost: 'لم يتم' }[l.status]}</span></td><td>${l.saleAmount ? money(l.saleAmount) : '—'}</td></tr>`).join('')}</table></div>`;
    if (tab === 'loyalty') {
      const cl = a.users.filter(u => u.role === 'client');
      body = `<div class="grid g4">${kpi('نقاط متداولة', nf(cl.reduce((s, u) => s + u.points, 0)))}${kpi('زبائن جاؤوا بالإحالة', cl.filter(u => u.referredBy).length)}${kpi('تقييمات مكتوبة', V().reviews.length)}${kpi('زبائن ذهبيون', cl.filter(u => u.trustScore >= 85).length)}</div>
      <div class="card mt"><h3>قواعد البرنامج</h3><div class="small">• 1 نقطة لكل 100 دج • +50 نقطة لكل تقييم • +300 للعرّاب و+200 للمدعو • استبدال حتى 20% من قيمة الكراء<br>• المستوى الذهبي (85+): توصيل مجاني + ضمان -50% • المؤسسات الموثقة: ضمان -25%</div></div>`;
    }
    return ttl('التسويق والنمو', 'حملات الشركاء، أكواد الخصم، الرسائل، الولاء') + `<div class="tabs">${tabs.map(([k, n]) => `<a data-act="mktTab" data-id="${k}" class="${tab === k ? 'on' : ''}">${n}</a>`).join('')}</div>${body}`;
  }
  function campEditModal() {
    const a = V().admin;
    modal(`<h2>حملة جديدة</h2><form data-form="campSave"><label class="f"><span>الاسم</span><input class="in" name="name" required></label><label class="f"><span>الرسالة الظاهرة</span><input class="in" name="headline" required></label>
      <div class="grid g3" style="gap:0 8px"><label class="f"><span>الشريك</span><select class="in" name="brandId"><option value="">EQUIPGO</option>${a.brands.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label><label class="f"><span>النوع</span><select class="in" name="type"><option value="banner">لافتة الرئيسية</option><option value="featured">ظهور مميز</option><option value="trial">جرّب واشترِ</option><option value="sms">SMS</option></select></label><label class="f"><span>الكود المرتبط</span><input class="in" name="promoCode" style="direction:ltr"></label>
      <label class="f"><span>البداية</span><input class="in" type="date" name="start" value="${today()}"></label><label class="f"><span>النهاية</span><input class="in" type="date" name="end" value="${C.addDays(today(), 30)}"></label><label class="f"><span>الميزانية</span><input class="in" type="number" name="budget" value="50000"></label></div>
      <div class="f"><span class="b small">المنتجات</span><div style="max-height:160px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:8px">${V().equipment.map(e => `<label class="check" style="margin:2px 0"><input type="checkbox" name="equipmentIds" value="${e.id}" data-multi="1"> ${ic(e.icon)} ${esc(e.name)}</label>`).join('')}</div></div>
      <button class="btn pri mt">إطلاق الحملة</button></form>`);
  }

  // ---------- reports ----------
  function aReports(a) {
    const k = a.kpis, valid = a.bookings.filter(b => !['cancelled', 'rejected'].includes(b.status));
    const byPay = Object.keys(PAY).map(p => ({ name: PAY[p][1], icon: PAY[p][0], v: valid.filter(b => b.payment.method === p).reduce((s, b) => s + b.total, 0) }));
    const topEq = V().equipment.map(e => { const bb = valid.filter(b => b.equipmentId === e.id); const units = a.units.filter(u => u.equipmentId === e.id).length; const days = bb.reduce((s, b) => s + b.days, 0); return { name: e.name, icon: e.icon, revenue: bb.reduce((s, b) => s + b.total, 0), util: Math.min(100, Math.round(days / Math.max(1, units * 60) * 100)) }; }).sort((x, y) => y.revenue - x.revenue);
    const delivRev = valid.reduce((s, b) => s + (b.quote && b.quote.deliveryFee || 0), 0);
    return ttl('التقارير والتحليلات', 'آخر 60 يوماً', '<button class="btn" data-act="exportCsv">⬇ تصدير CSV</button><button class="btn" data-act="print">🖨 طباعة</button>') +
      `<div class="grid g4">${kpi('إجمالي المداخيل', money(k.revenueTotal))}${kpi('مداخيل التوصيل', money(delivRev))}${kpi('متوسط سلة الكراء', money(k.revenueTotal / Math.max(1, valid.length)))}${kpi('استغلال الأسطول الآن', k.utilization + '%')}</div>
      <div class="card mt"><h3>عدد الحجوزات اليومي (30 يوماً)</h3>${barChart(k.series, 'count', { color: '#0F766E' })}</div>
      <div class="grid g2 mt"><div class="card"><h3>أفضل المعدات مردودية</h3>${hbars(topEq.slice(0, 8), 'revenue', money)}</div><div class="card"><h3>معدل الاستغلال لكل معدة (60 يوم)</h3>${hbars(topEq.slice().sort((x, y) => y.util - x.util).slice(0, 8), 'util', n => n + '%', 'var(--teal)')}</div>
      <div class="card"><h3>وسائل الدفع</h3>${hbars(byPay, 'v', money, 'var(--blue)')}</div><div class="card"><h3>المداخيل حسب البلدية</h3>${hbars(k.byCommune, 'revenue', money, 'var(--violet)')}</div></div>`;
  }

  // ---------- expansion ----------
  function aExpansion(a) {
    const s = a.settings;
    return ttl('التوسع الوطني', 'باتنة أولاً ثم الولايات المجاورة ثم كامل التراب الوطني — 58 ولاية') +
      `<div class="grid g3 mb">${[['المرحلة 1 — 2026', 'باتنة: 18 بلدية، مستودع مركزي، 3 سائقين', 'g'], ['المرحلة 2 — 2027', 'بسكرة، خنشلة، أم البواقي، سطيف، قسنطينة: نقاط استلام شريكة', 'y'], ['المرحلة 3 — 2028', 'نموذج الامتياز (Franchise) في 58 ولاية + سوق للحرفيين', 'b']].map(([t, d, c]) => `<div class="card"><span class="badge ${c}">${t}</span><p class="small">${d}</p></div>`).join('')}</div>
      <div class="row small mb"><span class="badge g">نشطة</span><span class="badge y">قيد التحضير</span><span class="badge">مستقبلاً</span> — اضغط على ولاية لتفعيلها/إيقافها</div>
      <div class="wl">${V().wilayas.map(w => { const on = s.activeWilayas.includes(w.code), pipe = (s.pipelineWilayas || []).includes(w.code); return `<div class="${on ? 'on' : pipe ? 'pipe' : ''}" data-act="wilaya" data-id="${w.code}" style="cursor:pointer"><span><b class="num">${w.code}</b> ${esc(w.name)}</span>${on ? '✔' : pipe ? '⏳' : ''}</div>`; }).join('')}</div>`;
  }
  function aAudit(a) {
    return ttl('سجل العمليات (Audit log)', 'كل عملية حساسة مسجّلة بالمستخدم والوقت — للشفافية والمحاسبة') + `<div class="tbl"><table class="t"><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th></tr>${a.audit.map(x => `<tr><td>${dtime(x.at)}</td><td>${esc(x.userName)}</td><td><span class="badge">${esc(x.action)}</span></td><td class="small">${esc(x.details)}</td></tr>`).join('')}</table></div>`;
  }
  function aSettings(a) {
    const s = a.settings;
    return ttl('الإعدادات') + `<div class="grid g2"><div class="card"><h3>التسعير والتشغيل</h3><form data-form="settings">
      <label class="f"><span>سعر التوصيل الأساسي (دج)</span><input class="in" type="number" name="deliveryBase" value="${s.deliveryBase}"></label><label class="f"><span>سعر الكيلومتر (دج)</span><input class="in" type="number" name="deliveryPerKm" value="${s.deliveryPerKm}"></label>
      <label class="f"><span>معامل غرامة التأخير (× السعر اليومي)</span><input class="in" type="number" step="0.1" name="lateMultiplier" value="${s.lateMultiplier}"></label>
      <label class="check"><input type="checkbox" name="autoConfirm" ${s.autoConfirm ? 'checked' : ''}> تأكيد آلي لحجوزات الزبائن الموثوقين بدون مخاطر</label>
      <label class="check"><input type="checkbox" name="demoBar" ${s.demoBar !== false ? 'checked' : ''}> إظهار شريط «حسابات العرض» (للعروض التقديمية فقط — أوقفه عند الإطلاق)</label><button class="btn pri">حفظ</button></form>
      <h3 class="mt2">الأمان</h3><div class="small">كلمات المرور مشفّرة بـ scrypt • جلسات موقّعة HMAC-SHA256 • تحديد محاولات الدخول • صلاحيات حسب الدور على الخادم • ترويسات CSP / HSTS • سجل عمليات • قاعدة بيانات SQLite مع نسخ احتياطي يومي.</div>
      <div class="small muted mt">وضع الاتصال الحالي: <b>${{ server: 'خادم EQUIPGO + SQLite', hosted: 'قاعدة البيانات المستضافة', local: 'معاينة محلية' }[API.mode]}</b></div></div>
      <div class="card"><div class="row between"><h3 style="margin:0">السائقون</h3><button class="btn sm pri" data-act="driverEdit">${ic('plus')} سائق</button></div>
      ${a.drivers.map(d => `<div class="notif row between"><div><b>${esc(d.name)}</b><div class="tiny muted">${esc(d.vehicle || '')} • <span class="num">${esc(d.phone)}</span> • ${esc(d.zone || '')}</div></div><div class="row"><button class="btn sm" data-act="driverEdit" data-id="${d.id}">تعديل</button><button class="btn sm bad" data-act="driverDel" data-id="${d.id}">حذف</button></div></div>`).join('') || '<div class="empty small">لم يُضف أي سائق بعد. أضف سائقيك لتفعيل التوصيل وفرز المسارات.</div>'}</div></div>`;
  }
  function driverModal(id) {
    const d = id ? V().admin.drivers.find(x => x.id === id) : { name: '', phone: '', vehicle: '', zone: '' };
    modal(`<h2>${id ? 'تعديل سائق' : 'سائق جديد'}</h2><form data-form="driverSave" data-id="${id || ''}"><label class="f"><span>الاسم</span><input class="in" name="name" required value="${esc(d.name)}"></label><label class="f"><span>الهاتف</span><input class="in num" name="phone" required value="${esc(d.phone)}"></label><label class="f"><span>المركبة ورقم التسجيل</span><input class="in" name="vehicle" value="${esc(d.vehicle)}"></label><label class="f"><span>منطقة العمل</span><input class="in" name="zone" value="${esc(d.zone)}" placeholder="باتنة، تازولت، فسديس"></label><button class="btn pri">حفظ</button></form>`);
  }
  function aContent(a) {
    const ct = CT();
    const ta = (k, label, rows) => `<label class="f"><span>${label}</span><textarea class="in" name="${k}" rows="${rows || 2}">${esc(ct[k] || '')}</textarea></label>`;
    const inp = (k, label) => `<label class="f"><span>${label}</span><input class="in" name="${k}" value="${esc(ct[k] || '')}"></label>`;
    const lines = (arr, f) => (arr || []).map(f).join('\n');
    return ttl('محتوى الموقع', 'كل نص يظهر للزبائن والشركاء مخزّن هنا في قاعدة البيانات ويمكن تعديله', `<span class="badge b">${S.lang === 'fr' ? 'Version française' : 'النسخة العربية'}</span>`) + `<p class="small muted">${S.lang === 'fr' ? 'Vous modifiez la version française. Passez en arabe (bouton en haut) pour modifier la version arabe.' : 'أنت تعدّل النسخة العربية. بدّل اللغة إلى الفرنسية من الزر في الأعلى لتعديل النسخة الفرنسية.'}</p>` +
      `<form data-form="content"><div class="grid g2">
      <div class="card"><h3>الصفحة الرئيسية</h3>${inp('heroBadge', 'الشارة')}${ta('heroTitle', 'العنوان الرئيسي')}${ta('heroSub', 'النص التعريفي', 3)}${inp('companyTitle', 'عنوان بطاقة المؤسسات')}${ta('companySub', 'نص بطاقة المؤسسات')}</div>
      <div class="card"><h3>نظام الحماية</h3>${inp('shieldTitle', 'العنوان')}${ta('shieldSub', 'النص')}<label class="f"><span>الطبقات (سطر لكل طبقة: أيقونة | العنوان | الوصف)</span><textarea class="in" name="shield" rows="8" style="font-size:13px">${esc(lines(ct.shield, x => [x.i, x.t, x.d].join(' | ')))}</textarea></label></div>
      <div class="card"><h3>كيف يعمل</h3><label class="f"><span>الخطوات (سطر لكل خطوة: العنوان | الوصف)</span><textarea class="in" name="steps" rows="5" style="font-size:13px">${esc(lines(ct.steps, x => [x.t, x.d].join(' | ')))}</textarea></label></div>
      <div class="card"><h3>برنامج الشركاء</h3>${ta('b2bTitle', 'العنوان')}${ta('b2bSub', 'النص', 3)}<label class="f"><span>النماذج (أيقونة | العنوان | الوصف | السعر)</span><textarea class="in" name="b2bModels" rows="5" style="font-size:13px">${esc(lines(ct.b2bModels, x => [x.i, x.t, x.d, x.p].join(' | ')))}</textarea></label><label class="f"><span>المزايا (سطر لكل ميزة)</span><textarea class="in" name="b2bBenefits" rows="5" style="font-size:13px">${esc((ct.b2bBenefits || []).join('\n'))}</textarea></label></div>
      <div class="card"><h3>بنود عقد الكراء</h3><label class="f"><span>سطر لكل بند (تُضاف بنود المدة والمبلغ آلياً)</span><textarea class="in" name="contract" rows="7" style="font-size:13px">${esc((ct.contract || []).join('\n'))}</textarea></label></div>
      <div class="card"><h3>معلومات الاتصال</h3>${ta('about', 'تعريف المؤسسة (التذييل)')}${inp('address', 'العنوان')}${inp('agency', 'الوكالة (للاستلام)')}${inp('phone', 'الهاتف')}${inp('email', 'البريد')}</div>
      </div><div class="row mt"><button class="btn pri lg">حفظ المحتوى</button><span class="small muted">الأيقونات المتاحة: id, money, pen, users, gps, lock, star, scale, box, repeat, chart, shield, truck</span></div></form>`;
  }
  function aAccounts(a) {
    const ROLE = { admin: ['إدارة', 'd'], partner: ['شريك', 'b'], client: ['زبون', ''] };
    const list = a.users.slice().sort((x, y) => (x.role > y.role ? 1 : -1));
    return ttl('الحسابات والصلاحيات', a.users.length + ' حساب', `<button class="btn pri" data-act="accountNew">${ic('plus')} حساب جديد</button>`) +
      `<div class="tbl"><table class="t"><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>العلامة</th><th>آخر دخول</th><th>أنشئ</th></tr>
      ${list.map(u => `<tr><td><b>${esc(u.name)}</b></td><td class="num">${esc(u.email)}</td><td><span class="badge ${ROLE[u.role][1]}">${ROLE[u.role][0]}</span></td><td>${u.brandId ? esc((brandById(u.brandId) || {}).name || '') : '—'}</td><td>${dtime(u.lastLogin)}</td><td>${dshort((u.createdAt || '').slice(0, 10))}</td></tr>`).join('')}</table></div>
      <p class="small muted mt">حساب الشريك يرى فقط أرقام علامته: الكراءات، المداخيل، المشاهدات، الحملات والعملاء المحتملين.</p>`;
  }
  function accountModal() {
    modal(`<h2>حساب جديد</h2><form data-form="accountSave"><div class="grid g2" style="gap:0 12px">
      <label class="f"><span>الدور</span><select class="in" name="role"><option value="partner">شريك (مُصنّع / موزع)</option><option value="admin">إدارة</option><option value="client">زبون</option></select></label>
      <label class="f"><span>العلامة (للشريك)</span><select class="in" name="brandId"><option value="">—</option>${V().admin.brands.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label>
      <label class="f"><span>الاسم</span><input class="in" name="name" required></label><label class="f"><span>الهاتف</span><input class="in num" name="phone" placeholder="0661234567"></label>
      <label class="f"><span>البريد</span><input class="in" type="email" name="email" required></label><label class="f"><span>كلمة المرور المؤقتة</span><input class="in" name="password" required minlength="8"></label></div>
      <button class="btn pri">إنشاء</button></form>`);
  }

  // ---------- CSV ----------
  function exportCsv() {
    const a = V().admin;
    const rows = [['code', 'client', 'equipment', 'start', 'end', 'days', 'commune', 'mode', 'total', 'deposit', 'payment', 'status']].concat(a.bookings.map(b => [b.code, userById(b.userId).name, eqById(b.equipmentId).nameFr, b.start, b.end, b.days, b.commune, b.deliveryMode, b.total, b.deposit, b.payment.method, b.status]));
    const csv = '﻿' + rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
    if (window.EQUIPGO_DEMO) { modal(`<h3>تصدير الحجوزات (CSV)</h3><p class="small muted">انسخ النص والصقه في Excel.</p><textarea class="in" style="min-height:220px;direction:ltr;font-size:12px" readonly>${esc(csv.slice(1))}</textarea><button class="btn pri mt" data-act="copy" data-text="${esc(csv.slice(1))}">📋 نسخ</button>`, true); return; }
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); link.download = 'equipgo-bookings-' + today() + '.csv'; document.body.appendChild(link); link.click(); link.remove();
  }

  // ================= HANDLERS =================
  const DEMO = { admin: ['admin@equipgo.dz', 'Admin@2026', 'الإدارة'], client: ['client@equipgo.dz', 'Client@2026', 'زبون'], crown: ['crown@equipgo.dz', 'Crown@2026', 'شريك CROWN'], total: ['total@equipgo.dz', 'Total@2026', 'شريك TOTAL'], soficlef: ['soficlef@equipgo.dz', 'Soficlef@2026', 'شريك SOFICLEF'] };
  async function doLogin(email, pw) {
    try {
      S.view = await API.login(email, pw); closeModal();
      const r = S.view.me.role; toast('مرحباً ' + S.view.me.name, 'ok');
      if (S.pending) { const p = S.pending; S.pending = null; render(); p(); return; }
      const cur = S.r.parts[0] || '';
      if (r === 'admin' && cur !== 'admin') return go('#/admin');
      if (r === 'partner' && cur !== 'partner') return go('#/partner');
      if (r === 'client' && (cur === 'admin' || cur === 'partner')) return go('#/account');
      render();
    } catch (e) { toast(e.message, 'err'); }
  }
  const H = {
    closeModal, print: () => window.print(),
    burger: () => document.getElementById('nav').classList.toggle('open'),
    quick: d => { const [e, p] = DEMO[d.u]; doLogin(e, p); },
    resetDemo: async () => { if (!(await ask('إعادة تعيين كل البيانات التجريبية؟', { danger: true }))) return; API.reset(); S.view = await API.init(true); S.bk = null; toast('تمت إعادة التعيين', 'ok'); go('#/'); },
    logout: async () => { API.logout(); S.view = await API.view(); S.bk = null; go('#/'); },
    login: d => {
      modal(`<h2>تسجيل الدخول</h2><form data-form="login"><label class="f"><span>البريد الإلكتروني</span><input class="in" type="email" name="email" required autocomplete="username"></label><label class="f"><span>كلمة المرور</span><input class="in" type="password" name="password" required autocomplete="current-password"></label><button class="btn pri block lg">دخول</button></form>
        ${V().settings.demoBar ? `<div class="card mt" style="background:#F8FAFC"><b class="small">حسابات العرض:</b>${Object.entries(DEMO).map(([k, [e, p, n]]) => `<div class="row between small" style="margin-top:6px"><span>${n}: <span class="num">${e}</span> / <span class="num">${p}</span></span><button class="btn sm" data-act="quick" data-u="${k}">دخول</button></div>`).join('')}</div>` : ''}
        <p class="small mt">ليس لديك حساب؟ <a class="b" data-act="register" href="#">أنشئ حساباً</a></p>`);
    },
    register: d => {
      modal(`<h2>إنشاء حساب</h2><form data-form="register"><div class="seg mb"><label><input type="radio" name="accountType" value="individual" ${d.type !== 'company' ? 'checked' : ''}>👤 فرد / حرفي</label><label><input type="radio" name="accountType" value="company" ${d.type === 'company' ? 'checked' : ''}>🏢 مؤسسة</label></div>
        <div class="grid g2" style="gap:0 12px"><label class="f"><span>الاسم الكامل</span><input class="in" name="name" required></label><label class="f"><span>اسم المؤسسة (اختياري)</span><input class="in" name="company"></label>
        <label class="f"><span>الهاتف</span><input class="in num" name="phone" required placeholder="0661234567"></label><label class="f"><span>البلدية</span><select class="in" name="commune">${V().communes.map(c => `<option value="${c.id}">${c.ar}</option>`).join('')}</select></label>
        <label class="f"><span>البريد الإلكتروني</span><input class="in" type="email" name="email" required></label><label class="f"><span>كلمة المرور</span><input class="in" type="password" name="password" required minlength="8" placeholder="8 أحرف مع أرقام"></label></div>
        <label class="f"><span>كود إحالة (اختياري)</span><input class="in" name="referral" style="direction:ltr" placeholder="EQ10520"></label>
        <button class="btn pri block lg">إنشاء الحساب</button></form>`);
    },
    notifs: () => modal(`<h2>الإشعارات</h2><div style="margin:0 -24px">${notifList()}</div>`) || S.after.splice(0).forEach(f => f()),
    open: d => { if (d.camp) { S.campaignId = d.camp; } go('#/item/' + d.id); },
    goCat: d => go('#/catalog?cat=' + d.id),
    campaign: d => { const c = V().campaigns.find(x => x.id === d.id); API.call('track', { type: 'click', id: d.id }).catch(() => { }); S.promo = c.promoCode || ''; S.campaignId = c.id; S.bk = null; go('#/catalog?ids=' + c.equipmentIds.join(',') + '&camp=' + c.id); },
    checkout: () => {
      const v = V();
      if (!v.me) { S.pending = () => H.checkout(); return H.login({}); }
      if (v.me.role !== 'client') return toast('الحجز متاح لحسابات الزبائن فقط — استعمل حساب الزبون التجريبي', 'err');
      if (!S.bk.quote) return toast(S.bk.err || 'تحقق من التواريخ', 'err');
      if (!C.freeUnits(v, S.bk.equipmentId, S.bk.start, S.bk.end).length) return toast('غير متوفر في هذه الفترة', 'err');
      checkoutModal();
    },
    purchase: d => { if (!V().me) { S.pending = () => H.purchase(d); return H.login({}); } if (role() !== 'client') return toast('خاص بالزبائن', 'err'); act('requestPurchase', { equipmentId: d.id }, 'تم إرسال طلبك للشريك ✔ (+20 نقطة)'); },
    acctTab: d => { S.acctTab = d.id; if (location.hash.includes('tab=')) go('#/account'); else render(); },
    cancelMine: async d => { if (await ask('إلغاء هذا الحجز؟', { danger: true })) act('cancelBooking', { id: d.id }, 'تم الإلغاء'); },
    extend: d => modal(`<h2>تمديد الكراء</h2><form data-form="extend" data-id="${d.id}"><label class="f"><span>عدد الأيام الإضافية</span><input class="in" type="number" name="days" min="1" max="30" value="1"></label><button class="btn pri">تمديد</button></form>`),
    rate: d => modal(`<h2>قيّم تجربتك</h2><form data-form="rate" data-id="${d.id}"><div class="seg mb">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="stars" value="${n}" ${n === 5 ? 'checked' : ''}>${'★'.repeat(n)}</label>`).join('')}</div><label class="f"><span>تعليقك (يساعد الحرفيين الآخرين)</span><textarea class="in" name="text" maxlength="500"></textarea></label><button class="btn pri">إرسال (+50 نقطة)</button></form>`),
    bookingTimeline: d => { const b = V().myBookings.find(x => x.id === d.id), e = eqById(b.equipmentId); modal(`<h2>${ic(e.icon)} ${esc(e.name)}</h2><div class="small muted num">${b.code}</div><div class="qline"><span>المجموع</span><b>${money(b.total)}</b></div><div class="qline"><span>الضمان</span><b>${money(b.deposit)}</b></div><div class="qline"><span>الدفع</span><span>${PAY[b.payment.method].join(' ')}</span></div><div class="qline"><span>العقد</span><span>✍️ ${esc(b.contract.signedName)} • ${b.contract.version}</span></div>${photoStrip(b.handover && b.handover.photos, 'صور التسليم')}${photoStrip(b.returnInfo && b.returnInfo.photos, 'صور الإرجاع')}<h4 class="mt">المسار</h4><div class="timeline">${b.timeline.map(x => `<div><b>${STATUS[x.status] ? STATUS[x.status][0] : ''}</b> — ${esc(x.note)}<div class="tiny muted">${dtime(x.at)}</div></div>`).join('')}</div>`); },
    copy: d => { try { navigator.clipboard.writeText(d.text); toast('تم النسخ ✔', 'ok'); } catch (e) { toast(d.text); } },
    // admin
    aFilter: d => { S.adminFilter = d.id; render(); },
    bookingAdmin: d => bookingAdminModal(d.id),
    aConfirm: d => act('confirmBooking', { id: d.id }, 'تم التأكيد وإرسال كود الاستلام للزبون'),
    aReject: async d => { const reason = await ask('سبب الرفض / الإلغاء', { input: 'وثائق غير مكتملة', danger: true, ok: 'رفض الحجز' }); if (reason != null) act('cancelBooking', { id: d.id, reject: true, reason }, 'تم'); },
    aAssign: d => act('assignDriver', { id: d.id, driverId: document.getElementById('drvSel').value }, 'تم إسناد السائق', { keepModal: true }).then(r => r && bookingAdminModal(d.id)),
    aDispatch: d => act('dispatch', { id: d.id }, 'تم الإرسال وإشعار الزبون', { keepModal: true }).then(r => r && bookingAdminModal(d.id)),
    aClose: d => act('closeBooking', { id: d.id }, 'تم الإغلاق'),
    aEscalate: d => act('escalate', { id: d.id }, r => 'تصعيد: ' + r),
    resolveInc: d => act('resolveIncident', { id: d.id }, 'تم'),
    eqEdit: d => eqEditModal(d.id), units: d => unitsModal(d.id),
    eqDelete: async d => { if (await ask('حذف هذه المعدة وكل وحداتها؟', { danger: true })) act('deleteEquipment', { id: d.id }, 'تم الحذف'); },
    unitSet: d => act('setUnit', { id: d.id, status: d.st, addGps: !!d.gps }, 'تم التحديث', { keepModal: true }).then(r => { if (r) { const u = V().admin.units.find(x => x.id === d.id); unitsModal(u.equipmentId); } }),
    addUnit: d => { const e = eqById(d.id); act('saveEquipment', { ...e, addUnits: 1 }, 'تمت إضافة وحدة', { keepModal: true }).then(r => r && unitsModal(d.id)); },
    kycOk: d => act('verifyKyc', { userId: d.id, approve: true }, 'تم توثيق الهوية (+10 ثقة)'),
    kycKo: d => act('verifyKyc', { userId: d.id, approve: false }, 'تم الرفض'),
    clientInfo: d => clientModal(d.id),
    trust: d => act('adjustTrust', { userId: d.id, delta: Number(d.d), reason: 'تعديل يدوي من الإدارة' }, 'تم', { keepModal: true }).then(r => r && clientModal(d.id)),
    blacklist: async d => { const reason = d.v === '1' ? await ask('سبب الإدراج في القائمة السوداء', { input: 'عدم إرجاع المعدة', danger: true }) : ''; if (reason == null) return; act('setBlacklist', { userId: d.id, value: d.v === '1', reason }, 'تم'); },
    brandEdit: d => brandEditModal(d.id), brandReport: d => brandReportModal(d.id),
    campEdit: () => campEditModal(), campToggle: d => act('toggleCampaign', { id: d.id }, 'تم'), campApprove: d => act('approveCampaign', { id: d.id, approve: d.v === '1' }, 'تم'),
    promoToggle: d => act('togglePromo', { code: d.id }, 'تم'),
    mktTab: d => { S.mktTab = d.id; render(); },
    wilaya: d => act('toggleWilaya', { code: d.id }, 'تم تحديث التغطية'),
    exportCsv,
    gal: d => { const m = document.getElementById('gMain'); if (m) m.src = d.src; },
    rmImg: d => { S.editImages.splice(Number(d.i), 1); document.getElementById('imgList').innerHTML = TR(imgListHtml()); },
    mainImg: d => { const [x] = S.editImages.splice(Number(d.i), 1); S.editImages.unshift(x); document.getElementById('imgList').innerHTML = TR(imgListHtml()); },
    rmLogo: () => { S.editLogo = null; document.getElementById('logoBox').innerHTML = TR(logoBoxHtml(null)); },
    driverEdit: d => driverModal(d.id),
    driverDel: async d => { if (await ask('حذف هذا السائق؟', { danger: true })) act('deleteDriver', { id: d.id }, 'تم الحذف'); },
    accountNew: () => accountModal(),
    gpsSim: () => { S.gpsSim = !S.gpsSim; render(); },
    lang: () => { S.lang = S.lang === 'fr' ? 'ar' : 'fr'; try { localStorage.setItem('equipgo_lang', S.lang); } catch (e) { } render(); },
    initDb: async () => { try { S.view = await API.initialiseHosted(); toast('تمت تهيئة قاعدة البيانات', 'ok'); render(); } catch (e) { toast(e.message, 'err'); } }
  };
  async function handleUpload(input) {
    const files = [...input.files]; if (!files.length) return;
    const kind = input.dataset.upload;
    if (kind === 'kyc' || kind === 'handover' || kind === 'return') {
      toast('… جارِ الرفع');
      for (const f of files) {
        try {
          const id = await API.upload(f, kind === 'kyc');
          if (kind === 'kyc') { S.kycDocs = S.kycDocs || {}; S.kycDocs[input.dataset.field] = id; const slot = document.getElementById('kyc_' + input.dataset.field); const sl = kycSlots(V().me).find(x => x[0] === input.dataset.field); if (slot && sl) slot.innerHTML = TR(DEEMOJI(kycSlotFull(sl))); }
          else { (S.ph[kind] = S.ph[kind] || []).push(id); }
        } catch (e) { toast(e.message, 'err'); return; }
      }
      if (kind !== 'kyc') { const box = document.getElementById('pp_' + kind); if (box) box.innerHTML = TR(DEEMOJI(photoPicker(kind, kind === 'handover' ? 'صور المعدة عند التسليم (دليل حالتها)' : 'صور المعدة عند الإرجاع (إجبارية إذا وُجد ضرر)', kind === 'handover' ? 2 : 0))); }
      input.value = ''; toast('تم الرفع ✔', 'ok'); return;
    }
    toast('… جارِ رفع الصور إلى قاعدة البيانات');
    for (const f of files) {
      try {
        const id = await API.upload(f);
        if (kind === 'eq') { S.editImages.push(id); document.getElementById('imgList').innerHTML = TR(imgListHtml()); }
        else { S.editLogo = id; document.getElementById('logoBox').innerHTML = TR(logoBoxHtml(null)); }
      } catch (e) { toast(e.message, 'err'); return; }
    }
    input.value = ''; toast('تم رفع الصور ✔ — اضغط «حفظ» لتثبيتها', 'ok');
  }
  const splitLines = (txt, keys) => String(txt || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const parts = l.split('|').map(x => x.trim()); const o = {}; keys.forEach((k, i) => o[k] = parts[i] || ''); return o; });
  const F = {
    search: d => { S.search = d; S.bk = null; go('#/catalog?' + new URLSearchParams({ cat: d.cat, start: d.start, end: d.end, onlyFree: '1' }).toString().replace(/cat=&/, '')); },
    filter: d => go('#/catalog?' + new URLSearchParams(Object.entries({ q: d.q, cat: d.cat, brand: d.brand, max: d.max, start: d.start, end: d.end, onlyFree: d.onlyFree ? '1' : '' }).filter(([, x]) => x)).toString()),
    login: d => doLogin(d.email, d.password),
    register: async d => { try { S.view = await API.register(d); closeModal(); toast('تم إنشاء حسابك 🎉', 'ok'); if (S.pending) { const p = S.pending; S.pending = null; render(); p(); } else go('#/account'); } catch (e) { toast(e.message, 'err'); } },
    book: async d => {
      const bk = S.bk;
      const r = await act('book', { ...bk, quote: undefined, address: d.address, slot: d.slot, contractName: d.contractName, acceptTerms: d.acceptTerms, payMethod: d.payMethod, guarantor: { name: d.gName, phone: d.gPhone, nin: d.gNin } }, null, { noRender: true });
      if (r) { S.bk = null; S.promo = ''; S.campaignId = null; S.acctTab = 'bookings'; go('#/account'); modal(`<div style="text-align:center"><div style="font-size:60px">✅</div><h2>تم الحجز بنجاح</h2><p>رقم الحجز <b class="num">${r.code}</b> — ${r.status === 'confirmed' ? 'مؤكد آلياً لأنك زبون موثوق!' : 'قيد المراجعة، سنتصل بك قريباً.'}</p><p class="small muted">ستجد كود الاستلام في «حجوزاتي». لا تعطه إلا للسائق عند التسليم.</p><button class="btn pri" data-act="closeModal">حسناً</button></div>`); }
    },
    kyc: d => act('submitKyc', { nin: d.nin, rc: d.rc, ...(S.kycDocs || {}) }, 'تم إرسال وثائقك للمراجعة').then(r => { if (r) S.kycDocs = {}; }),
    extend: (d, f) => act('extendBooking', { id: f.dataset.id, days: d.days }, r => 'تم التمديد حتى ' + r.end),
    rate: (d, f) => act('rateBooking', { id: f.dataset.id, stars: d.stars, text: d.text }, 'شكراً! +50 نقطة'),
    contact: (d, f) => act('contact', d, 'تم إرسال طلبك، سنتصل بك خلال 24 ساعة').then(r => r && f.reset && f.reset()),
    partnerCampaign: d => act('partnerCampaignRequest', d, 'تم إرسال الحملة للمراجعة'),
    handover: (d, f) => act('handover', { id: f.dataset.id, otp: d.otp, checklist: { serial: d.serial, accessories: d.accessories, working: d.working, idChecked: d.idChecked }, photos: S.ph.handover || [], depositCollected: d.depositCollected }, 'تم التسليم ✔ — الضمان محجوز').then(r => { if (r) S.ph.handover = []; }),
    returnForm: (d, f) => act('processReturn', { id: f.dataset.id, ...d, photos: S.ph.return || [] }, r => 'تم الإرجاع • مسترجع للزبون: ' + nf(r.refunded) + ' دج').then(r => { if (r) S.ph.return = []; }),
    eqSave: (d, f) => act('saveEquipment', { ...d, id: f.dataset.id || undefined, brandId: d.brandId || null, images: S.editImages || [] }, 'تم الحفظ في قاعدة البيانات'),
    brandSave: (d, f) => act('saveBrand', { ...d, id: f.dataset.id || undefined, logo: S.editLogo || '' }, 'تم الحفظ'),
    driverSave: (d, f) => act('saveDriver', { ...d, id: f.dataset.id || undefined }, 'تم الحفظ'),
    accountSave: d => act('createAccount', d, 'تم إنشاء الحساب'),
    content: d => act('saveContent', { ...d, lang: S.lang, shield: splitLines(d.shield, ['i', 't', 'd']), steps: splitLines(d.steps, ['t', 'd']), b2bModels: splitLines(d.b2bModels, ['i', 't', 'd', 'p']), b2bBenefits: String(d.b2bBenefits || '').split('\n').map(x => x.trim()).filter(Boolean), contract: String(d.contract || '').split('\n').map(x => x.trim()).filter(Boolean) }, 'تم حفظ المحتوى'),
    campSave: d => act('saveCampaign', { ...d, brandId: d.brandId || null, equipmentIds: d.equipmentIds || [] }, 'تم إطلاق الحملة'),
    promo: d => act('savePromo', { ...d, brandId: d.brandId || null }, 'تم إنشاء الكود'),
    broadcast: d => act('broadcast', d, n => 'تم الإرسال إلى ' + n + ' زبون'),
    settings: d => act('saveSettings', d, 'تم الحفظ')
  };
  const L = {
    bk: el => {
      const n = el.name; if (!S.bk) return;
      if (el.type === 'checkbox') S.bk[n] = el.checked; else S.bk[n] = n === 'promo' ? el.value.toUpperCase().trim() : el.value;
      if (n === 'start' && S.bk.end < S.bk.start) { S.bk.end = S.bk.start; const e2 = document.querySelector('[data-live=bk][name=end]'); if (e2) e2.value = S.bk.end; }
      refreshQuote();
    },
    lead: async el => { let amt; if (el.value === 'won') { const v = await ask('مبلغ البيع (دج)', { input: '30000' }); if (v == null) return render(); amt = Number(v) || 0; } act('setLead', { id: el.dataset.id, status: el.value, saleAmount: amt }, 'تم التحديث'); }
  };

  function formData(f) {
    const o = {};
    f.querySelectorAll('input,select,textarea').forEach(el => {
      if (!el.name || el.type === 'file') return;
      if (el.type === 'checkbox') { if (el.dataset.multi) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value;
    });
    return o;
  }
  document.addEventListener('click', e => {
    const lk = e.target.closest('a[href^="#/"]'); if (lk && !lk.dataset.act) { e.preventDefault(); const nav = document.getElementById('nav'); if (nav) nav.classList.remove('open'); go(lk.getAttribute('href')); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.tagName === 'A' || a.tagName === 'BUTTON') e.preventDefault();
    const fn = H[a.dataset.act]; if (fn) fn(a.dataset, a, e);
  });
  document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); const fn = F[f.dataset.form]; if (fn) fn(formData(f), f); });
  document.addEventListener('input', e => { const el = e.target.closest('[data-live]'); if (el && el.dataset.live === 'bk' && el.type !== 'radio' && el.type !== 'checkbox' && el.tagName !== 'SELECT') L.bk(el); });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.upload) return handleUpload(e.target); const el = e.target.closest('[data-live]'); if (!el) return; if (el.dataset.live === 'bk' && (el.type === 'radio' || el.type === 'checkbox' || el.tagName === 'SELECT' || el.type === 'date')) L.bk(el); else if (el.dataset.live !== 'bk') L[el.dataset.live](el); });

  // ---------- router ----------
  function parse() { const h = (S.route || '#/').slice(1) || '/'; const [p, qs] = h.split('?'); return { parts: p.split('/').filter(Boolean), q: Object.fromEntries(new URLSearchParams(qs || '')), path: h }; }
  function render() {
    const r = S.r = parse(), p = r.parts[0] || '';
    if (p !== 'admin' || r.parts[1] !== 'gps') clearInterval(S.gpsTimer);
    let body;
    if (p === 'admin') body = adminPage(r);
    else if (p === 'partner') body = partnerPortal();
    else if (p === 'catalog') body = catalog(r.q);
    else if (p === 'item') body = item(r.parts[1]);
    else if (p === 'account') body = account(r.q);
    else if (p === 'b2b') body = b2b();
    else body = home();
    if (API.mode === 'hosted' && API.empty) {
      app.innerHTML = DEEMOJI(`<div class="wrap empty" style="padding:80px 20px"><div class="logo" style="justify-content:center;color:var(--ink)"><span class="mark">${logoSvg}</span><span>EQUIP<em>GO</em></span></div><h2 class="mt">قاعدة البيانات فارغة</h2><p class="muted">لم يُحفظ أي محتوى بعد. يمكن لمالك المنصة تهيئتها بكتالوج الشركاء والحسابات الأساسية.</p><button class="btn pri lg" data-act="initDb">تهيئة قاعدة البيانات</button></div>`);
      return;
    }
    document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'fr' ? 'ltr' : 'rtl';
    app.innerHTML = TR(DEEMOJI(demoBar() + header() + body + (p === 'admin' ? '' : footer())));
    if (S.lastPath !== r.path) { window.scrollTo(0, 0); S.lastPath = r.path; }
    const fns = S.after.splice(0); fns.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  window.addEventListener('hashchange', () => { S.route = location.hash || '#/'; render(); });
  window.addEventListener('popstate', () => { S.route = location.hash || '#/'; render(); });
  S.route = location.hash || '#/';
  if (window.EQUIPGO_DEMO) document.body.classList.add('demo');
  API.onRemote = () => {
    S.view = API.localView();
    const busy = document.getElementById('mbg') || (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
    if (!busy) render(); else S.dirty = true;
  };
  document.addEventListener('focusout', () => setTimeout(() => { if (S.dirty && !document.getElementById('mbg') && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { S.dirty = false; render(); } }, 300));
  API.init().then(v => { S.view = v; render(); }).catch(e => { app.innerHTML = '<div class="empty">خطأ في التحميل: ' + esc(e.message) + '</div>'; });
})();
