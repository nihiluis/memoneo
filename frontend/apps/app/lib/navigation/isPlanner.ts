/** True when the focused route is the planner (`(tabs)/planner`). */
export function isFocusedRoutePlanner(segments: readonly string[]): boolean {
  return segments[0] === "(tabs)" && segments[1] === "planner"
}
