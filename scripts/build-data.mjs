// Regenerate the package's data exports (TopoJSON + GeoJSON) with the HIGH-RESOLUTION San Andrés /
// Providencia coastlines baked into department 88 — so consumers get crisp islands by default,
// no per-app geometry swap. Idempotent: reads data/colombia.topo.json as the source, replaces the
// dept-88 geometry from src/sanAndresProvidencia.json, and rewrites all three files.
//
// Run: node scripts/build-data.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
import { topology } from "topojson-server";

const DATA = new URL("../data/", import.meta.url);
const SRC = new URL("../src/", import.meta.url);
const read = (u) => JSON.parse(readFileSync(u, "utf8"));

const topo = read(new URL("colombia.topo.json", DATA));
const islands = read(new URL("sanAndresProvidencia.json", SRC)); // features tagged dane 88001 / 88564

const munis = feature(topo, topo.objects.MGN_ANM_MPIOS);
const depts = feature(topo, topo.objects.MGN_ANM_DPTOS);

const polysOf = (g) => (g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]);
const hiByDane = new Map(islands.features.map((f) => [f.properties.dane, f.geometry]));
// Department 88 = both islands unioned into one MultiPolygon.
const dept88 = { type: "MultiPolygon", coordinates: islands.features.flatMap((f) => polysOf(f.geometry)) };

let nMuni = 0, nDept = 0;
for (const f of munis.features) {
  const dane = +f.properties.MPIO_CDPMP;
  if (hiByDane.has(dane)) { f.geometry = hiByDane.get(dane); nMuni++; }
}
for (const f of depts.features) {
  if (f.properties.DPTO_CCDGO === "88") { f.geometry = dept88; nDept++; }
}

writeFileSync(new URL("departments.geo.json", DATA), JSON.stringify(depts));
writeFileSync(new URL("municipalities.geo.json", DATA), JSON.stringify(munis));

// Rebuild the TopoJSON (shared arcs, quantized) from the merged GeoJSON, keeping the object names.
const out = topology({ MGN_ANM_DPTOS: depts, MGN_ANM_MPIOS: munis }, 1e5);
writeFileSync(new URL("colombia.topo.json", DATA), JSON.stringify(out));

const vcount = (g) => { let n = 0; for (const p of polysOf(g)) for (const r of p) n += r.length; return n; };
console.error(`[build-data] hi-res baked: ${nMuni} municipios, ${nDept} dept | San Andrés verts now ${vcount(hiByDane.get(88001))}, Providencia ${vcount(hiByDane.get(88564))}`);
