// Minecraft 1.12 EnumDyeColor display colors, indexed by dye item metadata
// (not wool metadata, whose order is reversed).
const dyeColors = [
    0x1D1D21, // 0 ink sac / black
    0xB02E26, // 1 red
    0x5E7C16, // 2 green
    0x835432, // 3 cocoa beans / brown
    0x3C44AA, // 4 lapis lazuli / blue
    0x8932B8, // 5 purple
    0x169C9C, // 6 cyan
    0x9D9D97, // 7 light gray
    0x474F52, // 8 gray
    0xF38BAA, // 9 pink
    0x80C71F, // 10 lime
    0xFED83D, // 11 yellow
    0x3AB3DA, // 12 light blue
    0xC74EBD, // 13 magenta
    0xF9801D, // 14 orange
    0xF9FFFE, // 15 bone meal / white
];

function linear(channel) {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

// OKLab perceptual distance avoids overvaluing RGB differences in dark
// colors and favors visually similar hues instead of raw channel similarity.
function oklab(r, g, b) {
    r = linear(r); g = linear(g); b = linear(b);
    const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
    const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
    const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
    return [
        0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
        1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
        0.0259040371*l + 0.7827717662*m - 0.8086757660*s,
    ];
}

const palette = dyeColors.map(rgb => oklab(rgb >> 16, rgb >> 8 & 255, rgb & 255));

function closestDye(r, g, b) {
    const color = oklab(r, g, b);
    let best = 0, distance = Infinity;
    for (let id = 0; id < palette.length; id++) {
        const candidate = palette[id];
        const diff = (color[0]-candidate[0])**2 + (color[1]-candidate[1])**2 + (color[2]-candidate[2])**2;
        if (diff < distance) {
            best = id;
            distance = diff;
        }
    }
    return best;
}

// Estimate three dye units from the ORIGINAL wrap pixels, excluding fully
// transparent pixels and weighting partially transparent ones by opacity.
// Nearest-dye votes preserve multiple colors instead of averaging the whole
// pattern to a single shade. Largest-remainder apportionment rounds their
// relative areas into exactly three units (with deterministic ties).
export function estimateWrapDyes(rgba) {
    const counts = Array(16).fill(0);
    const cache = new Map();
    let total = 0;
    for (let i = 0; i + 3 < rgba.length; i += 4) {
        const alpha = rgba[i+3];
        if (!alpha) continue;
        const key = rgba[i]*65536 + rgba[i+1]*256 + rgba[i+2];
        if (!cache.has(key)) cache.set(key, closestDye(rgba[i], rgba[i+1], rgba[i+2]));
        counts[cache.get(key)] += alpha;
        total += alpha;
    }
    // A completely transparent texture is rendered white by the roll template.
    if (!total) return [15,15,15];
    const quotas = counts.map((weight, id) => {
        const units = 3*weight/total;
        return {id, weight, count: Math.floor(units), remainder: units-Math.floor(units)};
    });
    let remaining = 3 - quotas.reduce((sum, entry) => sum + entry.count, 0);
    quotas.sort((a,b) => b.remainder-a.remainder || b.weight-a.weight || a.id-b.id);
    for (let i = 0; i < remaining; i++) quotas[i].count++;
    return quotas.sort((a,b) => a.id-b.id).flatMap(entry => Array(entry.count).fill(entry.id));
}

export function formatWrapDyes(dyes) {
    if (!Array.isArray(dyes) || dyes.length !== 3 || dyes.some(id => !Number.isInteger(id) || id < 0 || id > 15)) {
        throw new Error('A generated wrap needs exactly three valid Minecraft dye units.');
    }
    const counts = Array(16).fill(0);
    for (const id of dyes) counts[id]++;
    return counts.flatMap((count,id) => count ? ['minecraft:dye:' + id + ':' + count] : []);
}
