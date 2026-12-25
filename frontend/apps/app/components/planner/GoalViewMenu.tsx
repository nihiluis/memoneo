import { useAtom } from "jotai"
import { Eye, EyeOff } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"

import { showCompletedGoalsAtom } from "./goalViewState"
import { OptionsMenu } from "./OptionsMenu"

export function GoalViewMenu() {
  const { t } = useI18n()
  const [showCompleted, setShowCompleted] = useAtom(showCompletedGoalsAtom)
  return (
    <OptionsMenu
      label={t("planner.goalViewOptions")}
      options={[{
        label: showCompleted ? t("planner.hideCompleted") : t("planner.showCompleted"),
        icon: showCompleted ? EyeOff : Eye,
        onPress: () => setShowCompleted(!showCompleted),
      }]}
    />
  )
}
