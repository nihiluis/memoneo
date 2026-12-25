import { useAtom } from "jotai"
import { Eye, EyeOff } from "lucide-react-native"

import { showCompletedGoalsAtom } from "./goalViewState"
import { OptionsMenu } from "./OptionsMenu"

export function GoalViewMenu() {
  const [showCompleted, setShowCompleted] = useAtom(showCompletedGoalsAtom)
  return (
    <OptionsMenu
      label="Goal view options"
      options={[{
        label: showCompleted ? "Hide completed" : "Show completed",
        icon: showCompleted ? EyeOff : Eye,
        onPress: () => setShowCompleted(!showCompleted),
      }]}
    />
  )
}
