import * as React from "react"
import { MText } from "@/components/reusables/MText"
import { cn } from "@/lib/reusables/utils"

function ErrorText({ className, ...props }: React.ComponentProps<typeof MText>) {
  return (
    <MText
      className={cn("font-medium text-destructive", className)}
      {...props}
    />
  )
}

export { ErrorText }
