import { getCustomers } from "@/actions/customers"
import { CustomersClient } from "./customers-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; type?: string }>
}) {
  const session = await requirePageView("customer.view")

  const sp = await searchParams
  const customers = await getCustomers(sp.search, sp.type)

  return <CustomersClient customers={customers} permissions={resolvePermissions(session.user as any)} />
}
