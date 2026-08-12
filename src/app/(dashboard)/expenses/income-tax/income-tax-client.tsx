"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  FileDown,
  Download,
  Search,
  Calendar,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  IndianRupee,
} from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { getIncomeTaxDeductibleExpenses } from "@/actions/expenses"
import { EXPENSE_STATUS } from "@/config/constants"
import { toast } from "sonner"

type Expense = Awaited<ReturnType<typeof getIncomeTaxDeductibleExpenses>>[number]

const FY_OPTIONS = [
  "2024-2025",
  "2025-2026",
  "2026-2027",
  "2027-2028",
]

export function IncomeTaxReportClient() {
  const router = useRouter()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [financialYear, setFinancialYear] = useState("2026-2027")
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("APPROVED")

  useEffect(() => {
    setLoading(true)
    getIncomeTaxDeductibleExpenses({ financialYear, status: statusFilter || undefined })
      .then(setExpenses)
      .finally(() => setLoading(false))
  }, [financialYear, statusFilter])

  const filtered = useMemo(() => {
    if (!search) return expenses
    const q = search.toLowerCase()
    return expenses.filter(
      (e) =>
        e.vendorName?.toLowerCase().includes(q) ||
        e.description?.toLowerCase().includes(q) ||
        e.categoryRel?.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q),
    )
  }, [expenses, search])

  const totals = useMemo(() => {
    const approved = filtered.filter((e) => e.status === "APPROVED")
    return {
      totalExpenses: approved.reduce((s, e) => s + e.amount + (e.gstAmount || 0), 0),
      totalAmount: approved.reduce((s, e) => s + e.amount, 0),
      totalGst: approved.reduce((s, e) => s + (e.gstAmount || 0), 0),
      count: approved.length,
    }
  }, [filtered])

  function exportCSV() {
    const approved = filtered.filter((e) => e.status === "APPROVED")
    if (approved.length === 0) {
      toast.error("No approved expenses to export")
      return
    }

    const rows = [["Date", "Category", "Group", "Vendor", "Vendor GSTIN", "Amount", "GST", "Total", "Payment Mode", "Description", "GST Eligible", "Capital Asset"]]
    for (const e of approved) {
      const cat = e.categoryRel
      rows.push([
        formatDate(e.date),
        cat?.name || e.category,
        cat?.group || "",
        e.vendorName || "",
        e.vendorGstin || "",
        String(e.amount),
        String(e.gstAmount || 0),
        String(e.amount + (e.gstAmount || 0)),
        e.paymentMode,
        e.description || "",
        cat?.gstEligible ? "Yes" : "No",
        cat?.capitalAsset ? "Yes" : "No",
      ])
    }

    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n")
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `income_tax_expenses_${financialYear}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("CSV downloaded")
  }

  function exportXLSX() {
    const approved = filtered.filter((e) => e.status === "APPROVED")
    if (approved.length === 0) {
      toast.error("No approved expenses to export")
      return
    }

    // Dynamic import of xlsx
    import("xlsx").then((XLSX) => {
      const data = approved.map((e) => {
        const cat = e.categoryRel
        return {
          Date: formatDate(e.date),
          Category: cat?.name || e.category,
          Group: cat?.group || "",
          Vendor: e.vendorName || "",
          "Vendor GSTIN": e.vendorGstin || "",
          "Amount (before GST)": e.amount,
          "GST Amount": e.gstAmount || 0,
          Total: e.amount + (e.gstAmount || 0),
          "Payment Mode": e.paymentMode,
          Description: e.description || "",
          "GST Eligible": cat?.gstEligible ? "Yes" : "No",
          "Capital Asset": cat?.capitalAsset ? "Yes" : "No",
        }
      })

      const ws = XLSX.utils.json_to_sheet(data)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Income Tax Expenses")

      // Add summary row
      const summaryRows = [
        { "": "" },
        { "": "Summary" },
        { "": `Total Expenses: ${totals.totalExpenses}` },
        { "": `Total Amount: ${totals.totalAmount}` },
        { "": `Total GST: ${totals.totalGst}` },
        { "": `Total Items: ${totals.count}` },
      ]
      XLSX.utils.sheet_add_json(ws, summaryRows, { skipHeader: true, origin: -1 })

      XLSX.writeFile(wb, `income_tax_expenses_${financialYear}.xlsx`)
      toast.success("Excel downloaded")
    })
  }

  return (
    <PageShell
      title="Income Tax Deductible Expenses"
      description="Approved expenses eligible for income tax deduction"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCSV}>
            <FileDown className="h-4 w-4 mr-2" />
            CSV
          </Button>
          <Button variant="default" size="sm" onClick={exportXLSX}>
            <Download className="h-4 w-4 mr-2" />
            Excel
          </Button>
        </div>
      }
    >
      <div className="space-y-6">

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="w-40">
          <Select value={financialYear} onValueChange={(v) => setFinancialYear(v ?? "")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FY_OPTIONS.map((fy) => (
                <SelectItem key={fy} value={fy}>{fy}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-36">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v ?? "")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
              <SelectItem value="">All Status</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search vendor, category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Approved Expenses</p>
            <p className="text-xl sm:text-2xl font-bold">{totals.count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Total Amount (before GST)</p>
            <p className="text-xl sm:text-2xl font-bold">{formatCurrency(totals.totalAmount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Total GST</p>
            <p className="text-xl sm:text-2xl font-bold">{formatCurrency(totals.totalGst)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <p className="text-xs text-muted-foreground">Total (incl. GST)</p>
            <p className="text-xl sm:text-2xl font-bold">{formatCurrency(totals.totalExpenses)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Table */}
      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">Loading...</CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={IndianRupee}
              title="No income tax deductible expenses"
              description="Add expenses with categories marked as Income Tax Deductible"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Category</th>
                <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Vendor</th>
                <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">GST</th>
                <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Total</th>
                <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Flags</th>
                <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const cat = e.categoryRel
                return (
                  <tr key={e.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="p-3 whitespace-nowrap">{formatDate(e.date)}</td>
                    <td className="p-3 font-medium">{cat?.name || e.category}</td>
                    <td className="p-3 text-muted-foreground">{e.vendorName || "—"}</td>
                    <td className="p-3 text-right">{formatCurrency(e.amount)}</td>
                    <td className="p-3 text-right text-muted-foreground">{e.gstAmount > 0 ? formatCurrency(e.gstAmount) : "—"}</td>
                    <td className="p-3 text-right font-medium">
                      {formatCurrency(e.amount + (e.gstAmount || 0))}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex justify-center gap-1">
                        {cat?.gstEligible && <Badge variant="outline" className="text-2xs">GST</Badge>}
                        {cat?.capitalAsset && <Badge variant="outline" className="text-2xs">CA</Badge>}
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      {e.status === "APPROVED" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 mx-auto" />
                      ) : e.status === "REJECTED" ? (
                        <XCircle className="h-4 w-4 text-rose-600 mx-auto" />
                      ) : (
                        <Clock className="h-4 w-4 text-amber-600 mx-auto" />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
      </div>
    </PageShell>
  )
}
