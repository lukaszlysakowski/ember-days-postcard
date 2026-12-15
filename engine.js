// Ember Days Postcard — the ground (from Ember Days). Gather's Attrition simulation (depositors build channels, eroders
// hunt them, the red frontier is where they met), generalised from a square field to the centre
// panel's rectangle. Field coordinates are the centre box in mm × K, origin at its top-left.
// runGround() fills state.ground.panels with three moments of the same ground, in sheet mm.

const K = 10;                // field units per mm
let FW = 1959, FH = 2594;    // field size (set by setGroundBox)
let GNX = 300, GNY = 397;    // grid cells
let CELL = FW / GNX;
let GROUND_BOX = null;       // the centre box in sheet mm

function setGroundBox(box) {
    GROUND_BOX = box;
    FW = (box.x1 - box.x0) * K;
    FH = (box.y1 - box.y0) * K;
    GNX = 300;
    GNY = Math.round(300 * FH / FW);
    CELL = FW / GNX;
}

// --- flow field (as Gather) ---
const COUNTS = [800, 1600, 2600];
const REF_AREA = 1959 * 2594;                // the triptych's centre panel, in field units         // Count: Low / Med / High (total particle budget)
const BALANCE = [0.4, 0.55, 0.7];         // Balance: depositor share
const WAVE_CAP = [1, 6, 14];              // Settle: Off / Light / Full
const FLOW_SPEED = 6, CURL_H = 1.5, DEP_AMOUNT = 1, ERODE_AMOUNT = 1;
const SLOW = 0.7, DIVERT = 0.9, SLOW_FLOOR = 0.15, HUNT = 1.2;

function makeNoise2D(seed) {
    function hash(ix, iy) {
        let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 974634167)) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    const smooth = t => t * t * (3 - 2 * t);
    function vnoise(x, y) {
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
        const u = smooth(fx), v = smooth(fy);
        return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    }
    return (x, y) => (vnoise(x, y) + 0.5 * vnoise(x * 2.07 + 19.3, y * 2.07 + 7.7)) / 1.5;
}

// mulberry32 — deterministic per-wave RNG.
function seededRng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function rollField() {
    const rng = seededRng((state.masterSeed ^ 0x5bd1e995) >>> 0);
    const ns = [0.0034, 0.0022, 0.0013][ui.scale];
    const strength = [0.7, 1.0, 1.45][ui.strength];
    state.field = { ns, strength, ox: rng() * 1000, oy: rng() * 1000, fbm: makeNoise2D(state.masterSeed + 4099) };
}

function potential(x, y) {
    const f = state.field;
    return f.fbm(x * f.ns + f.ox, y * f.ns + f.oy) * 900 * f.strength;
}

function baseField(x, y) {
    const dx = (potential(x + CURL_H, y) - potential(x - CURL_H, y)) / (2 * CURL_H);
    const dy = (potential(x, y + CURL_H) - potential(x, y - CURL_H)) / (2 * CURL_H);
    const vx = dy, vy = -dx, m = Math.hypot(vx, vy);
    if (m < 1e-9) return { vx: 0, vy: 0 };
    return { vx: (vx / m) * FLOW_SPEED, vy: (vy / m) * FLOW_SPEED };
}

function depBentField(x, y) {
    const v = baseField(x, y);
    const d = CposHatAt(x, y);
    if (d <= 0) return v;
    const s = Math.max(SLOW_FLOOR, 1 - SLOW * d);
    const g = gridGrad(CposHatAt, x, y), gm = Math.hypot(g.gx, g.gy);
    let tx = 0, ty = 0;
    if (gm > 1e-6) {
        const speed = Math.hypot(v.vx, v.vy);
        tx = DIVERT * d * (-g.gy / gm) * speed;
        ty = DIVERT * d * (g.gx / gm) * speed;
    }
    return { vx: s * v.vx + tx, vy: s * v.vy + ty };
}

function eroBentField(x, y) {
    const v = baseField(x, y), ag = state.activeAg;
    if (ag === 0) return v;
    const hd = DhatAt(x, y);
    if (hd <= 0) return v;
    const g = gridGrad(DhatAt, x, y), gm = Math.hypot(g.gx, g.gy);
    if (gm <= 1e-6) return v;
    const speed = Math.hypot(v.vx, v.vy);
    return { vx: v.vx + HUNT * ag * hd * (g.gx / gm) * speed, vy: v.vy + HUNT * ag * hd * (g.gy / gm) * speed };
}

// --- grids ---
function gridsReset() {
    state.D = new Float32Array(GNX * GNY);
    state.E = new Float32Array(GNX * GNY);
    state.Dmax = 1; state.CposMax = 1;
}

function splat(grid, x, y, amount) {
    const gx = x / CELL, gy = y / CELL;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    if (ix < 0 || iy < 0 || ix >= GNX - 1 || iy >= GNY - 1) return;
    const fx = gx - ix, fy = gy - iy;
    grid[iy * GNX + ix] += amount * (1 - fx) * (1 - fy);
    grid[iy * GNX + ix + 1] += amount * fx * (1 - fy);
    grid[(iy + 1) * GNX + ix] += amount * (1 - fx) * fy;
    grid[(iy + 1) * GNX + ix + 1] += amount * fx * fy;
}

function smoothGrid(grid) {
    const nx = GNX, ny = GNY, tmp = new Float32Array(nx * ny);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        tmp[i] = ((x > 0 ? grid[i - 1] : grid[i]) + 2 * grid[i] + (x < nx - 1 ? grid[i + 1] : grid[i])) / 4;
    }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        grid[i] = ((y > 0 ? tmp[i - nx] : tmp[i]) + 2 * tmp[i] + (y < ny - 1 ? tmp[i + nx] : tmp[i])) / 4;
    }
}

function gridNorm() {
    let dm = 0, cm = 0;
    for (let i = 0; i < state.D.length; i++) {
        if (state.D[i] > dm) dm = state.D[i];
        const c = state.D[i] - state.E[i];
        if (c > cm) cm = c;
    }
    state.Dmax = dm > 1e-9 ? dm : 1;
    state.CposMax = cm > 1e-9 ? cm : 1;
}

function sampleBilinear(fCell, x, y) {
    const gx = x / CELL, gy = y / CELL;
    const ix = Math.floor(gx), iy = Math.floor(gy);
    if (ix < 0 || iy < 0 || ix >= GNX - 1 || iy >= GNY - 1) return 0;
    const fx = gx - ix, fy = gy - iy, n = GNX;
    return fCell(iy * n + ix) * (1 - fx) * (1 - fy) + fCell(iy * n + ix + 1) * fx * (1 - fy) +
        fCell((iy + 1) * n + ix) * (1 - fx) * fy + fCell((iy + 1) * n + ix + 1) * fx * fy;
}

function Cat(x, y) { return sampleBilinear(i => state.D[i] - state.E[i], x, y); }
function DhatAt(x, y) { return sampleBilinear(i => state.D[i] / state.Dmax, x, y); }
function CposHatAt(x, y) { return sampleBilinear(i => Math.max(state.D[i] - state.E[i], 0) / state.CposMax, x, y); }

function gridGrad(sampler, x, y) {
    const h = CELL;
    return { gx: (sampler(x + h, y) - sampler(x - h, y)) / (2 * h), gy: (sampler(x, y + h) - sampler(x, y - h)) / (2 * h) };
}

// --- waves ---
const DT = 1, MAX_STEPS = 400, STALL_EPS = 0.4, SETTLE_EPS = 0.02, MIN_PTS = 2;

function inRegion(x, y) { return x >= 0 && x <= FW && y >= 0 && y <= FH; }

function waveStarts(rng, n) {
    const pts = [];
    if (ui.seeding === 0) {
        for (let i = 0; i < n; i++) pts.push({ x: rng() * FW, y: rng() * FH });
    } else if (ui.seeding === 1) {
        const side = Math.floor(rng() * 4);
        for (let i = 0; i < n; i++) {
            const t = rng(), inset = rng() * Math.min(FW, FH) * 0.04;
            if (side === 0) pts.push({ x: t * FW, y: inset });
            else if (side === 1) pts.push({ x: FW - inset, y: t * FH });
            else if (side === 2) pts.push({ x: t * FW, y: FH - inset });
            else pts.push({ x: inset, y: t * FH });
        }
    } else {
        const nBlobs = 2 + Math.floor(rng() * 3), blobs = [], span = Math.min(FW, FH);
        for (let b = 0; b < nBlobs; b++) blobs.push({ cx: rng() * FW, cy: rng() * FH, r: span * (0.04 + rng() * 0.06) });
        for (let i = 0; i < n; i++) {
            const b = blobs[Math.floor(rng() * nBlobs)];
            const a = rng() * Math.PI * 2, rad = b.r * Math.sqrt(rng());
            pts.push({ x: b.cx + Math.cos(a) * rad, y: b.cy + Math.sin(a) * rad });
        }
    }
    return pts;
}

function advect(start, bentFn) {
    const pts = [{ x: start.x, y: start.y }];
    let x = start.x, y = start.y;
    for (let step = 0; step < MAX_STEPS; step++) {
        const k1 = bentFn(x, y);
        const k2 = bentFn(x + 0.5 * DT * k1.vx, y + 0.5 * DT * k1.vy);
        const nx = x + DT * k2.vx, ny = y + DT * k2.vy;
        if (Math.hypot(nx - x, ny - y) < STALL_EPS) break;
        x = nx; y = ny;
        pts.push({ x, y });
        if (!inRegion(x, y)) break;
    }
    return pts;
}

function runWaves() {
    gridsReset();
    gridNorm();
    state.paths = [];
    // particle budget scaled by area, so the card has the triptych's density
    const total = Math.max(40, Math.round(COUNTS[ui.count] * FW * FH / REF_AREA)), ag = state.activeAg;
    const Pd = Math.round(total * BALANCE[ui.balance]);
    const Pe = ag === 0 ? 0 : total - Pd;
    for (let w = 0; w < WAVE_CAP[ui.settle]; w++) {
        const before = new Float32Array(state.D.length);
        for (let i = 0; i < before.length; i++) before[i] = state.D[i] - state.E[i];
        const depStarts = waveStarts(seededRng((state.masterSeed + w * 9161) >>> 0), Pd);
        const eroStarts = Pe > 0 ? waveStarts(seededRng((state.masterSeed + w * 7331) >>> 0), Pe) : [];
        const depPaths = [], eroPaths = [];
        for (const s of depStarts) { const p = advect(s, depBentField); if (p.length >= MIN_PTS) depPaths.push(p); }
        for (const s of eroStarts) { const p = advect(s, eroBentField); if (p.length >= MIN_PTS) eroPaths.push(p); }
        for (const p of depPaths) { state.paths.push({ pts: p }); for (const v of p) splat(state.D, v.x, v.y, DEP_AMOUNT); }
        for (const p of eroPaths) for (const v of p) splat(state.E, v.x, v.y, ag * ERODE_AMOUNT);
        smoothGrid(state.D); smoothGrid(state.E); gridNorm();
        let diff = 0, cabs = 0;
        for (let i = 0; i < state.D.length; i++) { const c = state.D[i] - state.E[i]; diff += Math.abs(c - before[i]); cabs += Math.abs(c); }
        if (w > 0 && diff / Math.max(cabs, 1e-9) < SETTLE_EPS) break;
    }
}

// --- held runs and frontier ---
const HEAVY_THRESH = 0.28;

function cullPath(pts) {
    const runs = [];
    let cur = [], prev = pts[0], prevC = Cat(prev.x, prev.y);
    if (prevC > 0) cur.push(prev);
    for (let i = 1; i < pts.length; i++) {
        const p = pts[i], c = Cat(p.x, p.y);
        if ((prevC > 0) !== (c > 0)) {
            const t = prevC / (prevC - c);
            const q = { x: prev.x + t * (p.x - prev.x), y: prev.y + t * (p.y - prev.y) };
            if (prevC > 0) { cur.push(q); if (cur.length >= 2) runs.push(cur); cur = []; }
            else cur = [q];
        }
        if (c > 0) cur.push(p);
        prev = p; prevC = c;
    }
    if (cur.length >= 2) runs.push(cur);
    return runs.map(run => {
        let sum = 0; for (const v of run) sum += CposHatAt(v.x, v.y);
        return { pts: run, cls: sum / run.length >= HEAVY_THRESH ? 1 : 0 };
    });
}

function samplePt(gx, gy) { return { x: (gx + 0.5) * CELL, y: (gy + 0.5) * CELL }; }

function marchCell(x, y, v00, v10, v01, v11, lv, segs) {
    let c = 0;
    if (v00 >= lv) c |= 1;
    if (v10 >= lv) c |= 2;
    if (v11 >= lv) c |= 4;
    if (v01 >= lv) c |= 8;
    if (c === 0 || c === 15) return;
    const t = (a, b) => (lv - a) / (b - a);
    const top = () => [x + t(v00, v10), y], bottom = () => [x + t(v01, v11), y + 1];
    const left = () => [x, y + t(v00, v01)], right = () => [x + 1, y + t(v10, v11)];
    const add = (p, q) => segs.push([p[0], p[1], q[0], q[1]]);
    const mid = (v00 + v10 + v01 + v11) / 4 >= lv;
    switch (c) {
        case 1: case 14: add(left(), top()); break;
        case 2: case 13: add(top(), right()); break;
        case 3: case 12: add(left(), right()); break;
        case 4: case 11: add(right(), bottom()); break;
        case 6: case 9: add(top(), bottom()); break;
        case 7: case 8: add(left(), bottom()); break;
        case 5: if (mid) { add(left(), top()); add(right(), bottom()); } else { add(left(), bottom()); add(top(), right()); } break;
        case 10: if (mid) { add(top(), right()); add(left(), bottom()); } else { add(left(), top()); add(right(), bottom()); } break;
    }
}

function chainSegments(segs, keyFn) {
    const adj = new Map();
    const addAdj = (k, si) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(si); };
    segs.forEach((s, si) => { addAdj(keyFn(s[0], s[1]), si); addAdj(keyFn(s[2], s[3]), si); });
    const used = new Uint8Array(segs.length), chains = [];
    for (let si = 0; si < segs.length; si++) {
        if (used[si]) continue;
        used[si] = 1;
        const chain = [[segs[si][0], segs[si][1]], [segs[si][2], segs[si][3]]];
        for (const end of [1, 0]) {
            while (true) {
                const tip = end ? chain[chain.length - 1] : chain[0];
                const cands = (adj.get(keyFn(tip[0], tip[1])) || []).filter(j => !used[j]);
                if (!cands.length) break;
                const j = cands[0]; used[j] = 1;
                const s = segs[j];
                const other = (Math.abs(s[0] - tip[0]) < 1e-9 && Math.abs(s[1] - tip[1]) < 1e-9) ? [s[2], s[3]] : [s[0], s[1]];
                if (end) chain.push(other); else chain.unshift(other);
            }
        }
        chains.push(chain);
    }
    return chains;
}

function chaikin(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    return out;
}

// The truce line: C = 0 only in cells where erosion is present.
const EROSION_EPS = 1e-4;
function marchLevelC() {
    const nx = GNX, D = state.D, E = state.E, segs = [];
    const cval = i => D[i] - E[i];
    for (let y = 0; y < GNY - 1; y++) for (let x = 0; x < nx - 1; x++) {
        const i00 = y * nx + x, i10 = i00 + 1, i01 = i00 + nx, i11 = i01 + 1;
        if (E[i00] < EROSION_EPS && E[i10] < EROSION_EPS && E[i01] < EROSION_EPS && E[i11] < EROSION_EPS) continue;
        marchCell(x, y, cval(i00), cval(i10), cval(i01), cval(i11), 0, segs);
    }
    const key = (x, y) => x.toFixed(6) + ',' + y.toFixed(6);
    return chainSegments(segs, key).map(ch => chaikin(chaikin(ch.map(gp => samplePt(gp[0], gp[1])))));
}

// field units → sheet mm
function fieldToSheet(p) { return { x: GROUND_BOX.x0 + p.x / K, y: GROUND_BOX.y0 + p.y / K }; }

// Three moments of one ground: aggressions [early, middle, late].
function runGround(aggressions) {
    state.ground = { panels: [] };
    for (const ag of aggressions) {
        state.activeAg = ag;
        runWaves();
        const segments = [];
        for (const p of state.paths) for (const seg of cullPath(p.pts)) segments.push({ cls: seg.cls, pts: seg.pts.map(fieldToSheet) });
        const frontier = marchLevelC().map(pl => pl.map(fieldToSheet));
        state.ground.panels.push({ segments, frontier });
    }
}
