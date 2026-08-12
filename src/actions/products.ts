"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"

function parseForm(formData: FormData) {
  return {
    name: formData.get("name") as string,
    unit: formData.get("unit") as string || "Nos.",
    price: parseFloat(formData.get("price") as string) || 0,
    hsnCode: formData.get("hsnCode") as string || "",
    description: formData.get("description") as string || "",
    currentStock: parseInt(formData.get("currentStock") as string) || 0,
    minStockLevel: parseInt(formData.get("minStockLevel") as string) || 0,
  }
}

export async function getProducts(search?: string) {
  const where: any = {}
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { hsnCode: { contains: search } },
    ]
  }

  return prisma.product.findMany({
    where,
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  })
}

export async function getProduct(id: string) {
  return prisma.product.findUnique({ where: { id } })
}

export async function getDefaultProduct() {
  return prisma.product.findFirst({ where: { isDefault: true } })
}

export async function createProduct(formData: FormData) {
  const session = await assertCan("product.create")

  const data = parseForm(formData)
  const product = await prisma.product.create({ data })

  await logActivity(session.user.id, "Product Created", "product", product.id, JSON.stringify(data))
  revalidatePath("/dashboard/products")
  return product
}

export async function updateProduct(id: string, formData: FormData) {
  const session = await assertCan("product.update")

  const data = parseForm(formData)
  const product = await prisma.product.update({ where: { id }, data })

  await logActivity(session.user.id, "Product Updated", "product", id, JSON.stringify(data))
  revalidatePath("/dashboard/products")
  return product
}

export async function deleteProduct(id: string) {
  const session = await assertCan("product.delete")

  await prisma.product.delete({ where: { id } })
  await logActivity(session.user.id, "Product Deleted", "product", id, "")
  revalidatePath("/dashboard/products")
}
