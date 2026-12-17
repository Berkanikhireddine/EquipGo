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

  const mediaId = v => typeof v === 'string' && /^[A-Za-z0-9_.:-]{3,120}$/.test(v) ? v : null;
  const mediaList = (v, max) => Array.isArray(v) ? v.map(mediaId).filter(Boolean).slice(0, max) : [];
  def('submitKyc', ['client'], (db, me, a) => {
    const nin = str(a.nin, 18, 'رقم التعريف الوطني', true);
    if (!/^\d{18}$/.test(nin)) fail('رقم التعريف الوطني يتكون من 18 رقماً');
    const docs = { idFront: mediaId(a.idFront), idBack: mediaId(a.idBack), selfie: mediaId(a.selfie), proofAddress: mediaId(a.proofAddress), rcDoc: mediaId(a.rcDoc) };
    if (!docs.idFront || !docs.idBack) fail('أرفق صورة بطاقة التعريف (الوجهين)');
    if (!docs.selfie) fail('أرفق صورة شخصية');
    if (!docs.proofAddress) fail('أرفق شهادة الإقامة أو فاتورة');
    if (me.accountType === 'company' && !docs.rcDoc) fail('أرفق نسخة السجل التجاري');
    me.kyc = { status: 'submitted', nin, docs, idDoc: true, selfie: true, proofAddress: true, rc: str(a.rc, 30, 'السجل التجاري'), at: now() };
    notify(db, 'admin', 'طلب توثيق هوية', me.name + ' أرسل وثائقه', 'kyc');
    audit(db, me, 'kyc_submit', Object.values(docs).filter(Boolean).length + ' docs');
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
    const needed = ['serial', 'accessories', 'working', 'idChecked'];
    const photos = mediaList(a.photos, 8);
    if (photos.length < 2) fail('التقط صورتين على الأقل للمعدة عند التسليم');
    const missing = needed.filter(k => !checklist[k]);
    if (missing.length) fail('أكمل قائمة الفحص قبل التسليم');
    if (b.deposit && !a.depositCollected) fail('يجب تحصيل مبلغ الضمان قبل التسليم');
    b.status = 'active'; b.handover = { at: now(), checklist: { ...checklist, photos: photos.length }, photos, by: me.name, notes: str(a.notes, 300, 'ملاحظات') };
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
    const photos = mediaList(a.photos, 8);
    if (damageFee > 0 && !photos.length) fail('أرفق صوراً للضرر قبل احتساب رسومه');
    const withheld = Math.min(b.deposit, lateFee + damageFee);
    b.status = 'returned';
    b.returnInfo = { at: now(), photos, date: retDate, lateDays, lateFee, damageFee, condition, notes: str(a.notes, 300, 'ملاحظات'), withheld, refunded: b.deposit - withheld, extraDue: Math.max(0, lateFee + damageFee - b.deposit), by: me.name };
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
      icon: str(a.icon, 20, 'الأيقونة') || 'wrench', ref: str(a.ref, 40, 'المرجع'), images: Array.isArray(a.images) ? a.images.filter(x => typeof x === 'string' && x.length < 200).slice(0, 8) : (e ? e.images || [] : []), accessories: str(a.accessories, 300, 'الملحقات'), salePrice: a.salePrice ? num(a.salePrice, 0, 50000000, 'سعر البيع') : null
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
      commission: num(a.commission || 0, 0, 60, 'العمولة'), contact: str(a.contact, 120, 'الاتصال'), country: str(a.country, 60, 'البلد'), description: str(a.description, 600, 'الوصف'), logo: typeof a.logo === 'string' && a.logo.length < 200 ? a.logo : (br ? br.logo || null : null)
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
    if (a.demoBar != null) s.demoBar = !!a.demoBar;
    audit(db, me, 'settings', ''); return true;
  });

  def('saveContent', ['admin'], (db, me, a) => {
    const c = a.lang === 'fr' ? (db.contentFr || (db.contentFr = JSON.parse(JSON.stringify(DEFAULT_CONTENT_FR)))) : (db.content || (db.content = {}));
    const textKeys = ['heroBadge', 'heroTitle', 'heroSub', 'shieldTitle', 'shieldSub', 'b2bTitle', 'b2bSub', 'companyTitle', 'companySub', 'about', 'address', 'phone', 'email', 'agency'];
    textKeys.forEach(k => { if (a[k] != null) c[k] = str(a[k], 600, k); });
    const listKeys = { steps: ['t', 'd'], shield: ['i', 't', 'd'], b2bModels: ['i', 't', 'd', 'p'] };
    Object.entries(listKeys).forEach(([k, fields]) => {
      if (Array.isArray(a[k])) c[k] = a[k].slice(0, 12).map(o => { const r = {}; fields.forEach(f => r[f] = str(o[f], 400, k)); return r; }).filter(o => o.t);
    });
    if (Array.isArray(a.b2bBenefits)) c.b2bBenefits = a.b2bBenefits.slice(0, 12).map(x => str(x, 300, 'b2b')).filter(Boolean);
    if (Array.isArray(a.contract)) c.contract = a.contract.slice(0, 15).map(x => str(x, 400, 'contract')).filter(Boolean);
    audit(db, me, 'content' + (a.lang === 'fr' ? '_fr' : ''), Object.keys(a).filter(k => k[0] !== '_' && k !== 'lang').join(','));
    return true;
  });
  def('saveDriver', ['admin'], (db, me, a) => {
    let d = a.id ? db.drivers.find(x => x.id === a.id) : null;
    const data = { name: str(a.name, 80, 'الاسم', true), phone: str(a.phone, 20, 'الهاتف', true), vehicle: str(a.vehicle, 80, 'المركبة'), zone: str(a.zone, 120, 'المنطقة'), active: a.active !== false };
    if (d) Object.assign(d, data); else { d = { id: uid('d'), ...data, createdAt: now() }; db.drivers.push(d); }
    audit(db, me, 'driver', d.name); return d.id;
  });
  def('deleteDriver', ['admin'], (db, me, a) => {
    if (db.bookings.some(b => b.driver === a.id && ['confirmed', 'out_for_delivery'].includes(b.status))) fail('السائق مُسند لعمليات جارية');
    db.drivers = db.drivers.filter(x => x.id !== a.id); audit(db, me, 'driver_delete', a.id); return true;
  });
  def('createAccount', ['admin'], (db, me, a, ctx) => {
    if (!ctx.hash) fail('غير متاح');
    const role = ['partner', 'admin', 'client'].includes(a.role) ? a.role : 'client';
    if (role === 'partner' && !db.brands.some(b => b.id === a.brandId)) fail('اختر العلامة');
    const u = createUser(db, { ...a, phone: a.phone || '0660000000' }, ctx.hash);
    u.role = role; if (role === 'partner') u.brandId = a.brandId;
    audit(db, me, 'account_create', u.email + ' (' + role + ')'); return u.id;
  });
  def('setUserRole', ['admin'], (db, me, a) => {
    const u = getU(db, a.userId); if (u.id === me.id) fail('لا يمكنك تغيير دورك');
    if (!['client', 'partner', 'admin'].includes(a.role)) fail('دور غير صالح');
    u.role = a.role; if (a.role === 'partner') u.brandId = a.brandId || u.brandId;
    audit(db, me, 'role', u.email + ' → ' + a.role); return true;
  });

  // GPS data from a real tracker (server webhook) — updates the unit and checks the geofence
  function gpsUpdate(db, trackerId, p) {
    const u = db.units.find(x => x.gps && x.gps.trackerId === trackerId); if (!u) return null;
    const g = u.gps, was = g.inFence !== false;
    g.lat = num(p.lat, -90, 90, 'lat'); g.lng = num(p.lng, -180, 180, 'lng');
    if (p.battery != null) g.battery = num(p.battery, 0, 100, 'battery');
    if (p.speed != null) g.speed = num(p.speed, 0, 400, 'speed');
    if (p.engineHours != null) g.engineHours = num(p.engineHours, 0, 1e6, 'hours');
    g.lastSeen = now(); g.inFence = inPolygon(g.lat, g.lng, GEOFENCE);
    if (was && !g.inFence) {
      const b = db.bookings.find(x => x.unitId === u.id && x.status === 'active');
      notify(db, 'admin', '🚨 خروج من النطاق الجغرافي', u.serial + ' غادرت ولاية باتنة', 'alert');
      db.incidents.unshift({ id: uid('i'), at: now(), type: 'geofence', unitId: u.id, bookingId: b ? b.id : null, status: 'open', note: 'خروج ' + u.serial + ' من حدود الولاية' });
    }
    return u;
  }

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
      today: t, content: db.content || DEFAULT_CONTENT, contentFr: db.contentFr || DEFAULT_CONTENT_FR, settings: { demoBar: db.settings.demoBar !== false, deliveryBase: db.settings.deliveryBase, deliveryPerKm: db.settings.deliveryPerKm, lateMultiplier: db.settings.lateMultiplier, activeWilayas: db.settings.activeWilayas, pipelineWilayas: db.settings.pipelineWilayas, autoConfirm: db.settings.autoConfirm },
      wilayas: WILAYAS, communes: COMMUNES, geofence: GEOFENCE, categories: db.categories,
      brands: db.brands.filter(b => b.tier !== 'prospect').map(b => ({ id: b.id, name: b.name, tagline: b.tagline, color: b.color, tier: b.tier, logo: b.logo || null, description: b.description || '' })),
      equipment: db.equipment, units: db.units.map(u => ({ id: u.id, equipmentId: u.equipmentId, status: u.status, gps: !!u.gps })),
      busy: busyRanges(db),
      reviews: db.reviews.slice(0, 200).map(r => ({ id: r.id, equipmentId: r.equipmentId, userName: r.userName, stars: r.stars, text: r.text, at: r.at })),
      campaigns: db.campaigns.filter(c => c.status === 'active' && c.start <= t && c.end >= t).map(c => ({ id: c.id, brandId: c.brandId, name: c.name, headline: c.headline, type: c.type, equipmentIds: c.equipmentIds, promoCode: c.promoCode, end: c.end })),
      publicPromos: db.promos.filter(p => p.public && p.active).map(p => ({ code: p.code, label: p.label, type: p.type, value: p.value, brandId: p.brandId })),
      stats: { campaigns: { impressions: db.campaigns.reduce((s, c) => s + (c.impressions || 0), 0), clicks: db.campaigns.reduce((s, c) => s + (c.clicks || 0), 0), bookings: db.campaigns.reduce((s, c) => s + (c.bookings || 0), 0) }, leads: db.leads.length, returnRate: kpis(db).returnRate, returnsCount: db.bookings.filter(b => b.returnInfo).length, clients: db.users.filter(u => u.role === 'client').length, rentals: db.bookings.filter(b => ['returned', 'closed'].includes(b.status)).length, units: db.units.length, communes: COMMUNES.length }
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

  function run(db, me, action, args, ctx) {
    const def = A[action];
    if (!def) fail('عملية غير معروفة');
    if (!def.roles.includes('public')) {
      if (!me) fail('يجب تسجيل الدخول');
      if (!def.roles.includes(me.role)) fail('ليست لديك صلاحية لهذه العملية');
    }
    return def.fn(db, me, args || {}, ctx || {});
  }

  // ---------- seed: real catalogue only (no fabricated activity) ----------
  const DEFAULT_CONTENT = {
    heroBadge: 'الإطلاق الرسمي في ولاية باتنة',
    heroTitle: 'لا تشترِ المعدة… اكرِها باليوم.',
    heroSub: 'معدات كهربائية وعدة احترافية من علامات Crown وTotal وDeWalt/Stanley (Soficlef) للحرفيين، المقاولين، المؤسسات والأفراد. توصيل إلى بلديتك، ضمان شفاف، وعقد إلكتروني في دقيقتين.',
    steps: [
      { t: 'اختر معدتك', d: 'السعر اليومي، التوفر الحقيقي بالتاريخ، وتقييمات الزبائن بعد كل كراء.' },
      { t: 'حدّد منطقتك وتاريخك', d: 'توصيل إلى بلديتك أو استلام من الوكالة، مع حساب فوري للتكلفة.' },
      { t: 'وقّع العقد إلكترونياً', d: 'توثيق الهوية مرة واحدة، والدفع نقداً أو CIB أو الذهبية أو BaridiMob.' },
      { t: 'استلم بالكود وأرجِع', d: 'تسليم بكود سري وقائمة فحص، واسترجاع الضمان عند الإرجاع السليم.' }
    ],
    shieldTitle: '8 طبقات تضمن رجوع كل معدة',
    shieldSub: 'نظام إدارة مخاطر يجعل الكراء آمناً لنا، وللمُصنّعين والموزعين الذين يأتمنوننا على منتجاتهم.',
    shield: [
      { i: 'id', t: 'توثيق الهوية KYC', d: 'بطاقة التعريف البيومترية، صورة شخصية، إثبات السكن، والسجل التجاري للمؤسسات.' },
      { i: 'money', t: 'ضمان مالي ذكي', d: 'مبلغ الضمان يتكيّف آلياً مع درجة ثقة الزبون: من -50% إلى ×2.' },
      { i: 'pen', t: 'عقد إلكتروني', d: 'عقد كراء موقّع إلكترونياً بشروط واضحة وغرامة تأخير محددة.' },
      { i: 'users', t: 'كفيل للمعدات الثقيلة', d: 'المعدات عالية القيمة تتطلب كفيلاً وهوية موثقة.' },
      { i: 'gps', t: 'تتبع GPS وسياج جغرافي', d: 'إنذار فوري إذا خرجت المعدة من حدود الولاية، مع عداد ساعات التشغيل.' },
      { i: 'lock', t: 'تسليم بكود OTP', d: 'لا تُسلَّم أي معدة بدون الكود السري وقائمة فحص مصوّرة.' },
      { i: 'star', t: 'نظام تنقيط الزبائن', d: 'كل إرجاع في الوقت يرفع الدرجة، والتأخير يخفضها ويحدّ من الحجوزات.' },
      { i: 'scale', t: 'تصعيد آلي', d: 'تذكير SMS ← اتصال ← إشعار الكفيل ← إعذار ← إجراء قانوني + قائمة سوداء.' }
    ],
    b2bTitle: 'قناة توزيع وتسويق جديدة لمُصنّعي وموزّعي المعدات في الجزائر',
    b2bSub: 'الحرفي الجزائري يجرّب قبل أن يشتري. نضع منتجاتكم بين يديه، نقيس الطلب الحقيقي، ونحوّل المهتمين إلى مشترين لكم.',
    b2bModels: [
      { i: 'box', t: 'الإيداع واقتسام المداخيل', d: 'يزوّدنا الشريك بالمعدات، نُكريها ونقتسم المداخيل. المنتج يعمل ويُرى يومياً في الورشات.', p: 'اقتسام 25% – 35%' },
      { i: 'star', t: 'الظهور المموّل', d: 'المنتجات في أعلى نتائج البحث والصفحة الرئيسية وإشعارات الحرفيين المستهدفين.', p: 'اشتراك شهري أو بالحملة' },
      { i: 'repeat', t: 'جرّب قبل أن تشتري', d: 'كل زبون أعجبته المعدة يُرسل للشريك كعميل محتمل مؤهل، بموافقته.', p: 'عمولة على كل بيع' },
      { i: 'chart', t: 'تقارير بيانات السوق', d: 'ما يطلبه الحرفيون، في أي بلدية، وفي أي موسم: بيانات حقيقية لقرارات التوزيع.', p: 'تقرير شهري لكل شريك' }
    ],
    b2bBenefits: ['بوابة شريك خاصة: الكراءات، المداخيل، المشاهدات، النقرات والعملاء المحتملون لحظياً', 'حماية كاملة للمنتجات: توثيق الهوية، ضمان، عقد، GPS على المعدات الثقيلة', 'صيانة دورية وسجل حالة لكل وحدة بالرقم التسلسلي', 'تقييمات حقيقية من الحرفيين بعد كل كراء', 'أكواد خصم وحملات خاصة بكل علامة', 'توسع وطني: باتنة ← الولايات المجاورة ← 58 ولاية'],
    companyTitle: 'حساب مؤسسة بضمان مخفّض',
    companySub: 'ضمان أقل بـ 25%، أولوية الحجز، فوترة شهرية، وتقارير استهلاك لكل ورشة. سجّل مؤسستك بالسجل التجاري.',
    about: 'منصة جزائرية لكراء المعدات الكهربائية والعدة للحرفيين، المؤسسات والأفراد. انطلاقاً من باتنة نحو 58 ولاية.',
    address: 'باتنة، الجزائر', phone: '', email: 'contact@equipgo.dz', agency: 'وكالة EQUIPGO — باتنة',
    contract: ['يدفع الزبون ضماناً يُسترجع عند إرجاع المعدة سليمة وفي الوقت.', 'كل يوم تأخير يُحتسب بغرامة محددة من السعر اليومي وتُخصم من الضمان.', 'يلتزم الزبون باستعمال المعدة داخل الولاية؛ المعدات الثقيلة مجهزة بجهاز تتبع GPS.', 'أي ضرر ناتج عن سوء الاستعمال يتحمله الزبون حسب تقرير الفحص عند الإرجاع.', 'يُسلّم الزبون كود الاستلام للسائق شخصياً، ويُعدّ ذلك توقيعاً على محضر التسليم.', 'في حال عدم الإرجاع، يحق لـ EQUIPGO اتخاذ الإجراءات القانونية وإدراج الزبون في القائمة السوداء.']
  };

  const DEFAULT_CONTENT_FR = {
    heroBadge: 'Lancement officiel dans la wilaya de Batna',
    heroTitle: "N'achetez plus le matériel… louez-le à la journée.",
    heroSub: "Outillage électrique et matériel professionnel des marques Crown, Total et DeWalt/Stanley (Soficlef) pour les artisans, entrepreneurs, entreprises et particuliers. Livraison dans votre commune, caution transparente et contrat électronique en deux minutes.",
    steps: [
      { t: 'Choisissez votre matériel', d: 'Prix journalier, disponibilité réelle par date et avis des clients après chaque location.' },
      { t: 'Indiquez votre commune et vos dates', d: "Livraison dans votre commune ou retrait en agence, avec calcul immédiat du coût." },
      { t: 'Signez le contrat en ligne', d: "Vérification d'identité une seule fois, paiement en espèces, CIB, Edahabia ou BaridiMob." },
      { t: 'Recevez avec le code, puis restituez', d: 'Remise avec un code secret et une liste de contrôle, caution restituée après un retour en bon état.' }
    ],
    shieldTitle: '8 niveaux de protection pour garantir le retour de chaque équipement',
    shieldSub: 'Un système de gestion des risques qui sécurise la location pour nous, et pour les fabricants et distributeurs qui nous confient leurs produits.',
    shield: [
      { i: 'id', t: "Vérification d'identité (KYC)", d: "Carte d'identité biométrique, photo, justificatif de domicile et registre du commerce pour les entreprises." },
      { i: 'money', t: 'Caution intelligente', d: 'Le montant de la caution s’adapte au score de confiance du client : de -50 % à ×2.' },
      { i: 'pen', t: 'Contrat électronique', d: 'Contrat de location signé en ligne, avec des conditions claires et une pénalité de retard définie.' },
      { i: 'users', t: 'Garant pour le matériel lourd', d: 'Le matériel de grande valeur exige un garant et une identité vérifiée.' },
      { i: 'gps', t: 'Suivi GPS et géorepérage', d: 'Alerte immédiate si un équipement quitte la wilaya, avec compteur d’heures de fonctionnement.' },
      { i: 'lock', t: 'Remise avec code OTP', d: 'Aucun équipement n’est remis sans le code secret et une liste de contrôle photographiée.' },
      { i: 'star', t: 'Notation des clients', d: 'Chaque retour à temps augmente le score ; un retard le diminue et limite les réservations.' },
      { i: 'scale', t: 'Escalade automatique', d: 'SMS de rappel → appel → garant → mise en demeure → action en justice + liste noire.' }
    ],
    b2bTitle: 'Un nouveau canal de distribution et de marketing pour les fabricants et distributeurs de matériel en Algérie',
    b2bSub: "L'artisan algérien essaie avant d'acheter. Nous mettons vos produits entre ses mains, mesurons la demande réelle et transformons les intéressés en acheteurs pour vous.",
    b2bModels: [
      { i: 'box', t: 'Dépôt-vente et partage des revenus', d: 'Le partenaire fournit le matériel, nous le louons et partageons les revenus. Le produit est utilisé et vu chaque jour sur les chantiers.', p: 'Part de 25 % à 35 %' },
      { i: 'star', t: 'Visibilité sponsorisée', d: 'Produits en tête des recherches, sur la page d’accueil et dans les notifications aux artisans ciblés.', p: 'Abonnement mensuel ou par campagne' },
      { i: 'repeat', t: "Essayer avant d'acheter", d: 'Chaque client satisfait est transmis au partenaire comme prospect qualifié, avec son accord.', p: 'Commission sur chaque vente' },
      { i: 'chart', t: 'Données du marché', d: 'Ce que demandent les artisans, dans quelle commune et à quelle saison : des données réelles pour vos décisions de distribution.', p: 'Rapport mensuel par partenaire' }
    ],
    b2bBenefits: ['Portail partenaire dédié : locations, revenus, vues, clics et prospects en temps réel', "Protection complète des produits : vérification d'identité, caution, contrat, GPS sur le matériel lourd", 'Maintenance régulière et historique de chaque unité par numéro de série', 'Avis réels des artisans après chaque location', 'Codes promo et campagnes dédiés à chaque marque', 'Expansion nationale : Batna → wilayas voisines → 58 wilayas'],
    companyTitle: 'Compte entreprise avec caution réduite',
    companySub: 'Caution réduite de 25 %, priorité de réservation, facturation mensuelle et rapports de consommation par chantier. Inscrivez votre entreprise avec son registre du commerce.',
    about: "Plateforme algérienne de location d'outillage électrique et de matériel pour les artisans, les entreprises et les particuliers. De Batna vers les 58 wilayas.",
    address: 'Batna, Algérie', phone: '', email: 'contact@equipgo.dz', agency: 'Agence EQUIPGO — Batna',
    contract: ['Le client verse une caution restituée lorsque le matériel est rendu en bon état et à temps.', 'Chaque jour de retard entraîne une pénalité calculée sur le prix journalier et déduite de la caution.', "Le client s'engage à utiliser le matériel dans la wilaya ; le matériel lourd est équipé d'une balise GPS.", "Tout dommage dû à une mauvaise utilisation est à la charge du client selon le rapport d'inspection au retour.", 'Le client remet personnellement le code de retrait au chauffeur, ce qui vaut signature du procès-verbal de remise.', "En cas de non-restitution, EQUIPGO peut engager des poursuites judiciaires et inscrire le client sur la liste noire."]
  };

  function seed(hashFn) {
    const t = today();
    const db = {
      version: 2, users: [], categories: [], brands: [], equipment: [], units: [], bookings: [], reviews: [], promos: [],
      campaigns: [], leads: [], notifications: [], audit: [], incidents: [], broadcasts: [], drivers: [], contacts: [],
      content: JSON.parse(JSON.stringify(DEFAULT_CONTENT)), contentFr: JSON.parse(JSON.stringify(DEFAULT_CONTENT_FR)),
      settings: { deliveryBase: 300, deliveryPerKm: 12, lateMultiplier: 1.5, autoConfirm: true, demoBar: true, activeWilayas: ['05'], pipelineWilayas: ['07', '40', '04', '19', '25'], depot: 'batna' }
    };
    db.categories = [
      ['drill', 'الثقب والتكسير', 'Perçage & démolition', 'sds', '#0369A1'],
      ['cut', 'القطع والجلخ', 'Coupe & meulage', 'grinder', '#C2410C'],
      ['wood', 'النجارة والصنفرة', 'Bois & ponçage', 'sander', '#A16207'],
      ['measure', 'القياس والليزر', 'Mesure & laser', 'laser', '#BE185D'],
      ['fix', 'الشدّ والتثبيت', 'Vissage & serrage', 'impact', '#4338CA'],
      ['concrete', 'الخرسانة والبناء', 'Béton & maçonnerie', 'mixer', '#78716C'],
      ['weld', 'اللحام', 'Soudure', 'welder', '#B91C1C'],
      ['power', 'المولدات والضاغطات', 'Groupes & compresseurs', 'generator', '#B45309'],
      ['clean', 'التنظيف', 'Nettoyage', 'washer', '#0E7490'],
      ['access', 'السقالات والسلالم', 'Échafaudage & accès', 'scaffold', '#6D28D9'],
      ['hand', 'العدة اليدوية', 'Outillage à main', 'wrench', '#334155'],
      ['heavy', 'المعدات الثقيلة', 'Engins & matériel lourd', 'loader', '#92400E']
    ].map(([id, name, fr, icon, color]) => ({ id, name, fr, icon, color }));

    db.brands = [
      { id: 'br_crown', name: 'CROWN', tagline: 'أدوات كهربائية للحرفيين والمحترفين', color: '#C8102E', tier: 'gold', model: 'consignment', commission: 25, contact: '', country: 'شريك', since: t, logo: null, description: 'علامة أدوات كهربائية واسعة الانتشار في السوق الجزائرية: مثاقب، مثاقب تكسير، أدوات قياس بالليزر وأدوات الصنفرة.' },
      { id: 'br_total', name: 'TOTAL', tagline: 'حلول متكاملة في الأدوات الكهربائية واليدوية', color: '#F2A900', tier: 'gold', model: 'consignment', commission: 25, contact: '', country: 'شريك', since: t, logo: null, description: 'علامة أدوات بكتالوج واسع من الأدوات الكهربائية واليدوية والملحقات، موجهة للمحترفين والهواة.' },
      { id: 'br_soficlef', name: 'SOFICLEF', tagline: 'الموزع الجزائري لـ DeWalt وStanley وBlack+Decker', color: '#1F3A93', tier: 'platinum', model: 'consignment', commission: 25, contact: '', country: 'الجزائر — بومرداس', since: t, logo: null, description: 'مؤسسة جزائرية تأسست سنة 1994، وقّعت شراكة مع Stanley Black & Decker لتسويق أدوات DeWalt وStanley وBlack+Decker في الجزائر.' }
    ];

    // id, name(ar), name(fr), cat, brand, ref, daily, deposit, units, icon, heavy, featured, specs, accessories
    const P = [
      ['ct10065', 'مثقاب بالطرق 600 واط', 'Perceuse à percussion 600W 13mm', 'drill', 'br_crown', 'CT10065', 500, 3000, 4, 'drill', 0, 1, '600W • mandrin 13 mm • percussion', 'مقبض جانبي، محدد العمق'],
      ['ct10129', 'مثقاب بالطرق 750 واط', 'Perceuse à percussion 750W 13mm', 'drill', 'br_crown', 'CT10129', 600, 3500, 3, 'drill', 0, 0, '750W • mandrin 13 mm • percussion', 'مقبض جانبي'],
      ['ct18182', 'مثقاب تكسير 800 واط', 'Marteau perforateur 800W', 'drill', 'br_crown', 'CT18182-BMC', 1200, 9000, 3, 'sds', 0, 1, '800W • SDS-plus • coffret', 'حقيبة، رؤوس SDS'],
      ['ct12018', 'مفك صدمي كهربائي 900 واط', 'Clé à choc électrique 900W 320Nm 1/2"', 'fix', 'br_crown', 'CT12018', 1000, 8000, 2, 'impact', 0, 0, '900W • 320 Nm • carré 1/2"', 'لقم'],
      ['ct44047', 'ميزان ليزر خطّان أخضر 30 م', 'Niveau laser autonivelant 2 lignes vert 30m', 'measure', 'br_crown', 'CT44047', 1000, 9000, 2, 'laser', 0, 1, '2 lignes • vert • 30 m • autonivelant', 'حامل'],
      ['ct44031', 'مقياس مسافة ليزر 100 م', 'Télémètre laser 100m', 'measure', 'br_crown', 'CT44031', 500, 5000, 2, 'measure', 0, 0, 'Portée 100 m', 'غلاف'],
      ['ct13609', 'آلة صنفرة الجدران 750 واط', 'Ponceuse murale 750W 180mm', 'wood', 'br_crown', 'CT13609', 1500, 12000, 2, 'sander', 0, 1, '750W • plateau 180 mm', 'أقراص صنفرة، خرطوم شفط'],
      ['ct11020', 'آلة تفريز (روتر) 430 واط', 'Affleureuse 430W 6mm', 'wood', 'br_crown', 'CT11020', 700, 5000, 2, 'router', 0, 0, '430W • pince 6 mm', 'دليل'],
      ['th308268', 'مثقاب تكسير 800 واط', 'Perforateur 800W', 'drill', 'br_total', 'TH308268', 1200, 9000, 3, 'sds', 0, 1, '800W • SDS-plus', 'رؤوس ثقب، حقيبة'],
      ['th110286', 'مثقاب تكسير 1050 واط', 'Perforateur 1050W + 2 burins + 3 forets', 'drill', 'br_total', 'TH110286', 1500, 12000, 3, 'sds', 0, 0, '1050W • SDS-plus • 2 burins, 3 forets', 'إزميلان، 3 رؤوس'],
      ['th118366', 'مثقاب تكسير ثقيل 1800 واط', 'Perforateur 1800W 36mm', 'drill', 'br_total', 'TH118366', 2500, 20000, 2, 'breaker', 0, 1, '1800W • Ø 36 mm', 'إزميل، رؤوس'],
      ['tg109125565', 'جلاخة 125 مم بمتغير سرعة', "Meuleuse d'angle 900W 125mm + variateur", 'cut', 'br_total', 'TG109125565', 600, 4000, 4, 'grinder', 0, 0, '900W • Ø 125 mm • variateur', 'واقي، مقبض'],
      ['tg11512536', 'جلاخة 125 مم 1500 واط', 'Meuleuse 125mm 1500W', 'cut', 'br_total', 'TG11512536', 800, 5000, 3, 'grinder', 0, 1, '1500W • Ø 125 mm • 9300 tr/min', 'واقي، مقبض'],
      ['tg1262306', 'جلاخة كبيرة 230 مم 2600 واط', "Meuleuse d'angle 2600W 230mm", 'cut', 'br_total', 'TG1262306', 1000, 8000, 2, 'grinder', 0, 0, '2600W • Ø 230 mm', 'واقي، مقبض'],
      ['d25133k', 'مثقاب تكسير DeWalt SDS-plus', 'DeWalt D25133K perforateur SDS-plus 800W', 'drill', 'br_soficlef', 'D25133K', 1800, 15000, 3, 'sds', 0, 1, '800W • SDS-plus • 3 modes', 'حقيبة'],
      ['dwe4157', 'جلاخة DeWalt 125 مم', "DeWalt DWE4157 meuleuse d'angle 125mm 900W", 'cut', 'br_soficlef', 'DWE4157', 900, 7000, 3, 'grinder', 0, 0, '900W • Ø 125 mm', 'واقي، مقبض'],
      ['dwe492', 'جلاخة DeWalt 230 مم', "DeWalt DWE492 meuleuse d'angle 230mm 2200W", 'cut', 'br_soficlef', 'DWE492', 1200, 10000, 2, 'grinder', 0, 0, '2200W • Ø 230 mm', 'واقي، مقبض'],
      ['dwe575', 'منشار دائري DeWalt 190 مم', 'DeWalt DWE575 scie circulaire 190mm 1600W', 'wood', 'br_soficlef', 'DWE575', 1500, 12000, 2, 'saw', 0, 1, '1600W • lame 190 mm', 'شفرة، دليل موازي'],
      ['d25899k', 'مطرقة هدم DeWalt SDS-max', 'DeWalt D25899K marteau démolisseur SDS-max', 'drill', 'br_soficlef', 'D25899K', 4000, 40000, 1, 'breaker', 0, 0, 'SDS-max • démolition', 'إزميل، حقيبة'],
      ['stanley-kit', 'طقم عدة يدوية Stanley', 'Coffret outillage à main Stanley', 'hand', 'br_soficlef', '', 400, 3000, 4, 'wrench', 0, 0, 'Coffret mécanique', 'حقيبة'],
      ['mixer160', 'خلاطة خرسانة 160 لتر', 'Bétonnière 160L', 'concrete', null, '', 2500, 20000, 3, 'mixer', 0, 1, '160 L', ''],
      ['plate90', 'صفيحة دك هزازة', 'Plaque vibrante', 'concrete', null, '', 3000, 35000, 1, 'plate', 1, 0, 'Moteur thermique', ''],
      ['tile800', 'آلة قطع البلاط', 'Coupe-carrelage électrique', 'cut', null, '', 1400, 12000, 2, 'tile', 0, 0, 'Coupe à eau', 'قرص ماسي'],
      ['weld200', 'آلة لحام إنفرتر 200A', 'Poste à souder Inverter 200A', 'weld', null, '', 1500, 12000, 3, 'welder', 0, 0, '200A • MMA', 'قناع، ملقط، كابل أرضي'],
      ['gen35', 'مولد كهربائي 3.5 كيلوفولت أمبير', 'Groupe électrogène 3.5kVA', 'power', null, '', 3000, 35000, 2, 'generator', 1, 1, 'Essence • 3.5 kVA', 'كابل تمديد'],
      ['comp50', 'ضاغط هواء 50 لتر', 'Compresseur 50L', 'power', null, '', 1800, 15000, 2, 'compressor', 0, 0, '50 L • 8 bar', 'خرطوم، مسدس نفخ'],
      ['hp150', 'مضخة تنظيف بالضغط', 'Nettoyeur haute pression', 'clean', null, '', 1500, 10000, 2, 'washer', 0, 0, 'Haute pression', 'خرطوم'],
      ['scaf6', 'سقالة متحركة 6 م', 'Échafaudage roulant 6m', 'access', null, '', 1200, 15000, 3, 'scaffold', 0, 0, 'Hauteur 6 m • roues freinées', 'حواجز حماية'],
      ['ladder3', 'سلم ألمنيوم 3 أجزاء', 'Échelle alu 3 plans', 'access', null, '', 500, 4000, 3, 'ladder', 0, 0, '3 plans', ''],
      ['loader', 'آلة تحميل صغيرة', 'Mini-chargeuse compacte', 'heavy', null, '', 15000, 250000, 1, 'loader', 1, 0, 'Diesel • godet 0.4 m³', 'دلو']
    ];
    const descs = { drill: 'للثقب والتكسير في الخرسانة والآجر والحديد والخشب، لأعمال الكهرباء والتركيب والترميم.', cut: 'للقطع والجلخ في ورشات البناء والحدادة والتبليط.', wood: 'لأعمال النجارة والصنفرة والتشطيب.', measure: 'لقياس وتسوية دقيقة في التبليط والجبس والتركيب.', fix: 'لشدّ وفك البراغي والصواميل بسرعة.', concrete: 'لتسريع أشغال البناء والصب.', weld: 'لأعمال الحدادة والتلحيم.', power: 'طاقة موثوقة في المواقع بدون كهرباء أو للأدوات الهوائية.', clean: 'لتنظيف الواجهات والساحات والورشات.', access: 'للعمل في المرتفعات بأمان.', hand: 'عدة يدوية للميكانيك والصيانة.', heavy: 'معدات ثقيلة مجهزة بجهاز تتبع GPS وتتطلب كفيلاً وهوية موثقة.' };
    P.forEach(([id, name, fr, cat, brand, ref, daily, dep, n, icon, heavy, featured, specs, acc]) => {
      const e = { id: 'e_' + id, name, nameFr: fr, ref, categoryId: cat, brandId: brand, dailyPrice: daily, deposit: dep, icon, heavy: !!heavy, featured: !!featured, salePrice: null, specs, accessories: acc, description: descs[cat], images: [], rating: 0, reviewsCount: 0, views: 0, createdAt: now() };
      db.equipment.push(e);
      for (let i = 0; i < n; i++) newUnit(db, e, heavy);
    });

    const mk = (role, name, email, pw, extra) => { const u = { id: 'u_' + email.split('@')[0].replace(/\W/g, '_'), role, name, email, phone: '', passHash: hashFn(pw), accountType: 'individual', company: '', commune: 'batna', wilaya: '05', kyc: { status: 'none' }, trustScore: 60, trustHistory: [], points: 0, referralCode: 'EQ' + rnd(5), blacklisted: false, createdAt: now(), ...extra }; db.users.push(u); return u; };
    mk('admin', 'إدارة EQUIPGO', 'admin@equipgo.dz', 'Admin@2026');
    mk('client', 'حساب زبون تجريبي', 'client@equipgo.dz', 'Client@2026', { phone: '0661234567' });
    mk('partner', 'بوابة CROWN', 'crown@equipgo.dz', 'Crown@2026', { brandId: 'br_crown' });
    mk('partner', 'بوابة TOTAL', 'total@equipgo.dz', 'Total@2026', { brandId: 'br_total' });
    mk('partner', 'بوابة SOFICLEF', 'soficlef@equipgo.dz', 'Soficlef@2026', { brandId: 'br_soficlef' });
    db.promos = [{ code: 'BATNA10', type: 'percent', value: 10, expires: addDays(t, 90), maxUses: 500, minDays: null, brandId: null, active: true, public: true, label: 'إطلاق باتنة: -10% على كل الكراء', uses: 0 }];
    audit(db, null, 'init', 'تهيئة قاعدة البيانات: الكتالوج والحسابات');
    return db;
  }


  // ---------- persistence helpers (row-level diff, used by SQLite server and the hosted database) ----------
  const COLLECTIONS = ['users', 'categories', 'brands', 'equipment', 'units', 'bookings', 'reviews', 'promos', 'campaigns', 'leads', 'notifications', 'audit', 'incidents', 'broadcasts', 'drivers', 'contacts'];
  const keyOf = (coll, r) => coll === 'promos' ? r.code : r.id;
  function toIndex(db) {
    const idx = {};
    COLLECTIONS.forEach(c => { idx[c] = {}; (db[c] || []).forEach(r => { idx[c][keyOf(c, r)] = JSON.stringify(r); }); });
    idx.meta = { settings: JSON.stringify(db.settings), content: JSON.stringify(db.content || {}), content_fr: JSON.stringify(db.contentFr || DEFAULT_CONTENT_FR) };
    return idx;
  }
  function diff(prev, db) {
    const next = toIndex(db), up = [], del = [];
    Object.keys(next).forEach(c => {
      const a = prev[c] || {}, b = next[c];
      Object.keys(b).forEach(id => { if (a[id] !== b[id]) up.push({ coll: c, id, row: JSON.parse(b[id]) }); });
      Object.keys(a).forEach(id => { if (!(id in b)) del.push({ coll: c, id }); });
    });
    return { up, del, next };
  }
  const NEWEST_FIRST = ['notifications', 'audit', 'incidents', 'broadcasts', 'leads', 'contacts', 'reviews'];
  function fromRows(rows) {
    const db = { version: 2 };
    COLLECTIONS.forEach(c => {
      const list = (rows[c] || []).slice();
      if (NEWEST_FIRST.includes(c)) list.sort((x, y) => String(y.at || '').localeCompare(String(x.at || '')));
      else if (c === 'units') list.sort((x, y) => String(x.serial).localeCompare(String(y.serial)));
      else list.sort((x, y) => String(x.createdAt || x.since || '').localeCompare(String(y.createdAt || y.since || '')));
      db[c] = list;
    });
    const meta = {}; (rows.meta || []).forEach(r => { meta[r.id] = r; });
    const strip = o => { if (!o) return o; const { id, ...rest } = o; return rest; };
    db.settings = strip(meta.settings) || seed(() => '').settings;
    db.content = strip(meta.content) || JSON.parse(JSON.stringify(DEFAULT_CONTENT));
    db.contentFr = strip(meta.content_fr) || JSON.parse(JSON.stringify(DEFAULT_CONTENT_FR));
    return db;
  }

  return {
    today, COLLECTIONS, toIndex, diff, fromRows, addDays, diffDays, isDate, uid, WILAYAS, COMMUNES, GEOFENCE, BUSY, inPolygon, haversine, commune, deliveryFee, tierOf, depositFactor,
    freeUnits, availabilityCalendar, quote, view, run, seed, createUser, gpsUpdate, DEFAULT_CONTENT, publicUser, kpis, brandStats, actions: Object.keys(A)
  };
});
