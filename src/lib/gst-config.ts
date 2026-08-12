import { prisma } from "@/lib/db"
import type { GstConfig } from "./utils"

const DEFAULTS: GstConfig = { cgstRate: 6, sgstRate: 6, igstRate: 12 }

export async function getGstConfig(): Promise<GstConfig> {
  const keys = ["gstCgstRate", "gstSgstRate", "gstIgstRate"]
  const settings = await prisma.companySetting.findMany({
    where: { key: { in: keys } },
  })
  const map: Record<string, string> = {}
  for (const s of settings) map[s.key] = s.value

  return {
    cgstRate: map.gstCgstRate ? parseFloat(map.gstCgstRate) : DEFAULTS.cgstRate,
    sgstRate: map.gstSgstRate ? parseFloat(map.gstSgstRate) : DEFAULTS.sgstRate,
    igstRate: map.gstIgstRate ? parseFloat(map.gstIgstRate) : DEFAULTS.igstRate,
  }
}
