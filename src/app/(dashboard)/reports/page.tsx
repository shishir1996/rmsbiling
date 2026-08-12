import { ReportsClient } from "./reports-client"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function ReportsPage() {
  const session = await requirePageView("report.view")

  return <ReportsClient />
}
