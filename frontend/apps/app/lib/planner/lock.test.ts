import { afterEach, describe, expect, it, vi } from "vitest"

import { withPlannerLock } from "./lock"

describe("withPlannerLock", () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it.each(["Web Locks", "the fallback queue"])("runs tasks one at a time with %s, also after a failure", async kind => {
    if (kind === "the fallback queue") vi.stubGlobal("navigator", {})
    const log: string[] = []
    const task = (name: string, fail = false) => withPlannerLock("write", async () => {
      log.push(`${name} start`)
      await new Promise(resolve => setTimeout(resolve, 5))
      log.push(`${name} end`)
      if (fail) throw new Error(name)
      return name
    })
    const results = await Promise.allSettled([task("a", true), task("b"), task("c")])
    expect(results.map(result => result.status)).toEqual(["rejected", "fulfilled", "fulfilled"])
    expect(log).toEqual(["a start", "a end", "b start", "b end", "c start", "c end"])
  })
})
