import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  Input,
  Label,
  Separator,
  Slider,
  Steps,
  StepsItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
  TagBlock,
  ThemeModeToggle,
  ThemeProvider
} from '@openuidev/react-ui';
import { VENDORS, VEHICLES } from './data/vendors.js';
import { renderUpiQr } from './utils/qr.js';
import {
  clearAllRecords,
  flushPendingQueue,
  getAllRecords,
  onRemoteSync,
  saveRecord
} from './utils/store.js';

export default function App() {
  const [netMode, setNetMode] = useState(navigator.onLine ? 'online' : 'mesh');
  const [role, setRole] = useState('customer');
  const [customerTab, setCustomerTab] = useState('food');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [deliveryAddress, setDeliveryAddress] = useState('Indiranagar 100ft Rd, Bengaluru');
  const [customerName, setCustomerName] = useState('Aarav');

  const [pickup, setPickup] = useState('Koramangala 4th Block');
  const [dropoff, setDropoff] = useState('MG Road Metro Station');
  const [distanceKm, setDistanceKm] = useState(6.4);
  const [vehicleType, setVehicleType] = useState('Auto');
  const [meshStep, setMeshStep] = useState(0);
  const [meshLog, setMeshLog] = useState('Mesh standby. Switch to Offline Mesh and request a ride to simulate BLE hops.');

  const [records, setRecords] = useState([]);
  const [upiModalRecord, setUpiModalRecord] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const qrCanvasRef = useRef(null);

  const refreshRecords = async () => {
    const list = await getAllRecords();
    setRecords(list);
  };

  useEffect(() => {
    refreshRecords();
    const unsub = onRemoteSync(refreshRecords);
    const onOnline = () => handleNetMode('online');
    const onOffline = () => handleNetMode('mesh');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleNetMode = async (mode) => {
    setNetMode(mode);
    if (mode === 'online') {
      await flushPendingQueue();
      await refreshRecords();
    }
  };

  const queuedCount = useMemo(
    () => records.filter((r) => r.syncState !== 'synced').length,
    [records]
  );

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VENDORS.filter((v) => {
      if (category !== 'all' && v.category !== category) return false;
      if (!q) return true;
      return v.name.toLowerCase().includes(q) || v.items.some((i) => i.name.toLowerCase().includes(q));
    });
  }, [category, search]);

  const addToCart = (vendor, item) => {
    setCart((prev) => {
      const base = prev.length && prev[0].vendorId !== vendor.id ? [] : [...prev];
      const idx = base.findIndex((c) => c.id === item.id);
      if (idx >= 0) {
        base[idx] = { ...base[idx], qty: base[idx].qty + 1 };
      } else {
        base.push({
          vendorId: vendor.id,
          vendorName: vendor.name,
          upiId: vendor.upiId,
          ...item,
          qty: 1
        });
      }
      return base;
    });
  };

  const updateCartQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartCount = cart.reduce((s, c) => s + c.qty, 0);
  const cartTotal = cart.reduce((s, c) => s + c.price * c.qty, 0);

  const placeFoodOrder = async () => {
    if (!cart.length) return;
    const vendor = cart[0];
    const record = {
      id: 'ORD-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'food',
      title: `${vendor.vendorName} (${cartCount} items)`,
      details: cart.map((c) => `${c.qty}× ${c.name}`).join(', '),
      address: deliveryAddress.trim() || 'Bengaluru',
      customerName: customerName.trim() || 'Customer',
      amount: cartTotal,
      payeeName: vendor.vendorName,
      upiId: vendor.upiId,
      paid: false,
      status: 'pending',
      syncState: netMode === 'online' ? 'synced' : 'queued',
      createdAt: Date.now()
    };
    await saveRecord(record);
    setCart([]);
    await refreshRecords();
    setUpiModalRecord(record);
  };

  const selectedVehicle = VEHICLES.find((v) => v.type === vehicleType) || VEHICLES[0];
  const estimatedFare = Math.round(selectedVehicle.base + distanceKm * selectedVehicle.perKm);

  const requestRide = async () => {
    const isMesh = netMode === 'mesh';
    const record = {
      id: 'RIDE-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'ride',
      title: `${selectedVehicle.type} · ${pickup || 'Pickup'} → ${dropoff || 'Drop-off'}`,
      details: `${distanceKm.toFixed(1)} km · Direct UPI to driver`,
      address: `${pickup} → ${dropoff}`,
      customerName: customerName.trim() || 'Rider',
      amount: estimatedFare,
      payeeName: 'Ravi Kumar (Driver)',
      upiId: 'ravikumar.driver@okicici',
      paid: false,
      status: 'searching',
      syncState: netMode === 'online' ? 'synced' : isMesh ? 'mesh_relayed' : 'queued',
      createdAt: Date.now()
    };
    await saveRecord(record);
    await refreshRecords();

    if (isMesh) {
      setMeshStep(1);
      setMeshLog(`[${record.id}] Signed locally. Scanning BLE peers...`);
      setTimeout(() => {
        setMeshStep(2);
        setMeshLog(`[${record.id}] Hop 1/3 → Relayed to Peer 1 (18m away)`);
      }, 400);
      setTimeout(() => {
        setMeshStep(3);
        setMeshLog(`[${record.id}] Hop 2/3 → Relayed to Peer 2 near ${dropoff}`);
      }, 850);
      setTimeout(() => {
        setMeshStep(4);
        setMeshLog(`[${record.id}] Hop 3/3 → Delivered to nearby Driver!`);
      }, 1300);
    } else {
      setCustomerTab('activity');
    }
  };

  const updateRecordStatus = async (id, nextStatus) => {
    const rec = records.find((r) => r.id === id);
    if (!rec) return;
    await saveRecord({ ...rec, status: nextStatus });
    await refreshRecords();
  };

  const markPaid = async () => {
    if (!upiModalRecord) return;
    if (upiModalRecord.id !== 'DRIVER-DIRECT') {
      await saveRecord({ ...upiModalRecord, paid: true });
      await refreshRecords();
    }
    setUpiModalRecord(null);
    setCustomerTab('activity');
  };

  const upiUri = upiModalRecord
    ? `upi://pay?pa=${encodeURIComponent(upiModalRecord.upiId)}&pn=${encodeURIComponent(upiModalRecord.payeeName)}&am=${upiModalRecord.amount}&cu=INR&tn=${encodeURIComponent(upiModalRecord.id)}`
    : '';

  useEffect(() => {
    if (upiModalRecord && qrCanvasRef.current) {
      renderUpiQr(qrCanvasRef.current, upiUri);
    }
  }, [upiModalRecord, upiUri]);

  return (
    <ThemeProvider>
      <div className="lm-shell">
        <header className="lm-topbar">
          <div className="lm-topbar-inner">
            <div className="lm-brand">
              <img src="./assets/icon.jpg" alt="LocalMove icon" />
              <div>
                <div className="lm-brand-title">LocalMove · OpenUI</div>
                <div className="lm-brand-sub">Food Delivery · Rideshare · Offline Mesh &amp; UPI</div>
              </div>
            </div>

            <div className="lm-controls">
              <Button
                variant={netMode === 'online' ? 'primary' : 'secondary'}
                size="small"
                onClick={() => handleNetMode('online')}
              >
                Online
              </Button>
              <Button
                variant={netMode === 'weak' ? 'primary' : 'secondary'}
                size="small"
                onClick={() => handleNetMode('weak')}
              >
                Weak Signal
              </Button>
              <Button
                variant={netMode === 'mesh' ? 'primary' : 'secondary'}
                size="small"
                onClick={() => handleNetMode('mesh')}
              >
                Offline Mesh
              </Button>

              <Separator orientation="vertical" style={{ height: 22 }} />

              <Button
                variant={role === 'customer' ? 'primary' : 'tertiary'}
                size="small"
                onClick={() => setRole('customer')}
              >
                Customer
              </Button>
              <Button
                variant={role === 'driver' ? 'primary' : 'tertiary'}
                size="small"
                onClick={() => setRole('driver')}
              >
                Driver / Rider
              </Button>
              <Button
                variant={role === 'vendor' ? 'primary' : 'tertiary'}
                size="small"
                onClick={() => setRole('vendor')}
              >
                Vendor
              </Button>

              <Tag
                variant={queuedCount ? 'warning' : 'success'}
                text={queuedCount ? `${queuedCount} queued` : 'Synced'}
              />
              <ThemeModeToggle />
            </div>
          </div>
        </header>

        <main className="lm-container">
          <div className="lm-banner">
            <Callout
              variant={netMode === 'online' ? 'info' : netMode === 'weak' ? 'warning' : 'danger'}
              title={
                netMode === 'online'
                  ? 'Online Mode — Instant Sync'
                  : netMode === 'weak'
                  ? 'Weak Signal Mode — IndexedDB Queue Active'
                  : 'Offline Mesh Mode — Bitchat BLE Relay Active'
              }
              description={
                netMode === 'online'
                  ? 'Orders, rides, and UPI direct-pay links sync immediately across tabs via BroadcastChannel + IndexedDB.'
                  : netMode === 'weak'
                  ? 'Requests are persisted locally in IndexedDB first and queued for automatic retry when signal recovers.'
                  : 'Zero cellular data. Ride requests hop phone-to-phone over Bluetooth Low Energy; food orders queue locally.'
              }
            />
          </div>

          {role === 'customer' && (
            <Tabs value={customerTab} onValueChange={setCustomerTab}>
              <TabsList style={{ marginBottom: 18 }}>
                <TabsTrigger value="food">Food Delivery</TabsTrigger>
                <TabsTrigger value="ride">Rideshare</TabsTrigger>
                <TabsTrigger value="activity">Activity &amp; Sync Queue ({records.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="food">
                <div className="lm-grid-food">
                  <div>
                    <div className="lm-filter-row">
                      <div className="lm-search-wrap">
                        <Input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search dishes or kitchens (e.g. Dosa, Biryani, Chai)..."
                          aria-label="Search food"
                        />
                      </div>
                      {['all', 'South Indian', 'North Indian', 'Street Food'].map((cat) => (
                        <Button
                          key={cat}
                          variant={category === cat ? 'primary' : 'secondary'}
                          size="small"
                          onClick={() => setCategory(cat)}
                        >
                          {cat === 'all' ? 'All' : cat}
                        </Button>
                      ))}
                    </div>

                    <div className="lm-vendor-stack">
                      {filteredVendors.map((v) => (
                        <Card key={v.id} variant="card" width="full">
                          <CardHeader
                            title={v.name}
                            subtitle={`${v.category} · ${v.eta} · ★ ${v.rating} · UPI: ${v.upiId}`}
                          />
                          <TagBlock>
                            <Tag variant="success" text="Direct UPI · 0% Fee" />
                            <Tag variant="info" text="Offline Queue Ready" />
                          </TagBlock>
                          <div className="lm-menu-grid">
                            {v.items.map((item) => (
                              <div key={item.id} className="lm-menu-item">
                                <div>
                                  <div className="lm-menu-title">{item.name}</div>
                                  <div className="lm-menu-desc">{item.desc}</div>
                                </div>
                                <div className="lm-menu-foot">
                                  <span className="lm-price">₹{item.price}</span>
                                  <Button
                                    variant="primary"
                                    size="small"
                                    onClick={() => addToCart(v, item)}
                                  >
                                    + Add
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>

                  <Card variant="card" width="full">
                    <CardHeader
                      title="Your Food Cart"
                      subtitle={`${cartCount} item${cartCount === 1 ? '' : 's'} selected`}
                    />
                    {!cart.length ? (
                      <p style={{ color: 'var(--openui-text-neutral-secondary)', fontSize: '0.9rem' }}>
                        Add dishes from any kitchen to start a direct-pay UPI order.
                      </p>
                    ) : (
                      <>
                        <div className="lm-cart-rows">
                          {cart.map((c) => (
                            <div key={c.id} className="lm-cart-row">
                              <div>
                                <strong>{c.name}</strong>
                                <div style={{ fontSize: '0.82rem', color: 'var(--openui-text-neutral-secondary)' }}>
                                  ₹{c.price} × {c.qty}
                                </div>
                              </div>
                              <div className="lm-qty">
                                <Button variant="secondary" size="small" onClick={() => updateCartQty(c.id, -1)}>
                                  -
                                </Button>
                                <span>{c.qty}</span>
                                <Button variant="secondary" size="small" onClick={() => updateCartQty(c.id, 1)}>
                                  +
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="lm-field">
                          <Label htmlFor="deliveryAddress">Delivery Drop-off</Label>
                          <Input
                            id="deliveryAddress"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                          />
                        </div>
                        <div className="lm-field">
                          <Label htmlFor="customerName">Your Name</Label>
                          <Input
                            id="customerName"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                          />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.1rem', margin: '10px 0' }}>
                          <span>Total</span>
                          <span>₹{cartTotal}</span>
                        </div>

                        <div style={{ marginBottom: 12 }}>
                          <Tag
                            variant={cartTotal <= 2000 ? 'success' : 'warning'}
                            text={
                              cartTotal <= 2000
                                ? `₹${cartTotal} ≤ ₹2,000 · UPI Lite & 0% fee eligible`
                                : `₹${cartTotal} > ₹2,000 · Standard UPI PIN checkout`
                            }
                          />
                        </div>

                        <Button variant="primary" style={{ width: '100%' }} onClick={placeFoodOrder}>
                          Place Order &amp; Pay via UPI
                        </Button>
                      </>
                    )}
                  </Card>
                </div>
              </TabsContent>

              <TabsContent value="ride">
                <div className="lm-grid-ride">
                  <Card variant="card" width="full">
                    <CardHeader
                      title="Book a Ride"
                      subtitle={netMode === 'mesh' ? 'Routing via Bitchat BLE Mesh' : 'Live Dispatch'}
                    />
                    <div className="lm-field">
                      <Label htmlFor="pickupInput">Pickup Location</Label>
                      <Input id="pickupInput" value={pickup} onChange={(e) => setPickup(e.target.value)} />
                    </div>
                    <div className="lm-field">
                      <Label htmlFor="dropoffInput">Drop-off Location</Label>
                      <Input id="dropoffInput" value={dropoff} onChange={(e) => setDropoff(e.target.value)} />
                    </div>
                    <div className="lm-field">
                      <Label>Estimated Distance: {distanceKm.toFixed(1)} km</Label>
                      <Slider
                        variant="continuous"
                        min={1}
                        max={25}
                        step={0.2}
                        value={[distanceKm]}
                        onValueChange={(val) => setDistanceKm(val[0])}
                        leftContent="1 km"
                        rightContent="25 km"
                      />
                    </div>

                    <div className="lm-vehicle-grid">
                      {VEHICLES.map((v) => {
                        const fare = Math.round(v.base + distanceKm * v.perKm);
                        return (
                          <button
                            key={v.type}
                            type="button"
                            className={`lm-vehicle-btn ${vehicleType === v.type ? 'selected' : ''}`}
                            onClick={() => setVehicleType(v.type)}
                          >
                            <strong>{v.label}</strong>
                            <span style={{ fontSize: '0.78rem', color: 'var(--openui-text-neutral-secondary)' }}>
                              {v.eta}
                            </span>
                            <span style={{ fontWeight: 800, marginTop: 4 }}>₹{fare}</span>
                          </button>
                        );
                      })}
                    </div>

                    <Button variant="primary" style={{ width: '100%' }} onClick={requestRide}>
                      {netMode === 'mesh' ? `Broadcast Ride via Mesh (₹${estimatedFare})` : `Request Ride (₹${estimatedFare})`}
                    </Button>
                  </Card>

                  <Card variant="card" width="full">
                    <CardHeader
                      title="Bitchat Offline Mesh Fallback"
                      subtitle={netMode === 'mesh' ? 'BLE Relay Active' : 'Standby (Online)'}
                    />
                    <Steps>
                      <StepsItem
                        number={1}
                        title="Local Sign & Queue"
                        details={meshStep >= 1 ? 'Signed on device in IndexedDB.' : 'Waiting for offline ride request.'}
                      />
                      <StepsItem
                        number={2}
                        title="Peer 1 BLE Relay"
                        details={meshStep >= 2 ? 'Forwarded via nearby phone (18m).' : 'Scans nearby Bluetooth peers.'}
                      />
                      <StepsItem
                        number={3}
                        title="Peer 2 Area Hop"
                        details={meshStep >= 3 ? `Reached relay near ${dropoff}.` : 'Hops toward destination zone.'}
                      />
                      <StepsItem
                        number={4}
                        title="Driver Received"
                        details={meshStep >= 4 ? 'Driver notified without cellular data!' : 'Dispatched to nearest driver.'}
                      />
                    </Steps>
                    <div className="lm-mono-box">{meshLog}</div>
                  </Card>
                </div>
              </TabsContent>

              <TabsContent value="activity">
                <Card variant="card" width="full">
                  <CardHeader
                    title="Your Orders, Rides & Offline Sync Queue"
                    subtitle="Persisted in IndexedDB and synced across tabs"
                    actions={
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={async () => {
                          await clearAllRecords();
                          await refreshRecords();
                        }}
                      >
                        Clear Demo Data
                      </Button>
                    }
                  />
                  {!records.length ? (
                    <p style={{ color: 'var(--openui-text-neutral-secondary)' }}>
                      No orders or rides yet. Place a food order or book a ride!
                    </p>
                  ) : (
                    <div className="lm-activity-stack">
                      {records.map((r) => (
                        <Card key={r.id} variant="sunk" width="full">
                          <div className="lm-order-row">
                            <div>
                              <strong>{r.title}</strong>{' '}
                              <span style={{ fontSize: '0.8rem', color: 'var(--openui-text-neutral-secondary)' }}>
                                #{r.id}
                              </span>
                              <div style={{ fontSize: '0.85rem', color: 'var(--openui-text-neutral-secondary)', marginTop: 4 }}>
                                {r.details} · ₹{r.amount} · {r.paid ? 'Paid via UPI' : 'UPI Unpaid'}
                              </div>
                              <div style={{ marginTop: 8 }}>
                                <TagBlock>
                                  <Tag variant={r.status === 'delivered' || r.status === 'completed' ? 'success' : 'info'} text={`Status: ${r.status}`} />
                                  <Tag variant={r.syncState === 'synced' ? 'success' : 'warning'} text={r.syncState} />
                                </TagBlock>
                              </div>
                            </div>
                            {!r.paid && (
                              <Button variant="primary" size="small" onClick={() => setUpiModalRecord(r)}>
                                Pay ₹{r.amount} UPI
                              </Button>
                            )}
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </Card>
              </TabsContent>
            </Tabs>
          )}

          {role === 'driver' && (
            <Card variant="card" width="full">
              <CardHeader
                title="Driver & Delivery Rider Dispatch"
                subtitle="Accept rides or food deliveries and collect fare directly via your UPI QR."
                actions={
                  <Button
                    variant="primary"
                    size="small"
                    onClick={() =>
                      setUpiModalRecord({
                        id: 'DRIVER-DIRECT',
                        upiId: 'ravikumar.driver@okicici',
                        payeeName: 'Ravi Kumar (Driver)',
                        amount: 120
                      })
                    }
                  >
                    Show My Driver UPI QR
                  </Button>
                }
              />
              {!records.length ? (
                <p style={{ color: 'var(--openui-text-neutral-secondary)' }}>
                  No active rides or delivery tasks. Switch to Customer to create one.
                </p>
              ) : (
                <div className="lm-activity-stack">
                  {records.map((r) => (
                    <Card key={r.id} variant="sunk" width="full">
                      <div className="lm-order-row">
                        <div>
                          <strong>{r.kind === 'ride' ? '🛺' : '🍲'} {r.title}</strong>
                          <div style={{ fontSize: '0.85rem', color: 'var(--openui-text-neutral-secondary)', marginTop: 4 }}>
                            {r.address} · ₹{r.amount} · {r.syncState}
                          </div>
                          <div style={{ marginTop: 8 }}>
                            <Tag variant="info" text={r.status} />
                          </div>
                        </div>
                        <div>
                          {r.kind === 'ride' && r.status === 'searching' && (
                            <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'accepted')}>
                              Accept Ride
                            </Button>
                          )}
                          {r.kind === 'ride' && r.status === 'accepted' && (
                            <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'in_progress')}>
                              Start Trip
                            </Button>
                          )}
                          {r.kind === 'ride' && r.status === 'in_progress' && (
                            <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'completed')}>
                              Complete Trip
                            </Button>
                          )}
                          {r.kind === 'food' && r.status === 'ready' && (
                            <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'out_for_delivery')}>
                              Pick Up Order
                            </Button>
                          )}
                          {r.kind === 'food' && r.status === 'out_for_delivery' && (
                            <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'delivered')}>
                              Mark Delivered
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </Card>
          )}

          {role === 'vendor' && (
            <Card variant="card" width="full">
              <CardHeader
                title="Kitchen / Vendor Dashboard"
                subtitle="Incoming food orders paid directly to your UPI ID (0% platform gateway fee)."
              />
              {!records.some((r) => r.kind === 'food') ? (
                <p style={{ color: 'var(--openui-text-neutral-secondary)' }}>No food orders yet.</p>
              ) : (
                <div className="lm-activity-stack">
                  {records
                    .filter((r) => r.kind === 'food')
                    .map((r) => (
                      <Card key={r.id} variant="sunk" width="full">
                        <div className="lm-order-row">
                          <div>
                            <strong>{r.title} · #{r.id}</strong>
                            <div style={{ fontSize: '0.85rem', color: 'var(--openui-text-neutral-secondary)', marginTop: 4 }}>
                              {r.details} · ₹{r.amount} ({r.paid ? 'Paid Direct UPI' : 'Payment Pending'})
                            </div>
                            <div style={{ marginTop: 8 }}>
                              <Tag variant="info" text={r.status} />
                            </div>
                          </div>
                          <div>
                            {r.status === 'pending' && (
                              <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'preparing')}>
                                Accept &amp; Prepare
                              </Button>
                            )}
                            {r.status === 'preparing' && (
                              <Button variant="primary" size="small" onClick={() => updateRecordStatus(r.id, 'ready')}>
                                Mark Ready for Rider
                              </Button>
                            )}
                          </div>
                        </div>
                      </Card>
                    ))}
                </div>
              )}
            </Card>
          )}
        </main>

        {upiModalRecord && (
          <div className="lm-modal-backdrop" role="dialog" aria-modal="true">
            <Card className="lm-modal-card" variant="card" width="full">
              <CardHeader
                title={`Pay ₹${upiModalRecord.amount} Direct via UPI`}
                subtitle={`${upiModalRecord.payeeName} (${upiModalRecord.upiId})`}
                actions={
                  <Button variant="secondary" size="small" onClick={() => setUpiModalRecord(null)}>
                    Close
                  </Button>
                }
              />

              <div style={{ marginBottom: 10 }}>
                <Tag
                  variant={upiModalRecord.amount <= 2000 ? 'success' : 'warning'}
                  text={
                    upiModalRecord.amount <= 2000
                      ? `₹${upiModalRecord.amount} ≤ ₹2,000 · UPI Lite / 0% fee eligible`
                      : `₹${upiModalRecord.amount} > ₹2,000 · Standard UPI PIN required`
                  }
                />
              </div>

              <div style={{ textAlign: 'center' }}>
                <div className="lm-qr-box">
                  <canvas ref={qrCanvasRef} width={220} height={220} />
                </div>
              </div>

              <div className="lm-mono-box">{upiUri}</div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <a href={upiUri} style={{ flex: 1, textDecoration: 'none' }}>
                  <Button variant="primary" style={{ width: '100%' }}>
                    Open UPI App
                  </Button>
                </a>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    if (navigator.clipboard) {
                      await navigator.clipboard.writeText(upiModalRecord.upiId);
                      setCopiedUpi(true);
                      setTimeout(() => setCopiedUpi(false), 1500);
                    }
                  }}
                >
                  {copiedUpi ? 'Copied!' : 'Copy UPI ID'}
                </Button>
              </div>

              <Button variant="primary" style={{ width: '100%', marginTop: 10 }} onClick={markPaid}>
                Confirm Payment Sent
              </Button>
            </Card>
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}
