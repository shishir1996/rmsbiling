"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Plus, Search, Wallet, User, Paperclip, CheckCircle2, Clock, XCircle, ArrowDownLeft, Landmark } from "lucide-react"
import { useDebounce } from "@/hooks/use-debounce"
import { getExpenseCategories } from "@/actions/expense-categories"
import { EXPENSE_GROUPS, PAYMENT_MODES, EXPENSE_STATUS } from "@/config/constants"
import { formatCurrency, formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"

import { hasPerm } from "@/hooks/use-current-role"
type CategoryRel = {
  id: string
  name: string
  group: string
  gstEligible: boolean
  incomeTaxDeductible: boolean
  capitalAsset: boolean
}

type Expense = {
  id: string
  date: Date
  category: string
  amount: number
  gstAmount: number
  cgst: number
  sgst: number
  igst: number
  vendorName: string | null
  description: string | null
  paymentMode: string
  status: string
  fundedBy: string | null
  attachment: string | null
  attachmentName: string | null
  notes: string | null
  categoryRel: CategoryRel | null
}

type Deposit = {
  id: string
  date: Date
  amount: number
  ownerName: string | null
  description: string | null
  notes: string | null
}

type OwnerDeposit = { name: string; amount: number }

export function ExpensesClient({
  expenses,
  deposits,
  depositsByOwner,
  initialTab = "expenses",
  permissions,
}: {
  expenses: Expense[]
  deposits: Deposit[]
  depositsByOwner: OwnerDeposit[]
  initialTab?: string
  permissions: string[]
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(searchParams.get("search") || "")
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") || "")
  const [fundedBy, setFundedBy] = useState(searchParams.get("fundedBy") || "")
  const [month, setMonth] = useState(searchParams.get("month") || "")
  const [year, setYear] = useState(searchParams.get("year") || "")
  const [tab, setTab] = useState(initialTab)
  const [categories, setCategories] = useState<CategoryRel[]>([])
  const debouncedSearch = useDebounce(search)

  useEffect(() => {
    getExpenseCategories(false).then(setCategories)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set("search", debouncedSearch)
    if (categoryFilter) params.set("category", categoryFilter)
    if (fundedBy) params.set("fundedBy", fundedBy)
    if (month) params.set("month", month)
    if (year) params.set("year", year)
    if (tab !== "expenses") params.set("tab", tab)
    router.push(`/expenses?${params.toString()}`)
  }, [debouncedSearch, categoryFilter, fundedBy, month, year, tab, router])

  const groupedCats = useMemo(() => {
    const map: Record<string, CategoryRel[]> = {}
    for (const cat of categories) {
      const group = EXPENSE_GROUPS[cat.group as keyof typeof EXPENSE_GROUPS] || cat.group
      if (!map[group]) map[group] = []
      map[group].push(cat)
    }
    return map
  }, [categories])

  const paymentLabels: Record<string, string> = {}
  for (const [key, val] of Object.entries(PAYMENT_MODES)) {
    paymentLabels[key] = val
  }

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - i))
  const months = [
    { value: "1", label: "January" },
    { value: "2", label: "February" },
    { value: "3", label: "March" },
    { value: "4", label: "April" },
    { value: "5", label: "May" },
    { value: "6", label: "June" },
    { value: "7", label: "July" },
    { value: "8", label: "August" },
    { value: "9", label: "September" },
    { value: "10", label: "October" },
    { value: "11", label: "November" },
    { value: "12", label: "December" },
  ]

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0)
  const totalGst = expenses.reduce((sum, e) => sum + (e.gstAmount || 0), 0)
  const totalCgst = expenses.reduce((sum, e) => sum + (e.cgst || 0), 0)
  const totalSgst = expenses.reduce((sum, e) => sum + (e.sgst || 0), 0)
  const totalIgst = expenses.reduce((sum, e) => sum + (e.igst || 0), 0)
  const grandTotal = totalAmount + totalGst
  const totalDeposits = deposits.reduce((sum, d) => sum + d.amount, 0)

  return (
    <PageShell
      title="Expenses"
      description="Track business expenses and bank deposits"
      actions={
        hasPerm(permissions, "expense.create") ? (
        <Link href="/expenses/new">
          <Button className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            <Plus className="h-4 w-4 mr-2" />
            Add Expense
          </Button>
        </Link>
        ) : undefined
      }
    >
      <Tabs value={tab} onValueChange={(v) => v && setTab(v)} className="data-horizontal:gap-4">
        <TabsList>
          <TabsTrigger value="expenses">Total Expenses</TabsTrigger>
          <TabsTrigger value="deposits">Bank Deposited</TabsTrigger>
        </TabsList>

        <TabsContent value="expenses" className="data-horizontal:pt-0">
      <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by vendor or description..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v?.trim() || "")}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All categories</SelectItem>
            {Object.entries(groupedCats).map(([group, cats]) => (
              <div key={group}>
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {group}
                </div>
                {cats.map((cat) => (
                  <SelectItem key={cat.id} value={cat.name}>
                    {cat.name}
                  </SelectItem>
                ))}
              </div>
            ))}
          </SelectContent>
        </Select>

        <Select value={month} onValueChange={(v) => setMonth(v?.trim() || "")}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All months</SelectItem>
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={year} onValueChange={(v) => setYear(v?.trim() || "")}>
          <SelectTrigger className="w-[120px]">
            <SelectValue placeholder="Year" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={y}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={fundedBy} onValueChange={(v) => setFundedBy(v?.trim() || "")}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All funders" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All funders</SelectItem>
            <SelectItem value="Shishir Kumar Mandal">Shishir Kumar Mandal</SelectItem>
            <SelectItem value="Rishikesh Singh">Rishikesh Singh</SelectItem>
            <SelectItem value="Binod Kumar Singh">Binod Kumar Singh</SelectItem>
            <SelectItem value="Manindra Mandal">Manindra Mandal</SelectItem>
            <SelectItem value="Vishnu Enterprise">Vishnu Enterprise</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {expenses.length > 0 && (
        <div className="rounded-xl border bg-gradient-to-r from-rose-500/10 to-orange-500/10 p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-rose-100 dark:bg-rose-900/30 p-2.5">
              <Wallet className="h-5 w-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Expenses</p>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-1">
                <p className="text-2xl sm:text-3xl font-bold tracking-tight">{formatCurrency(grandTotal)}</p>
                <p className="text-xs text-muted-foreground">incl. GST</p>
              </div>
              <div className="mt-1 text-xs space-y-0.5">
                <p className="text-muted-foreground">
                  Amount: <span className="font-medium text-foreground">{formatCurrency(totalAmount)}</span>
                  {totalGst > 0 && (
                    <span>
                      {" "}· GST: <span className="font-medium text-primary">{formatCurrency(totalGst)}</span>
                    </span>
                  )}
                </p>
                {(totalCgst > 0 || totalSgst > 0 || totalIgst > 0) && (
                  <p className="text-muted-foreground">
                    (CGST {formatCurrency(totalCgst)} · SGST {formatCurrency(totalSgst)} · IGST {formatCurrency(totalIgst)})
                  </p>
                )}
                <p className="text-muted-foreground">Real expenses only — bank deposits are savings</p>
              </div>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">{expenses.length} expense{expenses.length !== 1 ? "s" : ""}</span>
        </div>
      )}

      {expenses.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Wallet}
              title="No expenses yet"
              description="Add your first expense to start tracking"
              action={
                hasPerm(permissions, "expense.create") ? (
                <Link href="/expenses/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Expense
                  </Button>
                </Link>
                ) : undefined
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {expenses.map((expense, i) => {
            const cat = expense.categoryRel
            return (
              <Link key={expense.id} href={`/expenses/${expense.id}`}>
                <div className="stat-card group rounded-xl border bg-card p-5 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="rounded-lg bg-primary/10 p-1.5">
                        <Wallet className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <span className="text-sm font-medium">
                        {cat?.name || expense.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {expense.status === "PENDING" && <Clock className="h-3.5 w-3.5 text-amber-500" />}
                      {expense.status === "APPROVED" && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                      {expense.status === "REJECTED" && <XCircle className="h-3.5 w-3.5 text-rose-500" />}
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        expense.paymentMode === "CASH"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : expense.paymentMode === "BANK_TRANSFER"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                          : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}>
                        {paymentLabels[expense.paymentMode] || expense.paymentMode}
                      </span>
                    </div>
                  </div>
                  <p className="text-xl sm:text-2xl font-bold tracking-tight mb-2">
                    {formatCurrency(expense.amount)}
                  </p>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                      {formatDate(expense.date)}
                    </div>
                    {expense.vendorName && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                        Vendor: {expense.vendorName}
                      </div>
                    )}
                    {expense.gstAmount > 0 && (
                      <div className="flex items-center gap-1.5 text-primary">
                        <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                        GST: {formatCurrency(expense.gstAmount)}
                        {(expense.cgst > 0 || expense.sgst > 0 || expense.igst > 0) && (
                          <span className="text-muted-foreground">
                            (C:{formatCurrency(expense.cgst)} S:{formatCurrency(expense.sgst)} I:{formatCurrency(expense.igst)})
                          </span>
                        )}
                      </div>
                    )}
                    {expense.fundedBy && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                        <User className="h-3 w-3" />
                        {expense.fundedBy}
                      </div>
                    )}
                    {expense.attachment && (
                      <div className="flex items-center gap-1.5 text-primary">
                        <span className="w-1 h-1 rounded-full bg-muted-foreground/40" />
                        <Paperclip className="h-3 w-3" />
                        Bill attached
                      </div>
                    )}
                    {expense.description && (
                      <div className="flex items-start gap-1.5 line-clamp-1">
                        <span className="w-1 h-1 rounded-full bg-muted-foreground/40 mt-1.5 shrink-0" />
                        {expense.description}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
      </div>
        </TabsContent>

        <TabsContent value="deposits" className="data-horizontal:pt-0">
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border bg-gradient-to-r from-emerald-500/10 to-teal-500/10 p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/30 p-2.5">
                    <ArrowDownLeft className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Bank Deposited</p>
                    <p className="text-2xl sm:text-3xl font-bold tracking-tight">{formatCurrency(totalDeposits)}</p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">{deposits.length} deposit{deposits.length !== 1 ? "s" : ""}</span>
              </div>

              <Card>
                <CardContent className="p-5">
                  <h2 className="text-sm font-semibold mb-3">Deposited By Owner</h2>
                  {depositsByOwner.length === 0 && (
                    <p className="text-xs text-muted-foreground">No deposits yet.</p>
                  )}
                  <div className="space-y-2">
                    {depositsByOwner.map((o) => (
                      <div key={o.name} className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{o.name}</span>
                        <span className="font-medium">{formatCurrency(o.amount)}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Link href="/bank">
                <div className="stat-card group rounded-xl border bg-card p-5 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer h-full">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-primary/10 p-2.5">
                      <Landmark className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">Bank Wallet</p>
                      <p className="text-base font-bold">Manage on Bank →</p>
                    </div>
                  </div>
                </div>
              </Link>
            </div>

            <Card>
              <CardContent className="p-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted-foreground border-b">
                        <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                        <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Deposited By</th>
                        <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Description / Notes</th>
                        <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deposits.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-muted-foreground">
                            No bank deposits recorded yet.
                          </td>
                        </tr>
                      )}
                      {deposits.map((d) => (
                        <tr key={d.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(d.date)}</td>
                          <td className="py-2.5 pr-3">{d.ownerName || "—"}</td>
                          <td className="py-2.5 pr-3 max-w-96">
                            <p className="truncate">{d.description || "—"}</p>
                            {d.notes && <p className="text-xs text-muted-foreground truncate">{d.notes}</p>}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-medium whitespace-nowrap text-emerald-600">
                            +{formatCurrency(d.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </PageShell>
  )
}
