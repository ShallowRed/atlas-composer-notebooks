import {feature} from "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm";

export const ATLAS_DATA_BASE = "https://shallowred.github.io/atlas-composer";

const cache = new Map();

function cachedJson(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return r.json();
    }));
  }
  return cache.get(url);
}

export async function loadAtlasTerritories(atlas) {
  const topology = await cachedJson(`${ATLAS_DATA_BASE}/data/${atlas}-territories-10m.json`);
  return feature(topology, topology.objects.territories);
}

export async function loadWorldLand() {
  const topology = await cachedJson(`${ATLAS_DATA_BASE}/data/world-territories-50m.json`);
  return feature(topology, topology.objects.territories);
}

export async function loadFranceDepartements() {
  const topology = await cachedJson(`${ATLAS_DATA_BASE}/examples/france-departements.json`);
  return feature(topology, topology.objects.entities);
}

export function loadNaturalEarthPlaces() {
  return cachedJson("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_populated_places_simple.geojson");
}

export function loadUsgsEarthquakes() {
  return cachedJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson");
}

export function loadOpenFreeMapTileJson() {
  return cachedJson("https://tiles.openfreemap.org/planet");
}
