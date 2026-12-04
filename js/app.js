// The editor: state, mouse and keyboard handling, page list, toolbar.

import {
  newDocument, newPage, newTextFrame, newShape, newImage, newStory, findObject, removeObject,
  linkFrames, unlinkAfter, duplicatePage, normalizeDocument, uid,
} from './model.js';
import { Measurer } from './flow.js';
import { renderDocument, PX_PER_PT } from './render.js';
import { History } from './history.js';
import { renderInspector } from './inspector.js';
import * as io from './io.js';
import { TEMPLATES } from './templates.js';

const $ = sel => document.querySelector(sel);
const DRAW_TOOLS = ['text', 'rect', 'ellipse', 'line'];
const GRID = 9; // snap grid: 1/8 inch
const DEFAULT_SIZES = {
  text: { w: 216, h: 108 }, rect: { w: 144, h: 96 }, ellipse: { w: 108, h: 108 }, line: { w: 216, h: 12 },
};

export class App {
  constructor() {
    this.els = {
      pages: $('#pages'), canvas: $('#canvas'), inspector: $('#inspector'),
      pageList: $('#page-list'), status: $('#status-msg'), info: $('#status-info'),
      zoom: $('#zoom'), imageInput: $('#image-input'), openInput: $('#open-input'),
      startDialog: $('#start-dialog'), helpDialog: $('#help-dialog'), printSize: $('#print-size'),
    };
    this.measurer = new Measurer($('#measure'));
    this.history = new History();
    this.doc = null;
    this.sel = null;            // selected object id
    this.currentPage = 0;
    this.zoom = 1;
    this.tool = 'select';
    this.snap = false;
    this.showGuides = true;
    this.linkFrom = null;       // frame id while choosing a frame to link to
    this.clipboard = null;
    this.layouts = {};
    this.drag = null;
    this.imageTarget = null;
    this.inspectorRefresh = null;
    this.canvasQueued = false;
    this.autosaveTimer = null;

    this.bindToolbar();
    this.bindCanvas();
    this.bindKeys();
    this.bindDialogs();
  }

  // ---------- document lifecycle ----------

  load(raw) {
    this.doc = normalizeDocument(raw);
    this.sel = null;
    this.linkFrom = null;
    this.currentPage = 0;
    this.measurer.cache.clear();
    this.history.reset(JSON.stringify(this.doc));
    this.render();
    this.saveSoon();
    this.els.canvas.scrollTo(0, 0);
  }

  pushHistory() {
    this.history.push(JSON.stringify(this.doc));
    this.saveSoon();
    this.updateToolbar();
  }

  commit() {
    this.pushHistory();
    this.render();
  }

  restore(snapshot) {
    if (!snapshot) return;
    this.doc = JSON.parse(snapshot);
    if (this.sel && !findObject(this.doc, this.sel)) this.sel = null;
    this.currentPage = Math.min(this.currentPage, this.doc.pages.length - 1);
    this.render();
    this.saveSoon();
  }

  undo() { this.restore(this.history.undo()); }
  redo() { this.restore(this.history.redo()); }

  saveSoon() {
    clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => {
      const err = io.autosave(this.doc);
      if (err) this.flash(err, 8000);
    }, 500);
  }

  // ---------- rendering ----------

  render() {
    this.renderCanvas();
    renderInspector(this);
    this.inspectorRefresh?.();
    this.renderPageList();
    this.updateToolbar();
  }

  renderCanvas() {
    const selected = this.sel && findObject(this.doc, this.sel)?.obj;
    this.els.pages.style.setProperty('--zoom', this.zoom);
    this.layouts = renderDocument(this.els.pages, this.doc, {
      zoom: this.zoom,
      showGuides: this.showGuides,
      currentPage: this.currentPage,
      selectedStoryId: selected?.type === 'text' ? selected.storyId : null,
    }, this.measurer);
    this.decorate();
    this.els.printSize.textContent = `@page { size: ${this.doc.page.width}pt ${this.doc.page.height}pt; margin: 0; }`;
    this.inspectorRefresh?.();
    const n = this.doc.pages.length;
    this.els.info.textContent = `${n} page${n === 1 ? '' : 's'} · ${Math.round(this.zoom * 100)}%`;
  }

  scheduleCanvas() {
    if (this.canvasQueued) return;
    this.canvasQueued = true;
    requestAnimationFrame(() => {
      this.canvasQueued = false;
      this.renderCanvas();
    });
  }

  decorate() {
    const pages = this.els.pages;
    pages.classList.toggle('linking', !!this.linkFrom);
    pages.classList.toggle('drawing', this.tool !== 'select');
    if (!this.sel) return;
    const node = this.objNode(this.sel);
    if (!node) return;
    node.classList.add('selected');
    for (const dir of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      const hdl = document.createElement('div');
      hdl.className = `handle h-${dir}`;
      hdl.dataset.dir = dir;
      node.append(hdl);
    }
  }

  renderPageList() {
    const list = this.els.pageList;
    list.replaceChildren();
    this.doc.pages.forEach((page, i) => {
      const b = document.createElement('button');
      b.className = 'page-item';
      b.setAttribute('aria-pressed', String(i === this.currentPage));
      const n = page.objects.length;
      b.innerHTML = `<b>Page ${i + 1}</b><small>${n} item${n === 1 ? '' : 's'}</small>`;
      b.addEventListener('click', () => this.goToPage(i));
      list.append(b);
    });
  }

  updateToolbar() {
    document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === this.tool)));
    document.querySelector('[data-action="undo"]').disabled = !this.history.canUndo();
    document.querySelector('[data-action="redo"]').disabled = !this.history.canRedo();
    const z = String(this.zoom);
    if ([...this.els.zoom.options].some(o => o.value === z)) this.els.zoom.value = z;
  }

  flash(msg, ms = 4000) {
    this.els.status.textContent = msg;
    clearTimeout(this.flashTimer);
    if (ms) this.flashTimer = setTimeout(() => { this.els.status.textContent = ''; }, ms);
  }

  // ---------- helpers ----------

  pageNode(i) { return this.els.pages.querySelector(`.page[data-page-index="${i}"]`); }
  objNode(id) { return this.els.pages.querySelector(`.obj[data-id="${id}"]`); }
  selected() { return this.sel ? findObject(this.doc, this.sel) : null; }

  pagePoint(e, pageIndex) {
    const r = this.pageNode(pageIndex).getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * this.doc.page.width,
      y: (e.clientY - r.top) / r.height * this.doc.page.height,
    };
  }

  snapV(v) { return this.snap ? Math.round(v / GRID) * GRID : Math.round(v * 100) / 100; }

  select(id) {
    this.sel = id;
    const hit = id && findObject(this.doc, id);
    if (hit) this.currentPage = hit.pageIndex;
    this.render();
  }

  setTool(tool) {
    this.tool = tool;
    this.linkFrom = null;
    this.updateToolbar();
    this.decorate();
    if (DRAW_TOOLS.includes(tool)) this.flash('Drag on a page to draw it, or just click for a standard size.', 0);
    else this.flash('');
  }

  setZoom(z) {
    if (z === 'fit') {
      const avail = this.els.canvas.clientWidth - 90;
      z = Math.max(0.25, Math.min(3, avail / (this.doc.page.width * PX_PER_PT)));
      z = Math.round(z * 100) / 100;
    }
    this.zoom = Number(z);
    this.renderCanvas();
    this.updateToolbar();
  }

  goToPage(i) {
    this.currentPage = i;
    this.renderCanvas();
    this.renderPageList();
    this.pageNode(i)?.closest('.page-block').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------- toolbar & dialogs ----------

  bindToolbar() {
    document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    const actions = {
      new: () => this.showStart(),
      open: () => this.els.openInput.click(),
      save: () => { io.saveFile(this.doc); this.flash('Saved to your Downloads folder.'); },
      undo: () => this.undo(),
      redo: () => this.redo(),
      picture: () => this.pickImage({ pageIndex: this.currentPage }),
      print: () => this.print(),
      help: () => this.els.helpDialog.showModal(),
      'add-page': () => this.addPage(),
      'dup-page': () => this.duplicateCurrentPage(),
      'del-page': () => this.deletePage(this.currentPage),
      'page-up': () => this.movePage(this.currentPage, -1),
      'page-down': () => this.movePage(this.currentPage, 1),
    };
    document.querySelectorAll('[data-action]').forEach(b => {
      b.addEventListener('click', () => actions[b.dataset.action]?.());
    });
    this.els.zoom.addEventListener('change', () => this.setZoom(this.els.zoom.value));

    this.els.openInput.addEventListener('change', async () => {
      const file = this.els.openInput.files[0];
      this.els.openInput.value = '';
      if (!file) return;
      try {
        this.load(JSON.parse(await io.readText(file)));
        this.flash(`Opened ${file.name}.`);
      } catch (err) {
        this.flash(`Could not open ${file.name}: ${err.message}`, 8000);
      }
    });

    this.els.imageInput.addEventListener('change', async () => {
      const files = [...this.els.imageInput.files];
      this.els.imageInput.value = '';
      if (files.length) await this.addImages(files, this.imageTarget || { pageIndex: this.currentPage });
    });
  }

  bindDialogs() {
    const dlg = this.els.startDialog;
    dlg.addEventListener('close', () => {
      const v = dlg.returnValue;
      if (v === 'blank') {
        this.load(newDocument({ size: $('#blank-size').value, orientation: $('#blank-orient').value }));
      } else if (TEMPLATES[v]) {
        this.load(TEMPLATES[v].build());
        this.flash(`${TEMPLATES[v].name} template loaded. Click anything to change it.`);
      }
    });
  }

  showStart() {
    this.els.startDialog.returnValue = '';
    this.els.startDialog.showModal();
  }

  print() {
    const sel = this.sel;
    this.sel = null;
    this.renderCanvas();
    this.flash('To make a PDF, choose "Save as PDF" in the print window.', 8000);
    setTimeout(() => {
      window.print();
      this.sel = sel;
      this.renderCanvas();
    }, 50);
  }

  // ---------- mouse ----------

  bindCanvas() {
    const pages = this.els.pages;
    pages.addEventListener('pointerdown', e => this.onPointerDown(e));
    window.addEventListener('pointermove', e => this.onPointerMove(e));
    window.addEventListener('pointerup', e => this.onPointerUp(e));

    pages.addEventListener('dblclick', e => {
      const node = e.target.closest('.obj-text');
      if (!node || this.tool !== 'select') return;
      this.select(node.dataset.id);
      const ta = document.getElementById('story-text');
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    });

    this.els.canvas.addEventListener('pointerdown', e => {
      if (e.target.closest('.page')) return;
      if (this.linkFrom) { this.linkFrom = null; this.flash('Linking cancelled.'); this.renderCanvas(); }
      else if (this.sel) this.select(null);
    });

    // Drop picture files onto a page.
    this.els.canvas.addEventListener('dragover', e => {
      if ([...e.dataTransfer.items].some(i => i.kind === 'file')) e.preventDefault();
    });
    this.els.canvas.addEventListener('drop', e => {
      const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      const pageEl = e.target.closest('.page');
      const pageIndex = pageEl ? Number(pageEl.dataset.pageIndex) : this.currentPage;
      const at = pageEl ? this.pagePoint(e, pageIndex) : null;
      this.addImages(files, { pageIndex, at });
    });
  }

  onPointerDown(e) {
    if (e.button !== 0) return;
    const pageEl = e.target.closest('.page');
    if (!pageEl) return;
    const pageIndex = Number(pageEl.dataset.pageIndex);
    const pt = this.pagePoint(e, pageIndex);
    const objEl = e.target.closest('.obj');
    const handle = e.target.closest('.handle');

    if (this.linkFrom) {
      e.preventDefault();
      if (objEl?.classList.contains('obj-text')) this.finishLinking(objEl.dataset.id);
      else this.flash('Click a text frame for the story to continue into, or press Esc to cancel.', 0);
      return;
    }

    if (DRAW_TOOLS.includes(this.tool)) {
      e.preventDefault();
      const rubber = document.createElement('div');
      rubber.className = 'rubber';
      pageEl.append(rubber);
      this.drag = { mode: 'draw', pageIndex, start: pt, rubber, box: null };
      return;
    }

    if (handle && this.sel) {
      e.preventDefault();
      const obj = findObject(this.doc, this.sel).obj;
      this.drag = { mode: 'resize', dir: handle.dataset.dir, pageIndex, obj, start: pt,
        orig: { x: obj.x, y: obj.y, w: obj.w, h: obj.h }, moved: false };
      return;
    }

    if (objEl) {
      e.preventDefault();
      const id = objEl.dataset.id;
      if (this.sel !== id) this.select(id);
      const obj = findObject(this.doc, id).obj;
      this.drag = { mode: 'move', pageIndex, obj, start: pt, orig: { x: obj.x, y: obj.y }, moved: false };
      return;
    }

    this.currentPage = pageIndex;
    this.sel = null;
    this.render();
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d) return;
    const pt = this.pagePoint(e, d.pageIndex);
    const dx = pt.x - d.start.x;
    const dy = pt.y - d.start.y;

    if (d.mode === 'draw') {
      const box = normBox(d.start, pt);
      d.box = box;
      Object.assign(d.rubber.style, { left: box.x + 'pt', top: box.y + 'pt', width: box.w + 'pt', height: box.h + 'pt' });
      return;
    }
    if (!d.moved && Math.hypot(dx, dy) < 2) return;
    d.moved = true;

    if (d.mode === 'move') {
      d.obj.x = this.snapV(d.orig.x + dx);
      d.obj.y = this.snapV(d.orig.y + dy);
      const node = this.objNode(d.obj.id);
      if (node) { node.style.left = d.obj.x + 'pt'; node.style.top = d.obj.y + 'pt'; }
    } else if (d.mode === 'resize') {
      Object.assign(d.obj, resizeBox(d.orig, d.dir, dx, dy, e.shiftKey, v => this.snapV(v)));
      this.scheduleCanvas();
    }
  }

  onPointerUp() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.mode === 'draw') {
      d.rubber.remove();
      this.createFromDraw(d);
    } else if (d.moved) {
      this.commit();
    }
  }

  createFromDraw(d) {
    const tool = this.tool;
    let box = d.box;
    if (!box || (box.w < 6 && box.h < 6)) {
      const s = DEFAULT_SIZES[tool];
      box = { x: d.start.x, y: d.start.y, w: s.w, h: s.h };
    }
    box = { x: this.snapV(box.x), y: this.snapV(box.y), w: Math.max(6, this.snapV(box.w)), h: Math.max(6, this.snapV(box.h)) };
    let obj;
    if (tool === 'text') obj = newTextFrame(this.doc, box, '');
    else if (tool === 'line') obj = newShape(box, 'line', { fill: null, stroke: '#1a1a1a', strokeWidth: 1.5 });
    else obj = newShape(box, tool);
    this.doc.pages[d.pageIndex].objects.push(obj);
    this.tool = 'select';
    this.sel = obj.id;
    this.currentPage = d.pageIndex;
    this.flash('');
    this.commit();
    if (tool === 'text') document.getElementById('story-text')?.focus();
  }

  // ---------- keyboard ----------

  bindKeys() {
    window.addEventListener('keydown', e => {
      if (document.querySelector('dialog[open]')) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === 's') { e.preventDefault(); io.saveFile(this.doc); this.flash('Saved to your Downloads folder.'); return; }
      if (mod && key === 'o') { e.preventDefault(); this.els.openInput.click(); return; }
      if (mod && key === 'p') { e.preventDefault(); this.print(); return; }

      const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
      if (typing) return;

      if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && key === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod && key === 'c') { this.copy(); return; }
      if (mod && key === 'x') { if (this.copy()) this.deleteSelected(); return; }
      if (mod && key === 'v') { e.preventDefault(); this.paste(); return; }
      if (mod && key === 'd') { e.preventDefault(); if (this.copy()) this.paste(); return; }
      if (mod) return;

      if (e.key === 'Escape') {
        if (this.linkFrom) { this.linkFrom = null; this.flash('Linking cancelled.'); this.renderCanvas(); }
        else if (this.tool !== 'select') this.setTool('select');
        else if (this.sel) this.select(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { e.preventDefault(); this.deleteSelected(); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && this.sel) {
        e.preventDefault();
        const step = e.shiftKey ? 9 : 1;
        const o = this.selected().obj;
        o.x += arrows[e.key][0] * step;
        o.y += arrows[e.key][1] * step;
        this.commit();
        return;
      }
      const tools = { v: 'select', t: 'text', r: 'rect', e: 'ellipse', l: 'line' };
      if (tools[key]) this.setTool(tools[key]);
    });
  }

  // ---------- editing commands ----------

  deleteSelected() {
    if (!this.sel) return;
    removeObject(this.doc, this.sel);
    this.sel = null;
    this.commit();
  }

  copy() {
    const hit = this.selected();
    if (!hit) return false;
    const story = hit.obj.type === 'text' ? structuredClone(this.doc.stories[hit.obj.storyId]) : null;
    this.clipboard = { obj: structuredClone(hit.obj), story };
    return true;
  }

  paste() {
    if (!this.clipboard) return;
    const { obj, story } = this.clipboard;
    const copy = structuredClone(obj);
    copy.id = uid(obj.type);
    copy.x += 12;
    copy.y += 12;
    if (copy.type === 'text') {
      const s = newStory(this.doc, story?.text || '', story?.style || {});
      s.frames.push(copy.id);
      copy.storyId = s.id;
    }
    this.clipboard.obj.x += 12;   // repeated pastes step down the page
    this.clipboard.obj.y += 12;
    this.doc.pages[this.currentPage].objects.push(copy);
    this.sel = copy.id;
    this.commit();
  }

  arrange(where) {
    const hit = this.selected();
    if (!hit) return;
    const list = hit.page.objects;
    const [o] = list.splice(hit.index, 1);
    const to = { front: list.length, back: 0,
      forward: Math.min(list.length, hit.index + 1), backward: Math.max(0, hit.index - 1) }[where];
    list.splice(to, 0, o);
    this.commit();
  }

  startLinking(frameId) {
    this.linkFrom = frameId;
    this.tool = 'select';
    this.flash('Now click the text frame where the story should continue. Esc cancels.', 0);
    this.renderCanvas();
  }

  finishLinking(targetId) {
    const from = findObject(this.doc, this.linkFrom)?.obj;
    const to = findObject(this.doc, targetId)?.obj;
    this.linkFrom = null;
    if (!from || !to) { this.renderCanvas(); return; }
    const err = linkFrames(this.doc, from, to);
    if (err) { this.flash(err); this.renderCanvas(); return; }
    this.flash('Linked. The story now continues in that frame.');
    this.commit();
  }

  unlink(frameId) {
    const f = findObject(this.doc, frameId)?.obj;
    if (!f) return;
    unlinkAfter(this.doc, f);
    this.flash('Link broken. The frames after this one are now empty.');
    this.commit();
  }

  pickImage(target) {
    this.imageTarget = target;
    this.els.imageInput.click();
  }

  async addImages(files, { pageIndex, at, replaceId }) {
    for (const file of files.filter(f => f.type.startsWith('image/'))) {
      let pic;
      try { pic = await io.prepareImage(file); } catch (err) { this.flash(err.message, 6000); continue; }
      if (replaceId) {
        const o = findObject(this.doc, replaceId)?.obj;
        if (o) { o.src = pic.src; this.sel = o.id; }
        replaceId = null;
        continue;
      }
      const { width: W, height: H, margins: m } = this.doc.page;
      const maxW = W - m.left - m.right;
      const maxH = (H - m.top - m.bottom) * 0.6;
      const k = Math.min(maxW / pic.width, maxH / pic.height, 1);
      const w = Math.round(pic.width * k), h = Math.round(pic.height * k);
      const c = at || { x: m.left + maxW / 2, y: m.top + (H - m.top - m.bottom) / 2 };
      const obj = newImage({ x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2), w, h }, pic.src);
      this.doc.pages[pageIndex].objects.push(obj);
      this.sel = obj.id;
      this.currentPage = pageIndex;
    }
    this.imageTarget = null;
    this.commit();
  }

  // ---------- pages ----------

  addPage() {
    this.doc.pages.splice(this.currentPage + 1, 0, newPage());
    this.currentPage += 1;
    this.sel = null;
    this.commit();
    this.goToPage(this.currentPage);
  }

  duplicateCurrentPage() {
    duplicatePage(this.doc, this.currentPage);
    this.currentPage += 1;
    this.sel = null;
    this.commit();
    this.goToPage(this.currentPage);
  }

  deletePage(i) {
    if (this.doc.pages.length === 1) { this.flash('A document needs at least one page.'); return; }
    for (const o of [...this.doc.pages[i].objects]) removeObject(this.doc, o.id);
    this.doc.pages.splice(i, 1);
    this.currentPage = Math.min(i, this.doc.pages.length - 1);
    this.sel = null;
    this.flash('Page deleted. Undo brings it back.');
    this.commit();
  }

  movePage(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= this.doc.pages.length) return;
    const [p] = this.doc.pages.splice(i, 1);
    this.doc.pages.splice(j, 0, p);
    this.currentPage = j;
    this.commit();
  }
}

function normBox(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

// New box for a resize drag. Shift on a corner keeps the proportions.
function resizeBox(o, dir, dx, dy, keepRatio, snap) {
  const min = 6;
  let { x, y, w, h } = o;
  if (dir.includes('e')) w = Math.max(min, snap(o.w + dx));
  if (dir.includes('s')) h = Math.max(min, snap(o.h + dy));
  if (dir.includes('w')) { w = Math.max(min, snap(o.w - dx)); x = o.x + o.w - w; }
  if (dir.includes('n')) { h = Math.max(min, snap(o.h - dy)); y = o.y + o.h - h; }
  if (keepRatio && dir.length === 2 && o.h > 0) {
    h = Math.max(min, w * o.h / o.w);
    if (dir.includes('n')) y = o.y + o.h - h;
  }
  return { x, y, w, h };
}
