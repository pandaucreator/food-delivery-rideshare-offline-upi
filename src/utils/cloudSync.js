// Zero-cost BYO-Firebase Firestore REST sync adapter (works on Firebase Spark free tier, zero SDK required)
const CLOUD_CFG_KEY = 'localmove_cloud_cfg_v1';

export function getCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CFG_KEY);
    return raw ? JSON.parse(raw) : { projectId: '', enabled: false };
  } catch {
    return { projectId: '', enabled: false };
  }
}

export function saveCloudConfig(cfg) {
  try {
    localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(cfg));
  } catch {}
}

function toFirestoreFields(record) {
  return {
    id: { stringValue: String(record.id) },
    kind: { stringValue: String(record.kind || 'food') },
    vendorId: { stringValue: String(record.vendorId || '') },
    title: { stringValue: String(record.title || '') },
    details: { stringValue: String(record.details || '') },
    address: { stringValue: String(record.address || '') },
    customerName: { stringValue: String(record.customerName || '') },
    amount: { integerValue: String(Math.round(Number(record.amount || 0))) },
    payeeName: { stringValue: String(record.payeeName || '') },
    upiId: { stringValue: String(record.upiId || '') },
    paymentMethod: { stringValue: String(record.paymentMethod || 'upi') },
    paymentState: { stringValue: String(record.paymentState || 'unpaid') },
    paymentAttemptId: { stringValue: String(record.paymentAttemptId || '') },
    pickupToken: { stringValue: String(record.pickupToken || '') },
    doubleChargeFlag: { booleanValue: Boolean(record.doubleChargeFlag) },
    paid: { booleanValue: Boolean(record.paid) },
    status: { stringValue: String(record.status || 'pending') },
    syncState: { stringValue: String(record.syncState || 'synced') },
    createdAt: { integerValue: String(record.createdAt || Date.now()) }
  };
}

function fromFirestoreDoc(doc) {
  const f = doc.fields || {};
  return {
    id: f.id?.stringValue || doc.name.split('/').pop(),
    kind: f.kind?.stringValue || 'food',
    vendorId: f.vendorId?.stringValue || '',
    title: f.title?.stringValue || '',
    details: f.details?.stringValue || '',
    address: f.address?.stringValue || '',
    customerName: f.customerName?.stringValue || '',
    amount: Number(f.amount?.integerValue || 0),
    payeeName: f.payeeName?.stringValue || '',
    upiId: f.upiId?.stringValue || '',
    paymentMethod: f.paymentMethod?.stringValue || 'upi',
    paymentState: f.paymentState?.stringValue || (f.paid?.booleanValue ? 'paid_upi' : 'unpaid'),
    paymentAttemptId: f.paymentAttemptId?.stringValue || '',
    pickupToken: f.pickupToken?.stringValue || '',
    doubleChargeFlag: Boolean(f.doubleChargeFlag?.booleanValue),
    paid: Boolean(f.paid?.booleanValue),
    status: f.status?.stringValue || 'pending',
    syncState: 'synced',
    createdAt: Number(f.createdAt?.integerValue || Date.now())
  };
}

export async function pushRecordToCloud(record) {
  const cfg = getCloudConfig();
  if (!cfg.enabled || !cfg.projectId?.trim()) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId.trim())}/databases/(default)/documents/localmove_records/${encodeURIComponent(record.id)}`;
  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: toFirestoreFields({ ...record, syncState: 'synced' }) })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pullRecordsFromCloud() {
  const cfg = getCloudConfig();
  if (!cfg.enabled || !cfg.projectId?.trim()) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId.trim())}/databases/(default)/documents/localmove_records?pageSize=50`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.documents || []).map(fromFirestoreDoc);
  } catch {
    return [];
  }
}
