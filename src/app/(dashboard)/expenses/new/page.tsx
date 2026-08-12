import { ExpenseForm } from "@/components/forms/expense-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function NewExpensePage() {
  const session = await requirePageView("expense.view", "expense.create")

  return (
    <PageShell title="Add Expense" description="Record a new business expense">
      <ExpenseForm />
    </PageShell>
  )
}
