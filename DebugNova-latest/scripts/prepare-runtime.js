import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const destination = join('public', 'pyodide');
await mkdir(destination, { recursive: true });
for (const file of ['pyodide.mjs', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  await copyFile(join('node_modules', 'pyodide', file), join(destination, file));
}
