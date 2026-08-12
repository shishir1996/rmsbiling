import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type DetailRowProps = {
  label: string
  value: ReactNode
  className?: string
  bordered?: boolean
}

export function DetailRow({ label, value, className, bordered = true }: DetailRowProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 py-2 text-sm",
        bordered && "border-b last:border-0",
        className
      )}
    >
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-right font-medium break-words tabular-nums">{value}</span>
    </div>
  )
}
