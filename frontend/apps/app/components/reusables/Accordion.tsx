import { ChevronDown, ChevronRight } from "lucide-react-native"
import { type ReactNode, useState } from "react"
import { Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { cn } from "@/lib/reusables/utils"

type AccordionProps = {
  title: string
  /** Shown at the end of the header. */
  detail?: string
  accessibilityLabel?: string
  className?: string
  titleClassName?: string
  children: ReactNode
}

/** A header that shows and hides the content below it. */
export function Accordion({ title, detail, accessibilityLabel, className, titleClassName, children }: AccordionProps) {
  const [expanded, setExpanded] = useState(false)
  const Chevron = expanded ? ChevronDown : ChevronRight

  return (
    <View className={className}>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        aria-expanded={expanded}
        className="min-h-11 flex-row items-center gap-1 rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
        onPress={() => setExpanded(value => !value)}
      >
        <View className="w-10 items-center">
          <Chevron size={18} color="#a1a1aa" />
        </View>
        <MText className={cn("flex-1 px-2", titleClassName)}>{title}</MText>
        {detail && <MText className="pr-3 text-muted-foreground">{detail}</MText>}
      </Pressable>
      {expanded && children}
    </View>
  )
}
