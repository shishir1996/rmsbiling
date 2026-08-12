import { getGstPayments } from "@/actions/gst-payments"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import { GstPaymentsClient } from "./gst-payments-client"

export default async function GstPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>
}) {
  const session = await requirePageView("gst.view")

  const sp = await searchParams
  const payments = await getGstPayments({ month: sp.month, year: sp.year })

  return <GstPaymentsClient payments={payments} permissions={resolvePermissions(session.user as any)} />
}
