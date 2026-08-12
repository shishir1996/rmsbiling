import { getExpenses } from "@/actions/expenses"
import { getBankOverview } from "@/actions/bank"
import { ExpensesClient } from "./expenses-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string; month?: string; year?: string; fundedBy?: string; tab?: string }>
}) {
  const session = await requirePageView("expense.view")

  const sp = await searchParams
  const [expenses, overview] = await Promise.all([
    getExpenses(
      sp.search,
      sp.category,
      sp.month,
      sp.year,
      sp.fundedBy
    ),
    getBankOverview(),
  ])
  const deposits = overview.transactions
    .filter((t) => t.type === "CREDIT")
    .map((t) => ({
      id: t.id,
      date: t.date,
      amount: t.amount,
      ownerName: t.ownerName,
      description: t.description,
      notes: t.notes,
    }))
  return (
    <ExpensesClient
      expenses={expenses}
      deposits={deposits}
      depositsByOwner={overview.ownerLedger}
      initialTab={sp.tab === "deposits" ? "deposits" : "expenses"}
      permissions={resolvePermissions(session.user as any)}
    />
  )
}
