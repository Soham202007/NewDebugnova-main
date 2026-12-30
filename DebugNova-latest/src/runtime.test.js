import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPython } from './runtime.js';

class MockWorker {
  static current;

  constructor() {
    MockWorker.current = this;
  }

  postMessage(message) {
    this.request = message;
  }

  terminate() {
    this.terminated = true;
  }
}

test('reports runtime status messages and terminates a completed worker', async () => {
  globalThis.Worker = MockWorker;
  const statuses = [];
  const run = runPython('print(1)', '', 1000, (status) => statuses.push(status));
  MockWorker.current.onmessage({ data: { status: 'loading' } });
  MockWorker.current.onmessage({ data: { status: 'running' } });
  MockWorker.current.onmessage({ data: { result: { output: '1\n' } } });

  assert.deepEqual(await run, { output: '1\n' });
  assert.deepEqual(statuses, ['loading', 'running']);
  assert.equal(MockWorker.current.terminated, true);
});

test('cancels and terminates an active worker with an AbortError', async () => {
  globalThis.Worker = MockWorker;
  const run = runPython('while True: pass');
  const rejected = assert.rejects(run, (error) => error.name === 'AbortError');
  run.cancel();

  await rejected;
  assert.equal(MockWorker.current.terminated, true);
});

test('terminates a worker when the execution timeout expires', async () => {
  globalThis.Worker = MockWorker;
  const run = runPython('while True: pass', '', 5);

  await assert.rejects(run, /timed out/i);
  assert.equal(MockWorker.current.terminated, true);
});
