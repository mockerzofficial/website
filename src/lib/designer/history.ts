// Minimal snapshot-based undo/redo stack, scoped to whichever design side is
// currently active. Good enough for an MVP designer without diffing objects.

export class HistoryStack<T> {
  private past: T[] = [];
  private future: T[] = [];
  private current: T | null = null;
  private readonly limit: number;

  constructor(limit = 50) {
    this.limit = limit;
  }

  reset(initial: T) {
    this.past = [];
    this.future = [];
    this.current = initial;
  }

  push(next: T) {
    if (this.current !== null) {
      this.past.push(this.current);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.current = next;
    this.future = [];
  }

  undo(): T | null {
    if (this.past.length === 0) return null;
    const prev = this.past.pop()!;
    if (this.current !== null) this.future.push(this.current);
    this.current = prev;
    return prev;
  }

  redo(): T | null {
    if (this.future.length === 0) return null;
    const next = this.future.pop()!;
    if (this.current !== null) this.past.push(this.current);
    this.current = next;
    return next;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }
}
