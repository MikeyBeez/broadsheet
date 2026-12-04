// Run with: node --test
// Tests the pure text-flow logic with a fake measurer that counts characters.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, tokensToHTML, layoutStory } from '../js/flow.js';

// A frame "holds" frame.h characters, counting one space between words.
const fakeMeasurer = {
  setup(frame) { this.cap = frame.h; },
  fits(tokens, a, b) {
    let n = 0;
    for (let i = a; i < b; i++) n += tokens[i].w.length + (i > a ? 1 : 0);
    return n <= this.cap;
  },
};

test('tokenize marks paragraph starts and keeps blank lines', () => {
  const t = tokenize('one two\n\nthree');
  assert.deepEqual(t, [
    { w: 'one', p: true }, { w: 'two', p: false },
    { w: '', p: true },
    { w: 'three', p: true },
  ]);
});

test('tokensToHTML escapes and marks continued paragraphs', () => {
  const t = tokenize('a <b> c\nnext');
  assert.equal(tokensToHTML(t, 0, t.length), '<p>a &lt;b&gt; c</p><p>next</p>');
  assert.equal(tokensToHTML(t, 1, 3), '<p class="cont">&lt;b&gt; c</p>');
});

test('text flows from one frame into the next', () => {
  const story = { text: 'aaaa bbbb cccc dddd', style: {} };
  const frames = [{ id: 'f1', h: 9 }, { id: 'f2', h: 9 }];
  const r = layoutStory(story, frames, fakeMeasurer);
  assert.equal(r.html.get('f1'), '<p>aaaa bbbb</p>');
  assert.equal(r.html.get('f2'), '<p class="cont">cccc dddd</p>');
  assert.equal(r.overflow, false);
});

test('overflow is reported when frames are too small', () => {
  const story = { text: 'aaaa bbbb cccc', style: {} };
  const r = layoutStory(story, [{ id: 'f1', h: 9 }], fakeMeasurer);
  assert.equal(r.overflow, true);
});

test('trailing blank lines are not overflow', () => {
  const story = { text: 'aaaa\n\n', style: {} };
  const r = layoutStory(story, [{ id: 'f1', h: 4 }], fakeMeasurer);
  assert.equal(r.overflow, false);
});
