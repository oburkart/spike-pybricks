# BOOSTR firmware: licenses and notices

`boostr-primehub-f4.zip` is the BOOSTR firmware for the LEGO SPIKE Prime hub. It is a modified build of
the Pybricks firmware (https://github.com/pybricks/pybricks-micropython). It is shared free of charge,
for personal and non-commercial use, for FIRST LEGO League teams.

The zip includes `ReadMe_OSS.txt`, which has the full text of every license below and all the copyright
notices. The main components:

| Component | License | Copyright |
|---|---|---|
| Pybricks (pbio, pbdrv, pbsys, the `pybricks` Python modules) | MIT | The Pybricks Authors |
| MicroPython | MIT | Damien P. George, Paul Sokolovsky and others |
| BTstack (Bluetooth stack) | BSD-style with a non-commercial clause (below) | BlueKitchen GmbH; Matthias Ringwald |
| STM32 drivers (HAL, USB device library) | BSD-5-Clause (STMicroelectronics), ST SLA0044: may only run on STMicroelectronics chips, which the SPIKE Prime hub uses | STMicroelectronics |
| CMSIS | Apache-2.0 | Arm Limited |
| Contiki (protothreads, event timers) | BSD-3-Clause | Swedish Institute of Computer Science; Adam Dunkels |
| Smaller parts | MIT, BSD-3-Clause, CC-BY-SA-4.0, public domain, freeware (see `ReadMe_OSS.txt`) | Their authors |

No part is under the GPL or LGPL, so publishing the firmware doesn't require publishing its source code.

The BOOSTR changes are © 2026 Oliver Burkart, under the MIT License, like Pybricks.

**Source code:** the firmware is built from https://github.com/pybricks/pybricks-micropython with the BOOSTR
changes on top. The BOOSTR changes are not published yet.

## No charge, no commercial use

The firmware contains BTstack, whose license only allows use and redistribution "solely for personal
benefit and not for any commercial purpose or for monetary gain". So this firmware may not be sold, or
used or shared for any commercial purpose. The Pybricks project says the same about every Pybricks
firmware build (see its `LICENSE`).

## BTstack license

```text
Copyright (C) 2014-2021 BlueKitchen GmbH
Copyright (C) 2009-2012 by Matthias Ringwald
All rights reserved

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holders nor the names of
   contributors may be used to endorse or promote products derived
   from this software without specific prior written permission.
4. Any redistribution, use, or modification is done solely for
   personal benefit and not for any commercial purpose or for
   monetary gain.

THIS SOFTWARE IS PROVIDED BY BLUEKITCHEN GMBH AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS
FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL BLUEKITCHEN
GMBH OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT,
INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING,
BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS
OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED
AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF
THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF
SUCH DAMAGE.
```

## Not endorsed

This firmware is not made, endorsed or supported by the Pybricks authors, BlueKitchen GmbH or the LEGO
Group. For help, contact the maintainers of BOOSTR Studio. LEGO® and SPIKE™ are trademarks of the LEGO
Group.
