// geoColombiaComposite — an albersUsa-style COMPOSITE projection for Colombia.
//
// Colombia's San Andrés y Providencia archipelago sits ~700 km off the mainland in the Caribbean,
// with San Andrés and Providencia themselves ~85 km apart. Like d3.geoAlbersUsa (which gives
// Alaska and Hawaii their own insets), this stitches THREE projections into one that behaves like
// any d3 projection — pass it to d3.geoPath, call .fitExtent / .fitSize / .scale / .translate /
// .invert, and draw the inset frames with .getCompositionBorders / .drawCompositionBorders.
//
//   • Mainland    — geoTransverseMercator (Colombia's central meridian).
//   • San Andrés  — geoMercator on San Andrés island, enlarged (~dept-sized) in the NW inset.
//   • Providencia — geoMercator on Providencia, same scale, placed NE of San Andrés (the real
//                   85 km gap is collapsed so the two read together, as on textbook maps).
//
// MIT © John Alexis Guerra Gómez — https://johnguerra.co
import { geoTransverseMercator, geoMercator, geoNaturalEarth1, geoPath } from "d3-geo";

export { sanAndresProvidencia } from "./islands.js";

const EPS = 1e-6;
// Calibrated constants (unit coords = projected at scale 1, translate [0,0], relative to translate).
const MB = [[-0.0787, 0.4601], [0.1339, 0.7518]]; // mainland bbox under the Transverse Mercator
const PAD = 0.012;                                // padding around the mainland clip
const S = 18;                                     // island enlargement → San Andrés ≈ 90% of Sucre
// Each island is its OWN tight inset box (albersUsa-style). On the EXACT projected bearings
// (mainland-centroid→San Andrés = (-0.696,-0.718); San Andrés→Providencia = (0.408,-0.913)),
// magnitude shrunk to tuck them into the naturally-empty NW corner (mainland fills the frame).
const SA_C = [-0.066, 0.520], SA_HW = 0.011, SA_HH = 0.022; // San Andrés inset (NW of the mainland)
const PR_C = [-0.0485, 0.481], PR_HW = 0.011, PR_HH = 0.015; // Providencia inset (NE of San Andrés)
// World inset (geoColombiaCompositeWorld only): a mini world in the empty SW corner for the overseas
// vote (consulados). ~2:1 box (Natural Earth aspect). Tuned to sit bottom-left of the mainland frame.
const WB_C = [-0.012, 0.706], WB_HW = 0.072, WB_HH = 0.036;

// Fan one output stream out to every sub-projection's stream (so geoPath drives them all).
function multiplex(streams) {
  const n = streams.length;
  return {
    point(x, y) { for (let i = 0; i < n; i++) streams[i].point(x, y); },
    sphere() { for (let i = 0; i < n; i++) streams[i].sphere(); },
    lineStart() { for (let i = 0; i < n; i++) streams[i].lineStart(); },
    lineEnd() { for (let i = 0; i < n; i++) streams[i].lineEnd(); },
    polygonStart() { for (let i = 0; i < n; i++) streams[i].polygonStart(); },
    polygonEnd() { for (let i = 0; i < n; i++) streams[i].polygonEnd(); },
  };
}

// d3-geo's fitExtent/fitSize, reimplemented on top of the public geoPath().bounds() (d3 doesn't
// export its internal fit helpers). Works because .scale()/.translate() reposition every inset.
function fitExtent(projection, extent, object) {
  projection.scale(150).translate([0, 0]);
  const b = geoPath(projection).bounds(object);
  const w = extent[1][0] - extent[0][0], h = extent[1][1] - extent[0][1];
  const k = Math.min(w / (b[1][0] - b[0][0]), h / (b[1][1] - b[0][1]));
  const x = +extent[0][0] + (w - k * (b[1][0] + b[0][0])) / 2;
  const y = +extent[0][1] + (h - k * (b[1][1] + b[0][1])) / 2;
  return projection.scale(150 * k).translate([x, y]);
}

// Base Colombia projection: a Transverse Mercator on Colombia's central meridian — analogous to
// d3.geoAlbers for the US. Pre-rotated; call .fitSize/.fitExtent for your viewport. For the island
// insets (San Andrés y Providencia), use geoColombiaComposite() instead.
export function geoColombia() {
  return geoTransverseMercator()
    .rotate([74 + 30 / 60, -38 - 50 / 60])
    .scale(2100)
    .translate([480, 280]);
}

export function geoColombiaComposite() {
  let cache, cacheStream;

  const mainland = geoTransverseMercator().rotate([74 + 30 / 60, -38 - 50 / 60]);
  const sanAndres = geoMercator().center([-81.7176, 12.5432]); // San Andrés island (centroid → centered)
  const providencia = geoMercator().center([-81.374, 13.3532]); // Providencia y Santa Catalina (centroid)

  let mainlandPoint, sanAndresPoint, providenciaPoint, point;
  const pointStream = { point(x, y) { point = [x, y]; } };

  function colombia(coordinates) {
    const x = coordinates[0], y = coordinates[1];
    point = null;
    (mainlandPoint.point(x, y), point) ||
      (sanAndresPoint.point(x, y), point) ||
      (providenciaPoint.point(x, y), point);
    return point;
  }

  colombia.invert = function (coordinates) {
    const k = mainland.scale(), t = mainland.translate();
    const x = (coordinates[0] - t[0]) / k, y = (coordinates[1] - t[1]) / k;
    const inBox = (c, hw, hh) => x >= c[0] - hw && x < c[0] + hw && y >= c[1] - hh && y < c[1] + hh;
    return (inBox(SA_C, SA_HW, SA_HH) ? sanAndres : inBox(PR_C, PR_HW, PR_HH) ? providencia : mainland).invert(coordinates);
  };

  colombia.stream = function (stream) {
    return cache && cacheStream === stream ? cache
      : cache = multiplex([mainland.stream(cacheStream = stream), sanAndres.stream(stream), providencia.stream(stream)]);
  };

  colombia.precision = function (_) {
    if (!arguments.length) return mainland.precision();
    mainland.precision(_); sanAndres.precision(_); providencia.precision(_);
    return reset();
  };

  colombia.scale = function (_) {
    if (!arguments.length) return mainland.scale();
    mainland.scale(_); sanAndres.scale(_ * S); providencia.scale(_ * S);
    return colombia.translate(mainland.translate());
  };

  colombia.translate = function (_) {
    if (!arguments.length) return mainland.translate();
    const k = mainland.scale(), x = +_[0], y = +_[1];

    mainlandPoint = mainland
      .translate(_)
      .clipExtent([[x + (MB[0][0] - PAD) * k, y + (MB[0][1] - PAD) * k], [x + (MB[1][0] + PAD) * k, y + (MB[1][1] + PAD) * k]])
      .stream(pointStream);

    const place = (proj, c, hw, hh) => proj
      .translate([x + c[0] * k, y + c[1] * k])
      .clipExtent([[x + (c[0] - hw) * k + EPS, y + (c[1] - hh) * k + EPS], [x + (c[0] + hw) * k - EPS, y + (c[1] + hh) * k - EPS]])
      .stream(pointStream);
    sanAndresPoint = place(sanAndres, SA_C, SA_HW, SA_HH);
    providenciaPoint = place(providencia, PR_C, PR_HW, PR_HH);

    return reset();
  };

  colombia.fitExtent = (extent, object) => fitExtent(colombia, extent, object);
  colombia.fitSize = (size, object) => fitExtent(colombia, [[0, 0], size], object);
  colombia.fitWidth = (width, object) => fitExtent(colombia, [[0, 0], [width, Infinity]], object);
  colombia.fitHeight = (height, object) => fitExtent(colombia, [[0, 0], [Infinity, height]], object);

  // One bounding box per island inset (albersUsa-style composition frame), in screen space.
  function boxRect(c, hw, hh) {
    const k = mainland.scale(), t = mainland.translate();
    return [t[0] + (c[0] - hw) * k, t[1] + (c[1] - hh) * k, t[0] + (c[0] + hw) * k, t[1] + (c[1] + hh) * k];
  }
  const insetBoxes = () => [boxRect(SA_C, SA_HW, SA_HH), boxRect(PR_C, PR_HW, PR_HH)];
  colombia.getCompositionBorders = function () {
    return insetBoxes().map(([x0, y0, x1, y1]) => `M${x0},${y0}L${x1},${y0}L${x1},${y1}L${x0},${y1}Z`).join("");
  };
  colombia.drawCompositionBorders = function (context) {
    for (const [x0, y0, x1, y1] of insetBoxes()) {
      context.moveTo(x0, y0); context.lineTo(x1, y0); context.lineTo(x1, y1); context.lineTo(x0, y1); context.closePath();
    }
  };

  function reset() { cache = cacheStream = null; return colombia; }

  return colombia.scale(4000);
}

// Like geoColombiaComposite, but adds a fourth inset: a mini WORLD in the empty SW corner, for the
// overseas vote (consulados). The world is NOT multiplexed into the Colombia stream (so drawing
// Colombia features never double-draws a tiny Colombia into the world box); instead it is exposed as
// `.world` — a plain geoNaturalEarth1 fit to the SW box — for the consumer to draw the rest-of-world
// (consulado) features through. Forward point projection and .invert route across all four regions,
// so hovering/plotting works uniformly. `geoColombiaComposite` is left untouched.
export function geoColombiaCompositeWorld() {
  const base = geoColombiaComposite();
  const world = geoNaturalEarth1().rotate([-10, 0]);
  let worldBox = null; // screen-space [[x0,y0],[x1,y1]] of the world inset

  function setWorldBox(box) { worldBox = box; world.fitExtent(box, { type: "Sphere" }).clipExtent(box); }
  // Fallback placement when scale/translate are set directly (no fitExtent): unit-coord SW box.
  function placeWorldFallback() {
    const k = base.scale(), t = base.translate();
    setWorldBox([[t[0] + (WB_C[0] - WB_HW) * k, t[1] + (WB_C[1] - WB_HH) * k],
                 [t[0] + (WB_C[0] + WB_HW) * k, t[1] + (WB_C[1] + WB_HH) * k]]);
  }

  const inWorldBox = (p) => worldBox && p[0] >= worldBox[0][0] && p[0] < worldBox[1][0] && p[1] >= worldBox[0][1] && p[1] < worldBox[1][1];

  // Forward: Colombia regions first; any rest-of-world coordinate lands in the world box.
  function projection(coordinates) {
    const p = base(coordinates);
    return p || world(coordinates);
  }
  projection.invert = (coordinates) => (inWorldBox(coordinates) ? world.invert(coordinates) : base.invert(coordinates));

  // Drawing Colombia goes through the base composite (mainland + islands) only.
  projection.stream = (stream) => base.stream(stream);
  projection.precision = function (_) { if (!arguments.length) return base.precision(); base.precision(_); return projection; };

  projection.scale = function (_) { if (!arguments.length) return base.scale(); base.scale(_); placeWorldFallback(); return projection; };
  projection.translate = function (_) { if (!arguments.length) return base.translate(); base.translate(_); placeWorldFallback(); return projection; };
  // Reserve the bottom-left for the world inset and fit Colombia into the band ABOVE it, so the two
  // never overlap (albersUsa-style). The world inset is ~2:1, sized to the smaller of 42% width /
  // 60% height; Colombia fills the rest of the frame.
  projection.fitExtent = (extent, object) => {
    const [[x0, y0], [x1, y1]] = extent, W = x1 - x0, H = y1 - y0;
    // Colombia fills the WHOLE frame at full size (it dominates); a small world inset tucks into the
    // genuinely-empty SW corner (below Nariño / the Pacific), so it barely overlaps the Colombian geo.
    base.fitExtent(extent, object);
    const ww = Math.min(0.36 * W, 0.56 * H), wh = ww * 0.56; // ~10% smaller → less overlap with Colombia
    setWorldBox([[x0, y1 - wh], [x0 + ww, y1]]); // small world inset, extreme bottom-left
    return projection;
  };
  projection.fitSize = (size, object) => projection.fitExtent([[0, 0], size], object);
  projection.fitWidth = (width, object) => projection.fitExtent([[0, 0], [width, Infinity]], object);
  projection.fitHeight = (height, object) => projection.fitExtent([[0, 0], [Infinity, height]], object);

  // The world sub-projection — draw the rest-of-world (consulado) features through THIS.
  projection.world = () => world;
  projection.worldBox = () => worldBox;

  // Composition frames: the two island insets only. The world inset is NOT framed with a rectangle —
  // the Natural Earth sphere outline is its own border, and a box would overlap the Colombian geo in
  // the SW corner. (Use `.worldBox()` if you want the box for layout/clipping.)
  projection.getCompositionBorders = function () { return base.getCompositionBorders(); };
  projection.drawCompositionBorders = function (context) { base.drawCompositionBorders(context); };

  placeWorldFallback();
  return projection;
}

export default geoColombiaComposite;
