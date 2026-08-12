"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Loader2, ClipboardList } from "lucide-react"
import { getAttendanceRecords } from "@/actions/labour"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn } from "@/components/shared/motion"

type RecordsData = Awaited<ReturnType<typeof getAttendanceRecords>>
type RecordCell = RecordsData["rows"][number]["cells"][RecordsData["periods"][number]["id"]]

function CellCounts({ cell }: { cell: RecordCell }) {
  return (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap">
        <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{cell.present}P</span>
        {cell.half > 0 && <span className="tabular-nums text-amber-600 dark:text-amber-400">{cell.half}H</span>}
        <span className="tabular-nums text-red-600 dark:text-red-400">{cell.absent}A</span>
      </div>
      <p className="text-2xs text-muted-foreground">
        {cell.workingDays} day{cell.workingDays !== 1 ? "s" : ""} total
      </p>
    </div>
  )
}

export function AttendanceRecordsTab() {
  const [data, setData] = useState<RecordsData | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await getAttendanceRecords())
    } catch (error: any) {
      toast.error(error.message || "Failed to load attendance records")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading && !data) {
    return (
      <div className="rounded-xl border bg-card py-12 text-center shadow-sm">
        <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!data) return null

  if (data.rows.length === 0) {
    return (
      <div className="rounded-xl border bg-card shadow-sm">
        <EmptyState
          icon={ClipboardList}
          title="No workers yet"
          description="Add workers first to track attendance records"
        />
      </div>
    )
  }

  const totals = data.periods.map((p) => {
    const sum = data.rows.reduce(
      (acc, r) => {
        const c = r.cells[p.id as keyof typeof r.cells]
        acc.present += c.present
        acc.half += c.half
        acc.absent += c.absent
        acc.workingDays = c.workingDays
        return acc
      },
      { present: 0, half: 0, absent: 0, workingDays: 0 }
    )
    return { ...p, ...sum }
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {totals.map((t) => (
          <span
            key={t.id}
            className="rounded-full border bg-card px-3 py-1.5 text-xs shadow-sm"
          >
            <span className="font-semibold text-foreground">{t.label}:</span>{" "}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{t.present}P</span>
            {t.half > 0 && <span className="text-amber-600 dark:text-amber-400"> · {t.half}H</span>}
            <span className="text-red-600 dark:text-red-400"> · {t.absent}A</span>
            <span className="text-muted-foreground"> · {t.workingDays}d</span>
          </span>
        ))}
      </div>

      <FadeIn>
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Worker</th>
                  {data.periods.map((p) => (
                    <th key={p.id} className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.workerId} className="border-b last:border-0 hover:bg-primary/5 transition-colors">
                    <td className="p-3">
                      <div className="font-medium">{r.workerName}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.workerType === "OPERATOR" ? "Operator" : "Labour"}
                      </div>
                    </td>
                    {data.periods.map((p) => (
                      <td key={p.id} className="p-3 align-top">
                        <CellCounts cell={r.cells[p.id as keyof typeof r.cells]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </FadeIn>
    </div>
  )
}
