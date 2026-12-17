// Web Mercator tile coordinates for [lon, lat] at zoom z
export function tileOf([lon, lat], z) {
  const n = 2 ** z;
  const y = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180;
  return [((lon + 180) / 360 * n), (1 - Math.log(Math.tan(Math.PI / 4 + y / 2)) / Math.PI) / 2 * n];
}

// Tile zoom level where one tile pixel matches one canvas pixel at the center of a frame
export function zoomOf({projection, extent: [[x0, y0], [x1, y1]]}, pixelRatio, maxZoom, d3) {
  const center = projection.invert([(x0 + x1) / 2, (y0 + y1) / 2]);
  const next = projection.invert([(x0 + x1) / 2 + 1, (y0 + y1) / 2]);
  const metersPerPixel = d3.geoDistance(center, next) * 6371008 / pixelRatio;
  const zoom = Math.log2(40075016 * Math.cos(center[1] * Math.PI / 180) / (256 * metersPerPixel));
  return Math.max(0, Math.min(maxZoom, Math.round(zoom)));
}

export async function renderRasterBasemap({config, frames, source, d3, pixelRatio = 2}) {
  const {width, height} = config.canvasDimensions;
  const canvas = document.createElement("canvas");
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;
  canvas.style.width = "100%";
  const context = canvas.getContext("2d");
  const output = context.createImageData(canvas.width, canvas.height);
  const tiles = new Map();

  function loadTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (!tiles.has(key)) {
      tiles.set(key, new Promise((resolve) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => {
          const c = new OffscreenCanvas(image.width, image.height);
          const cx = c.getContext("2d");
          cx.drawImage(image, 0, 0);
          resolve({size: image.width, data: cx.getImageData(0, 0, image.width, image.height).data});
        };
        image.onerror = () => resolve(null);
        image.src = source.url.replace("{z}", z).replace("{x}", x).replace("{y}", y);
      }));
    }
    return tiles.get(key);
  }

  for (const frame of frames) {
    const [[x0, y0], [x1, y1]] = frame.extent;
    const z = zoomOf(frame, pixelRatio, source.maxZoom, d3);
    const n = 2 ** z;
    const samples = [];
    for (let py = Math.max(0, Math.floor(y0 * pixelRatio)); py < Math.min(canvas.height, Math.ceil(y1 * pixelRatio)); py++) {
      for (let px = Math.max(0, Math.floor(x0 * pixelRatio)); px < Math.min(canvas.width, Math.ceil(x1 * pixelRatio)); px++) {
        const lonlat = frame.projection.invert([(px + 0.5) / pixelRatio, (py + 0.5) / pixelRatio]);
        if (lonlat) samples.push([px, py, ...tileOf([((lonlat[0] + 540) % 360) - 180, lonlat[1]], z)]);
      }
    }
    const keys = [...new Set(samples.map(([, , fx, fy]) => `${Math.floor(fx)},${Math.floor(fy)}`))];
    const loaded = new Map(await Promise.all(keys.map(async (key) => {
      const [tx, ty] = key.split(",").map(Number);
      return [key, await loadTile(z, ((tx % n) + n) % n, ty)];
    })));
    for (const [px, py, fx, fy] of samples) {
      const tile = loaded.get(`${Math.floor(fx)},${Math.floor(fy)}`);
      if (!tile) continue;
      const s = (Math.min(tile.size - 1, Math.floor((fy % 1) * tile.size)) * tile.size + Math.min(tile.size - 1, Math.floor((fx % 1) * tile.size))) * 4;
      output.data.set([tile.data[s], tile.data[s + 1], tile.data[s + 2], 255], (py * canvas.width + px) * 4);
    }
  }

  context.putImageData(output, 0, 0);
  context.scale(pixelRatio, pixelRatio);
  context.strokeStyle = "white";
  context.lineWidth = 1.5;
  for (const {extent: [[x0, y0], [x1, y1]]} of frames) context.strokeRect(x0, y0, x1 - x0, y1 - y0);
  return canvas;
}

export async function renderVectorBasemap({config, frames, tileJson, detail, d3, VectorTile, Pbf}) {
  const {width, height} = config.canvasDimensions;
  async function loadVectorTile(z, x, y) {
    const response = await fetch(tileJson.tiles[0].replace("{z}", z).replace("{x}", x).replace("{y}", y));
    if (!response.ok) return {};
    const tile = new VectorTile(new Pbf(new Uint8Array(await response.arrayBuffer())));
    return Object.fromEntries(Object.entries(tile.layers).map(([name, layer]) => [
      name,
      Array.from({length: layer.length}, (_, i) => layer.feature(i).toGeoJSON(x, y, z))
    ]));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  canvas.style.width = "100%";
  const context = canvas.getContext("2d");
  context.scale(2, 2);
  const labels = [];

  for (const [index, frame] of frames.entries()) {
    const [[x0, y0], [x1, y1]] = frame.extent;
    const z = Math.min(10, zoomOf(frame, 1, 10, d3) - 1 + detail);
    const needed = new Set();
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
      const lonlat = frame.projection.invert([x0 + (x1 - x0) * i / 24, y0 + (y1 - y0) * j / 24]);
      if (lonlat) needed.add(tileOf([((lonlat[0] + 540) % 360) - 180, lonlat[1]], z).map(Math.floor).join(","));
    }
    const tiles = await Promise.all([...needed].map((key) => loadVectorTile(z, ...key.split(",").map(Number))));
    const all = (name) => tiles.flatMap((t) => t[name] ?? []);
    const path = d3.geoPath(frame.projection, context);
    const fill = (features, color) => { context.beginPath(); for (const f of features) path(f); context.fillStyle = color; context.fill(); };
    const stroke = (features, color, lineWidth, dash = []) => { context.beginPath(); for (const f of features) path(f); context.strokeStyle = color; context.lineWidth = lineWidth; context.setLineDash(dash); context.stroke(); context.setLineDash([]); };

    context.save();
    context.beginPath();
    context.rect(x0, y0, x1 - x0, y1 - y0);
    context.clip();
    context.fillStyle = "#f4f1ea";
    context.fillRect(x0, y0, x1 - x0, y1 - y0);
    fill(all("landcover").filter((f) => ["wood", "forest"].includes(f.properties.class)), "#cfe3c1");
    fill(all("landcover").filter((f) => ["grass", "farmland"].includes(f.properties.class)), "#e1ecd0");
    fill(all("landcover").filter((f) => f.properties.class === "ice"), "#ffffff");
    fill(all("landuse").filter((f) => f.properties.class === "residential"), "#e8e2da");
    fill(all("water"), "#a9cfe0");
    stroke(all("waterway").filter((f) => f.properties.class === "river"), "#a9cfe0", 0.7);
    stroke(all("transportation").filter((f) => ["primary", "trunk"].includes(f.properties.class)), "#f2c46b", 0.7);
    stroke(all("transportation").filter((f) => f.properties.class === "motorway"), "#e5935a", 1);
    stroke(all("boundary").filter((f) => f.properties.admin_level === 4 && !f.properties.maritime), "#b9a6c4", 0.5, [3, 2]);
    stroke(all("boundary").filter((f) => f.properties.admin_level === 2 && !f.properties.maritime), "#8a6f9c", 1);
    context.restore();

    context.strokeStyle = "white";
    context.lineWidth = 1.5;
    context.strokeRect(x0, y0, x1 - x0, y1 - y0);

    for (const f of all("place").filter((f) => ["city", "town"].includes(f.properties.class) && (f.properties.rank ?? 99) <= 8)) {
      const xy = frame.projection(f.geometry.coordinates);
      if (xy && xy[0] >= x0 && xy[0] <= x1 && xy[1] >= y0 && xy[1] <= y1) labels.push({frame: index, xy, name: f.properties["name:latin"] ?? f.properties.name});
    }
  }

  const covered = ({frame, xy: [x, y]}) => frames.some(({extent: [[a, b], [c, d]]}, index) => index > frame && x >= a && x <= c && y >= b && y <= d);
  context.font = "600 8px system-ui, sans-serif";
  context.textBaseline = "middle";
  for (const {xy: [x, y], name} of labels.filter((label) => !covered(label))) {
    context.beginPath(); context.arc(x, y, 1.6, 0, 2 * Math.PI); context.fillStyle = "#333"; context.fill();
    context.lineWidth = 2.5; context.strokeStyle = "rgba(255,255,255,.85)"; context.strokeText(name, x + 4, y);
    context.fillStyle = "#222"; context.fillText(name, x + 4, y);
  }
  return canvas;
}
