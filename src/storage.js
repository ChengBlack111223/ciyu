// Browser-only second tier for long histories that outgrow localStorage.
// Desktop writes a full copy through the host instead. Keep V1 JSON readable.
const largeStoreName = 'Ciyu.Progress',
  largeStoreKey = location.protocol === 'file:' ? location.pathname : 'Ciyu.v1';
let progressStore = null,
  progressChannel = null,
  largeInUse = false,
  unsavedStamp = 0;
const failedWriteMessage = '学习进度未能保存。请保留当前页面，在设置中立即导出备份。';

function openProgressStore() {
  return new Promise((resolve, reject) => {
    let request = indexedDB.open(largeStoreName, 1),
      cancelled = false;
    const timer = setTimeout(() => {
      cancelled = true;
      reject(Error('Storage timeout'));
    }, 2200);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('progress')) request.result.createObjectStore('progress');
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error);
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      if (cancelled) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        if (progressStore === db) progressStore = null;
      };
      db.onclose = () => {
        if (progressStore === db) progressStore = null;
      };
      resolve(db);
    };
  });
}

// A version comparison and the following write share a single transaction.
// In particular, cleaning up after a smaller save must never clear a newer entry.
function largeTransaction(mode, stamp = 0, raw = null) {
  return new Promise((resolve, reject) => {
    if (!progressStore) throw Error('No additional storage');
    const tx = progressStore.transaction('progress', mode === 'read' ? 'readonly' : 'readwrite');
    const table = tx.objectStore('progress'),
      request = table.get(largeStoreKey);
    let existing = null;
    request.onsuccess = () => {
      existing = request.result;
      if (mode === 'read' || existing?.stamp > stamp) return;
      if (mode === 'clear') table.delete(largeStoreKey);
      else table.put({ stamp, raw }, largeStoreKey);
    };
    tx.oncomplete = () => resolve(existing);
    tx.onabort = () => reject(tx.error || Error('Storage aborted'));
  });
}

async function loadLargeProgress() {
  try {
    progressStore = await openProgressStore();
    const record = await largeTransaction('read');
    largeInUse = !!record;
    return record?.raw;
  } catch {
    return null;
  }
}

function observeProgress() {
  const update = (raw) => {
    try {
      if (!raw) return;
      const next = checkData(JSON.parse(raw));
      if (next.stamp <= st.stamp) return;
      st = next;
      progressSaved(next.stamp);
      articleLookup = null;
      recommendations = null;
      dailyFeeds.clear();
      clearNews();
      theme();
      indexWords();
      go('home');
      toast('已同步另一个窗口的进度。');
    } catch {}
  };
  window.addEventListener('storage', (e) => {
    if (e.key === stateKey) update(e.newValue);
  });
  if (desk) return;
  window.addEventListener('beforeunload', (e) => {
    if (!unsavedStamp) return;
    e.preventDefault();
    e.returnValue = true;
  });
  try {
    progressChannel = new BroadcastChannel(largeStoreName);
    progressChannel.onmessage = async (e) => {
      if (!e.data || e.data.key !== largeStoreKey || !(e.data.stamp > st.stamp)) return;
      try {
        const row = await largeTransaction('read');
        if (row) {
          largeInUse = true;
          update(row.raw);
        }
      } catch {}
    };
  } catch {}
}

function progressSaved(stamp) {
  if (unsavedStamp > stamp) return;
  unsavedStamp = 0;
  if ($('#warning').textContent === failedWriteMessage) $('#warning').hidden = true;
}

function save() {
  const stamp = (st.stamp = Math.max(st.stamp + 1, Date.now()));
  const raw = JSON.stringify(st);
  if (desk) desk.postMessage('save ' + raw);
  try {
    localStorage.setItem(stateKey, raw);
    progressSaved(stamp);
    if (largeInUse) {
      largeInUse = false;
      largeTransaction('clear', stamp).catch(() => {
        largeInUse = true;
      });
    }
  } catch {
    if (desk) return;
    largeInUse = true;
    unsavedStamp = stamp;
    largeTransaction('write', stamp, raw)
      .then((existing) => {
        if (existing?.stamp > stamp || unsavedStamp !== stamp) return;
        progressSaved(stamp);
        progressChannel?.postMessage({ key: largeStoreKey, stamp });
      })
      .catch(() => {
        if (unsavedStamp === stamp) warn(failedWriteMessage);
      });
  }
}
