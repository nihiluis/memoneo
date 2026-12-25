import { useEffect, useState } from "react"

import { toDay } from "./dates"

/** The current day, which moves on while the planner stays open past midnight. */
export function useToday() {
  const [today, setToday] = useState(() => toDay(new Date()))

  useEffect(() => {
    const timer = setInterval(() => setToday(toDay(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])

  return today
}
