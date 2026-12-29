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
  ThemeProvider
} from '@openuidev/react-ui';
import { DEMO_USERS, INITIAL_VENDORS, PAYMENT_METHODS, VEHICLES } from './data/vendors.js';
import { renderUpiQr } from './utils/qr.js';
import {
  clearAllRecords,
  flushPendingQueue,
  getAllRecords,
  onRemoteSync,
  saveRecord
} from './utils/store.js';
import {
  getCloudConfig,
  pullRecordsFromCloud,
  pushRecordToCloud,
  saveCloudConfig
} from './utils/cloudSync.js';

const VENDORS_KEY = 'localmove_vendors_v1';

function loadVendors() {
  try {
    const saved = localStorage.getItem(VENDORS_KEY);
    return saved ? JSON.parse(saved) : INITIAL_VENDORS;
  } catch {
    return INITIAL_VENDORS;
  }
}

function buildWhatsAppUrl(phone, text) {
  const clean = (phone || '919845011122').replace(/\D/g, '');
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export default function App() {
  const [user, setUser] = useState(null); // null = Sign-in screen
  const [themeMode, setThemeMode] = useState('light');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginError, setLoginError] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waDemoCode, setWaDemoCode] = useState('');
  const [waInputCode, setWaInputCode] = useState('');

  const [netMode, setNetMode] = useState(navigator.onLine ? 'online' : 'mesh');
  const [vendors, setVendors] = useState(loadVendors);
  const [customerTab, setCustomerTab] = useState('food');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [deliveryAddress, setDeliveryAddress] = useState('Indiranagar 100ft Rd, Bengaluru');
  const [customerName, setCustomerName] = useState('Guest Traveler');
  const [paymentMethod, setPaymentMethod] = useState('upi');

  // Rideshare state
  const [pickup, setPickup] = useState('Koramangala 4th Block');
  const [dropoff, setDropoff] = useState('MG Road Metro Station');
  const [distanceKm, setDistanceKm] = useState(6.4);
  const [vehicleType, setVehicleType] = useState('Auto');
  const [meshStep, setMeshStep] = useState(0);
  const [meshLog, setMeshLog] = useState('Mesh standby. Switch to Offline Mesh and request a ride to simulate BLE hops.');

  // Rider duty state
  const [riderOnline, setRiderOnline] = useState(true);

  // Vendor add-dish state
  const [newDishName, setNewDishName] = useState('');
  const [newDishDesc, setNewDishDesc] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('');

  // Admin add-vendor state
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorEmail, setNewVendorEmail] = useState('');
  const [newVendorUpi, setNewVendorUpi] = useState('');
  const [newVendorWa, setNewVendorWa] = useState('');

  const [records, setRecords] = useState([]);
  const [upiModalRecord, setUpiModalRecord] = useState(null);
  const [ticketModalRecord, setTicketModalRecord] = useState(null);
  const [importTicketText, setImportTicketText] = useState('');
  const [cloudCfg, setCloudCfg] = useState(getCloudConfig);
  const [cloudStatus, setCloudStatus] = useState('');
  const [quickPinInput, setQuickPinInput] = useState('');
  const [quickPinMsg, setQuickPinMsg] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const qrCanvasRef = useRef(null);
  const ticketCanvasRef = useRef(null);

  const persistVendors = (next) => {
    setVendors(next);
    try {
      localStorage.setItem(VENDORS_KEY, JSON.stringify(next));
    } catch {}
  };

  const refreshRecords = async () => {
    let list = await getAllRecords();
    const cfg = getCloudConfig();
    if (cfg.enabled && cfg.projectId && navigator.onLine) {
      const remote = await pullRecordsFromCloud();
      if (remote.length) {
        const byId = new Map(list.map((r) => [r.id, r]));
        for (const r of remote) {
          if (!byId.has(r.id)) {
            await saveRecord(r);
          }
        }
        list = await getAllRecords();
      }
    }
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
      const all = await getAllRecords();
      for (const r of all) {
        await pushRecordToCloud(r);
      }
      await refreshRecords();
    }
  };

  const allDemoUsers = useMemo(() => {
    const vendorAccounts = vendors.map((v) => ({
      id: 'u-' + v.id,
      email: v.ownerEmail || `${v.id}@localmove.in`,
      name: `${v.name} (Owner)`,
      role: 'vendor',
      vendorId: v.id
    }));
    return [...DEMO_USERS, ...vendorAccounts];
  }, [vendors]);

  const handleLogin = (e) => {
    e.preventDefault();
    const email = loginEmail.trim().toLowerCase();
    const match = allDemoUsers.find((u) => u.email.toLowerCase() === email);
    if (!match) {
      setLoginError('Account not found. Use any demo account below or continue as a Guest via WhatsApp (no login required).');
      return;
    }
    setLoginError('');
    setUser(match);
    if (match.role === 'customer') setCustomerName(match.name);
  };

  const continueAsGuest = () => {
    setLoginError('');
    setUser({ id: 'guest', name: 'Guest Traveler', role: 'customer', isGuest: true });
    setPaymentMethod('cash');
  };

  const handleWhatsAppStart = (e) => {
    e.preventDefault();
    const cleanPhone = waPhone.replace(/\D/g, '');
    if (cleanPhone.length < 8) {
      setLoginError('Enter a valid WhatsApp number with country code (e.g. +91 98450 11122).');
      return;
    }
    setLoginError('');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setWaDemoCode(code);
    const msg = `LocalMove Sign-In verification code: ${code}`;
    window.open(buildWhatsAppUrl(cleanPhone, msg), '_blank', 'noopener,noreferrer');
  };

  const handleWhatsAppVerify = (e) => {
    e.preventDefault();
    if (waInputCode.trim() !== waDemoCode) {
      setLoginError('Verification code does not match. Check the code or click Continue as Guest.');
      return;
    }
    const cleanPhone = waPhone.replace(/\D/g, '');
    const matchedVendor = vendors.find((v) => v.whatsapp === cleanPhone);
    setLoginError('');
    setWaDemoCode('');
    setWaInputCode('');
    if (matchedVendor) {
      setUser({
        id: 'wa-' + cleanPhone,
        name: matchedVendor.name,
        role: 'vendor',
        vendorId: matchedVendor.id,
        whatsapp: cleanPhone
      });
    } else {
      setUser({
        id: 'wa-' + cleanPhone,
        name: `WhatsApp (+${cleanPhone})`,
        role: 'customer',
        whatsapp: cleanPhone
      });
      setCustomerName(`+${cleanPhone}`);
    }
  };

  const queuedCount = useMemo(
    () => records.filter((r) => r.syncState !== 'synced').length,
    [records]
  );

  const approvedVendors = useMemo(
    () => vendors.filter((v) => v.approved),
    [vendors]
  );

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return approvedVendors.filter((v) => {
      if (category !== 'all' && v.category !== category) return false;
      if (!q) return true;
      return v.name.toLowerCase().includes(q) || v.items.some((i) => i.name.toLowerCase().includes(q));
    });
  }, [approvedVendors, category, search]);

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
          whatsapp: vendor.whatsapp,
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

  const createFoodRecord = async (viaWhatsApp = false) => {
    if (!cart.length) return null;
    const vendor = cart[0];
    const itemLabel = cartCount === 1 ? '1 item' : `${cartCount} items`;
    const payLabel = PAYMENT_METHODS.find((p) => p.id === paymentMethod)?.label || paymentMethod;
    const attemptId = paymentMethod === 'cash' ? '' : 'ATT-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const record = {
      id: 'ORD-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'food',
      vendorId: vendor.vendorId,
      title: `${vendor.vendorName} (${itemLabel})`,
      details: cart.map((c) => `${c.qty}× ${c.name}`).join(', '),
      address: deliveryAddress.trim() || 'Bengaluru',
      customerName: customerName.trim() || 'Guest',
      amount: cartTotal,
      payeeName: vendor.vendorName,
      upiId: vendor.upiId,
      whatsapp: vendor.whatsapp,
      paymentMethod,
      paymentState: paymentMethod === 'cash' ? 'cash_selected' : 'upi_pending',
      paymentAttemptId: attemptId,
      pickupToken: String(Math.floor(1000 + Math.random() * 9000)),
      doubleChargeFlag: false,
      paid: false,
      status: 'pending',
      syncState: netMode === 'online' ? 'synced' : 'queued',
      createdAt: Date.now()
    };
    await saveRecord(record);
    if (netMode === 'online') await pushRecordToCloud(record);
    setCart([]);
    await refreshRecords();

    if (viaWhatsApp) {
      const msg = `Hi ${vendor.vendorName}, I'd like to place an order (#${record.id}):\n• Items: ${record.details}\n• Total: ₹${record.amount}\n• Payment: ${payLabel}\n• Drop-off: ${record.address}\n• Name: ${record.customerName}`;
      window.open(buildWhatsAppUrl(vendor.whatsapp, msg), '_blank', 'noopener,noreferrer');
      setCustomerTab('activity');
    } else if (paymentMethod === 'cash') {
      setCustomerTab('activity');
    } else {
      setUpiModalRecord(record);
    }
    return record;
  };

  const selectedVehicle = VEHICLES.find((v) => v.type === vehicleType) || VEHICLES[0];
  const estimatedFare = Math.round(selectedVehicle.base + distanceKm * selectedVehicle.perKm);

  const requestRide = async (viaWhatsApp = false) => {
    const isMesh = netMode === 'mesh';
    const payLabel = paymentMethod === 'cash' ? 'Cash at Drop-off' : 'Direct UPI / UPI One World';
    const record = {
      id: 'RIDE-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
      kind: 'ride',
      title: `${selectedVehicle.type} · ${pickup || 'Pickup'} → ${dropoff || 'Drop-off'}`,
      details: `${distanceKm.toFixed(1)} km · ${payLabel}`,
      address: `${pickup} → ${dropoff}`,
      customerName: customerName.trim() || 'Rider',
      amount: estimatedFare,
      payeeName: 'Ravi Kumar (Driver)',
      upiId: 'ravikumar.driver@okicici',
      paymentMethod,
      paid: false,
      status: 'searching',
      syncState: netMode === 'online' ? 'synced' : isMesh ? 'mesh_relayed' : 'queued',
      createdAt: Date.now()
    };
    await saveRecord(record);
    if (netMode === 'online') await pushRecordToCloud(record);
    await refreshRecords();

    if (viaWhatsApp) {
      const msg = `Hi, I need a ${selectedVehicle.label} (#${record.id}):\n• Pickup: ${pickup}\n• Drop-off: ${dropoff}\n• Est. Distance: ${distanceKm.toFixed(1)} km\n• Est. Fare: ₹${estimatedFare}\n• Payment: ${payLabel}\n• Name: ${record.customerName}`;
      window.open(buildWhatsAppUrl(selectedVehicle.driverPhone, msg), '_blank', 'noopener,noreferrer');
      setCustomerTab('activity');
      return;
    }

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
    const updated = { ...rec, status: nextStatus };
    await saveRecord(updated);
    if (netMode === 'online') await pushRecordToCloud(updated);
    await refreshRecords();
  };

  const importOfflineTicket = async (e) => {
    e.preventDefault();
    try {
      const raw = importTicketText.trim().replace(/^LM1:/, '');
      const parsed = JSON.parse(raw);
      if (!parsed.id || !parsed.title) return;
      await saveRecord({ ...parsed, syncState: 'mesh_relayed' });
      setImportTicketText('');
      await refreshRecords();
    } catch {}
  };

  const switchUpiToCash = async (record) => {
    const updated = {
      ...record,
      paymentMethod: 'cash',
      paymentState: 'paid_cash',
      paid: true,
      invalidatedAttemptId: record.paymentAttemptId || '',
      paymentAttemptId: ''
    };
    await saveRecord(updated);
    if (netMode === 'online') await pushRecordToCloud(updated);
    setUpiModalRecord(null);
    await refreshRecords();
    setCustomerTab('activity');
  };

  const simulateDelayedUpiCallback = async (record) => {
    // State verifier: if already paid by cash or cancelled, flag as double-charge / refund_needed!
    const alreadySettledOrCancelled =
      record.paymentState === 'paid_cash' ||
      record.paymentState === 'cash_selected' ||
      record.status === 'cancelled';

    const updated = alreadySettledOrCancelled
      ? {
          ...record,
          paymentState: 'refund_needed',
          doubleChargeFlag: true
        }
      : {
          ...record,
          paymentState: 'paid_upi',
          paid: true
        };
    await saveRecord(updated);
    if (netMode === 'online') await pushRecordToCloud(updated);
    await refreshRecords();
  };

  const resolveDoubleCharge = async (record) => {
    const updated = {
      ...record,
      paymentState: 'paid_cash',
      doubleChargeFlag: false
    };
    await saveRecord(updated);
    if (netMode === 'online') await pushRecordToCloud(updated);
    await refreshRecords();
  };

  const markPaid = async () => {
    if (!upiModalRecord) return;
    if (upiModalRecord.id !== 'DRIVER-DIRECT') {
      const latest = records.find((r) => r.id === upiModalRecord.id) || upiModalRecord;
      if (latest.paymentState === 'paid_cash' || latest.status === 'cancelled') {
        await simulateDelayedUpiCallback(latest);
      } else {
        const updated = { ...latest, paid: true, paymentState: 'paid_upi' };
        await saveRecord(updated);
        if (netMode === 'online') await pushRecordToCloud(updated);
        await refreshRecords();
      }
    }
    setUpiModalRecord(null);
    setCustomerTab('activity');
  };

  const handleAddDish = (e) => {
    e.preventDefault();
    if (!newDishName.trim() || !newDishPrice) return;
    const targetVendorId = user?.vendorId || 'v1';
    const next = vendors.map((v) => {
      if (v.id !== targetVendorId) return v;
      return {
        ...v,
        items: [
          ...v.items,
          {
            id: 'f-' + Math.random().toString(36).slice(2, 6),
            name: newDishName.trim(),
            desc: newDishDesc.trim() || 'Freshly prepared to order',
            price: Number(newDishPrice)
          }
        ]
      };
    });
    persistVendors(next);
    setNewDishName('');
    setNewDishDesc('');
    setNewDishPrice('');
  };

  const handleAddVendor = (e) => {
    e.preventDefault();
    if (!newVendorName.trim() || !newVendorUpi.trim()) return;
    const slug = newVendorName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    const next = [
      ...vendors,
      {
        id: 'v-' + Math.random().toString(36).slice(2, 6),
        name: newVendorName.trim(),
        ownerEmail: newVendorEmail.trim() || `${slug || 'kitchen'}@localmove.in`,
        category: 'South Indian',
        eta: '20–30 min',
        rating: '5.0',
        upiId: newVendorUpi.trim(),
        whatsapp: newVendorWa.trim() || '919845011122',
        approved: true,
        items: [
          { id: 'f-' + Math.random().toString(36).slice(2, 6), name: 'Chef Special Combo', desc: 'House signature meal', price: 140 }
        ]
      }
    ];
    persistVendors(next);
    setNewVendorName('');
    setNewVendorEmail('');
    setNewVendorUpi('');
    setNewVendorWa('');
  };

  const upiUri = upiModalRecord
    ? `upi://pay?pa=${encodeURIComponent(upiModalRecord.upiId)}&pn=${encodeURIComponent(upiModalRecord.payeeName)}&am=${upiModalRecord.amount}&cu=INR&tn=${encodeURIComponent(upiModalRecord.id)}`
    : '';

  useEffect(() => {
    if (upiModalRecord && qrCanvasRef.current) {
      renderUpiQr(qrCanvasRef.current, upiUri);
    }
  }, [upiModalRecord, upiUri]);

  const ticketPayload = ticketModalRecord
    ? 'LM1:' + JSON.stringify({
        id: ticketModalRecord.id,
        kind: ticketModalRecord.kind,
        title: ticketModalRecord.title,
        details: ticketModalRecord.details,
        address: ticketModalRecord.address,
        amount: ticketModalRecord.amount,
        payeeName: ticketModalRecord.payeeName,
        upiId: ticketModalRecord.upiId,
        paymentMethod: ticketModalRecord.paymentMethod,
        status: ticketModalRecord.status,
        createdAt: ticketModalRecord.createdAt
      })
    : '';

  useEffect(() => {
    if (ticketModalRecord && ticketCanvasRef.current) {
      renderUpiQr(ticketCanvasRef.current, ticketPayload);
    }
  }, [ticketModalRecord, ticketPayload]);

  const activeVendor = vendors.find((v) => v.id === (user?.vendorId || 'v1')) || vendors[0];

  return (
    <ThemeProvider mode={themeMode}>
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

              <Tag
                variant={queuedCount ? 'warning' : 'success'}
                text={queuedCount ? `${queuedCount} queued` : 'Synced'}
              />

              {user && (
                <>
                  <Separator orientation="vertical" style={{ height: 22 }} />
                  <Tag variant="info" text={`${user.name} (${user.role})`} />
                  <Button variant="tertiary" size="small" onClick={() => setUser(null)}>
                    Sign Out
                  </Button>
                </>
              )}

              <Button
                variant="tertiary"
                size="small"
                onClick={() => setThemeMode((m) => (m === 'light' ? 'dark' : 'light'))}
              >
                {themeMode === 'light' ? 'Dark' : 'Light'}
              </Button>
            </div>
          </div>
        </header>

        <main className="lm-container">
          {!user ? (
            <div className="lm-auth-wrap">
              <Card variant="card" width="full">
                <CardHeader
                  title="Sign in to LocalMove"
                  subtitle="Each role opens its own uncluttered workspace. International travelers or anyone with login issues can skip login and order via WhatsApp."
                />

                {loginError && (
                  <div style={{ marginBottom: 14 }}>
                    <Callout variant="warning" title="Login Issue" description={loginError} />
                  </div>
                )}

                <form onSubmit={handleLogin}>
                  <div className="lm-field">
                    <Label htmlFor="loginEmail">Email Address</Label>
                    <Input
                      id="loginEmail"
                      type="email"
                      placeholder="e.g. customer@localmove.in"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="primary" style={{ width: '100%' }}>
                    Sign In
                  </Button>
                </form>

                <Separator style={{ margin: '16px 0' }} />

                {!waDemoCode ? (
                  <form onSubmit={handleWhatsAppStart}>
                    <div className="lm-field">
                      <Label htmlFor="waPhone">Sign in with WhatsApp (Phone + Country Code)</Label>
                      <Input
                        id="waPhone"
                        type="tel"
                        placeholder="e.g. +91 98450 11122"
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                      />
                    </div>
                    <Button type="submit" variant="primary" style={{ width: '100%' }}>
                      Sign in with WhatsApp
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleWhatsAppVerify}>
                    <Callout
                      variant="info"
                      title={`Demo WhatsApp Code: ${waDemoCode}`}
                      description="In production, a WhatsApp Business API webhook sends this OTP. Enter the code below to finish signing in."
                    />
                    <div className="lm-field" style={{ marginTop: 10 }}>
                      <Label htmlFor="waCodeInput">Enter 6-Digit WhatsApp Code</Label>
                      <Input
                        id="waCodeInput"
                        value={waInputCode}
                        onChange={(e) => setWaInputCode(e.target.value)}
                        placeholder={waDemoCode}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button type="submit" variant="primary" style={{ flex: 1 }}>
                        Verify &amp; Sign In
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setWaDemoCode('');
                          setWaInputCode('');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}

                <Separator style={{ margin: '16px 0' }} />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setLoginError('');
                      setUser({ id: 'oauth-google', name: 'Google User (Gmail)', role: 'customer', provider: 'google' });
                      setCustomerName('Google User');
                    }}
                  >
                    Google (Gmail)
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setLoginError('');
                      setUser({ id: 'oauth-apple', name: 'Apple User', role: 'customer', provider: 'apple' });
                      setCustomerName('Apple User');
                    }}
                  >
                    Apple
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setLoginError('');
                      setUser({ id: 'oauth-github', name: 'GitHub User', role: 'customer', provider: 'github' });
                      setCustomerName('GitHub User');
                    }}
                  >
                    GitHub
                  </Button>
                </div>

                <Separator style={{ margin: '16px 0' }} />

                <Callout
                  variant="info"
                  title="International Traveler or Login Unavailable?"
                  description="Skip login completely and place food orders or book rides directly via WhatsApp with Cash on Delivery or UPI One World."
                />
                <Button
                  variant="secondary"
                  style={{ width: '100%', marginTop: 10 }}
                  onClick={continueAsGuest}
                >
                  Continue as Guest (No Login · WhatsApp Ready)
                </Button>

                <Separator style={{ margin: '16px 0' }} />
                <div style={{ fontSize: '0.82rem', color: 'var(--openui-text-neutral-secondary)', fontWeight: 700 }}>
                  Quick Demo Sign-In (1-Click by Role):
                </div>
                <div className="lm-demo-grid">
                  {allDemoUsers.map((u) => (
                    <Button
                      key={u.id}
                      variant="secondary"
                      size="small"
                      onClick={() => {
                        setLoginError('');
                        setUser(u);
                        if (u.role === 'customer') setCustomerName(u.name);
                      }}
                    >
                      {u.name}
                    </Button>
                  ))}
                </div>
              </Card>
            </div>
          ) : (
            <>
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

              {user.role === 'customer' && (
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
                                <Tag variant="info" text="WhatsApp Guest Ready" />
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
                            Add dishes from any kitchen to pay via UPI, Cash, or WhatsApp.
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

                            <Label>Payment Method</Label>
                            <div className="lm-pay-list">
                              {PAYMENT_METHODS.map((pm) => (
                                <button
                                  key={pm.id}
                                  type="button"
                                  className={`lm-pay-opt ${paymentMethod === pm.id ? 'selected' : ''}`}
                                  onClick={() => setPaymentMethod(pm.id)}
                                >
                                  <span>{paymentMethod === pm.id ? '●' : '○'}</span>
                                  <span>{pm.label}</span>
                                </button>
                              ))}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1.1rem', margin: '10px 0' }}>
                              <span>Total</span>
                              <span>₹{cartTotal}</span>
                            </div>

                            <div style={{ display: 'grid', gap: 8 }}>
                              <Button variant="primary" style={{ width: '100%' }} onClick={() => createFoodRecord(false)}>
                                {paymentMethod === 'cash' ? 'Place Order (Cash on Delivery)' : 'Place Order & Pay via UPI'}
                              </Button>
                              <Button variant="secondary" style={{ width: '100%' }} onClick={() => createFoodRecord(true)}>
                                Order via WhatsApp (No Login)
                              </Button>
                            </div>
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

                        <div style={{ display: 'grid', gap: 8 }}>
                          <Button variant="primary" style={{ width: '100%' }} onClick={() => requestRide(false)}>
                            {netMode === 'mesh' ? `Broadcast Ride via Mesh (₹${estimatedFare})` : `Request Ride (₹${estimatedFare})`}
                          </Button>
                          <Button variant="secondary" style={{ width: '100%' }} onClick={() => requestRide(true)}>
                            Book Ride via WhatsApp (Travelers / No Login)
                          </Button>
                        </div>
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
                                    {r.details} · ₹{r.amount} · {r.paymentMethod === 'cash' ? 'Cash on Delivery' : r.paid ? 'Paid via UPI' : 'UPI Unpaid'}
                                  </div>
                                  <div style={{ marginTop: 8 }}>
                                    <TagBlock>
                                      <Tag variant={r.status === 'delivered' || r.status === 'completed' ? 'success' : 'info'} text={`Status: ${r.status}`} />
                                      <Tag variant={r.syncState === 'synced' ? 'success' : 'warning'} text={r.syncState} />
                                      <Tag
                                        variant={
                                          r.doubleChargeFlag || r.paymentState === 'refund_needed'
                                            ? 'danger'
                                            : r.paymentState === 'paid_upi' || r.paymentState === 'paid_cash'
                                            ? 'success'
                                            : 'warning'
                                        }
                                        text={`Pay: ${r.paymentState || 'unpaid'}`}
                                      />
                                      {r.pickupToken && <Tag variant="info" text={`Pickup PIN: ${r.pickupToken}`} />}
                                    </TagBlock>
                                  </div>
                                  {r.doubleChargeFlag && (
                                    <div style={{ marginTop: 8 }}>
                                      <Callout
                                        variant="danger"
                                        title="Delayed UPI Detected After Cash Settlement"
                                        description="This order was already settled in Cash. Auto-flagged for ₹ refund so you are not double-charged."
                                      />
                                    </div>
                                  )}
                                </div>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <Button variant="secondary" size="small" onClick={() => setTicketModalRecord(r)}>
                                    Offline Ticket QR
                                  </Button>
                                  {r.doubleChargeFlag && (
                                    <Button variant="primary" size="small" onClick={() => resolveDoubleCharge(r)}>
                                      Mark Refund Issued
                                    </Button>
                                  )}
                                  {!r.paid && r.paymentMethod !== 'cash' && (
                                    <>
                                      <Button variant="primary" size="small" onClick={() => setUpiModalRecord(r)}>
                                        Pay ₹{r.amount} UPI
                                      </Button>
                                      <Button variant="secondary" size="small" onClick={() => switchUpiToCash(r)}>
                                        Switch to Cash
                                      </Button>
                                    </>
                                  )}
                                  {r.paymentState === 'paid_cash' && !r.doubleChargeFlag && (
                                    <Button variant="tertiary" size="small" onClick={() => simulateDelayedUpiCallback(r)}>
                                      Test Delayed UPI
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </Card>
                          ))}
                        </div>
                      )}
                    </Card>
                  </TabsContent>
                </Tabs>
              )}

              {user.role === 'driver' && (
                <Card variant="card" width="full">
                  <CardHeader
                    title="Driver & Delivery Rider Dispatch"
                    subtitle="Focused rider workspace: toggle duty status, accept rides or ready deliveries, and collect via UPI or Cash."
                    actions={
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Button
                          variant={riderOnline ? 'primary' : 'secondary'}
                          size="small"
                          onClick={() => setRiderOnline(!riderOnline)}
                        >
                          {riderOnline ? 'Duty: Online' : 'Duty: Offline'}
                        </Button>
                        <Button
                          variant="secondary"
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
                          My Driver UPI QR
                        </Button>
                      </div>
                    }
                  />
                  <form onSubmit={importOfflineTicket} style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <Input
                        value={importTicketText}
                        onChange={(e) => setImportTicketText(e.target.value)}
                        placeholder="Paste offline LM1:... ticket from nearby customer/peer"
                        aria-label="Import offline ticket"
                      />
                    </div>
                    <Button type="submit" variant="secondary" size="small">
                      Import Offline Ticket
                    </Button>
                  </form>
                  {!riderOnline ? (
                    <Callout variant="warning" title="You are Offline" description="Switch Duty to Online to receive ride and delivery requests." />
                  ) : !records.length ? (
                    <p style={{ color: 'var(--openui-text-neutral-secondary)' }}>
                      No active rides or delivery tasks right now.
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
                                <TagBlock>
                                  <Tag variant="info" text={r.status} />
                                  {r.kind === 'food' && (r.status === 'pending' || r.status === 'preparing') && (
                                    <Tag variant="warning" text="Waiting for Kitchen to mark Ready" />
                                  )}
                                </TagBlock>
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

              {user.role === 'vendor' && (
                <div className="lm-grid-ride">
                  <Card variant="card" width="full">
                    <CardHeader
                      title={`${activeVendor.name} — Orders`}
                      subtitle={`Direct UPI: ${activeVendor.upiId} · WhatsApp: +${activeVendor.whatsapp}`}
                    />
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const q = quickPinInput.trim().replace(/^LM1:/, '');
                        let match = records.find(
                          (r) => r.kind === 'food' && r.vendorId === activeVendor.id && r.pickupToken === q
                        );
                        if (!match && q.startsWith('{')) {
                          try {
                            const parsed = JSON.parse(q);
                            match = records.find((r) => r.id === parsed.id);
                          } catch {}
                        }
                        if (!match) {
                          setQuickPinMsg(`No matching order found for PIN/ticket "${q}".`);
                          return;
                        }
                        await updateRecordStatus(match.id, 'delivered');
                        setQuickPinInput('');
                        setQuickPinMsg(
                          match.doubleChargeFlag
                            ? `Verified #${match.id} (${match.customerName}) — WARNING: Delayed UPI detected after Cash, issue ₹${match.amount} refund!`
                            : `Verified #${match.id} (${match.customerName}) · ₹${match.amount} (${match.paymentState}) — Marked Handed Off!`
                        );
                      }}
                      style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
                    >
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <Input
                          value={quickPinInput}
                          onChange={(e) => setQuickPinInput(e.target.value)}
                          placeholder="Enter 4-digit Pickup PIN or scan QR ticket"
                          aria-label="Quick verify pickup PIN"
                        />
                      </div>
                      <Button type="submit" variant="primary" size="small">
                        1-Tap Verify &amp; Hand Off
                      </Button>
                    </form>
                    {quickPinMsg && (
                      <div style={{ marginBottom: 12 }}>
                        <Callout
                          variant={quickPinMsg.includes('WARNING') ? 'danger' : 'success'}
                          title="Verification Result"
                          description={quickPinMsg}
                        />
                      </div>
                    )}
                    {!records.some((r) => r.kind === 'food' && r.vendorId === activeVendor.id) ? (
                      <p style={{ color: 'var(--openui-text-neutral-secondary)' }}>No incoming food orders for {activeVendor.name} yet.</p>
                    ) : (
                      <div className="lm-activity-stack">
                        {records
                          .filter((r) => r.kind === 'food' && r.vendorId === activeVendor.id)
                          .map((r) => (
                            <Card key={r.id} variant="sunk" width="full">
                              <div className="lm-order-row">
                                <div>
                                  <strong>{r.title} · #{r.id}</strong>
                                  <div style={{ fontSize: '0.85rem', color: 'var(--openui-text-neutral-secondary)', marginTop: 4 }}>
                                    {r.details} · ₹{r.amount} · {r.customerName} ({r.paymentState || (r.paid ? 'paid_upi' : 'unpaid')})
                                  </div>
                                  <div style={{ marginTop: 8 }}>
                                    <TagBlock>
                                      <Tag variant="info" text={r.status} />
                                      {r.pickupToken && <Tag variant="success" text={`Pickup PIN: ${r.pickupToken}`} />}
                                      {r.doubleChargeFlag && <Tag variant="danger" text="Delayed UPI — Refund Due" />}
                                    </TagBlock>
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

                  <Card variant="card" width="full">
                    <CardHeader
                      title="Menu Manager"
                      subtitle={`Add dishes to ${activeVendor.name} (${activeVendor.items.length} dishes)`}
                    />
                    <form onSubmit={handleAddDish}>
                      <div className="lm-field">
                        <Label htmlFor="dishName">Dish Name</Label>
                        <Input id="dishName" value={newDishName} onChange={(e) => setNewDishName(e.target.value)} placeholder="e.g. Rava Idli" />
                      </div>
                      <div className="lm-field">
                        <Label htmlFor="dishDesc">Description</Label>
                        <Input id="dishDesc" value={newDishDesc} onChange={(e) => setNewDishDesc(e.target.value)} placeholder="Served with chutney" />
                      </div>
                      <div className="lm-field">
                        <Label htmlFor="dishPrice">Price (₹)</Label>
                        <Input id="dishPrice" type="number" value={newDishPrice} onChange={(e) => setNewDishPrice(e.target.value)} placeholder="90" />
                      </div>
                      <Button type="submit" variant="primary" style={{ width: '100%' }}>
                        + Add Dish to Menu
                      </Button>
                    </form>
                  </Card>
                </div>
              )}

              {user.role === 'admin' && (
                <div className="lm-grid-ride">
                  <Card variant="card" width="full">
                    <CardHeader
                      title="Admin Directory & Approvals"
                      subtitle="Approve or suspend restaurants without cluttering customer or rider views."
                    />
                    <div className="lm-activity-stack">
                      {vendors.map((v) => (
                        <Card key={v.id} variant="sunk" width="full">
                          <div className="lm-order-row">
                            <div>
                              <strong>{v.name}</strong>
                              <div style={{ fontSize: '0.82rem', color: 'var(--openui-text-neutral-secondary)' }}>
                                Login: {v.ownerEmail || `${v.id}@localmove.in`} · UPI: {v.upiId} · WhatsApp: +{v.whatsapp}
                              </div>
                              <div style={{ marginTop: 6 }}>
                                <Tag variant={v.approved ? 'success' : 'warning'} text={v.approved ? 'Approved' : 'Suspended'} />
                              </div>
                            </div>
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() =>
                                persistVendors(
                                  vendors.map((item) => (item.id === v.id ? { ...item, approved: !item.approved } : item))
                                )
                              }
                            >
                              {v.approved ? 'Suspend' : 'Approve'}
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </Card>

                  <Card variant="card" width="full">
                    <CardHeader title="Onboard New Restaurant" subtitle="Adds a kitchen and creates its independent login account" />
                    <form onSubmit={handleAddVendor}>
                      <div className="lm-field">
                        <Label htmlFor="vName">Restaurant Name</Label>
                        <Input id="vName" value={newVendorName} onChange={(e) => setNewVendorName(e.target.value)} placeholder="e.g. Coastal Spice" />
                      </div>
                      <div className="lm-field">
                        <Label htmlFor="vEmail">Owner Login Email</Label>
                        <Input id="vEmail" type="email" value={newVendorEmail} onChange={(e) => setNewVendorEmail(e.target.value)} placeholder="e.g. coastal@localmove.in" />
                      </div>
                      <div className="lm-field">
                        <Label htmlFor="vUpi">Direct UPI ID</Label>
                        <Input id="vUpi" value={newVendorUpi} onChange={(e) => setNewVendorUpi(e.target.value)} placeholder="coastal@okaxis" />
                      </div>
                      <div className="lm-field">
                        <Label htmlFor="vWa">WhatsApp Number (with country code)</Label>
                        <Input id="vWa" value={newVendorWa} onChange={(e) => setNewVendorWa(e.target.value)} placeholder="919845012345" />
                      </div>
                      <Button type="submit" variant="primary" style={{ width: '100%' }}>
                        + Add &amp; Approve Restaurant
                      </Button>
                    </form>

                    <Separator style={{ margin: '18px 0' }} />

                    <CardHeader
                      title="Zero-Cost Cloud Sync (BYO-Firebase Spark)"
                      subtitle="Connect your own free-tier Firebase Project ID to sync orders & rides across phones at $0 server cost."
                    />
                    <div className="lm-field">
                      <Label htmlFor="fbProj">Firebase Project ID</Label>
                      <Input
                        id="fbProj"
                        value={cloudCfg.projectId}
                        onChange={(e) => setCloudCfg({ ...cloudCfg, projectId: e.target.value })}
                        placeholder="e.g. localmove-free-123"
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Button
                        type="button"
                        variant="primary"
                        size="small"
                        onClick={async () => {
                          const next = { ...cloudCfg, enabled: Boolean(cloudCfg.projectId.trim()) };
                          saveCloudConfig(next);
                          setCloudCfg(next);
                          setCloudStatus(next.enabled ? 'Cloud sync enabled! Pulling records...' : 'Cloud sync disabled (local-only).');
                          await refreshRecords();
                        }}
                      >
                        Save &amp; Sync Now
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="small"
                        onClick={() => {
                          const next = { projectId: '', enabled: false };
                          saveCloudConfig(next);
                          setCloudCfg(next);
                          setCloudStatus('Switched to local-only IndexedDB mode.');
                        }}
                      >
                        Use Local Only
                      </Button>
                    </div>
                    {cloudStatus && (
                      <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--openui-text-neutral-secondary)' }}>
                        {cloudStatus}
                      </div>
                    )}
                  </Card>
                </div>
              )}
            </>
          )}
        </main>

        {ticketModalRecord && (
          <div className="lm-modal-backdrop" role="dialog" aria-modal="true">
            <Card className="lm-modal-card" variant="card" width="full">
              <CardHeader
                title={`Offline Mesh Ticket · #${ticketModalRecord.id}`}
                subtitle="Scan or copy this ticket onto a nearby Driver or Vendor phone when offline."
                actions={
                  <Button variant="secondary" size="small" onClick={() => setTicketModalRecord(null)}>
                    Close
                  </Button>
                }
              />
              <div style={{ textAlign: 'center' }}>
                <div className="lm-qr-box">
                  <canvas ref={ticketCanvasRef} width={220} height={220} />
                </div>
              </div>
              <div className="lm-mono-box">{ticketPayload}</div>
              <Button
                variant="primary"
                style={{ width: '100%' }}
                onClick={async () => {
                  if (navigator.clipboard) {
                    await navigator.clipboard.writeText(ticketPayload);
                  }
                  setTicketModalRecord(null);
                }}
              >
                Copy Offline Ticket &amp; Close
              </Button>
            </Card>
          </div>
        )}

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

              <div style={{ marginBottom: 10 }}>
                <Callout
                  variant="warning"
                  title="Slow Network? Avoid Double Charging"
                  description="If your UPI app is stuck pending, tap 'Cancel UPI & Switch to Cash' below before paying cash so the app locks out delayed UPI."
                />
              </div>

              <Button variant="primary" style={{ width: '100%', marginTop: 10 }} onClick={markPaid}>
                Confirm UPI Payment Sent
              </Button>
              {upiModalRecord.id !== 'DRIVER-DIRECT' && (
                <Button
                  variant="secondary"
                  style={{ width: '100%', marginTop: 8 }}
                  onClick={() => switchUpiToCash(upiModalRecord)}
                >
                  Cancel UPI &amp; Switch to Cash
                </Button>
              )}
            </Card>
          </div>
        )}
      </div>
    </ThemeProvider>
  );
}
