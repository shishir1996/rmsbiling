"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { z } from "zod"

const adjustmentSchema = z.object({
  type: z.enum(["CREDIT", "DEBIT"]),
  invoiceId: z.string().optional().or(z.literal("")),
  customerId: z.string().optional().or(z.literal("")),
  date: z.string().min(1),
  reason: z.string().min(1, "Reason is required"),
  taxableValue: z.coerce.number().min(0),
  cgst: z.coerce.number().min(0).default(0),
  sgst: z.coerce.number().min(0).default(0),
  igst: z.coerce.number().min(0).default(0),
})

export async function createAdjustment(data: z.infer<typeof adjustmentSchema>) {
  const session = await assertCan("adjustment.create")

  const parsed = adjustmentSchema.parse(data)
  const totalGst = parsed.cgst + parsed.sgst + parsed.igst
  const totalAmount = parsed.taxableValue + totalGst

  const note = await prisma.adjustmentNote.create({
    data: {
      type: parsed.type,
      invoiceId: parsed.invoiceId || null,
      customerId: parsed.customerId || null,
      date: new Date(parsed.date),
      reason: parsed.reason,
      taxableValue: parsed.taxableValue,
      cgst: parsed.cgst,
      sgst: parsed.sgst,
      igst: parsed.igst,
      totalAmount,
    },
  })

  await logActivity(session.user.id, `${parsed.type === "CREDIT" ? "Credit" : "Debit"} Note Created`, "adjustment", note.id, parsed.reason)
  revalidatePath("/adjustments")
  return note
}

export async function getAdjustments(params?: { month?: string; year?: string }) {
  const where: any = {}
  if (params?.month || params?.year) {
    const y = params.year ? parseInt(params.year) : new Date().getFullYear()
    if (params?.month) {
      const m = parseInt(params.month) - 1
      where.date = { gte: new Date(y, m, 1), lt: new Date(y, m + 1, 1) }
    } else {
      where.date = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) }
    }
  }
  return prisma.adjustmentNote.findMany({ where, orderBy: { date: "desc" } })
}

export async function deleteAdjustment(id: string) {
  const session = await assertCan("adjustment.delete")
  await prisma.adjustmentNote.delete({ where: { id } })
  await logActivity(session.user.id, "Adjustment Deleted", "adjustment", id, "")
  revalidatePath("/adjustments")
}
