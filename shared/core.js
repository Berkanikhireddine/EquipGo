/*!
 * EQUIPGO — Core business logic (shared between browser & server)
 * Rental of electric equipment & tools — Batna pilot, Algeria-wide roadmap.
 * Pure functions operating on a plain JSON "db" object.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EquipCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 86400000;
  const BUSY = ['pending', 'confirmed', 'out_for_delivery', 'ready', 'active'];

  // ---------- date helpers (ISO yyyy-mm-dd, UTC based) ----------
  function today() {
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10);
  }
  function addDays(d, n) {
    const t = new Date(d + 'T00:00:00Z');
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  }
  function diffDays(a, b) {
    return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  }
  function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)); }
  function now() { return new Date().toISOString(); }
  function uid(p) { return p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function rnd(n) { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10); return s; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round50(v) { return Math.round(v / 50) * 50; }
  function fail(msg) { const e = new Error(msg); e.userFacing = true; throw e; }
  function str(v, max, name, required) {
    if (v == null || v === '') { if (required) fail('الحقل مطلوب: ' + name); return ''; }
    v = String(v).trim();
    if (v.length > max) fail('النص طويل جداً: ' + name);
    return v;
  }
  function num(v, min, max, name) {
    const n = Number(v);
    if (!isFinite(n) || n < min || n > max) fail('قيمة غير صالحة: ' + name);
    return n;
  }

  // ---------- geography ----------
  const WILAYAS = ['Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira',
    'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret', 'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda', 'Skikda',
    'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', "M'Sila", 'Mascara', 'Ouargla', 'Oran',
    'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela',
    'Souk Ahras', 'Tipaza', 'Mila', 'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun',
    'Bordj Badji Mokhtar', 'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', "El M'Ghair", 'El Meniaa']
    .map((n, i) => ({ code: String(i + 1).padStart(2, '0'), name: n }));

  const COMMUNES = [
    ['batna', 'باتنة', 'Batna', 35.5559, 6.1741],
    ['tazoult', 'تازولت', 'Tazoult', 35.4847, 6.2556],
    ['fesdis', 'فسديس', 'Fesdis', 35.6160, 6.2437],
    ['oued-chaaba', 'وادي الشعبة', 'Oued Chaaba', 35.5300, 6.0700],
    ['ain-touta', 'عين التوتة', 'Aïn Touta', 35.3786, 5.9006],
    ['barika', 'بريكة', 'Barika', 35.3889, 5.3653],
    ['merouana', 'مروانة', 'Merouana', 35.6306, 5.9114],
    ['arris', 'أريس', 'Arris', 35.2581, 6.3486],
    ['ngaous', 'نقاوس', "N'Gaous", 35.5542, 5.6105],
    ['ras-el-aioun', 'رأس العيون', 'Ras El Aïoun', 35.6744, 5.6447],
    ['el-madher', 'المعذر', 'El Madher', 35.6331, 6.3742],
    ['ain-djasser', 'عين جاسر', 'Aïn Djasser', 35.8597, 6.0028],
    ['seriana', 'سريانة', 'Seriana', 35.7194, 6.1847],
    ['timgad', 'تيمقاد', 'Timgad', 35.4931, 6.4694],
    ['tkout', 'تكوت', 'Tkout', 35.1400, 6.3100],
    ['chemora', 'الشمرة', 'Chemora', 35.6414, 6.5719],
    ['menaa', 'منعة', 'Menaa', 35.1683, 6.0042],
    ['ain-yagout', 'عين ياقوت', 'Aïn Yagout', 35.7800, 6.4200]
  ].map(([id, ar, fr, lat, lng]) => ({ id, ar, fr, lat, lng }));

  // Simplified geofence of Batna wilaya (lat, lng)
  const GEOFENCE = [[35.97, 5.55], [35.97, 6.10], [35.88, 6.55], [35.72, 6.82], [35.40, 6.78], [35.08, 6.58], [34.93, 6.20],
    [35.03, 5.85], [35.18, 5.40], [35.33, 5.02], [35.55, 5.06], [35.77, 5.33]];

  function inPolygon(lat, lng, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [yi, xi] = poly[i], [yj, xj] = poly[j];
      if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function haversine(a, b) {
    const R = 6371, toR = x => x * Math.PI / 180;
    const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function commune(id) { return COMMUNES.find(c => c.id === id); }
  function deliveryFee(db, communeId) {
    const c = commune(communeId); if (!c) fail('البلدية غير مغطاة حالياً');
    const km = haversine(COMMUNES[0], c);
    const s = db.settings;
    return { km: Math.round(km), fee: round50(s.deliveryBase + s.deliveryPerKm * km) };
  }

  // ---------- trust / risk ----------
  function tierOf(score) {
    if (score >= 85) return { id: 'gold', ar: 'ذهبي', perks: 'توصيل مجاني + ضمان مخفّض 50%' };
    if (score >= 65) return { id: 'silver', ar: 'فضي', perks: 'ضمان عادي + أولوية الحجز' };
    if (score >= 40) return { id: 'bronze', ar: 'برونزي', perks: 'ضمان +50%' };
    return { id: 'risk', ar: 'مراقَب', perks: 'ضمان مضاعف + حجز واحد فقط' };
  }
  function depositFactor(user) {
    if (!user) return 1;
    let f = user.trustScore >= 85 ? 0.5 : user.trustScore >= 65 ? 1 : user.trustScore >= 40 ? 1.5 : 2;
    if (!user.kyc || user.kyc.status !== 'verified') f = Math.max(f, 1.5);
    if (user.accountType === 'company' && user.kyc && user.kyc.status === 'verified') f = Math.min(f, 0.75);
    return f;
  }
  function adjustTrust(db, user, delta, reason) {
    user.trustScore = clamp((user.trustScore || 60) + delta, 0, 100);
    user.trustHistory = user.trustHistory || [];
    user.trustHistory.unshift({ at: now(), delta, reason, score: user.trustScore });
    user.trustHistory = user.trustHistory.slice(0, 30);
  }

  // ---------- availability & pricing ----------
  function effEnd(b) { return b.status === 'active' && b.end < today() ? today() : b.end; }
  function overlaps(aS, aE, bS, bE) { return aS <= bE && bS <= aE; }
  function busyRanges(db) {
    return db.bookings.filter(b => BUSY.includes(b.status)).map(b => ({ unitId: b.unitId, equipmentId: b.equipmentId, start: b.start, end: effEnd(b) }));
  }
  function freeUnits(state, equipmentId, start, end) {
    const busy = state.busy || busyRanges(state);
    return state.units.filter(u => u.equipmentId === equipmentId && u.status !== 'maintenance' && u.status !== 'retired' &&
      !busy.some(r => r.unitId === u.id && overlaps(start, end, r.start, r.end)));
  }
  function availabilityCalendar(state, equipmentId, from, days) {
    const out = [];
    for (let i = 0; i < days; i++) { const d = addDays(from, i); out.push({ date: d, free: freeUnits(state, equipmentId, d, d).length }); }
    return out;
  }
  function findPromo(db, code) {
    if (!code) return null;
    const p = db.promos.find(x => x.code.toUpperCase() === String(code).trim().toUpperCase());
    return p || null;
  }
  function quote(db, args, user) {
    const eq = db.equipment.find(e => e.id === args.equipmentId); if (!eq) fail('المعدة غير موجودة');
    if (!isDate(args.start) || !isDate(args.end)) fail('اختر تاريخ البداية والنهاية');
    if (args.start < today()) fail('تاريخ البداية في الماضي');
    const days = diffDays(args.start, args.end) + 1;
    if (days < 1) fail('تاريخ النهاية قبل البداية');
    if (days > 90) fail('أقصى مدة للكراء 90 يوماً');
    const base = eq.dailyPrice * days;
    const durRate = days >= 30 ? 0.30 : days >= 7 ? 0.15 : days >= 3 ? 0.05 : 0;
    const durationDiscount = Math.round(base * durRate);
    let promoDiscount = 0, promoCode = null, promoMsg = null;
    const p = findPromo(db, args.promo);
    if (args.promo) {
      if (!p || !p.active) promoMsg = 'كود غير صالح';
      else if (p.expires && p.expires < today()) promoMsg = 'انتهت صلاحية الكود';
      else if (p.maxUses && p.uses >= p.maxUses) promoMsg = 'تم استنفاد الكود';
      else if (p.brandId && p.brandId !== eq.brandId) promoMsg = 'الكود خاص بمنتجات شريك آخر';
      else if (p.minDays && days < p.minDays) promoMsg = 'الكود يتطلب ' + p.minDays + ' أيام على الأقل';
      else {
        promoCode = p.code;
        promoDiscount = p.type === 'percent' ? Math.round((base - durationDiscount) * p.value / 100) : Math.min(p.value, base - durationDiscount);
        promoMsg = 'تم تطبيق الكود ✔';
      }
    }
    let dFee = 0, km = 0;
    const mode = args.deliveryMode === 'delivery' ? 'delivery' : 'pickup';
    if (mode === 'delivery') { const d = deliveryFee(db, args.commune || 'batna'); dFee = d.fee * 2; km = d.km; }
    const tier = user ? tierOf(user.trustScore) : null;
    let freeDelivery = false;
    if (tier && tier.id === 'gold' && dFee) { freeDelivery = true; dFee = 0; }
    let pointsUsed = 0;
    if (user && args.usePoints && user.points > 0) pointsUsed = Math.min(user.points, Math.floor((base - durationDiscount - promoDiscount) * 0.2));
    const factor = depositFactor(user);
    const deposit = round50(eq.deposit * factor);
    const total = Math.max(0, base - durationDiscount - promoDiscount - pointsUsed + dFee);
    return {
      equipmentId: eq.id, days, rate: eq.dailyPrice, base, durationRate: durRate, durationDiscount, promoCode, promoDiscount, promoMsg,
      deliveryMode: mode, deliveryFee: dFee, km, freeDelivery, pointsUsed, deposit, depositFactor: factor, total,
      pointsEarned: Math.floor(total / 100), requiresGuarantor: !!eq.heavy, tier: tier && tier.id
    };
  }

  // ---------- notifications / audit ----------
  function notify(db, userId, title, body, kind) {
    db.notifications.unshift({ id: uid('n'), userId, title, body, kind: kind || 'info', at: now(), read: false });
    if (db.notifications.length > 600) db.notifications.length = 600;
  }
  function audit(db, user, action, details) {
    db.audit.unshift({ id: uid('a'), at: now(), userId: user ? user.id : null, userName: user ? user.name : 'system', action, details: details || '' });
    if (db.audit.length > 800) db.audit.length = 800;
  }
  function tl(b, status, note, by) { b.timeline.push({ at: now(), status, note: note || '', by: by || '' }); }

  // ---------- users ----------
  function publicUser(u) {
    if (!u) return null;
    const { passHash, ...rest } = u;
    return { ...rest, tier: tierOf(u.trustScore) };
  }
  function createUser(db, data, hashFn) {
    const email = str(data.email, 120, 'البريد', true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('بريد إلكتروني غير صالح');
    if (db.users.some(u => u.email === email)) fail('هذا البريد مسجل مسبقاً');
    const pw = String(data.password || '');
    if (pw.length < 8 || !/[0-9]/.test(pw) || !/[A-Za-z]/.test(pw)) fail('كلمة المرور: 8 أحرف على الأقل مع حروف وأرقام');
    const phone = str(data.phone, 20, 'الهاتف', true);
    if (!/^0[5-7]\d{8}$/.test(phone.replace(/\s/g, ''))) fail('رقم الهاتف غير صالح (مثال: 0661234567)');
    const ref = data.referral ? db.users.find(u => u.referralCode === String(data.referral).toUpperCase()) : null;
    const u = {
      id: uid('u'), role: 'client', name: str(data.name, 80, 'الاسم', true), email, phone: phone.replace(/\s/g, ''),
      passHash: hashFn(pw), accountType: data.accountType === 'company' ? 'company' : 'individual',
      company: str(data.company, 100, 'المؤسسة'), commune: commune(data.commune) ? data.commune : 'batna',
      wilaya: '05', kyc: { status: 'none' }, trustScore: 60, trustHistory: [], points: ref ? 200 : 0,
      referralCode: 'EQ' + rnd(5), referredBy: ref ? ref.id : null, blacklisted: false, createdAt: now()
    };
    db.users.push(u);
    if (ref) { ref.points += 300; notify(db, ref.id, 'مكافأة إحالة 🎁', u.name + ' انضم بكودك: +300 نقطة'); }
    notify(db, u.id, 'مرحباً بك في EQUIPGO', 'أكمل التحقق من هويتك لتخفيض مبلغ الضمان والحصول على أولوية الحجز.');
    audit(db, u, 'register', u.email);
    return u;
  }

  // ---------- actions ----------
  const A = {};
  function def(name, roles, fn) { A[name] = { roles, fn }; }
  const getB = (db, id) => db.bookings.find(b => b.id === id) || fail('الحجز غير موجود');
  const getU = (db, id) => db.users.find(u => u.id === id) || fail('المستخدم غير موجود');
  const getE = (db, id) => db.equipment.find(e => e.id === id) || fail('المعدة غير موجودة');

  def('quote', ['public'], (db, me, a) => quote(db, a, me));

  def('track', ['public'], (db, me, a) => {
    if (a.type === 'view') { const e = db.equipment.find(x => x.id === a.id); if (e) e.views = (e.views || 0) + 1; }
    if (a.type === 'impression' || a.type === 'click') {
      const c = db.campaigns.find(x => x.id === a.id); if (c) { c[a.type === 'click' ? 'clicks' : 'impressions']++; }
    }
    return true;
  });

  def('book', ['client'], (db, me, a) => {
    if (me.blacklisted) fail('حسابك موقوف. تواصل مع خدمة العملاء.');
    const eq = getE(db, a.equipmentId);
    const q = quote(db, a, me);
    const open = db.bookings.filter(b => b.userId === me.id && BUSY.includes(b.status)).length;
    const limit = me.trustScore < 40 ? 1 : me.trustScore < 65 ? 3 : 8;
    if (open >= limit) fail('وصلت للحد الأقصى من الحجوزات المفتوحة لمستواك (' + limit + ')');
    if (eq.heavy && (!me.kyc || me.kyc.status !== 'verified')) fail('المعدات الثقيلة تتطلب هوية موثّقة. أكمل التحقق من حسابك أولاً.');
    if (eq.heavy && !(a.guarantor && a.guarantor.name && a.guarantor.phone)) fail('المعدات الثقيلة تتطلب كفيلاً (الاسم والهاتف)');
    if (!a.contractName || a.contractName.trim().length < 3) fail('يجب توقيع عقد الكراء إلكترونياً');
    if (!a.acceptTerms) fail('يجب الموافقة على شروط الكراء');
    const free = freeUnits(db, eq.id, a.start, a.end);
    if (!free.length) fail('عذراً، لا توجد وحدة متاحة في هذه الفترة');
    const unit = free.sort((x, y) => (y.condition || 0) - (x.condition || 0))[0];
    const method = ['cash', 'cib', 'edahabia', 'baridimob'].includes(a.payMethod) ? a.payMethod : 'cash';
    const b = {
      id: uid('b'), code: 'EQ-' + rnd(6), userId: me.id, equipmentId: eq.id, unitId: unit.id, start: a.start, end: a.end,
      days: q.days, commune: q.deliveryMode === 'delivery' ? (commune(a.commune) ? a.commune : 'batna') : 'batna',
      address: str(a.address, 200, 'العنوان'), deliveryMode: q.deliveryMode, deliverySlot: str(a.slot, 40, 'الموعد') || 'morning',
      quote: q, total: q.total, deposit: q.deposit,
      payment: { method, status: method === 'cash' ? 'due_on_delivery' : 'paid', depositStatus: 'pending' },
      guarantor: eq.heavy ? { name: str(a.guarantor.name, 80, 'الكفيل', true), phone: str(a.guarantor.phone, 20, 'هاتف الكفيل', true), nin: str(a.guarantor.nin, 30, 'رقم هوية الكفيل') } : null,
      contract: { signedName: str(a.contractName, 80, 'التوقيع', true), at: now(), version: 'v2.1', ip: a._ip || 'local' },
      handoverOtp: rnd(4), returnOtp: rnd(4), status: 'pending', driver: null, timeline: [], createdAt: now(),
      campaignId: a.campaignId || null, flags: []
    };
    if (!me.kyc || me.kyc.status !== 'verified') b.flags.push('kyc_pending');
    if (me.trustScore < 50) b.flags.push('low_trust');
    if (q.total > 30000) b.flags.push('high_value');
    tl(b, 'pending', 'تم إنشاء الحجز وتوقيع العقد', me.name);
    // auto-confirm low risk bookings
    if (!b.flags.length && db.settings.autoConfirm) { b.status = 'confirmed'; tl(b, 'confirmed', 'تأكيد آلي (عميل موثوق)', 'system'); }
    if (q.promoCode) { const p = findPromo(db, q.promoCode); p.uses++; }
    if (q.pointsUsed) me.points -= q.pointsUsed;
    if (b.campaignId) { const c = db.campaigns.find(x => x.id === b.campaignId); if (c) c.bookings++; }
    unit.status = 'reserved';
    db.bookings.push(b);
    notify(db, me.id, 'تم استلام حجزك ' + b.code, b.status === 'confirmed' ? 'حجزك مؤكد. كود الاستلام: ' + b.handoverOtp : 'حجزك قيد المراجعة، سنتصل بك قريباً.', 'booking');
    notify(db, 'admin', 'حجز جديد ' + b.code, me.name + ' — ' + eq.name + ' (' + q.days + ' أيام)', 'booking');
    audit(db, me, 'book', b.code);
    return { id: b.id, code: b.code, status: b.status };
  });

  def('cancelBooking', ['client', 'admin'], (db, me, a) => {
    const b = getB(db, a.id);
    if (me.role === 'client' && b.userId !== me.id) fail('غير مسموح');
    if (!['pending', 'confirmed'].includes(b.status)) fail('لا يمكن إلغاء الحجز في هذه المرحلة');
    b.status = me.role === 'admin' && a.reject ? 'rejected' : 'cancelled';
    tl(b, b.status, str(a.reason, 200, 'السبب'), me.name);
    releaseUnit(db, b);
    if (me.role === 'admin') notify(db, b.userId, 'تحديث الحجز ' + b.code, b.status === 'rejected' ? 'نعتذر، تم رفض الحجز. ' + (a.reason || '') : 'تم إلغاء الحجز.', 'booking');
    audit(db, me, 'cancel', b.code);
    return true;
  });
  function releaseUnit(db, b) {
    const u = db.units.find(x => x.id === b.unitId);
    if (u && u.status !== 'maintenance') {
      const still = db.bookings.some(o => o.id !== b.id && o.unitId === u.id && ['active', 'out_for_delivery'].includes(o.status));
      u.status = still ? 'rented' : 'available';
    }
  }

  def('extendBooking', ['client'], (db, me, a) => {
    const b = getB(db, a.id); if (b.userId !== me.id) fail('غير مسموح');
    if (!['confirmed', 'active'].includes(b.status)) fail('لا يمكن التمديد الآن');
    const extra = num(a.days, 1, 30, 'الأيام');
    const newEnd = addDays(b.end, extra);
    const clash = db.bookings.some(o => o.id !== b.id && o.unitId === b.unitId && BUSY.includes(o.status) && overlaps(addDays(b.end, 1), newEnd, o.start, o.end));
    if (clash) fail('الوحدة محجوزة بعد تاريخ نهايتك، لا يمكن التمديد');
    const eq = getE(db, b.equipmentId);
    const cost = eq.dailyPrice * extra;
    b.end = newEnd; b.days += extra; b.total += cost;
    tl(b, b.status, 'تمديد ' + extra + ' أيام (+' + cost + ' دج)', me.name);
    notify(db, 'admin', 'تمديد ' + b.code, me.name + ' مدّد ' + extra + ' أيام', 'booking');
    return { end: newEnd, cost };
  });

  def('rateBooking', ['client'], (db, me, a) => {
    const b = getB(db, a.id); if (b.userId !== me.id) fail('غير مسموح');
    if (!['returned', 'closed'].includes(b.status)) fail('يمكنك التقييم بعد الإرجاع');
    if (b.review) fail('تم التقييم مسبقاً');
    const stars = num(a.stars, 1, 5, 'التقييم');
    const r = { id: uid('r'), bookingId: b.id, equipmentId: b.equipmentId, userId: me.id, userName: me.name.split(' ')[0], stars, text: str(a.text, 500, 'التعليق'), at: now() };
    db.reviews.unshift(r); b.review = r.id;
    const eq = getE(db, b.equipmentId);
    eq.rating = Math.round(((eq.rating * eq.reviewsCount) + stars) / (eq.reviewsCount + 1) * 10) / 10; eq.reviewsCount++;
    me.points += 50;
    notify(db, me.id, 'شكراً على تقييمك ⭐', '+50 نقطة ولاء');
    return true;
  });

  def('submitKyc', ['client'], (db, me, a) => {
    const nin = str(a.nin, 18, 'رقم التعريف الوطني', true);
    if (!/^\d{18}$/.test(nin)) fail('رقم التعريف الوطني يتكون من 18 رقماً');
    me.kyc = { status: 'submitted', nin, idDoc: !!a.idDoc, selfie: !!a.selfie, proofAddress: !!a.proofAddress, rc: str(a.rc, 30, 'السجل التجاري'), at: now() };
    notify(db, 'admin', 'طلب توثيق هوية', me.name + ' أرسل وثائقه', 'kyc');
    audit(db, me, 'kyc_submit', '');
    return true;
  });

  def('requestPurchase', ['client'], (db, me, a) => {
    const eq = getE(db, a.equipmentId);
    if (!eq.brandId) fail('هذا المنتج غير مرتبط بشريك');
    if (db.leads.some(l => l.userId === me.id && l.equipmentId === eq.id && l.status === 'new')) fail('طلبك مسجّل مسبقاً، سيتصل بك الشريك');
    const l = { id: uid('l'), brandId: eq.brandId, equipmentId: eq.id, userId: me.id, name: me.name, phone: me.phone, commune: me.commune, at: now(), status: 'new', note: str(a.note, 300, 'ملاحظة'), consent: true };
    db.leads.unshift(l);
    me.points += 20;
    notify(db, me.id, 'تم إرسال طلبك للشريك', 'سيتواصل معك ممثل العلامة بعرض شراء خاص لزبائن EQUIPGO.');
    db.users.filter(u => u.role === 'partner' && u.brandId === eq.brandId).forEach(p => notify(db, p.id, 'عميل محتمل جديد 🔥', me.name + ' مهتم بشراء ' + eq.name, 'lead'));
    return true;
  });

  def('contact', ['public'], (db, me, a) => {
    db.contacts = db.contacts || [];
    if (db.contacts.length > 2000) fail('الخدمة مشغولة حالياً');
    const c = { id: uid('ct'), at: now(), kind: ['manufacturer', 'company', 'other'].includes(a.kind) ? a.kind : 'other', name: str(a.name, 80, 'الاسم', true), org: str(a.org, 100, 'المؤسسة'), phone: str(a.phone, 20, 'الهاتف', true), message: str(a.message, 600, 'الرسالة'), status: 'new' };
    db.contacts.unshift(c);
    notify(db, 'admin', c.kind === 'manufacturer' ? 'طلب شراكة من مصنّع 🤝' : 'طلب تواصل', c.name + (c.org ? ' — ' + c.org : ''), 'partner');
    return true;
  });

  def('readNotifs', ['client', 'admin', 'partner'], (db, me) => {
    db.notifications.forEach(n => { if (n.userId === me.id || (me.role === 'admin' && n.userId === 'admin')) n.read = true; });
    return true;
  });

  def('updateProfile', ['client', 'admin', 'partner'], (db, me, a) => {
    if (a.name) me.name = str(a.name, 80, 'الاسم', true);
    if (a.phone) { if (!/^0[5-7]\d{8}$/.test(a.phone)) fail('رقم الهاتف غير صالح'); me.phone = a.phone; }
    if (a.commune && commune(a.commune)) me.commune = a.commune;
    return true;
  });

  // ----- admin: booking lifecycle -----
  def('confirmBooking', ['admin'], (db, me, a) => {
    const b = getB(db, a.id); if (b.status !== 'pending') fail('الحجز ليس قيد الانتظار');
    b.status = 'confirmed'; tl(b, 'confirmed', str(a.note, 200, 'ملاحظة') || 'تمت المراجعة', me.name);
    notify(db, b.userId, 'تم تأكيد حجزك ' + b.code, 'كود الاستلام: ' + b.handoverOtp + ' — قدّمه للسائق عند التسليم.', 'booking');
    audit(db, me, 'confirm', b.code); return true;
  });
  def('assignDriver', ['admin'], (db, me, a) => {
    const b = getB(db, a.id);
    const d = db.drivers.find(x => x.id === a.driverId) || fail('السائق غير موجود');
    b.driver = d.id; b.route = a.route || b.route || null;
    tl(b, b.status, 'إسناد السائق ' + d.name, me.name);
    audit(db, me, 'assign_driver', b.code + ' → ' + d.name); return true;
  });
  def('dispatch', ['admin'], (db, me, a) => {
    const b = getB(db, a.id); if (b.status !== 'confirmed') fail('يجب تأكيد الحجز أولاً');
    if (b.deliveryMode === 'delivery') {
      if (!b.driver) fail('أسند سائقاً قبل الإرسال');
      b.status = 'out_for_delivery'; tl(b, b.status, 'خرجت المعدة للتوصيل', me.name);
      notify(db, b.userId, 'معدتك في الطريق 🚚', 'السائق ' + db.drivers.find(d => d.id === b.driver).name + ' في الطريق إليك. كود الاستلام: ' + b.handoverOtp, 'booking');
    } else {
      b.status = 'ready'; tl(b, b.status, 'جاهزة للاستلام من الوكالة', me.name);
      notify(db, b.userId, 'معدتك جاهزة', 'يمكنك استلامها من وكالة باتنة. كود الاستلام: ' + b.handoverOtp, 'booking');
    }
    const u = db.units.find(x => x.id === b.unitId); if (u) u.status = 'reserved';
    audit(db, me, 'dispatch', b.code); return true;
  });
  def('handover', ['admin'], (db, me, a) => {
    const b = getB(db, a.id); if (!['out_for_delivery', 'ready'].includes(b.status)) fail('الحجز ليس في مرحلة التسليم');
    if (String(a.otp) !== b.handoverOtp) fail('كود الاستلام غير صحيح — لا تسلّم المعدة');
    const checklist = a.checklist || {};
    const needed = ['serial', 'accessories', 'working', 'photos', 'idChecked'];
    const missing = needed.filter(k => !checklist[k]);
    if (missing.length) fail('أكمل قائمة الفحص قبل التسليم');
    if (b.deposit && !a.depositCollected) fail('يجب تحصيل مبلغ الضمان قبل التسليم');
    b.status = 'active'; b.handover = { at: now(), checklist, by: me.name, notes: str(a.notes, 300, 'ملاحظات') };
    b.payment.depositStatus = 'held';
    if (b.payment.method === 'cash') b.payment.status = 'paid';
    tl(b, 'active', 'تم التسليم بعد التحقق من الكود وقائمة الفحص', me.name);
    const u = db.units.find(x => x.id === b.unitId); if (u) u.status = 'rented';
    notify(db, b.userId, 'استلمت معدتك ✔', 'تاريخ الإرجاع: ' + b.end + '. سنذكّرك قبل يوم.', 'booking');
    audit(db, me, 'handover', b.code); return true;
  });
  def('processReturn', ['admin'], (db, me, a) => {
    const b = getB(db, a.id); if (b.status !== 'active') fail('الحجز غير نشط');
    const eq = getE(db, b.equipmentId);
    const retDate = isDate(a.date) ? a.date : today();
    const lateDays = Math.max(0, diffDays(b.end, retDate));
    const lateFee = Math.round(lateDays * eq.dailyPrice * db.settings.lateMultiplier);
    const damageFee = num(a.damageFee || 0, 0, 10000000, 'رسوم الضرر');
    const condition = num(a.condition || 5, 1, 5, 'الحالة');
    const withheld = Math.min(b.deposit, lateFee + damageFee);
    b.status = 'returned';
    b.returnInfo = { at: now(), date: retDate, lateDays, lateFee, damageFee, condition, notes: str(a.notes, 300, 'ملاحظات'), withheld, refunded: b.deposit - withheld, extraDue: Math.max(0, lateFee + damageFee - b.deposit), by: me.name };
    b.payment.depositStatus = withheld ? (withheld === b.deposit ? 'withheld' : 'partial') : 'released';
    tl(b, 'returned', 'تم الإرجاع' + (lateDays ? ' بتأخر ' + lateDays + ' يوم' : ' في الوقت') + (damageFee ? ' مع ضرر' : ''), me.name);
    const u = db.units.find(x => x.id === b.unitId);
    if (u) { u.status = condition <= 2 ? 'maintenance' : 'available'; u.condition = condition; u.rentals = (u.rentals || 0) + 1; }
    const client = db.users.find(x => x.id === b.userId);
    if (client) {
      if (!lateDays && !damageFee) adjustTrust(db, client, 5, 'إرجاع في الوقت بحالة جيدة ' + b.code);
      if (lateDays) adjustTrust(db, client, -Math.min(30, 5 + lateDays * 4), 'تأخر ' + lateDays + ' يوم ' + b.code);
      if (damageFee) adjustTrust(db, client, -15, 'ضرر في المعدة ' + b.code);
      client.points += b.quote.pointsEarned || 0;
      notify(db, client.id, 'تم إرجاع ' + eq.name, 'الضمان المسترجع: ' + b.returnInfo.refunded + ' دج. قيّم تجربتك واربح 50 نقطة!', 'booking');
    }
    audit(db, me, 'return', b.code + (lateDays ? ' late ' + lateDays : '')); return b.returnInfo;
  });
  def('closeBooking', ['admin'], (db, me, a) => {
    const b = getB(db, a.id); if (b.status !== 'returned') fail('يجب الإرجاع أولاً');
    b.status = 'closed'; tl(b, 'closed', 'تم إغلاق الملف', me.name); return true;
  });
  def('escalate', ['admin'], (db, me, a) => {
    const b = getB(db, a.id);
    const steps = ['sms', 'call', 'guarantor', 'formal_notice', 'legal'];
    b.escalation = (b.escalation || 0) + 1;
    const step = steps[Math.min(b.escalation - 1, steps.length - 1)];
    const labels = { sms: 'رسالة تذكير SMS', call: 'اتصال هاتفي', guarantor: 'إشعار الكفيل', formal_notice: 'إعذار رسمي (محضر قضائي)', legal: 'إيداع شكوى' };
    tl(b, b.status, 'تصعيد: ' + labels[step], me.name);
    notify(db, b.userId, '⚠️ تأخر في إرجاع المعدة ' + b.code, 'يرجى إرجاع المعدة فوراً. يتم احتساب غرامة ' + db.settings.lateMultiplier * 100 + '% من السعر اليومي عن كل يوم تأخير.', 'alert');
    if (step === 'legal') { const c = db.users.find(x => x.id === b.userId); if (c) { c.blacklisted = true; adjustTrust(db, c, -40, 'إجراء قانوني ' + b.code); } }
    audit(db, me, 'escalate', b.code + ' ' + step); return labels[step];
  });

  // ----- admin: users -----
  def('verifyKyc', ['admin'], (db, me, a) => {
    const u = getU(db, a.userId);
    if (!u.kyc || u.kyc.status === 'none') fail('لا توجد وثائق');
    u.kyc.status = a.approve ? 'verified' : 'rejected'; u.kyc.reviewedBy = me.name; u.kyc.reviewedAt = now();
    if (a.approve) adjustTrust(db, u, 10, 'توثيق الهوية');
    notify(db, u.id, a.approve ? 'تم توثيق هويتك ✔' : 'تم رفض الوثائق', a.approve ? 'تم تخفيض الضمان وفتح المعدات الثقيلة لك.' : 'يرجى إعادة إرسال وثائق واضحة.', 'kyc');
    db.bookings.filter(b => b.userId === u.id).forEach(b => { if (a.approve) b.flags = (b.flags || []).filter(f => f !== 'kyc_pending'); });
    audit(db, me, 'kyc_' + (a.approve ? 'ok' : 'ko'), u.email); return true;
  });
  def('setBlacklist', ['admin'], (db, me, a) => {
    const u = getU(db, a.userId); if (u.role !== 'client') fail('غير مسموح');
    u.blacklisted = !!a.value; u.blacklistReason = str(a.reason, 200, 'السبب');
    audit(db, me, a.value ? 'blacklist' : 'unblacklist', u.email); return true;
  });
  def('adjustTrust', ['admin'], (db, me, a) => {
    const u = getU(db, a.userId); adjustTrust(db, u, num(a.delta, -50, 50, 'القيمة'), str(a.reason, 120, 'السبب') || 'تعديل يدوي');
    audit(db, me, 'trust', u.email + ' ' + a.delta); return true;
  });

  // ----- admin: inventory -----
  def('saveEquipment', ['admin'], (db, me, a) => {
    let e = a.id ? getE(db, a.id) : null;
    const data = {
      name: str(a.name, 100, 'الاسم', true), nameFr: str(a.nameFr, 100, 'الاسم بالفرنسية'), categoryId: str(a.categoryId, 40, 'الفئة', true),
      brandId: a.brandId || null, dailyPrice: num(a.dailyPrice, 50, 1000000, 'السعر'), deposit: num(a.deposit, 0, 5000000, 'الضمان'),
      heavy: !!a.heavy, featured: !!a.featured, description: str(a.description, 800, 'الوصف'), specs: str(a.specs, 400, 'المواصفات'),
      icon: str(a.icon, 8, 'الأيقونة') || '🔧', accessories: str(a.accessories, 300, 'الملحقات'), salePrice: a.salePrice ? num(a.salePrice, 0, 50000000, 'سعر البيع') : null
    };
    if (!db.categories.some(c => c.id === data.categoryId)) fail('فئة غير صالحة');
    if (e) Object.assign(e, data);
    else { e = { id: uid('e'), ...data, rating: 0, reviewsCount: 0, views: 0, createdAt: now() }; db.equipment.push(e); }
    const addUnits = a.addUnits ? num(a.addUnits, 0, 50, 'الوحدات') : 0;
    for (let i = 0; i < addUnits; i++) newUnit(db, e, data.heavy);
    audit(db, me, 'equipment_save', e.name); return e.id;
  });
  function newUnit(db, e, gps) {
    const n = db.units.filter(u => u.equipmentId === e.id).length + 1;
    const u = { id: uid('un'), equipmentId: e.id, serial: 'EQ' + e.id.slice(-4).toUpperCase() + '-' + String(n).padStart(3, '0'), status: 'available', condition: 5, rentals: 0, depot: 'batna' };
    if (gps) u.gps = { trackerId: 'TRK-' + rnd(5), lat: COMMUNES[0].lat + (Math.random() - .5) * .01, lng: COMMUNES[0].lng + (Math.random() - .5) * .01, battery: 100, lastSeen: now(), inFence: true, engineHours: 0 };
    db.units.push(u); return u;
  }
  def('setUnit', ['admin'], (db, me, a) => {
    const u = db.units.find(x => x.id === a.id) || fail('الوحدة غير موجودة');
    if (a.status && ['available', 'maintenance', 'retired'].includes(a.status)) {
      if (['rented', 'reserved'].includes(u.status) && a.status !== 'available') fail('الوحدة مستأجرة حالياً');
      u.status = a.status; if (a.status === 'available') u.condition = Math.max(u.condition || 3, 4);
    }
    if (a.addGps && !u.gps) u.gps = { trackerId: 'TRK-' + rnd(5), lat: COMMUNES[0].lat, lng: COMMUNES[0].lng, battery: 100, lastSeen: now(), inFence: true, engineHours: 0 };
    audit(db, me, 'unit', u.serial + ' ' + (a.status || 'gps')); return true;
  });
  def('deleteEquipment', ['admin'], (db, me, a) => {
    const e = getE(db, a.id);
    if (db.bookings.some(b => b.equipmentId === e.id && BUSY.includes(b.status))) fail('توجد حجوزات مفتوحة لهذه المعدة');
    db.equipment = db.equipment.filter(x => x.id !== e.id); db.units = db.units.filter(u => u.equipmentId !== e.id);
    audit(db, me, 'equipment_delete', e.name); return true;
  });

  // ----- GPS simulation (in production: webhook from Teltonika/Concox trackers) -----
  def('gpsTick', ['admin'], (db) => {
    const alerts = [];
    db.units.filter(u => u.gps).forEach(u => {
      const b = db.bookings.find(x => x.unitId === u.id && ['active', 'out_for_delivery'].includes(x.status));
      const g = u.gps;
      let target = COMMUNES[0];
      if (b) target = commune(b.commune) || target;
      if (b && b.flags && b.flags.includes('gps_drift')) target = { lat: 35.95, lng: 5.15 }; // demo: unit leaving wilaya
      const k = b ? 0.18 : 0.5;
      g.lat += (target.lat - g.lat) * k + (Math.random() - .5) * (b ? .006 : .0008);
      g.lng += (target.lng - g.lng) * k + (Math.random() - .5) * (b ? .006 : .0008);
      g.speed = b ? Math.round(Math.random() * 40) : 0;
      g.battery = clamp(Math.round((g.battery - Math.random() * 0.6) * 10) / 10, 3, 100);
      if (b && b.status === 'active') g.engineHours = Math.round(((g.engineHours || 0) + Math.random() * 0.4) * 10) / 10;
      g.lastSeen = now();
      const was = g.inFence; g.inFence = inPolygon(g.lat, g.lng, GEOFENCE);
      if (was && !g.inFence) {
        const e = db.equipment.find(x => x.id === u.equipmentId);
        alerts.push(u.serial);
        notify(db, 'admin', '🚨 خروج من النطاق الجغرافي', (e ? e.name : '') + ' ' + u.serial + ' غادرت ولاية باتنة', 'alert');
        db.incidents.unshift({ id: uid('i'), at: now(), type: 'geofence', unitId: u.id, bookingId: b ? b.id : null, status: 'open', note: 'خروج من حدود الولاية' });
      }
    });
    return alerts;
  });
  def('resolveIncident', ['admin'], (db, me, a) => {
    const i = db.incidents.find(x => x.id === a.id) || fail('غير موجود'); i.status = 'resolved'; i.resolvedBy = me.name; return true;
  });

  // ----- partners & marketing -----
  def('saveBrand', ['admin'], (db, me, a) => {
    let br = a.id ? db.brands.find(x => x.id === a.id) : null;
    const data = {
      name: str(a.name, 60, 'الاسم', true), tagline: str(a.tagline, 120, 'الشعار'), color: /^#[0-9a-f]{6}$/i.test(a.color || '') ? a.color : '#0F766E',
      tier: ['platinum', 'gold', 'silver', 'prospect'].includes(a.tier) ? a.tier : 'prospect', model: str(a.model, 40, 'النموذج') || 'consignment',
      commission: num(a.commission || 0, 0, 60, 'العمولة'), contact: str(a.contact, 120, 'الاتصال'), country: str(a.country, 40, 'البلد')
    };
    if (br) Object.assign(br, data); else { br = { id: uid('br'), ...data, since: today() }; db.brands.push(br); }
    audit(db, me, 'brand', br.name); return br.id;
  });
  def('saveCampaign', ['admin'], (db, me, a) => {
    let c = a.id ? db.campaigns.find(x => x.id === a.id) : null;
    const data = {
      brandId: a.brandId || null, name: str(a.name, 80, 'الاسم', true), headline: str(a.headline, 140, 'العنوان', true),
      type: ['banner', 'featured', 'sms', 'trial'].includes(a.type) ? a.type : 'banner', equipmentIds: Array.isArray(a.equipmentIds) ? a.equipmentIds.slice(0, 20) : [],
      start: isDate(a.start) ? a.start : today(), end: isDate(a.end) ? a.end : addDays(today(), 30), budget: num(a.budget || 0, 0, 100000000, 'الميزانية'),
      status: a.status === 'paused' ? 'paused' : 'active', promoCode: str(a.promoCode, 20, 'الكود').toUpperCase() || null
    };
    if (c) Object.assign(c, data); else { c = { id: uid('c'), ...data, impressions: 0, clicks: 0, bookings: 0, createdAt: now() }; db.campaigns.push(c); }
    audit(db, me, 'campaign', c.name); return c.id;
  });
  def('savePromo', ['admin'], (db, me, a) => {
    const code = str(a.code, 20, 'الكود', true).toUpperCase();
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) fail('الكود: حروف لاتينية وأرقام فقط');
    let p = db.promos.find(x => x.code === code);
    const data = { code, type: a.type === 'fixed' ? 'fixed' : 'percent', value: num(a.value, 1, 100000, 'القيمة'), expires: isDate(a.expires) ? a.expires : null, maxUses: a.maxUses ? num(a.maxUses, 1, 100000, 'الاستخدامات') : null, minDays: a.minDays ? num(a.minDays, 1, 90, 'الأيام') : null, brandId: a.brandId || null, active: a.active !== false, public: !!a.public, label: str(a.label, 80, 'الوصف') };
    if (data.type === 'percent' && data.value > 90) fail('النسبة لا تتجاوز 90%');
    if (p) Object.assign(p, data); else db.promos.push({ ...data, uses: 0 });
    audit(db, me, 'promo', code); return code;
  });
  def('togglePromo', ['admin'], (db, me, a) => { const p = findPromo(db, a.code) || fail('غير موجود'); p.active = !p.active; return p.active; });
  def('broadcast', ['admin'], (db, me, a) => {
    const title = str(a.title, 80, 'العنوان', true), body = str(a.body, 300, 'النص', true);
    let targets = db.users.filter(u => u.role === 'client' && !u.blacklisted);
    if (a.segment === 'companies') targets = targets.filter(u => u.accountType === 'company');
    if (a.segment === 'gold') targets = targets.filter(u => u.trustScore >= 85);
    if (a.segment === 'inactive') targets = targets.filter(u => !db.bookings.some(b => b.userId === u.id && b.createdAt > addDays(today(), -30)));
    if (a.commune) targets = targets.filter(u => u.commune === a.commune);
    targets.forEach(u => notify(db, u.id, title, body, 'promo'));
    db.broadcasts.unshift({ id: uid('bc'), at: now(), title, body, segment: a.segment || 'all', channel: a.channel || 'app', count: targets.length, by: me.name });
    audit(db, me, 'broadcast', title + ' → ' + targets.length); return targets.length;
  });
  def('setLead', ['admin', 'partner'], (db, me, a) => {
    const l = db.leads.find(x => x.id === a.id) || fail('غير موجود');
    if (me.role === 'partner' && l.brandId !== me.brandId) fail('غير مسموح');
    if (['contacted', 'won', 'lost', 'new'].includes(a.status)) l.status = a.status;
    if (a.status === 'won') { l.saleAmount = a.saleAmount ? num(a.saleAmount, 0, 100000000, 'المبلغ') : null; }
    audit(db, me, 'lead', l.id + ' ' + l.status); return true;
  });
  def('partnerCampaignRequest', ['partner'], (db, me, a) => {
    const c = { id: uid('c'), brandId: me.brandId, name: str(a.name, 80, 'الاسم', true), headline: str(a.headline, 140, 'العنوان', true), type: ['banner', 'featured', 'sms', 'trial'].includes(a.type) ? a.type : 'banner', equipmentIds: [], start: isDate(a.start) ? a.start : today(), end: isDate(a.end) ? a.end : addDays(today(), 30), budget: num(a.budget || 0, 0, 100000000, 'الميزانية'), status: 'review', impressions: 0, clicks: 0, bookings: 0, createdAt: now() };
    db.campaigns.push(c);
    notify(db, 'admin', 'طلب حملة من شريك', c.name + ' (' + c.budget + ' دج)', 'partner');
    return c.id;
  });
  def('approveCampaign', ['admin'], (db, me, a) => { const c = db.campaigns.find(x => x.id === a.id) || fail('غير موجود'); c.status = a.approve ? 'active' : 'rejected'; return true; });
  def('toggleCampaign', ['admin'], (db, me, a) => { const c = db.campaigns.find(x => x.id === a.id) || fail('غير موجود'); c.status = c.status === 'active' ? 'paused' : 'active'; return c.status; });

  def('toggleWilaya', ['admin'], (db, me, a) => {
    const s = db.settings; const code = String(a.code);
    if (code === '05') fail('باتنة هي الولاية الأم');
    s.activeWilayas = s.activeWilayas.includes(code) ? s.activeWilayas.filter(x => x !== code) : [...s.activeWilayas, code];
    s.pipelineWilayas = (s.pipelineWilayas || []).filter(x => x !== code);
    audit(db, me, 'wilaya', code); return s.activeWilayas;
  });
  def('saveSettings', ['admin'], (db, me, a) => {
    const s = db.settings;
    if (a.deliveryBase != null) s.deliveryBase = num(a.deliveryBase, 0, 10000, 'سعر التوصيل');
    if (a.deliveryPerKm != null) s.deliveryPerKm = num(a.deliveryPerKm, 0, 500, 'سعر الكلم');
    if (a.lateMultiplier != null) s.lateMultiplier = num(a.lateMultiplier, 1, 5, 'معامل التأخير');
    if (a.autoConfirm != null) s.autoConfirm = !!a.autoConfirm;
    audit(db, me, 'settings', ''); return true;
  });

  // ---------- analytics ----------
  function brandStats(db, brandId) {
    const eqIds = db.equipment.filter(e => e.brandId === brandId).map(e => e.id);
    const bks = db.bookings.filter(b => eqIds.includes(b.equipmentId) && !['cancelled', 'rejected'].includes(b.status));
    const camps = db.campaigns.filter(c => c.brandId === brandId);
    const leads = db.leads.filter(l => l.brandId === brandId);
    const users = new Set(bks.map(b => b.userId));
    const byEq = eqIds.map(id => {
      const e = db.equipment.find(x => x.id === id);
      const eb = bks.filter(b => b.equipmentId === id);
      return { id, name: e.name, icon: e.icon, rentals: eb.length, days: eb.reduce((s, b) => s + b.days, 0), revenue: eb.reduce((s, b) => s + b.total, 0), views: e.views || 0, rating: e.rating, reviews: e.reviewsCount, leads: leads.filter(l => l.equipmentId === id).length };
    });
    const byCommune = {};
    bks.forEach(b => { byCommune[b.commune] = (byCommune[b.commune] || 0) + 1; });
    return {
      brandId, products: eqIds.length, units: db.units.filter(u => eqIds.includes(u.equipmentId)).length,
      rentals: bks.length, rentalDays: bks.reduce((s, b) => s + b.days, 0), revenue: bks.reduce((s, b) => s + b.total, 0),
      uniqueCustomers: users.size, companies: [...users].filter(id => { const u = db.users.find(x => x.id === id); return u && u.accountType === 'company'; }).length,
      views: byEq.reduce((s, e) => s + e.views, 0), impressions: camps.reduce((s, c) => s + c.impressions, 0), clicks: camps.reduce((s, c) => s + c.clicks, 0),
      leads: leads.length, leadsWon: leads.filter(l => l.status === 'won').length, salesFromLeads: leads.reduce((s, l) => s + (l.saleAmount || 0), 0),
      avgRating: byEq.filter(e => e.reviews).length ? Math.round(byEq.filter(e => e.reviews).reduce((s, e) => s + e.rating, 0) / byEq.filter(e => e.reviews).length * 10) / 10 : 0,
      byEquipment: byEq, byCommune, campaigns: camps
    };
  }
  function kpis(db) {
    const t = today();
    const valid = db.bookings.filter(b => !['cancelled', 'rejected'].includes(b.status));
    const active = db.bookings.filter(b => b.status === 'active');
    const overdue = active.filter(b => b.end < t);
    const month = valid.filter(b => b.createdAt.slice(0, 7) === t.slice(0, 7));
    const rentable = db.units.filter(u => u.status !== 'retired').length;
    const rentedNow = db.units.filter(u => ['rented'].includes(u.status)).length;
    const series = [];
    for (let i = 29; i >= 0; i--) { const d = addDays(t, -i); series.push({ date: d, revenue: valid.filter(b => b.createdAt.slice(0, 10) === d).reduce((s, b) => s + b.total, 0), count: valid.filter(b => b.createdAt.slice(0, 10) === d).length }); }
    const byCat = db.categories.map(c => { const ids = db.equipment.filter(e => e.categoryId === c.id).map(e => e.id); const bb = valid.filter(b => ids.includes(b.equipmentId)); return { id: c.id, name: c.name, icon: c.icon, count: bb.length, revenue: bb.reduce((s, b) => s + b.total, 0) }; }).sort((a, b) => b.revenue - a.revenue);
    const byCommune = COMMUNES.map(c => { const bb = valid.filter(b => b.commune === c.id); return { id: c.id, name: c.ar, count: bb.length, revenue: bb.reduce((s, b) => s + b.total, 0) }; }).filter(x => x.count).sort((a, b) => b.count - a.count);
    return {
      revenueTotal: valid.reduce((s, b) => s + b.total, 0), revenueMonth: month.reduce((s, b) => s + b.total, 0), bookingsMonth: month.length,
      active: active.length, overdue: overdue.length, pending: db.bookings.filter(b => b.status === 'pending').length,
      toDeliver: db.bookings.filter(b => ['confirmed', 'out_for_delivery', 'ready'].includes(b.status)).length,
      depositsHeld: db.bookings.filter(b => b.payment && b.payment.depositStatus === 'held').reduce((s, b) => s + b.deposit, 0),
      utilization: rentable ? Math.round(rentedNow / rentable * 100) : 0, units: rentable, rentedNow,
      clients: db.users.filter(u => u.role === 'client').length, companies: db.users.filter(u => u.role === 'client' && u.accountType === 'company').length,
      kycPending: db.users.filter(u => u.kyc && u.kyc.status === 'submitted').length,
      returnRate: (() => { const r = db.bookings.filter(b => b.returnInfo); return r.length ? Math.round(r.filter(b => !b.returnInfo.lateDays).length / r.length * 100) : 100; })(),
      avgRating: (() => { const e = db.equipment.filter(x => x.reviewsCount); return e.length ? Math.round(e.reduce((s, x) => s + x.rating, 0) / e.length * 10) / 10 : 0; })(),
      leads: db.leads.length, openIncidents: db.incidents.filter(i => i.status === 'open').length,
      series, byCat, byCommune
    };
  }

  // ---------- role-filtered view ----------
  function view(db, me) {
    const t = today();
    const pub = {
      today: t, settings: { deliveryBase: db.settings.deliveryBase, deliveryPerKm: db.settings.deliveryPerKm, lateMultiplier: db.settings.lateMultiplier, activeWilayas: db.settings.activeWilayas, pipelineWilayas: db.settings.pipelineWilayas, autoConfirm: db.settings.autoConfirm },
      wilayas: WILAYAS, communes: COMMUNES, geofence: GEOFENCE, categories: db.categories,
      brands: db.brands.filter(b => b.tier !== 'prospect').map(b => ({ id: b.id, name: b.name, tagline: b.tagline, color: b.color, tier: b.tier })),
      equipment: db.equipment, units: db.units.map(u => ({ id: u.id, equipmentId: u.equipmentId, status: u.status, gps: !!u.gps })),
      busy: busyRanges(db),
      reviews: db.reviews.slice(0, 200).map(r => ({ id: r.id, equipmentId: r.equipmentId, userName: r.userName, stars: r.stars, text: r.text, at: r.at })),
      campaigns: db.campaigns.filter(c => c.status === 'active' && c.start <= t && c.end >= t).map(c => ({ id: c.id, brandId: c.brandId, name: c.name, headline: c.headline, type: c.type, equipmentIds: c.equipmentIds, promoCode: c.promoCode, end: c.end })),
      publicPromos: db.promos.filter(p => p.public && p.active).map(p => ({ code: p.code, label: p.label, type: p.type, value: p.value, brandId: p.brandId })),
      stats: { clients: db.users.filter(u => u.role === 'client').length, rentals: db.bookings.filter(b => ['returned', 'closed'].includes(b.status)).length, units: db.units.length, communes: COMMUNES.length }
    };
    if (!me) return pub;
    pub.me = publicUser(me);
    pub.notifications = db.notifications.filter(n => n.userId === me.id || (me.role === 'admin' && n.userId === 'admin')).slice(0, 60);
    if (me.role === 'client') {
      pub.myBookings = db.bookings.filter(b => b.userId === me.id).map(b => ({ ...b, returnOtp: b.status === 'active' ? b.returnOtp : undefined }));
    }
    if (me.role === 'partner') {
      pub.brand = db.brands.find(b => b.id === me.brandId);
      pub.partnerStats = brandStats(db, me.brandId);
      pub.leads = db.leads.filter(l => l.brandId === me.brandId);
    }
    if (me.role === 'admin') {
      pub.admin = {
        users: db.users.map(publicUser), bookings: db.bookings, units: db.units, brands: db.brands, campaigns: db.campaigns, promos: db.promos,
        leads: db.leads, drivers: db.drivers, incidents: db.incidents, contacts: db.contacts || [], audit: db.audit.slice(0, 200), broadcasts: db.broadcasts, settings: db.settings,
        kpis: kpis(db), brandStats: db.brands.map(b => ({ ...brandStats(db, b.id), name: b.name, color: b.color, tier: b.tier }))
      };
    }
    return pub;
  }

  function run(db, me, action, args) {
    const def = A[action];
    if (!def) fail('عملية غير معروفة');
    if (!def.roles.includes('public')) {
      if (!me) fail('يجب تسجيل الدخول');
      if (!def.roles.includes(me.role)) fail('ليست لديك صلاحية لهذه العملية');
    }
    return def.fn(db, me, args || {});
  }

  // ---------- seed (demo data for Batna) ----------
  function seed(hashFn) {
    const t = today();
    const db = {
      version: 1, users: [], categories: [], brands: [], equipment: [], units: [], bookings: [], reviews: [], promos: [],
      campaigns: [], leads: [], notifications: [], audit: [], incidents: [], broadcasts: [],
      drivers: [
        { id: 'd1', name: 'رياض بن علي', phone: '0661 22 33 44', vehicle: 'Hyundai H100 — 05-123', zone: 'باتنة / تازولت / فسديس' },
        { id: 'd2', name: 'كمال سعدي', phone: '0770 55 66 77', vehicle: 'Renault Master — 05-456', zone: 'عين التوتة / بريكة / نقاوس' },
        { id: 'd3', name: 'سليم مرزوقي', phone: '0550 88 99 00', vehicle: 'Peugeot Partner — 05-789', zone: 'أريس / تيمقاد / الشمرة' }
      ],
      settings: { deliveryBase: 300, deliveryPerKm: 12, lateMultiplier: 1.5, autoConfirm: true, activeWilayas: ['05'], pipelineWilayas: ['07', '40', '04', '19', '25'] }
    };
    db.categories = [
      ['drill', 'الثقب والتكسير', 'Perçage & démolition', '🛠️', '#0EA5E9'],
      ['cut', 'القطع والجلخ', 'Coupe & meulage', '⚙️', '#F97316'],
      ['concrete', 'الخرسانة والبناء', 'Béton & maçonnerie', '🧱', '#A16207'],
      ['weld', 'اللحام', 'Soudure', '🔥', '#DC2626'],
      ['power', 'المولدات والضاغطات', 'Groupes & compresseurs', '⚡', '#CA8A04'],
      ['clean', 'التنظيف', 'Nettoyage', '💧', '#0891B2'],
      ['garden', 'البستنة', 'Jardinage', '🌿', '#16A34A'],
      ['access', 'السقالات والسلالم', 'Échafaudage & accès', '🪜', '#7C3AED'],
      ['measure', 'القياس والليزر', 'Mesure & laser', '📐', '#DB2777'],
      ['hand', 'العدة اليدوية', 'Outillage à main', '🔩', '#475569'],
      ['heavy', 'المعدات الثقيلة', 'Engins & matériel lourd', '🚜', '#B45309']
    ].map(([id, name, fr, icon, color]) => ({ id, name, fr, icon, color }));

    db.brands = [
      { id: 'br_volt', name: 'VoltPro', tagline: 'أدوات كهربائية احترافية', color: '#E11D48', tier: 'gold', model: 'consignment', commission: 25, contact: 'partners@voltpro.example', country: 'شريك تجريبي', since: addDays(t, -120) },
      { id: 'br_forge', name: 'ForgeMax', tagline: 'لحام، ضاغطات ومولدات', color: '#2563EB', tier: 'silver', model: 'sponsored', commission: 20, contact: 'b2b@forgemax.example', country: 'شريك تجريبي', since: addDays(t, -60) },
      { id: 'br_clef', name: 'ClefLine', tagline: 'مفاتيح وعدة يدوية دقيقة', color: '#059669', tier: 'silver', model: 'consignment', commission: 30, contact: 'trade@clefline.example', country: 'شريك تجريبي', since: addDays(t, -45) },
      { id: 'br_aqua', name: 'AquaJet', tagline: 'حلول التنظيف بالضغط', color: '#0891B2', tier: 'prospect', model: 'trial', commission: 15, contact: 'contact@aquajet.example', country: 'في التفاوض', since: t }
    ];

    const eqData = [
      // id, name, fr, cat, brand, daily, deposit, units, icon, heavy, featured, sale, specs, accessories
      ['drill1', 'مثقاب كهربائي 800 واط', 'Perceuse à percussion 800W', 'drill', 'br_volt', 700, 5000, 5, '🔩', 0, 1, 14500, '800W • 0-3000 tr/min • mandrin 13mm', 'علبة رؤوس ثقب، مقبض جانبي'],
      ['sds1', 'مثقاب تكسير SDS-Plus 1050 واط', 'Perforateur SDS-Plus 1050W', 'drill', 'br_volt', 1500, 12000, 4, '🛠️', 0, 1, 32000, '1050W • 3.5 J • 3 modes', 'رؤوس SDS، حقيبة، نظارات'],
      ['jack1', 'مطرقة هدم 15 كغ', 'Marteau-piqueur 15kg', 'drill', 'br_volt', 3500, 30000, 2, '⛏️', 0, 0, 78000, '1500W • 45 J • HEX 30', 'إزميل مسطح ومدبب، قفازات'],
      ['grind1', 'جلاخة 125 مم', 'Meuleuse 125mm 900W', 'cut', 'br_volt', 600, 4000, 6, '⚙️', 0, 0, 9800, '900W • 11000 tr/min', 'أقراص قطع ×5، واقي'],
      ['grind2', 'جلاخة كبيرة 230 مم', 'Meuleuse 230mm 2400W', 'cut', 'br_volt', 900, 7000, 3, '⚙️', 0, 0, 18500, '2400W • 6500 tr/min', 'أقراص ×3، مقبض'],
      ['saw1', 'منشار دائري 1400 واط', 'Scie circulaire 1400W', 'cut', 'br_volt', 1200, 9000, 3, '🪚', 0, 1, 21000, '1400W • lame 190mm • 65mm', 'شفرة خشب، دليل موازي'],
      ['tile1', 'آلة قطع البلاط 800 مم', 'Coupe-carrelage électrique', 'cut', null, 1400, 12000, 2, '🔲', 0, 0, null, '800W • coupe 800mm • refroidissement eau', 'قرص ماسي'],
      ['mixer1', 'خلاطة خرسانة 160 لتر', 'Bétonnière 160L', 'concrete', null, 2500, 20000, 4, '🧱', 0, 1, null, '650W • 160L • roues', '—'],
      ['vib1', 'هزاز خرسانة', 'Vibreur à béton 2.2kW', 'concrete', 'br_forge', 1800, 15000, 2, '〰️', 0, 0, 42000, '2200W • aiguille 38mm × 4m', 'خرطوم 4 م'],
      ['plate1', 'صفيحة دك هزازة', 'Plaque vibrante 90kg', 'concrete', 'br_forge', 3000, 35000, 2, '🟫', 1, 0, 165000, 'Moteur essence 5.5 HP • 90kg', 'خزان وقود'],
      ['weld1', 'آلة لحام إنفرتر 200A', 'Poste à souder Inverter 200A', 'weld', 'br_forge', 1500, 12000, 4, '🔥', 0, 1, 28000, '200A • MMA • 230V', 'قناع، ملقط، كابل أرضي'],
      ['mig1', 'آلة لحام MIG 250A', 'Poste MIG-MAG 250A', 'weld', 'br_forge', 2800, 30000, 2, '🔥', 0, 0, 89000, '250A • fil 0.8-1.0 • gaz', 'منظم غاز، بكرة سلك'],
      ['gen1', 'مولد كهربائي 3.5 كيلوفولت أمبير', 'Groupe électrogène 3.5kVA', 'power', 'br_forge', 3000, 35000, 3, '⚡', 1, 1, 95000, 'Essence • 3.5kVA • 11h autonomie', 'كابل تمديد 20 م'],
      ['comp1', 'ضاغط هواء 50 لتر', 'Compresseur 50L 2HP', 'power', 'br_forge', 1800, 15000, 3, '🎈', 0, 0, 36000, '2HP • 8 bar • 50L', 'مسدس نفخ، خرطوم'],
      ['hp1', 'مضخة تنظيف بالضغط 150 بار', 'Nettoyeur haute pression 150 bar', 'clean', 'br_aqua', 1500, 10000, 3, '💧', 0, 0, 34000, '2100W • 150 bar • 450 L/h', 'رأس دوار، خرطوم 8 م'],
      ['vac1', 'مكنسة ورشة صناعية', 'Aspirateur de chantier 30L', 'clean', null, 900, 6000, 3, '🌀', 0, 0, null, '1400W • 30L • eau & poussière', 'فلتر إضافي'],
      ['brush1', 'آلة قص الأعشاب', 'Débroussailleuse thermique 52cc', 'garden', null, 1500, 12000, 3, '🌿', 0, 0, null, '52cc • harnais • fil + lame', 'خوذة حماية'],
      ['scaf1', 'سقالة متحركة 6 م', 'Échafaudage roulant 6m', 'access', null, 1200, 15000, 4, '🏗️', 0, 0, null, 'Hauteur 6m • plateforme 1.8m • roues freinées', 'حواجز حماية'],
      ['ladder1', 'سلم ألمنيوم 3 أجزاء', 'Échelle alu 3 plans 3×9', 'access', null, 500, 4000, 5, '🪜', 0, 0, null, '3 × 9 marches • 7.5m', '—'],
      ['laser1', 'ميزان ليزر خطي', 'Niveau laser croix 360°', 'measure', 'br_volt', 1200, 10000, 3, '📐', 0, 1, 24000, '3×360° • vert • 30m', 'حامل ثلاثي، نظارات'],
      ['keys1', 'طقم مفاتيح احترافي 120 قطعة', 'Coffret clés & douilles 120 pcs', 'hand', 'br_clef', 400, 3000, 6, '🔧', 0, 1, 12500, 'Chrome-vanadium • 1/4" & 1/2"', 'حقيبة معدنية'],
      ['keys2', 'طقم مفاتيح عزم', 'Clé dynamométrique 40-210 Nm', 'hand', 'br_clef', 500, 4000, 3, '🔩', 0, 0, 9500, '40-210 Nm • précision ±4%', '—'],
      ['loader1', 'آلة تحميل صغيرة', 'Mini-chargeuse compacte', 'heavy', null, 15000, 250000, 2, '🚜', 1, 1, null, 'Diesel 50HP • godet 0.4m³ • opérateur en option', 'دلو، شوكة'],
      ['mini1', 'حفارة صغيرة 1.7 طن', 'Mini-pelle 1.7T', 'heavy', null, 18000, 300000, 1, '🏗️', 1, 0, null, '1.7T • profondeur 2.3m • 3 godets', '3 دلاء']
    ];
    const descs = {
      drill: 'مثالية لأعمال الكهرباء، التركيب والثقب في الخشب والحديد والآجر.', cut: 'للقطع الدقيق والآمن في ورشات البناء والحدادة.',
      concrete: 'لتسريع أشغال البناء والصب ورفع جودة الخرسانة.', weld: 'لأعمال الحدادة والتلحيم في الورشة أو الموقع.',
      power: 'طاقة موثوقة في المواقع بدون كهرباء أو للأدوات الهوائية.', clean: 'لتنظيف الواجهات، الساحات والورشات بقوة.',
      garden: 'لتنظيف الحدائق والأراضي بسرعة.', access: 'للعمل في المرتفعات بأمان وفق معايير السلامة.', measure: 'لتسوية دقيقة في التبليط والجبس والتركيب.',
      hand: 'عدة يدوية بجودة احترافية للميكانيك والصيانة.', heavy: 'معدات ثقيلة مجهزة بجهاز تتبع GPS وتتطلب كفيلاً وهوية موثقة.'
    };
    eqData.forEach(([id, name, fr, cat, brand, daily, dep, n, icon, heavy, featured, sale, specs, acc]) => {
      const e = { id: 'e_' + id, name, nameFr: fr, categoryId: cat, brandId: brand, dailyPrice: daily, deposit: dep, icon, heavy: !!heavy, featured: !!featured, salePrice: sale, specs, accessories: acc, description: descs[cat], rating: 0, reviewsCount: 0, views: 20 + Math.floor(Math.random() * 300), createdAt: addDays(t, -150) + 'T08:00:00.000Z' };
      db.equipment.push(e);
      for (let i = 0; i < n; i++) newUnit(db, e, heavy || (daily >= 2500 && i === 0));
    });

    const mk = (role, name, email, pw, extra) => { const u = { id: 'u_' + email.split('@')[0], role, name, email, phone: '0661000000', passHash: hashFn(pw), accountType: 'individual', company: '', commune: 'batna', wilaya: '05', kyc: { status: 'none' }, trustScore: 60, trustHistory: [], points: 0, referralCode: 'EQ' + rnd(5), blacklisted: false, createdAt: addDays(t, -100) + 'T09:00:00.000Z', ...extra }; db.users.push(u); return u; };
    mk('admin', 'مدير EQUIPGO', 'admin@equipgo.dz', 'Admin@2026', { phone: '0661000001' });
    const client = mk('client', 'يوسف بن عمر', 'client@equipgo.dz', 'Client@2026', { phone: '0661234567', commune: 'batna', kyc: { status: 'verified', nin: '109990000000000001', idDoc: true, selfie: true, proofAddress: true, at: addDays(t, -80) }, trustScore: 78, points: 640, referralCode: 'EQ10520' });
    mk('partner', 'مسؤول شراكات VoltPro', 'partner@equipgo.dz', 'Partner@2026', { brandId: 'br_volt', phone: '0661000003' });
    const people = [
      ['أمين بوزيد', 'individual', '', 'tazoult', 'verified', 88], ['سارة خالدي', 'individual', '', 'batna', 'verified', 72],
      ['مؤسسة الأوراس للبناء', 'company', 'SARL Aurès Bâtiment', 'batna', 'verified', 91], ['نبيل رحماني', 'individual', '', 'ain-touta', 'submitted', 60],
      ['شركة بريكة للأشغال', 'company', 'EURL Barika Travaux', 'barika', 'verified', 83], ['مراد تواتي', 'individual', '', 'arris', 'none', 45],
      ['حمزة زروال', 'individual', '', 'merouana', 'verified', 67], ['ورشة النجاح للحدادة', 'company', 'Atelier En-Nadjah', 'fesdis', 'submitted', 70],
      ['إسماعيل قاسمي', 'individual', '', 'ngaous', 'none', 33], ['رضا مزيان', 'individual', '', 'timgad', 'verified', 76]
    ];
    const clients = [client];
    people.forEach(([name, type, company, com, kyc, score], i) => {
      const u = mk('client', name, 'client' + (i + 2) + '@demo.dz', 'Demo@2026x', { accountType: type, company, commune: com, phone: '06' + rnd(8), kyc: { status: kyc, nin: kyc !== 'none' ? '1099' + rnd(14) : undefined, idDoc: kyc !== 'none', selfie: kyc !== 'none', proofAddress: kyc !== 'none', rc: type === 'company' ? '05/00-' + rnd(7) + 'B' + rnd(2) : '' }, trustScore: score, points: Math.floor(Math.random() * 900) });
      if (score < 40) { u.blacklisted = false; u.trustHistory.push({ at: addDays(t, -20), delta: -21, reason: 'تأخر 4 أيام', score }); }
      clients.push(u);
    });

    db.promos = [
      { code: 'BATNA10', type: 'percent', value: 10, expires: addDays(t, 60), maxUses: 500, minDays: null, brandId: null, active: true, public: true, label: 'إطلاق باتنة: -10% على كل الكراء', uses: 37 },
      { code: 'VOLT20', type: 'percent', value: 20, expires: addDays(t, 30), maxUses: 200, minDays: 2, brandId: 'br_volt', active: true, public: true, label: 'VoltPro: -20% لمدة يومين فأكثر', uses: 18 },
      { code: 'PRO2026', type: 'fixed', value: 1500, expires: addDays(t, 90), maxUses: null, minDays: 5, brandId: null, active: true, public: false, label: 'للمؤسسات: 1500 دج خصم', uses: 6 }
    ];
    db.campaigns = [
      { id: 'c_volt', brandId: 'br_volt', name: 'جرّب قبل أن تشتري — VoltPro', headline: 'جرّب أدوات VoltPro الاحترافية بـ -20% واحصل على عرض شراء حصري', type: 'trial', equipmentIds: ['e_sds1', 'e_drill1', 'e_laser1'], start: addDays(t, -20), end: addDays(t, 25), budget: 150000, status: 'active', promoCode: 'VOLT20', impressions: 4830, clicks: 612, bookings: 41, createdAt: addDays(t, -20) },
      { id: 'c_forge', brandId: 'br_forge', name: 'موسم الحدادة — ForgeMax', headline: 'آلات لحام ForgeMax متوفرة في كل بلديات باتنة مع توصيل في نفس اليوم', type: 'featured', equipmentIds: ['e_weld1', 'e_mig1', 'e_gen1'], start: addDays(t, -10), end: addDays(t, 35), budget: 90000, status: 'active', promoCode: null, impressions: 2210, clicks: 280, bookings: 17, createdAt: addDays(t, -10) },
      { id: 'c_clef', brandId: 'br_clef', name: 'مفاتيح ClefLine للميكانيكيين', headline: 'طقم 120 قطعة بـ 400 دج لليوم فقط', type: 'banner', equipmentIds: ['e_keys1'], start: addDays(t, -40), end: addDays(t, -5), budget: 40000, status: 'active', promoCode: null, impressions: 3100, clicks: 190, bookings: 22, createdAt: addDays(t, -40) }
    ];

    // historical bookings
    const statusOf = (start, end) => end < t ? 'closed' : start <= t ? 'active' : 'confirmed';
    const reviewsTxt = ['معدة نظيفة وتعمل بشكل ممتاز، التوصيل كان سريعاً', 'خدمة احترافية والسعر مناسب جداً', 'وفّرت علي شراء آلة لا أحتاجها إلا نادراً', 'السائق كان محترماً وشرح لي طريقة الاستعمال', 'جيدة لكن البطارية تحتاج تغيير', 'أنصح بها للحرفيين، الضمان استرجعته كاملاً'];
    let k = 0;
    for (let i = 0; i < 46; i++) {
      const eq = db.equipment[(i * 7) % db.equipment.length];
      const cl = clients[1 + (i % (clients.length - 1))];
      const startOff = -58 + Math.floor(i * 1.3);
      const days = 1 + (i % 5) + (eq.heavy ? 1 : 0);
      const start = addDays(t, startOff), end = addDays(start, days - 1);
      const units = db.units.filter(u => u.equipmentId === eq.id);
      const unit = units.find(u => !db.bookings.some(b => b.unitId === u.id && overlaps(start, end, b.start, b.end) && b.status !== 'cancelled'));
      if (!unit) continue;
      const st = statusOf(start, end);
      if (st !== 'closed') continue; // keep history clean; current ones added below
      const q = { days, rate: eq.dailyPrice, base: eq.dailyPrice * days, durationDiscount: days >= 3 ? Math.round(eq.dailyPrice * days * .05) : 0, promoDiscount: 0, deliveryFee: i % 2 ? deliveryFee(db, cl.commune).fee * 2 : 0, deposit: round50(eq.deposit * depositFactor(cl)), pointsEarned: 0 };
      q.total = q.base - q.durationDiscount + q.deliveryFee; q.pointsEarned = Math.floor(q.total / 100);
      const late = i % 11 === 3 ? 2 : 0;
      const b = { id: 'b_h' + i, code: 'EQ-' + (300100 + i), userId: cl.id, equipmentId: eq.id, unitId: unit.id, start, end, days, commune: i % 2 ? cl.commune : 'batna', address: '', deliveryMode: i % 2 ? 'delivery' : 'pickup', deliverySlot: 'morning', quote: q, total: q.total, deposit: q.deposit, payment: { method: ['cash', 'cib', 'edahabia', 'baridimob'][i % 4], status: 'paid', depositStatus: late ? 'partial' : 'released' }, guarantor: null, contract: { signedName: cl.name, at: start, version: 'v2.1' }, handoverOtp: rnd(4), returnOtp: rnd(4), status: 'closed', driver: i % 2 ? 'd' + (1 + i % 3) : null, timeline: [{ at: addDays(start, -1) + 'T10:00:00.000Z', status: 'pending', note: 'إنشاء الحجز' }, { at: start + 'T09:00:00.000Z', status: 'active', note: 'التسليم' }, { at: addDays(end, late) + 'T17:00:00.000Z', status: 'returned', note: 'الإرجاع' }], createdAt: addDays(start, -1) + 'T10:00:00.000Z', flags: [], campaignId: null };
      const lf = late * eq.dailyPrice * 1.5;
      b.returnInfo = { at: addDays(end, late) + 'T17:00:00.000Z', date: addDays(end, late), lateDays: late, lateFee: lf, damageFee: 0, condition: late ? 4 : 5, withheld: Math.min(lf, b.deposit), refunded: b.deposit - Math.min(lf, b.deposit), extraDue: 0 };
      if (i % 3 !== 2) { const r = { id: 'r_' + i, bookingId: b.id, equipmentId: eq.id, userId: cl.id, userName: cl.name.split(' ')[0], stars: [5, 5, 4, 5, 4, 3][k % 6], text: reviewsTxt[k % 6], at: addDays(end, 1) + 'T12:00:00.000Z' }; k++; db.reviews.push(r); b.review = r.id; eq.rating = Math.round(((eq.rating * eq.reviewsCount) + r.stars) / (eq.reviewsCount + 1) * 10) / 10; eq.reviewsCount++; }
      unit.rentals = (unit.rentals || 0) + 1;
      db.bookings.push(b);
    }
    db.reviews.sort((a, b) => b.at.localeCompare(a.at));

    // current bookings (live operations)
    const live = (id, eqId, cl, s, e, status, mode, extra) => {
      const eq = db.equipment.find(x => x.id === eqId);
      const unit = db.units.find(u => u.equipmentId === eqId && !db.bookings.some(b => b.unitId === u.id && BUSY.includes(b.status)));
      const days = diffDays(s, e) + 1;
      const com = mode === 'delivery' ? cl.commune : 'batna';
      const q = { days, rate: eq.dailyPrice, base: eq.dailyPrice * days, durationRate: 0, durationDiscount: days >= 3 ? Math.round(eq.dailyPrice * days * (days >= 7 ? .15 : .05)) : 0, promoDiscount: 0, deliveryMode: mode, deliveryFee: mode === 'delivery' ? deliveryFee(db, com).fee * 2 : 0, deposit: round50(eq.deposit * depositFactor(cl)), pointsEarned: 0 };
      q.total = q.base - q.durationDiscount + q.deliveryFee; q.pointsEarned = Math.floor(q.total / 100);
      const b = { id: id, code: 'EQ-' + rnd(6), userId: cl.id, equipmentId: eqId, unitId: unit.id, start: s, end: e, days, commune: com, address: mode === 'delivery' ? 'حي 500 مسكن، عمارة 12' : '', deliveryMode: mode, deliverySlot: 'morning', quote: q, total: q.total, deposit: q.deposit, payment: { method: 'cash', status: status === 'active' ? 'paid' : 'due_on_delivery', depositStatus: status === 'active' ? 'held' : 'pending' }, guarantor: eq.heavy ? { name: 'عبد القادر بن عمر', phone: '0662 11 22 33', nin: '' } : null, contract: { signedName: cl.name, at: addDays(s, -1), version: 'v2.1' }, handoverOtp: rnd(4), returnOtp: rnd(4), status, driver: null, timeline: [{ at: addDays(s, -2) + 'T10:00:00.000Z', status: 'pending', note: 'تم إنشاء الحجز وتوقيع العقد', by: cl.name }], createdAt: addDays(s, -2) + 'T10:00:00.000Z', flags: [], campaignId: null, ...extra };
      if (status !== 'pending') b.timeline.push({ at: addDays(s, -1) + 'T11:00:00.000Z', status: 'confirmed', note: 'تأكيد', by: 'مدير EQUIPGO' });
      if (status === 'active') { b.timeline.push({ at: s + 'T09:30:00.000Z', status: 'active', note: 'تم التسليم بعد التحقق من الكود وقائمة الفحص', by: 'رياض بن علي' }); b.handover = { at: s + 'T09:30:00.000Z', checklist: { serial: 1, accessories: 1, working: 1, photos: 1, idChecked: 1 } }; unit.status = 'rented'; }
      else unit.status = 'reserved';
      db.bookings.push(b); return b;
    };
    const C = clients;
    live('b_live1', 'e_sds1', C[0], addDays(t, -1), addDays(t, 2), 'active', 'delivery', { driver: 'd1' });
    live('b_live2', 'e_loader1', C[3], addDays(t, -3), addDays(t, 4), 'active', 'delivery', { driver: 'd2' });
    live('b_live3', 'e_gen1', C[9], addDays(t, -6), addDays(t, -2), 'active', 'delivery', { driver: 'd3', flags: ['gps_drift'] }); // overdue + drifting
    live('b_live4', 'e_mixer1', C[5], addDays(t, -2), addDays(t, 3), 'active', 'delivery', { driver: 'd2' });
    live('b_live5', 'e_weld1', C[1], t, addDays(t, 1), 'confirmed', 'delivery', { driver: 'd1' });
    live('b_live6', 'e_hp1', C[2], t, addDays(t, 2), 'confirmed', 'delivery', {});
    live('b_live7', 'e_scaf1', C[7], addDays(t, 1), addDays(t, 8), 'confirmed', 'delivery', {});
    live('b_live8', 'e_jack1', C[4], addDays(t, 1), addDays(t, 2), 'pending', 'pickup', { flags: ['kyc_pending'] });
    live('b_live9', 'e_plate1', C[8], addDays(t, 2), addDays(t, 4), 'pending', 'delivery', { flags: ['kyc_pending', 'low_trust'] });
    live('b_live10', 'e_laser1', C[0], addDays(t, 5), addDays(t, 7), 'confirmed', 'pickup', {});
    live('b_live11', 'e_mig1', C[3], addDays(t, -4), addDays(t, 1), 'active', 'delivery', { driver: 'd1' });
    // place GPS of active heavy units near their commune
    db.bookings.filter(b => b.status === 'active').forEach(b => { const u = db.units.find(x => x.id === b.unitId); const c = commune(b.commune); if (u && u.gps && c) { u.gps.lat = c.lat + .004; u.gps.lng = c.lng - .003; u.gps.engineHours = 6 + Math.round(Math.random() * 20); u.gps.battery = 60 + Math.round(Math.random() * 35); } });
    const drift = db.units.find(u => u.id === db.bookings.find(b => b.id === 'b_live3').unitId);
    if (drift && drift.gps) { drift.gps.lat = 35.74; drift.gps.lng = 5.42; } else if (drift) { drift.gps = { trackerId: 'TRK-' + rnd(5), lat: 35.74, lng: 5.42, battery: 41, lastSeen: now(), inFence: true, engineHours: 31 }; }

    db.leads = [
      { id: 'l1', brandId: 'br_volt', equipmentId: 'e_sds1', userId: C[3].id, name: C[3].name, phone: C[3].phone, commune: C[3].commune, at: addDays(t, -6) + 'T10:00:00.000Z', status: 'won', saleAmount: 64000, note: 'نحتاج 2 وحدات للورشة', consent: true },
      { id: 'l2', brandId: 'br_volt', equipmentId: 'e_laser1', userId: C[1].id, name: C[1].name, phone: C[1].phone, commune: C[1].commune, at: addDays(t, -3) + 'T10:00:00.000Z', status: 'contacted', note: '', consent: true },
      { id: 'l3', brandId: 'br_forge', equipmentId: 'e_weld1', userId: C[8].id, name: C[8].name, phone: C[8].phone, commune: C[8].commune, at: addDays(t, -2) + 'T10:00:00.000Z', status: 'new', note: 'أريد الدفع بالتقسيط', consent: true },
      { id: 'l4', brandId: 'br_volt', equipmentId: 'e_drill1', userId: C[2].id, name: C[2].name, phone: C[2].phone, commune: C[2].commune, at: addDays(t, -1) + 'T10:00:00.000Z', status: 'new', note: '', consent: true },
      { id: 'l5', brandId: 'br_clef', equipmentId: 'e_keys1', userId: C[5].id, name: C[5].name, phone: C[5].phone, commune: C[5].commune, at: addDays(t, -9) + 'T10:00:00.000Z', status: 'won', saleAmount: 12500, note: '', consent: true }
    ];
    db.incidents = [{ id: 'i1', at: addDays(t, -1) + 'T15:00:00.000Z', type: 'overdue', unitId: drift ? drift.id : null, bookingId: 'b_live3', status: 'open', note: 'تأخر في الإرجاع — المولد لم يُرجع' }];
    notify(db, 'admin', '⚠️ حجز متأخر', 'المولد الكهربائي (' + C[9].name + ') متأخر عن موعد الإرجاع', 'alert');
    notify(db, 'admin', 'طلب توثيق هوية', 'نبيل رحماني أرسل وثائقه', 'kyc');
    notify(db, C[0].id, 'مرحباً يوسف 👋', 'لديك 640 نقطة ولاء = خصم حتى 20% على حجزك القادم.', 'promo');
    notify(db, C[0].id, 'عرض VoltPro', 'جرّب المثقاب SDS-Plus بـ -20% بالكود VOLT20', 'promo');
    audit(db, null, 'seed', 'Initial demo data — Batna pilot');
    return db;
  }

  return {
    today, addDays, diffDays, isDate, uid, WILAYAS, COMMUNES, GEOFENCE, BUSY, inPolygon, haversine, commune, deliveryFee, tierOf, depositFactor,
    freeUnits, availabilityCalendar, quote, view, run, seed, createUser, publicUser, kpis, brandStats, actions: Object.keys(A)
  };
});
