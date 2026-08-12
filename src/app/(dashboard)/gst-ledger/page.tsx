import { getGstLedger, getHsnSummary, getItcLedger } from "@/lib/queries"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { GstLedgerClient } from "./gst-ledger-client"

export default async function GstLedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; year?: string }>
}) {
  const session = await requirePageView("gst.view")

  const sp = await searchParams
  const month = sp.month || String(new Date().getMonth() + 1)
  const year = sp.year || String(new Date().getFullYear())

  const [data, hsnData, itcData] = await Promise.all([
    getGstLedger(month, year),
    getHsnSummary(month, year),
    getItcLedger(),
  ])

  return <GstLedgerClient data={data} hsnData={hsnData} itcData={itcData} month={month} year={year} />
}
