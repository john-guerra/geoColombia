# CLAUDE.md

`@john-guerra/geo-colombia` — Colombia for data viz: d3 projections + ready-to-use
departamento/municipio geometry. ESM, dependency-light (`d3-geo` only). By John A. Guerra Gómez.

## What's here

- `src/index.js` — the projections (the heart of the package):
  - **`geoColombia()`** — base `geoTransverseMercator` on Colombia's central meridian
    (`rotate([74.5, -38.8333])`), analogous to `d3.geoAlbers`. Call `.fitSize`/`.fitExtent`.
  - **`geoColombiaComposite()`** — albersUsa-style composite: mainland + **San Andrés** +
    **Providencia** as three sub-projections multiplexed into one d3 projection. Adds
    `.getCompositionBorders()` / `.drawCompositionBorders(ctx)`.
  - **`geoColombiaCompositeWorld()`** — composite **+ a mini world inset** in the SW corner for the
    **diaspora** (voto en el exterior). Colombia fits the band above the inset (no overlap); the world is
    a `geoNaturalEarth1().rotate([-10,0])` exposed as **`.world()`** (draw rest-of-world features through
    it) — NOT multiplexed into the Colombia stream, so Colombia never double-draws into the box. Adds
    `.worldBox()`; `.getCompositionBorders()` frames only the two islands (the world uses its sphere outline).
- `src/consulados.json` — Registraduría country name (UPPER) → ISO-3166 numeric, for the 67 overseas
  consulado units (`@john-guerra/geo-colombia/consulados`). Join to a world TopoJSON by numeric id.
- `src/islands.js` + `src/sanAndresProvidencia.json` — hi-res island coastlines (GeoJSON
  FeatureCollection; features tagged `properties.dane` = `88001` / `88564`).
- `data/` — `colombia.topo.json` (TopoJSON, objects `MGN_ANM_DPTOS` + `MGN_ANM_MPIOS`),
  `departments.geo.json`, `municipalities.geo.json`.
- `example/index.html` — interactive demo (dept⇄muni toggle, d3-zoom). Served over `http-server`.
- `test/projection.test.js` — `node --test`.

Subpath exports are declared in `package.json` `"exports"` (`.`, `./topojson`, `./geojson/*`,
`./islands`). Keep that map in sync when adding data.

## Commands

- `npm test` — run the node test suite.
- `npm run build:data` — regenerate `data/` (TopoJSON + GeoJSON) with the **hi-res San Andrés /
  Providencia** baked into dept 88. The data exports carry good islands BY DEFAULT — a projection
  only positions, it can't supply geometry, so crisp islands must live in the data, not the
  function. Idempotent; re-run after changing `src/sanAndresProvidencia.json`.
- `npm run example` — `http-server` on :8099, then open `http://localhost:8099/example/`.
  Use **http-server** (not python) for local serving.

## How the composite works (and why the constants are what they are)

It follows rveciana's `d3-composite-projections` pattern: a `multiplex()` fans one output stream to
all sub-projections; each sub-projection has a `clipExtent` box so only its region renders; `scale`
/ `translate` reposition every inset; `fitExtent`/`fitSize` are reimplemented on `geoPath().bounds()`
(d3 doesn't export its fit helpers).

**Everything is calibrated, not guessed** — the constants near the top of `src/index.js`
(`MB`, `SA_C`, `PR_C`, `S`, the half-box sizes) came from measuring projected geometry. If you
re-tune, re-measure; don't eyeball. Key facts baked in:

- Insets sit on the **exact projected bearings** (mainland-centroid→San Andrés ≈ `(-0.696,-0.718)`,
  i.e. NW; San Andrés→Providencia ≈ `(0.408,-0.913)`, i.e. NE), with magnitude **shrunk** to tuck
  them into the naturally-empty NW corner so the mainland fills the frame (maximize viz space).
- `S = 18` makes San Andrés ≈ 90 % of Sucre's size (measured by √area).
- Each island has its OWN tight box (per-inset composition border), placed close with a small gap.
- The real 85 km San Andrés↔Providencia gap is intentionally collapsed (separate sub-projections),
  matching textbook maps. The on-screen island distance is a free choice, NOT scaled geography.
- Fit to the **mainland** (`departments` minus dept `"88"`) so it centers; the islands route to the
  insets automatically.

## Gotchas

- **npm name must be lowercase**: package is `@john-guerra/geo-colombia`; the function exports are
  camelCase `geoColombia`/`geoColombiaComposite`; the repo/folder is `geoColombia`.
- **GeoJSON winding**: island coastlines were RFC-7946 (CCW exterior); d3-geo reads that as
  "whole globe minus the island" (fills the screen). They're rewound — `d3.geoArea(feature)` must be
  tiny (≈1e-6), not ≈4π. Re-check after re-importing any geometry.
- **Malpelo / Gorgona** are NOT inset: uninhabited Pacific national parks, absent from the MGN
  municipios layer, no electoral municipio. Don't "fix" their absence.
- **Mercator centers = island centroids** so each island sits centered in its (symmetric) clip box;
  off-center mercators clip the island.

## Consumed by the elecciones2026 viz (via npm)

The `~/workspace/elecciones2026` Observable Framework app depends on the **published** package.
Projections are imported as `npm:@john-guerra/geo-colombia` (Framework resolves from jsDelivr);
the TopoJSON (`./topojson`) and consulados map (`./consulados`) are copied into the viz source tree
as local files by `viz/scripts/sync-geocolombia.mjs` on `predev`/`prebuild`. **Publish a new
version here, then bump the dependency in `viz/package.json`** to roll changes into the viz.

## Conventions

- Pure ESM, `d3-geo` as the only runtime dep. No build step (ship `src/` + `data/`).
- Published to npm (v0.1.0+). `npm publish --access public` after a `version` bump; `prepublishOnly`
  runs the tests. Confirm with the author before publishing a new version.
- Keep `geoColombia` a clean drop-in for `geoTransverseMercator().rotate(...)` (no `.center()` —
  `fitExtent` won't override it, which would shift consumers).
