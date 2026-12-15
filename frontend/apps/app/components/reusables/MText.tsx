import * as React from "react"
import { Text as RNText } from "react-native"
import { cn } from "@/lib/reusables/utils"

const TextClassContext = React.createContext<string | undefined>(undefined)

function MText({ className, ...props }: React.ComponentProps<typeof RNText>) {
  const textClass = React.useContext(TextClassContext)
  return (
    <RNText
      className={cn(
        "text-base text-foreground web:select-text",
        textClass,
        className
      )}
      {...props}
    />
  )
}

export { MText, TextClassContext }
