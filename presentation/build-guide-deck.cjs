// DoorFare guide deck (7 slides). Build tool only, not a repository dependency: pptxgenjs 4.0.1
// (MIT) installed in a scratch folder; run with NODE_PATH pointing at that node_modules and
// PPTX_SKILL at the slide skill (for apply_theme). See docs/skills-log.md. Every number on a slide is from the repository at commit c75c9c5.
const path = require('path');
const pptxgen = require('pptxgenjs');
const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'presentation', 'DoorFare-Guide-Review.pptx');
const img = f => path.join(ROOT, 'docs', 'evidence', 'ui', f);

const THEME = { name: 'DoorFare Dusk', headFontFace: 'Cambria', bodyFontFace: 'Calibri',
  colors: { dk1: 'F4EFE8', lt1: '12122B', dk2: 'A9A6C3', lt2: '1E1D3F', accent1: 'FF7A50', accent2: 'FFC38A',
    accent3: '6FD3A6', accent4: '9C7BFF', accent5: 'E86A6A', accent6: '5B5A7A', hlink: 'FFC38A', folHlink: 'A9A6C3' } };
// Hex copies for options that need raw hex.
const H = { bg: '12122B', card: '1E1D3F', card2: '262550', ember: 'FF7A50', dawn: 'FFC38A', ink: 'F4EFE8', mute: 'A9A6C3',
  ok: '6FD3A6', violet: '9C7BFF', bad: 'E86A6A', line: '3A3966' };

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5
pres.title = 'DoorFare: door-to-door overnight trips';
pres.author = 'Rithwik';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const FOOT = 'DoorFare · Hyderabad → Bengaluru · Private schedule replay · boarding unverified';
pres.defineSlideMaster({ title: 'DF_TITLE', background: { color: H.bg },
  objects: [{ placeholder: { options: { name: 'title', type: 'title', x: 0.8, y: 2.2, w: 7.2, h: 1.4,
    fontFace: THEME.headFontFace, fontSize: 66, color: H.ink, valign: 'bottom', align: 'left', margin: 0 }, text: '' } }] });
pres.defineSlideMaster({ title: 'DF_CONTENT', background: { color: H.bg },
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.7, y: 0.45, w: 11.9, h: 0.9,
      fontFace: THEME.headFontFace, fontSize: 34, color: H.ink, valign: 'top', align: 'left', margin: 0 }, text: '' } },
    { text: { text: FOOT, options: { x: 0.7, y: 7.0, w: 9.5, h: 0.3, fontSize: 10, color: H.mute, fontFace: 'Calibri', margin: 0 } } }
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: H.mute, fontFace: 'Calibri', align: 'right' } });

const T = (slide, text, opts) => slide.addText(text, { isTextBox: true, fontFace: 'Calibri', color: H.ink, margin: 0, ...opts });
const card = (slide, x, y, w, h, name, fill = H.card) => slide.addShape(pres.shapes.ROUNDED_RECTANGLE,
  { x, y, w, h, rectRadius: 0.18, fill: { color: fill }, line: { color: H.line, width: 0.75 }, objectName: name });
const dot = (slide, x, y, d, color, label, name) => {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color }, line: { color, width: 0 }, objectName: name });
  if (label) T(slide, label, { x, y, w: d, h: d, align: 'center', valign: 'middle', fontSize: 16, bold: true, color: H.bg });
};
const picture = (slide, file, x, y, w, h, name) => {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x - 0.06, y: y - 0.06, w: w + 0.12, h: h + 0.12, rectRadius: 0.12,
    fill: { color: H.card2 }, line: { color: H.line, width: 0.75 }, objectName: name + ' frame' });
  slide.addImage({ path: img(file), x, y, w, h, objectName: name, altText: name });
};

// ───────── 1. Title
pres.addSection({ title: 'Opening' });
{
  const s = pres.addSlide({ masterName: 'DF_TITLE', sectionTitle: 'Opening' });
  s.addText('DoorFare', { placeholder: 'title' });
  T(s, [{ text: 'Overnight bus? ', options: { color: H.ink } }, { text: 'We’ll plan the rest.', options: { color: H.dawn, italic: true } }],
    { x: 0.8, y: 3.7, w: 8.5, h: 0.7, fontSize: 30, fontFace: 'Cambria', objectName: 'Tagline' });
  T(s, 'Door-to-door planning for Hyderabad → Bengaluru overnight trips, around the bus you already booked.',
    { x: 0.8, y: 4.45, w: 7.6, h: 0.8, fontSize: 16, color: H.mute, objectName: 'Subtitle' });
  // Dusk-to-dawn arc: the site's motif.
  s.addShape(pres.shapes.ARC, { x: 8.6, y: 1.6, w: 4.0, h: 4.0, angleRange: [200, 340], line: { color: H.violet, width: 3 }, objectName: 'Night arc' });
  dot(s, 8.58, 2.78, 0.28, H.ember, null, 'Dusk point');
  dot(s, 12.34, 2.78, 0.28, H.dawn, null, 'Dawn point');
  dot(s, 10.47, 1.47, 0.26, H.dawn, null, 'Moon');
  T(s, 'Hyderabad · dusk', { x: 7.9, y: 3.2, w: 1.7, h: 0.3, fontSize: 12, color: H.mute, align: 'center' });
  T(s, 'Bengaluru · dawn', { x: 11.25, y: 3.2, w: 1.7, h: 0.3, fontSize: 12, color: H.mute, align: 'right' });
  T(s, [
    { text: 'Rithwik · B.Tech CSE · VNR VJIET, Hyderabad', options: { breakLine: true } },
    { text: 'Roll number: TO FILL   ·   Guide: TO FILL   ·   Academic year: TO FILL   ·   Date: TO FILL', options: { color: H.mute } }
  ], { x: 0.8, y: 6.15, w: 11.5, h: 0.7, fontSize: 14, objectName: 'Presenter details' });
  s.addNotes('One line: DoorFare plans the two ends of an overnight bus trip, the part booking apps leave to guesswork. Fill the TO FILL fields before presenting.');
}

// ───────── 2. Problem
pres.addSection({ title: 'Problem' });
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Problem' });
  s.addText('Booking apps cover the middle, not the two ends', { placeholder: 'title' });
  const cols = [
    { n: '1', head: 'Home → boarding point', color: H.ember, body: 'Metro or city bus across Hyderabad. You must be there before the reporting time, so leaving too late breaks the whole night.' },
    { n: '2', head: 'The overnight bus', color: H.violet, body: 'Booked already. Its times are fixed, so a planner must never move it, only plan around it.' },
    { n: '3', head: 'Drop-off → your door', color: H.dawn, body: 'Around 5 am in Bengaluru. Which city bus, from which stop, and what if the overnight bus is late?' }
  ];
  cols.forEach((c, i) => {
    const x = 0.7 + i * 4.05;
    card(s, x, 1.75, 3.75, 3.2, 'Card ' + c.head);
    dot(s, x + 0.35, 2.1, 0.55, c.color, c.n, 'Step ' + c.n);
    T(s, c.head, { x: x + 0.35, y: 2.85, w: 3.1, h: 0.5, fontSize: 20, bold: true, fontFace: 'Cambria' });
    T(s, c.body, { x: x + 0.35, y: 3.4, w: 3.1, h: 1.8, fontSize: 15, color: H.mute, valign: 'top' });
  });
  T(s, [{ text: 'DoorFare’s job: ', options: { bold: true, color: H.dawn } },
    { text: 'plan parts 1 and 3 from real timetables, and keep part 2 exactly as booked.' }],
    { x: 0.7, y: 5.4, w: 11.9, h: 0.5, fontSize: 18, objectName: 'Takeaway' });
  s.addNotes('Walk through one real night: Panjagutta to the MGBS bus station by metro, bus 8207 overnight, then a 5 am city bus at Kempegowda to the destination.');
}

// ───────── 3. What it does
pres.addSection({ title: 'Product' });
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Product' });
  s.addText('Enter your booked bus; get the whole night', { placeholder: 'title' });
  const points = [
    ['Leave-home time', 'Planned backwards from the reporting time, on the real metro and city-bus timetables.'],
    ['The booked bus, untouched', 'Shown as you entered it and marked “kept fixed”.'],
    ['The 5 am last mile', 'The next city buses from the drop-off to your door, with stops and arrival.'],
    ['Honest fare', 'Known parts summed in integer paise; anything unpriced says so instead of becoming zero.']
  ];
  points.forEach(([h, b], i) => {
    const y = 1.6 + i * 1.22;
    dot(s, 0.7, y + 0.05, 0.32, i === 1 ? H.violet : H.ember, null, 'Bullet ' + (i + 1));
    T(s, h, { x: 1.2, y, w: 4.6, h: 0.4, fontSize: 18, bold: true });
    T(s, b, { x: 1.2, y: y + 0.42, w: 4.6, h: 0.7, fontSize: 14, color: H.mute, valign: 'top' });
  });
  // Results screenshot: 1202 x 605 px.
  picture(s, 'site-results.jpg', 6.2, 1.65, 6.4, 6.4 * 605 / 1202, 'Website results screenshot');
  T(s, 'Real output: Panjagutta → Muneshwara Devasthana. Leave 16:39, at the door 05:20, ₹1010 + unpriced.',
    { x: 6.2, y: 5.15, w: 6.4, h: 0.5, fontSize: 12, color: H.mute });
  s.addNotes('Demo: open the website, keep the defaults, press Plan my night. Point at Leave home by 16:39 and At the door 05:20. The BMTC part has no published fare, so the total is a subtotal.');
}

// ───────── 4. How it works
pres.addSection({ title: 'Design' });
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Design' });
  s.addText('Deterministic code computes; the model only interprets', { placeholder: 'title' });
  const box = (x, y, w, h, head, sub, color, name) => {
    card(s, x, y, w, h, name);
    s.addShape(pres.shapes.OVAL, { x: x + 0.25, y: y + 0.3, w: 0.18, h: 0.18, fill: { color }, line: { color, width: 0 } });
    T(s, head, { x: x + 0.55, y: y + 0.18, w: w - 0.7, h: 0.42, fontSize: 16, bold: true });
    T(s, sub, { x: x + 0.25, y: y + 0.62, w: w - 0.45, h: h - 0.7, fontSize: 12.5, color: H.mute, valign: 'top' });
  };
  const arrow = (x, y, w, h) => s.addShape(pres.shapes.LINE, { x, y, w, h, line: { color: H.mute, width: 1.25, endArrowType: 'triangle' } });
  box(0.7, 1.6, 3.75, 1.35, 'Website', 'React · plans, re-plans, asks. Never computes a time it shows.', H.dawn, 'Web box');
  arrow(4.47, 2.27, 0.26, 0);
  box(4.75, 1.6, 3.75, 1.35, 'API', 'Node HTTP · sessions, memory, commit-before-acknowledge.', H.dawn, 'API box');
  arrow(8.52, 2.27, 0.26, 0);
  box(8.8, 1.6, 3.75, 1.35, 'Orchestrator', 'Optional model picks an intent from a fixed list; replies use checked values only.', H.violet, 'Orchestrator box');
  arrow(10.67, 3.0, 0, 0.5);
  const row = [['Timetable search', 'RAPTOR over 3 public GTFS feeds'], ['Reality checker', 'Transfers, delays, recovery, progress'], ['Storage', 'SQLite command log, exact replay']];
  row.forEach(([h, b], i) => box(0.7 + i * 4.05, 3.55, 3.75, 1.2, h, b, H.ember, h + ' box'));
  arrow(6.65, 4.8, 0, 0.4);
  box(0.7, 5.25, 11.85, 1.05, 'Core · pure TypeScript, no dependencies', 'Service-day seconds past 24:00, money in integer paise, locks, atomic replacements.', H.ok, 'Core box');
  T(s, [{ text: 'Golden rule: ', options: { bold: true, color: H.dawn } }, { text: 'no model ever produces a time, fare or transfer gap that a traveller sees.' }],
    { x: 0.7, y: 6.45, w: 11.9, h: 0.4, fontSize: 15, objectName: 'Golden rule' });
  s.addNotes('Neuro-symbolic split: the model understands words, deterministic code does every number. Dependencies point downward only and a test enforces it.');
}

// ───────── 5. When the bus is late
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Design' });
  s.addText('Late bus: re-plan the last mile, never the booking', { placeholder: 'title' });
  const steps = [
    ['Report the delay', 'Pick “20 min late”, or tell DoorFare “I finished the overnight bus at 04:57”.'],
    ['Ranked options, nothing written', 'The next three city buses that still work, each previewed by core with zero writes.'],
    ['You confirm one', 'Walk, city bus and final walk change together in one atomic step.'],
    ['Booking stays exact', 'The booked bus is byte-for-byte unchanged; a booked city bus is flagged at risk, never moved.']
  ];
  steps.forEach(([h, b], i) => {
    const y = 1.6 + i * 1.22;
    dot(s, 0.7, y, 0.45, i === 3 ? H.ok : H.ember, String(i + 1), 'Step ' + (i + 1));
    T(s, h, { x: 1.35, y: y - 0.02, w: 4.7, h: 0.4, fontSize: 18, bold: true });
    T(s, b, { x: 1.35, y: y + 0.4, w: 4.7, h: 0.75, fontSize: 14, color: H.mute, valign: 'top' });
  });
  // Re-plan screenshot: 842 x 640 px.
  const w = 5.9, h = w * 640 / 842;
  picture(s, 'site-replan.jpg', 6.7, 1.6, w, h, 'Re-plan panel screenshot');
  s.addNotes('Demo on Sample night: save the trip, choose 10 min late, switch to the 05:05 bus, then report finishing the overnight bus at 04:57. The 05:05 is now missed, so it offers 05:15. Restart the server: the session comes back exactly.');
}

// ───────── 6. Evidence
pres.addSection({ title: 'Evidence' });
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Evidence' });
  s.addText('Checked, not claimed', { placeholder: 'title' });
  const stats = [['383', 'automated tests passing, offline, no network'], ['3', 'public timetable feeds: Hyderabad metro, Hyderabad buses, Bengaluru buses'], ['30', 'design decisions written down, each with its assumptions']];
  stats.forEach(([n, l], i) => {
    const x = 0.7 + i * 4.05;
    card(s, x, 1.55, 3.75, 2.0, 'Stat ' + n);
    T(s, n, { x: x + 0.35, y: 1.7, w: 3.0, h: 1.0, fontSize: 60, fontFace: 'Cambria', color: i === 0 ? H.dawn : H.ink });
    T(s, l, { x: x + 0.35, y: 2.7, w: 3.1, h: 0.75, fontSize: 13, color: H.mute, valign: 'top' });
  });
  const rows = [
    [{ text: 'Working now', options: { bold: true, color: H.ok } }, { text: 'Door-to-door plan on real timetables · late-bus re-plan · sessions survive a restart · remembers buffers and walking pace · last plan opens offline' }],
    [{ text: 'Assumed values', options: { bold: true, color: H.dawn } }, { text: '120 s to change buses · 1.2 m/s walking · 30 min early at boarding · 10 min to get off the bus (all labelled in the app)' }],
    [{ text: 'Not done', options: { bold: true, color: H.bad } }, { text: 'Not deployed · no live bus positions · Bengaluru bus fares unknown · GPS tracking waits for approval' }]
  ];
  s.addTable(rows.map(r => r.map(c => ({ ...c, options: { ...c.options, fontFace: 'Calibri', fontSize: 14, color: c.options?.color ?? H.ink, valign: 'middle' } }))),
    { x: 0.7, y: 3.85, w: 11.9, colW: [2.2, 9.7], rowH: [0.85, 0.85, 0.85], fill: { color: H.card }, border: { type: 'solid', pt: 0.75, color: H.line }, margin: [0.08, 0.15, 0.08, 0.15], objectName: 'Status table' });
  s.addNotes('Every figure here comes from the repository: npm test output, timetables/NOTICE.md and docs/decisions. Nothing is claimed live: no seats, bookings or tracking.');
}

// ───────── 7. Next
pres.addSection({ title: 'Close' });
{
  const s = pres.addSlide({ masterName: 'DF_CONTENT', sectionTitle: 'Close' });
  s.addText('What is left, and what I need from you', { placeholder: 'title' });
  card(s, 0.7, 1.6, 5.8, 3.6, 'Next steps card');
  T(s, 'Next steps', { x: 1.05, y: 1.85, w: 5.1, h: 0.5, fontSize: 22, bold: true, fontFace: 'Cambria' });
  T(s, [
    { text: 'Deploy the website (Render, from the repository)', options: { bullet: true, breakLine: true } },
    { text: 'Check the offline reopen on a real phone', options: { bullet: true, breakLine: true } },
    { text: 'Try the optional language model and Hindsight memory locally', options: { bullet: true, breakLine: true } },
    { text: 'Decide on GPS tracking (decision 0015)', options: { bullet: true } }
  ], { x: 1.05, y: 2.45, w: 5.2, h: 2.6, fontSize: 17, color: H.ink, paraSpaceAfter: 10, valign: 'top' });
  card(s, 6.85, 1.6, 5.75, 3.6, 'Asks card', H.card2);
  T(s, 'From the guide', { x: 7.2, y: 1.85, w: 5.1, h: 0.5, fontSize: 22, bold: true, fontFace: 'Cambria', color: H.dawn });
  T(s, [
    { text: 'Approve the title and scope: one corridor, door to door', options: { bullet: true, breakLine: true } },
    { text: 'Confirm the assumed values are acceptable for a minor project', options: { bullet: true, breakLine: true } },
    { text: 'Agree the review date and what the final demo must show', options: { bullet: true } }
  ], { x: 7.2, y: 2.45, w: 5.1, h: 2.6, fontSize: 17, color: H.ink, paraSpaceAfter: 10, valign: 'top' });
  T(s, [{ text: 'Repository: ', options: { bold: true, color: H.dawn } }, { text: 'github.com/Rithwik007/DoorFare · the test count is reproducible with npm.cmd --offline test.' }],
    { x: 0.7, y: 5.6, w: 11.9, h: 0.5, fontSize: 15, objectName: 'Repository line' });
  s.addNotes('Close on the asks. If time allows, show restart: stop the server, start it, reopen Sample night.');
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  const { applyTheme } = require(process.env.PPTX_SKILL + '/scripts/apply_theme.js');
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})();
