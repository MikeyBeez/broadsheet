// Text flow: pour one story's text through its chain of frames.
//
// The text is split into words. For each frame we find, by binary search, the
// largest number of the remaining words that fits, then move on to the next frame.
// "Fits" is decided by a measurer. In the browser the measurer lays the words out
// in a hidden box the same size as the frame and checks whether they overflow.
// The pure functions here take the measurer as an argument, so they run in Node
// for tests too.

// Split text into word tokens. p: true marks the first word of a paragraph.
// An empty line becomes an empty paragraph, so blank lines take up space.
export function tokenize(text) {
  const tokens = [];
  for (const para of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    const words = para.split(/[ \t]+/).filter(Boolean);
    if (!words.length) tokens.push({ w: '', p: true });
    else words.forEach((w, i) => tokens.push({ w, p: i === 0 }));
  }
  return tokens;
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
function escapeHTML(s) { return s.replace(/[&<>"]/g, c => ESC[c]); }

// HTML for tokens[start, end). A paragraph that began in an earlier frame
// continues here with class "cont".
export function tokensToHTML(tokens, start, end) {
  let html = '';
  let open = false;
  for (let i = start; i < end; i++) {
    const t = tokens[i];
    if (t.p || !open) {
      if (open) html += '</p>';
      html += t.p ? '<p>' : '<p class="cont">';
      html += escapeHTML(t.w);
      open = true;
    } else {
      html += ' ' + escapeHTML(t.w);
    }
  }
  if (open) html += '</p>';
  return html;
}

// Lay a story out across its frames (in chain order).
// measurer.setup(frame, style) prepares a box; measurer.fits(tokens, a, b) says
// whether tokens[a, b) fit in it.
// Returns { html: Map(frameId -> html), overflow: boolean }.
export function layoutStory(story, frames, measurer) {
  const tokens = tokenize(story.text);
  const html = new Map();
  let pos = 0;
  for (const frame of frames) {
    const remaining = tokens.length - pos;
    let take = 0;
    if (remaining > 0) {
      measurer.setup(frame, story.style);
      if (measurer.fits(tokens, pos, tokens.length)) {
        take = remaining;
      } else {
        let lo = 0, hi = remaining;            // lo words fit, hi words do not
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (measurer.fits(tokens, pos, pos + mid)) lo = mid; else hi = mid;
        }
        take = lo;
      }
    }
    html.set(frame.id, tokensToHTML(tokens, pos, pos + take));
    pos += take;
  }
  // Leftover empty paragraphs don't count as overflow.
  const overflow = tokens.slice(pos).some(t => t.w !== '');
  return { html, overflow };
}

// Shared by the on-page text and the hidden measuring box, so both lay out identically.
export function applyTextStyle(node, style) {
  node.style.fontFamily = style.fontFamily;
  node.style.fontSize = style.fontSize + 'pt';
  node.style.color = style.color;
  node.style.fontWeight = style.bold ? '700' : '400';
  node.style.fontStyle = style.italic ? 'italic' : 'normal';
  node.style.textAlign = style.align;
  node.style.lineHeight = String(style.lineHeight);
  node.style.setProperty('--para-space', style.paraSpace + 'pt');
}

// Browser measurer. Results are cached per story until its text, style or frame sizes change.
export class Measurer {
  constructor(node) {
    this.node = node;
    this.cache = new Map();
  }

  layout(story, frames) {
    const key = JSON.stringify([story.text, story.style, frames.map(f => [f.id, f.w, f.h, f.padding])]);
    const hit = this.cache.get(story.id);
    if (hit && hit.key === key) return hit.result;
    const result = layoutStory(story, frames, this);
    this.cache.set(story.id, { key, result });
    return result;
  }

  setup(frame, style) {
    const pad = frame.padding || 0;
    applyTextStyle(this.node, style);
    this.node.style.width = Math.max(1, frame.w - 2 * pad) + 'pt';
    this.node.style.height = Math.max(1, frame.h - 2 * pad) + 'pt';
  }

  fits(tokens, start, end) {
    this.node.innerHTML = tokensToHTML(tokens, start, end);
    return this.node.scrollHeight <= this.node.clientHeight + 1;
  }
}
