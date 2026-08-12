import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { ExpenseReportsClient } from "./expense-reports-client"

export default async function ExpenseReportsPage() {
  const session = await requirePageView("expense.view")

  return <ExpenseReportsClient />
}
