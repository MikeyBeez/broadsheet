// The right-hand panel. Shows document settings when nothing is selected,
// otherwise the settings for the selected item.
//
// Every control follows one pattern: typing or dragging previews the change on the
// page ("input" event), and finishing the edit records one undo step ("change" event).

import { findObject, FONTS, PAGE_SIZES, PT_PER_INCH } from './model.js';

const toIn = pt => Math.round(pt / PT_PER_INCH * 1000) / 1000;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

function section(root, title) {
  const s = h('section', { class: 'panel' }, h('h3', { text: title }));
  root.append(s);
  return s;
}

function row(parent, label, ...controls) {
  parent.append(h('label', { class: 'row' }, h('span', { text: label }), ...controls));
}

function readValue(input) {
  if (input.type === 'checkbox') return input.checked;
  if (input.type === 'number') {
    const n = parseFloat(input.value);
    return Number.isFinite(n) ? n : undefined;
  }
  return input.value;
}

// Connect a control to the document. full: rebuild everything after the change.
function wire(app, input, set, { full = false } = {}) {
  input.addEventListener('input', () => {
    const v = readValue(input);
    if (v === undefined) return;
    set(v);
    app.scheduleCanvas();
  });
  input.addEventListener('change', () => {
    const v = readValue(input);
    if (v === undefined) return;
    set(v);
    if (full) app.commit();
    else { app.pushHistory(); app.scheduleCanvas(); }
  });
  return input;
}

function numberInput(value, { step = 1, min, max } = {}) {
  return h('input', { type: 'number', value: String(value), step: String(step), min, max });
}

function selectInput(options, value) {
  const s = h('select');
  for (const [v, label] of options) s.append(h('option', { value: v, text: label }));
  s.value = value;
  return s;
}

// A color with a "None" box (for no fill or no border).
function colorRow(app, parent, label, value, set, { allowNone = true } = {}) {
  const color = h('input', { type: 'color', value: value || '#000000' });
  const none = h('input', { type: 'checkbox' });
  none.checked = !value;
  color.disabled = !value;
  wire(app, color, v => set(v));
  none.addEventListener('change', () => {
    color.disabled = none.checked;
    set(none.checked ? null : color.value);
    app.pushHistory();
    app.scheduleCanvas();
  });
  if (allowNone) row(parent, label, color, h('label', { class: 'inline' }, none, ' None'));
  else row(parent, label, color);
}

export function renderInspector(app) {
  const root = app.els.inspector;
  app.inspectorRefresh = null;
  root.replaceChildren();
  const hit = app.sel ? findObject(app.doc, app.sel) : null;
  if (hit) objectPanels(app, root, hit.obj);
  else documentPanels(app, root);
}

// ---------- nothing selected: the document ----------

function documentPanels(app, root) {
  const doc = app.doc;
  const pg = doc.page;
  let s = section(root, 'Document');

  row(s, 'Title', wire(app, h('input', { type: 'text', value: doc.title }), v => { doc.title = v; }));

  const landscape = pg.width > pg.height;
  const sizeOptions = Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]);
  sizeOptions.push(['custom', 'Custom size']);
  const size = selectInput(sizeOptions, PAGE_SIZES[pg.size] ? pg.size : 'custom');
  size.addEventListener('change', () => {
    pg.size = size.value;
    const p = PAGE_SIZES[size.value];
    if (p) {
      pg.width = landscape ? p.h : p.w;
      pg.height = landscape ? p.w : p.h;
    }
    app.commit();
  });
  row(s, 'Page size', size);

  const orient = selectInput([['portrait', 'Portrait (tall)'], ['landscape', 'Landscape (wide)']], landscape ? 'landscape' : 'portrait');
  orient.addEventListener('change', () => {
    const wantWide = orient.value === 'landscape';
    if (wantWide !== pg.width > pg.height) [pg.width, pg.height] = [pg.height, pg.width];
    app.commit();
  });
  row(s, 'Orientation', orient);

  if (!PAGE_SIZES[pg.size]) {
    row(s, 'Width (in)', wire(app, numberInput(toIn(pg.width), { step: 0.125, min: 1 }), v => { pg.width = v * PT_PER_INCH; }, { full: true }));
    row(s, 'Height (in)', wire(app, numberInput(toIn(pg.height), { step: 0.125, min: 1 }), v => { pg.height = v * PT_PER_INCH; }, { full: true }));
  }

  s = section(root, 'Margin guides (inches)');
  const grid = h('div', { class: 'grid2' });
  for (const side of ['top', 'bottom', 'left', 'right']) {
    row(grid, side[0].toUpperCase() + side.slice(1),
      wire(app, numberInput(toIn(pg.margins[side]), { step: 0.125, min: 0 }), v => { pg.margins[side] = v * PT_PER_INCH; }));
  }
  s.append(grid);

  s = section(root, 'View');
  const guides = h('input', { type: 'checkbox' });
  guides.checked = app.showGuides;
  guides.addEventListener('change', () => { app.showGuides = guides.checked; app.renderCanvas(); });
  row(s, 'Show guides', guides);
  const snap = h('input', { type: 'checkbox' });
  snap.checked = app.snap;
  snap.addEventListener('change', () => { app.snap = snap.checked; });
  row(s, 'Snap to ⅛ inch', snap);

  s = section(root, 'Getting started');
  s.append(h('p', { class: 'note', text:
    'Pick a tool at the top, then drag on a page to draw. Click an item to change it here. ' +
    'Text lives in text frames; link frames to let a story run from one to the next. ' +
    'Guides and the red + marks never print.' }));
}

// ---------- something selected ----------

function objectPanels(app, root, o) {
  if (o.type === 'text') textPanels(app, root, o);
  else if (o.type === 'image') imagePanels(app, root, o);
  else shapePanels(app, root, o);
  positionPanel(app, root, o);
  arrangePanel(app, root, o);
}

function textPanels(app, root, o) {
  const doc = app.doc;
  const story = doc.stories[o.storyId];
  const frames = story.frames;
  const idx = frames.indexOf(o.id);

  let s = section(root, 'Text');
  const ta = h('textarea', { id: 'story-text', spellcheck: 'true',
    placeholder: 'Type here. Press Return for a new paragraph.' });
  ta.value = story.text;
  ta.addEventListener('input', () => { story.text = ta.value; app.scheduleCanvas(); });
  ta.addEventListener('change', () => { story.text = ta.value; app.pushHistory(); });
  s.append(ta);
  const status = h('p', { class: 'note', id: 'story-status' });
  s.append(status);
  app.inspectorRefresh = () => {
    const lay = app.layouts[story.id];
    let msg = frames.length > 1 ? `Frame ${idx + 1} of ${frames.length} in this story. ` : '';
    if (lay?.overflow) {
      status.className = 'note warn';
      msg += 'Some text does not fit. Make a frame bigger or link another frame.';
    } else {
      status.className = 'note';
      msg += 'All the text fits.';
    }
    status.textContent = msg;
  };

  const links = h('div', { class: 'btnrow' });
  links.append(h('button', { text: 'Link to next frame…', title: 'Then click the frame where the text should continue',
    onclick: () => app.startLinking(o.id) }));
  if (idx < frames.length - 1) {
    links.append(h('button', { text: 'Break link after', onclick: () => app.unlink(o.id) }));
    links.append(h('button', { text: 'Go to next →', onclick: () => app.select(frames[idx + 1]) }));
  }
  if (idx > 0) links.append(h('button', { text: '← Previous', onclick: () => app.select(frames[idx - 1]) }));
  s.append(links);

  const st = story.style;
  s = section(root, frames.length > 1 ? 'Font (whole story)' : 'Font');
  row(s, 'Font', wire(app, selectInput(FONTS, st.fontFamily), v => { st.fontFamily = v; }));
  row(s, 'Size (pt)', wire(app, numberInput(st.fontSize, { step: 0.5, min: 4, max: 400 }), v => { st.fontSize = v; }));
  colorRow(app, s, 'Color', st.color, v => { st.color = v; }, { allowNone: false });
  const styles = h('div', { class: 'checks' });
  const bold = h('input', { type: 'checkbox' }); bold.checked = st.bold;
  const italic = h('input', { type: 'checkbox' }); italic.checked = st.italic;
  wire(app, bold, v => { st.bold = v; });
  wire(app, italic, v => { st.italic = v; });
  styles.append(h('label', { class: 'inline' }, bold, h('b', { text: ' Bold' })),
    h('label', { class: 'inline' }, italic, h('i', { text: ' Italic' })));
  row(s, 'Style', styles);
  row(s, 'Align', wire(app, selectInput([['left', 'Left'], ['center', 'Center'], ['right', 'Right'], ['justify', 'Justify']], st.align), v => { st.align = v; }));
  row(s, 'Line spacing', wire(app, numberInput(st.lineHeight, { step: 0.05, min: 0.7, max: 4 }), v => { st.lineHeight = v; }));
  row(s, 'Space between paragraphs (pt)', wire(app, numberInput(st.paraSpace, { step: 1, min: 0 }), v => { st.paraSpace = v; }));

  s = section(root, 'Frame');
  row(s, 'Inside margin (pt)', wire(app, numberInput(o.padding, { step: 1, min: 0 }), v => { o.padding = v; }));
  colorRow(app, s, 'Background', o.fill, v => { o.fill = v; });
  colorRow(app, s, 'Border', o.stroke, v => { o.stroke = v; });
  row(s, 'Border width (pt)', wire(app, numberInput(o.strokeWidth, { step: 0.5, min: 0 }), v => { o.strokeWidth = v; }));
}

function imagePanels(app, root, o) {
  const s = section(root, 'Picture');
  s.append(h('div', { class: 'btnrow' }, h('button', { text: 'Replace picture…',
    onclick: () => app.pickImage({ replaceId: o.id }) })));
  row(s, 'Fit', wire(app, selectInput([['cover', 'Fill the frame (crop edges)'], ['contain', 'Show whole picture']], o.fit), v => { o.fit = v; }));
  colorRow(app, s, 'Border', o.stroke, v => { o.stroke = v; });
  row(s, 'Border width (pt)', wire(app, numberInput(o.strokeWidth, { step: 0.5, min: 0 }), v => { o.strokeWidth = v; }));
}

function shapePanels(app, root, o) {
  const s = section(root, 'Shape');
  row(s, 'Kind', wire(app, selectInput([['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['line', 'Line']], o.shape), v => { o.shape = v; }, { full: true }));
  if (o.shape !== 'line') colorRow(app, s, 'Fill', o.fill, v => { o.fill = v; });
  colorRow(app, s, o.shape === 'line' ? 'Color' : 'Outline', o.stroke, v => { o.stroke = v; }, { allowNone: o.shape !== 'line' });
  row(s, o.shape === 'line' ? 'Thickness (pt)' : 'Outline width (pt)',
    wire(app, numberInput(o.strokeWidth, { step: 0.5, min: 0 }), v => { o.strokeWidth = v; }));
  if (o.shape === 'rect') {
    row(s, 'Corner rounding (pt)', wire(app, numberInput(o.radius || 0, { step: 1, min: 0 }), v => { o.radius = v; }));
  }
}

function positionPanel(app, root, o) {
  const s = section(root, 'Position and size (inches)');
  const grid = h('div', { class: 'grid2' });
  const geo = [['From left', 'x'], ['From top', 'y'], ['Width', 'w'], ['Height', 'h']];
  for (const [label, k] of geo) {
    row(grid, label, wire(app, numberInput(toIn(o[k]), { step: 0.01, min: k === 'w' || k === 'h' ? 0.05 : undefined }),
      v => { o[k] = v * PT_PER_INCH; }));
  }
  s.append(grid);
  row(s, 'Opacity (%)', wire(app, numberInput(Math.round((o.opacity ?? 1) * 100), { step: 5, min: 0, max: 100 }),
    v => { o.opacity = Math.max(0, Math.min(100, v)) / 100; }));
}

function arrangePanel(app, root) {
  const s = section(root, 'Arrange');
  s.append(h('div', { class: 'btnrow' },
    h('button', { text: 'To front', onclick: () => app.arrange('front') }),
    h('button', { text: 'Forward', onclick: () => app.arrange('forward') }),
    h('button', { text: 'Backward', onclick: () => app.arrange('backward') }),
    h('button', { text: 'To back', onclick: () => app.arrange('back') })));
  s.append(h('div', { class: 'btnrow' },
    h('button', { text: 'Duplicate', onclick: () => { if (app.copy()) app.paste(); } }),
    h('button', { class: 'danger', text: 'Delete', onclick: () => app.deleteSelected() })));
}
