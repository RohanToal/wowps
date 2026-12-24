/** Where the preview keeps things: the browser's own database, and the page's memory for whatever doesn't fit in there. */
export interface Shelf {
  get<T>(key: string): Promise<T | undefined>;
  /** Everything whose key starts like this. */
  list<T>(start: string): Promise<T[]>;
  put(key: string, value: unknown): Promise<void>;
  remove(...keys: string[]): Promise<void>;
  clear(): Promise<void>;
}

const answer = <T>(ask: IDBRequest<T>) =>
  new Promise<T>((done, fail) => {
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });

const written = (change: IDBTransaction) =>
  new Promise<void>((done, fail) => {
    change.oncomplete = () => done();
    change.onabort = change.onerror = () => fail(change.error);
  });

function openDatabase(): Promise<IDBDatabase | null> {
  const opened = new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open("feather-report", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
    answer(ask).then(done, fail);
  });
  // Some browsers refuse a page inside another one its own storage, and some never answer.
  const tooLong = new Promise<null>((done) => setTimeout(done, 3000, null));
  return Promise.race([opened, tooLong]).catch(() => null);
}

export function openShelf(): Shelf {
  const spare = new Map<string, unknown>();
  const database = openDatabase();

  const read = async <T>(ask: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> => {
    try {
      const db = await database;
      return db ? await answer(ask(db.transaction("kept").objectStore("kept"))) : undefined;
    } catch {
      return undefined;
    }
  };
  const change = async (make: (store: IDBObjectStore) => void): Promise<boolean> => {
    try {
      const db = await database;
      if (!db) return false;
      const transaction = db.transaction("kept", "readwrite");
      make(transaction.objectStore("kept"));
      await written(transaction);
      return true;
    } catch {
      return false;
    }
  };

  return {
    get: async <T>(key: string) => (spare.has(key) ? spare.get(key) : await read((s) => s.get(key))) as T | undefined,
    list: async <T>(start: string) => {
      const range = () => IDBKeyRange.bound(start, `${start}\uffff`);
      const [keys = [], values = []] = await Promise.all([read((s) => s.getAllKeys(range())), read((s) => s.getAll(range()))]);
      const all = new Map(keys.map((key, i): [string, unknown] => [String(key), values[i]]));
      for (const [key, value] of spare) if (key.startsWith(start)) all.set(key, value);
      return [...all.values()] as T[];
    },
    put: async (key, value) => {
      if (await change((s) => s.put(value, key))) spare.delete(key);
      else spare.set(key, value);
    },
    remove: async (...keys) => {
      for (const key of keys) spare.delete(key);
      await change((s) => keys.forEach((key) => s.delete(key)));
    },
    clear: async () => {
      spare.clear();
      await change((s) => s.clear());
    },
  };
}
