"use client"

import { Button } from "@/components/ui/button"
import { Trash2, Pencil } from "lucide-react"
import { deleteExpense } from "@/actions/expenses"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

import { hasPerm } from "@/hooks/use-current-role"
export function ExpenseActions({
  expenseId,
  permissions,
}: {
  expenseId: string
  permissions: string[]
}) {
  const router = useRouter()

  async function handleDelete() {
    try {
      await deleteExpense(expenseId)
      toast.success("Expense deleted")
      router.push("/expenses")
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    }
  }

  return (
    <div className="flex items-center gap-2">
      {hasPerm(permissions, "expense.update") && (
      <Link href={`/expenses/${expenseId}/edit`}>
        <Button variant="outline" size="sm">
          <Pencil className="h-4 w-4 mr-2" />
          Edit
        </Button>
      </Link>
      )}
      {hasPerm(permissions, "expense.delete") && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" size="sm"><Trash2 className="h-4 w-4 mr-2" />Delete</Button>} />
          <AlertDialogContent className="p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                <Trash2 className="h-6 w-6 text-white" />
              </div>
              <AlertDialogTitle className="text-lg font-semibold text-white">Delete Expense?</AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-rose-100 mt-1">This will permanently delete this expense. This action cannot be undone.</AlertDialogDescription>
            </div>
            <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
              <AlertDialogCancel>Keep Expense</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete Expense</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
