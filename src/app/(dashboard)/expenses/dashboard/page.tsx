import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { ExpenseDashboardClient } from "./expense-dashboard-client"

export default async function ExpenseDashboardPage() {
  const session = await requirePageView("expense.view")

  return <ExpenseDashboardClient />
}
