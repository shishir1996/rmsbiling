import { getVehicles, getTransportFees } from "@/actions/vehicles"
import { VehiclesClient } from "./vehicles-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string }>
}) {
  const session = await requirePageView("vehicle.view")

  const sp = await searchParams
  const [vehicles, transportFees] = await Promise.all([
    getVehicles(sp.search, sp.status),
    getTransportFees(),
  ])
  return <VehiclesClient vehicles={vehicles} transportFees={transportFees} permissions={resolvePermissions(session.user as any)} />
}
