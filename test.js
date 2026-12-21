const assert = require('node:assert');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const DB_FILE = path.join(os.tmpdir(), `campuspool-test-${Date.now()}.db`);

let failures = 0;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function req(method, urlPath, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + urlPath, opts);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

async function check(name, fn) {
  try {
    await fn();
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

async function waitForHealth() {
  const start = Date.now();
  while (Date.now() - start < 8000) {
    try {
      const r = await req('GET', '/api/health');
      if (r.status === 200 && r.json && r.json.ok === true) return;
    } catch {
      // retry
    }
    await sleep(200);
  }
  throw new Error('Server did not become healthy within 8 seconds');
}

async function run() {
  const proc = spawn('node', ['--no-warnings', 'server.js'], {
    cwd: __dirname,
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH: DB_FILE,
      SIM_SPEED: '1200',
      POOL_WINDOW_SECONDS: '2',
    },
    stdio: 'pipe',
  });

  let stderrBuf = '';
  proc.stderr.on('data', (d) => { stderrBuf += d.toString(); });

  try {
    await waitForHealth();

    // 1. Restaurants & config
    await check('1. Restaurants and config counts', async () => {
      const r = await req('GET', '/api/restaurants');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.length, 5);
      const c = await req('GET', '/api/config');
      assert.strictEqual(c.status, 200);
      assert.strictEqual(c.json.pickupPoints.length, 3);
      assert.strictEqual(c.json.junctions.length, 3);
    });

    // 2. Students
    await check('2. Students list returns u1..u5', async () => {
      const r = await req('GET', '/api/students');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.length, 5);
      assert.deepStrictEqual(
        r.json.map((s) => s.id),
        ['u1', 'u2', 'u3', 'u4', 'u5']
      );
      assert.deepStrictEqual(
        r.json.map((s) => s.name),
        ['Asha', 'Rahul', 'Sneha', 'Vikram', 'Priya']
      );
    });

    // 3. Open pools pp1
    await check('3. Open pool for pp1 is Campus Bites with 2 members', async () => {
      const r = await req('GET', '/api/pools/open?pickupPointId=pp1');
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.length, 1);
      assert.strictEqual(r.json[0].restaurantName, 'Campus Bites');
      assert.strictEqual(r.json[0].memberCount, 2);
    });

    // 4. POST to GET-only route -> JSON 404
    await check('4. POST /api/restaurants returns JSON 404', async () => {
      const r = await req('POST', '/api/restaurants', {});
      assert.strictEqual(r.status, 404);
      assert.ok(r.json && typeof r.json.error === 'string', 'expected JSON error field');
    });

    // 5. Validation on join
    await check('5. Join validation errors (400/404)', async () => {
      const badItem = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r1', pickupPointId: 'pp1', items: [{ itemId: 'nope', qty: 1 }],
      });
      assert.strictEqual(badItem.status, 400);

      const qty0 = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r1', pickupPointId: 'pp1', items: [{ itemId: 'r1-1', qty: 0 }],
      });
      assert.strictEqual(qty0.status, 400);

      const qty11 = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r1', pickupPointId: 'pp1', items: [{ itemId: 'r1-1', qty: 11 }],
      });
      assert.strictEqual(qty11.status, 400);

      const badUser = await req('POST', '/api/pools/join', {
        userId: 'u99', restaurantId: 'r1', pickupPointId: 'pp1', items: [{ itemId: 'r1-1', qty: 1 }],
      });
      assert.strictEqual(badUser.status, 404);
    });

    let poolId;
    let otpA;
    let otpB;

    // 6. u1 and u2 join Dosa Corner at pp2
    await check('6. u1 and u2 join sample Dosa Corner pool at pp2', async () => {
      const r1 = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r2', pickupPointId: 'pp2', items: [{ itemId: 'r2-1', qty: 1 }],
      });
      assert.strictEqual(r1.status, 201);
      poolId = r1.json.id;
      assert.strictEqual(r1.json.memberCount, 2);
      assert.strictEqual(r1.json.me.paidNow, r1.json.me.itemsTotal + 5 + 40);
      assert.strictEqual(r1.json.me.otp, null);

      const dup = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r2', pickupPointId: 'pp2', items: [{ itemId: 'r2-1', qty: 1 }],
      });
      assert.strictEqual(dup.status, 409);

      const r2 = await req('POST', '/api/pools/join', {
        userId: 'u2', restaurantId: 'r2', pickupPointId: 'pp2', items: [{ itemId: 'r2-2', qty: 1 }],
      });
      assert.strictEqual(r2.status, 201);
      assert.strictEqual(r2.json.id, poolId);
      assert.strictEqual(r2.json.memberCount, 3);
    });

    // 7. demo-fill & close
    await check('7. demo-fill brings pool to 4 and close finalizes fees', async () => {
      const f = await req('POST', `/api/pools/${poolId}/demo-fill`, { userId: 'u1' });
      assert.strictEqual(f.status, 200);
      assert.strictEqual(f.json.memberCount, 4);

      const c = await req('POST', `/api/pools/${poolId}/close`, { userId: 'u1' });
      assert.strictEqual(c.status, 200);
      assert.strictEqual(c.json.status, 'closed');
      assert.strictEqual(c.json.pricing.deliveryShare, 10);
      assert.strictEqual(c.json.pricing.final, true);
      assert.strictEqual(c.json.me.refund, 30);
      assert.match(c.json.me.otp, /^\d{4}$/);
      assert.ok(c.json.delivery !== null);
      otpA = c.json.me.otp;

      const cB = await req('GET', `/api/pools/${poolId}?userId=u2`);
      assert.strictEqual(cB.status, 200);
      otpB = cB.json.me.otp;
      assert.match(otpB, /^\d{4}$/);
    });

    // 8. collect before arrival & leave after close
    await check('8. Collect before arrival and leave after close return 409', async () => {
      const col = await req('POST', `/api/pools/${poolId}/collect`, { userId: 'u1', otp: otpA });
      assert.strictEqual(col.status, 409);

      const lv = await req('POST', `/api/pools/${poolId}/leave`, { userId: 'u1' });
      assert.strictEqual(lv.status, 409);
    });

    // 9. Wait until arrived, wrong OTP, right OTPs, completed
    await check('9. Wait for arrival, verify OTP collection, u1 can join again', async () => {
      const start = Date.now();
      let view;
      while (Date.now() - start < 20000) {
        const r = await req('GET', `/api/pools/${poolId}?userId=u1`);
        view = r.json;
        if (view.stage === 'arrived') break;
        await sleep(250);
      }
      assert.strictEqual(view.stage, 'arrived', `expected arrived, got ${view.stage}`);

      const wrong = await req('POST', `/api/pools/${poolId}/collect`, { userId: 'u1', otp: '0000' });
      // In the 1/9000 chance otpA is '0000', use '1111'
      const badOtp = otpA === '0000' ? '1111' : '0000';
      const wrongRes = otpA === '0000'
        ? await req('POST', `/api/pools/${poolId}/collect`, { userId: 'u1', otp: badOtp })
        : wrong;
      assert.strictEqual(wrongRes.status, 400);

      const okA = await req('POST', `/api/pools/${poolId}/collect`, { userId: 'u1', otp: otpA });
      assert.strictEqual(okA.status, 200);
      assert.strictEqual(okA.json.me.collected, true);

      const okB = await req('POST', `/api/pools/${poolId}/collect`, { userId: 'u2', otp: otpB });
      assert.strictEqual(okB.status, 200);
      assert.strictEqual(okB.json.stage, 'completed');

      const act = await req('GET', '/api/users/u1/active-pool');
      assert.strictEqual(act.json.poolId, null);

      const rejoin = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r4', pickupPointId: 'pp1', items: [{ itemId: 'r4-1', qty: 1 }],
      });
      assert.strictEqual(rejoin.status, 201);
    });

    // 10. Scenario relay ON
    await check('10. Relay scenario produces relay job and KPIs', async () => {
      const r = await req('POST', '/api/dispatch/scenario/relay', { relayEnabled: true });
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.jobs.length, 2);
      const jy = r.json.jobs[1];
      assert.strictEqual(jy.mode, 'relay');
      assert.strictEqual(jy.junctionName, 'Central Circle');
      approx(jy.savedKm, 3.165, 0.1, 'savedKm');

      const st = await req('GET', '/api/dispatch/state');
      assert.strictEqual(st.status, 200);
      assert.strictEqual(st.json.riders.length, 4);
      assert.strictEqual(st.json.kpis.relayJobs, 1);
      approx(st.json.kpis.savedKm, 3.165, 0.1, 'kpis.savedKm');
      assert.ok(st.json.events.length >= 1);
    });

    // 11. Rider tasks for Meera and Arjun
    await check('11. Rider tasks include handoff labels and code', async () => {
      const meera = await req('GET', '/api/riders/ri2/tasks');
      assert.strictEqual(meera.status, 200);
      const recTask = meera.json.tasks.find((t) => t.label.startsWith('Receive order'));
      assert.ok(recTask, 'Meera should have Receive order task');
      assert.match(recTask.handoffCode, /^\d{4}$/);

      const arjun = await req('GET', '/api/riders/ri1/tasks');
      assert.strictEqual(arjun.status, 200);
      const carryTask = arjun.json.tasks.find((t) => t.label.startsWith('Carry order'));
      assert.ok(carryTask, 'Arjun should have Carry order task');
    });

    // 12. Wait until all jobs arrived -> all riders not busy
    await check('12. After jobs arrive, no rider is busy', async () => {
      const start = Date.now();
      let st;
      while (Date.now() - start < 20000) {
        st = (await req('GET', '/api/dispatch/state')).json;
        if (st.jobs.every((j) => j.stage === 'arrived')) break;
        await sleep(250);
      }
      assert.ok(st.jobs.every((j) => j.stage === 'arrived'), 'all jobs should reach arrived');
      assert.ok(st.riders.every((r) => !r.busy), 'all riders should be idle');
    });

    // 13. Relay OFF scenario
    await check('13. Relay OFF scenario produces solo jobs', async () => {
      const setRes = await req('POST', '/api/dispatch/settings', { relayEnabled: false });
      assert.strictEqual(setRes.status, 200);
      assert.strictEqual(setRes.json.relayEnabled, false);

      const r = await req('POST', '/api/dispatch/scenario/relay', {});
      assert.strictEqual(r.status, 200);
      assert.strictEqual(r.json.jobs[0].mode, 'solo');
      assert.strictEqual(r.json.jobs[1].mode, 'solo');
    });

    // 14. Pool to relay
    await check('14. Pool closing triggers relay dispatch when carrier busy', async () => {
      await req('POST', '/api/demo/reset');
      await req('POST', '/api/dispatch/settings', { relayEnabled: true });
      const j1 = await req('POST', '/api/dispatch/jobs', { restaurantId: 'r1', pickupPointId: 'pp3' });
      assert.strictEqual(j1.status, 201);

      const p1 = await req('POST', '/api/pools/join', {
        userId: 'u1', restaurantId: 'r2', pickupPointId: 'pp2', items: [{ itemId: 'r2-1', qty: 1 }],
      });
      assert.strictEqual(p1.status, 201);
      const p2 = await req('POST', '/api/pools/join', {
        userId: 'u2', restaurantId: 'r2', pickupPointId: 'pp2', items: [{ itemId: 'r2-2', qty: 1 }],
      });
      assert.strictEqual(p2.status, 201);
      const closed = await req('POST', `/api/pools/${p1.json.id}/close`, { userId: 'u1' });
      assert.strictEqual(closed.status, 200);
      assert.strictEqual(closed.json.delivery.mode, 'relay');
    });

    // 15. sample-orders and reset
    await check('15. Sample orders and reset demo', async () => {
      const s = await req('POST', '/api/dispatch/sample-orders');
      assert.strictEqual(s.status, 201);
      assert.strictEqual(s.json.jobs.length, 3);

      const rs = await req('POST', '/api/demo/reset');
      assert.strictEqual(rs.status, 200);
      const st = await req('GET', '/api/dispatch/state');
      assert.strictEqual(st.json.jobs.length, 0);

      const pp1 = await req('GET', '/api/pools/open?pickupPointId=pp1');
      const pp2 = await req('GET', '/api/pools/open?pickupPointId=pp2');
      const pp3 = await req('GET', '/api/pools/open?pickupPointId=pp3');
      assert.strictEqual(pp1.json.length + pp2.json.length + pp3.json.length, 3);
    });
  } finally {
    proc.kill();
    await new Promise((r) => proc.on('exit', r));
    try { fs.unlinkSync(DB_FILE); } catch {}
    if (stderrBuf.trim()) {
      console.error('Server stderr:', stderrBuf.trim());
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} integration test(s) failed.`);
    process.exit(1);
  }
  console.log('\nAll test.js checks passed.');
}

run().catch((err) => {
  console.error('Fatal test error:', err);
  try { fs.unlinkSync(DB_FILE); } catch {}
  process.exit(1);
});
