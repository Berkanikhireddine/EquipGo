// Run: npm test — business-rule tests for shared/core.js (no dependencies)
const assert = require('assert');
const C = require('../shared/core.js');
const hash = p => 'h$' + p;
const db = C.seed(hash), t = C.today();
const admin = db.users.find(u => u.role === 'admin'), client = db.users.find(u => u.email === 'client@equipgo.dz');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('✔', name); };

ok('roles are enforced', () => { assert.throws(() => C.run(db, client, 'verifyKyc', {}), /صلاحية/); assert.throws(() => C.run(db, null, 'book', {}), /تسجيل/); });
ok('duration discount applies from 7 days', () => { const q = C.quote(db, { equipmentId: 'e_ct10065', start: C.addDays(t, 1), end: C.addDays(t, 7) }, client); assert.equal(q.days, 7); assert.equal(q.durationRate, 0.15); });
ok('deposit adapts to trust score', () => { const u = { ...client, trustScore: 90 }; const r = { ...client, trustScore: 30 }; const a = C.quote(db, { equipmentId: 'e_th110286', start: t, end: t }, u).deposit; const b = C.quote(db, { equipmentId: 'e_th110286', start: t, end: t }, r).deposit; assert(a < b); });
ok('heavy equipment requires verified identity, then a guarantor', () => {
  assert.throws(() => C.run(db, client, 'book', { equipmentId: 'e_loader', start: C.addDays(t, 20), end: C.addDays(t, 21), contractName: 'X Y Z', acceptTerms: true }), /هوية/);
  client.kyc = { status: 'verified' };
  assert.throws(() => C.run(db, client, 'book', { equipmentId: 'e_loader', start: C.addDays(t, 20), end: C.addDays(t, 21), contractName: 'X Y Z', acceptTerms: true }), /كفيل/);
});
ok('booking blocks the unit; no double booking', () => {
  const eq = 'e_d25899k', s = C.addDays(t, 30), e = C.addDays(t, 31);
  C.run(db, client, 'book', { equipmentId: eq, start: s, end: e, contractName: 'Youcef', acceptTerms: true });
  assert.throws(() => C.run(db, client, 'book', { equipmentId: eq, start: s, end: e, contractName: 'Youcef', acceptTerms: true }), /متاحة/);
});
ok('full lifecycle: confirm → dispatch → handover(OTP) → late return lowers trust', () => {
  const r = C.run(db, client, 'book', { equipmentId: 'e_tg109125565', start: t, end: t, deliveryMode: 'delivery', commune: 'tazoult', contractName: 'Youcef', acceptTerms: true });
  const b = db.bookings.find(x => x.id === r.id);
  if (b.status === 'pending') C.run(db, admin, 'confirmBooking', { id: b.id });
  const drv = C.run(db, admin, 'saveDriver', { name: 'Driver', phone: '0661000000' });
  C.run(db, admin, 'assignDriver', { id: b.id, driverId: drv }); C.run(db, admin, 'dispatch', { id: b.id });
  assert.throws(() => C.run(db, admin, 'handover', { id: b.id, otp: '0000x', checklist: {} }), /كود/);
  assert.throws(() => C.run(db, admin, 'handover', { id: b.id, otp: b.handoverOtp, checklist: { serial: 1, accessories: 1, working: 1, idChecked: 1 }, depositCollected: true }), /صورتين/);
  C.run(db, admin, 'handover', { id: b.id, otp: b.handoverOtp, checklist: { serial: 1, accessories: 1, working: 1, idChecked: 1 }, photos: ['m_a1', 'm_a2'], depositCollected: true });
  const before = client.trustScore;
  const info = C.run(db, admin, 'processReturn', { id: b.id, date: C.addDays(t, 2), condition: 5 });
  assert.equal(info.lateDays, 2); assert(info.lateFee > 0); assert(client.trustScore < before);
});
ok('geofence detects Batna vs outside', () => { assert(C.inPolygon(35.5559, 6.1741, C.GEOFENCE)); assert(!C.inPolygon(36.75, 3.06, C.GEOFENCE)); });
ok('view never leaks password hashes', () => { assert(!JSON.stringify(C.view(db, admin)).includes('h$')); assert(!JSON.stringify(C.view(db, client)).includes('h$')); });
ok('partner only sees own brand leads', () => { const p = db.users.find(u => u.role === 'partner'); const v = C.view(db, p); assert(v.leads.every(l => l.brandId === p.brandId)); assert(!v.admin); });
ok('catalogue: 3 partner brands with real references, no fabricated activity', () => {
  const fresh = C.seed(hash);
  assert.deepEqual(fresh.brands.map(b => b.name), ['CROWN', 'TOTAL', 'SOFICLEF']);
  assert(fresh.equipment.some(e => e.ref === 'TH110286') && fresh.equipment.some(e => e.ref === 'CT18182-BMC') && fresh.equipment.some(e => e.ref === 'D25133K'));
  assert.equal(fresh.bookings.length + fresh.reviews.length + fresh.leads.length + fresh.campaigns.length, 0);
});
ok('row-level persistence diff round-trips the database', () => {
  const idx = C.toIndex(db); const rows = {}; C.COLLECTIONS.forEach(c => rows[c] = db[c]); rows.meta = [{ id: 'settings', ...db.settings }, { id: 'content', ...db.content }];
  const back = C.fromRows(JSON.parse(JSON.stringify(rows))); assert.equal(C.diff(idx, back).up.length, 0);
});
console.log(`\n${n} tests passed`);
