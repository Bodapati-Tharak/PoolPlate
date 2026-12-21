const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const config = {
  PORT: Number(process.env.PORT) || 3000,
  DB_PATH: process.env.DB_PATH || path.join(__dirname, 'data', 'campuspool.db'),
  SIM_SPEED: Number(process.env.SIM_SPEED) || 60,
  POOL_WINDOW_SECONDS: Number(process.env.POOL_WINDOW_SECONDS) || 180,
  SAMPLE_POOL_WINDOW_SECONDS: Number(process.env.SAMPLE_POOL_WINDOW_SECONDS) || 1800,
  DELIVERY_FEE_SOLO: 40,
  PLATFORM_FEE: 5,
  MAX_MEMBERS: 8,
  SECONDS_PER_KM: 180,
  PREP_SECONDS: 180,
  HANDOFF_SECONDS: 60,
  MAX_CARRIER_DELAY_MIN: 4,
  MIN_SAVED_KM: 0.5,
  MAX_ETA_PENALTY_MIN: 2,
  MAX_RIDER_JOBS: 3,
};

const SEED_USERS = [
  { id: 'u1', name: 'Asha' },
  { id: 'u2', name: 'Rahul' },
  { id: 'u3', name: 'Sneha' },
  { id: 'u4', name: 'Vikram' },
  { id: 'u5', name: 'Priya' },
];

const SEED_RESTAURANTS = [
  { id: 'r1', name: 'Campus Bites', x: 2, y: 2 },
  { id: 'r2', name: 'Dosa Corner', x: 4, y: 3 },
  { id: 'r3', name: 'Biryani House', x: 7, y: 2 },
  { id: 'r4', name: 'Chai and Snacks', x: 3, y: 6 },
  { id: 'r5', name: 'Pizza Point', x: 6.5, y: 5.5 },
];

const SEED_MENU_ITEMS = [
  { id: 'r1-1', restaurant_id: 'r1', name: 'Veg Fried Rice', price: 80 },
  { id: 'r1-2', restaurant_id: 'r1', name: 'Egg Fried Rice', price: 90 },
  { id: 'r1-3', restaurant_id: 'r1', name: 'Veg Burger', price: 60 },
  { id: 'r1-4', restaurant_id: 'r1', name: 'Chicken Roll', price: 90 },
  { id: 'r1-5', restaurant_id: 'r1', name: 'Masala Fries', price: 50 },
  { id: 'r1-6', restaurant_id: 'r1', name: 'Student Combo (Rice + Drink)', price: 99 },

  { id: 'r2-1', restaurant_id: 'r2', name: 'Masala Dosa', price: 70 },
  { id: 'r2-2', restaurant_id: 'r2', name: 'Plain Dosa', price: 55 },
  { id: 'r2-3', restaurant_id: 'r2', name: 'Idli (3 pcs)', price: 40 },
  { id: 'r2-4', restaurant_id: 'r2', name: 'Filter Coffee', price: 20 },
  { id: 'r2-5', restaurant_id: 'r2', name: 'Student Combo (Dosa + Coffee)', price: 80 },

  { id: 'r3-1', restaurant_id: 'r3', name: 'Chicken Biryani', price: 140 },
  { id: 'r3-2', restaurant_id: 'r3', name: 'Veg Biryani', price: 110 },
  { id: 'r3-3', restaurant_id: 'r3', name: 'Egg Biryani', price: 120 },
  { id: 'r3-4', restaurant_id: 'r3', name: 'Raita', price: 20 },
  { id: 'r3-5', restaurant_id: 'r3', name: 'Student Combo (Veg Biryani + Drink)', price: 125 },

  { id: 'r4-1', restaurant_id: 'r4', name: 'Masala Chai', price: 15 },
  { id: 'r4-2', restaurant_id: 'r4', name: 'Samosa (2 pcs)', price: 30 },
  { id: 'r4-3', restaurant_id: 'r4', name: 'Bread Omelette', price: 45 },
  { id: 'r4-4', restaurant_id: 'r4', name: 'Veg Sandwich', price: 50 },
  { id: 'r4-5', restaurant_id: 'r4', name: 'Student Combo (Chai + Samosa)', price: 40 },

  { id: 'r5-1', restaurant_id: 'r5', name: 'Margherita Pizza (small)', price: 120 },
  { id: 'r5-2', restaurant_id: 'r5', name: 'Veg Pizza (small)', price: 140 },
  { id: 'r5-3', restaurant_id: 'r5', name: 'Garlic Bread', price: 70 },
  { id: 'r5-4', restaurant_id: 'r5', name: 'Cold Drink', price: 30 },
  { id: 'r5-5', restaurant_id: 'r5', name: 'Student Combo (Pizza + Drink)', price: 135 },
];

const SEED_PICKUP_POINTS = [
  { id: 'pp1', name: 'Main Gate', x: 5, y: 5 },
  { id: 'pp2', name: 'Hostel Block A Gate', x: 3, y: 8 },
  { id: 'pp3', name: 'Hostel Block B Gate', x: 8, y: 7 },
];

const SEED_JUNCTIONS = [
  { id: 'j1', name: 'Central Circle', x: 4.5, y: 5 },
  { id: 'j2', name: 'North Cross', x: 4, y: 7 },
  { id: 'j3', name: 'East Cross', x: 7, y: 4 },
];

const SEED_RIDERS = [
  { id: 'ri1', name: 'Arjun', home_x: 1.5, home_y: 1.5, color: '#e74c3c' },
  { id: 'ri2', name: 'Meera', home_x: 4, home_y: 7, color: '#2ecc71' },
  { id: 'ri3', name: 'Kabir', home_x: 9, home_y: 1, color: '#3498db' },
  { id: 'ri4', name: 'Divya', home_x: 1, home_y: 8, color: '#9b59b6' },
];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS restaurants (id TEXT PRIMARY KEY, name TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL);
CREATE TABLE IF NOT EXISTS menu_items (id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL, price INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pickup_points (id TEXT PRIMARY KEY, name TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL);
CREATE TABLE IF NOT EXISTS junctions (id TEXT PRIMARY KEY, name TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL);
CREATE TABLE IF NOT EXISTS riders (id TEXT PRIMARY KEY, name TEXT NOT NULL, home_x REAL NOT NULL, home_y REAL NOT NULL, color TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pools (
  id INTEGER PRIMARY KEY AUTOINCREMENT, restaurant_id TEXT NOT NULL, pickup_point_id TEXT NOT NULL,
  created_ms INTEGER NOT NULL, deadline_ms INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open',
  closed_ms INTEGER, job_id INTEGER);
CREATE TABLE IF NOT EXISTS pool_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pool_id INTEGER NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
  user_id TEXT, name TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0, items_total INTEGER NOT NULL,
  otp TEXT NOT NULL, payment_ref TEXT NOT NULL, collected INTEGER NOT NULL DEFAULT 0, joined_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pool_member_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL REFERENCES pool_members(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, qty INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, pool_id INTEGER, restaurant_id TEXT NOT NULL,
  drop_name TEXT NOT NULL, drop_x REAL NOT NULL, drop_y REAL NOT NULL, created_ms INTEGER NOT NULL, ready_ms INTEGER NOT NULL,
  mode TEXT NOT NULL, baseline_rider_id TEXT, carrier_rider_id TEXT, finisher_rider_id TEXT, junction_id TEXT,
  handoff_code TEXT, baseline_km REAL NOT NULL DEFAULT 0, actual_km REAL NOT NULL DEFAULT 0, saved_km REAL NOT NULL DEFAULT 0,
  baseline_min REAL NOT NULL DEFAULT 0, actual_min REAL NOT NULL DEFAULT 0, carrier_delay_min REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS legs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  rider_id TEXT NOT NULL, kind TEXT NOT NULL,
  purpose TEXT NOT NULL,
  from_x REAL NOT NULL, from_y REAL NOT NULL, to_x REAL NOT NULL, to_y REAL NOT NULL,
  start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_legs_rider ON legs(rider_id, start_ms);
CREATE INDEX IF NOT EXISTS idx_legs_job ON legs(job_id);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts_ms INTEGER NOT NULL, job_id INTEGER, type TEXT NOT NULL, message TEXT NOT NULL);
`;

const txFlags = new WeakMap();

function tx(db, fn) {
  if (txFlags.get(db)) {
    return fn();
  }
  txFlags.set(db, true);
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors if transaction already ended.
    }
    throw err;
  } finally {
    txFlags.set(db, false);
  }
}

function seedStatic(db) {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM restaurants').get();
  if (row.cnt > 0) return;

  const now = Date.now();
  tx(db, () => {
    const insertUser = db.prepare('INSERT INTO users (id, name, created_ms) VALUES (?, ?, ?)');
    for (const u of SEED_USERS) {
      insertUser.run(u.id, u.name, now);
    }

    const insertRest = db.prepare('INSERT INTO restaurants (id, name, x, y) VALUES (?, ?, ?, ?)');
    for (const r of SEED_RESTAURANTS) {
      insertRest.run(r.id, r.name, r.x, r.y);
    }

    const insertItem = db.prepare('INSERT INTO menu_items (id, restaurant_id, name, price) VALUES (?, ?, ?, ?)');
    for (const it of SEED_MENU_ITEMS) {
      insertItem.run(it.id, it.restaurant_id, it.name, it.price);
    }

    const insertPP = db.prepare('INSERT INTO pickup_points (id, name, x, y) VALUES (?, ?, ?, ?)');
    for (const pp of SEED_PICKUP_POINTS) {
      insertPP.run(pp.id, pp.name, pp.x, pp.y);
    }

    const insertJ = db.prepare('INSERT INTO junctions (id, name, x, y) VALUES (?, ?, ?, ?)');
    for (const j of SEED_JUNCTIONS) {
      insertJ.run(j.id, j.name, j.x, j.y);
    }

    const insertRider = db.prepare('INSERT INTO riders (id, name, home_x, home_y, color) VALUES (?, ?, ?, ?, ?)');
    for (const ri of SEED_RIDERS) {
      insertRider.run(ri.id, ri.name, ri.home_x, ri.home_y, ri.color);
    }

    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('relayEnabled', 'true');
  });
}

function openDb(dbPath = config.DB_PATH) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA busy_timeout = 5000');
  }
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  seedStatic(db);
  return db;
}

function getRelayEnabled(db) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('relayEnabled');
  return row ? row.value === 'true' : true;
}

function setRelayEnabled(db, enabled) {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'relayEnabled',
    enabled ? 'true' : 'false'
  );
  return Boolean(enabled);
}

function clearDemo(db) {
  tx(db, () => {
    db.exec('DELETE FROM events');
    db.exec('DELETE FROM legs');
    db.exec('DELETE FROM jobs');
    db.exec('DELETE FROM pools');
  });
}

function resetDemo(db, now = Date.now(), seedDemoPoolsFn = null) {
  clearDemo(db);
  if (typeof seedDemoPoolsFn === 'function') {
    seedDemoPoolsFn(db, now);
  }
}

module.exports = {
  config,
  openDb,
  tx,
  getRelayEnabled,
  setRelayEnabled,
  clearDemo,
  resetDemo,
};
