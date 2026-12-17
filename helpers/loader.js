import {getPreset} from "https://cdn.jsdelivr.net/npm/@atlas-composer/preset-library@3.0.0/+esm";
import {ProjectionLoader, validateConfig} from "https://cdn.jsdelivr.net/npm/@atlas-composer/projection-loader@3.5.1/+esm";
import {d3ProjectionFactories} from "https://cdn.jsdelivr.net/npm/@atlas-composer/projection-loader@3.5.1/helpers/+esm";
import {describeComposite} from "https://cdn.jsdelivr.net/npm/@atlas-composer/projection-loader@3.5.1/neutral/+esm";

export {getPreset, ProjectionLoader, validateConfig, d3ProjectionFactories, describeComposite};

export function createLoader() {
  const loader = new ProjectionLoader();
  loader.registerAll(d3ProjectionFactories);
  return loader;
}

export function loadComposite(config, loader = createLoader()) {
  const {width, height} = config.canvasDimensions;
  const projection = loader.load(config, {width, height});
  const subProjections = loader.createSubProjections(config, {
    scale: config.referenceScale,
    translate: [width / 2, height / 2]
  });
  return {config, width, height, projection, subProjections, loader};
}

export async function loadPresetComposite(presetId, loader = createLoader()) {
  const config = await getPreset(presetId);
  if (!config) throw new Error(`Unknown Atlas Composer preset: ${presetId}`);
  return loadComposite(config, loader);
}

export function parseAndValidateConfig(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return {valid: false, config: null, errors: [{path: "$", message: err.message}], warnings: []};
  }
  const check = validateConfig(parsed);
  return {valid: check.valid, config: check.valid ? parsed : null, errors: check.errors, warnings: check.warnings};
}
