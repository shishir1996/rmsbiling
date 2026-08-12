"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Wallet, ArrowDownRight, ArrowUpRight, TrendingUp, TrendingDown, HandCoins } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { FUNDED_BY_OPTIONS } from "@/config/constants"
import type { OwnerBalance, OwnerTransactionRow, SelfFundedRow } from "@/actions/owner-cash"
import { PageShell } from "@/components/layout/page-shell"

const TYPE_LABELS: Record<string, string> = {
  PAYMENT_COLLECTED: "Invoice Payment",
  EXPENSE_PAID: "Expense Paid",
}

const TYPE_COLORS: Record<string, string> = {
  PAYMENT_COLLECTED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  EXPENSE_PAID: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
}

export function OwnerCashClient({
  balances,
  transactions,
  selfFundedExpenses,
  canWrite,
}: {
  balances: OwnerBalance[]
  transactions: OwnerTransactionRow[]
  selfFundedExpenses: SelfFundedRow[]
  canWrite: boolean
}) {
  const [filterOwner, setFilterOwner] = useState("")
  const [filterType, setFilterType] = useState("")
  const [filterFrom, setFilterFrom] = useState("")
  const [filterTo, setFilterTo] = useState("")

  const filteredTxns = transactions.filter((t) => {
    if (filterOwner && t.ownerName !== filterOwner) return false
    if (filterType && t.type !== filterType) return false
    if (filterFrom && new Date(t.date) < new Date(filterFrom)) return false
    if (filterTo && new Date(t.date) > new Date(filterTo + "T23:59:59.999Z")) return false
    return true
  })

  const filteredSelfFunded = selfFundedExpenses.filter((e) => {
    if (filterOwner && e.ownerName !== filterOwner) return false
    if (filterFrom && new Date(e.date) < new Date(filterFrom)) return false
    if (filterTo && new Date(e.date) > new Date(filterTo + "T23:59:59.999Z")) return false
    return true
  })

  const totalCollected = balances.reduce((s, b) => s + b.collected, 0)
  const totalExpenses = balances.reduce((s, b) => s + b.expensesPaid, 0)
  const totalSelfFunded = balances.reduce((s, b) => s + b.selfFunded, 0)
  const totalBalance = balances.reduce((s, b) => s + b.balance, 0)

  return (
    <PageShell title="Owner Cash" description="Track cash collected by owners and expenses paid from it">
      <div className="space-y-6">
        {/* Summary Row */}
        <div className="grid gap-4 sm:grid-cols-4">
          <Card className="border-emerald-500/30">
            <CardContent className="pt-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <TrendingUp className="h-4 w-4 text-emerald-600" /> Collected
              </div>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatCurrency(totalCollected)}
              </p>
            </CardContent>
          </Card>
          <Card className="border-red-500/30">
            <CardContent className="pt-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <TrendingDown className="h-4 w-4 text-red-600" /> Expenses (Company)
              </div>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                {formatCurrency(totalExpenses)}
              </p>
            </CardContent>
          </Card>
          <Card className="border-blue-500/30">
            <CardContent className="pt-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <HandCoins className="h-4 w-4 text-blue-600" /> Self-Funded (Personal)
              </div>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {formatCurrency(totalSelfFunded)}
              </p>
            </CardContent>
          </Card>
          <Card className={totalBalance >= 0 ? "border-primary/30" : "border-red-500/30"}>
            <CardContent className="pt-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Wallet className="h-4 w-4" /> Wallet Balance
              </div>
              <p className={`text-2xl font-bold tabular-nums ${totalBalance >= 0 ? "text-foreground" : "text-red-600 dark:text-red-400"}`}>
                {formatCurrency(totalBalance)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Per-Owner Balance Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {balances.map((b) => (
            <Card key={b.ownerName} className={b.balance >= 0 ? "border-emerald-500/20" : "border-red-500/20"}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Wallet className="h-4 w-4" />
                  {b.ownerName}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className={`text-xl font-bold tabular-nums ${b.balance >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                  {formatCurrency(b.balance)}
                </p>
                <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                  <span>Collected: <span className="font-medium text-emerald-600">{formatCurrency(b.collected)}</span></span>
                  <span>Expenses: <span className="font-medium text-red-600">{formatCurrency(b.expensesPaid)}</span></span>
                  <span className="col-span-2">Self-Funded: <span className="font-medium text-blue-600">{formatCurrency(b.selfFunded)}</span></span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <Select value={filterOwner} onValueChange={(v) => setFilterOwner(v ?? "")}>
            <SelectTrigger className="w-48"><SelectValue placeholder="All owners" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All owners</SelectItem>
              {FUNDED_BY_OPTIONS.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterType} onValueChange={(v) => setFilterType(v ?? "")}>
            <SelectTrigger className="w-44"><SelectValue placeholder="All types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All types</SelectItem>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input type="date" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} className="w-40" placeholder="From" />
          <Input type="date" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} className="w-40" placeholder="To" />
        </div>

        {/* Table 1: Wallet Transactions */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Wallet Transactions</CardTitle>
            <p className="text-xs text-muted-foreground">Invoice payments collected and expenses paid from collected cash</p>
          </CardHeader>
          <CardContent>
            {filteredTxns.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No wallet transactions found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Date</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Owner</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Type</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Description</th>
                      <th className="text-right py-2 text-2xs font-semibold uppercase text-muted-foreground">In (+)</th>
                      <th className="text-right py-2 text-2xs font-semibold uppercase text-muted-foreground">Out (-)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTxns.map((t) => {
                      const isIn = t.type === "PAYMENT_COLLECTED"
                      const badgeColor = TYPE_COLORS[t.type] || TYPE_COLORS.PAYMENT_COLLECTED
                      return (
                        <tr key={t.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5 text-muted-foreground">{formatDate(t.date)}</td>
                          <td className="py-2.5 font-medium">{t.ownerName}</td>
                          <td className="py-2.5">
                            <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${badgeColor}`}>
                              {isIn ? <ArrowDownRight className="h-3 w-3" /> : <ArrowUpRight className="h-3 w-3" />}
                              {TYPE_LABELS[t.type] || t.type}
                            </span>
                          </td>
                          <td className="py-2.5 text-muted-foreground max-w-[250px] truncate">{t.description || "—"}</td>
                          <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {isIn ? formatCurrency(t.amount) : ""}
                          </td>
                          <td className="py-2.5 text-right font-semibold tabular-nums text-red-600 dark:text-red-400">
                            {!isIn ? formatCurrency(t.amount) : ""}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Table 2: Self-Funded Expenses */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Self-Funded Expenses</CardTitle>
            <p className="text-xs text-muted-foreground">Expenses where owners used their personal money (not from collected cash)</p>
          </CardHeader>
          <CardContent>
            {filteredSelfFunded.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No self-funded expenses found</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Date</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Owner</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Category</th>
                      <th className="text-left py-2 text-2xs font-semibold uppercase text-muted-foreground">Description</th>
                      <th className="text-right py-2 text-2xs font-semibold uppercase text-muted-foreground">Total</th>
                      <th className="text-right py-2 text-2xs font-semibold uppercase text-muted-foreground">Self-Funded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSelfFunded.map((e) => (
                      <tr key={e.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="py-2.5 text-muted-foreground">{formatDate(e.date)}</td>
                        <td className="py-2.5 font-medium">{e.ownerName}</td>
                        <td className="py-2.5 text-muted-foreground">{e.categoryName || e.category}</td>
                        <td className="py-2.5 text-muted-foreground max-w-[250px] truncate">{e.description || "—"}</td>
                        <td className="py-2.5 text-right tabular-nums text-muted-foreground">{formatCurrency(e.amount)}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                          {formatCurrency(e.selfFundedAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  )
}
