// Ember Days Postcard — the card: geometry, the season's moment, and what shows on the back.
// A 6 × 4 or 7 × 5 in card, landscape. The front holds one panel of the ground; the back (flipped over the
// long edge, like the triptych) carries only traces of it, kept to the message half: the address
// half, the stamp corner and the USPS barcode strip (DMM 202.5.1.1: the bottom 5/8 in, from the
// right edge across 4 3/4 in) stay clear.

(function (root) {
    const sky = (typeof module !== 'undefined' && module.exports) ? require('./sky.js') : root;
    const sheet = (typeof module !== 'undefined' && module.exports) ? require('./sheet.js') : root;

    const IN = 25.4;
    // Card sizes, landscape. 4 × 6 in is a postcard; 5 × 7 in mails at the letter rate but keeps the
    // same barcode strip, so the back's zones are measured from the right and bottom edges.
    const CARD_SIZES = { '4x6': { W: 152.4, H: 101.6 }, '5x7': { W: 177.8, H: 127 } };
    const CARD = {}, BOX = {}, BARCODE = {};
    const INSET = 6;
    let MESSAGE_RIGHT, cardSize;
    const EARLY = 0.22, LATE = 2.60;           // erosion aggression at the winter solstice, and just before the next
    const TICK_MM = 2.5, THREAD_MM = 4;
    const EDGE_CLEAR = 2;                      // keep traces off the card's own edge

    // Lay the card out at one of CARD_SIZES. The objects change in place; MESSAGE_RIGHT is
    // re-exported, so read it after calling this.
    function setCardSize(key) {
        cardSize = CARD_SIZES[key] ? key : '4x6';
        Object.assign(CARD, CARD_SIZES[cardSize]);
        Object.assign(BOX, { x0: INSET, y0: INSET, x1: CARD.W - INSET, y1: CARD.H - INSET });
        MESSAGE_RIGHT = CARD.W / 2 - 4;      // the message half ends 4 mm short of the centre
        Object.assign(BARCODE, { left: CARD.W - 4.75 * IN, top: CARD.H - 0.625 * IN });
        Object.assign(api, { MESSAGE_RIGHT, cardSize });
        if (!(typeof module !== 'undefined' && module.exports)) Object.assign(root, { MESSAGE_RIGHT, cardSize });
        return cardSize;
    }

    function lastWinterSolstice(date) {
        const y = date.getFullYear();
        const s = sky.seasonsUTC(y)[3];
        return s <= date ? s : sky.seasonsUTC(y - 1)[3];
    }

    // How far through the year since the last winter solstice: 0 just after, nearly 1 just before the next.
    function seasonFraction(date) {
        const s0 = lastWinterSolstice(date);
        const s1 = sky.seasonsUTC(s0.getFullYear() + 1)[3];
        return Math.min(1, Math.max(0, (date - s0) / (s1 - s0)));
    }

    // The ground wears through the year and renews at each winter solstice.
    function momentFor(date) { return EARLY + (LATE - EARLY) * seasonFraction(date); }

    function seasonName(date) {
        const s = sky.seasonsUTC(date.getFullYear());   // Mar, Jun, Sep, Dec
        if (date < s[0] || date >= s[3]) return 'winter';
        if (date < s[1]) return 'spring';
        if (date < s[2]) return 'summer';
        return 'autumn';
    }

    // Back coordinates (as plotted, offset removed): inside the message half, off the barcode strip.
    function allowedOnBack(p) {
        if (p.x < EDGE_CLEAR || p.y < EDGE_CLEAR || p.y > CARD.H - EDGE_CLEAR || p.x > MESSAGE_RIGHT) return false;
        if (p.x > BARCODE.left - 1 && p.y > BARCODE.top - 1) return false;
        return true;
    }

    function offsetOf(off) {
        return { dx: sheet.clampOffset(off && off.dx), dy: sheet.clampOffset(off && off.dy) };
    }

    // Keep a back-side stroke only if all of it is allowed; then apply the registration offset.
    function place(frontPts, off) {
        const back = frontPts.map(p => sheet.toBack(p, CARD.H, null));
        if (!back.every(allowedOnBack)) return null;
        return back.map(p => ({ x: p.x + off.dx, y: p.y + off.dy }));
    }

    // Which border a point lies on, and the inward normal there.
    function borderNormal(p) {
        const d = [[Math.abs(p.x - BOX.x0), { x: 1, y: 0 }], [Math.abs(BOX.x1 - p.x), { x: -1, y: 0 }],
                   [Math.abs(p.y - BOX.y0), { x: 0, y: 1 }], [Math.abs(BOX.y1 - p.y), { x: 0, y: -1 }]];
        d.sort((a, b) => a[0] - b[0]);
        return d[0][1];
    }

    function borderEnds(pieces) {
        const ends = [];
        for (const pc of pieces) {
            const n = pc.pts.length;
            if (pc.startOnBorder) ends.push({ at: pc.pts[0], from: pc.pts[1] });
            if (pc.endOnBorder) ends.push({ at: pc.pts[n - 1], from: pc.pts[n - 2] });
        }
        return ends;
    }

    // mode: 0 off, 1 sparse (every third), 2 full. Each tick sits behind a spot where a front line
    // meets the panel border, pointing inward.
    function edgeTicks(pieces, mode, off) {
        if (!mode) return [];
        const o = offsetOf(off), out = [];
        let i = 0;
        for (const e of borderEnds(pieces)) {
            if (mode === 1 && (i++ % 3) !== 0) continue;
            const n = borderNormal(e.at);
            const st = place([e.at, { x: e.at.x + n.x * TICK_MM, y: e.at.y + n.y * TICK_MM }], o);
            if (st) out.push(st);
        }
        return out;
    }

    // Where the red thread leaves the panel, it carries on a few mm outward, on the back.
    function threadEnds(redPieces, off) {
        const o = offsetOf(off), out = [];
        for (const e of borderEnds(redPieces)) {
            const n = borderNormal(e.at);
            const st = place([e.at, { x: e.at.x - n.x * THREAD_MM, y: e.at.y - n.y * THREAD_MM }], o);
            if (st) out.push(st);
        }
        return out;
    }

    const api = { CARD_SIZES, CARD, BOX, EARLY, LATE, TICK_MM, THREAD_MM, BARCODE, setCardSize,
                  seasonFraction, momentFor, seasonName, allowedOnBack, edgeTicks, threadEnds };
    setCardSize('4x6');
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : this);
