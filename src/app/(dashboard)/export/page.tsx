"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { PageShell } from "@/components/layout/page-shell"

const EXPORT_TYPES = {
  "gstr1": "GSTR-1 Format (B2B Invoices)",
  "gstr3b": "GSTR-3B Summary",
  "gst-return": "GST Return (Sales + Purchases)",
  "all-sales": "All Sales",
  "all-expenses": "All Expenses",
  "full-report": "Full Report (Sales + Expenses)",
} as const

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export default function ExportPage() {
  const now = new Date()
  const [exportType, setExportType] = useState("gst-return")
  const [month, setMonth] = useState(String(now.getMonth() + 1))
  const [year, setYear] = useState(String(now.getFullYear()))
  const [loading, setLoading] = useState(false)

  async function handleExport() {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/export?type=${exportType}&month=${month}&year=${year}`
      )
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || "Export failed")
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      const monthName = MONTHS[parseInt(month) - 1].substring(0, 3)
      a.download = `${exportType}_${monthName}_${year}.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success("Export downloaded")
    } catch (error: any) {
      toast.error(error.message || "Export failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <PageShell
      title="Export Data"
      description="Download sales and expense data as CSV files in a ZIP archive"
    >
      <div className="max-w-lg rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="rounded-lg bg-primary/10 p-2">
            <Download className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Export Options</h2>
            <p className="text-xs text-muted-foreground">Choose data to export</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Data to Export</label>
            <Select value={exportType} onValueChange={(v) => setExportType(v ?? "")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(EXPORT_TYPES).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Month</label>
              <Select value={month} onValueChange={(v) => setMonth(v ?? "")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((name, i) => (
                    <SelectItem key={i + 1} value={String(i + 1)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Year</label>
              <Select value={year} onValueChange={(v) => setYear(v ?? "")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 10 }, (_, i) => {
                    const y = now.getFullYear() - 5 + i
                    return (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button onClick={handleExport} disabled={loading} className="w-full bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            {loading ? "Generating..." : "Download ZIP"}
          </Button>
        </div>
      </div>
    </PageShell>
  )
}
