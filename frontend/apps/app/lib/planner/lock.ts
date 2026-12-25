const queues = new Map<string, Promise<unknown>>()

/**
 * Runs tasks with the same name one at a time. Browser tabs share storage, so on
 * web the lock also spans tabs where Web Locks are available (secure contexts).
 */
export function withPlannerLock<T>(name: "write" | "sync", task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks
  if (locks) return locks.request(`memoneo:planner:${name}`, task) as Promise<T>

  const result = (queues.get(name) ?? Promise.resolve()).then(task)
  queues.set(name, result.catch(() => undefined))
  return result
}
