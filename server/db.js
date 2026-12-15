/**
 * EQUIPGO — SQLite persistence (node:sqlite, no external dependency).
 * One table per entity, with typed/indexed columns for querying and a JSON `data` column holding the full record.
 * Every business action is persisted as a row-level diff inside a single transaction.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const Core = require('../shared/core.js');

// table -> [column, sqlType, extractor]
const SCHEMA = {
  users: [['email', 'TEXT UNIQUE', r => r.email], ['role', 'TEXT', r => r.role], ['name', 'TEXT', r => r.name], ['phone', 'TEXT', r => r.phone], ['commune', 'TEXT', r => r.commune], ['trust_score', 'INTEGER', r => r.trustScore], ['kyc_status', 'TEXT', r => r.kyc && r.kyc.status], ['blacklisted', 'INTEGER', r => r.blacklisted ? 1 : 0], ['brand_id', 'TEXT', r => r.brandId || null], ['created_at', 'TEXT', r => r.createdAt]],
  categories: [['name', 'TEXT', r => r.name]],
  brands: [['name', 'TEXT', r => r.name], ['tier', 'TEXT', r => r.tier], ['model', 'TEXT', r => r.model]],
  equipment: [['name', 'TEXT', r => r.name], ['ref', 'TEXT', r => r.ref], ['category_id', 'TEXT', r => r.categoryId], ['brand_id', 'TEXT', r => r.brandId], ['daily_price', 'INTEGER', r => r.dailyPrice], ['deposit', 'INTEGER', r => r.deposit], ['heavy', 'INTEGER', r => r.heavy ? 1 : 0]],
  units: [['equipment_id', 'TEXT', r => r.equipmentId], ['serial', 'TEXT UNIQUE', r => r.serial], ['status', 'TEXT', r => r.status], ['tracker_id', 'TEXT', r => r.gps ? r.gps.trackerId : null]],
  bookings: [['code', 'TEXT UNIQUE', r => r.code], ['user_id', 'TEXT', r => r.userId], ['equipment_id', 'TEXT', r => r.equipmentId], ['unit_id', 'TEXT', r => r.unitId], ['start_date', 'TEXT', r => r.start], ['end_date', 'TEXT', r => r.end], ['status', 'TEXT', r => r.status], ['total', 'INTEGER', r => r.total], ['deposit', 'INTEGER', r => r.deposit], ['commune', 'TEXT', r => r.commune], ['created_at', 'TEXT', r => r.createdAt]],
  reviews: [['equipment_id', 'TEXT', r => r.equipmentId], ['user_id', 'TEXT', r => r.userId], ['stars', 'INTEGER', r => r.stars], ['at', 'TEXT', r => r.at]],
  promos: [['active', 'INTEGER', r => r.active ? 1 : 0], ['brand_id', 'TEXT', r => r.brandId]],
  campaigns: [['brand_id', 'TEXT', r => r.brandId], ['status', 'TEXT', r => r.status], ['start_date', 'TEXT', r => r.start], ['end_date', 'TEXT', r => r.end]],
  leads: [['brand_id', 'TEXT', r => r.brandId], ['user_id', 'TEXT', r => r.userId], ['equipment_id', 'TEXT', r => r.equipmentId], ['status', 'TEXT', r => r.status], ['at', 'TEXT', r => r.at]],
  notifications: [['user_id', 'TEXT', r => r.userId], ['is_read', 'INTEGER', r => r.read ? 1 : 0], ['at', 'TEXT', r => r.at]],
  audit: [['user_id', 'TEXT', r => r.userId], ['action', 'TEXT', r => r.action], ['at', 'TEXT', r => r.at]],
  incidents: [['type', 'TEXT', r => r.type], ['status', 'TEXT', r => r.status], ['at', 'TEXT', r => r.at]],
  broadcasts: [['at', 'TEXT', r => r.at]],
  drivers: [['name', 'TEXT', r => r.name], ['phone', 'TEXT', r => r.phone]],
  contacts: [['kind', 'TEXT', r => r.kind], ['at', 'TEXT', r => r.at]],
  meta: []
};
const INDEXES = ['bookings(status)', 'bookings(user_id)', 'bookings(equipment_id)', 'units(equipment_id)', 'equipment(brand_id)', 'leads(brand_id)', 'notifications(user_id)', 'audit(at)'];

function open(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sql = new DatabaseSync(file);
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL;');
  for (const [t, cols] of Object.entries(SCHEMA)) {
    sql.exec(`CREATE TABLE IF NOT EXISTS ${t} (id TEXT PRIMARY KEY, ${cols.map(([c, ty]) => `${c} ${ty}`).join(', ')}${cols.length ? ',' : ''} data TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  }
  sql.exec(`CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, mime TEXT NOT NULL, size INTEGER NOT NULL, bytes BLOB NOT NULL, uploaded_by TEXT, created_at TEXT NOT NULL)`);
  INDEXES.forEach((ix, i) => sql.exec(`CREATE INDEX IF NOT EXISTS ix_${i} ON ${ix}`));

  const stmts = {};
  for (const [t, cols] of Object.entries(SCHEMA)) {
    const names = ['id', ...cols.map(c => c[0]), 'data', 'updated_at'];
    stmts[t] = {
      up: sql.prepare(`INSERT OR REPLACE INTO ${t} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`),
      del: sql.prepare(`DELETE FROM ${t} WHERE id = ?`),
      all: sql.prepare(`SELECT data FROM ${t}`)
    };
  }

  function load() {
    const rows = {};
    for (const t of Object.keys(SCHEMA)) rows[t] = stmts[t].all.all().map(r => JSON.parse(r.data));
    if (!rows.users.length) return null;
    return Core.fromRows(rows);
  }
  function apply({ up, del }) {
    if (!up.length && !del.length) return;
    const ts = new Date().toISOString();
    sql.exec('BEGIN');
    try {
      for (const u of up) {
        const cols = SCHEMA[u.coll];
        const row = u.coll === 'meta' ? { id: u.id, ...u.row } : u.row;
        stmts[u.coll].up.run(u.id, ...cols.map(c => { const v = c[2](row); return v === undefined ? null : v; }), JSON.stringify(row), ts);
      }
      for (const d of del) stmts[d.coll].del.run(d.id);
      sql.exec('COMMIT');
    } catch (e) { sql.exec('ROLLBACK'); throw e; }
  }
  const media = {
    put(id, mime, bytes, by) { sql.prepare('INSERT INTO media (id,mime,size,bytes,uploaded_by,created_at) VALUES (?,?,?,?,?,?)').run(id, mime, bytes.length, bytes, by, new Date().toISOString()); },
    get(id) { return sql.prepare('SELECT mime, bytes FROM media WHERE id = ?').get(id); }
  };
  return { sql, load, apply, media, close: () => sql.close() };
}

module.exports = { open, SCHEMA };
