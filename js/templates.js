// Starter documents. Each build() returns a fresh document.

import { newDocument, newPage, newTextFrame, newShape, linkFrames, FONTS } from './model.js';

const SERIF = FONTS[0][0];
const SANS = FONTS[3][0];
const DISPLAY = FONTS[7][0];

function text(doc, page, box, str, style = {}, frame = {}) {
  const f = newTextFrame(doc, box, str, style);
  Object.assign(f, frame);
  page.objects.push(f);
  return f;
}

function shape(page, box, kind, props = {}) {
  const s = newShape(box, kind, props);
  page.objects.push(s);
  return s;
}

function chain(doc, frames) {
  for (let i = 1; i < frames.length; i++) linkFrames(doc, frames[i - 1], frames[i]);
}

// ---------- flyer ----------

function flyer() {
  const doc = newDocument({ title: 'Book swap flyer' });
  const p = doc.pages[0];
  shape(p, { x: 0, y: 0, w: 612, h: 236 }, 'rect', { fill: '#1f3a5f', stroke: null });
  // Tall enough for two lines, in case Impact is missing and a wider font stands in.
  text(doc, p, { x: 36, y: 40, w: 540, h: 126 }, 'Saturday Book Swap',
    { fontFamily: DISPLAY, fontSize: 54, color: '#ffffff', align: 'center', lineHeight: 1.05 });
  text(doc, p, { x: 36, y: 176, w: 540, h: 40 }, 'Bring a book. Take a book. Meet your neighbors.',
    { fontFamily: SANS, fontSize: 19, color: '#f2d98d', align: 'center' });
  shape(p, { x: 444, y: 262, w: 132, h: 132 }, 'ellipse', { fill: '#e4572e', stroke: null });
  text(doc, p, { x: 444, y: 304, w: 132, h: 50 }, 'FREE',
    { fontFamily: DISPLAY, fontSize: 34, color: '#ffffff', align: 'center', lineHeight: 1.1 });
  text(doc, p, { x: 36, y: 268, w: 390, h: 380 },
    'When: Saturday, 10 am to 2 pm\n' +
    'Where: The community center on Main Street\n' +
    'Bring any books you are done with: novels, cookbooks, mysteries, history, picture books for the kids. ' +
    'Set them on the tables and take home anything that catches your eye. You do not have to bring a book to take one.\n' +
    'Coffee and lemonade are on us. Books left at the end of the day go to the library sale.',
    { fontFamily: SERIF, fontSize: 16, lineHeight: 1.4, paraSpace: 14 });
  shape(p, { x: 36, y: 690, w: 540, h: 12 }, 'line', { fill: null, stroke: '#1f3a5f', strokeWidth: 2 });
  text(doc, p, { x: 36, y: 710, w: 540, h: 40 }, 'Questions? Ask at the front desk of the public library.',
    { fontFamily: SANS, fontSize: 13, color: '#444444', align: 'center' });
  return doc;
}

// ---------- trifold brochure ----------

const GARDEN_ARTICLE = [
  'You do not need a big yard or a green thumb to start. A sunny windowsill, a bucket with holes in the bottom, and a packet of seeds are enough for your first season.',
  'Start with plants that forgive mistakes. Lettuce, radishes and bush beans grow fast, so you see results in weeks instead of months. Basil and mint will grow almost anywhere, and you can pick them every day.',
  'Water in the morning, not at night. Wet leaves that sit in the dark invite mildew. Push a finger into the soil up to the first knuckle. If it feels dry, water. If it feels damp, wait a day.',
  'Plant at the right time. Every seed packet gives a planting date for your area, usually counted from the last spring frost. Planting too early is the most common mistake we see: cold, wet soil rots a seed before it ever sprouts.',
  'Feed the soil, not the plant. A few handfuls of compost each spring do more good than any bottle from the store. Our club shares a compost pile behind the library, and members can take what they need.',
  'Keep a notebook. Write down what you planted, where, and when. Note what thrived and what struggled. In a year you will have a record that is worth more than any gardening book, because it is about your own patch of ground.',
  'Pull weeds while they are small, and do it the day after a rain, when the ground is soft. They come out roots and all. Five minutes a day beats a whole Saturday in July.',
  'Most of all, ask questions. Every member of the club has killed more plants than they can count. That is how we learned. Come to a meeting, bring a sick leaf in a bag, and someone will know what is wrong.',
].join('\n');

function trifold() {
  const doc = newDocument({ title: 'Garden club brochure', orientation: 'landscape', margin: 27 });
  doc.page.foldGuides = [264, 528];
  const out = doc.pages[0];
  const inside = newPage();
  doc.pages.push(inside);
  const panel = i => 264 * i + 27;
  const W = 210;

  // Outside, left: the flap you see when you first open it.
  text(doc, out, { x: panel(0), y: 40, w: W, h: 40 }, 'What we do',
    { fontFamily: SERIF, fontSize: 22, bold: true, color: '#2f6f5e' });
  text(doc, out, { x: panel(0), y: 88, w: W, h: 470 },
    'Monthly garden walks through members’ yards, from tiny balconies to half-acre plots.\n' +
    'A seed library: borrow seeds in spring, bring some back in fall.\n' +
    'Free soil testing at our April meeting.\n' +
    'Work days at the public flower beds on Main Street.\n' +
    'A plant swap every May and September.',
    { fontFamily: SERIF, fontSize: 12, lineHeight: 1.4, paraSpace: 10 });

  // Outside, middle: the back cover.
  text(doc, out, { x: panel(1), y: 330, w: W, h: 230 },
    'Riverside Garden Club\n' +
    'Meetings: first Tuesday of each month, 7 pm, at the Riverside Library.\n' +
    'Dues: $10 a year. Seeds and advice are free.\n' +
    'Everyone is welcome, whatever you grow.',
    { fontFamily: SANS, fontSize: 11, lineHeight: 1.4, align: 'center', color: '#333333', paraSpace: 12 });

  // Outside, right: the front cover.
  shape(out, { x: 528, y: 0, w: 264, h: 612 }, 'rect', { fill: '#2f6f5e', stroke: null });
  shape(out, { x: 594, y: 150, w: 132, h: 132 }, 'ellipse', { fill: '#a8d5ba', stroke: null });
  text(doc, out, { x: panel(2), y: 320, w: W, h: 120 }, 'Riverside Garden Club',
    { fontFamily: SERIF, fontSize: 32, bold: true, color: '#ffffff', align: 'center', lineHeight: 1.1 });
  text(doc, out, { x: panel(2), y: 450, w: W, h: 40 }, 'Grow something with us',
    { fontFamily: SANS, fontSize: 15, color: '#e8f3ec', align: 'center' });

  // Inside: one story flowing through all three panels.
  text(doc, inside, { x: panel(0), y: 36, w: W, h: 60 }, 'Welcome, new gardeners',
    { fontFamily: SERIF, fontSize: 22, bold: true, color: '#2f6f5e', lineHeight: 1.1 });
  const body = { fontFamily: SERIF, fontSize: 12, lineHeight: 1.45, paraSpace: 8 };
  chain(doc, [
    text(doc, inside, { x: panel(0), y: 104, w: W, h: 476 }, GARDEN_ARTICLE, body),
    text(doc, inside, { x: panel(1), y: 36, w: W, h: 544 }, '', body),
  ]);
  text(doc, inside, { x: panel(2), y: 36, w: W, h: 544 },
    'Our year\n' +
    'March: the seed library opens\n' +
    'April: soil testing night\n' +
    'May: spring plant swap\n' +
    'June to August: garden walks on the third Saturday\n' +
    'September: fall plant swap\n' +
    'October: bulb planting at the Main Street beds\n' +
    'November: potluck supper and seed saving',
    { fontFamily: SANS, fontSize: 12, lineHeight: 1.4, paraSpace: 14, color: '#1f4a3f' },
    { fill: '#e8f3ec', padding: 16 });
  return doc;
}

// ---------- newsletter ----------

const NEWS_ARTICLE = [
  'Forty young trees now line the creek behind Maple Street, thanks to the thirty-two neighbors who showed up last Saturday with shovels, gloves and more donuts than anyone could eat.',
  'The planting was the idea of Ruth Okafor, who has walked the creek path every morning for eleven years. "The bank kept washing away a little more each spring," she said. "I read that tree roots hold soil in place, and I thought, well, we have plenty of people and plenty of shovels."',
  'Ruth called the county extension office, which helped her choose trees that like wet feet: river birch, swamp white oak, sycamore and red maple. The county also paid for half of the saplings. The rest came from a bake sale in March that raised a little over six hundred dollars.',
  'Work started at eight in the morning. Volunteers split into teams of three, one person to dig, one to set the tree straight, and one to fill and water. By noon every tree was in the ground, staked and wrapped against deer.',
  'The youngest helper was six-year-old Theo Martin, who was in charge of the watering can and took the job very seriously. The oldest was Walter Pruitt, eighty-four, who planted two oaks himself and supervised the rest. "I won’t see these get big," he said, "but somebody will. That’s the point."',
  'The trees will need care for the next two summers. Young trees need about ten gallons of water a week when it does not rain, and the stakes have to come off after a year so the trunks grow strong. Ruth has set up a sign-up sheet at the corner store for anyone willing to take a week of watering.',
  'There are also plans for a second planting in the fall, farther down the creek toward the bridge. If you want to help, or if you have a truck that can haul mulch, please call the number on the back page.',
  'In the meantime, take a walk down the path and say hello to the new neighbors. They are small now, but in twenty years they will shade the whole path.',
].join('\n');

function newsletter() {
  const doc = newDocument({ title: 'Neighborhood newsletter' });
  const p1 = doc.pages[0];
  const p2 = newPage();
  doc.pages.push(p2);

  shape(p1, { x: 36, y: 36, w: 540, h: 84 }, 'rect', { fill: '#7a1f1f', stroke: null });
  text(doc, p1, { x: 48, y: 50, w: 516, h: 58 }, 'The Maple Street Gazette',
    { fontFamily: SERIF, fontSize: 38, bold: true, color: '#ffffff', align: 'center', lineHeight: 1.1 });
  text(doc, p1, { x: 36, y: 126, w: 540, h: 22 }, 'Volume 1 · Issue 3 · Spring',
    { fontFamily: SANS, fontSize: 10, color: '#555555', align: 'center' });
  shape(p1, { x: 36, y: 146, w: 540, h: 8 }, 'line', { fill: null, stroke: '#7a1f1f', strokeWidth: 1.5 });
  text(doc, p1, { x: 36, y: 162, w: 540, h: 40 }, 'Neighbors plant forty trees along the creek',
    { fontFamily: SERIF, fontSize: 24, bold: true, lineHeight: 1.15 });

  const body = { fontFamily: SERIF, fontSize: 11, lineHeight: 1.4, paraSpace: 6, align: 'justify' };
  const c1 = text(doc, p1, { x: 36, y: 212, w: 258, h: 310 }, NEWS_ARTICLE, body);
  const c2 = text(doc, p1, { x: 318, y: 212, w: 258, h: 310 }, '', body);

  shape(p1, { x: 36, y: 538, w: 540, h: 176 }, 'rect', { fill: '#efe9df', stroke: '#c9bfae', strokeWidth: 1 });
  text(doc, p1, { x: 60, y: 604, w: 492, h: 44 },
    'Your photo here: click Picture in the toolbar, then drag it into place.',
    { fontFamily: SANS, fontSize: 12, color: '#7a6f5d', align: 'center', italic: true });
  text(doc, p1, { x: 36, y: 720, w: 540, h: 30 },
    'Volunteers set the last sycamore in place just before noon.',
    { fontFamily: SANS, fontSize: 10, italic: true, color: '#444444' });

  const c3 = text(doc, p2, { x: 36, y: 36, w: 330, h: 714 }, '', { ...body, align: 'left' });
  chain(doc, [c1, c2, c3]);

  text(doc, p2, { x: 390, y: 36, w: 186, h: 300 },
    'Coming up\n\n' +
    'Creek walk, first Sunday, 9 am. Meet at the bridge.\n\n' +
    'Watering sign-up at the corner store, all summer.\n\n' +
    'Fall planting planning meeting, September 12, 7 pm.',
    { fontFamily: SANS, fontSize: 11, lineHeight: 1.4 },
    { fill: '#f3eee4', padding: 12, stroke: '#c9bfae', strokeWidth: 1 });
  return doc;
}

export const TEMPLATES = {
  flyer: { name: 'Flyer', build: flyer },
  trifold: { name: 'Trifold brochure', build: trifold },
  newsletter: { name: 'Newsletter', build: newsletter },
};
