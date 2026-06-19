// Standard tests for @john-guerra/geo-colombia. Run with: npm test  (node --test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { geoPath } from "d3-geo";
import { geoColombia, geoColombiaComposite, sanAndresProvidencia } from "../src/index.js";

test("geoColombia() is a usable projection", () => {
  const p = geoColombia();
  assert.equal(typeof p, "function");
  const xy = p([-74.07, 4.6]); // Bogotá-ish
  assert.ok(Array.isArray(xy) && Number.isFinite(xy[0]) && Number.isFinite(xy[1]));
});

test("geoColombiaComposite() fits and renders a non-empty path", () => {
  const p = geoColombiaComposite().fitSize([600, 600], sanAndresProvidencia);
  const d = geoPath(p)(sanAndresProvidencia);
  assert.ok(d && d.length > 100, "path should be non-empty");
});

test("invert routes the inset back to San Andrés lon/lat", () => {
  const p = geoColombiaComposite().fitSize([600, 600], sanAndresProvidencia);
  const [lon, lat] = p.invert([300, 300]); // center of a fit-to-islands frame ≈ San Andrés
  assert.ok(lon < -81 && lon > -82, `lon ${lon} near -81.7`);
  assert.ok(lat > 12 && lat < 13, `lat ${lat} near 12.5`);
});

test("getCompositionBorders returns one box per island (2)", () => {
  const p = geoColombiaComposite().fitSize([600, 600], sanAndresProvidencia);
  const borders = p.getCompositionBorders();
  assert.equal((borders.match(/Z/g) || []).length, 2);
});

test("drawCompositionBorders issues path commands to a context", () => {
  const p = geoColombiaComposite().fitSize([600, 600], sanAndresProvidencia);
  const calls = [];
  const ctx = { moveTo: () => calls.push("M"), lineTo: () => calls.push("L"), closePath: () => calls.push("Z") };
  p.drawCompositionBorders(ctx);
  assert.equal(calls.filter((c) => c === "Z").length, 2); // two rectangles
});

test("islands data: two features tagged with their DANE codes", () => {
  assert.equal(sanAndresProvidencia.type, "FeatureCollection");
  const danes = sanAndresProvidencia.features.map((f) => f.properties.dane).sort();
  assert.deepEqual(danes, [88001, 88564]);
});

test("geoColombiaComposite supports fitExtent / fitWidth / fitHeight", () => {
  for (const m of ["fitExtent", "fitSize", "fitWidth", "fitHeight"]) {
    assert.equal(typeof geoColombiaComposite()[m], "function", `${m} exists`);
  }
});

import consulados from "../src/consulados.json" with { type: "json" };

test("consulados map has 67 country→ISO entries", () => {
  const keys = Object.keys(consulados);
  assert.equal(keys.length, 67);
  for (const k of keys) assert.ok(Number.isInteger(consulados[k]), `${k} → integer ISO`);
  assert.equal(consulados["ESTADOS UNIDOS"], 840);
  assert.equal(consulados["NUEVA ZELANDIA"], 554);
});

import { geoColombiaCompositeWorld } from "../src/index.js";
import deptsGeo from "../data/departments.geo.json" with { type: "json" };

test("geoColombiaCompositeWorld routes Colombia to the mainland and the rest to the SW world box", () => {
  const p = geoColombiaCompositeWorld().fitExtent([[0, 0], [1000, 600]], deptsGeo);
  const wb = p.worldBox();
  const inBox = (xy) => xy[0] >= wb[0][0] && xy[0] < wb[1][0] && xy[1] >= wb[0][1] && xy[1] < wb[1][1];
  assert.ok(!inBox(p([-74.07, 4.6])), "Bogotá is NOT in the world box");
  assert.ok(inBox(p([-98, 39])), "USA IS in the world box");
  assert.ok(inBox(p([-3, 40])), "España IS in the world box");
  const back = p.invert(p([-98, 39]));
  assert.ok(Math.abs(back[0] + 98) < 1 && Math.abs(back[1] - 39) < 1, "invert recovers USA");
  assert.equal((p.getCompositionBorders().match(/Z/g) || []).length, 2, "two island insets (world inset uses its sphere outline, no box)");
  assert.equal(typeof p.world(), "function", "exposes the world sub-projection");
});
