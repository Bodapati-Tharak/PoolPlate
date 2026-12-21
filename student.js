document.addEventListener('DOMContentLoaded', () => {
  const elStudent = document.getElementById('student-select');
  const elPickup = document.getElementById('pickup-select');
  const screenHome = document.getElementById('screen-home');
  const screenMenu = document.getElementById('screen-menu');
  const screenPool = document.getElementById('screen-pool');
  const payModal = document.getElementById('pay-modal');
  const modalSummary = document.getElementById('modal-summary');
  const upiInput = document.getElementById('upi-input');
  const modalCancel = document.getElementById('modal-cancel');
  const modalPay = document.getElementById('modal-pay');
  const toastEl = document.getElementById('toast');

  let config = null;
  let students = [];
  let restaurants = [];
  let openPoolsCache = [];
  let currentUserId = null;
  let currentPickupId = null;
  let activeScreen = 'home';
  let currentRestId = null;
  let currentPoolId = null;
  let cart = {};
  let serverOffset = 0;
  let currentPoolDeadline = 0;
  let pollHandle = null;
  let countdownHandle = null;
  let toastHandle = null;
  let otpDraft = '';

  function showToast(msg, isError) {
    if (toastHandle) clearTimeout(toastHandle);
    toastEl.textContent = msg;
    toastEl.className = isError ? 'toast error' : 'toast';
    toastHandle = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 3000);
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
      const err = new Error(data.error || 'Something went wrong');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function clearTimers() {
    if (pollHandle) {
      clearInterval(pollHandle);
      pollHandle = null;
    }
    if (countdownHandle) {
      clearInterval(countdownHandle);
      countdownHandle = null;
    }
  }

  function h(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'className') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) {
          node.setAttribute(k, '');
        } else if (v !== false && v != null) {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (Array.isArray(children)) {
      for (const c of children) {
        if (c == null) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function deliveryShare(n) {
    const solo = config ? config.deliveryFeeSolo : 40;
    return Math.ceil(solo / Math.max(1, n));
  }

  function showOnly(name) {
    activeScreen = name;
    screenHome.classList.toggle('hidden', name !== 'home');
    screenMenu.classList.toggle('hidden', name !== 'menu');
    screenPool.classList.toggle('hidden', name !== 'pool');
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

  async function loadHomeAndMaybeResume() {
    clearTimers();
    showOnly('home');
    try {
      const act = await api('GET', `/api/users/${encodeURIComponent(currentUserId)}/active-pool`);
      if (act && act.poolId != null) {
        await openPoolScreen(act.poolId);
        return;
      }
    } catch (err) {
      showToast(err.message, true);
    }
    renderHomeSkeleton();
    await refreshOpenPools();
    pollHandle = setInterval(refreshOpenPools, 3000);
  }

  function renderHomeSkeleton() {
    screenHome.textContent = '';

    const poolsCard = h('section', { className: 'card' }, [
      h('div', { className: 'row-between', style: 'margin-bottom:8px;' }, [
        h('h2', { style: 'margin:0;', text: 'Pools near you' }),
        h('button', {
          type: 'button',
          className: 'link-btn',
          text: 'Reset demo',
          onClick: async (e) => {
            await withDisabled(e.currentTarget, async () => {
              await api('POST', '/api/demo/reset');
              showToast('Demo data reset.');
              await refreshOpenPools();
            });
          },
        }),
      ]),
      h('div', { id: 'open-pools-list' }, [h('p', { className: 'muted', text: 'Loading open pools...' })]),
    ]);

    const restList = h('div');
    for (const r of restaurants) {
      restList.appendChild(
        h('div', { className: 'list-item row-between' }, [
          h('div', null, [
            h('div', { style: 'font-weight:700;', text: r.name }),
            h('div', { className: 'tiny', text: `${r.items.length} menu items` }),
          ]),
          h('button', {
            type: 'button',
            className: 'btn-sm',
            text: 'Order',
            onClick: () => openMenuScreen(r.id),
          }),
        ])
      );
    }

    const restCard = h('section', { className: 'card' }, [
      h('h2', { text: 'Restaurants' }),
      restList,
    ]);

    screenHome.appendChild(poolsCard);
    screenHome.appendChild(restCard);
  }

  async function refreshOpenPools() {
    if (activeScreen !== 'home') return;
    try {
      const pools = await api('GET', `/api/pools/open?pickupPointId=${encodeURIComponent(currentPickupId)}`);
      openPoolsCache = pools;
      const box = document.getElementById('open-pools-list');
      if (!box) return;
      box.textContent = '';

      if (pools.length === 0) {
        box.appendChild(h('p', { className: 'muted', text: 'No open pools at this pickup point yet. Start one from a restaurant below!' }));
        return;
      }

      for (const p of pools) {
        box.appendChild(
          h('div', { className: 'list-item' }, [
            h('div', { className: 'row-between' }, [
              h('div', { style: 'font-weight:700;', text: p.restaurantName }),
              h('span', { className: 'badge badge-orange', text: formatMmSs(p.secondsLeft) }),
            ]),
            h('div', { className: 'muted', style: 'margin:4px 0 8px;' }, [
              `${p.memberCount} joined · Delivery ₹${p.deliveryShareIfYouJoin} each instead of ₹${p.soloDelivery}`,
            ]),
            h('button', {
              type: 'button',
              className: 'btn-sm',
              text: 'Join',
              onClick: () => openMenuScreen(p.restaurantId),
            }),
          ])
        );
      }
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function openMenuScreen(restId) {
    clearTimers();
    currentRestId = restId;
    cart = {};
    showOnly('menu');
    renderMenuScreen();
  }

  function getProjectedPoolCount(restId) {
    const match = openPoolsCache.find(
      (p) => p.restaurantId === restId && p.pickupPointId === currentPickupId && p.memberCount < p.maxMembers
    );
    return match ? match.memberCount + 1 : 1;
  }

  function renderMenuScreen() {
    const rest = restaurants.find((r) => r.id === currentRestId);
    if (!rest) {
      loadHomeAndMaybeResume();
      return;
    }

    const existingPool = openPoolsCache.find(
      (p) => p.restaurantId === rest.id && p.pickupPointId === currentPickupId && p.memberCount < p.maxMembers
    );
    const projectedN = getProjectedPoolCount(rest.id);
    const shareN = deliveryShare(projectedN);
    const solo = config.deliveryFeeSolo;
    const plat = config.platformFee;

    let itemsTotal = 0;
    let totalUnits = 0;
    for (const it of rest.items) {
      const q = cart[it.id] || 0;
      itemsTotal += it.price * q;
      totalUnits += q;
    }
    const payNow = itemsTotal + plat + solo;

    screenMenu.textContent = '';

    const headerCard = h('section', { className: 'card' }, [
      h('div', { className: 'row-between' }, [
        h('div', null, [
          h('h2', { style: 'margin:0;', text: rest.name }),
          h('div', {
            className: 'tiny',
            text: existingPool
              ? `Joining open pool (${existingPool.memberCount} already joined)`
              : 'Starting a new pool at this pickup point',
          }),
        ]),
        h('button', {
          type: 'button',
          className: 'btn-secondary btn-sm',
          text: 'Back',
          onClick: () => loadHomeAndMaybeResume(),
        }),
      ]),
    ]);

    const menuCard = h('section', { className: 'card' }, [h('h3', { text: 'Menu' })]);
    for (const it of rest.items) {
      const qty = cart[it.id] || 0;
      menuCard.appendChild(
        h('div', { className: 'list-item row-between' }, [
          h('div', null, [
            h('div', { style: 'font-weight:600;', text: it.name }),
            h('div', { className: 'muted', text: `₹${it.price}` }),
          ]),
          h('div', { className: 'qty-control' }, [
            h('button', {
              type: 'button',
              className: 'qty-btn',
              text: '−',
              disabled: qty <= 0,
              onClick: () => {
                cart[it.id] = Math.max(0, qty - 1);
                renderMenuScreen();
              },
            }),
            h('span', { className: 'qty-val', text: String(qty) }),
            h('button', {
              type: 'button',
              className: 'qty-btn',
              text: '+',
              disabled: qty >= 10 || totalUnits >= 20,
              onClick: () => {
                cart[it.id] = Math.min(10, qty + 1);
                renderMenuScreen();
              },
            }),
          ]),
        ])
      );
    }

    const billCard = h('section', { className: 'card' }, [
      h('h3', { text: 'Bill Summary' }),
      h('div', { className: 'bill-row' }, [
        h('span', { text: 'Items total' }),
        h('span', { text: `₹${itemsTotal}` }),
      ]),
      h('div', { className: 'bill-row' }, [
        h('span', { text: 'Platform fee' }),
        h('span', { text: `₹${plat}` }),
      ]),
      h('div', { className: 'bill-row' }, [
        h('span', { text: `Delivery (₹${solo} alone, ₹${shareN} with ${projectedN} ${projectedN === 1 ? 'person' : 'people'})` }),
        h('span', { text: `₹${solo}` }),
      ]),
      h('div', { className: 'bill-row bill-total' }, [
        h('span', { text: 'Pay now' }),
        h('span', { text: `₹${payNow}` }),
      ]),
      h('p', {
        className: 'tiny',
        style: 'margin:6px 0 12px;',
        text: `₹${solo} delivery is held now; the extra is refunded when the pool closes.`,
      }),
      h('button', {
        type: 'button',
        className: 'btn-block',
        disabled: totalUnits === 0,
        text: 'Join pool and pay',
        onClick: () => openPayModal(rest, payNow),
      }),
    ]);

    screenMenu.appendChild(headerCard);
    screenMenu.appendChild(menuCard);
    screenMenu.appendChild(billCard);
  }

  function openPayModal(rest, amount) {
    modalSummary.textContent = `${rest.name} — Pay ₹${amount} (demo hold; delivery savings refunded when pool closes).`;
    if (!upiInput.value.trim()) upiInput.value = 'student@upi';
    payModal.classList.remove('hidden');
  }

  modalCancel.addEventListener('click', () => {
    payModal.classList.add('hidden');
  });

  modalPay.addEventListener('click', async () => {
    if (!upiInput.value.trim()) {
      showToast('Enter a UPI ID.', true);
      return;
    }
    const rest = restaurants.find((r) => r.id === currentRestId);
    if (!rest) return;
    const items = [];
    for (const it of rest.items) {
      const qty = cart[it.id] || 0;
      if (qty > 0) items.push({ itemId: it.id, qty });
    }
    await withDisabled(modalPay, async () => {
      const view = await api('POST', '/api/pools/join', {
        userId: currentUserId,
        restaurantId: rest.id,
        pickupPointId: currentPickupId,
        items,
      });
      payModal.classList.add('hidden');
      otpDraft = '';
      await openPoolScreen(view.id, view);
    });
  });

  async function openPoolScreen(poolId, initialView) {
    clearTimers();
    currentPoolId = poolId;
    otpDraft = '';
    showOnly('pool');
    if (initialView) {
      applyPoolView(initialView);
    } else {
      await pollPool();
    }
    pollHandle = setInterval(pollPool, 2000);
    countdownHandle = setInterval(updateCountdownTick, 1000);
  }

  async function pollPool() {
    if (activeScreen !== 'pool' || currentPoolId == null) return;
    try {
      const view = await api(
        'GET',
        `/api/pools/${currentPoolId}?userId=${encodeURIComponent(currentUserId)}`
      );
      applyPoolView(view);
    } catch (err) {
      if (err.status === 404) {
        clearTimers();
        showToast('Pool is no longer available.', true);
        await loadHomeAndMaybeResume();
      } else {
        showToast(err.message, true);
      }
    }
  }

  function updateCountdownTick() {
    const el = document.getElementById('pool-countdown');
    if (!el || currentPoolDeadline <= 0) return;
    const leftSec = Math.max(0, Math.ceil((currentPoolDeadline - (Date.now() + serverOffset)) / 1000));
    el.textContent = formatMmSs(leftSec);
  }

  function applyPoolView(view) {
    serverOffset = view.serverTime - Date.now();
    currentPoolDeadline = view.deadline;

    // Preserve active OTP input focus & value across polls
    const activeInput = document.getElementById('otp-input');
    const hadFocus = activeInput && document.activeElement === activeInput;
    if (activeInput) otpDraft = activeInput.value;

    screenPool.textContent = '';

    // Header & members
    const chips = h('div', { className: 'chips' });
    for (const m of view.members) {
      const cls = ['chip'];
      if (m.isDemo) cls.push('chip-demo');
      if (m.collected) cls.push('chip-collected');
      const label = m.collected ? `${m.name} ✓` : m.name;
      chips.appendChild(h('span', { className: cls.join(' '), text: label }));
    }

    const topCard = h('section', { className: 'card' }, [
      h('div', { className: 'row-between' }, [
        h('div', null, [
          h('h2', { style: 'margin:0;', text: view.restaurant.name }),
          h('div', { className: 'muted', text: `Pickup: ${view.pickupPoint.name}` }),
        ]),
        h('span', {
          className: view.stage === 'completed' ? 'badge badge-green' : 'badge badge-orange',
          text: `${view.memberCount}/${view.maxMembers} in pool`,
        }),
      ]),
      chips,
    ]);

    if (view.status === 'open') {
      const leftSec = Math.max(0, Math.ceil((view.deadline - (Date.now() + serverOffset)) / 1000));
      topCard.appendChild(h('div', { className: 'countdown', id: 'pool-countdown', text: formatMmSs(leftSec) }));
      topCard.appendChild(h('div', { className: 'tiny', style: 'text-align:center; margin-bottom:10px;', text: 'Pool closes automatically when timer reaches 00:00' }));
      topCard.appendChild(
        h('div', { className: 'btn-row', style: 'justify-content:center;' }, [
          h('button', {
            type: 'button',
            className: 'btn-secondary btn-sm',
            text: 'Add demo friends',
            onClick: async (e) => {
              await withDisabled(e.currentTarget, async () => {
                const v = await api('POST', `/api/pools/${view.id}/demo-fill`, { userId: currentUserId });
                applyPoolView(v);
                showToast('Demo friends added.');
              });
            },
          }),
          h('button', {
            type: 'button',
            className: 'btn-sm',
            text: 'Close pool now (demo)',
            onClick: async (e) => {
              await withDisabled(e.currentTarget, async () => {
                const v = await api('POST', `/api/pools/${view.id}/close`, { userId: currentUserId });
                applyPoolView(v);
                showToast('Pool closed! Dispatch started.');
              });
            },
          }),
          h('button', {
            type: 'button',
            className: 'btn-danger btn-sm',
            text: 'Leave pool',
            onClick: async (e) => {
              await withDisabled(e.currentTarget, async () => {
                await api('POST', `/api/pools/${view.id}/leave`, { userId: currentUserId });
                showToast('You left the pool.');
                await loadHomeAndMaybeResume();
              });
            },
          }),
        ])
      );
    }

    screenPool.appendChild(topCard);

    // 5-step timeline
    const stepOrder = ['open', 'preparing', 'on_the_way', 'arrived', 'completed'];
    const currentIdx = Math.max(0, stepOrder.indexOf(view.stage));
    const stepDefs = [
      { key: 'open', title: 'Pool open' },
      { key: 'preparing', title: 'Preparing' },
      { key: 'on_the_way', title: 'On the way' },
      { key: 'arrived', title: 'Arrived at pickup point' },
      { key: 'completed', title: 'Collected' },
    ];

    const tl = h('ul', { className: 'timeline' });
    stepDefs.forEach((s, idx) => {
      let cls = '';
      if (idx < currentIdx || view.stage === 'completed') cls = 'done';
      else if (idx === currentIdx) cls = 'current';

      const body = [h('div', { className: 'tl-title', text: s.title })];
      if (s.key === 'on_the_way' && view.delivery) {
        const d = view.delivery;
        if (d.currentRiderName) {
          body.push(h('div', { className: 'tl-sub', text: `Rider: ${d.currentRiderName}${d.etaSeconds > 0 ? ` · ETA ${d.etaSeconds}s` : ''}` }));
        }
        if (d.mode === 'relay' && d.finisherName && d.junctionName) {
          const relayMsg = d.handedOver
            ? `Handed over to ${d.finisherName} at ${d.junctionName}`
            : `Order will be handed to ${d.finisherName} at ${d.junctionName}`;
          body.push(h('div', { className: 'tl-sub', style: 'color:#e06a0b; font-weight:600;', text: relayMsg }));
        }
      }
      tl.appendChild(h('li', { className: cls }, [h('div', null, body)]));
    });

    screenPool.appendChild(h('section', { className: 'card' }, [h('h3', { text: 'Order Status' }), tl]));

    // Fee box
    if (view.me) {
      const estTag = view.pricing.final ? 'Final' : 'Estimate';
      const feeCard = h('section', { className: 'card' }, [
        h('div', { className: 'row-between', style: 'margin-bottom:6px;' }, [
          h('h3', { style: 'margin:0;', text: 'Fee Breakdown' }),
          h('span', { className: view.pricing.final ? 'badge badge-green' : 'badge badge-blue', text: estTag }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: 'Your items' }),
          h('span', { text: `₹${view.me.itemsTotal}` }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: 'Platform fee' }),
          h('span', { text: `₹${view.me.platformFee}` }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: 'Delivery alone vs in this pool' }),
          h('span', { text: `₹${view.pricing.soloDelivery} → ₹${view.pricing.deliveryShare}` }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: 'You save on delivery' }),
          h('span', { style: 'color:#1f9d55; font-weight:700;', text: `₹${view.pricing.saved}` }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: 'You paid (held)' }),
          h('span', { text: `₹${view.me.paidNow}` }),
        ]),
        h('div', { className: 'bill-row bill-total' }, [
          h('span', { text: view.pricing.final ? 'Final total' : 'Estimated final total' }),
          h('span', { text: `₹${view.me.finalTotal}` }),
        ]),
        h('div', { className: 'bill-row' }, [
          h('span', { text: view.pricing.final ? 'Refunded to you' : 'Estimated refund' }),
          h('span', { style: 'color:#1f9d55; font-weight:700;', text: `₹${view.me.refund}` }),
        ]),
      ]);
      screenPool.appendChild(feeCard);
    }

    // OTP collection when arrived and not collected
    if (view.me && view.stage === 'arrived' && !view.me.collected) {
      const otpInp = h('input', {
        type: 'text',
        id: 'otp-input',
        placeholder: 'Enter 4-digit OTP',
        value: otpDraft,
        maxlength: '4',
      });
      otpInp.addEventListener('input', () => {
        otpDraft = otpInp.value;
      });

      const collectCard = h('section', { className: 'card' }, [
        h('h3', { text: 'Collect Your Order' }),
        h('div', { className: 'otp-box' }, [
          h('div', { className: 'tiny', text: 'Your personal pickup OTP' }),
          h('div', { className: 'otp-code', text: `Your OTP: ${view.me.otp}` }),
        ]),
        h('div', { className: 'field', style: 'margin-bottom:10px;' }, [
          h('label', { for: 'otp-input', text: 'Confirm OTP' }),
          otpInp,
        ]),
        h('button', {
          type: 'button',
          className: 'btn-block',
          text: 'Collect my order',
          onClick: async (e) => {
            await withDisabled(e.currentTarget, async () => {
              const v = await api('POST', `/api/pools/${view.id}/collect`, {
                userId: currentUserId,
                otp: otpInp.value.trim(),
              });
              otpDraft = '';
              applyPoolView(v);
              showToast('Order collected! Enjoy your meal.');
            });
          },
        }),
      ]);
      screenPool.appendChild(collectCard);

      if (hadFocus) {
        otpInp.focus();
      }
    }

    // Savings summary after collecting
    if (view.me && view.me.collected) {
      const tripsSaved = Math.max(0, view.memberCount - 1);
      const sumCard = h('section', { className: 'card' }, [
        h('div', { className: 'savings-box' }, [
          h('h3', { text: 'Order Collected!' }),
          h('div', { style: 'font-size:1.15rem; font-weight:800;', text: `You saved ₹${view.pricing.saved} on delivery` }),
          h('div', { className: 'muted', style: 'margin:4px 0;', text: `${tripsSaved} delivery trips saved` }),
          h('div', { style: 'font-weight:700; margin-bottom:12px;', text: `Paid ₹${view.me.finalTotal}` }),
          h('button', {
            type: 'button',
            text: 'Order again',
            onClick: async () => {
              clearTimers();
              await loadHomeAndMaybeResume();
            },
          }),
        ]),
      ]);
      screenPool.appendChild(sumCard);
    }
  }

  async function init() {
    try {
      const [cfg, studs, rests] = await Promise.all([
        api('GET', '/api/config'),
        api('GET', '/api/students'),
        api('GET', '/api/restaurants'),
      ]);
      config = cfg;
      students = studs;
      restaurants = rests;

      const savedUser = sessionStorage.getItem('cp_user');
      const savedPickup = sessionStorage.getItem('cp_pickup');

      elStudent.textContent = '';
      for (const s of students) {
        elStudent.appendChild(h('option', { value: s.id, text: s.name }));
      }
      currentUserId = students.some((s) => s.id === savedUser) ? savedUser : students[0].id;
      elStudent.value = currentUserId;
      sessionStorage.setItem('cp_user', currentUserId);

      elPickup.textContent = '';
      for (const pp of config.pickupPoints) {
        elPickup.appendChild(h('option', { value: pp.id, text: pp.name }));
      }
      currentPickupId = config.pickupPoints.some((p) => p.id === savedPickup)
        ? savedPickup
        : config.pickupPoints[0].id;
      elPickup.value = currentPickupId;
      sessionStorage.setItem('cp_pickup', currentPickupId);

      elStudent.addEventListener('change', async () => {
        currentUserId = elStudent.value;
        sessionStorage.setItem('cp_user', currentUserId);
        await loadHomeAndMaybeResume();
      });

      elPickup.addEventListener('change', async () => {
        currentPickupId = elPickup.value;
        sessionStorage.setItem('cp_pickup', currentPickupId);
        await loadHomeAndMaybeResume();
      });

      await loadHomeAndMaybeResume();
    } catch (err) {
      showToast(err.message || 'Failed to load app', true);
    }
  }

  init();
});
