// Match the original 128px Trin inventory icons: a binary-alpha vehicle
// beneath the supplied logo, whose intentionally translucent pixels are kept.
export function composeInventoryIcon(vehicle, overlay, size = 128) {
    if (vehicle.length !== size * size * 4 || overlay.length !== vehicle.length) {
        throw new Error('Inventory icon and logo must have matching RGBA dimensions.');
    }
    let left = size, top = size, right = -1, bottom = -1, logoBottom = -1;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const alpha = (y * size + x) * 4 + 3;
            if (overlay[alpha] !== 0) logoBottom = y;
            if (vehicle[alpha] >= 128) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
            }
        }
    }
    if (right < left) throw new Error('The rendered inventory icon is empty.');

    // Keep the familiar central position, but reserve the logo and a 2px margin.
    const minY = logoBottom + 3;
    const maxY = size - 2;
    if (minY >= maxY) throw new Error('The logo leaves no room for the vehicle.');
    const width = right - left + 1, height = bottom - top + 1;
    const scale = Math.min(1, (size - 4) / width, (maxY - minY) / height);
    const targetWidth = Math.max(1, Math.floor(width * scale));
    const targetHeight = Math.max(1, Math.floor(height * scale));
    const targetX = Math.floor((size - targetWidth) / 2);
    const targetY = Math.max(minY, Math.min(maxY - targetHeight, Math.floor((size - targetHeight) / 2)));

    const result = new Uint8ClampedArray(vehicle.length);
    for (let y = 0; y < targetHeight; y++) {
        for (let x = 0; x < targetWidth; x++) {
            // Nearest-neighbor sampling preserves pixel art and hard edges.
            const sx = left + Math.min(width - 1, Math.floor((x + 0.5) * width / targetWidth));
            const sy = top + Math.min(height - 1, Math.floor((y + 0.5) * height / targetHeight));
            const source = (sy * size + sx) * 4;
            if (vehicle[source + 3] < 128) continue;
            const target = ((targetY + y) * size + targetX + x) * 4;
            result.set(vehicle.subarray(source, source + 3), target);
            result[target + 3] = 255;
        }
    }

    // The factory overlay has both opaque and intentional alpha-130 pixels.
    // The vehicle is outside its bounds, so preserve the overlay verbatim.
    for (let i = 0; i < overlay.length; i += 4) {
        if (overlay[i + 3]) result.set(overlay.subarray(i, i + 4), i);
    }
    return result;
}
