import { useQuery } from "@tanstack/react-query"

import { listPlannerItems } from "./storage"

export const PLANNER_ITEMS_QUERY_KEY = ["planner-items"] as const
export const PLANNER_SYNC_QUERY_KEY = ["planner-sync"] as const

export function usePlannerItemsQuery() {
  return useQuery({
    queryKey: PLANNER_ITEMS_QUERY_KEY,
    queryFn: listPlannerItems,
    networkMode: "always",
  })
}
