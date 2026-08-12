"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Download, FileDown, Search, Filter, IndianRupee, Building2, Landmark, Factory, Banknote } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { getExpenseReport } from "@/actions/expense-reports"
import { EXPENSE_GROUPS } from "@/config/constants"
import { toast } from "sonner"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

type ReportRow = {
  id: string
  date: Date
  categoryName: string
  categoryGroup: string
  vendorName: string | null
  vendorGstin: string | null
  amount: number
  gstAmount: number
  totalAmount: number
  paymentMode: string
  description: string | null
  gstEligible: boolean
  incomeTaxDeductible: boolean
  capitalAsset: boolean
  fundedBy: string | null
  invoiceNumber: string | null
}

const REPORT_TABS = [
  { value: "gst", label: "GST Eligible", icon: Landmark },
  { value: "non-gst", label: "Non-GST", icon: Building2 },
  { value: "capital-asset", label: "Capital Assets", icon: Factory },
  { value: "cash-flow", label: "Cash Flow", icon: Banknote },
] as const

export function ExpenseReportsClient() {
  const [type, setType] = useState<string>("gst")
  const [startDate, setStartDate] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split("T")[0]
  })
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split("T")[0])
  const [data, setData] = useState<{ expenses: ReportRow[]; summary: { count: number; totalAmount: number; totalGst: number; totalWithGst: number } } | null>(null)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")

  async function load() {
    if (!startDate || !endDate) return
    setLoading(true)
    try {
      const result = await getExpenseReport({ type: type as any, startDate, endDate })
      setData(result)
    } catch (error: any) {
      toast.error(error.message || "Failed to load report")
    } finally {
      setLoading(false)
    }
  }

  function exportCSV() {
    if (!data || data.expenses.length === 0) { toast.error("No data to export"); return }
    const reportLabel = REPORT_TABS.find((t) => t.value === type)?.label || type
    const rows = [["Date", "Category", "Group", "Vendor", "Amount", "GST", "Total", "Payment Mode", "Description"]]
    for (const e of data.expenses) {
      rows.push([
        formatDate(e.date),
        e.categoryName,
        EXPENSE_GROUPS[e.categoryGroup as keyof typeof EXPENSE_GROUPS] || e.categoryGroup,
        e.vendorName || "",
        String(e.amount),
        String(e.gstAmount),
        String(e.totalAmount),
        e.paymentMode,
        e.description || "",
      ])
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n")
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `${reportLabel.replace(/\s+/g, "_")}_${startDate}_to_${endDate}.csv`
    a.click()
    toast.success("CSV downloaded")
  }

  function exportXLSX() {
    if (!data || data.expenses.length === 0) { toast.error("No data to export"); return }
    const reportLabel = REPORT_TABS.find((t) => t.value === type)?.label || type
    import("xlsx").then((XLSX) => {
      const rows = data.expenses.map((e) => ({
        Date: formatDate(e.date),
        Category: e.categoryName,
        Group: EXPENSE_GROUPS[e.categoryGroup as keyof typeof EXPENSE_GROUPS] || e.categoryGroup,
        Vendor: e.vendorName || "",
        Amount: e.amount,
        GST: e.gstAmount,
        Total: e.totalAmount,
        "Payment Mode": e.paymentMode,
        Description: e.description || "",
      }))
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, reportLabel)
      XLSX.writeFile(wb, `${reportLabel.replace(/\s+/g, "_")}_${startDate}_to_${endDate}.xlsx`)
      toast.success("Excel downloaded")
    })
  }

  const filtered = data?.expenses.filter((e) => {
    if (!search) return true
    const q = search.toLowerCase()
    return e.categoryName.toLowerCase().includes(q) || e.vendorName?.toLowerCase().includes(q) || e.description?.toLowerCase().includes(q)
  }) ?? []

  return (
    <PageShell
      title="Expense Reports"
      description="Generate and export expense reports"
    >
      <div className="space-y-6">

      {/* Report Type Tabs */}
      <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1">
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.value}
              onClick={() => { setType(tab.value); setData(null) }}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                type === tab.value ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">From</label>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">To</label>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
        </div>
        <Button onClick={load} disabled={loading}>
          <Filter className="h-4 w-4 mr-2" />
          {loading ? "Loading..." : "Generate Report"}
        </Button>
        {data && (
          <>
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <FileDown className="h-4 w-4 mr-2" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportXLSX}>
              <Download className="h-4 w-4 mr-2" />
              Excel
            </Button>
          </>
        )}
        <div className="relative flex-1 max-w-xs ml-auto">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
      </div>

      {/* Summary */}
      {data && (
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-3 pb-2 text-center">
              <p className="text-xs text-muted-foreground">Count</p>
              <p className="text-lg sm:text-xl font-bold">{data.summary.count}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-3 pb-2 text-center">
              <p className="text-xs text-muted-foreground">Amount</p>
              <p className="text-lg sm:text-xl font-bold">{formatCurrency(data.summary.totalAmount)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-3 pb-2 text-center">
              <p className="text-xs text-muted-foreground">GST</p>
              <p className="text-lg sm:text-xl font-bold">{formatCurrency(data.summary.totalGst)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-3 pb-2 text-center">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg sm:text-xl font-bold">{formatCurrency(data.summary.totalWithGst)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Table */}
      {data ? (
        filtered.length === 0 ? (
          <Card>
            <CardContent>
              <EmptyState
                icon={Search}
                title={search ? "No results match your search" : "No expenses found for the selected period"}
              />
            </CardContent>
          </Card>
        ) : (
          <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Category</th>
                  <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Vendor</th>
                  <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                  <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">GST</th>
                  <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Total</th>
                  <th className="text-center p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Flags</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="p-2.5 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="p-2.5 font-medium">{e.categoryName}</td>
                    <td className="p-2.5 text-muted-foreground">{e.vendorName || "—"}</td>
                    <td className="p-2.5 text-right">{formatCurrency(e.amount)}</td>
                    <td className="p-2.5 text-right text-muted-foreground">{e.gstAmount > 0 ? formatCurrency(e.gstAmount) : "—"}</td>
                    <td className="p-2.5 text-right font-medium">{formatCurrency(e.totalAmount)}</td>
                    <td className="p-2.5">
                      <div className="flex justify-center gap-1">
                        {e.gstEligible && <Badge variant="outline" className="text-2xs">GST</Badge>}
                        {e.incomeTaxDeductible && <Badge variant="outline" className="text-2xs">IT</Badge>}
                        {e.capitalAsset && <Badge variant="outline" className="text-2xs">CA</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={IndianRupee}
              title="Select a report type and date range"
              description="Click &quot;Generate Report&quot; to view data"
            />
          </CardContent>
        </Card>
      )}
      </div>
    </PageShell>
  )
}
