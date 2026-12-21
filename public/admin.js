document.addEventListener('DOMContentLoaded', () => {
  const relayToggle = document.getElementById('relay-toggle');
  const btnScenario = document.getElementById('btn-scenario');
  const btnSample = document.getElementById('btn-sample');
  const btnReset = document.getElementById('btn-reset');
  const orderForm = document.getElementById('test-order-form');
  const orderRest = document.getElementById('order-rest');
  const orderPickup = document.getElementById('order-pickup');
  const kpiTotal = document.getElementById('kpi-total');
  const kpiRelay = document.getElementById('kpi-relay');
  const kpiSavedKm = document.getElementById('kpi-saved-km');
  const kpiSavedPct = document.getElementById('kpi-saved-pct');
  const kpiSavedMin = document.getElementById('kpi-saved-min');
  const simSpeedLabel = document.getElementById('sim-speed-label');
  const mapSvg = document.getElementById('admin-map');
  const comparisonCard = document.getElementById('comparison-card');
  const eventLog = document.getElementById('event-log');
  const jobsTbody = document.getElementById('jobs-tbody');
  const toastEl = document.getElementById('toast');

  let pollHandle = null;
  let toastHandle = null;
  let settingBusy = false;

  function showToast(msg, isError) {
    if (toastHandle) clearTimeout(toastHandle);
    toastEl.textContent = msg;
    toastEl.className = isError ? 'toast error' : 'toast';
    toastHandle = setTimeout(() => toastEl.classList.add('hidden'), 3000);
  }

  async function api(method, url, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await (window.poolPlateFetch ? window.poolPlateFetch(url, opts) : fetch(url, opts));
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong');
    }
    return data;
  }

  async function withDisabled(btn, fn) {
    if (btn) btn.disabled = true;
    try {
      await fn();
    } catch (err) {
      showToast(err.message || 'Something went wrong', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function td(text) {
    const cell = document.createElement('td');
    cell.textContent = String(text);
    return cell;
  }

  function renderComparison(jobs) {
    comparisonCard.textContent = '';
    const relayJob = (jobs || []).find((j) => j.mode === 'relay');
    if (!relayJob) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No relay yet';
      comparisonCard.appendChild(p);
      return;
    }

    const subtitle = document.createElement('div');
    subtitle.className = 'muted';
    subtitle.style.marginBottom = '8px';
    subtitle.textContent = `Order #${relayJob.id}: ${relayJob.restaurantName} → ${relayJob.dropName} via ${relayJob.junctionName}`;
    comparisonCard.appendChild(subtitle);

    const tbl = document.createElement('table');
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    for (const col of ['Metric', 'Normal (Solo)', 'Relay']) {
      const th = document.createElement('th');
      th.textContent = col;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    tbl.appendChild(thead);

    const tb = document.createElement('tbody');
    const soloArrival = relayJob.baselineMin;
    const relayArrival =
      relayJob.deliveredMs != null && relayJob.createdMs != null
        ? Math.round((((relayJob.deliveredMs - relayJob.createdMs) * Number(window.__simSpeed || 60)) / 60000) * 100) / 100
        : relayJob.actualMin;

    const rows = [
      ['Rider(s)', relayJob.baselineRiderName || '-', `${relayJob.carrierName} → ${relayJob.finisherName}`],
      ['Total km', `${relayJob.baselineKm} km`, `${relayJob.actualKm} km`],
      ['Rider minutes', `${relayJob.baselineMin} min`, `${relayJob.actualMin} min`],
      ['Customer arrival', `${soloArrival} min`, `${relayArrival} min`],
    ];
    for (const r of rows) {
      const tr = document.createElement('tr');
      for (const c of r) tr.appendChild(td(c));
      tb.appendChild(tr);
    }
    tbl.appendChild(tb);
    comparisonCard.appendChild(tbl);

    const pct = relayJob.baselineKm > 0
      ? Math.round((relayJob.savedKm / relayJob.baselineKm) * 100)
      : 0;
    const summary = document.createElement('div');
    summary.style.marginTop = '10px';
    summary.style.display = 'flex';
    summary.style.flexWrap = 'wrap';
    summary.style.gap = '8px';

    const b1 = document.createElement('span');
    b1.className = 'badge badge-green';
    b1.textContent = `Distance saved ${relayJob.savedKm} km (${pct}%)`;
    const b2 = document.createElement('span');
    b2.className = 'badge badge-orange';
    b2.textContent = `Carrier delayed by ${relayJob.carrierDelayMin} min`;
    summary.appendChild(b1);
    summary.appendChild(b2);
    comparisonCard.appendChild(summary);
  }

  function renderState(state) {
    window.__simSpeed = state.simSpeed;
    if (!settingBusy) {
      relayToggle.checked = Boolean(state.relayEnabled);
    }
    simSpeedLabel.textContent = `Speed: ${state.simSpeed}× simulated time`;

    kpiTotal.textContent = String(state.kpis.totalJobs);
    kpiRelay.textContent = String(state.kpis.relayJobs);
    kpiSavedKm.textContent = `${state.kpis.savedKm} km`;
    kpiSavedPct.textContent = `${state.kpis.savedPct}% saved`;
    kpiSavedMin.textContent = `${state.kpis.savedRiderMin} min`;

    if (typeof window.drawMap === 'function') {
      window.drawMap(mapSvg, state, {});
    }

    renderComparison(state.jobs);

    // Jobs table
    jobsTbody.textContent = '';
    if (!state.jobs || state.jobs.length === 0) {
      const tr = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 6;
      cell.className = 'muted';
      cell.textContent = 'No jobs yet. Run scenario or create a test order.';
      tr.appendChild(cell);
      jobsTbody.appendChild(tr);
    } else {
      for (const j of state.jobs) {
        const tr = document.createElement('tr');
        tr.appendChild(td(`#${j.id}`));
        tr.appendChild(td(`${j.restaurantName} → ${j.dropName}`));

        const modeTd = document.createElement('td');
        const modeBadge = document.createElement('span');
        modeBadge.className = j.mode === 'relay' ? 'badge badge-orange' : 'badge badge-blue';
        modeBadge.textContent = j.mode === 'relay' ? 'Relay' : 'Solo';
        modeTd.appendChild(modeBadge);
        tr.appendChild(modeTd);

        tr.appendChild(td(j.stage.replace(/_/g, ' ')));
        tr.appendChild(td(j.currentRiderName || '-'));

        const etaSec = j.deliveredMs != null
          ? Math.max(0, Math.ceil((j.deliveredMs - state.now) / 1000))
          : 0;
        const etaText = j.stage === 'arrived'
          ? 'Arrived'
          : `${etaSec}s left (${j.actualKm} km)`;
        tr.appendChild(td(etaText));
        jobsTbody.appendChild(tr);
      }
    }

    // Event log
    eventLog.textContent = '';
    if (!state.events || state.events.length === 0) {
      const li = document.createElement('li');
      li.className = 'muted';
      li.textContent = 'No events yet.';
      eventLog.appendChild(li);
    } else {
      for (const ev of state.events) {
        const li = document.createElement('li');
        li.textContent = ev.message;
        eventLog.appendChild(li);
      }
    }
  }

  async function refresh() {
    try {
      const state = await api('GET', '/api/dispatch/state');
      renderState(state);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  relayToggle.addEventListener('change', async () => {
    settingBusy = true;
    relayToggle.disabled = true;
    try {
      await api('POST', '/api/dispatch/settings', { relayEnabled: relayToggle.checked });
      showToast(`Relay dispatch ${relayToggle.checked ? 'ON' : 'OFF'}`);
      await refresh();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      settingBusy = false;
      relayToggle.disabled = false;
    }
  });

  btnScenario.addEventListener('click', async () => {
    await withDisabled(btnScenario, async () => {
      await api('POST', '/api/dispatch/scenario/relay', { relayEnabled: relayToggle.checked });
      showToast('Scenario started.');
      await refresh();
    });
  });

  btnSample.addEventListener('click', async () => {
    await withDisabled(btnSample, async () => {
      await api('POST', '/api/dispatch/sample-orders');
      showToast('Added 3 sample orders.');
      await refresh();
    });
  });

  btnReset.addEventListener('click', async () => {
    await withDisabled(btnReset, async () => {
      await api('POST', '/api/demo/reset');
      showToast('Demo reset.');
      await refresh();
    });
  });

  orderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = orderForm.querySelector('button[type="submit"]');
    await withDisabled(submitBtn, async () => {
      await api('POST', '/api/dispatch/jobs', {
        restaurantId: orderRest.value,
        pickupPointId: orderPickup.value,
      });
      showToast('Test order created.');
      await refresh();
    });
  });

  async function init() {
    try {
      const cfg = await api('GET', '/api/config');
      orderRest.textContent = '';
      for (const r of cfg.restaurants) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name;
        orderRest.appendChild(opt);
      }
      orderPickup.textContent = '';
      for (const pp of cfg.pickupPoints) {
        const opt = document.createElement('option');
        opt.value = pp.id;
        opt.textContent = pp.name;
        orderPickup.appendChild(opt);
      }

      await refresh();
      if (pollHandle) clearInterval(pollHandle);
      pollHandle = setInterval(refresh, 1000);
    } catch (err) {
      showToast(err.message || 'Failed to load console', true);
    }
  }

  init();
});
