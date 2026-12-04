import { App } from './app.js';
import { newDocument } from './model.js';
import * as io from './io.js';

const app = new App();
window.broadsheet = app;   // handy from the browser console

const saved = io.loadAutosave();
let restored = false;
if (saved) {
  try {
    app.load(saved);
    restored = true;
    app.flash('Picked up where you left off.');
  } catch {
    // A damaged autosave is ignored; start fresh below.
  }
}
if (!restored) {
  app.load(newDocument());
  app.showStart();
}
