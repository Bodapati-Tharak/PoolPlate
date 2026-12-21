(function () {
  const STORAGE_KEY = 'poolplate_demo_state_v1';
  const API_BASE_KEY = 'poolplate_api_base';

  const CONFIG = {
    SIM_SPEED: 60,
    POOL_WINDOW_SECONDS: 180,
    SAMPLE_POOL_WINDOW_SECONDS: 1800,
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

  const DEMO_FILL_NAMES = ['Ravi (demo)', 'Sneha (demo)', 'Kiran (demo)'];

  function makeHttpError(status, message) {
    const err = new Error(message);
    err.status = status;
    return err;
  }

  function simSecToMs(s) {
    return Math.round((s * 1000) / CONFIG.SIM_SPEED);
  }

  function kmToMs(km) {
    return simSecToMs(km * CONFIG.SECONDS_PER_KM);
  }

  function msToSimMin(ms) {
    return (ms * CONFIG.SIM_SPEED) / 60000;
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function randomCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  function randomPaymentRef() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = 'SIM-';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function deliveryShare(memberCount) {
    const n = Math.max(1, Number(memberCount) || 1);
    return Math.ceil(CONFIG.DELIVERY_FEE_SOLO / n);
  }

  function parsePoolId(raw) {
    if (!/^\d+$/.test(String(raw))) return null;
    const id = parseInt(raw, 10);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  function createEmptyState() {
    return {
      relayEnabled: true,
      nextPoolId: 1,
      nextMemberId: 1,
      nextJobId: 1,
      nextLegId: 1,
      nextEventId: 1,
      pools: [],
      poolMembers: [],
      jobs: [],
      legs: [],
      events: [],
    };
  }

  function insertMember(state, poolId, { userId, name, isDemo, items, now }) {
    let itemsTotal = 0;
    for (const it of items) itemsTotal += it.price * it.qty;
    const member = {
      id: state.nextMemberId++,
      pool_id: poolId,
      user_id: userId == null ? null : userId,
      name,
      is_demo: isDemo ? 1 : 0,
      items_total: itemsTotal,
      otp: randomCode(),
      payment_ref: randomPaymentRef(),
      collected: 0,
      joined_ms: now,
      items: items.map((it) => ({
        item_id: it.itemId,
        name: it.name,
        price: it.price,
        qty: it.qty,
      })),
    };
    state.poolMembers.push(member);
    return member.id;
  }

  function seedDemoPools(state, now) {
    const deadlineMs = now + CONFIG.SAMPLE_POOL_WINDOW_SECONDS * 1000;
    const getItem = (itemId) => {
      const row = SEED_MENU_ITEMS.find((i) => i.id === itemId);
      if (!row) throw new Error(`Seed item not found: ${itemId}`);
      return { itemId: row.id, name: row.name, price: row.price, qty: 1 };
    };

    const addPool = (restaurantId, pickupPointId) => {
      const id = state.nextPoolId++;
      state.pools.push({
        id,
        restaurant_id: restaurantId,
        pickup_point_id: pickupPointId,
        created_ms: now,
        deadline_ms: deadlineMs,
        status: 'open',
        closed_ms: null,
        job_id: null,
      });
      return id;
    };

    const poolA = addPool('r1', 'pp1');
    insertMember(state, poolA, { userId: null, name: 'Dev (demo)', isDemo: true, items: [getItem('r1-1')], now });
    insertMember(state, poolA, { userId: null, name: 'Nisha (demo)', isDemo: true, items: [getItem('r1-6')], now });

    const poolB = addPool('r2', 'pp2');
    insertMember(state, poolB, { userId: null, name: 'Ishaan (demo)', isDemo: true, items: [getItem('r2-1'), getItem('r2-4')], now });

    const poolC = addPool('r3', 'pp3');
    insertMember(state, poolC, { userId: null, name: 'Karan (demo)', isDemo: true, items: [getItem('r3-1')], now });
    insertMember(state, poolC, { userId: null, name: 'Meghna (demo)', isDemo: true, items: [getItem('r3-2')], now });
    insertMember(state, poolC, { userId: null, name: 'Arun (demo)', isDemo: true, items: [getItem('r3-3')], now });
  }

  function clearDemo(state) {
    state.events = [];
    state.legs = [];
    state.jobs = [];
    state.pools = [];
    state.poolMembers = [];
  }

  let memoryState = null;

  function loadState() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.pools) && Array.isArray(parsed.jobs)) {
          return parsed;
        }
      } catch {
        // Re-seed below if corrupted
      }
    }
    if (memoryState) return memoryState;
    const state = createEmptyState();
    seedDemoPools(state, Date.now());
    saveState(state);
    return state;
  }

  function saveState(state) {
    memoryState = state;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors and keep memoryState
    }
  }

  function byId(arr, id) {
    return arr.find((x) => x.id === id) || null;
  }

  function nameMaps() {
    const riders = new Map(SEED_RIDERS.map((r) => [r.id, r.name]));
    const restaurants = new Map(SEED_RESTAURANTS.map((r) => [r.id, r.name]));
    const junctions = new Map(SEED_JUNCTIONS.map((j) => [j.id, j.name]));
    return { riders, restaurants, junctions };
  }

  function riderState(state, riderId, now) {
    const rider = byId(SEED_RIDERS, riderId);
    if (!rider) return null;
    const legs = state.legs
      .filter((l) => l.rider_id === riderId)
      .sort((a, b) => a.start_ms - b.start_ms || a.id - b.id);

    let latest = null;
    let freeAtMs = 0;
    for (const leg of legs) {
      if (leg.end_ms > freeAtMs) freeAtMs = leg.end_ms;
      if (leg.start_ms <= now) latest = leg;
    }

    let x = rider.home_x;
    let y = rider.home_y;
    if (latest) {
      if (latest.kind === 'travel' && now < latest.end_ms) {
        if (latest.end_ms === latest.start_ms) {
          x = latest.to_x;
          y = latest.to_y;
        } else {
          const t = (now - latest.start_ms) / (latest.end_ms - latest.start_ms);
          x = latest.from_x + (latest.to_x - latest.from_x) * t;
          y = latest.from_y + (latest.to_y - latest.from_y) * t;
        }
      } else {
        x = latest.to_x;
        y = latest.to_y;
      }
    }

    return {
      id: rider.id,
      name: rider.name,
      color: rider.color,
      x,
      y,
      busy: freeAtMs > now,
      freeAtMs,
    };
  }

  function getJobFacts(state, jobId, now) {
    const legs = state.legs
      .filter((l) => l.job_id === jobId)
      .sort((a, b) => a.start_ms - b.start_ms || a.id - b.id);

    let pickedUpMs = null;
    let handoffMs = null;
    let deliveredMs = null;
    let activeLeg = null;
    let latestFinishedLeg = null;

    for (const leg of legs) {
      if (leg.purpose === 'pickup') {
        if (pickedUpMs == null || leg.end_ms > pickedUpMs) pickedUpMs = leg.end_ms;
      } else if (leg.purpose === 'handoff') {
        if (handoffMs == null || leg.end_ms > handoffMs) handoffMs = leg.end_ms;
      } else if (leg.purpose === 'drop') {
        if (deliveredMs == null || leg.end_ms > deliveredMs) deliveredMs = leg.end_ms;
      }
      if (leg.purpose !== 'standby') {
        if (leg.start_ms <= now && now < leg.end_ms) activeLeg = leg;
        if (leg.end_ms <= now) {
          if (!latestFinishedLeg || leg.end_ms >= latestFinishedLeg.end_ms) {
            latestFinishedLeg = leg;
          }
        }
      }
    }

    let stage = 'preparing';
    if (pickedUpMs != null && now >= pickedUpMs) {
      if (deliveredMs != null && now >= deliveredMs) stage = 'arrived';
      else stage = 'on_the_way';
    }

    let currentRiderName = null;
    const riderLeg = activeLeg || latestFinishedLeg;
    if (riderLeg) {
      const r = byId(SEED_RIDERS, riderLeg.rider_id);
      if (r) currentRiderName = r.name;
    }

    return {
      pickedUpMs,
      handoffMs,
      deliveredMs,
      stage,
      currentRiderName,
      handedOver: handoffMs != null && now >= handoffMs,
    };
  }

  function planSolo(state, job, now) {
    const rest = byId(SEED_RESTAURANTS, job.restaurant_id);
    const states = SEED_RIDERS.map((r) => riderState(state, r.id, now));
    const idle = states.filter((s) => !s.busy);

    let chosen;
    let startPos;
    let startMs;

    if (idle.length > 0) {
      idle.sort((a, b) => {
        const da = dist(a, rest);
        const db_ = dist(b, rest);
        if (Math.abs(da - db_) > 1e-9) return da - db_;
        return a.id.localeCompare(b.id);
      });
      chosen = idle[0];
      startPos = { x: chosen.x, y: chosen.y };
      startMs = now;
    } else {
      states.sort((a, b) => {
        if (a.freeAtMs !== b.freeAtMs) return a.freeAtMs - b.freeAtMs;
        return a.id.localeCompare(b.id);
      });
      chosen = states[0];
      const riderLegs = state.legs
        .filter((l) => l.rider_id === chosen.id)
        .sort((a, b) => b.end_ms - a.end_ms || b.id - a.id);
      const lastLeg = riderLegs[0];
      startPos = lastLeg ? { x: lastLeg.to_x, y: lastLeg.to_y } : { x: chosen.x, y: chosen.y };
      startMs = chosen.freeAtMs;
    }

    const dropPos = { x: job.drop_x, y: job.drop_y };
    const dToRest = dist(startPos, rest);
    const dToDrop = dist(rest, dropPos);
    const legs = [];

    let t = startMs;
    const travelToRestMs = kmToMs(dToRest);
    if (travelToRestMs > 0) {
      legs.push({
        rider_id: chosen.id,
        kind: 'travel',
        purpose: 'pickup',
        from_x: startPos.x,
        from_y: startPos.y,
        to_x: rest.x,
        to_y: rest.y,
        start_ms: t,
        end_ms: t + travelToRestMs,
      });
      t += travelToRestMs;
    }
    if (t < job.ready_ms) {
      legs.push({
        rider_id: chosen.id,
        kind: 'wait',
        purpose: 'pickup',
        from_x: rest.x,
        from_y: rest.y,
        to_x: rest.x,
        to_y: rest.y,
        start_ms: t,
        end_ms: job.ready_ms,
      });
      t = job.ready_ms;
    }
    const travelToDropMs = kmToMs(dToDrop);
    if (travelToDropMs > 0) {
      legs.push({
        rider_id: chosen.id,
        kind: 'travel',
        purpose: 'drop',
        from_x: rest.x,
        from_y: rest.y,
        to_x: dropPos.x,
        to_y: dropPos.y,
        start_ms: t,
        end_ms: t + travelToDropMs,
      });
      t += travelToDropMs;
    }

    return {
      riderId: chosen.id,
      riderName: chosen.name,
      legs,
      km: dToRest + dToDrop,
      deliveredMs: t,
      startMs,
      minutes: msToSimMin(t - startMs),
    };
  }

  function buildFinisherLegs(jobId, finisherId, fPos, J, dropPos, now, departF, tF, handoffEnd, dropTravelMs) {
    const legs = [];
    if (departF > now) {
      legs.push({
        job_id: jobId,
        rider_id: finisherId,
        kind: 'wait',
        purpose: 'standby',
        from_x: fPos.x,
        from_y: fPos.y,
        to_x: fPos.x,
        to_y: fPos.y,
        start_ms: now,
        end_ms: departF,
      });
    }
    if (tF > departF) {
      legs.push({
        job_id: jobId,
        rider_id: finisherId,
        kind: 'travel',
        purpose: 'handoff',
        from_x: fPos.x,
        from_y: fPos.y,
        to_x: J.x,
        to_y: J.y,
        start_ms: departF,
        end_ms: tF,
      });
    }
    if (handoffEnd > tF) {
      legs.push({
        job_id: jobId,
        rider_id: finisherId,
        kind: 'wait',
        purpose: 'handoff',
        from_x: J.x,
        from_y: J.y,
        to_x: J.x,
        to_y: J.y,
        start_ms: tF,
        end_ms: handoffEnd,
      });
    }
    if (dropTravelMs > 0) {
      legs.push({
        job_id: jobId,
        rider_id: finisherId,
        kind: 'travel',
        purpose: 'drop',
        from_x: J.x,
        from_y: J.y,
        to_x: dropPos.x,
        to_y: dropPos.y,
        start_ms: handoffEnd,
        end_ms: handoffEnd + dropTravelMs,
      });
    }
    return legs;
  }

  function isBetterRelay(a, b) {
    if (Math.abs(a.savedKm - b.savedKm) > 1e-9) return a.savedKm > b.savedKm;
    if (a.carrierId !== b.carrierId) return a.carrierId < b.carrierId;
    if (a.junctionId !== b.junctionId) return a.junctionId < b.junctionId;
    return a.finisherId < b.finisherId;
  }

  function planRelay(state, job, now, baselinePlan) {
    const rest = byId(SEED_RESTAURANTS, job.restaurant_id);
    const dropPos = { x: job.drop_x, y: job.drop_y };
    const riderStates = SEED_RIDERS.map((r) => riderState(state, r.id, now));

    const getReadyMs = (jid) => {
      if (jid === job.id) return job.ready_ms;
      const row = byId(state.jobs, jid);
      return row ? row.ready_ms : now;
    };

    let bestAccepted = null;
    let bestRejected = null;

    for (const cState of riderStates) {
      if (!cState.busy) continue;
      if (cState.id === baselinePlan.riderId) continue;

      const remLegsAll = state.legs
        .filter((l) => l.rider_id === cState.id && l.end_ms > now)
        .sort((a, b) => a.start_ms - b.start_ms || a.id - b.id);
      if (remLegsAll.length === 0) continue;
      if (remLegsAll.some((l) => l.purpose === 'handoff')) continue;
      if (new Set(remLegsAll.map((l) => l.job_id)).size >= CONFIG.MAX_RIDER_JOBS) continue;

      const remLegs = remLegsAll.filter((l) => l.purpose === 'pickup' || l.purpose === 'drop');
      if (remLegs.length === 0) continue;

      const origStops = [];
      for (const leg of remLegs) {
        const prev = origStops[origStops.length - 1];
        if (prev && prev.jobId === leg.job_id && prev.purpose === leg.purpose) {
          prev.x = leg.to_x;
          prev.y = leg.to_y;
        } else {
          origStops.push({ jobId: leg.job_id, purpose: leg.purpose, x: leg.to_x, y: leg.to_y });
        }
      }

      const oldDelivered = new Map();
      let oldFinalEnd = now;
      for (const leg of remLegsAll) {
        if (leg.end_ms > oldFinalEnd) oldFinalEnd = leg.end_ms;
        if (leg.purpose === 'drop') {
          const cur = oldDelivered.get(leg.job_id) || 0;
          if (leg.end_ms > cur) oldDelivered.set(leg.job_id, leg.end_ms);
        }
      }

      const P = { x: cState.x, y: cState.y };
      let origKm = 0;
      let curPos = P;
      for (const st of origStops) {
        origKm += dist(curPos, st);
        curPos = { x: st.x, y: st.y };
      }

      let k = 0;
      for (let i = 0; i < origStops.length; i++) {
        if (origStops[i].purpose === 'pickup') k = i + 1;
      }

      const finishers = riderStates.filter((f) => !f.busy && f.id !== cState.id);
      if (finishers.length === 0) continue;

      for (const J of SEED_JUNCTIONS) {
        for (const F of finishers) {
          const newStops = [
            ...origStops.slice(0, k),
            { jobId: job.id, purpose: 'pickup', x: rest.x, y: rest.y },
            { jobId: job.id, purpose: 'handoff', x: J.x, y: J.y },
            ...origStops.slice(k),
          ];

          const fPos = { x: F.x, y: F.y };
          const dFToJ = dist(fPos, J);
          const travelF = kmToMs(dFToJ);
          const dJToDrop = dist(J, dropPos);

          let t = now;
          let pos = P;
          let newCarrierKm = 0;
          const carrierLegs = [];
          const newDelivered = new Map();
          let departF = now;
          let tF = now + travelF;
          let handoffEnd = now;

          for (const st of newStops) {
            const d = dist(pos, st);
            newCarrierKm += d;
            const travelMs = kmToMs(d);
            if (travelMs > 0) {
              carrierLegs.push({
                job_id: st.jobId,
                rider_id: cState.id,
                kind: 'travel',
                purpose: st.purpose,
                from_x: pos.x,
                from_y: pos.y,
                to_x: st.x,
                to_y: st.y,
                start_ms: t,
                end_ms: t + travelMs,
              });
              t += travelMs;
            }
            pos = { x: st.x, y: st.y };

            if (st.purpose === 'pickup') {
              const readyMs = getReadyMs(st.jobId);
              if (t < readyMs) {
                carrierLegs.push({
                  job_id: st.jobId,
                  rider_id: cState.id,
                  kind: 'wait',
                  purpose: 'pickup',
                  from_x: pos.x,
                  from_y: pos.y,
                  to_x: pos.x,
                  to_y: pos.y,
                  start_ms: t,
                  end_ms: readyMs,
                });
                t = readyMs;
              }
            } else if (st.purpose === 'handoff') {
              const tC = t;
              departF = Math.max(now, tC - travelF);
              tF = departF + travelF;
              handoffEnd = Math.max(tC, tF) + simSecToMs(CONFIG.HANDOFF_SECONDS);
              if (handoffEnd > tC) {
                carrierLegs.push({
                  job_id: st.jobId,
                  rider_id: cState.id,
                  kind: 'wait',
                  purpose: 'handoff',
                  from_x: pos.x,
                  from_y: pos.y,
                  to_x: pos.x,
                  to_y: pos.y,
                  start_ms: tC,
                  end_ms: handoffEnd,
                });
              }
              t = handoffEnd;
            } else if (st.purpose === 'drop') {
              newDelivered.set(st.jobId, t);
            }
          }

          const newFinalEnd = t;
          const dropTravelMs = kmToMs(dJToDrop);
          const yDelivered = handoffEnd + dropTravelMs;
          const relayKm = (newCarrierKm - origKm) + dFToJ + dJToDrop;
          const savedKm = baselinePlan.km - relayKm;

          let maxCarrierDelayMs = 0;
          for (const [jid, oldEnd] of oldDelivered.entries()) {
            const newEnd = newDelivered.get(jid);
            if (newEnd != null) {
              const delay = newEnd - oldEnd;
              if (delay > maxCarrierDelayMs) maxCarrierDelayMs = delay;
            }
          }
          const carrierDelayMin = msToSimMin(Math.max(0, maxCarrierDelayMs));
          const etaPenaltyMin = msToSimMin(yDelivered - baselinePlan.deliveredMs);
          const carrierExtraMin = msToSimMin(newFinalEnd - oldFinalEnd);
          const relayMinutes = carrierExtraMin + msToSimMin(yDelivered - departF);

          const failReasons = [];
          if (savedKm < CONFIG.MIN_SAVED_KM) {
            failReasons.push(`saves only ${round2(savedKm)} km < ${CONFIG.MIN_SAVED_KM}`);
          }
          if (carrierDelayMin > CONFIG.MAX_CARRIER_DELAY_MIN) {
            failReasons.push(`carrier delay ${round2(carrierDelayMin)} min > ${CONFIG.MAX_CARRIER_DELAY_MIN}`);
          }
          if (etaPenaltyMin > CONFIG.MAX_ETA_PENALTY_MIN) {
            failReasons.push(`ETA penalty ${round2(etaPenaltyMin)} min > ${CONFIG.MAX_ETA_PENALTY_MIN}`);
          }

          if (failReasons.length === 0) {
            const candidate = {
              carrierId: cState.id,
              carrierName: cState.name,
              finisherId: F.id,
              finisherName: F.name,
              junctionId: J.id,
              junctionName: J.name,
              carrierPosNow: P,
              carrierLegs,
              finisherLegs: buildFinisherLegs(job.id, F.id, fPos, J, dropPos, now, departF, tF, handoffEnd, dropTravelMs),
              relayKm,
              savedKm,
              carrierDelayMin,
              etaPenaltyMin,
              relayMinutes,
              yDelivered,
            };
            if (!bestAccepted || isBetterRelay(candidate, bestAccepted)) {
              bestAccepted = candidate;
            }
          } else if (!bestRejected || savedKm > bestRejected.savedKm) {
            bestRejected = { savedKm, reason: failReasons[0] };
          }
        }
      }
    }

    if (bestAccepted) return { plan: bestAccepted, reason: null };
    return { plan: null, reason: bestRejected ? bestRejected.reason : 'no busy carrier' };
  }

  function addLeg(state, leg) {
    state.legs.push({ id: state.nextLegId++, ...leg });
  }

  function createJob(state, { kind, poolId, restaurantId, dropName, dropX, dropY }, now) {
    const readyMs = now + simSecToMs(CONFIG.PREP_SECONDS);
    const job = {
      id: state.nextJobId++,
      kind,
      pool_id: poolId == null ? null : poolId,
      restaurant_id: restaurantId,
      drop_name: dropName,
      drop_x: dropX,
      drop_y: dropY,
      created_ms: now,
      ready_ms: readyMs,
      mode: 'solo',
      baseline_rider_id: null,
      carrier_rider_id: null,
      finisher_rider_id: null,
      junction_id: null,
      handoff_code: randomCode(),
      baseline_km: 0,
      actual_km: 0,
      saved_km: 0,
      baseline_min: 0,
      actual_min: 0,
      carrier_delay_min: 0,
    };
    state.jobs.push(job);

    const baselinePlan = planSolo(state, job, now);
    const relayResult = state.relayEnabled
      ? planRelay(state, job, now, baselinePlan)
      : { plan: null, reason: null };

    if (relayResult.plan) {
      const rp = relayResult.plan;
      const kept = [];
      for (const leg of state.legs) {
        if (leg.rider_id === rp.carrierId && leg.end_ms > now) {
          if (leg.start_ms >= now) continue;
          if (leg.kind === 'travel') {
            leg.end_ms = now;
            leg.to_x = rp.carrierPosNow.x;
            leg.to_y = rp.carrierPosNow.y;
          } else {
            leg.end_ms = now;
          }
        }
        kept.push(leg);
      }
      state.legs = kept;
      for (const leg of rp.carrierLegs) addLeg(state, leg);
      for (const leg of rp.finisherLegs) addLeg(state, leg);

      job.mode = 'relay';
      job.baseline_rider_id = baselinePlan.riderId;
      job.carrier_rider_id = rp.carrierId;
      job.finisher_rider_id = rp.finisherId;
      job.junction_id = rp.junctionId;
      job.baseline_km = baselinePlan.km;
      job.actual_km = rp.relayKm;
      job.saved_km = rp.savedKm;
      job.baseline_min = baselinePlan.minutes;
      job.actual_min = rp.relayMinutes;
      job.carrier_delay_min = rp.carrierDelayMin;

      state.events.push({
        id: state.nextEventId++,
        ts_ms: now,
        job_id: job.id,
        type: 'relay',
        message: `Relay: ${rp.carrierName} carries order #${job.id} to ${rp.junctionName}, ${rp.finisherName} finishes. Saves ${round2(rp.savedKm)} km.`,
      });
    } else {
      for (const leg of baselinePlan.legs) addLeg(state, { job_id: job.id, ...leg });
      job.mode = 'solo';
      job.baseline_rider_id = baselinePlan.riderId;
      job.carrier_rider_id = baselinePlan.riderId;
      job.baseline_km = baselinePlan.km;
      job.actual_km = baselinePlan.km;
      job.saved_km = 0;
      job.baseline_min = baselinePlan.minutes;
      job.actual_min = baselinePlan.minutes;
      job.carrier_delay_min = 0;

      let msg = `Solo: ${baselinePlan.riderName} takes order #${job.id} (nearest free rider).`;
      if (state.relayEnabled && relayResult.reason && relayResult.reason !== 'no busy carrier') {
        msg += ` Relay rejected: ${relayResult.reason}.`;
      }
      state.events.push({ id: state.nextEventId++, ts_ms: now, job_id: job.id, type: 'solo', message: msg });
    }

    return job.id;
  }

  function getJobView(state, jobId, now, maps) {
    const job = byId(state.jobs, jobId);
    if (!job) return null;
    const m = maps || nameMaps();
    const facts = getJobFacts(state, jobId, now);
    return {
      id: job.id,
      kind: job.kind,
      poolId: job.pool_id,
      restaurantName: m.restaurants.get(job.restaurant_id) || job.restaurant_id,
      dropName: job.drop_name,
      mode: job.mode,
      stage: facts.stage,
      currentRiderName: facts.currentRiderName,
      carrierName: job.carrier_rider_id ? m.riders.get(job.carrier_rider_id) || null : null,
      finisherName: job.finisher_rider_id ? m.riders.get(job.finisher_rider_id) || null : null,
      junctionName: job.junction_id ? m.junctions.get(job.junction_id) || null : null,
      baselineRiderName: job.baseline_rider_id ? m.riders.get(job.baseline_rider_id) || null : null,
      baselineKm: round3(job.baseline_km),
      actualKm: round3(job.actual_km),
      savedKm: round3(job.saved_km),
      baselineMin: round2(job.baseline_min),
      actualMin: round2(job.actual_min),
      carrierDelayMin: round2(job.carrier_delay_min),
      handoffCode: job.handoff_code,
      createdMs: job.created_ms,
      pickedUpMs: facts.pickedUpMs,
      handoffMs: facts.handoffMs,
      deliveredMs: facts.deliveredMs,
      handedOver: facts.handedOver,
    };
  }

  function getJobDeliverySummary(state, jobId, now) {
    const view = getJobView(state, jobId, now);
    if (!view) return null;
    const etaSeconds = view.deliveredMs != null ? Math.max(0, Math.ceil((view.deliveredMs - now) / 1000)) : 0;
    return {
      jobId: view.id,
      mode: view.mode,
      stage: view.stage,
      currentRiderName: view.currentRiderName,
      carrierName: view.carrierName,
      finisherName: view.finisherName,
      junctionName: view.junctionName,
      handedOver: view.handedOver,
      etaSeconds,
    };
  }

  function closePool(state, poolId, now) {
    const pool = byId(state.pools, poolId);
    if (!pool || pool.status !== 'open') return pool ? pool.job_id : null;
    const pickup = byId(SEED_PICKUP_POINTS, pool.pickup_point_id);
    pool.status = 'closed';
    pool.closed_ms = now;
    const jobId = createJob(
      state,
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
    pool.job_id = jobId;
    return jobId;
  }

  function closeDuePools(state, now) {
    const due = state.pools
      .filter((p) => p.status === 'open' && p.deadline_ms <= now)
      .sort((a, b) => a.id - b.id);
    for (const p of due) closePool(state, p.id, now);
    return due.length > 0;
  }

  function getPoolMembers(state, poolId) {
    return state.poolMembers.filter((m) => m.pool_id === poolId).sort((a, b) => a.id - b.id);
  }

  function getPoolStage(state, pool, members, now) {
    if (pool.status === 'open') return { stage: 'open', delivery: null };
    const delivery = pool.job_id != null ? getJobDeliverySummary(state, pool.job_id, now) : null;
    const realMembers = members.filter((m) => m.is_demo === 0);
    if (realMembers.length > 0 && realMembers.every((m) => m.collected === 1)) {
      return { stage: 'completed', delivery };
    }
    return { stage: delivery ? delivery.stage : 'preparing', delivery };
  }

  function getActivePoolId(state, userId, now) {
    closeDuePools(state, now);
    if (!byId(SEED_USERS, userId)) throw makeHttpError(404, 'Student not found.');
    const poolIds = Array.from(
      new Set(state.poolMembers.filter((m) => m.user_id === userId && m.collected === 0).map((m) => m.pool_id))
    ).sort((a, b) => b - a);
    for (const pid of poolIds) {
      const pool = byId(state.pools, pid);
      if (!pool) continue;
      const { stage } = getPoolStage(state, pool, getPoolMembers(state, pid), now);
      if (stage !== 'completed') return pid;
    }
    return null;
  }

  function getPoolView(state, poolId, userId, now) {
    closeDuePools(state, now);
    const pool = byId(state.pools, poolId);
    if (!pool) throw makeHttpError(404, 'Pool not found.');
    const rest = byId(SEED_RESTAURANTS, pool.restaurant_id);
    const pp = byId(SEED_PICKUP_POINTS, pool.pickup_point_id);
    const members = getPoolMembers(state, poolId);
    const share = deliveryShare(members.length);
    const { stage, delivery } = getPoolStage(state, pool, members, now);

    let me = null;
    if (userId) {
      const myRow = members.find((m) => m.user_id === userId);
      if (myRow) {
        const paidNow = myRow.items_total + CONFIG.PLATFORM_FEE + CONFIG.DELIVERY_FEE_SOLO;
        const finalTotal = myRow.items_total + CONFIG.PLATFORM_FEE + share;
        me = {
          items: myRow.items.map((it) => ({ itemId: it.item_id, name: it.name, qty: it.qty, price: it.price })),
          itemsTotal: myRow.items_total,
          platformFee: CONFIG.PLATFORM_FEE,
          deliveryHold: CONFIG.DELIVERY_FEE_SOLO,
          paidNow,
          deliveryShare: share,
          finalTotal,
          refund: paidNow - finalTotal,
          otp: pool.status === 'closed' ? myRow.otp : null,
          collected: myRow.collected === 1,
        };
      }
    }

    return {
      id: pool.id,
      restaurant: { id: rest.id, name: rest.name },
      pickupPoint: { id: pp.id, name: pp.name },
      status: pool.status,
      stage,
      deadline: pool.deadline_ms,
      serverTime: now,
      secondsLeft: pool.status === 'open' ? Math.max(0, Math.ceil((pool.deadline_ms - now) / 1000)) : 0,
      memberCount: members.length,
      maxMembers: CONFIG.MAX_MEMBERS,
      members: members.map((m) => ({ name: m.name, isDemo: m.is_demo === 1, collected: m.collected === 1 })),
      pricing: {
        soloDelivery: CONFIG.DELIVERY_FEE_SOLO,
        deliveryShare: share,
        saved: CONFIG.DELIVERY_FEE_SOLO - share,
        final: pool.status === 'closed',
      },
      me,
      delivery: pool.status === 'closed' ? delivery : null,
    };
  }

  function describeRiderLeg(leg, job, maps) {
    if (!leg) return 'Idle';
    const restName = maps.restaurants.get(job.restaurant_id) || 'restaurant';
    const junctionName = job.junction_id ? maps.junctions.get(job.junction_id) || 'junction' : 'junction';
    if (leg.purpose === 'standby') return 'Waiting before relay';
    if (leg.purpose === 'pickup') return leg.kind === 'wait' ? `Waiting at ${restName}` : `Going to ${restName}`;
    if (leg.purpose === 'handoff') {
      if (leg.kind === 'wait') return `Waiting at ${junctionName}`;
      return leg.rider_id === job.carrier_rider_id ? `Carrying to ${junctionName}` : `Going to ${junctionName}`;
    }
    if (leg.purpose === 'drop') return `Delivering to ${job.drop_name}`;
    return `Handling order #${job.id}`;
  }

  function getDispatchState(state, now) {
    const maps = nameMaps();
    const allJobs = [...state.jobs].sort((a, b) => b.id - a.id);
    const jobById = new Map(allJobs.map((j) => [j.id, j]));

    const riders = [];
    const routes = [];
    for (const r of SEED_RIDERS) {
      const st = riderState(state, r.id, now);
      let task = 'Idle';
      if (st.busy) {
        const legs = state.legs
          .filter((l) => l.rider_id === r.id && l.end_ms > now)
          .sort((a, b) => a.start_ms - b.start_ms || a.id - b.id);
        const active = legs.find((l) => l.start_ms <= now && now < l.end_ms) || legs[0];
        if (active) {
          const job = jobById.get(active.job_id);
          task = job ? describeRiderLeg(active, job, maps) : 'Busy';
        }
        const pts = [[round3(st.x), round3(st.y)]];
        for (const l of legs) {
          if (l.purpose === 'standby') continue;
          const p = [round3(l.to_x), round3(l.to_y)];
          const last = pts[pts.length - 1];
          if (Math.abs(p[0] - last[0]) > 1e-3 || Math.abs(p[1] - last[1]) > 1e-3) pts.push(p);
        }
        if (pts.length > 1) routes.push({ riderId: r.id, color: r.color, points: pts });
      }
      riders.push({ id: st.id, name: st.name, color: st.color, x: round3(st.x), y: round3(st.y), busy: st.busy, task });
    }

    let relayJobs = 0;
    let baselineKm = 0;
    let actualKm = 0;
    let savedKm = 0;
    let baselineRiderMin = 0;
    let actualRiderMin = 0;
    for (const j of allJobs) {
      if (j.mode === 'relay') relayJobs += 1;
      baselineKm += j.baseline_km;
      actualKm += j.actual_km;
      savedKm += j.saved_km;
      baselineRiderMin += j.baseline_min;
      actualRiderMin += j.actual_min;
    }

    return {
      now,
      simSpeed: CONFIG.SIM_SPEED,
      relayEnabled: state.relayEnabled,
      riders,
      restaurants: SEED_RESTAURANTS,
      pickupPoints: SEED_PICKUP_POINTS,
      junctions: SEED_JUNCTIONS,
      routes,
      jobs: allJobs.slice(0, 20).map((j) => getJobView(state, j.id, now, maps)),
      kpis: {
        totalJobs: allJobs.length,
        relayJobs,
        baselineKm: round3(baselineKm),
        actualKm: round3(actualKm),
        savedKm: round3(savedKm),
        savedPct: baselineKm > 0 ? Math.round((savedKm / baselineKm) * 100) : 0,
        baselineRiderMin: round2(baselineRiderMin),
        actualRiderMin: round2(actualRiderMin),
        savedRiderMin: round2(baselineRiderMin - actualRiderMin),
      },
      events: [...state.events]
        .sort((a, b) => b.id - a.id)
        .slice(0, 20)
        .map((e) => ({ id: e.id, tsMs: e.ts_ms, message: e.message })),
    };
  }

  function getRiderTasks(state, riderId, now) {
    const st = riderState(state, riderId, now);
    if (!st) return null;
    const maps = nameMaps();
    const allLegs = state.legs
      .filter((l) => l.rider_id === riderId)
      .sort((a, b) => a.start_ms - b.start_ms || a.id - b.id);
    const taskLegs = allLegs.filter((l) => l.purpose !== 'standby');

    const groups = [];
    const groupKeyMap = new Map();
    for (const leg of taskLegs) {
      const key = `${leg.job_id}:${leg.purpose}`;
      let g = groupKeyMap.get(key);
      if (!g) {
        g = { jobId: leg.job_id, purpose: leg.purpose, startMs: leg.start_ms, endMs: leg.end_ms };
        groupKeyMap.set(key, g);
        groups.push(g);
      } else {
        if (leg.start_ms < g.startMs) g.startMs = leg.start_ms;
        if (leg.end_ms > g.endMs) g.endMs = leg.end_ms;
      }
    }

    const tasks = groups.map((g) => {
      const job = byId(state.jobs, g.jobId);
      const restName = job ? maps.restaurants.get(job.restaurant_id) || job.restaurant_id : 'restaurant';
      const junctionName = job && job.junction_id ? maps.junctions.get(job.junction_id) || 'junction' : 'junction';
      const carrierName = job && job.carrier_rider_id ? maps.riders.get(job.carrier_rider_id) || 'carrier' : 'carrier';
      const finisherName = job && job.finisher_rider_id ? maps.riders.get(job.finisher_rider_id) || 'finisher' : 'finisher';

      let label = `Order #${g.jobId}`;
      if (g.purpose === 'pickup') label = `Pick up order #${g.jobId} at ${restName}`;
      else if (g.purpose === 'handoff') {
        label =
          job && job.carrier_rider_id === riderId
            ? `Carry order #${g.jobId} to ${junctionName} and hand over to ${finisherName}`
            : `Receive order #${g.jobId} from ${carrierName} at ${junctionName}`;
      } else if (g.purpose === 'drop') {
        label = `Deliver order #${g.jobId} to ${job ? job.drop_name : 'destination'}`;
      }

      let status = 'upcoming';
      if (g.endMs <= now) status = 'done';
      else if (g.startMs <= now && now < g.endMs) status = 'current';

      const item = { jobId: g.jobId, label, status };
      if (g.purpose === 'handoff' && job) item.handoffCode = job.handoff_code;
      return item;
    });

    const route = [[round3(st.x), round3(st.y)]];
    for (const leg of taskLegs) {
      if (leg.end_ms <= now) continue;
      const p = [round3(leg.to_x), round3(leg.to_y)];
      const last = route[route.length - 1];
      if (Math.abs(p[0] - last[0]) > 1e-3 || Math.abs(p[1] - last[1]) > 1e-3) route.push(p);
    }

    let kmDriven = 0;
    const dropMaxEndByJob = new Map();
    for (const leg of allLegs) {
      if (leg.kind === 'travel' && leg.start_ms < now) {
        const fullDist = dist({ x: leg.from_x, y: leg.from_y }, { x: leg.to_x, y: leg.to_y });
        if (now >= leg.end_ms || leg.end_ms === leg.start_ms) kmDriven += fullDist;
        else kmDriven += fullDist * ((now - leg.start_ms) / (leg.end_ms - leg.start_ms));
      }
      if (leg.purpose === 'drop') {
        const prev = dropMaxEndByJob.get(leg.job_id) || 0;
        if (leg.end_ms > prev) dropMaxEndByJob.set(leg.job_id, leg.end_ms);
      }
    }

    let jobsDone = 0;
    for (const maxEnd of dropMaxEndByJob.values()) {
      if (maxEnd <= now) jobsDone += 1;
    }

    const totalSaved = state.jobs
      .filter((j) => j.mode === 'relay' && (j.carrier_rider_id === riderId || j.finisher_rider_id === riderId))
      .reduce((sum, j) => sum + j.saved_km, 0);

    return {
      rider: { id: st.id, name: st.name, color: st.color, x: round3(st.x), y: round3(st.y), busy: st.busy },
      tasks,
      route,
      stats: { jobsDone, kmDriven: round3(kmDriven), kmSavedForTeam: round3(totalSaved) },
    };
  }

  function handleDemoRequest(method, urlStr, body) {
    const parsed = new URL(urlStr, 'http://local.demo');
    const path = parsed.pathname;
    const now = Date.now();
    const state = loadState();
    let dirty = false;

    try {
      if (method === 'GET' && path === '/api/health') {
        return { status: 200, data: { ok: true, mode: 'browser-demo' } };
      }

      if (method === 'GET' && path === '/api/config') {
        return {
          status: 200,
          data: {
            pickupPoints: SEED_PICKUP_POINTS,
            junctions: SEED_JUNCTIONS,
            restaurants: SEED_RESTAURANTS,
            deliveryFeeSolo: CONFIG.DELIVERY_FEE_SOLO,
            platformFee: CONFIG.PLATFORM_FEE,
            poolWindowSeconds: CONFIG.POOL_WINDOW_SECONDS,
            maxMembers: CONFIG.MAX_MEMBERS,
            simSpeed: CONFIG.SIM_SPEED,
            relayEnabled: state.relayEnabled,
          },
        };
      }

      if (method === 'GET' && path === '/api/restaurants') {
        const out = SEED_RESTAURANTS.map((r) => ({
          id: r.id,
          name: r.name,
          x: r.x,
          y: r.y,
          items: SEED_MENU_ITEMS.filter((it) => it.restaurant_id === r.id).map((it) => ({
            id: it.id,
            name: it.name,
            price: it.price,
          })),
        }));
        return { status: 200, data: out };
      }

      if (method === 'GET' && path === '/api/students') {
        return { status: 200, data: SEED_USERS };
      }

      if (method === 'POST' && path === '/api/demo/reset') {
        clearDemo(state);
        seedDemoPools(state, now);
        dirty = true;
        return { status: 200, data: { ok: true } };
      }

      if (method === 'GET' && path === '/api/pools/open') {
        dirty = closeDuePools(state, now) || dirty;
        const ppId = parsed.searchParams.get('pickupPointId');
        if (!ppId) throw makeHttpError(400, 'pickupPointId is required.');
        if (!byId(SEED_PICKUP_POINTS, ppId)) throw makeHttpError(400, 'Invalid pickup point.');

        const out = state.pools
          .filter((p) => p.status === 'open' && p.pickup_point_id === ppId)
          .sort((a, b) => a.id - b.id)
          .map((p) => {
            const members = getPoolMembers(state, p.id);
            const rest = byId(SEED_RESTAURANTS, p.restaurant_id);
            const pp = byId(SEED_PICKUP_POINTS, p.pickup_point_id);
            return {
              id: p.id,
              restaurantId: p.restaurant_id,
              restaurantName: rest.name,
              pickupPointId: p.pickup_point_id,
              pickupPointName: pp.name,
              memberCount: members.length,
              maxMembers: CONFIG.MAX_MEMBERS,
              secondsLeft: Math.max(0, Math.ceil((p.deadline_ms - now) / 1000)),
              deliveryShareIfYouJoin: deliveryShare(members.length + 1),
              soloDelivery: CONFIG.DELIVERY_FEE_SOLO,
            };
          })
          .filter((p) => p.memberCount < CONFIG.MAX_MEMBERS);
        return { status: 200, data: out };
      }

      const activeMatch = path.match(/^\/api\/users\/([^/]+)\/active-pool$/);
      if (method === 'GET' && activeMatch) {
        const prevDue = closeDuePools(state, now);
        dirty = prevDue || dirty;
        const userId = decodeURIComponent(activeMatch[1]);
        return { status: 200, data: { poolId: getActivePoolId(state, userId, now) } };
      }

      if (method === 'POST' && path === '/api/pools/join') {
        dirty = closeDuePools(state, now) || dirty;
        const { userId, restaurantId, pickupPointId, items } = body || {};
        const user = typeof userId === 'string' ? byId(SEED_USERS, userId) : null;
        if (!user) throw makeHttpError(404, 'Student not found.');
        const rest = byId(SEED_RESTAURANTS, restaurantId || '');
        if (!rest) throw makeHttpError(400, 'Invalid restaurant.');
        const pp = byId(SEED_PICKUP_POINTS, pickupPointId || '');
        if (!pp) throw makeHttpError(400, 'Invalid pickup point.');
        if (!Array.isArray(items) || items.length === 0) throw makeHttpError(400, 'Select at least one item.');

        const seenIds = new Set();
        let totalUnits = 0;
        const normalizedItems = [];
        for (const entry of items) {
          if (!entry || typeof entry.itemId !== 'string') throw makeHttpError(400, 'Invalid item.');
          if (seenIds.has(entry.itemId)) throw makeHttpError(400, 'Duplicate item in order.');
          seenIds.add(entry.itemId);
          const qty = entry.qty;
          if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
            throw makeHttpError(400, 'Item quantity must be an integer between 1 and 10.');
          }
          const menuItem = byId(SEED_MENU_ITEMS, entry.itemId);
          if (!menuItem || menuItem.restaurant_id !== rest.id) {
            throw makeHttpError(400, 'Item does not belong to selected restaurant.');
          }
          totalUnits += qty;
          normalizedItems.push({ itemId: menuItem.id, name: menuItem.name, price: menuItem.price, qty });
        }
        if (totalUnits > 20) throw makeHttpError(400, 'Total item count cannot exceed 20.');
        if (getActivePoolId(state, userId, now) != null) {
          throw makeHttpError(409, 'You are already in a pool.');
        }

        const open = state.pools
          .filter((p) => p.status === 'open' && p.restaurant_id === rest.id && p.pickup_point_id === pp.id)
          .sort((a, b) => a.id - b.id)
          .find((p) => {
            const members = getPoolMembers(state, p.id);
            return members.length < CONFIG.MAX_MEMBERS && !members.some((m) => m.user_id === userId);
          });

        let targetPoolId;
        if (open) {
          targetPoolId = open.id;
        } else {
          targetPoolId = state.nextPoolId++;
          state.pools.push({
            id: targetPoolId,
            restaurant_id: rest.id,
            pickup_point_id: pp.id,
            created_ms: now,
            deadline_ms: now + CONFIG.POOL_WINDOW_SECONDS * 1000,
            status: 'open',
            closed_ms: null,
            job_id: null,
          });
        }
        insertMember(state, targetPoolId, {
          userId: user.id,
          name: user.name,
          isDemo: false,
          items: normalizedItems,
          now,
        });
        if (getPoolMembers(state, targetPoolId).length >= CONFIG.MAX_MEMBERS) {
          closePool(state, targetPoolId, now);
        }
        dirty = true;
        return { status: 201, data: getPoolView(state, targetPoolId, userId, now) };
      }

      const poolMatch = path.match(/^\/api\/pools\/([^/]+)$/);
      if (method === 'GET' && poolMatch) {
        const poolId = parsePoolId(poolMatch[1]);
        if (poolId == null) throw makeHttpError(404, 'Pool not found.');
        dirty = closeDuePools(state, now) || dirty;
        const view = getPoolView(state, poolId, parsed.searchParams.get('userId') || null, now);
        return { status: 200, data: view };
      }

      const poolActionMatch = path.match(/^\/api\/pools\/([^/]+)\/(leave|close|demo-fill|collect)$/);
      if (method === 'POST' && poolActionMatch) {
        const poolId = parsePoolId(poolActionMatch[1]);
        const action = poolActionMatch[2];
        if (poolId == null) throw makeHttpError(404, 'Pool not found.');
        dirty = closeDuePools(state, now) || dirty;
        const pool = byId(state.pools, poolId);
        if (!pool) throw makeHttpError(404, 'Pool not found.');
        const userId = body && body.userId;
        const members = getPoolMembers(state, poolId);
        const member = userId ? members.find((m) => m.user_id === userId) : null;

        if (action === 'leave') {
          if (!member) throw makeHttpError(403, 'Not a member of this pool.');
          if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');
          state.poolMembers = state.poolMembers.filter((m) => m.id !== member.id);
          const realCount = getPoolMembers(state, poolId).filter((m) => m.is_demo === 0).length;
          if (realCount === 0) {
            state.pools = state.pools.filter((p) => p.id !== poolId);
            state.poolMembers = state.poolMembers.filter((m) => m.pool_id !== poolId);
          }
          dirty = true;
          return { status: 200, data: { ok: true } };
        }

        if (action === 'close') {
          if (!member) throw makeHttpError(403, 'Not a member of this pool.');
          if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');
          closePool(state, poolId, now);
          dirty = true;
          return { status: 200, data: getPoolView(state, poolId, userId, now) };
        }

        if (action === 'demo-fill') {
          if (!member) throw makeHttpError(403, 'Not a member of this pool.');
          if (pool.status !== 'open') throw makeHttpError(409, 'Pool already closed.');
          const existingNames = new Set(members.map((m) => m.name));
          let count = members.length;
          const menuItems = SEED_MENU_ITEMS.filter((it) => it.restaurant_id === pool.restaurant_id);
          const target = Math.min(4, CONFIG.MAX_MEMBERS);
          for (const demoName of DEMO_FILL_NAMES) {
            if (count >= target || count >= CONFIG.MAX_MEMBERS) break;
            if (existingNames.has(demoName)) continue;
            const pick = menuItems[Math.floor(Math.random() * menuItems.length)];
            insertMember(state, poolId, {
              userId: null,
              name: demoName,
              isDemo: true,
              items: [{ itemId: pick.id, name: pick.name, price: pick.price, qty: 1 }],
              now,
            });
            existingNames.add(demoName);
            count += 1;
          }
          dirty = true;
          return { status: 200, data: getPoolView(state, poolId, userId, now) };
        }

        if (action === 'collect') {
          if (!member) throw makeHttpError(403, 'Not a member of this pool.');
          if (member.collected === 1) throw makeHttpError(409, 'Order already collected.');
          const { stage } = getPoolStage(state, pool, members, now);
          if (stage !== 'arrived') throw makeHttpError(409, 'Your order has not arrived yet.');
          if (String((body && body.otp) || '').trim() !== String(member.otp)) {
            throw makeHttpError(400, 'Wrong OTP.');
          }
          member.collected = 1;
          dirty = true;
          return { status: 200, data: getPoolView(state, poolId, userId, now) };
        }
      }

      if (method === 'GET' && path === '/api/dispatch/state') {
        dirty = closeDuePools(state, now) || dirty;
        return { status: 200, data: getDispatchState(state, now) };
      }

      if (method === 'POST' && path === '/api/dispatch/jobs') {
        const { restaurantId, pickupPointId } = body || {};
        const rest = byId(SEED_RESTAURANTS, restaurantId || '');
        if (!rest) throw makeHttpError(400, 'Invalid restaurant.');
        const pp = byId(SEED_PICKUP_POINTS, pickupPointId || '');
        if (!pp) throw makeHttpError(400, 'Invalid pickup point.');
        const jobId = createJob(
          state,
          { kind: 'single', poolId: null, restaurantId: rest.id, dropName: pp.name, dropX: pp.x, dropY: pp.y },
          now
        );
        dirty = true;
        return { status: 201, data: getJobView(state, jobId, now) };
      }

      if (method === 'POST' && path === '/api/dispatch/settings') {
        if (!body || typeof body.relayEnabled !== 'boolean') {
          throw makeHttpError(400, 'relayEnabled must be a boolean.');
        }
        state.relayEnabled = body.relayEnabled;
        dirty = true;
        return { status: 200, data: { relayEnabled: state.relayEnabled } };
      }

      if (method === 'POST' && path === '/api/dispatch/scenario/relay') {
        if (body && typeof body.relayEnabled === 'boolean') {
          state.relayEnabled = body.relayEnabled;
        }
        clearDemo(state);
        const pp3 = byId(SEED_PICKUP_POINTS, 'pp3');
        const pp2 = byId(SEED_PICKUP_POINTS, 'pp2');
        const jx = createJob(
          state,
          { kind: 'single', poolId: null, restaurantId: 'r1', dropName: pp3.name, dropX: pp3.x, dropY: pp3.y },
          now
        );
        const jy = createJob(
          state,
          { kind: 'single', poolId: null, restaurantId: 'r2', dropName: pp2.name, dropX: pp2.x, dropY: pp2.y },
          now
        );
        seedDemoPools(state, now);
        dirty = true;
        return { status: 200, data: { jobs: [getJobView(state, jx, now), getJobView(state, jy, now)] } };
      }

      if (method === 'POST' && path === '/api/dispatch/sample-orders') {
        const pairs = [
          ['r5', 'pp1'],
          ['r4', 'pp3'],
          ['r3', 'pp2'],
        ];
        const ids = pairs.map(([restId, ppId]) => {
          const pp = byId(SEED_PICKUP_POINTS, ppId);
          return createJob(
            state,
            { kind: 'single', poolId: null, restaurantId: restId, dropName: pp.name, dropX: pp.x, dropY: pp.y },
            now
          );
        });
        dirty = true;
        return { status: 201, data: { jobs: ids.map((id) => getJobView(state, id, now)) } };
      }

      if (method === 'GET' && path === '/api/riders') {
        return {
          status: 200,
          data: SEED_RIDERS.map((r) => ({ id: r.id, name: r.name, color: r.color })),
        };
      }

      const riderTasksMatch = path.match(/^\/api\/riders\/([^/]+)\/tasks$/);
      if (method === 'GET' && riderTasksMatch) {
        dirty = closeDuePools(state, now) || dirty;
        const data = getRiderTasks(state, decodeURIComponent(riderTasksMatch[1]), now);
        if (!data) throw makeHttpError(404, 'Rider not found.');
        return { status: 200, data };
      }

      return { status: 404, data: { error: 'API route not found.' } };
    } catch (err) {
      return {
        status: err && Number.isInteger(err.status) ? err.status : 500,
        data: { error: err && err.message ? err.message : 'Internal error.' },
      };
    } finally {
      if (dirty) saveState(state);
    }
  }

  function getCandidateBackend() {
    const params = new URLSearchParams(window.location.search);
    const paramApi = params.get('api');
    if (paramApi) {
      if (paramApi === 'demo') {
        try { window.sessionStorage.removeItem(API_BASE_KEY); } catch {}
        return { mode: 'demo', base: '', reason: 'Demo mode requested via ?api=demo.' };
      }
      const cleaned = paramApi.trim().replace(/\/+$/, '');
      try { window.sessionStorage.setItem(API_BASE_KEY, cleaned); } catch {}
      return { mode: 'remote', base: cleaned, reason: '' };
    }
    const globalBase = typeof window.POOLPLATE_API_BASE === 'string'
      ? window.POOLPLATE_API_BASE.trim().replace(/\/+$/, '')
      : '';
    if (globalBase) return { mode: 'remote', base: globalBase, reason: '' };

    let savedBase = '';
    try { savedBase = (window.sessionStorage.getItem(API_BASE_KEY) || '').trim().replace(/\/+$/, ''); } catch {}
    if (savedBase) return { mode: 'remote', base: savedBase, reason: '' };

    const host = window.location.hostname;
    if (host.endsWith('.github.io') || window.location.protocol === 'file:') {
      return {
        mode: 'demo',
        base: '',
        reason: 'No live backend URL is configured for GitHub Pages static hosting.',
      };
    }
    return { mode: 'server', base: '', reason: '' };
  }

  let current = getCandidateBackend();
  let resolvePromise = null;

  function syncDemoBanner() {
    const apply = () => {
      const existing = document.getElementById('poolplate-demo-banner');
      if (current.mode !== 'demo') {
        if (existing) existing.remove();
        return;
      }
      const bar = existing || document.createElement('div');
      bar.id = 'poolplate-demo-banner';
      bar.style.cssText =
        'background:#fff2e6;color:#9a3412;border-bottom:1px solid #ffd5b0;' +
        'font-size:0.78rem;text-align:center;padding:6px 12px;line-height:1.35;';
      bar.textContent = '';

      const detail = current.reason
        ? `Browser Demo Mode (${current.reason}) — data is saved locally in this browser only.`
        : 'Browser Demo Mode — backend unavailable, data is saved locally in this browser only.';
      bar.appendChild(document.createTextNode(detail));

      if (current.retryBase !== undefined && current.retryMode) {
        const spacer = document.createTextNode(' ');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Retry live backend';
        btn.style.cssText =
          'margin-left:6px;padding:2px 8px;font-size:0.74rem;border-radius:6px;' +
          'border:1px solid #e06a0b;background:#fff;color:#9a3412;cursor:pointer;';
        btn.addEventListener('click', () => {
          window.location.reload();
        });
        bar.appendChild(spacer);
        bar.appendChild(btn);
      }

      if (!existing && document.body) {
        document.body.insertBefore(bar, document.body.firstChild);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', apply, { once: true });
    } else {
      apply();
    }
  }

  async function probeBackend(mode, base) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const url = mode === 'remote' ? `${base}/api/health` : '/api/health';
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data && data.ok === true);
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function ensureResolved() {
    if (resolvePromise) return resolvePromise;
    resolvePromise = (async () => {
      const candidate = getCandidateBackend();
      if (candidate.mode === 'demo') {
        current = candidate;
      } else {
        const ok = await probeBackend(candidate.mode, candidate.base);
        if (ok) {
          current = { mode: candidate.mode, base: candidate.base, reason: '' };
        } else {
          const label = candidate.base || window.location.origin;
          current = {
            mode: 'demo',
            base: '',
            reason: `backend at ${label} is unreachable`,
            retryMode: candidate.mode,
            retryBase: candidate.base,
          };
        }
      }
      window.poolPlateMode = current.mode;
      window.poolPlateApiBase = current.base;
      syncDemoBanner();
      return current;
    })();
    return resolvePromise;
  }

  window.poolPlateMode = current.mode;
  window.poolPlateApiBase = current.base;
  window.poolPlateReady = ensureResolved();

  window.poolPlateFetch = async function poolPlateFetch(url, opts) {
    const active = await ensureResolved();
    if (active.mode === 'demo' && typeof url === 'string' && url.startsWith('/api/')) {
      const method = (opts && opts.method ? opts.method : 'GET').toUpperCase();
      let body;
      if (opts && typeof opts.body === 'string' && opts.body.length > 0) {
        try {
          body = JSON.parse(opts.body);
        } catch {
          return {
            ok: false,
            status: 400,
            json: async () => ({ error: 'Invalid JSON body.' }),
          };
        }
      }
      const res = handleDemoRequest(method, url, body);
      return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        json: async () => res.data,
      };
    }
    const target = active.mode === 'remote' && url.startsWith('/api/')
      ? `${active.base}${url}`
      : url;
    return fetch(target, opts);
  };

  // Expose internal handler for automated parity testing when loaded in a VM.
  window.__poolPlateHandleDemoRequest = handleDemoRequest;
})();
