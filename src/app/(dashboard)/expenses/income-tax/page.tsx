import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { IncomeTaxReportClient } from "./income-tax-client"

export default async function IncomeTaxPage() {
  const session = await requirePageView("expense.view")

  return <IncomeTaxReportClient />
}
