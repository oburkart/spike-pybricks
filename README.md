**DISCLAIMER: THIS PROJECT WAS GENERATED ALMOST COMPLETELY WITH AI, INCLUDING THE LICENCE AND README**

# Blocks to Pybricks (SPIKE Prime): coach's guide

A block editor in the browser, in the style of the LEGO SPIKE app, for robots running **Pybricks**.
Students build with blocks (or write Python), and the site turns the program into Pybricks Python and
sends it to the hub over Bluetooth. Nothing needs installing on the students' computers.

---

## Before the season

### 1. Put Pybricks on every hub
The hubs need the **Pybricks firmware** instead of the LEGO firmware. Install it from
[code.pybricks.com](https://code.pybricks.com) (connect the hub, then follow "Install Pybricks firmware").
The Pybricks site also explains how to put the LEGO firmware back if a hub needs the SPIKE app again.
Give each hub its own name while installing ("Team 3 robot", ...): the Connect list shows these names.

### 2. Check the computers
- **Chrome or Edge** on Windows, Mac, Linux or a Chromebook. Safari, Firefox and iPads can't do Web
  Bluetooth, so they can build programs but can't run them on a hub.
- The computer needs Bluetooth turned on.

### 3. Give the teams the link
The site is hosted on GitHub Pages (Settings > Pages > Deploy from branch > main / root). Share that
https link. It must be https (or localhost), or Bluetooth won't work.

---

## Students' work: where it lives and how to keep it safe

**Programs are saved in the browser on that computer**, automatically, as students work. They are
**not** in the cloud. They are lost when someone:
- clears the browser's data or history ("cookies and site data"),
- uses a different computer, a different browser, or a guest / incognito window,
- uses a school computer that resets itself.

Ways to protect them, from simplest to most automatic:

| | What it does | Good for |
|---|---|---|
| **Back up all programs** (home page) | Downloads one `.json` file with every program | Weekly backups; moving to a new computer; you collecting team work |
| **Import or restore** (home page) | Opens a `.py` file, a single program backup, or an all-programs backup | Restoring; sharing programs between computers |
| **Autosave folder** (home page, Chrome/Edge) | Saves every program into a folder on the computer, as `.json` and `.py`, every time it changes | Team laptops that stay with the team; a OneDrive / Google Drive synced folder gives cloud backup |
| **⋮ > Backup (.json)** on a program | One program only | Sending one program to another team member |

- The home page shows a **yellow reminder** when programs have changed and haven't been backed up for a
  week (or never). It doesn't appear when an autosave folder is set. It can be turned off in Settings.
- Restoring **never overwrites newer work**: a program that is newer in the browser than in the backup is
  kept. Restoring the same backup twice is harmless.
- Programs keep their identity across backups, so programs that use other programs (see "Sharing
  code between programs") still work after a restore on another computer.

**Suggested routine:** one student per team presses *Back up all programs* at the end of each meeting
and puts the file in the team's shared drive. On competition day, bring a backup on a USB stick.

---

## What to show the teams

### Building
- Blocks are grouped like in the SPIKE app (Motors, Movement, Light, Sound, Events, Control, Sensors,
  Operators, Variables, My Blocks), plus **Pybricks** and **Xbox controller** blocks.
- **Paths**: the "run path plan" block opens the Path Plotter. Draw the robot's route on the field,
  simulate it, press Done. The block then drives that route.
- **ƒ formula block** (Operators): type a maths formula instead of nesting many operator blocks. It
  explains mistakes in plain words.
- **Customize** (bottom of the left rail) hides categories or blocks a team doesn't need yet. That's handy
  for beginners. Right-click a toolbox block to hide just that one.

### Editing shortcuts
| Do this | To |
|---|---|
| **Shift + click** blocks | Select several blocks |
| **Shift + drag** on empty canvas | Select every block inside a box |
| **Right-click** a selected block | Duplicate, disable, collapse, comment or delete all selected blocks |
| Right-click > **Separate from stack** | Pull blocks out without the blocks below or inside them; the gap closes |
| **Ctrl + drag** (Mac: **Option + drag**) | The same, while dragging the blocks away |
| **Delete** / **Backspace** | Delete the selected block(s) |
| **Ctrl + Z** / **Ctrl + Y** | Undo / redo (also the arrow buttons at the bottom) |
| **Ctrl + mouse wheel**, or pinch | Zoom; the plain wheel scrolls |
| ☰ button (bottom left) | Line up all the block stacks |

### Running
1. **Connect** (top left), then choose the hub.
2. **▶** compiles the program and runs it on the hub. **■** stops it.
3. The **Hub console** shows what the program prints. When something goes wrong, it explains the error
   in plain words and points at the line of code.

### Moving towards Python
- **</>** opens the Python panel: the program as Pybricks Python, live. Students can edit the text and
  press *Apply to blocks*, or type one line of Python to add it as a block.
- On the home page, **⋮ > Convert to Python program** makes a Python copy of a block program. Python
  programs open in a code editor with error highlighting. *Convert to blocks* works for code that
  matches the blocks.

### Sharing code between programs
A program can **import** another one (My Blocks > "import program"). Use **Public items…** (top bar) to
choose which variables, lists and My Blocks other programs may use. This lets a team keep shared
"drive straight" or "turn" My Blocks in one program and use them in every mission.

### Settings (⚙, top right)
Team name on the home page, cards or list, sort order, program previews, open the last program at
start, backup reminder, grid and snapping, starting zoom, open the Python panel automatically, clear
the console on every run, and the formula block options. Settings are kept per browser.

---

## Troubleshooting

| Problem | Try |
|---|---|
| Hub isn't in the Connect list | Hub switched on and not connected to another computer or app? Bluetooth on? Pybricks firmware installed? |
| "Web Bluetooth is not available" | Use Chrome or Edge, through the https link |
| A team doesn't have the latest version | Compare the **Version** at the bottom of the home page with yours; press **Ctrl + F5** (Mac: Cmd + Shift + R) |
| Programs disappeared | Same computer, same browser, same link? Otherwise *Import or restore* their latest backup |
| "The program could not be compiled" | Read the explanation in the console; it names the line and how to fix it |
| Robot keeps running after a crash | Press **■**, or the hub's center button |

---

## For you: updating the site

- **Publish changes:** run `push.bat` (optionally with a message: `push.bat new mission blocks`). It
  stamps the version shown on the home page with the date and time (`version.js`), then commits
  everything and pushes. GitHub Pages updates within a minute or two.
- **Screenshots** named `Screenshot*.png` are never pushed (`.gitignore`).
- **Home page pictures (optional):** `img/hero.jpg` (wide banner photo, about 1600×450) and `img/logo.png`
  (square team or club logo). Without them the page uses its built-in design.
- **Run locally:** run `setup-vendor.bat` once (needs Node.js and Git; downloads Blockly and the mpy-cross
  compiler into `vendor/`), then `python -m http.server 8000` and open http://localhost:8000.
- **Path Plotter:** when `Path Plotter FLL/path_plotter.html` changes, copy it into `plotter/` again.
  The plotter's background image and panel choices are kept per browser.
- `vendor/` and `.nojekyll` must stay in the repository for GitHub Pages.

## Third-party code (in vendor/)
- Blockly (Apache-2.0)
- mpy-cross v6 WebAssembly build, fork of @pybricks/mpy-cross-v6 (MIT)
