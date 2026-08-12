import { getBankOverview } from "@/actions/bank"
import { requirePageView, can } from "@/lib/permissions"
import { redirect } from "next/navigation"
import { BankClient } from "./bank-client"

export default async function BankPage() {
  const session = await requirePageView("bank.view")

  const overview = await getBankOverview()
  return (
    <BankClient
      overview={overview}
      isOwner={can(session.user as any, "bank.migrate")}
      canWrite={can(session.user as any, "bank.create")}
    />
  )
}
