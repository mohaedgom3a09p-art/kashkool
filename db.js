const DB_NAME = "kashkool";
const DB_VERSION = 1;

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const name of ["courses", "lectures"]) {
        if (!database.objectStoreNames.contains(name)) {
          database.createObjectStore(name, { keyPath: "id" });
        }
      }
      if (!database.objectStoreNames.contains("meta")) {
        database.createObjectStore("meta");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(storeName, mode, work) {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const output = work(store);
      transaction.oncomplete = () => Promise.resolve(output).then(resolve, reject);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function readAll(storeName) {
  return withStore(storeName, "readonly", (store) => {
    const request = store.getAll();
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  });
}

export function writeAll(storeName, records) {
  return withStore(storeName, "readwrite", (store) => {
    store.clear();
    for (const record of records) {
      store.put(record);
    }
    return records.length;
  });
}

export function putRecord(storeName, record) {
  return withStore(storeName, "readwrite", (store) => {
    store.put(record);
    return record;
  });
}

export function readMeta(key, fallback = null) {
  return withStore("meta", "readonly", (store) => {
    const request = store.get(key);
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result ?? fallback);
      request.onerror = () => reject(request.error);
    });
  });
}

export function writeMeta(key, value) {
  return withStore("meta", "readwrite", (store) => {
    store.put(value, key);
    return value;
  });
}
