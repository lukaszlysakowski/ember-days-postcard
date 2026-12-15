const test = require('node:test');
const assert = require('node:assert');
const { seasonsUTC, nextSkyDays, formatSkyDay } = require('../sky.js');

const near = (d, iso, min) => Math.abs(d.getTime() - Date.parse(iso)) <= min * 60000;

test('seasonsUTC(2024) matches the published instants within 5 minutes', () => {
    const s = seasonsUTC(2024);
    assert.strictEqual(s.length, 4);
    assert.ok(near(s[0], '2024-03-20T03:06:00Z', 5), s[0].toISOString());
    assert.ok(near(s[1], '2024-06-20T20:51:00Z', 5), s[1].toISOString());
    assert.ok(near(s[2], '2024-09-22T12:44:00Z', 5), s[2].toISOString());
    assert.ok(near(s[3], '2024-12-21T09:20:00Z', 5), s[3].toISOString());
});

test('nextSkyDays gives the next four, increasing, starting with the coming solstice', () => {
    const from = new Date('2026-12-13T12:00:00');
    const d = nextSkyDays(from);
    assert.strictEqual(d.length, 4);
    assert.ok(d[0] > from);
    assert.strictEqual(d[0].getUTCFullYear(), 2026);
    assert.strictEqual(d[0].getUTCMonth(), 11);
    for (let i = 1; i < 4; i++) assert.ok(d[i] > d[i - 1]);
});

test('formatSkyDay writes day.ROMAN.yy in local time', () => {
    assert.strictEqual(formatSkyDay(new Date(2027, 2, 20)), '20.III.27');
    assert.strictEqual(formatSkyDay(new Date(2026, 11, 21)), '21.XII.26');
});
