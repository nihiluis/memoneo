import { useAtom } from "jotai"
import { Eye, EyeOff } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"

import { showHiddenGoalsAtom } from "./goalViewState"
import { OptionsMenu } from "./OptionsMenu"

export function GoalViewMenu() {
  const { t } = useI18n()
  const [showHidden, setShowHidden] = useAtom(showHiddenGoalsAtom)
  return (
    <OptionsMenu
      label={t("planner.goalViewOptions")}
      options={[{
        label: showHidden ? t("planner.hideHiddenItems") : t("planner.showHiddenItems"),
        icon: showHidden ? EyeOff : Eye,
        onPress: () => setShowHidden(!showHidden),
      }]}
    />
  )
}
