const test = require('node:test');
const assert = require('node:assert');
const { seasonsUTC } = require('../sky.js');
const card = require('../card.js');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

test('card is 6 x 4 in landscape with a 6 mm inset panel', () => {
    near(card.CARD.W, 152.4, 1e-9, 'W');
    near(card.CARD.H, 101.6, 1e-9, 'H');
    const b = card.BOX;
    for (const [k, v] of Object.entries({ x0: 6, y0: 6, x1: 146.4, y1: 95.6 })) near(b[k], v, 1e-9, k);
});

test('season fraction starts at the winter solstice and reaches half by about midsummer', () => {
    const dec26 = seasonsUTC(2026)[3];
    near(card.seasonFraction(new Date(dec26.getTime() + 3600e3)), 0, 0.001, 'just after solstice');
    near(card.seasonFraction(new Date(dec26.getTime() - 3600e3)), 1, 0.001, 'just before solstice');
    const jun = seasonsUTC(2026)[1];
    near(card.seasonFraction(jun), 0.5, 0.03, 'June solstice');
});

test('moment runs from early to late across the year', () => {
    const dec = seasonsUTC(2026)[3];
    near(card.momentFor(new Date(dec.getTime() + 1000)), card.EARLY, 0.01, 'early');
    near(card.momentFor(new Date(dec.getTime() - 1000)), card.LATE, 0.01, 'late');
    assert.ok(card.momentFor(new Date(2026, 5, 1)) < card.momentFor(new Date(2026, 8, 1)));
});

test('season names follow the quarters', () => {
    assert.strictEqual(card.seasonName(new Date(2027, 0, 15)), 'winter');
    assert.strictEqual(card.seasonName(new Date(2027, 3, 15)), 'spring');
    assert.strictEqual(card.seasonName(new Date(2027, 6, 15)), 'summer');
    assert.strictEqual(card.seasonName(new Date(2027, 9, 15)), 'autumn');
});

test('the back keeps out of the address half and the barcode strip', () => {
    assert.ok(card.allowedOnBack({ x: 10, y: 10 }), 'message area');
    assert.ok(!card.allowedOnBack({ x: 100, y: 50 }), 'address half');
    assert.ok(!card.allowedOnBack({ x: 50, y: 95 }), 'barcode strip');
    assert.ok(card.allowedOnBack({ x: 20, y: 95 }), 'left of the barcode strip');
    assert.ok(!card.allowedOnBack({ x: 1, y: 50 }), 'off the card edge');
});

test('a line ending on the left border leaves a tick on the back; one on the right does not', () => {
    const left = { pts: [{ x: 30, y: 40 }, { x: 6, y: 40 }], startOnBorder: false, endOnBorder: true };
    const right = { pts: [{ x: 120, y: 40 }, { x: 146.4, y: 40 }], startOnBorder: false, endOnBorder: true };
    const ticks = card.edgeTicks([left, right], 2, { dx: 0, dy: 0 });
    assert.strictEqual(ticks.length, 1);
    const [a, b] = ticks[0];
    near(a.x, 6, 1e-9, 'on the border');
    near(a.y, card.CARD.H - 40, 1e-9, 'mirrored');
    near(b.x, 6 + card.TICK_MM, 1e-9, 'points inward');
});

test('sparse keeps every third tick, off keeps none', () => {
    const pieces = [];
    for (let i = 0; i < 9; i++) pieces.push({ pts: [{ x: 30, y: 10 + i * 3 }, { x: 6, y: 10 + i * 3 }], startOnBorder: false, endOnBorder: true });
    assert.strictEqual(card.edgeTicks(pieces, 1, null).length, 3);
    assert.strictEqual(card.edgeTicks(pieces, 0, null).length, 0);
});

test('the thread continues outward past the border, on the back, only where allowed', () => {
    const exitLeft = { pts: [{ x: 30, y: 50 }, { x: 6, y: 50 }], startOnBorder: false, endOnBorder: true };
    const exitRight = { pts: [{ x: 120, y: 50 }, { x: 146.4, y: 50 }], startOnBorder: false, endOnBorder: true };
    const tr = card.threadEnds([exitLeft, exitRight], null);
    assert.strictEqual(tr.length, 1);
    const [a, b] = tr[0];
    near(a.x, 6, 1e-9, 'starts at the border');
    near(b.x, 6 - card.THREAD_MM, 1e-9, 'goes outward');
});

test('a bad offset never yields NaN', () => {
    const p = { pts: [{ x: 30, y: 40 }, { x: 6, y: 40 }], startOnBorder: false, endOnBorder: true };
    const t = card.edgeTicks([p], 2, { dx: 'x', dy: undefined });
    assert.ok(t.every(st => st.every(q => Number.isFinite(q.x) && Number.isFinite(q.y))));
});

test('5 x 7 in card: zones measured from the right and bottom edges; back to 4 x 6', () => {
    const c = require('../card.js');
    assert.strictEqual(c.setCardSize('5x7'), '5x7');
    assert.ok(Math.abs(c.CARD.W - 177.8) < 1e-9 && Math.abs(c.CARD.H - 127) < 1e-9);
    assert.ok(Math.abs(c.BOX.x1 - 171.8) < 1e-9 && Math.abs(c.BOX.y1 - 121) < 1e-9);
    assert.ok(Math.abs(c.BARCODE.top - (127 - 15.875)) < 1e-9);
    assert.ok(!c.allowedOnBack({ x: 100, y: 120 }), 'barcode strip');
    assert.ok(c.allowedOnBack({ x: 80, y: 100 }), 'message half, lower');
    assert.ok(!c.allowedOnBack({ x: 90, y: 50 }), 'address half');
    assert.strictEqual(c.setCardSize('nope'), '4x6');
    assert.ok(Math.abs(c.CARD.W - 152.4) < 1e-9);
});
