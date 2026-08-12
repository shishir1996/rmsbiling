import { getOwnerBalances, getOwnerTransactions, getOwnerSelfFundedExpenses } from "@/actions/owner-cash"
import { requirePageView, can } from "@/lib/permissions"
import { OwnerCashClient } from "./owner-cash-client"

export default async function OwnerCashPage() {
  const session = await requirePageView("costsheet.view")

  const [balances, transactions, selfFundedExpenses] = await Promise.all([
    getOwnerBalances(),
    getOwnerTransactions(),
    getOwnerSelfFundedExpenses(),
  ])

  return (
    <OwnerCashClient
      balances={balances}
      transactions={transactions}
      selfFundedExpenses={selfFundedExpenses}
      canWrite={can(session.user as any, "costsheet.write")}
    />
  )
}
