// Ember Days — the sheet: sizes, creases, panel boxes, clipping, and the two transforms that
// carry a mark to the back of the sheet and on to the closed object. All in millimetres,
// y down, origin at the sheet's top-left corner (the plotter's home corner).

(function (root) {
    const SHEETS = {
        '11x17': { label: '11×17"', w: 431.8, h: 279.4 },
        a3:      { label: 'A3',     w: 420,   h: 297 }
    };
    const EDGE_INSET = 15;    // from each sheet edge (keeps 11×17 inside the A3 robot's reach)
    const CREASE_INSET = 10;  // from each crease (a 20 mm blank gutter across each fold)
    const EPS = 1e-9;

    // Creases at ¼ and ¾ of the width; wings fold over the centre.
    function layout(key) {
        const s = SHEETS[key] || SHEETS['11x17'];
        const W = s.w, H = s.h, c1 = W / 4, c2 = (3 * W) / 4;
        const y0 = EDGE_INSET, y1 = H - EDGE_INSET;
        return {
            key, W, H, c1, c2,
            boxes: {
                left:   { x0: EDGE_INSET,        x1: c1 - CREASE_INSET, y0, y1 },
                centre: { x0: c1 + CREASE_INSET, x1: c2 - CREASE_INSET, y0, y1 },
                right:  { x0: c2 + CREASE_INSET, x1: W - EDGE_INSET,    y0, y1 }
            }
        };
    }

    function reflectX(pt, c) { return { x: 2 * c - pt.x, y: pt.y }; }

    // Liang–Barsky: the part of segment a→b inside box, as parameters [t0, t1], or null.
    function clipSegment(a, b, box) {
        let t0 = 0, t1 = 1;
        const dx = b.x - a.x, dy = b.y - a.y;
        const checks = [[-dx, a.x - box.x0], [dx, box.x1 - a.x], [-dy, a.y - box.y0], [dy, box.y1 - a.y]];
        for (const [p, q] of checks) {
            if (Math.abs(p) < EPS) { if (q < 0) return null; continue; }
            const r = q / p;
            if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
            else { if (r < t0) return null; if (r < t1) t1 = r; }
        }
        return [t0, t1];
    }

    // Clip a polyline to a box. Returns the pieces inside it; an end is "on border" when the box
    // cut the line there (the drawing carries on beyond the panel).
    function clipPolyline(pts, box) {
        const pieces = [];
        let cur = null;
        const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], b = pts[i + 1];
            const c = clipSegment(a, b, box);
            if (!c) {
                if (cur) { cur.endOnBorder = true; pieces.push(cur); cur = null; }
                continue;
            }
            const [t0, t1] = c;
            const p0 = t0 > 0 ? lerp(a, b, t0) : { x: a.x, y: a.y };
            const p1 = t1 < 1 ? lerp(a, b, t1) : { x: b.x, y: b.y };
            if (!cur) cur = { pts: [p0], startOnBorder: t0 > 0, endOnBorder: false };
            cur.pts.push(p1);
            if (t1 < 1) { cur.endOnBorder = true; pieces.push(cur); cur = null; }
        }
        if (cur) pieces.push(cur);
        return pieces.filter(p => p.pts.length >= 2);
    }

    // The spot behind front point (x, y) once the sheet is flipped over its long edge.
    function toBack(pt, H, off) {
        const o = off || { dx: 0, dy: 0 };
        return { x: pt.x + o.dx, y: H - pt.y + o.dy };
    }

    // A point on the back of a wing (crease c), as seen on the closed object (a 180° turn about
    // the wing's fold). The transform is its own inverse.
    function closedFromBack(pt, c, H) { return { x: 2 * c - pt.x, y: H - pt.y }; }
    function backFromClosed(pt, c, H) { return { x: 2 * c - pt.x, y: H - pt.y }; }

    function clampOffset(v) {
        const n = typeof v === 'number' ? v : parseFloat(v);
        if (!Number.isFinite(n)) return 0;
        return Math.max(-5, Math.min(5, n));
    }

    const api = { SHEETS, layout, reflectX, clipPolyline, toBack, closedFromBack, backFromClosed, clampOffset };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : this);
