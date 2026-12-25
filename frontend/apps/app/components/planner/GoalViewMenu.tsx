import { useAtom } from "jotai"
import { Eye, EyeOff } from "lucide-react-native"

import { showHiddenGoalsAtom } from "./goalViewState"
import { OptionsMenu } from "./OptionsMenu"

export function GoalViewMenu() {
  const [showHidden, setShowHidden] = useAtom(showHiddenGoalsAtom)
  return (
    <OptionsMenu
      label="Goal view options"
      options={[{
        label: showHidden ? "Don’t show hidden items" : "Show hidden items",
        icon: showHidden ? EyeOff : Eye,
        onPress: () => setShowHidden(!showHidden),
      }]}
    />
  )
}
