// Draw a document into the page area. The whole canvas is rebuilt on each render;
// text layout is cached in the Measurer, so this stays fast.

import { findObject } from './model.js';
import { applyTextStyle } from './flow.js';

export const PX_PER_PT = 4 / 3;   // CSS: 1pt = 1.333px at 100% zoom
const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

function place(node, box) {
  node.style.left = box.x + 'pt';
  node.style.top = box.y + 'pt';
  node.style.width = box.w + 'pt';
  node.style.height = box.h + 'pt';
}

export function layoutAll(doc, measurer) {
  const out = {};
  for (const story of Object.values(doc.stories)) {
    const frames = story.frames.map(id => findObject(doc, id)?.obj).filter(Boolean);
    out[story.id] = measurer.layout(story, frames);
  }
  return out;
}

// view: { zoom, showGuides, currentPage, selectedStoryId }
export function renderDocument(root, doc, view, measurer) {
  const layouts = layoutAll(doc, measurer);
  const { width: W, height: H, margins: m } = doc.page;
  const frag = document.createDocumentFragment();

  doc.pages.forEach((page, pi) => {
    const block = el('div', 'page-block');
    const label = el('div', 'page-label');
    label.textContent = `Page ${pi + 1}`;
    const wrap = el('div', 'page-wrap');
    wrap.style.width = W * PX_PER_PT * view.zoom + 'px';
    wrap.style.height = H * PX_PER_PT * view.zoom + 'px';

    const pg = el('div', 'page');
    if (pi === view.currentPage) pg.classList.add('current');
    pg.dataset.pageIndex = pi;
    pg.style.width = W + 'pt';
    pg.style.height = H + 'pt';
    pg.style.transform = `scale(${view.zoom})`;

    for (const obj of page.objects) pg.append(renderObject(obj, doc, layouts, view));

    if (view.showGuides) {
      const g = el('div', 'guide margin-guide');
      place(g, { x: m.left, y: m.top, w: W - m.left - m.right, h: H - m.top - m.bottom });
      pg.append(g);
      for (const x of doc.page.foldGuides || []) {
        const f = el('div', 'guide fold-guide');
        f.style.left = x + 'pt';
        pg.append(f);
      }
    }
    wrap.append(pg);
    block.append(label, wrap);
    frag.append(block);
  });

  root.replaceChildren(frag);
  return layouts;
}

function border(node, o) {
  if (o.stroke && o.strokeWidth > 0) {
    const b = el('div', 'frame-border');
    b.style.boxShadow = `inset 0 0 0 ${o.strokeWidth}pt ${o.stroke}`;
    node.append(b);
  }
}

function renderObject(o, doc, layouts, view) {
  const d = el('div', `obj obj-${o.type}`);
  d.dataset.id = o.id;
  place(d, o);
  d.style.opacity = String(o.opacity ?? 1);

  if (o.type === 'text') {
    const story = doc.stories[o.storyId];
    const lay = layouts[o.storyId];
    if (o.fill) d.style.background = o.fill;
    const inner = el('div', 'story');
    applyTextStyle(inner, story.style);
    const p = o.padding || 0;
    Object.assign(inner.style, { left: p + 'pt', top: p + 'pt', right: p + 'pt', bottom: p + 'pt' });
    inner.innerHTML = lay?.html.get(o.id) ?? '';
    d.append(inner);
    border(d, o);
    const idx = story.frames.indexOf(o.id);
    if (!story.text.trim()) d.classList.add('empty');
    if (lay?.overflow && idx === story.frames.length - 1) {
      const ov = el('div', 'overflow-mark');
      ov.textContent = '+';
      ov.title = 'More text than fits. Make the frame bigger or link another frame.';
      d.append(ov);
    }
    if (story.frames.length > 1 && view.selectedStoryId === story.id) {
      const badge = el('div', 'chain-badge');
      badge.textContent = String(idx + 1);
      d.append(badge);
    }
  } else if (o.type === 'image') {
    const img = el('img');
    img.src = o.src;
    img.alt = '';
    img.draggable = false;
    img.style.objectFit = o.fit === 'contain' ? 'contain' : 'cover';
    d.append(img);
    border(d, o);
  } else if (o.type === 'shape') {
    d.append(shapeSVG(o));
  }
  return d;
}

function shapeSVG(o) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${o.w} ${o.h}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const sw = o.stroke ? Number(o.strokeWidth) || 0 : 0;
  let node;
  if (o.shape === 'ellipse') {
    node = document.createElementNS(SVG_NS, 'ellipse');
    node.setAttribute('cx', o.w / 2);
    node.setAttribute('cy', o.h / 2);
    node.setAttribute('rx', Math.max(0, o.w / 2 - sw / 2));
    node.setAttribute('ry', Math.max(0, o.h / 2 - sw / 2));
  } else if (o.shape === 'line') {
    node = document.createElementNS(SVG_NS, 'line');
    const across = o.w >= o.h;   // a rule runs along the long side of its box
    node.setAttribute('x1', across ? 0 : o.w / 2);
    node.setAttribute('y1', across ? o.h / 2 : 0);
    node.setAttribute('x2', across ? o.w : o.w / 2);
    node.setAttribute('y2', across ? o.h / 2 : o.h);
    node.setAttribute('stroke', o.stroke || o.fill || '#000');
    node.setAttribute('stroke-width', Math.max(0.25, Number(o.strokeWidth) || 1));
    svg.append(node);
    return svg;
  } else {
    node = document.createElementNS(SVG_NS, 'rect');
    node.setAttribute('x', sw / 2);
    node.setAttribute('y', sw / 2);
    node.setAttribute('width', Math.max(0, o.w - sw));
    node.setAttribute('height', Math.max(0, o.h - sw));
    node.setAttribute('rx', Math.max(0, Number(o.radius) || 0));
  }
  node.setAttribute('fill', o.fill || 'none');
  node.setAttribute('stroke', o.stroke || 'none');
  node.setAttribute('stroke-width', sw);
  svg.append(node);
  return svg;
}
