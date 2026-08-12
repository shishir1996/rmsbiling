import { getDashboardStats, getMonthlySales, getGstVsNonGst, getTopCustomers, getVehicleUsage, getRecentInvoices, getProfitData, getLowStockProducts } from "@/lib/queries"
import { DashboardClient } from "./dashboard-client"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"

function getPeriodRange(period: string, month?: string, year?: string) {
  const now = new Date()
  const y = year ? parseInt(year) : now.getFullYear()
  const m = month ? parseInt(month) - 1 : now.getMonth()

  switch (period) {
    case "day":
      return {
        start: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
        end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59),
        label: "Today",
      }
    case "year":
      return {
        start: new Date(y, 0, 1),
        end: new Date(y, 11, 31, 23, 59, 59),
        label: `Year ${y}`,
      }
    default:
      return {
        start: new Date(y, m, 1),
        end: new Date(y, m + 1, 0, 23, 59, 59),
        label: `Month ${m + 1}/${y}`,
      }
  }
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; month?: string; year?: string }>
}) {
  const session = await auth()
  if (!session) redirect("/login")

  const sp = await searchParams
  const period = sp.period || "month"
  const { start, end, label } = getPeriodRange(period, sp.month, sp.year)

  const [stats, monthlySales, gstVsNonGst, topCustomers, vehicleUsage, recentInvoices, profit, lowStock] =
    await Promise.all([
      getDashboardStats(),
      getMonthlySales(new Date().getFullYear()),
      getGstVsNonGst(),
      getTopCustomers(),
      getVehicleUsage(),
      getRecentInvoices(),
      getProfitData(start, end),
      getLowStockProducts(),
    ])

  return (
    <DashboardClient
      stats={stats}
      monthlySales={monthlySales}
      gstVsNonGst={gstVsNonGst}
      topCustomers={topCustomers}
      vehicleUsage={vehicleUsage}
      recentInvoices={recentInvoices}
      profit={profit}
      lowStock={lowStock}
      period={period}
      month={sp.month || String(new Date().getMonth() + 1)}
      year={sp.year || String(new Date().getFullYear())}
      userName={session.user?.name || session.user?.email || "User"}
    />
  )
}
