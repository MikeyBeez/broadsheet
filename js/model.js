// Broadsheet document model.
//
// Every length in a document is in points (1/72 inch), the same unit printers use.
// A document is plain JSON:
//
//   { format: 'broadsheet', version: 1, title,
//     page:    { size, width, height, margins: {top,right,bottom,left}, foldGuides: [x, ...] },
//     stories: { [storyId]: { id, text, style, frames: [frameId, ...] } },
//     pages:   [ { id, objects: [ ...text | shape | image ] } ] }
//
// A "story" is one piece of text. It can flow through several text frames, in the
// order listed in story.frames (the link order, which may cross pages).
// Objects on a page are drawn in array order: later objects sit on top.

export const PT_PER_INCH = 72;

export const PAGE_SIZES = {
  letter:   { label: 'Letter (8.5 × 11 in)',        w: 612,    h: 792 },
  legal:    { label: 'Legal (8.5 × 14 in)',         w: 612,    h: 1008 },
  tabloid:  { label: 'Tabloid (11 × 17 in)',        w: 792,    h: 1224 },
  a4:       { label: 'A4 (210 × 297 mm)',           w: 595.28, h: 841.89 },
  a5:       { label: 'A5 (148 × 210 mm)',           w: 419.53, h: 595.28 },
  postcard: { label: 'Postcard (6 × 4 in)',         w: 432,    h: 288 },
  card:     { label: 'Business card (3.5 × 2 in)',  w: 252,    h: 144 },
};

// Fonts that ship with macOS and Windows, so documents look the same without downloads.
export const FONTS = [
  ['Georgia, "Times New Roman", serif', 'Georgia'],
  ['"Times New Roman", Times, serif', 'Times'],
  ['"Palatino Linotype", Palatino, "Book Antiqua", serif', 'Palatino'],
  ['Helvetica, Arial, sans-serif', 'Helvetica / Arial'],
  ['Verdana, Geneva, sans-serif', 'Verdana'],
  ['"Trebuchet MS", Tahoma, sans-serif', 'Trebuchet'],
  ['"Gill Sans", "Gill Sans MT", Calibri, sans-serif', 'Gill Sans'],
  ['Impact, "Arial Black", sans-serif', 'Impact'],
  ['"Courier New", Courier, monospace', 'Courier'],
];

export const DEFAULT_TEXT_STYLE = {
  fontFamily: FONTS[0][0],
  fontSize: 12,
  color: '#1a1a1a',
  bold: false,
  italic: false,
  align: 'left',
  lineHeight: 1.3,
  paraSpace: 6,
};

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function newDocument(opts = {}) {
  const sizeKey = PAGE_SIZES[opts.size] ? opts.size : 'letter';
  const size = PAGE_SIZES[sizeKey];
  const landscape = opts.orientation === 'landscape';
  const m = opts.margin ?? 36;
  return {
    format: 'broadsheet',
    version: 1,
    title: opts.title || 'Untitled',
    page: {
      size: sizeKey,
      width: landscape ? size.h : size.w,
      height: landscape ? size.w : size.h,
      margins: { top: m, right: m, bottom: m, left: m },
      foldGuides: [],
    },
    stories: {},
    pages: [newPage()],
  };
}

export function newPage() {
  return { id: uid('page'), objects: [] };
}

export function newStory(doc, text = '', style = {}) {
  const story = { id: uid('story'), text, style: { ...DEFAULT_TEXT_STYLE, ...style }, frames: [] };
  doc.stories[story.id] = story;
  return story;
}

export function newTextFrame(doc, box, text = '', style = {}) {
  const story = newStory(doc, text, style);
  const frame = {
    type: 'text', id: uid('text'), ...box,
    storyId: story.id, padding: 4, fill: null, stroke: null, strokeWidth: 1, opacity: 1,
  };
  story.frames.push(frame.id);
  return frame;
}

export function newShape(box, shape = 'rect', props = {}) {
  return {
    type: 'shape', id: uid('shape'), shape, ...box,
    fill: '#dbe7f5', stroke: '#2c5282', strokeWidth: 1, radius: 0, opacity: 1, ...props,
  };
}

export function newImage(box, src, props = {}) {
  return {
    type: 'image', id: uid('img'), ...box,
    src, fit: 'cover', stroke: null, strokeWidth: 1, opacity: 1, ...props,
  };
}

export function findObject(doc, id) {
  for (let p = 0; p < doc.pages.length; p++) {
    const objects = doc.pages[p].objects;
    const i = objects.findIndex(o => o.id === id);
    if (i >= 0) return { page: doc.pages[p], pageIndex: p, index: i, obj: objects[i] };
  }
  return null;
}

// Remove an object. A deleted text frame leaves its story; a story with no frames left is dropped.
export function removeObject(doc, id) {
  const hit = findObject(doc, id);
  if (!hit) return;
  hit.page.objects.splice(hit.index, 1);
  if (hit.obj.type === 'text') {
    const story = doc.stories[hit.obj.storyId];
    if (story) {
      story.frames = story.frames.filter(f => f !== id);
      if (!story.frames.length) delete doc.stories[story.id];
    }
  }
}

// Make `toFrame` the next frame after `fromFrame` in fromFrame's story.
// Returns an error message, or null on success.
export function linkFrames(doc, fromFrame, toFrame) {
  if (fromFrame.id === toFrame.id) return 'A frame cannot link to itself.';
  const from = doc.stories[fromFrame.storyId];
  if (toFrame.storyId === from.id) return 'Those frames are already part of the same story.';
  const old = doc.stories[toFrame.storyId];
  let carried = '';
  if (old) {
    old.frames = old.frames.filter(id => id !== toFrame.id);
    if (!old.frames.length) {
      carried = old.text;          // keep the target's own text by appending it
      delete doc.stories[old.id];
    }
  }
  from.frames.splice(from.frames.indexOf(fromFrame.id) + 1, 0, toFrame.id);
  toFrame.storyId = from.id;
  if (carried.trim()) from.text = from.text.replace(/\s+$/, '') + '\n\n' + carried;
  return null;
}

// Break the chain after `frame`. The text stays with the first part;
// the frames after it become a new, empty story.
export function unlinkAfter(doc, frame) {
  const story = doc.stories[frame.storyId];
  const pos = story.frames.indexOf(frame.id);
  const rest = story.frames.slice(pos + 1);
  if (!rest.length) return;
  story.frames = story.frames.slice(0, pos + 1);
  const fresh = newStory(doc, '', story.style);
  fresh.frames = rest;
  for (const id of rest) {
    const hit = findObject(doc, id);
    if (hit) hit.obj.storyId = fresh.id;
  }
}

// Copy a page. Text frames on the copy get their own copies of their stories,
// keeping links between frames that are both on this page.
export function duplicatePage(doc, index) {
  const src = doc.pages[index];
  const page = newPage();
  const storyMap = new Map();   // old story id -> new story
  const idMap = new Map();      // new frame id -> old frame id
  for (const o of src.objects) {
    const copy = structuredClone(o);
    copy.id = uid(o.type);
    if (o.type === 'text') {
      let story = storyMap.get(o.storyId);
      if (!story) {
        const old = doc.stories[o.storyId];
        story = newStory(doc, old.text, old.style);
        storyMap.set(o.storyId, story);
      }
      copy.storyId = story.id;
      story.frames.push(copy.id);
      idMap.set(copy.id, o.id);
    }
    page.objects.push(copy);
  }
  for (const [oldId, story] of storyMap) {
    const order = doc.stories[oldId].frames;
    story.frames.sort((a, b) => order.indexOf(idMap.get(a)) - order.indexOf(idMap.get(b)));
  }
  doc.pages.splice(index + 1, 0, page);
  return page;
}

// Check and repair a document loaded from a file or from browser storage.
export function normalizeDocument(raw) {
  if (!raw || raw.format !== 'broadsheet' || !raw.page || !Array.isArray(raw.pages)) {
    throw new Error('This file is not a Broadsheet document.');
  }
  const doc = structuredClone(raw);
  doc.title = String(doc.title || 'Untitled');
  doc.stories = doc.stories && typeof doc.stories === 'object' ? doc.stories : {};
  const pg = doc.page;
  pg.width = Number(pg.width) > 0 ? Number(pg.width) : 612;
  pg.height = Number(pg.height) > 0 ? Number(pg.height) : 792;
  pg.margins = { top: 36, right: 36, bottom: 36, left: 36, ...(pg.margins || {}) };
  pg.foldGuides = Array.isArray(pg.foldGuides) ? pg.foldGuides.filter(Number.isFinite) : [];
  if (!doc.pages.length) doc.pages.push(newPage());

  const seen = new Set();
  for (const page of doc.pages) {
    page.id = page.id || uid('page');
    page.objects = (page.objects || []).filter(o => o && ['text', 'shape', 'image'].includes(o.type));
    for (const o of page.objects) {
      if (!o.id || seen.has(o.id)) o.id = uid(o.type);
      seen.add(o.id);
      for (const [k, d] of [['x', 0], ['y', 0], ['w', 144], ['h', 72]]) {
        o[k] = Number.isFinite(Number(o[k])) ? Number(o[k]) : d;
      }
      o.opacity = Number.isFinite(o.opacity) ? o.opacity : 1;
    }
  }
  for (const story of Object.values(doc.stories)) {
    story.text = String(story.text ?? '');
    story.style = { ...DEFAULT_TEXT_STYLE, ...(story.style || {}) };
    story.frames = (story.frames || []).filter(id => {
      const hit = findObject(doc, id);
      return hit && hit.obj.type === 'text' && hit.obj.storyId === story.id;
    });
  }
  for (const page of doc.pages) {
    for (const o of page.objects) {
      if (o.type !== 'text') continue;
      let story = doc.stories[o.storyId];
      if (!story) { story = newStory(doc, ''); o.storyId = story.id; }
      if (!story.frames.includes(o.id)) story.frames.push(o.id);
    }
  }
  for (const story of Object.values(doc.stories)) {
    if (!story.frames.length) delete doc.stories[story.id];
  }
  return doc;
}
