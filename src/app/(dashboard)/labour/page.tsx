import { getWorkers } from "@/actions/labour"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import { LabourClient } from "./labour-client"

export default async function LabourPage() {
  const session = await requirePageView("labour.view")

  const workers = await getWorkers(false)

  return <LabourClient workers={workers} permissions={resolvePermissions(session.user as any)} isSuperAdmin={!!session.user.isSuperAdmin} />
}
