import { getInvoices } from "@/actions/invoices"
import { InvoicesClient } from "./invoices-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; page?: string; type?: string }>
}) {
  const session = await requirePageView("invoice.view")

  const sp = await searchParams
  const result = await getInvoices({
    search: sp.search,
    status: sp.status,
    type: sp.type,
    page: parseInt(sp.page || "1"),
  })

  return (
    <InvoicesClient
      invoices={result.invoices}
      total={result.total}
      pages={result.pages}
      permissions={resolvePermissions(session.user as any)}
    />
  )
}
