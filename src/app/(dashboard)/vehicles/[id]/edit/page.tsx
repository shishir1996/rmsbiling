import { getVehicle } from "@/actions/vehicles"
import { notFound } from "next/navigation"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { VehicleForm } from "@/components/forms/vehicle-form"
import { PageShell } from "@/components/layout/page-shell"

export default async function EditVehiclePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePageView("vehicle.view", "vehicle.update")

  const vehicle = await getVehicle((await params).id)
  if (!vehicle) notFound()

  return (
    <PageShell title="Edit Vehicle" description={vehicle.regNumber}>
      <VehicleForm
        vehicleId={vehicle.id}
        defaultValues={{
          regNumber: vehicle.regNumber,
          type: vehicle.type as any,
          capacity: vehicle.capacity ?? undefined,
          driverName: vehicle.driverName ?? undefined,
          driverPhone: vehicle.driverPhone ?? undefined,
          status: vehicle.status as any,
        }}
      />
    </PageShell>
  )
}
