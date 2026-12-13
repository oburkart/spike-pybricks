# Blocks to Pybricks (SPIKE Prime)

Static site: block editor -> Pybricks Python -> upload to a hub over Web Bluetooth.

## Run locally
1. Run `setup-vendor.bat` once (needs Node.js and Git). It downloads Blockly and the mpy-cross compiler into `vendor/`.
2. `python -m http.server 8000` and open http://localhost:8000

## Deploy to GitHub Pages
Commit everything including `vendor/` and `.nojekyll`, push, then
Settings > Pages > Deploy from branch > main / (root).
Web Bluetooth works on https (Pages) and on localhost, in Chrome and Edge only.

## Third-party code (in vendor/)
- Blockly (Apache-2.0)
- mpy-cross v6 WebAssembly build, fork of @pybricks/mpy-cross-v6 (MIT)
