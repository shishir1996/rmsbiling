"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { customerSchema } from "@/lib/validations"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"

export async function getCustomers(search?: string, type?: string) {
  const where: any = {}
  if (search) {
    where.OR = [
      { companyName: { contains: search, mode: "insensitive" } },
      { phone: { contains: search } },
      { gstin: { contains: search } },
    ]
  }
  if (type) where.type = type

  return prisma.customer.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { invoices: true } },
    },
  })
}

export async function getCustomer(id: string) {
  return prisma.customer.findUnique({
    where: { id },
    include: {
      invoices: {
        orderBy: { date: "desc" },
        take: 20,
      },
      _count: { select: { invoices: true } },
    },
  })
}

export async function createCustomer(formData: FormData) {
  const session = await assertCan("customer.create")

  const raw = Object.fromEntries(formData)
  const parsed = customerSchema.parse(raw)
  // Empty GSTIN must be null (unique constraint)
  if (!parsed.gstin) parsed.gstin = null as any

  const customer = await prisma.customer.create({ data: parsed })

  await logActivity(session.user.id, "Customer Created", "customer", customer.id, JSON.stringify(parsed))
  revalidatePath("/dashboard/customers")
  return customer
}

export async function updateCustomer(id: string, formData: FormData) {
  const session = await assertCan("customer.update")

  const raw = Object.fromEntries(formData)
  const parsed = customerSchema.parse(raw)
  // Empty GSTIN must be null (unique constraint)
  if (!parsed.gstin) parsed.gstin = null as any

  const customer = await prisma.customer.update({
    where: { id },
    data: parsed,
  })

  await logActivity(session.user.id, "Customer Updated", "customer", id, JSON.stringify(parsed))
  revalidatePath("/dashboard/customers")
  return customer
}

export async function deleteCustomer(id: string) {
  const session = await assertCan("customer.delete")

  await prisma.customer.delete({ where: { id } })
  await logActivity(session.user.id, "Customer Deleted", "customer", id, "")
  revalidatePath("/dashboard/customers")
}
