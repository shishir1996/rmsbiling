"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency } from "@/lib/utils"
import { Download, BarChart3 } from "lucide-react"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

type ReportRow = {
  label: string
  total: number
  count: number
  type?: string
}

export function ReportsClient() {
  const [reportType, setReportType] = useState("daily")
  const [data, setData] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(false)
  const [generated, setGenerated] = useState(false)

  async function generateReport() {
    setLoading(true)
    setGenerated(false)
    try {
      const res = await fetch(`/api/reports?type=${reportType}`)
      const result = await res.json()
      setData(result)
      setGenerated(true)
    } catch {
      setData([])
    } finally {
      setLoading(false)
    }
  }

  function exportCSV() {
    const headers = "Label,Total,Count\n"
    const rows = data.map((r) => `${r.label},${r.total},${r.count}`).join("\n")
    const blob = new Blob([headers + rows], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${reportType}-report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const totalAmount = data.reduce((sum, r) => sum + r.total, 0)

  return (
    <PageShell
      title="Reports"
      description="Sales, dispatch, and financial reports"
    >

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="rounded-lg bg-primary/10 p-2">
            <BarChart3 className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Generate Report</h2>
            <p className="text-xs text-muted-foreground">Select and generate reports</p>
          </div>
        </div>
          <div className="flex flex-wrap gap-4 items-end">
            <div className="space-y-2">
              <label className="text-sm font-medium">Report Type</label>
              <Select value={reportType} onValueChange={(value: any) => { if (value) setReportType(value) }}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily Sales</SelectItem>
                  <SelectItem value="monthly">Monthly Sales</SelectItem>
                  <SelectItem value="yearly">Yearly Sales</SelectItem>
                  <SelectItem value="gst">GST Sales</SelectItem>
                  <SelectItem value="nonGst">Non-GST Sales</SelectItem>
                  <SelectItem value="vehicle">Vehicle Wise</SelectItem>
                  <SelectItem value="customer">Customer Wise</SelectItem>
                  <SelectItem value="outstanding">Outstanding</SelectItem>
                  <SelectItem value="transport">Transport Charges</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={generateReport} disabled={loading} className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
              {loading ? "Generating..." : "Generate"}
            </Button>
            {generated && data.length > 0 && (
              <Button variant="outline" onClick={exportCSV}>
                <Download className="h-4 w-4 mr-2" />
                Export CSV
              </Button>
            )}
          </div>
        </div>

      {generated && (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="flex items-center justify-between p-5 pb-3">
            <h3 className="text-sm font-semibold">
              {reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report
            </h3>
            <span className="text-lg sm:text-xl font-bold text-foreground">
              Total: {formatCurrency(totalAmount)}
            </span>
          </div>
            {data.length > 0 ? (
              <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                        <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Label</th>
                        <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Count</th>
                        <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((row, i) => (
                        <tr key={i} className={`border-b last:border-0 transition-colors hover:bg-muted/20 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                          <td className="py-3 px-4">{row.label}</td>
                          <td className="py-3 px-4 text-right tabular-nums">{row.count}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">
                            {formatCurrency(row.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
              </div>
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No data available for this report"
              />
            )}
        </div>
      )}
    </PageShell>
  )
}
