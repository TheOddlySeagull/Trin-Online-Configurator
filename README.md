# Trin website (GitHub Pages)

This site is a static ES Modules app. Three.js and its loaders are pulled from a CDN via an import map, and OBJ models/textures are fetched from the `trin.legends-of-gramdatis.com` domain.

## How 3D loading works
- Three.js (r154) and examples loaders are mapped by the import map in the HTML pages that need them:
  - `trin_configurator.html`
  - `trin_user_configurations.html`
- The OBJ model is loaded with `OBJLoader`, then the texture PNG is applied with `TextureLoader`.

## GitHub Pages gotchas and fixes
1. Import map polyfill ordering
   - The import map shim is included before the import map and module scripts, without `async`, to avoid races on slower networks.
2. CORS for external assets
   - Models and textures can now be resolved to same-origin when on GitHub Pages via `asset_path.js`.
   - If you keep absolute external URLs, ensure the host `https://trin.legends-of-gramdatis.com` sends CORS headers:
     - `Access-Control-Allow-Origin: *` (or your page origin)
     - `Access-Control-Allow-Methods: GET`
   - Texture loading is configured with `crossOrigin: 'anonymous'` in `three_model_viewer.js`.
3. HTTPS
   - All assets are loaded via HTTPS. GitHub Pages serves over HTTPS; mixed content would otherwise be blocked.

## Troubleshooting
- Open the browser devtools console and network tabs while loading a configurator page.
- If an OBJ or PNG fails to load, you will now see explicit errors (added in `configurator_renderer.js` and `three_model_viewer.js`).
- 404 on models/textures: verify URLs in `data.js`.
- CORS errors on textures/models: serve assets from the same origin (this repository) or enable CORS on the external host.

## Local preview
You can use a simple static server to preview locally with correct module behavior (file:// won’t work):

```bash
# Python 3
python3 -m http.server 8080
# then open http://localhost:8080
```

## Asset resolution
- Asset URLs in `data.js` are absolute for the custom domain. The loaders call `resolveAssetURL()` to rewrite those URLs to the current site base (e.g., `https://<user>.github.io/trin/`) so the same code works on both GitHub Pages and the custom domain.

## Updating three.js
If you bump Three.js, update both mappings in the import map:
- `three` core
- `three/addons/` examples path

Then verify `OBJLoader` and `OrbitControls` import paths are unchanged.

## Custom wraps
Open `upload_texture.html` to add a PNG file or a direct HTTPS PNG link. Linked
images must allow CORS; when a host blocks access, download the image and add the
PNG file instead. Select the saved image under `CustomTiled` in the exterior
selector. Images repeat at their native pixel size and are masked to the selected
paint layer. The library of wraps is stored in this browser, while each vehicle
configuration retains its selected image source. Previously uploaded skins are
also available.

Custom wrap regression checks use real canvas pixels and cover migration,
validation, lookup, tiling, composition, and load failures:

```bash
npm install --no-save --package-lock=false @napi-rs/canvas
node scripts/test-custom-wraps.cjs
```

## Editing saved configurations
Use **Edit** on a card in My Configurations to reopen its vehicle with its saved
texture, paint layers, upholstery, accent, and part values. **Save** asks for a
configuration name and updates that entry. **Save as** asks for a name and creates
a separate copy; subsequent saves update the copy. Canceling the name prompt
leaves stored configurations unchanged. Older unnamed configurations use the
vehicle model as their initial name and receive stable IDs automatically.

```bash
node scripts/test-configuration-editing.cjs
```

## Factory paint palette (data-driven)

Edit **`paint_palette.json`** to add or change factory exterior finishes. It contains
three arrays: `factoryColors` (name, hex, price), `factoryWraps` (name, texture,
price), and `factoryWoods` (name, texture, exterior_price, interior_price).
Wood finishes are also available for interior accents.

`paint_palette.js` fetches this file when the site loads. The existing
`factoryColors`, `factoryWraps`, and `factoryWoods` exports from `data.js`
are preserved, so paint selectors, texture generation, and saved configurations
continue to use the same names. **Avoid renaming existing finishes**: saved
configurations refer to them by name. Serve the site over HTTP(S) rather than
opening HTML using `file://` (see Local preview).

To check the palette and its integration:

```bash
node scripts/test-paint-palette.cjs
node scripts/test-configuration-editing.cjs
```

The existing `node scripts/export-data-to-json.js` utility also reads the new
palette file when exporting `data.js` values.

## Experimental IVV bicycle (test branch)

Open `bike_configurator.html` through the local HTTP server. The preview loads the pinned upstream IVV OBJ and five original PNG variants directly from GitHub, with credit to HashimIsaPotato. An intersection of pixel differences across the four coloured references isolates the paintable area at runtime (1,062 pixels in the pinned IVV textures); white texture luminance supplies approximate shading. Factory paint, wraps, wood and custom solid colours are available. Download exports the composed 128×128 texture. The mask and shading need visual review before using any exported texture in Minecraft. No bike price, engine, upholstery or saved car configuration is changed. Internet access to GitHub and the Three.js CDN is needed.

Run `node scripts/test-bike-paint-mask.cjs` to check that variant-only basket and pedal changes are excluded from the paint mask.

## Minecraft vehicle identity

Every catalogue entry explicitly declares `minecraft: { packID, systemName }`,
using the pack namespace and vehicle JSON filename (without the extension).
Where the current Civil Pack V3/V4 offers several trim definitions and the
configurator does not distinguish them, the highest available trim is the
target: Substantial or Comfort (civil), and TQ3 (utility). Ropy and Ropy Nova,
as well as Keipan and Keipan Cross, retain their separate Root and Comfort
definitions. Former Root/TQ1 references from the initial export branch resolve
to the new defaults where there is no distinct catalogue variant.
The deprecated Footpather V3 and Ropy 2 door have no matching current vehicle
JSON, so their mapping is deliberately null. They remain configurable.

New model links use `packID:systemName` when available. Legacy variant-name links
still work. Saved configurations retain the display name for compatibility and
store the Minecraft identity separately; old saves and imported JSON are
migrated against the catalogue. Unknown explicit IDs are not silently remapped.
This metadata is the foundation for future Minecraft package exports, not a
JAR exporter by itself. The experimental bike page is separate from this catalogue.

## Experimental Minecraft 1.12.2 JAR export

This proof of concept is intentionally limited to a **saved Heavorum Crew Cab
Dually** configuration. Open My Configurations and click **Test Minecraft JAR
(1.12.2)** on its card. The browser generates an independent JAR locally,
including a 512×512 vehicle texture, a transparent 128×128 inventory icon
rendered from the saved model, skin definition, pack metadata and a Java 8
Forge loader. No upload or server-side build is needed. The generated icon uses the supplied Trin logo
overlay and hard-edged vehicle pixels (alpha 0 or 255); the logo retains its
intentional semitransparent border, matching the original factory icons.

Test in a disposable Minecraft 1.12.2 instance with Forge, Immersive Vehicles
24.0.0 or later, Trin Civil Pack V3/V4 and Trin Part Pack. Put the JAR in the
mods folder on both server and client if testing multiplayer. In creative mode,
look under the Trin Civil Pack for the Heavorum named after your configuration.
Confirm the item icon, placement, exterior texture, and that original skins
still work. Re-exporting the same saved configuration retains the pack identity; replace
its old JAR rather than installing both. The item identity follows the selected
finishes, so changing them changes the registered item ID.

The exported skin reuses the factory vehicle and references the original
pack's assets. Only the Forge pack ID uses the configuration UUID. The skin ID
uses the ordered exterior finish names joined by `and`, followed by `_` and the
full interior name, e.g. `_glacierwhiteandruby_black` or `_pumpkin_gray`.
Names are lowercase without punctuation/spaces; custom hex colors use `hexrrggbb`
and custom wraps use their saved library name. Two exports (or existing skins)
with the same model and finish IDs can conflict; install only one of them. Mechanical
parts are unchanged. Gray seat tone and the factory Glacier White/Gray crafting
recipe are placeholders; the actual saved 512×512 texture is preserved.
The current prototype requires WebGL for its inventory icon and does not
support other vehicles or Minecraft versions. In-game verification is pending.

The empty Java loader source is in `scripts/forge1122/ForgePackLoader.java`.
The browser embeds its Java 8 class bytes and substitutes the fixed-length
UUID placeholder in the class name and annotation. It was compiled against
the signature of Forge's Mod annotation; no stub annotation is bundled in
the generated JAR. The export only writes ZIP entries and does not execute
any Java code in the browser.

Run automated checks (the optional path writes a synthetic test archive):

```bash
node scripts/test-inventory-icon.cjs
node scripts/test-minecraft-pack-export.cjs /tmp/trin-export-test.jar
unzip -t /tmp/trin-export-test.jar
node scripts/test-configuration-editing.cjs
node scripts/test-vehicle-identity.cjs
```
