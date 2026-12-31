/* Work in the background. A worker starts with its first job, or earlier with start(). */
const STOPPED = 'This could not be finished. Reload the page and try again, or use a smaller file.';

export function runner(address) {
  let worker = null;
  let last = 0;
  const pending = new Map();
  function stop(problem) {
    if (worker) worker.terminate();
    worker = null;
    for (const { reject } of pending.values()) reject(new Error(problem));
    pending.clear();
  }
  function start() {
    if (worker) return;
    worker = new Worker(address, { type: 'module' });
    worker.onmessage = ({ data: { id, result, error, progress } }) => {
      const waiting = pending.get(id);
      if (!waiting) return;
      if (progress !== undefined) { waiting.onProgress(progress); return; }
      pending.delete(id);
      if (error) waiting.reject(new Error(error)); else waiting.resolve(result);
    };
    worker.onerror = () => stop(STOPPED);
  }
  function run(job, input, onProgress = () => {}) {
    start();
    last += 1;
    const id = last;
    worker.postMessage({ id, job, input });
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject, onProgress }));
  }
  return { run, start, stop };
}
