// Ember Days Postcard — a 6 × 4 in card, plotted on both sides, for the Plotter Postcard Exchange.
// Front: one panel of Gather's ground at the moment the season gives it (the ground wears through
// the year and renews at each winter solstice). Back: only what shows through: ticks behind where
// lines meet the panel border, the red thread carried past the edge, the next solstice or equinox
// and the colophon, all kept to the message half; the post's address, stamp and barcode areas
// redact the rest. Geometry and traces: card.js · ground: engine.js · sky: sky.js

const PAPER = '#F7E6D4';
const INK = '#1A1613';
const RED = '#A93B2A';
const PX_PER_MM = 6;
const RED_CHAINS = 5;
const PRESETS_KEY = 'emberDaysPostcardPresets';
const OFFSET_STORE = 'emberDaysPostcard-backOffset';
let W = CARD.W, H = CARD.H;
const CARD_KEYS = ['4x6', '5x7'];
const PLOTTER_KEYS = ['idraw', 'axidraw'];      // SerialPlot's MACHINES keys

const CONTROL_DEFS = [
    { key: 'view',     label: 'View',     opts: ['Front', 'Back'],                     def: 0, display: true },
    { key: 'card',     label: 'Card',     opts: ['4×6', '5×7'],                        def: 0, keep: true },
    { key: 'scale',    label: 'Scale',    opts: ['Fine', 'Med', 'Broad'],              def: 0 },
    { key: 'strength', label: 'Strength', opts: ['Low', 'Med', 'High'],                def: 1 },
    { key: 'count',    label: 'Count',    opts: ['Low', 'Med', 'High'],                def: 1 },
    { key: 'balance',  label: 'Balance',  opts: ['More-eroders', 'Even', 'More-depositors'], def: 1 },
    { key: 'seeding',  label: 'Seeding',  opts: ['Scattered', 'Edge', 'Clustered'],    def: 0 },
    { key: 'settle',   label: 'Settle',   opts: ['Off', 'Light', 'Full'],              def: 1 },
    { key: 'wobble',   label: 'Wobble',   opts: ['Off', 'On'],                         def: 0, display: true },
    { key: 'border',   label: 'Border',   opts: ['On', 'Off'],                         def: 0, display: true },
    { key: 'ticks',    label: 'Ticks',    opts: ['Off', 'Sparse', 'Full'],             def: 1, display: true },
    { key: 'zones',    label: 'Post zones', opts: ['Show', 'Hide'],                    def: 0, display: true },
    { key: 'plotter',  label: 'Plotter',  opts: ['iDraw A3', 'AxiDraw'],               def: 0, display: true }
];

const ui = {};
for (const d of CONTROL_DEFS) ui[d.key] = d.def;
const lettering = { font: LETTER_FONTS[0].id, capMm: 2.2 };
let letterFont = null;
let backOffset = { dx: 0, dy: 0 };
try {
    const o = JSON.parse(localStorage.getItem(OFFSET_STORE) || '{}');
    backOffset = { dx: clampOffset(o.dx), dy: clampOffset(o.dy) };
} catch (e) { /* keep zero */ }

// date: the day the card is for (normally today); it sets the moment and the lettering.
const state = { masterSeed: 1, date: new Date(), front: null };
const ctrlButtons = {};

// --- the front ----------------------------------------------------------------------------------

function chainLength(c) { let s = 0; for (let i = 1; i < c.length; i++) s += Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y); return s; }

function computeFront() {
    const g = state.ground.panels[0];
    const black = [], pieces = [];
    for (const seg of g.segments) for (const pc of clipPolyline(seg.pts, BOX)) { black.push({ pts: pc.pts, cls: seg.cls }); pieces.push(pc); }
    const red = [];
    for (const fr of g.frontier) for (const pc of clipPolyline(fr, BOX)) red.push(pc);
    red.sort((a, b) => chainLength(b.pts) - chainLength(a.pts));
    return { black, pieces, red: red.slice(0, RED_CHAINS) };
}

// --- the back -----------------------------------------------------------------------------------

function fmtDate(d) { return `${d.getMonth() + 1}.${d.getDate()}.${String(d.getFullYear()).slice(-2)}`; }

function letterLines() {
    return [
        `Ember Days · ${seasonName(state.date)}`,
        `seed ${state.masterSeed} · ${fmtDate(state.date)}`,
        `next ${formatSkyDay(nextSkyDays(state.date, 1)[0])}`
    ];
}

// Left-aligned lines above the barcode strip, shrunk if any would run past the message half.
const LETTER_X = 8, LETTER_LEAD = 1.9;
const letterBase = () => BARCODE.top - 3;
function letterCapMm() {
    let cap = lettering.capMm;
    const room = MESSAGE_RIGHT - LETTER_X;
    for (const t of letterLines()) { const w = textWidthMm(letterFont, t, cap); if (w > room) cap *= room / w; }
    return cap;
}

function letteringStrokes() {
    if (!letterFont) return [];
    const cap = letterCapMm(), lines = letterLines(), out = [];
    lines.forEach((t, i) => {
        const base = letterBase() - (lines.length - 1 - i) * cap * LETTER_LEAD;
        const cx = LETTER_X + textWidthMm(letterFont, t, cap) / 2;
        for (const st of layoutText(letterFont, t, cap, cx, base)) out.push(st.map(p => ({ x: p.x + backOffset.dx, y: p.y + backOffset.dy })));
    });
    return out;
}

function backStrokes() {
    const f = state.front;
    return {
        black: [...edgeTicks(f.pieces, ui.ticks, backOffset), ...letteringStrokes()],
        red: threadEnds(f.red, backOffset)
    };
}

// --- regenerate and draw ------------------------------------------------------------------------

// Lay the card out at the chosen size and fit the canvas to it.
function applyCard() {
    setCardSize(CARD_KEYS[ui.card]);
    W = CARD.W; H = CARD.H;
    const w = Math.round(W * PX_PER_MM), h = Math.round(H * PX_PER_MM);
    if (width !== w || height !== h) resizeCanvas(w, h);
}

// What the Plot and Serial Plot panels open with: 1:1 on a sheet the size of the card; Serial Plot
// also takes the chosen plotter (the Plot panel keeps its own plotter choice).
function plotOptions() { return { actualSize: true, paper: CARD_KEYS[ui.card], machine: PLOTTER_KEYS[ui.plotter] }; }

function regenerate(newSeed) {
    if (newSeed) state.masterSeed = Math.floor(Math.random() * 1e9);
    applyCard();
    setGroundBox(BOX);
    updateSeedDisplay();
    rollField();
    runGround([momentFor(state.date)]);
    state.front = computeFront();
    updateMomentLabel();
    renderAll();
}

function wobblePts(pts) {
    if (!ui.wobble) return pts;
    randomSeed(Math.round(pts[0].x * 100) + 50);
    return pts.map(p => ({ x: p.x + random(-0.08, 0.08), y: p.y + random(-0.08, 0.08) }));
}

function polyline(pts) { beginShape(); for (const p of pts) vertex(p.x, p.y); endShape(); }
function boxPath(b) { return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }, { x: b.x0, y: b.y0 }]; }

function drawZones() {
    noFill();
    stroke(0, 0, 0, 45);
    strokeWeight(0.15);
    drawingContext.setLineDash([1.2, 1.2]);
    line(W / 2, 4, W / 2, H - 4);                                    // address half
    rect(W - 4 - 22, 4, 22, 25);                                     // stamp
    rect(BARCODE.left, BARCODE.top, W - BARCODE.left, H - BARCODE.top);   // barcode strip
    drawingContext.setLineDash([]);
    noStroke();
    fill(0, 0, 0, 70);
    textFont('monospace');
    textSize(2.2);
    text('address', W / 2 + 6, H / 2);
    text('stamp', W - 23.5, 17);
    text('barcode strip (keep clear)', BARCODE.left + 30, H - 6.5);
    noFill();
}

function renderAll() {
    if (!state.front) return;
    push();
    scale(PX_PER_MM);
    background(PAPER);
    noFill();
    if (ui.view === 0) {
        stroke(INK);
        for (const s of state.front.black) { strokeWeight(s.cls ? 0.3 : 0.18); polyline(wobblePts(s.pts)); }
        stroke(RED); strokeWeight(0.5);
        for (const r of state.front.red) polyline(wobblePts(r.pts));
        if (ui.border === 0) { stroke(INK); strokeWeight(0.4); polyline(boxPath(BOX)); }
    } else {
        if (ui.zones === 0) drawZones();
        const b = backStrokes();
        stroke(INK); strokeWeight(0.22); for (const st of b.black) polyline(st);
        stroke(RED); strokeWeight(0.45); for (const st of b.red) polyline(st);
    }
    pop();
}

// --- SVG ----------------------------------------------------------------------------------------

function pathD(pts) { return 'M ' + pts.map(p => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(' L '); }

function svgGroup(id, color, paths) {
    if (!paths.length) return '';
    return `  <g id="${id}" inkscape:groupmode="layer" inkscape:label="${id}" stroke="${color}" stroke-width="0.3" fill="none" stroke-linecap="round" stroke-linejoin="round">\n` +
        paths.map(d => `    <path d="${d}"/>\n`).join('') + '  </g>\n';
}

function svgDoc(blackPaths, redPaths, label) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ` +
        `width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">\n  <title>${label}</title>\n` +
        `  <rect width="${W}" height="${H}" fill="${PAPER}"/>\n` +
        svgGroup('Black', INK, blackPaths) + svgGroup('Red', RED, redPaths) + '</svg>\n';
}

function colophon() { return `Ember Days Postcard · seed ${state.masterSeed} · ${fmtDate(state.date)}`; }

// side: 'front' | 'back'
function buildSVG(side = currentSide()) {   // no side given: the one in view
    if (side === 'back') { const b = backStrokes(); return svgDoc(b.black.map(pathD), b.red.map(pathD), `${colophon()} · back`); }
    const f = state.front;
    const black = f.black.map(s => pathD(wobblePts(s.pts)));
    if (ui.border === 0) black.push(pathD(boxPath(BOX)));
    return svgDoc(black, f.red.map(r => pathD(wobblePts(r.pts))), `${colophon()} · front`);
}

function buildRegistrationSVG(side) {
    const pts = [{ x: BOX.x0, y: BOX.y0 }, { x: BOX.x1, y: BOX.y0 }, { x: BOX.x0, y: BOX.y1 }, { x: BOX.x1, y: BOX.y1 }];
    const at = side === 'back' ? pts.map(p => toBack(p, H, backOffset)) : pts;
    const paths = [];
    for (const p of at) { paths.push(pathD([{ x: p.x - 3, y: p.y }, { x: p.x + 3, y: p.y }])); paths.push(pathD([{ x: p.x, y: p.y - 3 }, { x: p.x, y: p.y + 3 }])); }
    return svgDoc(paths, [], `Ember Days Postcard registration test · ${side}`);
}

function currentSide() { return ui.view === 0 ? 'front' : 'back'; }
function plotSVG() { return buildSVG(currentSide()); }

function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportSVG() { downloadBlob(new Blob([plotSVG()], { type: 'image/svg+xml' }), `ember-days-postcard-${CARD_KEYS[ui.card]}-seed${state.masterSeed}-${currentSide()}.svg`); }

function exportPNG(s) {
    pixelDensity(s);
    renderAll();
    saveCanvas(`ember-days-postcard-${CARD_KEYS[ui.card]}-seed${state.masterSeed}-${currentSide()}-${s}x`, 'png');
    pixelDensity(1);
    renderAll();
}

function exportRegistration() {
    for (const side of ['front', 'back']) downloadBlob(new Blob([buildRegistrationSVG(side)], { type: 'image/svg+xml' }), `ember-days-postcard-registration-${side}.svg`);
}

// --- controls -----------------------------------------------------------------------------------

function isoDay(d) { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }

function updateMomentLabel() {
    const el = document.getElementById('momentVal');
    if (el) el.textContent = `${seasonName(state.date)} · ${Math.round(seasonFraction(state.date) * 100)}% worn`;
}

function syncControlButtons() {
    for (const d of CONTROL_DEFS) if (ctrlButtons[d.key]) ctrlButtons[d.key].value = String(ui[d.key]);
    const f = document.getElementById('letterFont'); if (f) f.value = lettering.font;
    const dt = document.getElementById('cardDate'); if (dt) dt.value = isoDay(state.date);
    updateMomentLabel();
}

function randomizeAll() {
    for (const d of CONTROL_DEFS) if (!d.display && !d.keep) ui[d.key] = Math.floor(Math.random() * d.opts.length);
    syncControlButtons();
    regenerate(true);
}

function makeRow(label, control) {
    const row = document.createElement('div');
    row.className = 'ctrl';
    const lab = document.createElement('span');
    lab.className = 'ctrl-name';
    lab.textContent = label;
    row.append(lab, control);
    return row;
}

function sectionLabel(text) {
    const el = document.createElement('div');
    el.className = 'section-label';
    el.textContent = text;
    return el;
}

async function setLetterFont(name) {
    try { letterFont = await loadLetterFont(name); lettering.font = name; }
    catch (e) { console.warn('Font not loaded:', e.message); }
    syncControlButtons();
    renderAll();
}

function setupControls() {
    const panel = document.getElementById('controls');
    // the day the card is for
    const date = document.createElement('input');
    Object.assign(date, { type: 'date', id: 'cardDate' });
    date.className = 'date-input';
    date.setAttribute('aria-label', 'Date the card is for');
    date.addEventListener('change', () => {
        const [y, m, d] = date.value.split('-').map(Number);
        if (!y) { date.value = isoDay(state.date); return; }
        state.date = new Date(y, m - 1, d, 12);
        regenerate(false);
    });
    panel.append(makeRow('Date', date));
    const moment = document.createElement('span');
    moment.id = 'momentVal';
    moment.className = 'range-val';
    panel.append(makeRow('Ground', moment));

    let plotterRow = null;   // goes last, under its own heading
    for (const d of CONTROL_DEFS) {
        if (d.key === 'ticks') panel.append(sectionLabel('Back'));
        const sel = document.createElement('select');
        sel.className = 'ctrl-val ctrl-select';
        sel.setAttribute('aria-label', d.label);
        d.opts.forEach((o, i) => sel.add(new Option(o, String(i))));
        sel.value = String(ui[d.key]);
        sel.addEventListener('change', () => { ui[d.key] = +sel.value; if (d.display) renderAll(); else regenerate(false); });
        ctrlButtons[d.key] = sel;
        if (d.key === 'plotter') plotterRow = makeRow(d.label, sel); else panel.append(makeRow(d.label, sel));
    }
    const font = document.createElement('select');
    font.id = 'letterFont';
    font.className = 'ctrl-val ctrl-select';
    font.setAttribute('aria-label', 'Lettering font');
    for (const f of LETTER_FONTS) font.add(new Option(f.label, f.id));
    font.addEventListener('change', () => setLetterFont(font.value));
    panel.append(makeRow('Font', font));

    panel.append(sectionLabel('Back of the card'));
    for (const axis of ['dx', 'dy']) {
        const inp = document.createElement('input');
        Object.assign(inp, { type: 'number', step: '0.1', min: '-5', max: '5', value: String(backOffset[axis]) });
        inp.className = 'num-input';
        inp.id = axis === 'dx' ? 'offsetX' : 'offsetY';
        inp.setAttribute('aria-label', `Back offset ${axis === 'dx' ? 'x' : 'y'} in mm`);
        inp.addEventListener('change', () => {
            backOffset[axis] = clampOffset(inp.value);
            inp.value = String(backOffset[axis]);
            try { localStorage.setItem(OFFSET_STORE, JSON.stringify(backOffset)); } catch (e) { /* private mode */ }
            renderAll();
        });
        panel.append(makeRow(`Offset ${axis === 'dx' ? 'x' : 'y'} (mm)`, inp));
    }
    const reg = document.createElement('button');
    reg.className = 'act';
    reg.id = 'btn-registration';
    reg.textContent = 'registration test (2 svg)';
    reg.addEventListener('click', exportRegistration);
    panel.append(reg);

    panel.append(sectionLabel('Serial plot'), plotterRow);
    document.getElementById('btn-random').addEventListener('click', randomizeAll);
    document.getElementById('btn-refresh').addEventListener('click', () => regenerate(true));
    document.getElementById('btn-svg').addEventListener('click', exportSVG);
    document.getElementById('btn-png').addEventListener('click', () => exportPNG(1));
    document.getElementById('btn-png5').addEventListener('click', () => exportPNG(5));
    setupPresets();
    syncControlButtons();
}

// --- presets (seed, date, settings, font) --------------------------------------------------------

function readPresets() { try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}') || {}; } catch (e) { return {}; } }
function writePresets(p) { try { localStorage.setItem(PRESETS_KEY, JSON.stringify(p)); } catch (e) { alert('Could not save presets: ' + e.message); } }

function getPreset() {
    const settings = {};
    for (const d of CONTROL_DEFS) if (d.key !== 'view') settings[d.key] = d.opts[ui[d.key]];
    return { seed: state.masterSeed, date: isoDay(state.date), settings, font: lettering.font };
}

async function applyPreset(p) {
    if (!p || typeof p !== 'object') return false;
    for (const d of CONTROL_DEFS) { const i = d.opts.indexOf(p.settings && p.settings[d.key]); if (i >= 0) ui[d.key] = i; }
    if (typeof p.date === 'string') { const [y, m, d] = p.date.split('-').map(Number); if (y) state.date = new Date(y, m - 1, d, 12); }
    if (p.font) { try { letterFont = await loadLetterFont(p.font); lettering.font = p.font; } catch (e) { /* keep */ } }
    if (Number.isFinite(+p.seed)) state.masterSeed = +p.seed;
    syncControlButtons();
    regenerate(false);
    return true;
}

function updatePresetDropdown(selected) {
    const sel = document.getElementById('savedPresets');
    sel.innerHTML = '<option value="">load preset…</option>';
    for (const name of Object.keys(readPresets())) sel.add(new Option(name, name));
    sel.value = selected || '';
}

function presetName() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `Ember Days Postcard · seed ${state.masterSeed} · ${isoDay(d)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function updateSeedDisplay() { const el = document.getElementById('seedDisplay'); if (el) el.textContent = state.masterSeed; }

function setupPresets() {
    const sel = document.getElementById('savedPresets');
    document.getElementById('btn-preset-save').addEventListener('click', () => {
        const name = prompt('Name for this preset:', presetName());
        if (!name) return;
        const all = readPresets();
        if (all[name] && !confirm(`Replace the preset "${name}"?`)) return;
        all[name] = getPreset();
        writePresets(all);
        updatePresetDropdown(name);
    });
    sel.addEventListener('change', () => { const p = readPresets()[sel.value]; if (p) applyPreset(p); });
    document.getElementById('btn-preset-delete').addEventListener('click', () => {
        const name = sel.value;
        if (!name) { alert('Select a preset to delete first.'); return; }
        if (!confirm(`Delete the preset "${name}"?`)) return;
        const all = readPresets();
        delete all[name];
        writePresets(all);
        updatePresetDropdown();
    });
    document.getElementById('btn-preset-export').addEventListener('click', () => {
        const all = readPresets();
        if (!Object.keys(all).length) { alert('No presets to export yet. Save one first.'); return; }
        downloadBlob(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }), `Ember_Days_Postcard_presets_${Date.now()}.json`);
    });
    const file = document.getElementById('presetFile');
    document.getElementById('btn-preset-import').addEventListener('click', () => file.click());
    file.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const imported = JSON.parse(reader.result);
                if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new Error('not a presets file');
                const all = readPresets();
                let count = 0;
                for (const name of Object.keys(imported)) {
                    const p = imported[name];
                    if (!p || typeof p !== 'object' || !('seed' in p)) continue;
                    let finalName = name;
                    while (all[finalName]) finalName += ' (imported)';
                    all[finalName] = p;
                    count++;
                }
                writePresets(all);
                updatePresetDropdown();
                alert(`Imported ${count} preset(s).`);
            } catch (err) { alert('Could not import: the file is not an Ember Days Postcard presets file.'); }
        };
        reader.readAsText(f);
        e.target.value = '';
    });
    updatePresetDropdown();
}

// --- p5 -----------------------------------------------------------------------------------------

function setup() {
    setGroundBox(BOX);
    const c = createCanvas(Math.round(W * PX_PER_MM), Math.round(H * PX_PER_MM));
    c.parent('canvas-container');
    pixelDensity(1);
    noLoop();
    setupControls();
    regenerate(true);
    setLetterFont(lettering.font);
}

function draw() {}

function mousePressed() {
    if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) regenerate(true);
}
