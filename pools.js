const { config, tx } = require('./db');
const dispatch = require('./dispatch');

const DEMO_FILL_NAMES = ['Ravi (demo)', 'Sneha (demo)', 'Kiran (demo)'];

function makeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function randomOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function randomPaymentRef() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = 'SIM-';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function deliveryShare(memberCount) {
  const n = Math.max(1, Number(memberCount) || 1);
  return Math.ceil(config.DELIVERY_FEE_SOLO / n);
}

function insertMemberWithItems(db, poolId, { userId, name, isDemo, items, now }) {
  let itemsTotal = 0;
  for (const it of items) {
    itemsTotal += it.price * it.qty;
  }
  const otp = randomOtp();
  const paymentRef = randomPaymentRef();
  const res = db
    .prepare(
      `INSERT INTO pool_members
       (pool_id, user_id, name, is_demo, items_total, otp, payment_ref, collected, joined_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(poolId, userId == null ? null : userId, name, isDemo ? 1 : 0, itemsTotal, otp, paymentRef, now);

  const memberId = Number(res.lastInsertRowid);
  const insertItem = db.prepare(
    `INSERT INTO pool_member_items (member_id, item_id, name, price, qty)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const it of items) {
    insertItem.run(memberId, it.itemId, it.name, it.price, it.qty);
  }
  return memberId;
}

function seedDemoPools(db, now = Date.now()) {
  const deadlineMs = now + config.SAMPLE_POOL_WINDOW_SECONDS * 1000;

  const getItem = (itemId) => {
    const row = db.prepare('SELECT id, name, price FROM menu_items WHERE id = ?').get(itemId);
    if (!row) throw new Error(`Seed item not found: ${itemId}`);
    return { itemId: row.id, name: row.name, price: row.price, qty: 1 };
  };

  tx(db, () => {
    const poolInsert = db.prepare(
      `INSERT INTO pools (restaurant_id, pickup_point_id, created_ms, deadline_ms, status)
       VALUES (?, ?, ?, ?, 'open')`
    );

    // Pool A: Campus Bites at Main Gate (pp1)
    const poolA = Number(poolInsert.run('r1', 'pp1', now, deadlineMs).lastInsertRowid);
    insertMemberWithItems(db, poolA, {
      userId: null,
      name: 'Dev (demo)',
      isDemo: true,
      items: [getItem('r1-1')],
      now,
    });
    insertMemberWithItems(db, poolA, {
      userId: null,
      name: 'Nisha (demo)',
      isDemo: true,
      items: [getItem('r1-6')],
      now,
    });

    // Pool B: Dosa Corner at Hostel Block A Gate (pp2)
    const poolB = Number(poolInsert.run('r2', 'pp2', now, deadlineMs).lastInsertRowid);
    insertMemberWithItems(db, poolB, {
      userId: null,
      name: 'Ishaan (demo)',
      isDemo: true,
      items: [getItem('r2-1'), getItem('r2-4')],
      now,
    });

    // Pool C: Biryani House at Hostel Block B Gate (pp3)
    const poolC = Number(poolInsert.run('r3', 'pp3', now, deadlineMs).lastInsertRowid);
    insertMemberWithItems(db, poolC, {
      userId: null,
      name: 'Karan (demo)',
      isDemo: true,
      items: [getItem('r3-1')],
      now,
    });
    insertMemberWithItems(db, poolC, {
      userId: null,
      name: 'Meghna (demo)',
      isDemo: true,
      items: [getItem('r3-2')],
      now,
    });
    insertMemberWithItems(db, poolC, {
      userId: null,
      name: 'Arun (demo)',
      isDemo: true,
      items: [getItem('r3-3')],
      now,
    });
  });
}

function closePool(db, poolId, now = Date.now()) {
  return tx(db, () => {
    const pool = db.prepare('SELECT * FROM pools WHERE id = ?').get(poolId);
    if (!pool || pool.status !== 'open') return pool ? pool.job_id : null;

    const pickup = db.prepare('SELECT id, name, x, y FROM pickup_points WHERE id = ?').get(pool.pickup_point_id);
    db.prepare(`UPDATE pools SET status = 'closed', closed_ms = ? WHERE id = ?`).run(now, poolId);

    const jobId = dispatch.createJob(
      db,
      {
        kind: 'pool',
        poolId,
        restaurantId: pool.restaurant_id,
        dropName: pickup.name,
        dropX: pickup.x,
        dropY: pickup.y,
      },
      now
    );
    db.prepare('UPDATE pools SET job_id = ? WHERE id = ?').run(jobId, poolId);
    return jobId;
  });
}

function closeDuePools(db, now = Date.now()) {
  const due = db
    .prepare(`SELECT id FROM pools WHERE status = 'open' AND deadline_ms <= ? ORDER BY id`)
    .all(now);
  for (const row of due) {
    closePool(db, row.id, now);
  }
  return due.length;
}

function getPoolDeliveryInfo(db, pool, now) {
  if (pool.status !== 'closed' || pool.job_id == null) return null;
  return dispatch.getJobDeliverySummary(db, pool.job_id, now);
}

function getPoolStage(db, pool, members, now) {
  if (pool.status === 'open') {
    return { stage: 'open', delivery: null };
  }
  const delivery = getPoolDeliveryInfo(db, pool, now);
  const realMembers = members.filter((m) => m.is_demo === 0);
  if (realMembers.length > 0 && realMembers.every((m) => m.collected === 1)) {
    return { stage: 'completed', delivery };
  }
  return { stage: delivery ? delivery.stage : 'preparing', delivery };
}

function getActivePoolId(db, userId, now = Date.now()) {
  closeDuePools(db, now);
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
  if (!user) throw makeHttpError(404, 'Student not found.');

  const rows = db
    .prepare(
      `SELECT DISTINCT p.*
       FROM pools p
       JOIN pool_members pm ON pm.pool_id = p.id
       WHERE pm.user_id = ? AND pm.collected = 0
       ORDER BY p.id DESC`
    )
    .all(userId);

  for (const pool of rows) {
    const members = db.prepare('SELECT is_demo, collected FROM pool_members WHERE pool_id = ?').all(pool.id);
    const { stage } = getPoolStage(db, pool, members, now);
    if (stage !== 'completed') {
      return pool.id;
    }
  }
  return null;
}

function listOpenPools(db, pickupPointId, now = Date.now()) {
  closeDuePools(db, now);
  if (!pickupPointId) throw makeHttpError(400, 'pickupPointId is required.');
  const pp = db.prepare('SELECT id, name FROM pickup_points WHERE id = ?').get(pickupPointId);
  if (!pp) throw makeHttpError(400, 'Invalid pickup point.');

  const pools = db
    .prepare(
      `SELECT p.*, r.name AS restaurant_name, pp.name AS pickup_point_name,
              (SELECT COUNT(*) FROM pool_members pm WHERE pm.pool_id = p.id) AS member_count
       FROM pools p
       JOIN restaurants r ON r.id = p.restaurant_id
       JOIN pickup_points pp ON pp.id = p.pickup_point_id
       WHERE p.status = 'open' AND p.pickup_point_id = ?
       ORDER BY p.id ASC`
    )
    .all(pickupPointId);

  return pools
    .filter((p) => p.member_count < config.MAX_MEMBERS)
    .map((p) => ({
      id: p.id,
      restaurantId: p.restaurant_id,
      restaurantName: p.restaurant_name,
      pickupPointId: p.pickup_point_id,
      pickupPointName: p.pickup_point_name,
      memberCount: p.member_count,
      maxMembers: config.MAX_MEMBERS,
      secondsLeft: Math.max(0, Math.ceil((p.deadline_ms - now) / 1000)),
      deliveryShareIfYouJoin: deliveryShare(p.member_count + 1),
      soloDelivery: config.DELIVERY_FEE_SOLO,
    }));
}

function getPoolView(db, poolId, userId = null, now = Date.now()) {
  closeDuePools(db, now);
  const pool = db
    .prepare(
      `SELECT p.*, r.name AS restaurant_name, pp.name AS pickup_point_name
       FROM pools p
       JOIN restaurants r ON r.id = p.restaurant_id
       JOIN pickup_points pp ON pp.id = p.pickup_point_id
       WHERE p.id = ?`
    )
    .get(poolId);
  if (!pool) throw makeHttpError(404, 'Pool not found.');

  const members = db
    .prepare('SELECT * FROM pool_members WHERE pool_id = ? ORDER BY id ASC')
    .all(poolId);
  const memberCount = members.length;
  const share = deliveryShare(memberCount);
  const { stage, delivery } = getPoolStage(db, pool, members, now);

  let me = null;
  if (userId) {
    const myRow = members.find((m) => m.user_id === userId);
    if (myRow) {
      const items = db
        .prepare('SELECT item_id, name, price, qty FROM pool_member_items WHERE member_id = ? ORDER BY id ASC')
        .all(myRow.id)
        .map((it) => ({
          itemId: it.item_id,
          name: it.name,
          qty: it.qty,
          price: it.price,
        }));
      const paidNow = myRow.items_total + config.PLATFORM_FEE + config.DELIVERY_FEE_SOLO;
      const finalTotal = myRow.items_total + config.PLATFORM_FEE + share;
      const refund = paidNow - finalTotal;
      me = {
        items,
        itemsTotal: myRow.items_total,
        platformFee: config.PLATFORM_FEE,
        deliveryHold: config.DELIVERY_FEE_SOLO,
        paidNow,
        deliveryShare: share,
        finalTotal,
        refund,
        otp: pool.status === 'closed' ? myRow.otp : null,
        collected: myRow.collected === 1,
      };
    }
  }

  return {
    id: pool.id,
    restaurant: { id: pool.restaurant_id, name: pool.restaurant_name },
    pickupPoint: { id: pool.pickup_point_id, name: pool.pickup_point_name },
    status: pool.status,
    stage,
    deadline: pool.deadline_ms,
    serverTime: now,
    secondsLeft: pool.status === 'open' ? Math.max(0, Math.ceil((pool.deadline_ms - now) / 1000)) : 0,
    memberCount,
    maxMembers: config.MAX_MEMBERS,
    members: members.map((m) => ({
      name: m.name,
      isDemo: m.is_demo === 1,
      collected: m.collected === 1,
    })),
    pricing: {
      soloDelivery: config.DELIVERY_FEE_SOLO,
      deliveryShare: share,
      saved: config.DELIVERY_FEE_SOLO - share,
      final: pool.status === 'closed',
    },
    me,
    delivery: pool.status === 'closed' ? delivery : null,
  };
}

function joinPool(db, payload, now = Date.now()) {
  closeDuePools(db, now);
  const { userId, restaurantId, pickupPointId, items } = payload || {};

  if (!userId || typeof userId !== 'string') {
    throw makeHttpError(404, 'Student not found.');
  }
  const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId);
  if (!user) throw makeHttpError(404, 'Student not found.');

  const rest = db.prepare('SELECT id, name FROM restaurants WHERE id = ?').get(restaurantId || '');
  if (!rest) throw makeHttpError(400, 'Invalid restaurant.');

  const pp = db.prepare('SELECT id, name FROM pickup_points WHERE id = ?').get(pickupPointId || '');
  if (!pp) throw makeHttpError(400, 'Invalid pickup point.');

  if (!Array.isArray(items) || items.length === 0) {
    throw makeHttpError(400, 'Select at least one item.');
  }

  const seenIds = new Set();
  let totalUnits = 0;
  const normalizedItems = [];
  for (const entry of items) {
    if (!entry || typeof entry.itemId !== 'string') {
      throw makeHttpError(400, 'Invalid item.');
    }
    if (seenIds.has(entry.itemId)) {
      throw makeHttpError(400, 'Duplicate item in order.');
    }
    seenIds.add(entry.itemId);
    const qty = entry.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      throw makeHttpError(400, 'Item quantity must be an integer between 1 and 10.');
    }
    const menuItem = db
      .prepare('SELECT id, name, price, restaurant_id FROM menu_items WHERE id = ?')
      .get(entry.itemId);
    if (!menuItem || menuItem.restaurant_id !== rest.id) {
      throw makeHttpError(400, 'Item does not belong to selected restaurant.');
    }
    totalUnits += qty;
    normalizedItems.push({
      itemId: menuItem.id,
      name: menuItem.name,
      price: menuItem.price,
      qty,
    });
  }
  if (totalUnits > 20) {
    throw makeHttpError(400, 'Total item count cannot exceed 20.');
  }

  const activePoolId = getActivePoolId(db, userId, now);
  if (activePoolId != null) {
    throw makeHttpError(409, 'You are already in a pool.');
  }

  const poolId = tx(db, () => {
    const candidates = db
      .prepare(
        `SELECT p.id,
                (SELECT COUNT(*) FROM pool_members pm WHERE pm.pool_id = p.id) AS member_count,
                (SELECT COUNT(*) FROM pool_members pm WHERE pm.pool_id = p.id AND pm.user_id = ?) AS has_user
         FROM pools p
         WHERE p.status = 'open' AND p.restaurant_id = ? AND p.pickup_point_id = ?
         ORDER BY p.id ASC`
      )
      .all(userId, rest.id, pp.id);

    const open = candidates.find((c) => c.member_count < config.MAX_MEMBERS && c.has_user === 0);
    let targetPoolId;
    if (open) {
      targetPoolId = open.id;
    } else {
      const deadlineMs = now + config.POOL_WINDOW_SECONDS * 1000;
      const res = db
        .prepare(
          `INSERT INTO pools (restaurant_id, pickup_point_id, created_ms, deadline_ms, status)
           VALUES (?, ?, ?, ?, 'open')`
        )
        .run(rest.id, pp.id, now, deadlineMs);
      targetPoolId = Number(res.lastInsertRowid);
    }

    insertMemberWithItems(db, targetPoolId, {
      userId: user.id,
      name: user.name,
      isDemo: false,
      items: normalizedItems,
      now,
    });

    const cnt = db.prepare('SELECT COUNT(*) AS cnt FROM pool_members WHERE pool_id = ?').get(targetPoolId).cnt;
    if (cnt >= config.MAX_MEMBERS) {
      closePool(db, targetPoolId, now);
    }
    return targetPoolId;
  });

  return getPoolView(db, poolId, userId, now);
}

function leavePool(db, poolId, userId, now = Date.now()) {
  closeDuePools(db, now);
  tx(db, () => {
    const pool = db.prepare('SELECT * FROM pools WHERE id = ?').get(poolId);
    if (!pool) throw makeHttpError(404, 'Pool not found.');
    const member = userId
      ? db.prepare('SELECT * FROM pool_members WHERE pool_id = ? AND user_id = ?').get(poolId, userId)
      : undefined;
    if (!member) throw makeHttpError(403, 'Not a member of this pool.');
    if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');

    db.prepare('DELETE FROM pool_members WHERE id = ?').run(member.id);
    const realCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM pool_members WHERE pool_id = ? AND is_demo = 0')
      .get(poolId).cnt;
    if (realCount === 0) {
      db.prepare('DELETE FROM pools WHERE id = ?').run(poolId);
    }
  });
  return { ok: true };
}

function closePoolAsMember(db, poolId, userId, now = Date.now()) {
  closeDuePools(db, now);
  const pool = db.prepare('SELECT * FROM pools WHERE id = ?').get(poolId);
  if (!pool) throw makeHttpError(404, 'Pool not found.');
  const member = userId
    ? db.prepare('SELECT id FROM pool_members WHERE pool_id = ? AND user_id = ?').get(poolId, userId)
    : undefined;
  if (!member) throw makeHttpError(403, 'Not a member of this pool.');
  if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');

  closePool(db, poolId, now);
  return getPoolView(db, poolId, userId, now);
}

function demoFillPool(db, poolId, userId, now = Date.now()) {
  closeDuePools(db, now);
  tx(db, () => {
    const pool = db.prepare('SELECT * FROM pools WHERE id = ?').get(poolId);
    if (!pool) throw makeHttpError(404, 'Pool not found.');
    const member = userId
      ? db.prepare('SELECT id FROM pool_members WHERE pool_id = ? AND user_id = ?').get(poolId, userId)
      : undefined;
    if (!member) throw makeHttpError(403, 'Not a member of this pool.');
    if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');

    const existing = db.prepare('SELECT name FROM pool_members WHERE pool_id = ?').all(poolId);
    const existingNames = new Set(existing.map((e) => e.name));
    let count = existing.length;
    const menuItems = db
      .prepare('SELECT id, name, price FROM menu_items WHERE restaurant_id = ?')
      .all(pool.restaurant_id);

    const target = Math.min(4, config.MAX_MEMBERS);
    for (const demoName of DEMO_FILL_NAMES) {
      if (count >= target || count >= config.MAX_MEMBERS) break;
      if (existingNames.has(demoName)) continue;
      const pick = menuItems[Math.floor(Math.random() * menuItems.length)];
      insertMemberWithItems(db, poolId, {
        userId: null,
        name: demoName,
        isDemo: true,
        items: [{ itemId: pick.id, name: pick.name, price: pick.price, qty: 1 }],
        now,
      });
      existingNames.add(demoName);
      count += 1;
    }
  });
  return getPoolView(db, poolId, userId, now);
}

function collectOrder(db, poolId, userId, otp, now = Date.now()) {
  closeDuePools(db, now);
  const pool = db.prepare('SELECT * FROM pools WHERE id = ?').get(poolId);
  if (!pool) throw makeHttpError(404, 'Pool not found.');

  const members = db.prepare('SELECT * FROM pool_members WHERE pool_id = ? ORDER BY id ASC').all(poolId);
  const member = userId ? members.find((m) => m.user_id === userId) : undefined;
  if (!member) throw makeHttpError(403, 'Not a member of this pool.');
  if (member.collected === 1) throw makeHttpError(409, 'Order already collected.');

  const { stage } = getPoolStage(db, pool, members, now);
  if (stage !== 'arrived') {
    throw makeHttpError(409, 'Your order has not arrived yet.');
  }
  if (String(otp || '').trim() !== String(member.otp)) {
    throw makeHttpError(400, 'Wrong OTP.');
  }

  db.prepare('UPDATE pool_members SET collected = 1 WHERE id = ?').run(member.id);
  return getPoolView(db, poolId, userId, now);
}

module.exports = {
  deliveryShare,
  seedDemoPools,
  closePool,
  closeDuePools,
  getActivePoolId,
  listOpenPools,
  getPoolView,
  joinPool,
  leavePool,
  closePoolAsMember,
  demoFillPool,
  collectOrder,
};
