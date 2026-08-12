import { getAdjustments } from "@/actions/adjustments"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import { AdjustmentsClient } from "./adjustments-client"

export default async function AdjustmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>
}) {
  const session = await requirePageView("adjustment.view")

  const sp = await searchParams
  const adjustments = await getAdjustments({ month: sp.month, year: sp.year })

  return <AdjustmentsClient adjustments={adjustments} permissions={resolvePermissions(session.user as any)} />
}
