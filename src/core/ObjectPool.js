/**
 * Fixed-capacity O(1) swap-and-pop ObjectPool for zero-GC hot loops.
 */
export class ObjectPool {
  constructor(factory, capacity) {
    this._factory = factory;
    this._capacity = capacity;
    this._free = [];
    this.active = [];
    for (let i = 0; i < capacity; i++) {
      const item = factory(i);
      item._poolIdx = -1;
      item._inUse = false;
      this._free.push(item);
    }
  }

  acquire() {
    if (this._free.length === 0) return null;
    const item = this._free.pop();
    item._inUse = true;
    item._poolIdx = this.active.length;
    this.active.push(item);
    return item;
  }

  release(item) {
    if (!item || !item._inUse) return;
    const idx = item._poolIdx;
    const lastIdx = this.active.length - 1;
    if (idx !== lastIdx) {
      const moved = this.active[lastIdx];
      this.active[idx] = moved;
      moved._poolIdx = idx;
    }
    this.active.pop();
    item._inUse = false;
    item._poolIdx = -1;
    this._free.push(item);
  }

  releaseAll() {
    while (this.active.length > 0) {
      const item = this.active.pop();
      item._inUse = false;
      item._poolIdx = -1;
      this._free.push(item);
    }
  }

  get activeCount() {
    return this.active.length;
  }

  get capacity() {
    return this._capacity;
  }
}
