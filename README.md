# Blocks to Pybricks (SPIKE Prime)

Static site: block editor -> Pybricks Python -> upload to a hub over Web Bluetooth.

## Math formula block
Operators has a "ƒ" formula block. Click its formula to open the editor: type with suggestions, or use the
buttons (Basic, Rounding, Powers & roots, Trig, Compare & lists). The preview shows the formula in maths
notation, and mistakes are explained in plain words. `^` means power.

Variables are used by name. Any other name becomes a slot on the block (`a =`) for sensor, motor or
variable blocks. Everything from Python's math library works; functions the hub's `umath` lacks
(hypot, log10, sinh, gcd, factorial, comb, erf, gamma, ...) are added as small helpers only when used.
Trig uses radians, like Python: `sin(radians(30))`. `nextafter` and `ulp` are not available.

⚙ Settings (top bar, or ⚙ in the editor) can turn on templates, a "try it" calculator, and the
advanced functions and templates. Hidden functions still work when typed.

## Customizing the toolbox
"Customize" at the bottom of the left rail hides categories or single blocks you don't use
(right-click a block in the toolbox to hide just that one). The choice is saved in this browser;
blocks already in a program keep working. The ☰ button next to Center lines up the block stacks.

## Paths
The Paths category has one block, "run path plan". Click its pencil field to open the
Path Plotter (`plotter/path_plotter.html`, a copy of `Path Plotter FLL/path_plotter.html`)
inside the editor. Plan everything there (setup, paths, obstacles, simulate) and press Done.

The block keeps the plotter project and the code the plotter generates. The plotter's planner
and `robot = Robot(...)` go into the program header once (from the first plan block), and each
block runs its own paths where it sits. An action with the same name as a My Block (without
inputs) runs that My Block. The motor ports set in the plotter belong to the plan: don't use
them in other blocks. The background image is kept in this browser.

Other plan blocks are drawn faded (they don't run) and can be copied into the open plan from the
top bar. "Sections" hides plotter panels you don't use ("Simple" hides the tuning ones); hidden
panels keep their settings, and the choice is saved in this browser.

When the plotter changes, copy `path_plotter.html` into `plotter/` again.
Programs made with the older "set robot position" / "drive path" blocks still load and run.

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
