// Ember Days — single-line lettering (from Drift's title code). Fonts are SVG 1.1 single-line
// fonts in fonts/ (licences in fonts/licenses). layoutText returns polylines in millimetres.

const LETTER_FONTS = [
    { id: 'Consolines', label: 'Consolines' },
    { id: 'ReliefSingleLine', label: 'Relief' },
    { id: 'Apple410', label: 'Apple 410' }
];
const letterFontCache = {};

async function loadLetterFont(name) {
    if (!LETTER_FONTS.some(f => f.id === name)) name = LETTER_FONTS[0].id;
    if (!letterFontCache[name]) {
        const resp = await fetch('fonts/' + name + '.svg');
        if (!resp.ok) throw new Error('fonts/' + name + '.svg: HTTP ' + resp.status);
        letterFontCache[name] = parseSVGFont(await resp.text());
    }
    return letterFontCache[name];
}

function parseSVGFont(svgText) {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const font = { glyphs: {}, defaultAdv: 378 };
    const fontEl = doc.querySelector('font');
    if (fontEl) font.defaultAdv = parseFloat(fontEl.getAttribute('horiz-adv-x') || 378);
    for (const g of doc.querySelectorAll('glyph')) {
        const u = g.getAttribute('unicode');
        if (!u || u.length !== 1) continue;
        const adv = parseFloat(g.getAttribute('horiz-adv-x') || font.defaultAdv);
        font.glyphs[u] = { adv, strokes: parseGlyphStrokes(g.getAttribute('d') || '') };
    }
    const H = font.glyphs['H'];   // cap height, measured from H
    if (H && H.strokes.length) {
        const ys = H.strokes.flatMap(st => st.map(p => p.y));
        font.capH = Math.max(...ys) - Math.min(...ys);
    } else font.capH = 700;
    return font;
}

// Full SVG path syntax (absolute and relative M L H V C S Q T Z).
function parseGlyphStrokes(d) {
    const STEPS = 8;
    const strokes = [];
    const tokens = d.match(/[MmLlHhVvCcSsQqTtZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
    let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0, lastCtrl = null, lastCmd = '';
    const num = () => parseFloat(tokens[i++]);
    const isNum = () => i < tokens.length && !/^[a-z]$/i.test(tokens[i]);
    const add = (px, py) => { strokes[strokes.length - 1].push({ x: px, y: py }); };
    const cubic = (x1, y1, x2, y2, x3, y3) => {
        const x0 = x, y0 = y;
        for (let k = 1; k <= STEPS; k++) {
            const t = k / STEPS, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), e = t ** 3;
            add(a * x0 + b * x1 + c * x2 + e * x3, a * y0 + b * y1 + c * y2 + e * y3);
        }
    };
    while (i < tokens.length) {
        if (/^[a-z]$/i.test(tokens[i])) cmd = tokens[i++];
        else if (cmd === null) { i++; continue; }
        const up = cmd.toUpperCase(), rel = cmd !== up;
        const ox = rel ? x : 0, oy = rel ? y : 0;
        if (up === 'Z') {
            if (strokes.length && strokes[strokes.length - 1].length) add(sx, sy);
            x = sx; y = sy; lastCmd = 'Z'; lastCtrl = null; cmd = null;
            continue;
        }
        if (!isNum()) { cmd = null; continue; }
        if (up === 'M') {
            x = ox + num(); y = oy + num(); sx = x; sy = y;
            strokes.push([{ x, y }]);
            cmd = rel ? 'l' : 'L'; lastCtrl = null; lastCmd = 'M';
            continue;
        }
        if (!strokes.length) strokes.push([{ x, y }]);
        if (up === 'L') { x = ox + num(); y = oy + num(); add(x, y); lastCtrl = null; }
        else if (up === 'H') { x = ox + num(); add(x, y); lastCtrl = null; }
        else if (up === 'V') { y = oy + num(); add(x, y); lastCtrl = null; }
        else if (up === 'C') {
            const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
            cubic(x1, y1, x2, y2, x3, y3); lastCtrl = [x2, y2]; x = x3; y = y3;
        } else if (up === 'S') {
            const [x1, y1] = lastCtrl && 'CS'.includes(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
            const x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
            cubic(x1, y1, x2, y2, x3, y3); lastCtrl = [x2, y2]; x = x3; y = y3;
        } else if (up === 'Q' || up === 'T') {
            let qx, qy;
            if (up === 'Q') { qx = ox + num(); qy = oy + num(); }
            else [qx, qy] = lastCtrl && 'QT'.includes(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
            const x3 = ox + num(), y3 = oy + num();
            cubic(x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), x3 + 2 / 3 * (qx - x3), y3 + 2 / 3 * (qy - y3), x3, y3);
            lastCtrl = [qx, qy]; x = x3; y = y3;
        } else { i++; continue; }   // arcs are not used by the bundled fonts
        lastCmd = up;
    }
    return strokes.filter(st => st.length > 1);
}

// Text as polylines in mm, centred on cx with its baseline at y (y down). '·' is drawn as a small
// diamond at mid-cap height, so it appears in every font.
function layoutText(font, text, capMm, cx, baselineY) {
    if (!font) return [];
    const k = capMm / font.capH;
    const adv = ch => font.glyphs[ch] ? font.glyphs[ch].adv : font.defaultAdv * 0.6;
    const raw = [];
    let penX = 0;
    for (const ch of text) {
        if (ch === '·') {
            const mid = font.capH / 2, r = font.capH * 0.06, c = penX + adv(ch) * 0.5;
            raw.push([[c - r, mid], [c, mid + r], [c + r, mid], [c, mid - r], [c - r, mid]]
                .map(([px, py]) => ({ x: px * k, y: baselineY - py * k })));
            penX += adv(ch);
            continue;
        }
        const g = font.glyphs[ch];
        if (g) for (const st of g.strokes) raw.push(st.map(p => ({ x: (penX + p.x) * k, y: baselineY - p.y * k })));
        penX += g ? g.adv : font.defaultAdv;
    }
    const shift = cx - (penX * k) / 2;
    return raw.map(st => st.map(p => ({ x: p.x + shift, y: p.y })));
}

// Width in mm of a line of text at a cap height (same advances as layoutText).
function textWidthMm(font, text, capMm) {
    if (!font) return 0;
    const k = capMm / font.capH;
    let w = 0;
    for (const ch of text) {
        const g = font.glyphs[ch];
        w += g ? g.adv : (ch === '·' ? font.defaultAdv * 0.6 : font.defaultAdv);
    }
    return w * k;
}
