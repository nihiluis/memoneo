import { Check, Minus } from "lucide-react-native"
import { Pressable, View } from "react-native"

export function TransferCheckbox({
  label,
  checked,
  disabled,
  onPress,
}: {
  label: string
  checked: boolean | "mixed"
  disabled: boolean
  onPress: () => void
}) {
  const Icon = checked === "mixed" ? Minus : Check

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      disabled={disabled}
      onPress={onPress}
      className="h-10 w-10 items-center justify-center rounded-md hover:bg-muted disabled:opacity-40"
    >
      <View
        className={`h-5 w-5 items-center justify-center rounded border ${
          checked ? "border-foreground" : "border-border"
        }`}
      >
        {checked && <Icon size={14} color="#71717a" strokeWidth={3} />}
      </View>
    </Pressable>
  )
}
