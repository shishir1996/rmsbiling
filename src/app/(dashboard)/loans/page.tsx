import { getLoans } from "@/actions/loans"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import { LoansClient } from "./loans-client"

export default async function LoansPage() {
  const session = await requirePageView("loan.view")

  const loans = await getLoans()

  return <LoansClient loans={loans} permissions={resolvePermissions(session.user as any)} />
}
