/**
 * Node 22+ ships an experimental global `localStorage` that is undefined
 * unless node runs with --localstorage-file, and it shadows jsdom's. Give
 * unit tests a plain in-memory Storage instead.
 */
if (typeof globalThis.localStorage === 'undefined' || globalThis.localStorage === null) {
  class MemoryStorage implements Storage {
    private data = new Map<string, string>();
    get length(): number {
      return this.data.size;
    }
    clear(): void {
      this.data.clear();
    }
    getItem(key: string): string | null {
      return this.data.get(key) ?? null;
    }
    key(index: number): string | null {
      return [...this.data.keys()][index] ?? null;
    }
    removeItem(key: string): void {
      this.data.delete(key);
    }
    setItem(key: string, value: string): void {
      this.data.set(key, String(value));
    }
  }

  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
}

/**
 * The Angular builder runs Vitest with `isolate: false`: spec files that
 * share a worker share globals. Reset storage after every test so a
 * session one spec stores never signs in the next file's components.
 */
afterEach(() => {
  localStorage.clear();
  globalThis.sessionStorage?.clear();
});
