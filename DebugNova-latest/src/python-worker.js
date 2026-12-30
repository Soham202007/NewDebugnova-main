import runner from './runner.py?raw';

let python;
self.onmessage = async ({ data }) => {
  try {
    if (!python) {
      self.postMessage({ status: 'loading' });
      const url = new URL(`${import.meta.env.BASE_URL}pyodide/pyodide.mjs`, self.location.origin).href;
      const { loadPyodide } = await import(/* @vite-ignore */ url);
      python = await loadPyodide({ indexURL: new URL(`${import.meta.env.BASE_URL}pyodide/`, self.location.origin).href });
    }
    self.postMessage({ status: 'running' });
    python.globals.set('payload_json', JSON.stringify(data));
    const result = JSON.parse(await python.runPythonAsync(runner));
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: `Python runtime failed: ${error.message}` });
  }
};
