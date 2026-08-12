"use client"

import { Badge } from "@/components/ui/badge"
import { formatCurrency } from "@/lib/utils"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts"
import {
  IndianRupee,
  Users,
  Truck,
  FileText,
  TrendingUp,
  Clock,
  Wallet,
  Landmark,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  UserCheck,
  BarChart3,
  AlertTriangle,
  Package,
  Car,
  type LucideIcon,
} from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { PageShell } from "@/components/layout/page-shell"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn, StaggerGroup, StaggerItem } from "@/components/shared/motion"

const CHART_COLORS = ["#3b82f6", "#22c55e", "#f97316", "#ef4444", "#a855f7", "#06b6d4"]

function ProfitCard({
  title,
  value,
  icon: Icon,
  color,
  subtitle,
}: {
  title: string
  value: string
  icon: LucideIcon
  color: string
  subtitle?: string
}) {
  return (
    <div className="rounded-xl border bg-card p-4 sm:p-5 transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5">
      <div className="flex items-center gap-3 mb-3">
        <div className={`rounded-lg p-2 ${color}`}>
          <Icon className="h-4 w-4" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{title}</p>
      </div>
      <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">{value}</p>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      )}
    </div>
  )
}

const PERIODS = [
  { value: "day", label: "Today" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
]

export function DashboardClient({
  stats,
  monthlySales,
  gstVsNonGst,
  topCustomers,
  vehicleUsage,
  recentInvoices,
  profit,
  lowStock,
  period,
  month,
  year,
  userName,
}: {
  stats: {
    todaySales: number
    monthSales: number
    totalCustomers: number
    gstCustomers: number
    nonGstCustomers: number
    todayDispatch: number
    monthDispatch: number
    totalInvoices: number
    outstanding: number
  }
  monthlySales: { month: string; total: number }[]
  gstVsNonGst: { gst: number; nonGst: number }
  topCustomers: { name: string; total: number }[]
  vehicleUsage: { name: string; trips: number }[]
  recentInvoices: any[]
  profit: {
    revenue: number
    expenses: number
    gstCollected: number
    gstPaid: number
    netGst: number
    netProfit: number
    profitAfterTax: number
  }
  lowStock: { id: string; name: string; currentStock: number; minStockLevel: number; unit: string }[]
  period: string
  month: string
  year: string
  userName: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const periodLabel = PERIODS.find((p) => p.value === period)?.label || "This Month"

  const pieData = [
    { name: "GST", value: gstVsNonGst.gst },
    { name: "Non-GST", value: gstVsNonGst.nonGst },
  ]

  const profitMargin = profit.revenue > 0 ? ((profit.netProfit / profit.revenue) * 100).toFixed(1) : "0.0"
  const marginAfterTax = profit.revenue > 0 ? ((profit.profitAfterTax / profit.revenue) * 100).toFixed(1) : "0.0"

  function navigateWithParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      params.set(key, value)
    }
    router.push(`/?${params.toString()}`)
  }

  const now = new Date()

  return (
    <PageShell
      title="Dashboard"
      description={
        <>
          Welcome back, <span className="font-medium text-foreground">{userName}</span>
        </>
      }
      actions={
        <div className="flex items-center gap-2 bg-gradient-to-r from-primary/5 to-primary/10 rounded-lg p-1 border border-primary/10">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => navigateWithParams({ period: p.value })}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                period === p.value
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/50"
              }`}
            >
              {p.label}
            </button>
          ))}
          {period !== "day" && (
            <>
              <span className="text-muted-foreground/40">|</span>
              <select
                value={month}
                onChange={(e) => navigateWithParams({ month: e.target.value, period: "month" })}
                className="bg-transparent text-sm text-muted-foreground hover:text-foreground hover:bg-background/50 px-2 py-1.5 rounded-md cursor-pointer outline-none transition-colors"
              >
                {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((name, i) => (
                  <option key={i + 1} value={String(i + 1)}>{name}</option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => navigateWithParams({ year: e.target.value })}
                className="bg-transparent text-sm text-muted-foreground hover:text-foreground hover:bg-background/50 px-2 py-1.5 rounded-md cursor-pointer outline-none transition-colors"
              >
                {Array.from({ length: 5 }, (_, i) => {
                  const y = now.getFullYear() - 2 + i
                  return <option key={y} value={String(y)}>{y}</option>
                })}
              </select>
            </>
          )}
        </div>
      }
    >
    <div className="space-y-8">

      {/* Overview Stats */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        <StatCard
          title="Today's Sales"
          value={formatCurrency(stats.todaySales)}
          icon={IndianRupee}
          gradient="blue"
          delay={0}
          className="col-span-2 md:col-span-1"
        />
        <StatCard
          title="Monthly Sales"
          value={formatCurrency(stats.monthSales)}
          icon={TrendingUp}
          gradient="green"
          delay={0.05}
          className="col-span-2 md:col-span-1"
        />
        <StatCard
          title="Customers"
          value={String(stats.totalCustomers)}
          icon={Users}
          gradient="purple"
          description={`${stats.gstCustomers} GST · ${stats.nonGstCustomers} Non-GST`}
          delay={0.1}
        />
        <StatCard
          title="Dispatch"
          value={String(stats.todayDispatch)}
          icon={Truck}
          gradient="amber"
          description={`${stats.monthDispatch} this month`}
          delay={0.15}
        />
        <StatCard
          title="Invoices"
          value={String(stats.totalInvoices)}
          icon={FileText}
          gradient="cyan"
          delay={0.2}
        />
        <StatCard
          title="Outstanding"
          value={formatCurrency(stats.outstanding)}
          icon={Clock}
          gradient="rose"
          description="Pending payments"
          delay={0.25}
          className="col-span-2 md:col-span-1"
        />
      </div>

      {/* Profit & Loss */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Profit & Loss</h2>
            <p className="text-sm text-muted-foreground">{periodLabel} overview</p>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-muted-foreground">Margin: {profitMargin}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span className="text-muted-foreground">Post-GST: {marginAfterTax}%</span>
            </div>
          </div>
        </div>

        <StaggerGroup className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <ProfitCard
              title="Revenue"
              value={formatCurrency(profit.revenue)}
              icon={ArrowUpRight}
              color="text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
            />
          </StaggerItem>
          <StaggerItem>
            <ProfitCard
              title="Expenses"
              value={formatCurrency(profit.expenses)}
              icon={ArrowDownRight}
              color="text-rose-600 bg-rose-100 dark:bg-rose-900/40 dark:text-rose-400"
            />
          </StaggerItem>
          <StaggerItem>
            <ProfitCard
              title="Net Profit"
              value={formatCurrency(profit.netProfit)}
              icon={Wallet}
              color={profit.netProfit >= 0
                ? "text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                : "text-rose-600 bg-rose-100 dark:bg-rose-900/40 dark:text-rose-400"
              }
              subtitle={`${profitMargin}% margin`}
            />
          </StaggerItem>
          <StaggerItem>
            <ProfitCard
              title="Profit After GST"
              value={formatCurrency(profit.profitAfterTax)}
              icon={Landmark}
              color={profit.profitAfterTax >= 0
                ? "text-blue-600 bg-blue-100 dark:bg-blue-900/40 dark:text-blue-400"
                : "text-rose-600 bg-rose-100 dark:bg-rose-900/40 dark:text-rose-400"
              }
              subtitle={`GST: ${formatCurrency(profit.netGst)}`}
            />
          </StaggerItem>
        </StaggerGroup>

        {/* Mini progress bar */}
        {profit.revenue > 0 && (
          <div className="mt-4 rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground">Revenue vs Expenses</span>
              <span className="font-medium">{formatCurrency(profit.revenue - profit.expenses)} net</span>
            </div>
            <div className="h-3 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-emerald-500 bg-[length:200%_100%] animate-shimmer transition-all"
                style={{ width: `${Math.min((profit.revenue / Math.max(profit.revenue, profit.expenses)) * 100, 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>Revenue: {formatCurrency(profit.revenue)}</span>
              <span>Expenses: {formatCurrency(profit.expenses)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Monthly Sales Chart */}
        <FadeIn delay={0} className="rounded-xl border bg-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-semibold">Monthly Sales</h3>
              <p className="text-xs text-muted-foreground">{new Date().getFullYear()}</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-2">
              <BarChart3 className="h-4 w-4 text-primary" />
            </div>
          </div>
          <div className="h-72">
            {monthlySales.some((m) => m.total > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySales} barCategoryGap={8}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/60" vertical={false} />
                  <XAxis dataKey="month" className="text-xs text-muted-foreground" axisLine={false} tickLine={false} />
                  <YAxis className="text-xs text-muted-foreground" axisLine={false} tickLine={false} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip
                    formatter={(value: any) => [formatCurrency(Number(value)), "Sales"]}
                    contentStyle={{ borderRadius: "8px", border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}
                  />
                  <Bar dataKey="total" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">No sales data yet</div>
            )}
          </div>
        </FadeIn>

        {/* GST Distribution */}
        <FadeIn delay={0.06} className="rounded-xl border bg-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-semibold">GST vs Non-GST</h3>
              <p className="text-xs text-muted-foreground">Revenue distribution</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-2">
              <Receipt className="h-4 w-4 text-primary" />
            </div>
          </div>
          <div className="h-72">
            {pieData.some((d) => d.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={4}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${formatCurrency(value)}`}
                  >
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any) => formatCurrency(Number(value))}
                    contentStyle={{ borderRadius: "8px", border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">No data yet</div>
            )}
          </div>
        </FadeIn>

        {/* Top Customers */}
        <FadeIn delay={0.12} className="rounded-xl border bg-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-semibold">Top Customers</h3>
              <p className="text-xs text-muted-foreground">Highest revenue</p>
            </div>
            <div className="rounded-lg bg-primary/10 p-2">
              <UserCheck className="h-4 w-4 text-primary" />
            </div>
          </div>
          <div className="h-72">
            {topCustomers.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topCustomers} layout="vertical" margin={{ left: 80 }} barCategoryGap={8}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted/60" horizontal={false} />
                  <XAxis type="number" className="text-xs text-muted-foreground" axisLine={false} tickLine={false} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="name" className="text-xs text-muted-foreground" width={70} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: any) => [formatCurrency(Number(value)), "Total"]}
                    contentStyle={{ borderRadius: "8px", border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }}
                  />
                  <Bar dataKey="total" fill="#22c55e" radius={[0, 6, 6, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">No customer data yet</div>
              )}
            </div>
          </FadeIn>

          {/* Vehicle Usage */}
          <FadeIn delay={0.18} className="rounded-xl border bg-card p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold">Vehicle Usage</h3>
                <p className="text-xs text-muted-foreground">Trip count</p>
              </div>
              <div className="rounded-lg bg-primary/10 p-2">
                <Car className="h-4 w-4 text-primary" />
              </div>
            </div>
            <div className="h-72">
              {vehicleUsage.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={vehicleUsage} layout="vertical" margin={{ left: 80 }} barCategoryGap={8}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted/60" horizontal={false} />
                    <XAxis type="number" className="text-xs text-muted-foreground" axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" className="text-xs text-muted-foreground" width={70} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid hsl(var(--border))", background: "hsl(var(--card))" }} />
                    <Bar dataKey="trips" fill="#22c55e" radius={[0, 6, 6, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">No vehicle data yet</div>
            )}
          </div>
        </FadeIn>
      </div>

      {/* Low Stock Alert */}
      {lowStock.length > 0 && (
        <FadeIn delay={0.1} className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 overflow-hidden">
          <div className="flex items-center gap-3 p-4 bg-gradient-to-r from-rose-500/10 to-transparent">
            <div className="rounded-lg bg-rose-100 dark:bg-rose-900/30 p-2">
              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-rose-800 dark:text-rose-300">Low Stock Alert</h3>
              <p className="text-xs text-rose-600/70 dark:text-rose-400/70">{lowStock.length} product{lowStock.length > 1 ? "s" : ""} below minimum stock level</p>
            </div>
          </div>
          <div className="divide-y divide-rose-100 dark:divide-rose-900/30">
            {lowStock.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div className="flex items-center gap-2">
                  <Package className="h-3.5 w-3.5 text-rose-500" />
                  <span className="font-medium">{p.name}</span>
                </div>
                <div className="text-right">
                  <span className="font-semibold text-rose-600 dark:text-rose-400">{p.currentStock.toLocaleString()}</span>
                  <span className="text-muted-foreground"> / {p.minStockLevel.toLocaleString()} {p.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </FadeIn>
      )}

      {/* Recent Invoices */}
      <FadeIn delay={0.14} className="rounded-xl border bg-card overflow-hidden">
        <div className="flex items-center justify-between p-6 pb-4">
          <div>
            <h3 className="text-sm font-semibold">Recent Invoices</h3>
            <p className="text-xs text-muted-foreground">Latest 10 transactions</p>
          </div>
          <div className="rounded-lg bg-primary/10 p-2">
            <FileText className="h-4 w-4 text-primary" />
          </div>
        </div>
        <div>
          {recentInvoices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/30">
                    <th className="text-left py-3 px-6 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Invoice #</th>
                    <th className="text-left py-3 px-6 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                    <th className="text-left py-3 px-6 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Vehicle</th>
                    <th className="text-right py-3 px-6 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Amount</th>
                    <th className="text-right py-3 px-6 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentInvoices.map((inv: any, i: number) => (
                    <tr key={inv.id} className={`border-b last:border-0 hover:bg-muted/20 transition-colors ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                      <td className="py-3 px-6">
                        <span className="font-mono text-xs font-medium">{inv.invoiceNumber}</span>
                      </td>
                      <td className="py-3 px-6 font-medium">{inv.customer.companyName}</td>
                      <td className="py-3 px-6 text-muted-foreground">{inv.vehicle?.regNumber || "—"}</td>
                      <td className="py-3 px-6 text-right font-semibold">{formatCurrency(inv.grandTotal)}</td>
                      <td className="py-3 px-6 text-right">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            inv.paymentStatus === "PAID"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                              : inv.paymentStatus === "PARTIAL"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            inv.paymentStatus === "PAID"
                              ? "bg-emerald-500"
                              : inv.paymentStatus === "PARTIAL"
                              ? "bg-amber-500"
                              : "bg-rose-500"
                          }`} />
                          {inv.paymentStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No invoices yet"
              description="Create your first invoice to get started."
            />
          )}
        </div>
      </FadeIn>
    </div>
    </PageShell>
  )
}
