export function runPython(code, exercise = '', timeout = 20000, onStatus = () => {}) {
  let cancelRun;
  const promise = new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./python-worker.js', import.meta.url), { type: 'module' });
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      worker.terminate();
      reject(new Error('The run timed out. Check for an infinite loop and try again.'));
    }, timeout);
    const finish = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = ({ data }) => {
      if (data.status) {
        onStatus(data.status);
        return;
      }
      if (settled) return;
      settled = true;
      finish();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = (event) => {
      if (settled) return;
      settled = true;
      finish();
      reject(new Error(`Unable to start Python: ${event.message}`));
    };
    cancelRun = () => {
      if (settled) return;
      settled = true;
      finish();
      const cancellation = new Error('Execution stopped.');
      cancellation.name = 'AbortError';
      reject(cancellation);
    };
    worker.postMessage({ code, exercise });
  });
  promise.cancel = () => cancelRun?.();
  return promise;
}
