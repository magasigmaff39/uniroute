/**
 * The promise's own result when it settles within `ms`; otherwise a rejection with the code 'DEADLINE'.
 * The late promise is left to finish on its own: its result is dropped, its failure is not reported.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {string} [label]  what was waited for — for the error message
 * @returns {Promise<T>}
 */
export function withDeadline(promise, ms, label = 'operation') {
  let timer;
  const late = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`${label}: no answer in ${Math.round(ms / 1000)} s`), { code: 'DEADLINE' })), ms);
  });
  // A failure that comes after the deadline has nobody to catch it.
  Promise.resolve(promise).catch(() => {});
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
