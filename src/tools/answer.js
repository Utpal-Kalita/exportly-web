/* The worker's side of run.js: jobs by name. A job gets its input and a function to report progress from 0 to 1. */
export function answer(jobs) {
  self.onmessage = async ({ data: { id, job, input } }) => {
    try { self.postMessage({ id, result: await jobs[job](input, (progress) => self.postMessage({ id, progress })) }); } catch (err) {
      const memory = err instanceof RangeError;
      self.postMessage({ id, error: memory ? 'There is not enough memory for this. Try fewer or smaller files.' : err.message });
    }
  };
}
