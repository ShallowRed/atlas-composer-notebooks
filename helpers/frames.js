export const ANTIMERIDIAN_LINE = meridianLine(180);

export function meridianLine(lon) {
  return {
    type: "LineString",
    coordinates: Array.from({length: 161}, (_, i) => [lon, -80 + i])
  };
}

export function isWorldBox(bounds) {
  return Array.isArray(bounds) && bounds.flat().every((v, i) => v === [-180, -90, 180, 90][i]);
}

export function boxOutline([[west, south], [east, north]]) {
  const end = east < west ? east + 360 : east;
  const steps = Math.max(1, Math.ceil(end - west));
  const along = (lat, from, to) => Array.from({length: steps + 1}, (_, i) => [from + (to - from) * i / steps, lat]);
  return {
    type: "LineString",
    coordinates: [...along(north, west, end), ...along(south, end, west), [west, north]]
  };
}

// Primary or world-spanning frames come first so inset frames paint over them cleanly
export function orderedFrames(config, subProjections) {
  const {width, height} = config.canvasDimensions;
  const roleOf = (code) => config.territories.find((t) => t.code === code)?.role;
  const boundsOf = (code) => config.territories.find((t) => t.code === code)?.bounds;
  const priority = (code) => (roleOf(code) === "primary" || isWorldBox(boundsOf(code)) ? -1 : 0);
  return [...subProjections]
    .sort(([a], [b]) => priority(a) - priority(b))
    .map(([code, projection]) => ({
      code,
      projection,
      extent: projection.clipExtent?.() ?? [[0, 0], [width, height]]
    }));
}

// Merge territories sharing the same clipExtent so shared frames paint once with a combined label
export function groupSharedFrames(config, subProjections) {
  const {width, height} = config.canvasDimensions;
  const grouped = new Map();
  for (const territory of config.territories) {
    const sub = subProjections.get(territory.code);
    if (!sub) continue;
    const extent = sub.clipExtent?.() ?? [[0, 0], [width, height]];
    const key = extent.flat().map((v) => Math.round(v)).join(",");
    if (!grouped.has(key)) grouped.set(key, {extent, sub, items: []});
    grouped.get(key).items.push(territory);
  }
  const area = ([[x0, y0], [x1, y1]]) => (x1 - x0) * (y1 - y0);
  return [...grouped.values()].sort((a, b) => area(b.extent) - area(a.extent));
}

export function createCanvasSvg(d3, width, height, {extraHeight = 0, background = "#ffffff"} = {}) {
  return d3.create("svg")
    .attr("viewBox", [0, 0, width, height + extraHeight])
    .style("max-width", "100%")
    .style("height", "auto")
    .style("background", background);
}

export function drawFrameLabel(g, {x, y, title, subtitle, anchor = "start", halo = true, titleSize = 9.5, subtitleSize = 8.5}) {
  const text = g.append("text")
    .attr("x", x)
    .attr("y", y)
    .attr("text-anchor", anchor)
    .attr("font-family", "system-ui, sans-serif");
  if (halo) {
    text
      .style("paint-order", "stroke")
      .style("stroke", "rgba(255,255,255,0.9)")
      .style("stroke-width", "3px");
  }
  text.append("tspan")
    .attr("font-size", titleSize)
    .attr("font-weight", 600)
    .attr("fill", "#1e293b")
    .text(title);
  if (subtitle) {
    text.append("tspan")
      .attr("x", x)
      .attr("dy", titleSize + 1.5)
      .attr("font-size", subtitleSize)
      .attr("font-weight", 400)
      .attr("fill", "#475569")
      .text(subtitle);
  }
  return text;
}

export function webMercatorTransform(width, height) {
  const degrees = 180 / Math.PI;
  const k = 2 * Math.PI / Math.max(width, height);
  return {
    k,
    degrees,
    toLonLat: ([x, y]) => [
      (x - width / 2) * k * degrees,
      (2 * Math.atan(Math.exp((height / 2 - y) * k)) - Math.PI / 2) * degrees
    ],
    fromLonLat: ([lon, lat]) => [
      width / 2 + (lon / degrees) / k,
      height / 2 - Math.log(Math.tan(Math.PI / 4 + (lat / degrees) / 2)) / k
    ]
  };
}
