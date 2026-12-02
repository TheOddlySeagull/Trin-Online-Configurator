// Load factory finishes from a single source of truth on this static site.
// Top-level await ensures data.js consumers only run after the palette is ready.
const paletteURL = new URL("./paint_palette.json", import.meta.url);
const response = await fetch(paletteURL);
if (!response.ok) {
    throw new Error(`Unable to load Trin paint palette (${response.status}): ${paletteURL}`);
}

const paintPalette = await response.json();
for (const key of ["factoryColors", "factoryWraps", "factoryWoods"]) {
    if (!Array.isArray(paintPalette[key])) {
        throw new Error(`Invalid Trin paint palette: missing ${key} array`);
    }
}

export default paintPalette;
