# PoolPlate — Swiggy Campus Pool & Relay

A working hackathon demo web product (a concept for Swiggy) combining **group campus ordering** and **relay rider dispatch**. Built with Node.js, Express 4, and the built-in `node:sqlite` module — no bundler, no frontend framework, no native builds.

- **Repository:** `https://github.com/Bodapati-Tharak/PoolPlate`
- **Live GitHub Pages demo:** `https://bodapati-tharak.github.io/PoolPlate/`
  - Student app: `https://bodapati-tharak.github.io/PoolPlate/`
  - Rider app: `https://bodapati-tharak.github.io/PoolPlate/rider.html`
  - Dispatch console: `https://bodapati-tharak.github.io/PoolPlate/admin.html`

> **Hosting note:** GitHub Pages serves static files only and cannot run the Node.js/Express + `node:sqlite` backend.
> - Frontend API configuration lives in [public/config.js](public/config.js) (`window.POOLPLATE_API_BASE`).
> - On startup, `public/api-client.js` probes `<apiBase>/api/health` (or same-origin `/api/health`).
> - If the live backend responds `{ ok: true }`, **all** pool, ordering, relay, and savings requests hit the real Express + SQLite backend across all users, browsers, and devices, and **no** Browser Demo Mode banner is shown.
> - If no backend URL is configured on `*.github.io` or the backend is unreachable, it automatically falls back to a local `localStorage` demo mode and displays the Browser Demo Mode banner (with a retry button when a backend URL is configured).
> - You can override per browser session with `?api=https://your-backend-url` or `?api=demo`.
> - Ready-to-deploy backend manifests are included: [render.yaml](render.yaml) (Render with Node 22 + persistent disk) and [Dockerfile](Dockerfile) (Fly.io / Railway / Koyeb with `/data` volume).

## What it does

- **Phase 1 — Campus Pool (Student app `/`):** Students near each other join a single pool for the same restaurant and pickup point (such as Main Gate or a Hostel Block Gate). Everyone pays only for their own food, shares one ₹40 delivery fee, and collects their order at the pickup point with a personal 4-digit OTP.
- **Phase 2 — Relay Dispatch (Rider app `/rider.html` & Dispatch console `/admin.html`):** When a pool closes (or a single order arrives), the dispatch engine chooses between **solo dispatch** (nearest free rider) and **relay dispatch** (a busy **carrier** already passing near the restaurant picks up the extra order, drops it at a **junction**, and hands it off to an idle **finisher** near that junction).

## Prerequisites

- **Node.js 22.13 or newer** (required for the built-in `node:sqlite` module). Check with `node -v`.

## Run locally on Windows

Open a terminal (PowerShell or Command Prompt) in the project folder:

```powershell
cd <Projects>\hackathons\Swiggy
node -v        # must show 22.13 or newer
npm install
npm start
```

Then open:
- Student app: `http://localhost:3000`
- Rider app: `http://localhost:3000/rider.html`
- Dispatch console: `http://localhost:3000/admin.html`

> On Linux/macOS, the same commands work from your local `PoolPlate` project directory.

The app ships with **no login** and ready-made demo data: 5 restaurants (4–6 items each), 5 students (`Asha`, `Rahul`, `Sneha`, `Vikram`, `Priya`), 4 riders (`Arjun`, `Meera`, `Kabir`, `Divya`), and 3 open sample pools.

## Run tests

```bash
npm test
```

Runs:
1. `test-dispatch.js` — unit tests of the dispatch engine using an in-memory SQLite database.
2. `test.js` — end-to-end API integration tests against a child server with a temporary SQLite file.

## Why there is no 405 Method Not Allowed error

A `405 Method Not Allowed` happens when HTML is served by a static server (like VS Code Live Server, `python -m http.server`, or opening an `.html` file directly) and JavaScript sends `POST` requests to it.

This app avoids that completely:
- Express serves **both** the static `public/` pages and all `/api/...` routes on the same port.
- Browser JavaScript uses **only relative URLs** (such as `fetch('/api/restaurants')`).
- Always start the app with `npm start` and visit `http://localhost:3000`.

## Money rules (Phase 1)

All values are integer rupees. Taxes are not modelled.

- Solo delivery fee: **₹40**
- Platform fee per order: **₹5**
- Delivery share with `n` members: `Math.ceil(40 / n)`
- Held at join: `paidNow = itemsTotal + 5 + 40`
- Final total: `finalTotal = itemsTotal + 5 + deliveryShare(n)`
- Refund when pool closes: `refund = paidNow - finalTotal`
- Delivery saved: `saved = 40 - deliveryShare(n)`

While a pool is open these values are live estimates (`pricing.final = false`). After closing they are final (`pricing.final = true`).

## Dispatch rules & demo scenario numbers (Phase 2)

Distances are Euclidean km on a 10 × 10 km campus map.

| Constant | Default | Meaning |
|---|---|---|
| `SIM_SPEED` | `60` | 60 simulated sec per real sec (1 sim min / real sec) |
| `SECONDS_PER_KM` | `180` | 20 km/h travel speed (3 sim min / km) |
| `PREP_SECONDS` | `180` | 3 sim min restaurant preparation time |
| `HANDOFF_SECONDS` | `60` | 1 sim min handoff wait at junction |
| `MAX_CARRIER_DELAY_MIN` | `4` | Max sim min a relay may delay the carrier's own orders |
| `MIN_SAVED_KM` | `0.5` | Relay must save at least 0.5 km |
| `MAX_ETA_PENALTY_MIN` | `2` | Relay arrival must be within +2 sim min of solo ETA |
| `MAX_RIDER_JOBS` | `3` | Max distinct active jobs carried by one rider |

### Demo scenario (`POST /api/dispatch/scenario/relay`)

With all riders at home, Order X (`Campus Bites → Hostel Block B Gate`) and Order Y (`Dosa Corner → Hostel Block A Gate`) created at the same timestamp:

- **Order X (solo):** Arjun — **8.517 km**
- **Order Y (normal solo baseline):** Meera — **9.099 km**, **27.30** sim min
- **Order Y (relay enabled):** Arjun (carrier) → **Central Circle** → Meera (finisher)
  - Relay total km: **5.934 km**
  - Distance saved: **3.165 km** (~35%)
  - Carrier delay: **2.56** sim min (≤ 4 min)
  - Y customer arrival: **26.96** sim min
  - Relay rider-minutes: **19.80** sim min
- North Cross is rejected (delays carrier ~8.3 min > 4 min). East Cross is rejected (saves no distance).

All rider positions and order stages are **derived** from timed rows in the `legs` table and `Date.now()` — no background timers move riders.

## API reference

### General
| Method | Path | Body / query | Result |
|---|---|---|---|
| GET | `/api/health` | | `{ ok: true }` |
| GET | `/api/config` | | Config, pickup points, junctions, restaurants |
| GET | `/api/restaurants` | | Restaurants with nested `items` |
| GET | `/api/students` | | The 5 ready-made students (`u1`–`u5`) |
| POST | `/api/demo/reset` | | Clears pools/jobs/legs/events and reloads 3 sample pools |

### Phase 1 — Pools
| Method | Path | Body / query | Result |
|---|---|---|---|
| GET | `/api/pools/open` | `?pickupPointId=...` | Open pool summaries |
| GET | `/api/users/:userId/active-pool` | | `{ poolId }` or `{ poolId: null }` |
| POST | `/api/pools/join` | `{ userId, restaurantId, pickupPointId, items }` | `201` pool view |
| GET | `/api/pools/:id` | `?userId=...` | Pool view |
| POST | `/api/pools/:id/leave` | `{ userId }` | `{ ok: true }` |
| POST | `/api/pools/:id/close` | `{ userId }` | Pool view (triggers dispatch) |
| POST | `/api/pools/:id/demo-fill` | `{ userId }` | Pool view (fills up to 4 demo members) |
| POST | `/api/pools/:id/collect` | `{ userId, otp }` | Pool view (marks member collected) |

### Phase 2 — Dispatch & Riders
| Method | Path | Body / query | Result |
|---|---|---|---|
| GET | `/api/dispatch/state` | | Live map state, routes, jobs, KPIs, events |
| POST | `/api/dispatch/jobs` | `{ restaurantId, pickupPointId }` | `201` job view |
| POST | `/api/dispatch/settings` | `{ relayEnabled }` | `{ relayEnabled }` |
| POST | `/api/dispatch/scenario/relay` | optional `{ relayEnabled }` | `{ jobs: [jobX, jobY] }` |
| POST | `/api/dispatch/sample-orders` | | `201` `{ jobs: [3 jobs] }` |
| GET | `/api/riders` | | `[{ id, name, color }]` |
| GET | `/api/riders/:id/tasks` | | Rider tasks, handoff codes, route, stats |

## 5-minute demo script

1. **Dispatch Console — baseline (1 min):** Open `/admin.html`, click **Reset demo**, turn **Relay Dispatch OFF**, and click **Run scenario**. Point out the two solo routes on the map and the total km.
2. **Dispatch Console — relay (1 min):** Turn **Relay Dispatch ON** and click **Run scenario**. Watch Arjun detour through **Central Circle** while Meera waits at home and arrives in sync to receive the handoff. Highlight the comparison card (~3.16 km saved, ~35%) and KPI tiles.
3. **Rider App (1 min):** Open `/rider.html` in a second tab. Switch between **Arjun** ("Carry order ... hand over to Meera") and **Meera** ("Receive order ... from Arjun") to show live status changes and the 4-digit handoff code.
4. **Student App — Phase 1 (2 min):** Open `/` in two tabs: tab 1 as **Asha**, tab 2 as **Rahul**, both at **Hostel Block A Gate**. Both see the sample Dosa Corner pool. Join as Asha, refresh to show session recovery, join as Rahul, click **Add demo friends**, then **Close pool now (demo)**. Watch the 5-step timeline progress, test a wrong OTP error, enter the real OTP, and show the **Savings summary** (₹30 saved with 4 members).

## Deploy to Render (free web service)

1. Push this folder to GitHub (excluding `node_modules` and `data/`, already listed in `.gitignore`).
2. On Render: **New → Web Service**, connect the repo.
   - Runtime: **Node**
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/api/health`
3. Add environment variable `NODE_VERSION` = `22` (required for `node:sqlite` on Node 22.13+). Do **not** set `PORT`. See `.env.example` for optional variables (`SIM_SPEED`, `POOL_WINDOW_SECONDS`, `SAMPLE_POOL_WINDOW_SECONDS`, `CORS_ORIGIN`).
   - If you also want the GitHub Pages frontend to talk to this Render backend, set `CORS_ORIGIN=https://bodapati-tharak.github.io` and open `https://bodapati-tharak.github.io/PoolPlate/?api=https://<your-render-service>.onrender.com`.
4. Keep **1 instance**.
5. **Known limit:** Render's free plan disk is ephemeral, so `data/campuspool.db` is cleared when the service sleeps or restarts. The app automatically reseeds on startup. Open the URL a minute before your demo and press **Reset demo**. Locally, `data/campuspool.db` persists across restarts.

## Implementation choices

- All file paths use `path.join(__dirname, ...)` so the server runs correctly from any working directory.
- `pool.stage` returns `"completed"` only when a closed pool has at least one real (`is_demo = 0`) member and every real member has `collected = 1`.
- OTP input state in `student.js` is preserved across 2-second polls so users never lose focus while typing.
- `admin.js` computes the relay customer arrival minutes in the comparison card directly from `(deliveredMs - createdMs) * simSpeed / 60000`.
- Demo-only `SIM_SPEED` defaults to `60` so deliveries finish in ~25–30 real seconds during live judging.
