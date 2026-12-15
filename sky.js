// Ember Days — the sky's calendar: solstices and equinoxes.
// Meeus, Astronomical Algorithms (2nd ed.), ch. 27: mean instants (Table 27.A, years 1000–3000)
// corrected by the periodic terms of Table 27.C. Accurate to about a minute; that is far finer
// than the date it is written as.

(function (root) {
    // Table 27.A: JDE0 = a + bY + cY² + dY³ + eY⁴, Y = (year − 2000) / 1000
    const MEAN = [
        [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],   // March equinox
        [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.00030],    // June solstice
        [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],    // September equinox
        [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032]    // December solstice
    ];
    // Table 27.C: A, B (deg), C (deg per Julian century)
    const TERMS = [
        [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186],
        [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
        [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
        [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
        [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417],
        [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029],
        [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756],
        [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]
    ];
    const RAD = Math.PI / 180;
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

    function seasonJDE(year, k) {
        const Y = (year - 2000) / 1000, m = MEAN[k];
        const jde0 = m[0] + m[1] * Y + m[2] * Y * Y + m[3] * Y ** 3 + m[4] * Y ** 4;
        const T = (jde0 - 2451545.0) / 36525;
        const W = (35999.373 * T - 2.47) * RAD;
        const dl = 1 + 0.0334 * Math.cos(W) + 0.0007 * Math.cos(2 * W);
        let S = 0;
        for (const [A, B, C] of TERMS) S += A * Math.cos((B + C * T) * RAD);
        return jde0 + (0.00001 * S) / dl;
    }

    // The four instants of a year, in order (March, June, September, December).
    function seasonsUTC(year) {
        return [0, 1, 2, 3].map(k => new Date((seasonJDE(year, k) - 2440587.5) * 86400000));
    }

    // The first n solstices/equinoxes strictly after `from`.
    function nextSkyDays(from, n = 4) {
        const y = from.getFullYear(), out = [];
        for (let yr = y; out.length < n; yr++) {
            for (const d of seasonsUTC(yr)) if (d > from && out.length < n) out.push(d);
        }
        return out;
    }

    // Local date as day.ROMAN-month.two-digit-year, e.g. 21.XII.26.
    function formatSkyDay(d) {
        return `${d.getDate()}.${ROMAN[d.getMonth()]}.${String(d.getFullYear() % 100).padStart(2, '0')}`;
    }

    const api = { seasonsUTC, nextSkyDays, formatSkyDay };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : this);
