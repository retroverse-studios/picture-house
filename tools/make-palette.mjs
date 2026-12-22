// Writes src/palette.js from Picture Cart's colours, so the server needs nothing but this folder.
import fs from 'node:fs';
const { PALETTE } = await import('../../picture-cart/src/core/palette.js');
fs.writeFileSync(new URL('../src/palette.js', import.meta.url), "// The console's 128 colours as red, green and blue, written out from Picture Cart by tools/make-palette.mjs.\nexport const PALETTE = " + JSON.stringify(PALETTE) + ';\n');
