// Undo/redo as a list of document snapshots (JSON strings).

export class History {
  constructor(limit = 200) {
    this.limit = limit;
    this.reset('');
  }

  reset(snapshot) {
    this.stack = [snapshot];
    this.index = 0;
  }

  push(snapshot) {
    if (snapshot === this.stack[this.index]) return;
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(snapshot);
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
  }

  canUndo() { return this.index > 0; }
  canRedo() { return this.index < this.stack.length - 1; }
  undo() { return this.canUndo() ? this.stack[--this.index] : null; }
  redo() { return this.canRedo() ? this.stack[++this.index] : null; }
}
