"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { z } from "zod"

const categorySchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  group: z.string().min(1),
  gstEligible: z.boolean().default(false),
  incomeTaxDeductible: z.boolean().default(true),
  capitalAsset: z.boolean().default(false),
  cashOutflow: z.boolean().default(true),
  manufacturingCost: z.boolean().default(false),
  isBankDeposit: z.boolean().default(false),
  defaultGstRate: z.coerce.number().min(0).max(100).default(0),
  active: z.boolean().default(true),
})

export async function getExpenseCategories(activeOnly = true) {
  return prisma.expenseCategory.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: { sortOrder: "asc" },
  })
}

export async function createExpenseCategory(data: z.infer<typeof categorySchema>) {
  const session = await assertCan("category.write")

  const parsed = categorySchema.parse(data)
  const maxOrder = await prisma.expenseCategory.aggregate({ _max: { sortOrder: true } })

  const cat = await prisma.expenseCategory.create({
    data: { ...parsed, sortOrder: (maxOrder._max.sortOrder ?? 0) + 1 },
  })

  await logActivity(session.user.id, "Expense Category Created", "expense", cat.id, parsed.name)
  revalidatePath("/settings")
  return cat
}

export async function updateExpenseCategory(id: string, data: z.infer<typeof categorySchema>) {
  const session = await assertCan("category.write")

  const parsed = categorySchema.parse(data)
  const cat = await prisma.expenseCategory.update({ where: { id }, data: parsed })

  await logActivity(session.user.id, "Expense Category Updated", "expense", id, parsed.name)
  revalidatePath("/settings")
  return cat
}

export async function deleteExpenseCategory(id: string) {
  const session = await assertCan("category.write")

  // Unlink expenses
  await prisma.expense.updateMany({ where: { expenseCategoryId: id }, data: { expenseCategoryId: null } })
  await prisma.expenseCategory.delete({ where: { id } })

  await logActivity(session.user.id, "Expense Category Deleted", "expense", id, "")
  revalidatePath("/settings")
}
