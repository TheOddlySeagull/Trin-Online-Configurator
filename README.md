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
Use **Edit** on a card in My Garage to reopen its vehicle with its saved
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

## Minecraft 1.12.2 / 1.16.5 JAR export

Open **My Garage** and click **Export to Trin Pack** to open a compact
checklist of your saved vehicles. Choose Minecraft **1.12.2 (Forge)** or
**1.16.5 (Forge)**. All vehicles are selected by default; deselect any you do
not want to include, then confirm to create one ready-to-use
Minecraft content pack. Select just one vehicle for a single-vehicle pack.
All 51 mapped Trin vehicles
are supported; the deprecated Footpather V3 and Ropy 2 door are unmapped.
The browser renders branded 128×128 inventory icons, preserves the saved
vehicle textures at their verified native dimensions, and groups skins by
their target vehicle definition. No upload or server-side build is needed.

The garage export shows progress and lists skipped configurations (unsupported
models, missing textures, duplicate item IDs, or rendering errors). It exports
all successfully prepared skins in one JAR. When several garage configurations
have the same Minecraft item ID, the most recently added entry takes precedence.
Re-exporting from the same browser retains the pack ID and, for the same
Minecraft version, filename, even if you choose a different subset of vehicles.
The 1.16.5 filename ends in `-1.16.5.jar`; the 1.12.2 filename is unchanged.
Replace the old JAR rather than installing both versions together. Do not remove previously used skins from an installed pack
without first accounting for vehicles using them in Minecraft.

Use the matching Forge version, Immersive Vehicles 24.0.0 or later, Trin
Civil Pack V3/V4 and Trin Part Pack 2.29.0 or later. Put the JAR in the mods folder on both
client and server if testing multiplayer. In creative mode the skins appear
in the original vehicle pack tabs. Minecraft 1.16.5 export requires in-game
verification; later Minecraft versions are not supported.

The export uses each target definition's original model and its actual
one-based interior tone slots, documented in `minecraft_vehicle_export_data.js`.
All seven upholstery colors update compatible seat tones and the upholstery kit
in the recipe. Current TPP main still uses `_beige` for Tan seats/vents; the
upholstery kit is `_tan`. Switch the central `TAN_SEAT_TONE` mapping to `_tan`
after the alias release. Gray & Blue uses `_grayblue`.

Footpather dashboard slots use existing registered panel tones (Gray fallback
for unavailable Black/Gray & Blue panels). The Special Six White console
and Gray & Blue vents require the Parts Pack `fix/vehicle-tone-audit` branch. Transortus driver seats use upholstery tones; passenger seats
use matching numbered patterns when available, otherwise retain the factory
pattern. Trumon light tone indices remain unchanged. Econobox Hatchback, Sedan
and Cabriolet require the Civil Pack seat-tone fix (branch
`fix/vehicle-tone-audit`, which includes `fix/econobox-seat-tones`); earlier Civil Pack builds ignore their exported
seat tone because the base slots have no toneIndex. Factory upholstery
quantities remain unchanged except Bultizorg's existing White/Red quantity of
five is retained; the three TXS definitions without upholstery costs remain
without one. Mechanical equipment remains future work. The registered item name follows
the ordered exterior finishes joined by `and` and the full interior name,
e.g. `_glacierwhiteandruby_black` or `_pumpkin_gray`; the UUID identifies
the Forge package only. The original single-vehicle Heavorum export was
tested in-game; the multi-vehicle garage export still needs in-game validation.

### Exterior crafting and wrap rolls

The exported recipe uses one paint bucket per distinct factory paint (Citrus
uses the registered `citruslime` bucket), one matching wood panel pile per
distinct wooden finish (two on the Heavorum), one stone slab per distinct
stone finish, or one roll per distinct wrap. Interior accents add a separate
matching material; Carbon Fiber uses the registered carbon fiber panels.
Custom hexadecimal paints use the closest factory bucket by RGB distance but
retain the exact saved color in the vehicle texture. Stone finishes require
the Trin Decor Pack with its `iv_tdp_misc` stone slabs installed.

`minecraft_material_export_data.js` lists the verified registered rolls
(including Silver Edition's existing iron roll). When a new roll releases
in TPP, add it to that registry: there is deliberately no dynamic detection
of the Minecraft client's installed items. Other factory and named custom
wraps produce extra skin definitions for `iv_tpp:wrap_roll`, using the actual
TPP model and a coal/gold-derived material mask for its texture and item icon.
Only rolls used by included vehicles are generated, once per roll ID for the
entire package. The roll keeps TPP's base iron/paper recipe plus exactly
three dye units estimated from the original wrap texture. The browser samples
up to 128×128 pixels, matches each opaque or partially opaque pixel to the
nearest Minecraft 1.12 dye in perceptual OKLab space, and apportions three
units by relative color coverage. Repeated dyes are combined into one
ingredient count; transparent pixels do not contribute. The generated item
icon and model texture are not sampled. Pumpkin and Bloody Scales reuse their
Gramados Expansion ingredients, Spongebob uses sponge. These estimates are
provisional and can be overridden with specific recipes.
Installing another pack that supplies the same supplemental roll ID may
cause a duplicate; remove that roll from the generated pack or update the
registry and export again. In-game verification is still needed.

### Version-specific packaging

Both targets share the same skin definitions, texture paths, inventory icons,
item IDs, tone indices and pack UUID. Minecraft 1.12.2 uses `mcmod.info` and
resource format 3. Minecraft 1.16.5 uses `META-INF/mods.toml`, resource format 6
and the Forge 36 Java loader, declaring the required vehicle/parts packs and
the Decor Pack when a stone finish is used.

The Java loader sources are in `scripts/forge1122/ForgePackLoader.java` and
`scripts/forge1165/ForgePackLoader.java`. The browser embeds each Java 8
classfile and substitutes the fixed-length UUID placeholder in the class name
and annotation. No stub annotation is bundled in either generated JAR.

### Shared material ID dictionary

`utils` is a pinned Git submodule of Trin-Pack-Utils. Every checkout/deployment
must include it:

```sh
git submodule update --init --recursive
```

Serve the website normally, including `utils/minecraft_id_dictionary.json`.
When exporting for 1.16.5, the browser loads that dictionary and converts
legacy crafting ingredient IDs (including the estimated and explicit wrap
dyes) to modern IDs. Quantities remain unchanged. No dictionary copy or
alternate converter is maintained in the website. A missing dictionary is
an export error. The 1.12.2 target uses its existing ingredient IDs unchanged.

Run automated checks:

```bash
node scripts/test-inventory-icon.cjs
node scripts/test-minecraft-pack-export.cjs /tmp/trin-export-test.jar /tmp/trin-full-garage.jar /tmp/trin-1165-test.jar
node scripts/test-garage-export-selection.cjs
unzip -t /tmp/trin-export-test.jar
unzip -t /tmp/trin-1165-test.jar
node scripts/test-configuration-editing.cjs
node scripts/test-vehicle-identity.cjs
```
