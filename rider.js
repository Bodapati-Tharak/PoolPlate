document.addEventListener('DOMContentLoaded', () => {
  const riderSelect = document.getElementById('rider-select');
  const riderStatus = document.getElementById('rider-status');
  const tasksBox = document.getElementById('rider-tasks');
  const mapSvg = document.getElementById('rider-map');
  const statJobs = document.getElementById('stat-jobs');
  const statKm = document.getElementById('stat-km');
  const statSaved = document.getElementById('stat-saved');
  const toastEl = document.getElementById('toast');

  let currentRiderId = null;
  let pollHandle = null;
  let toastHandle = null;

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

  async function refresh() {
    if (!currentRiderId) return;
    try {
      const [tasksData, state] = await Promise.all([
        api('GET', `/api/riders/${encodeURIComponent(currentRiderId)}/tasks`),
        api('GET', '/api/dispatch/state'),
      ]);

      const busy = Boolean(tasksData.rider.busy);
      riderStatus.textContent = busy ? 'Busy' : 'Idle';
      riderStatus.className = busy ? 'badge badge-orange' : 'badge badge-green';

      tasksBox.textContent = '';
      if (!tasksData.tasks || tasksData.tasks.length === 0) {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = 'No tasks assigned yet.';
        tasksBox.appendChild(p);
      } else {
        for (const t of tasksData.tasks) {
          const card = document.createElement('div');
          card.className = `task-item ${t.status}`;

          const lbl = document.createElement('div');
          lbl.textContent = t.status === 'done' ? `✓ ${t.label}` : t.label;
          card.appendChild(lbl);

          if (t.handoffCode) {
            const codeNote = document.createElement('div');
            codeNote.className = 'tiny';
            codeNote.style.marginTop = '4px';
            codeNote.style.color = '#e06a0b';
            codeNote.style.fontWeight = '700';
            codeNote.textContent = `Handoff code ${t.handoffCode}, show it to the other rider. Demo only.`;
            card.appendChild(codeNote);
          }

          tasksBox.appendChild(card);
        }
      }

      statJobs.textContent = String(tasksData.stats.jobsDone);
      statKm.textContent = String(tasksData.stats.kmDriven);
      statSaved.textContent = String(tasksData.stats.kmSavedForTeam);

      if (typeof window.drawMap === 'function') {
        window.drawMap(mapSvg, state, { highlightRiderId: currentRiderId });
      }
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function startPolling() {
    if (pollHandle) clearInterval(pollHandle);
    pollHandle = setInterval(refresh, 1000);
  }

  async function init() {
    try {
      const riders = await api('GET', '/api/riders');
      const saved = sessionStorage.getItem('cp_rider');
      riderSelect.textContent = '';
      for (const r of riders) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name;
        riderSelect.appendChild(opt);
      }
      currentRiderId = riders.some((r) => r.id === saved) ? saved : riders[0].id;
      riderSelect.value = currentRiderId;
      sessionStorage.setItem('cp_rider', currentRiderId);

      riderSelect.addEventListener('change', async () => {
        currentRiderId = riderSelect.value;
        sessionStorage.setItem('cp_rider', currentRiderId);
        await refresh();
      });

      await refresh();
      startPolling();
    } catch (err) {
      showToast(err.message || 'Failed to load riders', true);
    }
  }

  init();
});
