process.env.SIM_SPEED = '60';

const assert = require('node:assert');
const { openDb, clearDemo, setRelayEnabled } = require('./db');
const { seedDemoPools } = require('./pools');
const { riderState, getJobFacts, createJob, getJobView } = require('./dispatch');

const NOW = 1000000000000;
let failures = 0;

function check(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

function approx(actual, expected, tol, label) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ±${tol}, got ${actual}`
  );
}

const db = openDb(':memory:');

// 1. Seed counts + seedDemoPools
check('1. Seed counts and demo pools', () => {
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM restaurants').get().c, 5);
  const rests = db.prepare('SELECT id FROM restaurants').all();
  for (const r of rests) {
    const cnt = db.prepare('SELECT COUNT(*) AS c FROM menu_items WHERE restaurant_id = ?').get(r.id).c;
    assert.ok(cnt >= 4 && cnt <= 6, `restaurant ${r.id} has ${cnt} items`);
  }
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 5);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM pickup_points').get().c, 3);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM junctions').get().c, 3);
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM riders').get().c, 4);

  seedDemoPools(db, NOW);
  const pools = db.prepare('SELECT id, status FROM pools ORDER BY id').all();
  assert.strictEqual(pools.length, 3);
  for (const p of pools) assert.strictEqual(p.status, 'open');
  const counts = pools.map(
    (p) => db.prepare('SELECT COUNT(*) AS c FROM pool_members WHERE pool_id = ?').get(p.id).c
  );
  assert.deepStrictEqual(counts, [2, 1, 3]);
});

// Scenario setup with relay ON
clearDemo(db);
setRelayEnabled(db, true);
const jobXId = createJob(db, {
  kind: 'single',
  poolId: null,
  restaurantId: 'r1',
  dropName: 'Hostel Block B Gate',
  dropX: 8,
  dropY: 7,
}, NOW);
const jobYId = createJob(db, {
  kind: 'single',
  poolId: null,
  restaurantId: 'r2',
  dropName: 'Hostel Block A Gate',
  dropX: 3,
  dropY: 8,
}, NOW);

// 2. Job X solo with Arjun
check('2. Job X solo with Arjun, km 8.517 (±0.01)', () => {
  const vx = getJobView(db, jobXId, NOW);
  assert.strictEqual(vx.mode, 'solo');
  assert.strictEqual(vx.carrierName, 'Arjun');
  approx(vx.actualKm, 8.517, 0.01, 'job X actualKm');
});

// 3. Job Y relay metrics
check('3. Job Y relay via Arjun + Central Circle + Meera', () => {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobYId);
  const vy = getJobView(db, jobYId, NOW);
  assert.strictEqual(row.mode, 'relay');
  assert.strictEqual(vy.carrierName, 'Arjun');
  assert.strictEqual(vy.finisherName, 'Meera');
  assert.strictEqual(vy.junctionName, 'Central Circle');
  approx(row.baseline_km, 9.099, 0.02, 'baseline_km');
  approx(row.actual_km, 5.934, 0.05, 'actual_km');
  approx(row.saved_km, 3.165, 0.05, 'saved_km');
  approx(row.carrier_delay_min, 2.56, 0.1, 'carrier_delay_min');
  approx(row.baseline_min, 27.30, 0.2, 'baseline_min');
  approx(row.actual_min, 19.80, 0.3, 'actual_min');
});

// 4. riderState for Meera at now and handoff time
check('4. Meera riderState at now (home) and handoff time (Central Circle)', () => {
  const mNow = riderState(db, 'ri2', NOW);
  approx(mNow.x, 4, 0.001, 'Meera x at now');
  approx(mNow.y, 7, 0.001, 'Meera y at now');

  const factsY = getJobFacts(db, jobYId, NOW);
  assert.ok(factsY.handoffMs != null, 'handoffMs should exist');
  const mHandoff = riderState(db, 'ri2', factsY.handoffMs);
  approx(mHandoff.x, 4.5, 0.001, 'Meera x at handoff');
  approx(mHandoff.y, 5, 0.001, 'Meera y at handoff');
});

// 5. After all legs end, riders idle at last leg end point
check('5. After all legs end, riders idle at final destinations', () => {
  const maxEnd = db.prepare('SELECT MAX(end_ms) AS m FROM legs').get().m;
  const after = maxEnd + 1;
  for (const r of db.prepare('SELECT id FROM riders').all()) {
    const st = riderState(db, r.id, after);
    assert.strictEqual(st.busy, false, `${r.id} should not be busy`);
    const lastLeg = db
      .prepare('SELECT to_x, to_y FROM legs WHERE rider_id = ? ORDER BY end_ms DESC, id DESC LIMIT 1')
      .get(r.id);
    if (lastLeg) {
      approx(st.x, lastLeg.to_x, 0.001, `${r.id} final x`);
      approx(st.y, lastLeg.to_y, 0.001, `${r.id} final y`);
    }
  }
  const mEnd = riderState(db, 'ri2', after);
  approx(mEnd.x, 3, 0.001, 'Meera final x');
  approx(mEnd.y, 8, 0.001, 'Meera final y');
});

// 6. Derived job facts for Y
check('6. Derived job facts and stages for Y', () => {
  const f0 = getJobFacts(db, jobYId, NOW);
  assert.ok(f0.handoffMs != null, 'handoffMs not null');
  assert.ok(f0.deliveredMs > f0.handoffMs, 'deliveredMs > handoffMs');
  assert.ok(f0.handoffMs > f0.pickedUpMs, 'handoffMs > pickedUpMs');
  assert.strictEqual(f0.stage, 'preparing');

  const f1 = getJobFacts(db, jobYId, f0.pickedUpMs + 1);
  assert.strictEqual(f1.stage, 'on_the_way');

  const f2 = getJobFacts(db, jobYId, f0.deliveredMs);
  assert.strictEqual(f2.stage, 'arrived');
});

// 7. Relay off
check('7. Relay off produces solo jobs with baseline_km == actual_km', () => {
  clearDemo(db);
  setRelayEnabled(db, false);
  const jx = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r1', dropName: 'Hostel Block B Gate', dropX: 8, dropY: 7 }, NOW);
  const jy = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r2', dropName: 'Hostel Block A Gate', dropX: 3, dropY: 8 }, NOW);
  const rx = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jx);
  const ry = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jy);
  assert.strictEqual(rx.mode, 'solo');
  assert.strictEqual(ry.mode, 'solo');
  approx(ry.actual_km, ry.baseline_km, 1e-6, 'actual == baseline');
  approx(ry.actual_km, 9.099, 0.02, 'solo Y km');
});

// 8. Only one job -> solo
check('8. Only one job uses solo dispatch', () => {
  clearDemo(db);
  setRelayEnabled(db, true);
  const j1 = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r1', dropName: 'Main Gate', dropX: 5, dropY: 5 }, NOW);
  assert.strictEqual(db.prepare('SELECT mode FROM jobs WHERE id = ?').get(j1).mode, 'solo');
});

// 9. All riders busy -> new job assigned to earliest free rider
check('9. All riders busy assigns new job without error', () => {
  clearDemo(db);
  setRelayEnabled(db, false);
  for (let i = 0; i < 4; i++) {
    createJob(db, { kind: 'single', poolId: null, restaurantId: 'r1', dropName: 'Hostel Block B Gate', dropX: 8, dropY: 7 }, NOW);
  }
  const busyStates = db.prepare('SELECT id FROM riders').all().map((r) => riderState(db, r.id, NOW));
  assert.ok(busyStates.every((s) => s.busy), 'all 4 riders should be busy');
  const earliest = busyStates.slice().sort((a, b) => a.freeAtMs - b.freeAtMs || a.id.localeCompare(b.id))[0];
  const j5 = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r2', dropName: 'Main Gate', dropX: 5, dropY: 5 }, NOW);
  const row5 = db.prepare('SELECT * FROM jobs WHERE id = ?').get(j5);
  assert.strictEqual(row5.mode, 'solo');
  assert.strictEqual(row5.carrier_rider_id, earliest.id);
});

// 10. Two relay attempts while first handoff is pending
check('10. Carrier with pending handoff is not used for a second relay', () => {
  clearDemo(db);
  setRelayEnabled(db, true);
  // Job 1 solo with Arjun (ri1)
  createJob(db, { kind: 'single', poolId: null, restaurantId: 'r1', dropName: 'Hostel Block B Gate', dropX: 8, dropY: 7 }, NOW);
  // Job 2 relays through Arjun
  const j2 = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r2', dropName: 'Hostel Block A Gate', dropX: 3, dropY: 8 }, NOW);
  assert.strictEqual(db.prepare('SELECT carrier_rider_id, mode FROM jobs WHERE id = ?').get(j2).mode, 'relay');
  assert.strictEqual(db.prepare('SELECT carrier_rider_id FROM jobs WHERE id = ?').get(j2).carrier_rider_id, 'ri1');
  // Job 3 while Arjun has pending handoff must NOT relay through Arjun
  const j3 = createJob(db, { kind: 'single', poolId: null, restaurantId: 'r2', dropName: 'Main Gate', dropX: 5, dropY: 5 }, NOW);
  const row3 = db.prepare('SELECT mode, carrier_rider_id FROM jobs WHERE id = ?').get(j3);
  if (row3.mode === 'relay') {
    assert.notStrictEqual(row3.carrier_rider_id, 'ri1', 'Arjun must not be reused as carrier while handoff pending');
  }
});

if (failures > 0) {
  console.error(`\n${failures} test(s) failed.`);
  process.exit(1);
}
console.log('\nAll test-dispatch.js checks passed.');
