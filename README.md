# Atlas Composer notebooks

Shared ES modules and local source files for the Observable notebooks of [Atlas Composer](https://shallowred.github.io/atlas-composer/).

## Shared ES modules

The modules in `helpers/` are served by GitHub Pages at `https://shallowred.github.io/atlas-composer-notebooks/helpers/index.js` so each Observable notebook imports them directly without duplicating projection loading, TopoJSON decoding, frame styling or Web Mercator tile math.

- `helpers/loader.js`: `@atlas-composer/preset-library@3.0.0`, `@atlas-composer/projection-loader@3.5.1`, `createLoader`, `loadComposite`, `loadPresetComposite`, `parseAndValidateConfig`, `describeComposite`.
- `helpers/data.js`: cached loaders for atlas TopoJSON files, world coastlines, French departments (INSEE / Etalab), Natural Earth places, USGS earthquakes and OpenFreeMap TileJSON.
- `helpers/frames.js`: frame ordering, shared-frame grouping, antimeridian and box outlines, SVG canvas creation, two-line frame labels and Web Mercator coordinate conversion.
- `helpers/tiles.js`: Web Mercator tile coordinates, per-frame zoom selection, inverse-projected raster basemap renderer and OpenMapTiles vector tile renderer.
- `helpers/index.js`: barrel module re-exporting all helpers.

## Notebooks

`notebooks/` holds the Notebook Kit HTML sources corresponding to the Observable notebooks published on [observablehq.com/@shallowred](https://observablehq.com/@shallowred).

## License

[MIT](LICENSE) © [ShallowRed](https://github.com/ShallowRed)
