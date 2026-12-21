const { config, tx, getRelayEnabled } = require('./db');

function simSecToMs(s) {
  return Math.round((s * 1000) / config.SIM_SPEED);
}

function kmToMs(km) {
  return simSecToMs(km * config.SECONDS_PER_KM);
}

function msToSimMin(ms) {
  return (ms * config.SIM_SPEED) / 60000;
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

function randomHandoffCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function riderState(db, riderId, now) {
  const rider = db.prepare('SELECT id, name, home_x, home_y, color FROM riders WHERE id = ?').get(riderId);
  if (!rider) return null;

  const legs = db
    .prepare('SELECT * FROM legs WHERE rider_id = ? ORDER BY start_ms ASC, id ASC')
    .all(riderId);

  let latest = null;
  let freeAtMs = 0;
  for (const leg of legs) {
    if (leg.end_ms > freeAtMs) freeAtMs = leg.end_ms;
    if (leg.start_ms <= now) {
      latest = leg;
    }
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

function getJobFacts(db, jobId, now) {
  const legs = db
    .prepare('SELECT * FROM legs WHERE job_id = ? ORDER BY start_ms ASC, id ASC')
    .all(jobId);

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
      if (leg.start_ms <= now && now < leg.end_ms) {
        activeLeg = leg;
      }
      if (leg.end_ms <= now) {
        if (!latestFinishedLeg || leg.end_ms >= latestFinishedLeg.end_ms) {
          latestFinishedLeg = leg;
        }
      }
    }
  }

  let stage = 'preparing';
  if (pickedUpMs != null && now >= pickedUpMs) {
    if (deliveredMs != null && now >= deliveredMs) {
      stage = 'arrived';
    } else {
      stage = 'on_the_way';
    }
  }

  let currentRiderName = null;
  const riderLeg = activeLeg || latestFinishedLeg;
  if (riderLeg) {
    const r = db.prepare('SELECT name FROM riders WHERE id = ?').get(riderLeg.rider_id);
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

function planSolo(db, job, now) {
  const rest = db.prepare('SELECT id, name, x, y FROM restaurants WHERE id = ?').get(job.restaurant_id);
  const riderRows = db.prepare('SELECT id FROM riders ORDER BY id ASC').all();
  const states = riderRows.map((r) => riderState(db, r.id, now));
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
    const lastLeg = db
      .prepare('SELECT to_x, to_y FROM legs WHERE rider_id = ? ORDER BY end_ms DESC, id DESC LIMIT 1')
      .get(chosen.id);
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

  const km = dToRest + dToDrop;
  const minutes = msToSimMin(t - startMs);

  return {
    riderId: chosen.id,
    riderName: chosen.name,
    legs,
    km,
    deliveredMs: t,
    startMs,
    minutes,
  };
}

function saveSoloPlan(db, jobId, plan) {
  const insertLeg = db.prepare(
    `INSERT INTO legs (job_id, rider_id, kind, purpose, from_x, from_y, to_x, to_y, start_ms, end_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const leg of plan.legs) {
    insertLeg.run(
      jobId,
      leg.rider_id,
      leg.kind,
      leg.purpose,
      leg.from_x,
      leg.from_y,
      leg.to_x,
      leg.to_y,
      leg.start_ms,
      leg.end_ms
    );
  }
  db.prepare(
    `UPDATE jobs
     SET mode = 'solo',
         baseline_rider_id = ?,
         carrier_rider_id = ?,
         finisher_rider_id = NULL,
         junction_id = NULL,
         baseline_km = ?,
         actual_km = ?,
         saved_km = 0,
         baseline_min = ?,
         actual_min = ?,
         carrier_delay_min = 0
     WHERE id = ?`
  ).run(plan.riderId, plan.riderId, plan.km, plan.km, plan.minutes, plan.minutes, jobId);
}

function planRelay(db, job, now, baselinePlan) {
  const rest = db.prepare('SELECT id, name, x, y FROM restaurants WHERE id = ?').get(job.restaurant_id);
  const dropPos = { x: job.drop_x, y: job.drop_y };
  const junctions = db.prepare('SELECT id, name, x, y FROM junctions ORDER BY id ASC').all();
  const riderRows = db.prepare('SELECT id FROM riders ORDER BY id ASC').all();
  const riderStates = riderRows.map((r) => riderState(db, r.id, now));

  const jobReadyCache = new Map();
  jobReadyCache.set(job.id, job.ready_ms);
  const getReadyMs = (jid) => {
    if (jobReadyCache.has(jid)) return jobReadyCache.get(jid);
    const row = db.prepare('SELECT ready_ms FROM jobs WHERE id = ?').get(jid);
    const val = row ? row.ready_ms : now;
    jobReadyCache.set(jid, val);
    return val;
  };

  let bestAccepted = null;
  let bestRejected = null;

  for (const cState of riderStates) {
    if (!cState.busy) continue;
    if (cState.id === baselinePlan.riderId) continue;

    const remLegsAll = db
      .prepare('SELECT * FROM legs WHERE rider_id = ? AND end_ms > ? ORDER BY start_ms ASC, id ASC')
      .all(cState.id, now);

    if (remLegsAll.length === 0) continue;

    // Carrier does one relay at a time
    if (remLegsAll.some((l) => l.purpose === 'handoff')) continue;

    const distinctJobIds = new Set(remLegsAll.map((l) => l.job_id));
    if (distinctJobIds.size >= config.MAX_RIDER_JOBS) continue;

    const remLegs = remLegsAll.filter((l) => l.purpose === 'pickup' || l.purpose === 'drop');
    if (remLegs.length === 0) continue;

    // Group remaining legs by (job_id, purpose) in order
    const origStops = [];
    for (const leg of remLegs) {
      const prev = origStops[origStops.length - 1];
      if (prev && prev.jobId === leg.job_id && prev.purpose === leg.purpose) {
        prev.x = leg.to_x;
        prev.y = leg.to_y;
      } else {
        origStops.push({
          jobId: leg.job_id,
          purpose: leg.purpose,
          x: leg.to_x,
          y: leg.to_y,
        });
      }
    }

    // Old delivery times & old final end for C's own jobs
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

    // Original km along remaining stops from P
    let origKm = 0;
    let curPos = P;
    for (const st of origStops) {
      origKm += dist(curPos, st);
      curPos = { x: st.x, y: st.y };
    }

    // Insertion index k: just after the last remaining 'pickup' stop, or 0
    let k = 0;
    for (let i = 0; i < origStops.length; i++) {
      if (origStops[i].purpose === 'pickup') k = i + 1;
    }

    const finishers = riderStates.filter((f) => !f.busy && f.id !== cState.id);
    if (finishers.length === 0) continue;

    for (const J of junctions) {
      for (const F of finishers) {
        const newStops = [
          ...origStops.slice(0, k),
          { jobId: job.id, purpose: 'pickup', x: rest.x, y: rest.y },
          { jobId: job.id, purpose: 'handoff', x: J.x, y: J.y },
          ...origStops.slice(k),
        ];

        const fPos = { x: F.x, y: F.y };
        const travelF = kmToMs(dist(fPos, J));
        const dFToJ = dist(fPos, J);
        const dJToDrop = dist(J, dropPos);

        // Simulate carrier timeline along newStops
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
            handoffEnd = Math.max(tC, tF) + simSecToMs(config.HANDOFF_SECONDS);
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
        if (savedKm < config.MIN_SAVED_KM) {
          failReasons.push(`saves only ${round2(savedKm)} km < ${config.MIN_SAVED_KM}`);
        }
        if (carrierDelayMin > config.MAX_CARRIER_DELAY_MIN) {
          failReasons.push(`carrier delay ${round2(carrierDelayMin)} min > ${config.MAX_CARRIER_DELAY_MIN}`);
        }
        if (etaPenaltyMin > config.MAX_ETA_PENALTY_MIN) {
          failReasons.push(`ETA penalty ${round2(etaPenaltyMin)} min > ${config.MAX_ETA_PENALTY_MIN}`);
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
        } else {
          if (!bestRejected || savedKm > bestRejected.savedKm) {
            bestRejected = {
              savedKm,
              reason: failReasons[0],
            };
          }
        }
      }
    }
  }

  if (bestAccepted) {
    return { plan: bestAccepted, reason: null };
  }
  return {
    plan: null,
    reason: bestRejected ? bestRejected.reason : 'no busy carrier',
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

function saveRelayPlan(db, jobId, baselinePlan, relayPlan, now) {
  const carrierLegsOld = db
    .prepare('SELECT * FROM legs WHERE rider_id = ? AND end_ms > ?')
    .all(relayPlan.carrierId, now);

  const deleteLeg = db.prepare('DELETE FROM legs WHERE id = ?');
  const truncateTravel = db.prepare('UPDATE legs SET end_ms = ?, to_x = ?, to_y = ? WHERE id = ?');
  const truncateWait = db.prepare('UPDATE legs SET end_ms = ? WHERE id = ?');

  for (const leg of carrierLegsOld) {
    if (leg.start_ms >= now) {
      deleteLeg.run(leg.id);
    } else if (leg.kind === 'travel') {
      truncateTravel.run(now, relayPlan.carrierPosNow.x, relayPlan.carrierPosNow.y, leg.id);
    } else {
      truncateWait.run(now, leg.id);
    }
  }

  const insertLeg = db.prepare(
    `INSERT INTO legs (job_id, rider_id, kind, purpose, from_x, from_y, to_x, to_y, start_ms, end_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const leg of relayPlan.carrierLegs) {
    insertLeg.run(
      leg.job_id,
      leg.rider_id,
      leg.kind,
      leg.purpose,
      leg.from_x,
      leg.from_y,
      leg.to_x,
      leg.to_y,
      leg.start_ms,
      leg.end_ms
    );
  }
  for (const leg of relayPlan.finisherLegs) {
    insertLeg.run(
      leg.job_id,
      leg.rider_id,
      leg.kind,
      leg.purpose,
      leg.from_x,
      leg.from_y,
      leg.to_x,
      leg.to_y,
      leg.start_ms,
      leg.end_ms
    );
  }

  db.prepare(
    `UPDATE jobs
     SET mode = 'relay',
         baseline_rider_id = ?,
         carrier_rider_id = ?,
         finisher_rider_id = ?,
         junction_id = ?,
         baseline_km = ?,
         actual_km = ?,
         saved_km = ?,
         baseline_min = ?,
         actual_min = ?,
         carrier_delay_min = ?
     WHERE id = ?`
  ).run(
    baselinePlan.riderId,
    relayPlan.carrierId,
    relayPlan.finisherId,
    relayPlan.junctionId,
    baselinePlan.km,
    relayPlan.relayKm,
    relayPlan.savedKm,
    baselinePlan.minutes,
    relayPlan.relayMinutes,
    relayPlan.carrierDelayMin,
    jobId
  );
}

function createJob(db, { kind, poolId, restaurantId, dropName, dropX, dropY }, now) {
  return tx(db, () => {
    const readyMs = now + simSecToMs(config.PREP_SECONDS);
    const handoffCode = randomHandoffCode();

    const res = db
      .prepare(
        `INSERT INTO jobs
         (kind, pool_id, restaurant_id, drop_name, drop_x, drop_y, created_ms, ready_ms, mode, handoff_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'solo', ?)`
      )
      .run(kind, poolId == null ? null : poolId, restaurantId, dropName, dropX, dropY, now, readyMs, handoffCode);

    const jobId = Number(res.lastInsertRowid);
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);

    const baselinePlan = planSolo(db, job, now);
    const relayEnabled = getRelayEnabled(db);
    let relayResult = { plan: null, reason: null };

    if (relayEnabled) {
      relayResult = planRelay(db, job, now, baselinePlan);
    }

    if (relayResult.plan) {
      saveRelayPlan(db, jobId, baselinePlan, relayResult.plan, now);
      const rp = relayResult.plan;
      const msg = `Relay: ${rp.carrierName} carries order #${jobId} to ${rp.junctionName}, ${rp.finisherName} finishes. Saves ${round2(rp.savedKm)} km.`;
      db.prepare('INSERT INTO events (ts_ms, job_id, type, message) VALUES (?, ?, ?, ?)').run(
        now,
        jobId,
        'relay',
        msg
      );
    } else {
      saveSoloPlan(db, jobId, baselinePlan);
      let msg = `Solo: ${baselinePlan.riderName} takes order #${jobId} (nearest free rider).`;
      if (relayEnabled && relayResult.reason && relayResult.reason !== 'no busy carrier') {
        msg += ` Relay rejected: ${relayResult.reason}.`;
      }
      db.prepare('INSERT INTO events (ts_ms, job_id, type, message) VALUES (?, ?, ?, ?)').run(
        now,
        jobId,
        'solo',
        msg
      );
    }

    return jobId;
  });
}

function getNameMaps(db) {
  const riders = new Map();
  for (const r of db.prepare('SELECT id, name FROM riders').all()) riders.set(r.id, r.name);
  const restaurants = new Map();
  for (const r of db.prepare('SELECT id, name FROM restaurants').all()) restaurants.set(r.id, r.name);
  const junctions = new Map();
  for (const j of db.prepare('SELECT id, name FROM junctions').all()) junctions.set(j.id, j.name);
  return { riders, restaurants, junctions };
}

function getJobView(db, jobId, now, maps = null) {
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
  if (!job) return null;
  const m = maps || getNameMaps(db);
  const facts = getJobFacts(db, jobId, now);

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

function getJobDeliverySummary(db, jobId, now) {
  const view = getJobView(db, jobId, now);
  if (!view) return null;
  const etaSeconds =
    view.deliveredMs != null ? Math.max(0, Math.ceil((view.deliveredMs - now) / 1000)) : 0;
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

function describeRiderLeg(leg, job, maps) {
  if (!leg) return 'Idle';
  const restName = maps.restaurants.get(job.restaurant_id) || 'restaurant';
  const junctionName = job.junction_id ? maps.junctions.get(job.junction_id) || 'junction' : 'junction';
  if (leg.purpose === 'standby') {
    return 'Waiting before relay';
  }
  if (leg.purpose === 'pickup') {
    return leg.kind === 'wait' ? `Waiting at ${restName}` : `Going to ${restName}`;
  }
  if (leg.purpose === 'handoff') {
    if (leg.kind === 'wait') return `Waiting at ${junctionName}`;
    return leg.rider_id === job.carrier_rider_id
      ? `Carrying to ${junctionName}`
      : `Going to ${junctionName}`;
  }
  if (leg.purpose === 'drop') {
    return `Delivering to ${job.drop_name}`;
  }
  return `Handling order #${job.id}`;
}

function getDispatchState(db, now = Date.now()) {
  const maps = getNameMaps(db);
  const restaurants = db.prepare('SELECT id, name, x, y FROM restaurants ORDER BY id ASC').all();
  const pickupPoints = db.prepare('SELECT id, name, x, y FROM pickup_points ORDER BY id ASC').all();
  const junctions = db.prepare('SELECT id, name, x, y FROM junctions ORDER BY id ASC').all();
  const riderRows = db.prepare('SELECT id, name, color FROM riders ORDER BY id ASC').all();

  const jobById = new Map();
  const allJobs = db.prepare('SELECT * FROM jobs ORDER BY id DESC').all();
  for (const j of allJobs) jobById.set(j.id, j);

  const riders = [];
  const routes = [];

  for (const r of riderRows) {
    const st = riderState(db, r.id, now);
    let task = 'Idle';
    if (st.busy) {
      const legs = db
        .prepare('SELECT * FROM legs WHERE rider_id = ? AND end_ms > ? ORDER BY start_ms ASC, id ASC')
        .all(r.id, now);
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
        if (Math.abs(p[0] - last[0]) > 1e-3 || Math.abs(p[1] - last[1]) > 1e-3) {
          pts.push(p);
        }
      }
      if (pts.length > 1) {
        routes.push({ riderId: r.id, color: r.color, points: pts });
      }
    }

    riders.push({
      id: st.id,
      name: st.name,
      color: st.color,
      x: round3(st.x),
      y: round3(st.y),
      busy: st.busy,
      task,
    });
  }

  // KPIs over ALL jobs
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
  const savedPct = baselineKm > 0 ? Math.round((savedKm / baselineKm) * 100) : 0;

  const recentJobs = allJobs.slice(0, 20).map((j) => getJobView(db, j.id, now, maps));
  const events = db
    .prepare('SELECT id, ts_ms, message FROM events ORDER BY id DESC LIMIT 20')
    .all()
    .map((e) => ({ id: e.id, tsMs: e.ts_ms, message: e.message }));

  return {
    now,
    simSpeed: config.SIM_SPEED,
    relayEnabled: getRelayEnabled(db),
    riders,
    restaurants,
    pickupPoints,
    junctions,
    routes,
    jobs: recentJobs,
    kpis: {
      totalJobs: allJobs.length,
      relayJobs,
      baselineKm: round3(baselineKm),
      actualKm: round3(actualKm),
      savedKm: round3(savedKm),
      savedPct,
      baselineRiderMin: round2(baselineRiderMin),
      actualRiderMin: round2(actualRiderMin),
      savedRiderMin: round2(baselineRiderMin - actualRiderMin),
    },
    events,
  };
}

function getRiderTasks(db, riderId, now = Date.now()) {
  const st = riderState(db, riderId, now);
  if (!st) return null;

  const maps = getNameMaps(db);
  const allLegs = db
    .prepare('SELECT * FROM legs WHERE rider_id = ? ORDER BY start_ms ASC, id ASC')
    .all(riderId);

  const taskLegs = allLegs.filter((l) => l.purpose !== 'standby');

  // Group by (job_id, purpose) in time order
  const groups = [];
  const groupKeyMap = new Map();
  for (const leg of taskLegs) {
    const key = `${leg.job_id}:${leg.purpose}`;
    let g = groupKeyMap.get(key);
    if (!g) {
      g = {
        jobId: leg.job_id,
        purpose: leg.purpose,
        startMs: leg.start_ms,
        endMs: leg.end_ms,
      };
      groupKeyMap.set(key, g);
      groups.push(g);
    } else {
      if (leg.start_ms < g.startMs) g.startMs = leg.start_ms;
      if (leg.end_ms > g.endMs) g.endMs = leg.end_ms;
    }
  }

  const jobCache = new Map();
  const getJob = (jid) => {
    if (!jobCache.has(jid)) {
      jobCache.set(jid, db.prepare('SELECT * FROM jobs WHERE id = ?').get(jid));
    }
    return jobCache.get(jid);
  };

  const tasks = groups.map((g) => {
    const job = getJob(g.jobId);
    const restName = job ? maps.restaurants.get(job.restaurant_id) || job.restaurant_id : 'restaurant';
    const junctionName = job && job.junction_id ? maps.junctions.get(job.junction_id) || 'junction' : 'junction';
    const carrierName = job && job.carrier_rider_id ? maps.riders.get(job.carrier_rider_id) || 'carrier' : 'carrier';
    const finisherName = job && job.finisher_rider_id ? maps.riders.get(job.finisher_rider_id) || 'finisher' : 'finisher';

    let label = `Order #${g.jobId}`;
    if (g.purpose === 'pickup') {
      label = `Pick up order #${g.jobId} at ${restName}`;
    } else if (g.purpose === 'handoff') {
      if (job && job.carrier_rider_id === riderId) {
        label = `Carry order #${g.jobId} to ${junctionName} and hand over to ${finisherName}`;
      } else {
        label = `Receive order #${g.jobId} from ${carrierName} at ${junctionName}`;
      }
    } else if (g.purpose === 'drop') {
      label = `Deliver order #${g.jobId} to ${job ? job.drop_name : 'destination'}`;
    }

    let status = 'upcoming';
    if (g.endMs <= now) status = 'done';
    else if (g.startMs <= now && now < g.endMs) status = 'current';

    const item = { jobId: g.jobId, label, status };
    if (g.purpose === 'handoff' && job) {
      item.handoffCode = job.handoff_code;
    }
    return item;
  });

  // Route polyline
  const route = [[round3(st.x), round3(st.y)]];
  for (const leg of taskLegs) {
    if (leg.end_ms <= now) continue;
    const p = [round3(leg.to_x), round3(leg.to_y)];
    const last = route[route.length - 1];
    if (Math.abs(p[0] - last[0]) > 1e-3 || Math.abs(p[1] - last[1]) > 1e-3) {
      route.push(p);
    }
  }

  // Stats
  let kmDriven = 0;
  const dropMaxEndByJob = new Map();
  for (const leg of allLegs) {
    if (leg.kind === 'travel' && leg.start_ms < now) {
      const fullDist = dist({ x: leg.from_x, y: leg.from_y }, { x: leg.to_x, y: leg.to_y });
      if (now >= leg.end_ms || leg.end_ms === leg.start_ms) {
        kmDriven += fullDist;
      } else {
        kmDriven += fullDist * ((now - leg.start_ms) / (leg.end_ms - leg.start_ms));
      }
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

  const savedRow = db
    .prepare(
      `SELECT COALESCE(SUM(saved_km), 0) AS total
       FROM jobs
       WHERE mode = 'relay' AND (carrier_rider_id = ? OR finisher_rider_id = ?)`
    )
    .get(riderId, riderId);

  return {
    rider: {
      id: st.id,
      name: st.name,
      color: st.color,
      x: round3(st.x),
      y: round3(st.y),
      busy: st.busy,
    },
    tasks,
    route,
    stats: {
      jobsDone,
      kmDriven: round3(kmDriven),
      kmSavedForTeam: round3(savedRow ? savedRow.total : 0),
    },
  };
}

module.exports = {
  simSecToMs,
  kmToMs,
  msToSimMin,
  dist,
  riderState,
  getJobFacts,
  planSolo,
  planRelay,
  createJob,
  getJobView,
  getJobDeliverySummary,
  getDispatchState,
  getRiderTasks,
};
