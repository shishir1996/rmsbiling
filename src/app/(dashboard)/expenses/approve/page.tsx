import { requirePageView } from "@/lib/permissions"
import { ApproveExpensesClient } from "./approve-client"

export default async function ApproveExpensesPage() {
  await requirePageView("expense.view", "expense.approve")

  return <ApproveExpensesClient />
}
