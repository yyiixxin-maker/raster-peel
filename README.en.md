# Raster Peel

A CPU rasterizer with an interactive explanation for each pixel. [Open the viewer](https://yyiixxin-maker.github.io/raster-peel/) or [download the offline version](https://github.com/yyiixxin-maker/raster-peel/raw/refs/heads/main/docs/index.html) and choose **English**. [中文](README.md) · [Pipeline notes](PIPELINE.md)

[![A procedural lighthouse island with pixel history](docs/preview.png)](https://yyiixxin-maker.github.io/raster-peel/)

Drag to orbit. Click a pixel or use the arrow keys. The inspector shows the final color, sample locations, visible triangle, original vertex weights and the depth history in submission order. Compare the four samples at the red and white boundary. Switch to **Perspective tiles** and toggle **Correct UVs** to expose a texture seam.

![Shaded, wire, normals, depth and overdraw](docs/passes.png)

All 5,459 triangles in the island are built in [TypeScript](src/scenes.ts). The browser displays a computed pixel array. Clipping, visibility and shading can run without a DOM, a graphics library or a GPU API.

```sh
npm ci
npm test
npm run build
npm run passes
npm run passes -- models/buoy.obj
```

Use Node 22.2 or newer. Open `docs/index.html` directly. The last two commands render five views into `dist/passes.png` and `dist/import.png` using Node's built-in compression routines. The optional Playwright workflow is `python tools/check_ui.py` with Playwright and Chromium installed.

Local OBJ import accepts positions, texture coordinates, positive and negative indices, and convex faces up to 2 MB and 12,000 triangles. Materials are built in, shading is flat, and geometry is opaque and two-sided. The interactive camera uses a reduced resolution while moving. Release it for the full sample pattern.
