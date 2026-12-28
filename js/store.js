// Offline-first persistence (IndexedDB + localStorage fallback) & multi-tab BroadcastChannel sync
(function (global) {
  const DB_NAME = 'localmove-db';
  const STORE_NAME = 'records';
  const FALLBACK_KEY = 'localmove_records_v1';
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('localmove-sync') : null;

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    if (!('indexedDB' in global)) return Promise.resolve(null);
    dbPromise = new Promise((resolve) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
    return dbPromise;
  }

  async function getAllRecords() {
    const db = await openDB();
    if (!db) {
      try {
        return JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      } catch {
        return [];
      }
    }
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  }

  async function saveRecord(record) {
    const db = await openDB();
    if (!db) {
      const all = await getAllRecords();
      const idx = all.findIndex((r) => r.id === record.id);
      if (idx >= 0) all[idx] = record;
      else all.unshift(record);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(all));
    } else {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    if (channel) channel.postMessage({ type: 'SYNC_UPDATED', id: record.id });
    return record;
  }

  async function clearAllRecords() {
    const db = await openDB();
    if (!db) {
      localStorage.removeItem(FALLBACK_KEY);
    } else {
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    if (channel) channel.postMessage({ type: 'SYNC_UPDATED' });
  }

  async function flushPendingQueue() {
    const all = await getAllRecords();
    let flushed = 0;
    for (const rec of all) {
      if (rec.syncState === 'queued' || rec.syncState === 'mesh_relayed') {
        rec.syncState = 'synced';
        rec.syncedAt = Date.now();
        await saveRecord(rec);
        flushed++;
      }
    }
    return flushed;
  }

  global.LocalMoveStore = {
    getAllRecords,
    saveRecord,
    clearAllRecords,
    flushPendingQueue,
    onRemoteSync(cb) {
      if (channel) {
        channel.onmessage = (ev) => {
          if (ev.data && ev.data.type === 'SYNC_UPDATED') cb();
        };
      }
    }
  };
})(window);
