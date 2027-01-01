**DISCLAIMER: THIS PROJECT WAS GENERATED ALMOST COMPLETELY WITH AI, INCLUDING THE LICENSE AND README**

# BOOSTR Studio (SPIKE Prime): coach's guide

**B**uild · **O**rganize · **O**ptimize · **S**imulate · **T**est · **R**un. The Rockets' toolset 🚀

A block editor in the browser, in the style of the LEGO SPIKE app, for SPIKE Prime robots running
the **BOOSTR firmware**, **Pybricks** or the **LEGO firmware** (the one the SPIKE App 3 uses). Students build
with blocks (or write Python), and the site turns the program into Pybricks Python and sends it to the hub
over Bluetooth. Nothing needs installing on the students' computers.

> **New: the BOOSTR firmware.** BOOSTR Studio has its own Pybricks-based firmware for SPIKE Prime: 25
> program slots, live sensor and motor view while programs run, program names on the hub, a crash report
> for runs started on the hub, a choice of stop button, gyro calibration and saved settings for Python
> (`kv_get`/`kv_set`). Install it from [the install page](index.html#install-boostr) (or Settings ⚙ →
> *Install BOOSTR firmware…* in the app).

> **LEGO firmware support** is on by default. To turn it off, add `?lego=0` to the link
> (`https://…/index.html?lego=0`): the app then works with Pybricks hubs only (stock and BOOSTR).

---

## Before the season

### 1. Choose the firmware for each hub
Programs run on either firmware, and a team can mix them. The app finds out which one a hub has when it
connects. Students never choose a mode.

| | BOOSTR (recommended) | Pybricks | LEGO (SPIKE App 3) |
|---|---|---|---|
| Install / update | In this app: Settings ⚙ → **Install BOOSTR firmware…** (Chrome or Edge, USB cable). The hub needs stock Pybricks installed once first. Connecting tells you when the site has a newer version | [code.pybricks.com](https://code.pybricks.com): connect the hub, then "Install Pybricks firmware" | [the SPIKE App 3](https://spike.legoeducation.com): connect the hub and let it update |
| Hub name | Set while installing, or Settings ⚙ → **Rename …** / **hub programs → Rename hub…** (up to 15 letters) | Set while installing Pybricks | **hub programs → Rename hub…** in the app (or the SPIKE App) |
| Blocks | All of them | All of them | All except the Xbox controller, set stop button, center/Bluetooth button, battery voltage and motor load. These are hidden from the toolbox. |
| Programs kept on the hub | 25 slots, with their names: ▶ puts the program in the slot shown in the slot picker | The last one sent | 20 slots: ▶ puts the program in the slot shown in the slot picker |
| Live view (ports and sensors) | Any time, also while a program runs | Only while no program runs (the app sends a small live-view program) | Any time, without a program |
| Stop button | Settings ⚙ → **Stop button on …** (the hub remembers it) | The "set stop button" block | Always the center button |
| Also works with the SPIKE App lessons | No (put the LEGO firmware back first) | No (put the LEGO firmware back first) | Yes |

All three are fine for FLL. BOOSTR has every block and keeps all the missions on the hub. Stock Pybricks
has every block too. LEGO firmware needs no reinstalling if the team also uses the SPIKE App. **Installing
BOOSTR or Pybricks erases the programs on the hub** (not the ones in the app). Give each hub its own name
("Team 3 robot", ...), because the Connect list shows these names.

On first use the app shows a short setup (which firmware the hubs have, the team name, the robot's
ports). Learn → **Getting started** has the same for students: *Pick your firmware*, *Connect your hub*
and *What's different on LEGO firmware*.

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

### Tutorials
The **Learn** section on the home page has step-by-step tutorials, grouped by topic (Motors, Movement,
Control, Sensors, Operators, Variables & My Blocks, Pybricks, Paths, ...). Each one opens its own practice
program and a coach card that checks the blocks as students build: **Next** unlocks when the step is done.
Every step has a short part for beginners and a **More detail** part for experienced students. Progress is
kept per browser. The tutorial texts are in `tutorials.js` if you want to change them.
With a LEGO hub, tutorials for blocks it can't run are hidden and steps get a short yellow **LEGO firmware**
note where something works differently. With a LEGO or BOOSTR hub, the **Competition** section adds
*Missions in hub slots*.

### Building
- Blocks are grouped like in the SPIKE app (Motors, Movement, Light, Sound, Events, Control, Sensors,
  Operators, Variables, My Blocks), plus **Pybricks** and **Xbox controller** blocks.
- **Paths**: the "run path plan" block opens the Path Plotter. Draw the robot's route on the field,
  simulate it, press Done. The block then drives that route.
  - Inside the block, the plan reads like a program: **follow segment 1**, **start routine grab_arm**,
    **follow segment 2**, ... A segment is the driving between two stops or routines. The steps come from
    the plotter, so they can't be dragged or edited as blocks. Click one to open the plotter with it lit up.
  - **Routines**: double-click a point in the plotter (or the Start or End) to give it blocks, and name
    them in the hat at the top. **Run in parallel** means the robot keeps driving while they run ("start
    routine"). **Run and wait** means the robot stops until they finish ("run routine").
  - The plotter's **Program** list (Paths tab) shows the same steps. The field shows segment numbers and
    badges at the routines: ∥ runs in parallel, ■ waits.
  - While the program runs, the step the robot is on lights up (needs ⚙ **Log every block**, on by
    default).
- **ƒ formula block** (Operators): type a math formula instead of nesting many operator blocks. It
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
4. **⇡** (green, next to *live*) deploys: it sends the program to the hub **without running it** (into the
   slot picker's slot; on stock Pybricks it becomes the hub's one program). Start it with the hub's buttons.

**🏆 Competition plan** (top bar, next to Robot setup) is the list of missions a team runs at a match, in
order. Drag programs from *Programs* into *Run order* and drag them up and down (or use + add, ▲ ▼, ✕).
It is kept in this browser, like the robot setup. **Deploy to hub** wipes every slot of the hub, then
puts mission 1 in slot 0, mission 2 in slot 1, and so on, without running them, and selects slot 0. At
the table the hub's right button goes to the next mission and the center button starts it. It needs a
hub with slots (BOOSTR or LEGO firmware).

On a **BOOSTR** or **LEGO hub**, the console header also shows the **slot picker** (`slot ◀ 3 ▶`), the
battery % and **hub programs**:
- ▶ puts the program in the picker's slot and runs it. The picker follows the hub's left/right buttons,
  and its own ◀ ▶ can choose an empty slot (the hub's buttons skip empty ones). If the slot holds a
  different program from this app, ▶ asks before replacing it.
- **hub programs** lists what ▶ put in each slot: run one, clear one, or rename the hub. At the table,
  students pick the slot on the hub and start it with the center button, with no laptop. A BOOSTR hub
  keeps the names itself, so its list also shows programs sent from other computers.
- **Wipe all programs on …** (Settings ⚙, or **WIPE ALL…** in hub programs) empties every slot.

Only on **BOOSTR**:
- When a program started from the hub's buttons ends with an error, the hub keeps the report. The next
  time the app connects, the console shows it once.
- Settings ⚙ → **Stop button on …** chooses which hub button stops a program. Live view has a
  **calibrate gyro** button (keep the hub still).

Only on **LEGO**:
- The center button always stops a program, and driving uses the app's own gyro control, so turns can
  land a degree or two differently than on Pybricks.
- A program with blocks the hub can't run gets ⚠ warnings, and ▶ explains what to change.
- **⋮ > Download for SPIKE App** (home page) makes one `.py` to paste into the SPIKE App.

### Moving toward Python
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
the console on every run, the block log, and the formula block options. With LEGO support on, also the
firmware to assume before a hub connects, and whether ▶ asks before replacing a program in a slot.
Settings are kept per browser. The list below them has **Install BOOSTR firmware…** and, with a hub
connected, **Wipe all programs on …**, and on BOOSTR **Rename …** and **Stop button on …**.

---

## Troubleshooting

| Problem | Try |
|---|---|
| Hub isn't in the Connect list | Hub switched on and not connected to another computer or app? Bluetooth on? LEGO hubs don't show up if the link has `?lego=0` |
| LEGO hub connects, then "The hub did not answer" | Close the SPIKE App on **every** device (phones and tablets too), restart the hub, then connect again |
| An old LEGO hub (SPIKE App 2, Robot Inventor) isn't found | Update it in the SPIKE App 3, or install Pybricks |
| Blocks are missing from the toolbox | The connected hub runs LEGO firmware, which can't run them. Connect a Pybricks hub to get them back. Customize can't show them on LEGO |
| ▶ stops before uploading, on a LEGO hub | The program uses a block the LEGO hub can't run (it has a ⚠). The console says which and selects it. Take it out, or run on a Pybricks hub |
| ▶ put the program in the wrong slot (LEGO) | Check the slot picker next to the hub name before pressing ▶. **hub programs** shows what is in each slot |
| "The hub ran out of memory" (LEGO) | The LEGO hub compiles the program itself. Switch off the block log (Settings → Hub), or split the program |
| "Web Bluetooth is not available" | Use Chrome or Edge, through the https link |
| A team doesn't have the latest version | Compare the **Version** at the bottom of the home page with yours; press **Ctrl + F5** (Mac: Cmd + Shift + R) |
| Programs disappeared | Same computer, same browser, same link? Otherwise *Import or restore* their latest backup |
| "The program could not be compiled" | Read the explanation in the console; it names the line and how to fix it |
| Robot keeps running after a crash | Press **■**, or the hub's center button |
| **hub programs** is empty after installing BOOSTR | Installing erases the hub. Press ▶ in each mission program again (pick the slot first) |
| Clearing a slot, wipe all or calibrate gyro doesn't work (BOOSTR) | The hub refuses these while a program runs. Press **■** or the hub's stop button, then try again |
| Calibrate gyro fails or the heading drifts (BOOSTR) | Put the hub flat on the table and don't touch it for a few seconds while it calibrates |
| Installing BOOSTR: the hub isn't in the USB list | Put it in update mode again (hold the Bluetooth button while plugging in the cable). On Windows, install the WinUSB driver once with Zadig (the installer explains how) |
| Installing BOOSTR says to install stock Pybricks first | That hub has the LEGO firmware. Install Pybricks once at [code.pybricks.com](https://code.pybricks.com), then install BOOSTR |
| Turns or path plans land differently on a LEGO hub | Learn → Paths → *Tune paths for your hub*. Tune on the hub you compete with |

---

## License
This project's own code is © 2026 Oliver Burkart, under the [MIT License](LICENSE.md): anyone may use,
copy, change and share it, as long as the copyright notice stays in.

Third-party code in `vendor/` keeps its own license (details in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)):
- Blockly (Apache-2.0)
- mpy-cross v6 WebAssembly build, fork of @pybricks/mpy-cross-v6 (MIT)

The BOOSTR firmware in `firmware/` is a build of Pybricks (MIT) and contains BTstack, whose licence
allows only personal, non-commercial use. It is free, and may not be sold. Details in
[firmware/NOTICES.md](firmware/NOTICES.md).
