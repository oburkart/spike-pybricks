/* In-browser MicroPython compiler (mpy-cross ABI v6, WebAssembly).
   Self-hosted build in vendor/mpy-cross (run setup-vendor.bat). Fork of @pybricks/mpy-cross-v6, MIT. */
const MPY_JS   = './vendor/mpy-cross/index.js';
const MPY_WASM = 'vendor/mpy-cross/mpy-cross-v6.wasm';
let _compile = null;

const withTimeout = (p, ms, what) => Promise.race([
  p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out after ' + ms / 1000 + ' s')), ms))
]);

async function loadMpy() {
  if (_compile) return _compile;
  const mod = await withTimeout(import(MPY_JS), 15000, 'Loading the compiler');
  if (typeof mod.compile !== 'function') throw new Error('Compiler module has no compile() export.');
  _compile = mod.compile;
  return _compile;
}

async function compilePy(source, fileName) {
  const compile = await loadMpy();
  const res = await withTimeout(compile(fileName || 'main.py', source, null, MPY_WASM), 30000, 'Compiling');
  const mpy = res && (res.mpy || (res instanceof Uint8Array ? res : null));
  if (!mpy || (res.status !== undefined && res.status !== 0)) {
    const msg = ((res && res.err) || []).join('\n') || ((res && res.out) || []).join('\n') || 'unknown compile error';
    throw new Error('Compile error:\n' + msg);
  }
  return mpy;
}
