"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"

export async function getProductions(searchParams?: {
  productId?: string
  month?: string
  year?: string
}) {
  const where: any = {}
  const { productId, month, year } = searchParams || {}

  if (productId) where.productId = productId
  if (month || year) {
    const y = year ? parseInt(year) : new Date().getFullYear()
    if (month) {
      const m = parseInt(month) - 1
      where.date = {
        gte: new Date(y, m, 1),
        lt: new Date(y, m + 1, 1),
      }
    } else {
      where.date = {
        gte: new Date(y, 0, 1),
        lt: new Date(y + 1, 0, 1),
      }
    }
  }

  return prisma.production.findMany({
    where,
    include: { product: { select: { name: true, unit: true } } },
    orderBy: { date: "desc" },
  })
}

export async function createProduction(formData: FormData) {
  const session = await assertCan("production.create")

  const date = formData.get("date") as string
  const productId = formData.get("productId") as string
  const quantity = parseInt(formData.get("quantity") as string) || 0
  const notes = (formData.get("notes") as string) || ""

  if (!productId || quantity <= 0) throw new Error("Invalid production data")

  const production = await prisma.production.create({
    data: {
      date: new Date(date || new Date()),
      quantity,
      productId,
      notes,
    },
  })

  await prisma.product.update({
    where: { id: productId },
    data: { currentStock: { increment: quantity } },
  })

  await logActivity(session.user.id, "Production Recorded", "production", production.id, `${quantity} units`)
  revalidatePath("/dashboard/production")
  return production
}

export async function deleteProduction(id: string) {
  const session = await assertCan("production.delete")

  const production = await prisma.production.findUnique({ where: { id } })
  if (!production) throw new Error("Production record not found")

  await prisma.product.update({
    where: { id: production.productId },
    data: { currentStock: { decrement: production.quantity } },
  })

  await prisma.production.delete({ where: { id } })
  await logActivity(session.user.id, "Production Deleted", "production", id, "")
  revalidatePath("/dashboard/production")
}
