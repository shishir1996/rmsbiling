"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { z } from "zod"

const paymentSchema = z.object({
  date: z.string().min(1),
  challanNo: z.string().min(1, "Challan number is required"),
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2020),
  amount: z.coerce.number().positive("Amount must be positive"),
  paymentMode: z.string().default("ONLINE"),
  remarks: z.string().optional().default(""),
})

export async function createGstPayment(data: z.infer<typeof paymentSchema>) {
  const session = await assertCan("gst.write")

  const parsed = paymentSchema.parse(data)
  const payment = await prisma.gstPayment.create({
    data: {
      date: new Date(parsed.date),
      challanNo: parsed.challanNo,
      periodMonth: parsed.periodMonth,
      periodYear: parsed.periodYear,
      amount: parsed.amount,
      paymentMode: parsed.paymentMode,
      remarks: parsed.remarks || null,
    },
  })

  await logActivity(session.user.id, "GST Payment Recorded", "gstPayment", payment.id, `₹${parsed.amount}`)
  revalidatePath("/gst-payments")
  return payment
}

export async function getGstPayments(params?: { month?: string; year?: string }) {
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
  return prisma.gstPayment.findMany({ where, orderBy: { date: "desc" } })
}

export async function deleteGstPayment(id: string) {
  const session = await assertCan("gst.write")
  await prisma.gstPayment.delete({ where: { id } })
  await logActivity(session.user.id, "GST Payment Deleted", "gstPayment", id, "")
  revalidatePath("/gst-payments")
}
