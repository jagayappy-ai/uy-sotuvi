/** Kalit-qiymat ombori. Brauzerda localStorage, testlarda xotira. */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export class StorageFullError extends Error {
  constructor() {
    super("Brauzer xotirasi to'ldi. Eski rasmli yangiliklarni kamaytiring yoki zaxira nusxani yuklab olib, namunani qayta tiklang.");
    this.name = "StorageFullError";
  }
}

export function browserStore(storage: Storage): KeyValueStore {
  return {
    get: (k) => storage.getItem(k),
    set: (k, v) => {
      try {
        storage.setItem(k, v);
      } catch (e) {
        if (e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22)) throw new StorageFullError();
        throw e;
      }
    },
    remove: (k) => storage.removeItem(k),
  };
}

export function memoryStore(limitChars = Infinity): KeyValueStore {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => {
      if (v.length > limitChars) throw new StorageFullError();
      m.set(k, v);
    },
    remove: (k) => void m.delete(k),
  };
}
