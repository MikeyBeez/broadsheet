// Files in and out: save/open JSON, autosave to browser storage, image import.

const AUTOSAVE_KEY = 'broadsheet.autosave.v1';
const MAX_IMAGE_PX = 2400;   // bigger photos are scaled down so documents stay a sensible size

export function fileName(title) {
  const base = String(title || 'Untitled').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
  return (base || 'Untitled') + '.broadsheet.json';
}

export function saveFile(doc) {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(doc.title);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function readText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

function readDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be read as a picture.'));
    img.src = src;
  });
}

// Returns { src, width, height } with the picture embedded as a data URL.
export async function prepareImage(file) {
  let src = await readDataURL(file);
  let img = await loadImage(src);
  let { naturalWidth: w, naturalHeight: h } = img;
  const scale = MAX_IMAGE_PX / Math.max(w, h);
  if (scale < 1 && !/svg/.test(file.type)) {
    w = Math.round(w * scale);
    h = Math.round(h * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    src = file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  }
  return { src, width: w, height: h };
}

// Returns null on success, or a message to show.
export function autosave(doc) {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(doc));
    return null;
  } catch {
    return 'Autosave is off for this document: it is too big for browser storage. Use Save to keep your work.';
  }
}

export function loadAutosave() {
  try {
    const s = localStorage.getItem(AUTOSAVE_KEY);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
