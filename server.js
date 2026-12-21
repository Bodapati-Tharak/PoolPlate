const path = require('node:path');

const majorNode = Number(process.versions.node.split('.')[0]);
if (majorNode < 22) {
  console.error('Please install Node.js 22.13 or newer');
  process.exit(1);
}

const express = require('express');
const { config, openDb, tx, getRelayEnabled, setRelayEnabled, clearDemo, resetDemo } = require('./db');
const dispatch = require('./dispatch');
const pools = require('./pools');

const db = openDb(config.DB_PATH);

// Seed sample pools on first start when both pools and jobs tables are empty.
const poolCnt = db.prepare('SELECT COUNT(*) AS cnt FROM pools').get().cnt;
const jobCnt = db.prepare('SELECT COUNT(*) AS cnt FROM jobs').get().cnt;
if (poolCnt === 0 && jobCnt === 0) {
  pools.seedDemoPools(db, Date.now());
}

const app = express();
app.use(express.json());

// Optional CORS support when the frontend is hosted separately (e.g., GitHub Pages).
const corsOrigin = (process.env.CORS_ORIGIN || '').trim();
if (corsOrigin) {
  const allowedOrigins = corsOrigin.split(',').map((s) => s.trim()).filter(Boolean);
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

app.use(express.static(path.join(__dirname, 'public')));

function handle(fn) {
  return (req, res, next) => {
    try {
      fn(req, res, next);
    } catch (err) {
      next(err);
    }
  };
}

function parsePoolId(raw) {
  if (!/^\d+$/.test(String(raw))) return null;
  const id = parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function makeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// General
app.get('/api/health', handle((req, res) => {
  res.json({ ok: true, mode: 'server', db: config.DB_PATH === ':memory:' ? 'memory' : 'sqlite' });
}));

app.get('/api/config', handle((req, res) => {
  const pickupPoints = db.prepare('SELECT id, name, x, y FROM pickup_points ORDER BY id').all();
  const junctions = db.prepare('SELECT id, name, x, y FROM junctions ORDER BY id').all();
  const restaurants = db.prepare('SELECT id, name, x, y FROM restaurants ORDER BY id').all();
  res.json({
    pickupPoints,
    junctions,
    restaurants,
    deliveryFeeSolo: config.DELIVERY_FEE_SOLO,
    platformFee: config.PLATFORM_FEE,
    poolWindowSeconds: config.POOL_WINDOW_SECONDS,
    maxMembers: config.MAX_MEMBERS,
    simSpeed: config.SIM_SPEED,
    relayEnabled: getRelayEnabled(db),
  });
}));

app.get('/api/restaurants', handle((req, res) => {
  const restaurants = db.prepare('SELECT id, name, x, y FROM restaurants ORDER BY id').all();
  const items = db.prepare('SELECT id, restaurant_id, name, price FROM menu_items ORDER BY id').all();
  const byRest = new Map();
  for (const r of restaurants) {
    byRest.set(r.id, { id: r.id, name: r.name, x: r.x, y: r.y, items: [] });
  }
  for (const it of items) {
    const rest = byRest.get(it.restaurant_id);
    if (rest) rest.items.push({ id: it.id, name: it.name, price: it.price });
  }
  res.json(Array.from(byRest.values()));
}));

app.get('/api/students', handle((req, res) => {
  const students = db.prepare('SELECT id, name FROM users ORDER BY id').all();
  res.json(students);
}));

app.post('/api/demo/reset', handle((req, res) => {
  resetDemo(db, Date.now(), pools.seedDemoPools);
  res.json({ ok: true });
}));

// Phase 1: pools (define /open BEFORE /:id)
app.get('/api/pools/open', handle((req, res) => {
  res.json(pools.listOpenPools(db, req.query.pickupPointId, Date.now()));
}));

app.get('/api/users/:userId/active-pool', handle((req, res) => {
  const poolId = pools.getActivePoolId(db, req.params.userId, Date.now());
  res.json({ poolId });
}));

app.post('/api/pools/join', handle((req, res) => {
  const view = pools.joinPool(db, req.body, Date.now());
  res.status(201).json(view);
}));

app.get('/api/pools/:id', handle((req, res) => {
  const poolId = parsePoolId(req.params.id);
  if (poolId == null) return res.status(404).json({ error: 'Pool not found.' });
  res.json(pools.getPoolView(db, poolId, req.query.userId || null, Date.now()));
}));

app.post('/api/pools/:id/leave', handle((req, res) => {
  const poolId = parsePoolId(req.params.id);
  if (poolId == null) return res.status(404).json({ error: 'Pool not found.' });
  res.json(pools.leavePool(db, poolId, req.body && req.body.userId, Date.now()));
}));

app.post('/api/pools/:id/close', handle((req, res) => {
  const poolId = parsePoolId(req.params.id);
  if (poolId == null) return res.status(404).json({ error: 'Pool not found.' });
  res.json(pools.closePoolAsMember(db, poolId, req.body && req.body.userId, Date.now()));
}));

app.post('/api/pools/:id/demo-fill', handle((req, res) => {
  const poolId = parsePoolId(req.params.id);
  if (poolId == null) return res.status(404).json({ error: 'Pool not found.' });
  res.json(pools.demoFillPool(db, poolId, req.body && req.body.userId, Date.now()));
}));

app.post('/api/pools/:id/collect', handle((req, res) => {
  const poolId = parsePoolId(req.params.id);
  if (poolId == null) return res.status(404).json({ error: 'Pool not found.' });
  res.json(pools.collectOrder(db, poolId, req.body && req.body.userId, req.body && req.body.otp, Date.now()));
}));

// Phase 2: dispatch and riders
app.get('/api/dispatch/state', handle((req, res) => {
  const now = Date.now();
  pools.closeDuePools(db, now);
  res.json(dispatch.getDispatchState(db, now));
}));

app.post('/api/dispatch/jobs', handle((req, res) => {
  const { restaurantId, pickupPointId } = req.body || {};
  const rest = db.prepare('SELECT id FROM restaurants WHERE id = ?').get(restaurantId || '');
  if (!rest) throw makeHttpError(400, 'Invalid restaurant.');
  const pp = db.prepare('SELECT id, name, x, y FROM pickup_points WHERE id = ?').get(pickupPointId || '');
  if (!pp) throw makeHttpError(400, 'Invalid pickup point.');

  const now = Date.now();
  const jobId = dispatch.createJob(
    db,
    {
      kind: 'single',
      poolId: null,
      restaurantId: rest.id,
      dropName: pp.name,
      dropX: pp.x,
      dropY: pp.y,
    },
    now
  );
  res.status(201).json(dispatch.getJobView(db, jobId, now));
}));

app.post('/api/dispatch/settings', handle((req, res) => {
  const body = req.body || {};
  if (typeof body.relayEnabled !== 'boolean') {
    throw makeHttpError(400, 'relayEnabled must be a boolean.');
  }
  const relayEnabled = setRelayEnabled(db, body.relayEnabled);
  res.json({ relayEnabled });
}));

app.post('/api/dispatch/scenario/relay', handle((req, res) => {
  const body = req.body || {};
  if (typeof body.relayEnabled === 'boolean') {
    setRelayEnabled(db, body.relayEnabled);
  }
  const now = Date.now();
  const jobIds = tx(db, () => {
    clearDemo(db);
    const pp3 = db.prepare('SELECT name, x, y FROM pickup_points WHERE id = ?').get('pp3');
    const pp2 = db.prepare('SELECT name, x, y FROM pickup_points WHERE id = ?').get('pp2');
    const jx = dispatch.createJob(
      db,
      { kind: 'single', poolId: null, restaurantId: 'r1', dropName: pp3.name, dropX: pp3.x, dropY: pp3.y },
      now
    );
    const jy = dispatch.createJob(
      db,
      { kind: 'single', poolId: null, restaurantId: 'r2', dropName: pp2.name, dropX: pp2.x, dropY: pp2.y },
      now
    );
    return [jx, jy];
  });
  pools.seedDemoPools(db, now);
  res.json({ jobs: jobIds.map((id) => dispatch.getJobView(db, id, now)) });
}));

app.post('/api/dispatch/sample-orders', handle((req, res) => {
  const now = Date.now();
  const pairs = [
    ['r5', 'pp1'],
    ['r4', 'pp3'],
    ['r3', 'pp2'],
  ];
  const jobIds = tx(db, () => {
    const out = [];
    for (const [restId, ppId] of pairs) {
      const pp = db.prepare('SELECT name, x, y FROM pickup_points WHERE id = ?').get(ppId);
      const id = dispatch.createJob(
        db,
        { kind: 'single', poolId: null, restaurantId: restId, dropName: pp.name, dropX: pp.x, dropY: pp.y },
        now
      );
      out.push(id);
    }
    return out;
  });
  res.status(201).json({ jobs: jobIds.map((id) => dispatch.getJobView(db, id, now)) });
}));

app.get('/api/riders', handle((req, res) => {
  const riders = db.prepare('SELECT id, name, color FROM riders ORDER BY id ASC').all();
  res.json(riders);
}));

app.get('/api/riders/:id/tasks', handle((req, res) => {
  const now = Date.now();
  pools.closeDuePools(db, now);
  const data = dispatch.getRiderTasks(db, req.params.id, now);
  if (!data) throw makeHttpError(404, 'Rider not found.');
  res.json(data);
}));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  const status = err && Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) console.error('Server error:', err);
  res.status(status).json({ error: err && err.message ? err.message : 'Internal server error.' });
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

setInterval(() => {
  try {
    pools.closeDuePools(db, Date.now());
  } catch (err) {
    console.error('Timer error:', err);
  }
}, 1000);

app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`Campus Pool running on port ${config.PORT}`);
});
