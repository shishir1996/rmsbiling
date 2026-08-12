"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Wallet,
  IndianRupee,
  Factory,
  Landmark,
  Building2,
  Clock,
  CheckCircle2,
  Calendar,
  TrendingUp,
  PieChart,
  ArrowUpRight,
  ArrowDownRight,
  Banknote,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { getExpenseDashboard } from "@/actions/expense-dashboard"
import { PageShell } from "@/components/layout/page-shell"
import { StatCard } from "@/components/ui/stat-card"
import { FadeIn } from "@/components/shared/motion"

type DashboardData = Awaited<ReturnType<typeof getExpenseDashboard>>

export function ExpenseDashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getExpenseDashboard()
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="space-y-6 page-content">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Expense Dashboard</h1>
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}><CardContent className="pt-4 pb-3"><div className="h-16 animate-pulse bg-muted rounded" /></CardContent></Card>
          ))}
        </div>
      </div>
    )
  }

  if (!data) return null

  return (
    <PageShell
      title="Expense Dashboard"
      description={data.fyLabel}
    >
      <div className="space-y-6">

      {/* Summary Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <StatCard
          title="Total Cash Outflow"
          value={formatCurrency(data.allTime.total)}
          icon={Banknote}
          gradient="rose"
          description={`${data.allTime.count} expenses`}
          delay={0}
        />
        <StatCard
          title="Current Month"
          value={formatCurrency(data.currentMonth.amount)}
          icon={Calendar}
          gradient="blue"
          description={`${data.currentMonth.count} expenses`}
          delay={0.05}
        />
        <StatCard
          title="Financial Year"
          value={formatCurrency(data.financialYear.amount)}
          icon={TrendingUp}
          gradient="purple"
          description={`${data.financialYear.count} expenses`}
          delay={0.1}
        />
        <StatCard
          title="GST ITC Eligible"
          value={formatCurrency(data.gstEligible.amount)}
          icon={Landmark}
          gradient="green"
          description={`GST: ${formatCurrency(data.gstEligible.gstAmount)}`}
          delay={0.15}
        />
        <StatCard
          title="Non-GST Expenses"
          value={formatCurrency(data.nonGst.amount)}
          icon={Building2}
          gradient="amber"
          description={`${data.nonGst.count} expenses`}
          delay={0.2}
        />
        <StatCard
          title="Capital Assets"
          value={formatCurrency(data.capitalAsset.amount)}
          icon={Factory}
          gradient="teal"
          description={`${data.capitalAsset.count} assets`}
          delay={0.25}
        />
        <StatCard
          title="Pending Approval"
          value={data.pending}
          icon={Clock}
          gradient="orange"
          description="expenses"
          delay={0.3}
        />
        <StatCard
          title="Approved"
          value={data.allTime.count}
          icon={CheckCircle2}
          gradient="green"
          description="total approved"
          delay={0.35}
        />
      </div>

      {/* Category Breakdown */}
      <FadeIn delay={0.2}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <PieChart className="h-4 w-4" />
              Category Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No approved expenses yet</p>
            ) : (
              <div className="space-y-3">
                {data.categoryBreakdown.map((item) => {
                  const maxAmount = data.categoryBreakdown[0]?.amount || 1
                  const pct = Math.round((item.amount / maxAmount) * 100)
                  return (
                    <div key={item.categoryId}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium">{item.categoryName}</span>
                        <span className="text-muted-foreground">{formatCurrency(item.amount)}</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </FadeIn>
      </div>
    </PageShell>
  )
}
