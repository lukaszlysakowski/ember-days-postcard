# Ember Days · Postcard

A postcard edition of [Ember Days](https://github.com/lukaszlysakowski/ember-days) for the
Plotter Postcard Exchange (#ptpx). A 4 × 6 in card (or 5 × 7 in, which mails at the letter rate),
plotted on both sides.

**Try it live:** [Ember Days Postcard](https://lukaszlysakowski.github.io/ember-days-postcard/) · [Field Script Postcard](https://lukaszlysakowski.github.io/field-script-postcard/)

- **Front:** one panel of Gather's ground with its red frontier. The season picks the moment: the
  ground wears through the year and renews at each winter solstice, so a card made in late
  December shows it fresh and one made in early December shows it almost worn away.
- **Back:** only what shows through. Ticks sit behind the spots where front lines meet the
  border, the red thread carries on a few mm past the edge, and three lines give the season, the
  seed and date, and the next solstice or equinox. Everything stays in the message half: the
  address half, the stamp corner and the USPS barcode strip (the bottom 5/8 in, from the right
  edge across 4 3/4 in) are left clear, so the post itself redacts part of the hidden drawing.

## Making a card

1. *Registration test (2 svg)* on a spare card: front, flip the card over its long edge, back.
   Two tape stops on the plotter bed hold the card's corner at the home corner. Enter any offset
   under *Back of the card* (kept in this browser).
2. *View: Front*, then *plot* or *serial plot*. Both plot at actual size from the corner. The
   **Card** (4×6 / 5×7) and **Plotter** (iDraw A3 / AxiDraw) dropdowns set the Serial Plot
   panel's paper and machine.
3. Flip the card over its long edge, *View: Back*, plot.

*Date* previews the card for another day of the year; it sets the moment and the lettering.

Files: `card.js` (card geometry, season, back traces), `engine.js` (the ground), `sky.js`,
`sheet.js` (clipping and the flip), `lettering.js` + `fonts/`. Tests: `npm test`.
