import { VehicleForm } from "@/components/forms/vehicle-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView } from "@/lib/permissions"

export default async function Page() {
  await requirePageView("vehicle.view", "vehicle.create")

  return (
    <PageShell title="Add Vehicle" description="Add a new logistics vehicle">
      <VehicleForm />
    </PageShell>
  )
}
