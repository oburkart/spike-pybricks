# Third-party notices

This site is an independent project. It bundles two third-party libraries (in `vendor/`), hosts the
BOOSTR firmware (a Pybricks build, in `firmware/`), talks to hubs running Pybricks or the LEGO firmware,
and mentions some trademarks. Details for each are below. The project's own code is under the MIT
License, see [LICENSE.md](LICENSE.md).

| Component | Where | Licence | Copyright |
|---|---|---|---|
| Blockly 10 (block editor) | `vendor/blockly/` | Apache License 2.0 | Google LLC |
| mpy-cross v6 (MicroPython compiler, WebAssembly build) | `vendor/mpy-cross/` | MIT | The Pybricks Authors; Damien P. George |
| BOOSTR firmware (Pybricks fork, runs on the hub) | `firmware/boostr-primehub-f4.zip` | MIT, plus the licences of the libraries built into it, incl. BTstack (non-commercial) | The Pybricks Authors; Damien P. George; BlueKitchen GmbH; others |
| Pybricks firmware (runs on the hub) | not included | MIT | The Pybricks Authors |

---

## Blockly

- Source: https://github.com/google/blockly (now maintained by the Raspberry Pi Foundation)
- Version: 10.x, installed from npm by `setup-vendor.bat`
- Files: `vendor/blockly/blockly_compressed.js`, `blocks_compressed.js`, `python_compressed.js`, `msg/en.js`
- Licence: **Apache License, Version 2.0**. Full text: https://www.apache.org/licenses/LICENSE-2.0 and
  `vendor/blockly/LICENSE.txt`.

Copyright Google LLC. Licensed under the Apache License, Version 2.0 (the "License"); you may not use these
files except in compliance with the License. Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS
OF ANY KIND, either express or implied. See the License for the specific language governing permissions and
limitations under the License.

Blockly is used unmodified. The custom blocks, theme and toolbox of this site are separate files
(`blocks.js`, `toolbox.js`, `app.js`, ...) that use Blockly's public API.

## mpy-cross v6 (WebAssembly)

- Source: https://github.com/code4fukui/mpy-cross-v6, a fork of the Pybricks build of MicroPython's
  `mpy-cross` (https://github.com/pybricks/pybricks-micropython, npm package `@pybricks/mpy-cross-v6`)
- Files: `vendor/mpy-cross/` (used unmodified)
- Licence: **MIT**, copyright (c) 2020-2022 The Pybricks Authors and (c) 2013-2022 Damien P. George.
  The full licence text is included at `vendor/mpy-cross/LICENSE.txt`.

## Pybricks

- The Pybricks firmware (https://github.com/pybricks/pybricks-micropython, MIT, © The Pybricks Authors)
  is **not included** in this site. Each user installs it on their hub from https://code.pybricks.com.
- `hub.js` is this project's own implementation of the Pybricks Bluetooth protocol, written from the
  public Pybricks BLE profile (https://github.com/pybricks/technical-info, MIT). It uses the protocol's
  service and characteristic IDs; no Pybricks source code is copied.
- The programs the site generates call the Pybricks Python API (`pybricks.hubs`, `pybricks.pupdevices`,
  ...). Writing code that uses an API does not copy the Pybricks software.

## BOOSTR firmware

- `firmware/boostr-primehub-f4.zip` is a modified build of the Pybricks firmware, made for this site.
  `flasher.js` installs it on the hub over USB. The BOOSTR changes are © 2026 Oliver Burkart (MIT).
  It is built from https://github.com/pybricks/pybricks-micropython; the BOOSTR changes are not published yet.
- The firmware contains MicroPython (MIT), **BTstack** (© BlueKitchen GmbH, BSD-3-Clause with a
  non-commercial clause) and the other libraries in Pybricks' `lib/` folder. `ReadMe_OSS.txt` in the zip
  lists them all with their licences, and [firmware/NOTICES.md](firmware/NOTICES.md) has the BTstack
  licence in full.
- Because of BTstack's licence, the firmware is shared **free of charge, for personal and non-commercial
  use only**. It may not be sold or used for any commercial purpose.

This project is **not made, endorsed or supported by the Pybricks authors**. "Pybricks" is used only to
say which firmware the site works with. For help with this site, contact its maintainers, not Pybricks.

## Trademarks

- LEGO®, the LEGO logo and SPIKE™ are trademarks of the LEGO Group, which does not sponsor, authorize or
  endorse this site.
- FIRST® and FIRST® LEGO® League are trademarks of FIRST (For Inspiration and Recognition of Science and
  Technology), which does not sponsor, authorize or endorse this site.
- Xbox is a trademark of the Microsoft group of companies.
- Other names are trademarks of their owners and are used only to describe compatibility.

## This project's own code

Everything outside `vendor/` (the app, its blocks, the code generator, the tutorials, the path planner and
the Path Plotter page) is © 2026 Oliver Burkart and licensed under the MIT License: see
[LICENSE.md](LICENSE.md).
