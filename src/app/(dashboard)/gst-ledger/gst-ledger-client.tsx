"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  IndianRupee,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  ShoppingCart,
  FileText,
  Download,
  Landmark,
} from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn } from "@/components/shared/motion"

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export function GstLedgerClient({
  data,
  hsnData,
  itcData,
  month,
  year,
}: {
  data: {
    summary: {
      outputGst: number
      inputGst: number
      netGst: number
      taxableOutput: number
      taxableInput: number
      invoiceCount: number
      expenseCount: number
    }
    outputInvoices: {
      id: string
      invoiceNumber: string
      date: Date
      customerName: string | null
      customerGstin: string | null
      taxableValue: number
      cgst: number
      sgst: number
      igst: number
      totalGst: number
      grandTotal: number
    }[]
    inputExpenses: {
      id: string
      date: Date
      vendorName: string | null
      description: string | null
      taxableValue: number
      cgst: number
      sgst: number
      igst: number
      gstAmount: number
      totalAmount: number
    }[]
  }
  hsnData: {
    rows: {
      hsnCode: string
      productName: string
      quantity: number
      taxableValue: number
      cgst: number
      sgst: number
      igst: number
      totalGst: number
    }[]
    totals: {
      quantity: number
      taxableValue: number
      cgst: number
      sgst: number
      igst: number
      totalGst: number
    }
  }
  itcData: {
    itcAvailable: number
    itcUtilized: number
    itcBalance: number
    taxablePurchases: number
    outputGst: number
    netLiability: number
    totalPaid: number
    remainingLiability: number
    creditNoteTotal: number
    debitNoteTotal: number
  }
  month: string
  year: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [activeTab, setActiveTab] = useState<"both" | "output" | "input" | "hsn" | "itc">("both")

  const now = new Date()
  const years = Array.from({ length: 5 }, (_, i) => String(now.getFullYear() - 2 + i))

  function navigate(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [k, v] of Object.entries(updates)) params.set(k, v)
    router.push(`/gst-ledger?${params.toString()}`)
  }

  const { summary } = data
  const netPayable = Math.max(summary.netGst, 0)
  const netCredit = summary.netGst < 0 ? Math.abs(summary.netGst) : 0

  return (
    <PageShell
      title="GST Ledger"
      description="Track output GST, input GST, and net liability"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-1">
            <Select value={month} onValueChange={(v) => navigate({ month: v || String(now.getMonth() + 1) })}>
              <SelectTrigger className="w-[130px] border-0 bg-transparent">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((name, i) => (
                  <SelectItem key={i + 1} value={String(i + 1)}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={year} onValueChange={(v) => navigate({ year: v || String(now.getFullYear()) })}>
              <SelectTrigger className="w-[100px] border-0 bg-transparent">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={y}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <a
            href={`/api/export?type=gstr1&month=${month}&year=${year}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            GSTR-1 CSV
          </a>
        </div>
      }
    >
      <div className="space-y-6">

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Output GST"
          value={formatCurrency(summary.outputGst)}
          icon={ArrowUpRight}
          gradient="blue"
          description={`${summary.invoiceCount} GST invoices`}
          delay={0}
        />
        <StatCard
          title="Input GST"
          value={formatCurrency(summary.inputGst)}
          icon={ArrowDownRight}
          gradient="green"
          description={`${summary.expenseCount} GST purchases`}
          delay={0.05}
        />
        <StatCard
          title="Net Payable"
          value={formatCurrency(netPayable)}
          icon={Landmark}
          gradient={netPayable > 0 ? "rose" : "green"}
          description={netCredit > 0 ? `${formatCurrency(netCredit)} credit carried forward` : "Amount due to department"}
          delay={0.1}
        />
        <StatCard
          title="Taxable Turnover"
          value={formatCurrency(summary.taxableOutput)}
          icon={Receipt}
          gradient="amber"
          description="Sales subject to GST"
          delay={0.15}
        />
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-muted/50 rounded-lg p-1 w-fit">
        {[
          { value: "both", label: "All Entries" },
          { value: "output", label: "Output (Sales)" },
          { value: "input", label: "Input (Purchases)" },
          { value: "hsn", label: "HSN Summary" },
          { value: "itc", label: "ITC Ledger" },
        ].map((tab) => (
          <button
            key={tab.value}
            onClick={() => setActiveTab(tab.value as any)}
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
              activeTab === tab.value
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Output GST Invoices Table */}
      {(activeTab === "both" || activeTab === "output") && data.outputInvoices.length > 0 && (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-blue-500/10 to-transparent border-b">
            <div className="rounded-lg bg-blue-100 dark:bg-blue-900/30 p-1.5">
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Output GST — Sales Invoices</h3>
              <p className="text-xs text-muted-foreground">GST collected from customers</p>
            </div>
            <div className="ml-auto text-sm font-semibold">
              Total: {formatCurrency(summary.outputGst)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Invoice</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Taxable</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">CGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">SGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">IGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-primary font-bold">Total GST</th>
                </tr>
              </thead>
              <tbody>
                {data.outputInvoices.map((inv, i) => (
                  <tr key={inv.id} className={`border-b last:border-0 transition-colors hover:bg-blue-500/5 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="py-3 px-4 font-mono text-xs font-medium">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">{formatDate(inv.date)}</td>
                    <td className="py-3 px-4 max-w-[200px] truncate">
                      <div className="font-medium">{inv.customerName}</div>
                      {inv.customerGstin && <div className="text-xs text-muted-foreground font-mono">{inv.customerGstin}</div>}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(inv.taxableValue)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{inv.cgst > 0 ? formatCurrency(inv.cgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{inv.sgst > 0 ? formatCurrency(inv.sgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{inv.igst > 0 ? formatCurrency(inv.igst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-blue-600 dark:text-blue-400">+{formatCurrency(inv.totalGst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Input GST Expenses Table */}
      {(activeTab === "both" || activeTab === "input") && data.inputExpenses.length > 0 && (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-emerald-500/10 to-transparent border-b">
            <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/30 p-1.5">
              <ShoppingCart className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Input GST — Purchase Expenses</h3>
              <p className="text-xs text-muted-foreground">GST paid on business purchases</p>
            </div>
            <div className="ml-auto text-sm font-semibold">
              Total: {formatCurrency(summary.inputGst)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Vendor</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Description</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Taxable</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">CGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">SGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">IGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-primary font-bold">Total GST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.inputExpenses.map((exp, i) => (
                  <tr key={exp.id} className={`border-b last:border-0 transition-colors hover:bg-emerald-500/5 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="py-3 px-4 whitespace-nowrap text-muted-foreground">{formatDate(exp.date)}</td>
                    <td className="py-3 px-4 font-medium">{exp.vendorName || "—"}</td>
                    <td className="py-3 px-4 max-w-[200px] truncate text-muted-foreground">{exp.description || "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(exp.taxableValue)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{exp.cgst > 0 ? formatCurrency(exp.cgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{exp.sgst > 0 ? formatCurrency(exp.sgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{exp.igst > 0 ? formatCurrency(exp.igst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(exp.gstAmount)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{formatCurrency(exp.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HSN Summary Table */}
      {(activeTab === "both" || activeTab === "hsn") && hsnData.rows.length > 0 && (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-violet-500/10 to-transparent border-b">
            <div className="rounded-lg bg-violet-100 dark:bg-violet-900/30 p-1.5">
              <FileText className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">HSN-wise Summary</h3>
              <p className="text-xs text-muted-foreground">Sales grouped by HSN code</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">HSN Code</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Qty</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Taxable</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">CGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">SGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">IGST</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-primary font-bold">Total GST</th>
                </tr>
              </thead>
              <tbody>
                {hsnData.rows.map((row, i) => (
                  <tr key={row.hsnCode} className={`border-b last:border-0 transition-colors hover:bg-violet-500/5 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="py-3 px-4 font-mono text-xs font-medium">{row.hsnCode === "OTHER" ? "—" : row.hsnCode}</td>
                    <td className="py-3 px-4">{row.productName}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{row.quantity}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(row.taxableValue)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{row.cgst > 0 ? formatCurrency(row.cgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{row.sgst > 0 ? formatCurrency(row.sgst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">{row.igst > 0 ? formatCurrency(row.igst) : "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-violet-600 dark:text-violet-400">{formatCurrency(row.totalGst)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-gradient-to-r from-primary/5 to-primary/10 font-semibold">
                  <td className="py-3 px-4 text-xs uppercase tracking-wider text-muted-foreground" colSpan={2}>Total</td>
                  <td className="py-3 px-4 text-right tabular-nums">{hsnData.totals.quantity}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(hsnData.totals.taxableValue)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(hsnData.totals.cgst)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(hsnData.totals.sgst)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(hsnData.totals.igst)}</td>
                  <td className="py-3 px-4 text-right tabular-nums text-violet-600 dark:text-violet-400">{formatCurrency(hsnData.totals.totalGst)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ITC Ledger */}
      {(activeTab === "both" || activeTab === "itc") && (
        <FadeIn delay={0.05}>
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <StatCard title="ITC Available" value={formatCurrency(itcData.itcAvailable)} gradient="green" description="From GST purchases" delay={0} />
            <StatCard title="ITC Utilized" value={formatCurrency(itcData.itcUtilized)} gradient="blue" description="Claimed against output GST" delay={0.04} />
            <StatCard title="ITC Balance" value={formatCurrency(itcData.itcBalance)} gradient="amber" description="Available to carry forward" delay={0.08} />
            <StatCard title="Output GST" value={formatCurrency(itcData.outputGst)} gradient="purple" description="Total collected" delay={0.12} />
            <StatCard title="Net Liability" value={formatCurrency(itcData.netLiability)} gradient={itcData.netLiability > 0 ? "rose" : "green"} description="Output − ITC" delay={0.16} />
            <StatCard title="Total Paid" value={formatCurrency(itcData.totalPaid)} gradient="cyan" description="Via challan payments" delay={0.2} />
            <StatCard title="Remaining Liability" value={formatCurrency(itcData.remainingLiability)} gradient={itcData.remainingLiability > 0 ? "rose" : "green"} description="Still due to department" delay={0.24} />
            <StatCard
              title="Credit/Debit Notes"
              value={
                <>
                  <span className="text-emerald-600 dark:text-emerald-400">{formatCurrency(itcData.creditNoteTotal)}</span>
                  <span className="text-xs text-muted-foreground mx-1">/</span>
                  <span className="text-rose-600 dark:text-rose-400">{formatCurrency(itcData.debitNoteTotal)}</span>
                </>
              }
              gradient="orange"
              description="Credit / Debit"
              delay={0.28}
            />
          </div>
        </FadeIn>
      )}

      {/* Empty State */}
      {data.outputInvoices.length === 0 && data.inputExpenses.length === 0 && hsnData.rows.length === 0 && (
        <FadeIn delay={0.05}>
          <div className="rounded-xl border bg-card">
            <EmptyState
              icon={IndianRupee}
              title={`No GST entries for ${MONTHS[parseInt(month) - 1]} ${year}`}
              description="No GST invoices or GST purchase expenses found in this period"
            />
          </div>
        </FadeIn>
      )}
      </div>
    </PageShell>
  )
}
