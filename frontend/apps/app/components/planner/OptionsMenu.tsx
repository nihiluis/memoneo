import { Ellipsis, type LucideIcon } from "lucide-react-native"
import { Pressable } from "react-native"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reusables/DropdownMenu"
import { MText } from "@/components/reusables/MText"

export type MenuOption = { label: string; icon: LucideIcon; destructive?: boolean; onPress: () => void }

type OptionsMenuProps = { label: string; options: MenuOption[]; disabled?: boolean }

/** Three dots that open a list of actions. */
export function OptionsMenu({ label, options, disabled }: OptionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          disabled={disabled}
        >
          <Ellipsis size={18} color="#a1a1aa" />
        </Pressable>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {options.map(({ label: optionLabel, icon: Icon, destructive, onPress }) => (
          <DropdownMenuItem
            key={optionLabel}
            accessibilityRole="button"
            className="hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
            onPress={onPress}
          >
            <Icon size={18} color={destructive ? "#ef4444" : "#a1a1aa"} />
            <MText className={destructive ? "text-red-500" : undefined}>{optionLabel}</MText>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
