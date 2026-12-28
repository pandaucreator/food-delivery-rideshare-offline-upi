(function () {
  const VENDORS = [
    {
      id: 'v1',
      name: 'Udupi Darshini Express',
      category: 'South Indian',
      eta: '18–25 min',
      rating: '4.8',
      upiId: 'udupidarshini@okaxis',
      items: [
        { id: 'f1', name: 'Masala Dosa + Filter Coffee', desc: 'Crispy ghee roast with coconut chutney & sambar', price: 110 },
        { id: 'f2', name: 'Idli Vada Combo (3 pcs)', desc: 'Steamed mallige idli with medu vada', price: 85 },
        { id: 'f3', name: 'Bisi Bele Bath Bowl', desc: 'Hot spiced lentil rice with boondi', price: 130 }
      ]
    },
    {
      id: 'v2',
      name: 'DilliTandoor Kitchen',
      category: 'North Indian',
      eta: '25–35 min',
      rating: '4.6',
      upiId: 'dillitandoor@ybl',
      items: [
        { id: 'f4', name: 'Paneer Tikka Thali', desc: '2 butter naan, dal makhani, paneer tikka & raita', price: 240 },
        { id: 'f5', name: 'Chole Bhature (2 pcs)', desc: 'Amritsari chole with pickled onions', price: 150 },
        { id: 'f6', name: 'Hyderabadi Veg Biryani', desc: 'Slow-cooked basmati with mirchi ka salan', price: 210 }
      ]
    },
    {
      id: 'v3',
      name: 'Chai & Chaat Corner',
      category: 'Street Food',
      eta: '12–18 min',
      rating: '4.9',
      upiId: 'chaichaat@paytm',
      items: [
        { id: 'f7', name: 'Pani Puri Box (12 pcs)', desc: 'Mint-tamarind water packed separately', price: 70 },
        { id: 'f8', name: 'Bun Maska + Irani Chai', desc: 'Warm toasted bun with cardamom chai', price: 65 },
        { id: 'f9', name: 'Pav Bhaji Double Butter', desc: 'Mumbai style bhaji with 2 soft pav', price: 135 }
      ]
    }
  ];

  const state = {
    netMode: navigator.onLine ? 'online' : 'mesh',
    role: 'customer',
    customerTab: 'food',
    category: 'all',
    search: '',
    cart: [], // { vendorId, vendorName, upiId, id, name, price, qty }
    selectedVehicle: { type: 'Auto', base: 30, perKm: 14 },
    activeUpiRecordId: null
  };

  const $ = (id) => document.getElementById(id);

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Network Mode Controls
  function setNetMode(mode) {
    state.netMode = mode;
    document.querySelectorAll('[data-net]').forEach((btn) => {
      const m = btn.dataset.net;
      btn.classList.toggle('active', m === mode);
      btn.classList.toggle('mode-weak', m === 'weak' && m === mode);
      btn.classList.toggle('mode-mesh', m === 'mesh' && m === mode);
    });

    const banner = $('netBanner');
    const bannerText = $('netBannerText');
    const rideBadge = $('rideNetworkBadge');
    const meshBadge = $('meshStatusBadge');

    banner.classList.remove('weak', 'mesh');
    if (mode === 'online') {
      bannerText.innerHTML = '<strong>Online mode:</strong> Orders, rides, and UPI direct-pay links sync immediately. Open a second tab as Driver or Vendor to test live dispatch.';
      rideBadge.textContent = 'Live Dispatch';
      rideBadge.className = 'badge green';
      meshBadge.textContent = 'Standby (Online)';
      LocalMoveStore.flushPendingQueue().then(refreshAll);
    } else if (mode === 'weak') {
      banner.classList.add('weak');
      bannerText.innerHTML = '<strong>Weak Signal mode:</strong> Requests are saved locally in IndexedDB first and queued for automatic retry without losing your order.';
      rideBadge.textContent = 'Queued Retry';
      rideBadge.className = 'badge amber';
      meshBadge.textContent = 'Ready if signal drops';
    } else {
      banner.classList.add('mesh');
      bannerText.innerHTML = '<strong>Offline Mesh mode (Bitchat):</strong> Zero cellular data. Ride requests hop phone-to-phone over Bluetooth Low Energy; food orders queue locally.';
      rideBadge.textContent = 'BLE Mesh Relay';
      rideBadge.className = 'badge orange';
      meshBadge.textContent = 'Mesh Active';
    }
  }

  document.querySelectorAll('[data-net]').forEach((btn) => {
    btn.addEventListener('click', () => setNetMode(btn.dataset.net));
  });

  window.addEventListener('online', () => setNetMode('online'));
  window.addEventListener('offline', () => setNetMode('mesh'));

  // Role Switcher
  function setRole(role) {
    state.role = role;
    document.querySelectorAll('[data-role]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === role);
    });
    $('customerView').classList.toggle('hidden', role !== 'customer');
    $('driverView').classList.toggle('hidden', role !== 'driver');
    $('vendorView').classList.toggle('hidden', role !== 'vendor');
    refreshAll();
  }

  document.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', () => setRole(btn.dataset.role));
  });

  // Customer Sub-tabs
  function setCustomerTab(tab) {
    state.customerTab = tab;
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    $('panelFood').classList.toggle('hidden', tab !== 'food');
    $('panelRide').classList.toggle('hidden', tab !== 'ride');
    $('panelActivity').classList.toggle('hidden', tab !== 'activity');
  }

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setCustomerTab(btn.dataset.tab));
  });

  // Render Food Vendors & Menu
  function renderVendors() {
    const q = state.search.trim().toLowerCase();
    const list = $('vendorList');
    const filtered = VENDORS.filter((v) => {
      if (state.category !== 'all' && v.category !== state.category) return false;
      if (!q) return true;
      return v.name.toLowerCase().includes(q) || v.items.some((i) => i.name.toLowerCase().includes(q));
    });

    if (!filtered.length) {
      list.innerHTML = '<div class="panel empty-state">No kitchens match that search.</div>';
      return;
    }

    list.innerHTML = filtered.map((v) => `
      <article class="vendor-card">
        <div class="vendor-top">
          <div>
            <h3>${v.name}</h3>
            <div class="vendor-meta">${v.category} · ${v.eta} · ★ ${v.rating} · UPI: <span class="mono">${v.upiId}</span></div>
          </div>
          <span class="badge green">Direct UPI · 0% Fee</span>
        </div>
        <div class="menu-grid">
          ${v.items.map((item) => `
            <div class="menu-item">
              <div>
                <h4>${item.name}</h4>
                <p>${item.desc}</p>
              </div>
              <div class="menu-foot">
                <span class="price">₹${item.price}</span>
                <button type="button" class="btn btn-teal btn-sm" data-add="${v.id}:${item.id}">+ Add</button>
              </div>
            </div>
          `).join('')}
        </div>
      </article>
    `).join('');

    list.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [vid, iid] = btn.dataset.add.split(':');
        addToCart(vid, iid);
      });
    });
  }

  $('foodSearch').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderVendors();
  });

  document.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.cat;
      document.querySelectorAll('[data-cat]').forEach((c) => c.classList.toggle('active', c === btn));
      renderVendors();
    });
  });

  // Cart Logic
  function addToCart(vendorId, itemId) {
    const vendor = VENDORS.find((v) => v.id === vendorId);
    const item = vendor.items.find((i) => i.id === itemId);
    if (state.cart.length && state.cart[0].vendorId !== vendorId) {
      state.cart = [];
    }
    const existing = state.cart.find((c) => c.id === itemId);
    if (existing) existing.qty += 1;
    else state.cart.push({ vendorId: vendor.id, vendorName: vendor.name, upiId: vendor.upiId, ...item, qty: 1 });
    renderCart();
  }

  function renderCart() {
    const count = state.cart.reduce((s, c) => s + c.qty, 0);
    const total = state.cart.reduce((s, c) => s + c.price * c.qty, 0);
    $('cartCountBadge').textContent = `${count} item${count === 1 ? '' : 's'}`;

    if (!state.cart.length) {
      $('cartItems').innerHTML = '<div class="empty-state">Add dishes from a kitchen to start an order.</div>';
      $('cartForm').classList.add('hidden');
      return;
    }

    $('cartForm').classList.remove('hidden');
    $('cartItems').innerHTML = `
      <div style="font-size:0.82rem;color:var(--muted);font-weight:700;">From ${state.cart[0].vendorName}</div>
      ${state.cart.map((c) => `
        <div class="cart-row">
          <div>
            <strong>${c.name}</strong>
            <div style="font-size:0.82rem;color:var(--muted);">₹${c.price} × ${c.qty}</div>
          </div>
          <div class="qty-ctrl">
            <button type="button" data-dec="${c.id}">-</button>
            <span>${c.qty}</span>
            <button type="button" data-inc="${c.id}">+</button>
          </div>
        </div>
      `).join('')}
    `;

    $('cartItems').querySelectorAll('[data-inc]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = state.cart.find((c) => c.id === b.dataset.inc);
        if (it) it.qty += 1;
        renderCart();
      });
    });
    $('cartItems').querySelectorAll('[data-dec]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = state.cart.find((c) => c.id === b.dataset.dec);
        if (it) {
          it.qty -= 1;
          if (it.qty <= 0) state.cart = state.cart.filter((c) => c.id !== it.id);
        }
        renderCart();
      });
    });

    $('cartTotal').textContent = `₹${total}`;
    const hint = $('cartUpiHint');
    if (total <= 2000) {
      hint.className = 'badge green';
      hint.textContent = `₹${total} ≤ ₹2,000 · UPI Lite & 0% fee direct-pay eligible`;
    } else {
      hint.className = 'badge amber';
      hint.textContent = `₹${total} > ₹2,000 · Standard UPI app checkout (above UPI Lite limit)`;
    }
  }

  $('placeFoodOrderBtn').addEventListener('click', async () => {
    if (!state.cart.length) return;
    const total = state.cart.reduce((s, c) => s + c.price * c.qty, 0);
    const vendor = state.cart[0];
    const record = {
      id: 'ORD-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'food',
      title: `${vendor.vendorName} (${state.cart.reduce((s, c) => s + c.qty, 0)} items)`,
      details: state.cart.map((c) => `${c.qty}× ${c.name}`).join(', '),
      address: $('deliveryAddress').value.trim() || 'Bengaluru',
      customerName: $('customerName').value.trim() || 'Customer',
      amount: total,
      payeeName: vendor.vendorName,
      upiId: vendor.upiId,
      paid: false,
      status: 'pending',
      syncState: state.netMode === 'online' ? 'synced' : 'queued',
      createdAt: Date.now()
    };

    await LocalMoveStore.saveRecord(record);
    state.cart = [];
    renderCart();
    await refreshAll();
    openUpiModal(record);
  });

  // Rideshare Logic
  function updateFares() {
    const km = parseFloat($('distanceSlider').value);
    $('distanceVal').textContent = `${km.toFixed(1)} km`;
    $('fareAuto').textContent = `₹${Math.round(30 + km * 14)}`;
    $('fareMoto').textContent = `₹${Math.round(20 + km * 9)}`;
    $('fareCab').textContent = `₹${Math.round(50 + km * 18)}`;
  }
  $('distanceSlider').addEventListener('input', updateFares);
  updateFares();

  document.querySelectorAll('#vehicleGrid .vehicle-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#vehicleGrid .vehicle-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedVehicle = {
        type: card.dataset.vehicle,
        base: Number(card.dataset.base),
        perKm: Number(card.dataset.perkm)
      };
    });
  });

  function animateMeshRelay(rideId) {
    const nodes = document.querySelectorAll('.hop-node');
    const wires = document.querySelectorAll('.hop-wire');
    nodes.forEach((n) => n.classList.remove('lit'));
    wires.forEach((w) => w.classList.remove('lit'));

    const log = $('meshLog');
    const steps = [
      () => { nodes[0].classList.add('lit'); log.textContent = `[${rideId}] Signed locally. Scanning BLE peers...`; },
      () => { wires[0].classList.add('lit'); nodes[1].classList.add('lit'); log.textContent = `[${rideId}] Hop 1/3 → Relayed to Peer 1 (18m away)`; },
      () => { wires[1].classList.add('lit'); nodes[2].classList.add('lit'); log.textContent = `[${rideId}] Hop 2/3 → Relayed to Peer 2 near MG Road`; },
      () => { wires[2].classList.add('lit'); nodes[3].classList.add('lit'); log.textContent = `[${rideId}] Hop 3/3 → Delivered to nearby Driver!`; }
    ];
    steps.forEach((fn, idx) => setTimeout(fn, idx * 450));
  }

  $('requestRideBtn').addEventListener('click', async () => {
    const km = parseFloat($('distanceSlider').value);
    const fare = Math.round(state.selectedVehicle.base + km * state.selectedVehicle.perKm);
    const pickup = $('pickupInput').value.trim() || 'Current Location';
    const dropoff = $('dropoffInput').value.trim() || 'Destination';
    const isMesh = state.netMode === 'mesh';

    const record = {
      id: 'RIDE-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'ride',
      title: `${state.selectedVehicle.type} · ${pickup} → ${dropoff}`,
      details: `${km.toFixed(1)} km estimated · Direct UPI to driver`,
      address: `${pickup} → ${dropoff}`,
      customerName: $('customerName').value.trim() || 'Rider',
      amount: fare,
      payeeName: 'Ravi Kumar (Driver)',
      upiId: 'ravikumar.driver@okicici',
      paid: false,
      status: 'searching',
      syncState: state.netMode === 'online' ? 'synced' : (isMesh ? 'mesh_relayed' : 'queued'),
      createdAt: Date.now()
    };

    await LocalMoveStore.saveRecord(record);
    if (isMesh) animateMeshRelay(record.id);
    await refreshAll();
    setCustomerTab('activity');
  });

  // UPI Modal
  function openUpiModal(record) {
    state.activeUpiRecordId = record.id;
    const uri = `upi://pay?pa=${encodeURIComponent(record.upiId)}&pn=${encodeURIComponent(record.payeeName)}&am=${record.amount}&cu=INR&tn=${encodeURIComponent(record.id)}`;

    $('upiModalTitle').textContent = `Pay ₹${record.amount} Direct via UPI`;
    $('upiPayeeInfo').innerHTML = `Paying <strong>${record.payeeName}</strong> (<span class="mono">${record.upiId}</span>) · 0% platform gateway fee`;

    const badge = $('upiLimitBadge');
    if (record.amount <= 2000) {
      badge.className = 'badge green';
      badge.textContent = `₹${record.amount} ≤ ₹2,000 · UPI Lite / Fee-free eligible`;
    } else {
      badge.className = 'badge amber';
      badge.textContent = `₹${record.amount} > ₹2,000 · Standard UPI PIN required`;
    }

    $('upiUriText').textContent = uri;
    $('upiDeepLink').href = uri;
    renderUpiQr($('upiQrCanvas'), uri);
    $('upiModal').classList.add('open');
  }

  $('closeUpiModalBtn').addEventListener('click', () => $('upiModal').classList.remove('open'));
  $('copyUpiBtn').addEventListener('click', async () => {
    const records = await LocalMoveStore.getAllRecords();
    const rec = records.find((r) => r.id === state.activeUpiRecordId);
    if (rec && navigator.clipboard) {
      await navigator.clipboard.writeText(rec.upiId);
      $('copyUpiBtn').textContent = 'Copied!';
      setTimeout(() => { $('copyUpiBtn').textContent = 'Copy UPI ID'; }, 1500);
    }
  });

  $('markPaidBtn').addEventListener('click', async () => {
    const records = await LocalMoveStore.getAllRecords();
    const rec = records.find((r) => r.id === state.activeUpiRecordId);
    if (rec) {
      rec.paid = true;
      await LocalMoveStore.saveRecord(rec);
    }
    $('upiModal').classList.remove('open');
    await refreshAll();
    setCustomerTab('activity');
  });

  $('driverUpiBtn').addEventListener('click', () => {
    openUpiModal({
      id: 'DRIVER-DIRECT',
      upiId: 'ravikumar.driver@okicici',
      payeeName: 'Ravi Kumar (Driver)',
      amount: 120
    });
  });

  // Sync & History Actions
  $('syncNowBtn').addEventListener('click', async () => {
    if (state.netMode === 'mesh') {
      setNetMode('online');
    } else {
      await LocalMoveStore.flushPendingQueue();
      await refreshAll();
    }
  });

  $('clearHistoryBtn').addEventListener('click', async () => {
    await LocalMoveStore.clearAllRecords();
    await refreshAll();
  });

  // Render Activity, Driver, and Vendor Views
  async function refreshAll() {
    const records = await LocalMoveStore.getAllRecords();
    const queuedCount = records.filter((r) => r.syncState !== 'synced').length;

    $('syncLabel').textContent = queuedCount ? `${queuedCount} queued` : 'Synced (0 queued)';
    $('syncDot').className = 'sync-dot' + (state.netMode === 'mesh' ? ' mesh' : (queuedCount ? ' pending' : ''));

    // Customer Activity
    const actList = $('customerActivityList');
    if (!records.length) {
      actList.innerHTML = '<div class="empty-state">No orders or rides yet. Place a food order or book a ride!</div>';
    } else {
      actList.innerHTML = records.map((r) => `
        <div class="order-card">
          <div class="order-info">
            <h4>${r.title} <span class="mono" style="font-size:0.78rem;color:var(--muted);">#${r.id}</span></h4>
            <p>${r.details} · ₹${r.amount} · ${r.paid ? 'Paid via UPI' : 'UPI Unpaid'}</p>
            <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
              <span class="badge ${r.status === 'delivered' || r.status === 'completed' ? 'green' : 'amber'}">Status: ${r.status}</span>
              <span class="badge ${r.syncState === 'synced' ? 'green' : 'orange'}">${r.syncState}</span>
            </div>
          </div>
          <div class="order-actions">
            ${!r.paid ? `<button type="button" class="btn btn-primary btn-sm" data-pay="${r.id}">Pay ₹${r.amount} UPI</button>` : ''}
          </div>
        </div>
      `).join('');

      actList.querySelectorAll('[data-pay]').forEach((b) => {
        b.addEventListener('click', () => {
          const rec = records.find((x) => x.id === b.dataset.pay);
          if (rec) openUpiModal(rec);
        });
      });
    }

    // Driver Queue (rides + food deliveries)
    const drvList = $('driverQueueList');
    if (!records.length) {
      drvList.innerHTML = '<div class="empty-state">No active rides or delivery tasks. Switch to Customer to create one.</div>';
    } else {
      drvList.innerHTML = records.map((r) => {
        let actionBtn = '';
        if (r.kind === 'ride') {
          if (r.status === 'searching') actionBtn = `<button type="button" class="btn btn-primary btn-sm" data-drv="${r.id}:accepted">Accept Ride</button>`;
          else if (r.status === 'accepted') actionBtn = `<button type="button" class="btn btn-teal btn-sm" data-drv="${r.id}:in_progress">Start Trip</button>`;
          else if (r.status === 'in_progress') actionBtn = `<button type="button" class="btn btn-teal btn-sm" data-drv="${r.id}:completed">Complete Trip</button>`;
        } else {
          if (r.status === 'ready') actionBtn = `<button type="button" class="btn btn-primary btn-sm" data-drv="${r.id}:out_for_delivery">Pick Up Order</button>`;
          else if (r.status === 'out_for_delivery') actionBtn = `<button type="button" class="btn btn-teal btn-sm" data-drv="${r.id}:delivered">Mark Delivered</button>`;
        }
        return `
          <div class="order-card">
            <div class="order-info">
              <h4>${r.kind === 'ride' ? '🛺' : '🍲'} ${r.title}</h4>
              <p>${r.address} · Fare/Total: ₹${r.amount} · ${r.syncState}</p>
              <span class="badge amber" style="margin-top:6px;">${r.status}</span>
            </div>
            <div class="order-actions">${actionBtn}</div>
          </div>
        `;
      }).join('');

      drvList.querySelectorAll('[data-drv]').forEach((b) => {
        b.addEventListener('click', async () => {
          const [id, nextStatus] = b.dataset.drv.split(':');
          const rec = records.find((x) => x.id === id);
          if (rec) {
            rec.status = nextStatus;
            await LocalMoveStore.saveRecord(rec);
            await refreshAll();
          }
        });
      });
    }

    // Vendor Orders
    const foodOrders = records.filter((r) => r.kind === 'food');
    const vndList = $('vendorOrdersList');
    if (!foodOrders.length) {
      vndList.innerHTML = '<div class="empty-state">No food orders yet.</div>';
    } else {
      vndList.innerHTML = foodOrders.map((r) => {
        let nextBtn = '';
        if (r.status === 'pending') nextBtn = `<button type="button" class="btn btn-primary btn-sm" data-vnd="${r.id}:preparing">Accept &amp; Prepare</button>`;
        else if (r.status === 'preparing') nextBtn = `<button type="button" class="btn btn-teal btn-sm" data-vnd="${r.id}:ready">Mark Ready for Rider</button>`;
        return `
          <div class="order-card">
            <div class="order-info">
              <h4>${r.title} · #${r.id}</h4>
              <p>${r.details} · ₹${r.amount} (${r.paid ? 'Paid Direct UPI' : 'Payment Pending'})</p>
              <span class="badge amber" style="margin-top:6px;">${r.status}</span>
            </div>
            <div class="order-actions">${nextBtn}</div>
          </div>
        `;
      }).join('');

      vndList.querySelectorAll('[data-vnd]').forEach((b) => {
        b.addEventListener('click', async () => {
          const [id, nextStatus] = b.dataset.vnd.split(':');
          const rec = records.find((x) => x.id === id);
          if (rec) {
            rec.status = nextStatus;
            await LocalMoveStore.saveRecord(rec);
            await refreshAll();
          }
        });
      });
    }
  }

  LocalMoveStore.onRemoteSync(refreshAll);
  renderVendors();
  renderCart();
  setNetMode(state.netMode);
  refreshAll();
})();
