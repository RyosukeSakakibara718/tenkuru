// One queue per library, shared between edits and network synchronization.
const queues = new Map();
export function serializeLibrary(
  owner,
  work,
  locks = globalThis.navigator?.locks,
) {
  if (locks) return locks.request("tenkuru-library:" + owner, work);
  const previous = queues.get(owner) || Promise.resolve();
  const next = previous.catch(() => {}).then(work);
  queues.set(owner, next);
  next
    .finally(() => {
      if (queues.get(owner) === next) queues.delete(owner);
    })
    .catch(() => {});
  return next;
}
