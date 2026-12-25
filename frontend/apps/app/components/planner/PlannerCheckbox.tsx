import { Check } from "lucide-react-native"
import { Pressable, View } from "react-native"

type PlannerCheckboxProps = {
  label: string
  checked: boolean
  disabled: boolean
  onPress: () => void
}

export function PlannerCheckbox({ label, checked, disabled, onPress }: PlannerCheckboxProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      className="h-10 w-10 items-center justify-center rounded-full hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
      disabled={disabled}
      onPress={onPress}
    >
      <View
        className={`h-5 w-5 items-center justify-center rounded-full border-2 border-muted-foreground ${checked ? "bg-muted-foreground" : ""}`}
      >
        {checked && <Check size={12} color="#ffffff" strokeWidth={3} />}
      </View>
    </Pressable>
  )
}
