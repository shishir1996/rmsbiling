"use client"

import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { MotionCard } from "@/components/shared/motion"

export const STAT_GRADIENTS = {
  blue: "from-sky-500/10 to-blue-600/5 dark:from-sky-500/20 dark:to-blue-600/10",
  green: "from-emerald-500/10 to-green-600/5 dark:from-emerald-500/20 dark:to-green-600/10",
  purple: "from-violet-500/10 to-purple-600/5 dark:from-violet-500/20 dark:to-purple-600/10",
  amber: "from-amber-400/10 to-orange-500/5 dark:from-amber-400/20 dark:to-orange-500/10",
  rose: "from-rose-500/10 to-red-600/5 dark:from-rose-500/20 dark:to-red-600/10",
  cyan: "from-cyan-400/10 to-teal-500/5 dark:from-cyan-400/20 dark:to-teal-500/10",
  orange: "from-orange-500/10 to-amber-600/5 dark:from-orange-500/20 dark:to-amber-600/10",
  teal: "from-teal-400/10 to-emerald-500/5 dark:from-teal-400/20 dark:to-emerald-500/10",
} as const

export type StatGradient = keyof typeof STAT_GRADIENTS

const ICON_COLORS: Record<StatGradient, string> = {
  blue: "text-sky-600 bg-sky-100 dark:bg-sky-900/40 dark:text-sky-400",
  green: "text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400",
  purple: "text-violet-600 bg-violet-100 dark:bg-violet-900/40 dark:text-violet-400",
  amber: "text-amber-600 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-400",
  rose: "text-rose-600 bg-rose-100 dark:bg-rose-900/40 dark:text-rose-400",
  cyan: "text-cyan-600 bg-cyan-100 dark:bg-cyan-900/40 dark:text-cyan-400",
  orange: "text-orange-600 bg-orange-100 dark:bg-orange-900/40 dark:text-orange-400",
  teal: "text-teal-600 bg-teal-100 dark:bg-teal-900/40 dark:text-teal-400",
}

type StatCardProps = {
  title: string
  value: React.ReactNode
  icon?: LucideIcon
  description?: string
  gradient?: StatGradient
  trend?: "up" | "down"
  trendLabel?: string
  delay?: number
  className?: string
}

export function StatCard({
  title,
  value,
  icon: Icon,
  description,
  gradient = "blue",
  trend,
  trendLabel,
  delay = 0,
  className,
}: StatCardProps) {
  return (
    <MotionCard
      delay={delay}
      className={cn(
        "stat-card relative overflow-hidden rounded-xl border bg-gradient-to-br",
        STAT_GRADIENTS[gradient],
        "p-3 sm:p-5 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5",
        className
      )}
    >
      <div className="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent dark:from-white/5" />
      <div className="relative flex items-start justify-between gap-2">
        <div className="space-y-2 min-w-0">
          <p className="text-xs font-medium text-muted-foreground truncate">{title}</p>
          <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums break-words">
            {value}
          </p>
          {description && (
            <p className="text-xs text-muted-foreground leading-snug">{description}</p>
          )}
        </div>
        {Icon && (
          <div
            className={cn(
              "shrink-0 rounded-lg p-2",
              ICON_COLORS[gradient]
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      {trend && (
        <div className="relative mt-3 flex items-center gap-1 text-xs">
          {trend === "up" ? (
            <ArrowUpRight className="h-3 w-3 text-emerald-500" />
          ) : (
            <ArrowDownRight className="h-3 w-3 text-rose-500" />
          )}
          <span
            className={
              trend === "up"
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }
          >
            {trendLabel}
          </span>
        </div>
      )}
    </MotionCard>
  )
}
