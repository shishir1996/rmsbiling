"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { writeFile, mkdir } from "fs/promises"
import path from "path"

export async function getSetting(key: string) {
  const setting = await prisma.companySetting.findUnique({ where: { key } })
  return setting?.value || null
}

export async function getSettings() {
  const settings = await prisma.companySetting.findMany()
  const map: Record<string, string> = {}
  for (const s of settings) map[s.key] = s.value
  return map
}

export async function updateSetting(key: string, value: string) {
  const session = await assertCan("settings.write")

  await prisma.companySetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  })

  await logActivity(session.user.id, "Settings Changed", "setting", key, value)
  revalidatePath("/dashboard/settings")
}

export async function updateSettings(formData: FormData) {
  const session = await assertCan("settings.write")

  const uploadDir = path.join(process.cwd(), "public", "uploads", "settings")
  await mkdir(uploadDir, { recursive: true })

  const entries = Array.from(formData.entries())
  for (const [key, value] of entries) {
    if (key.startsWith("$") || key === "ACTION") continue

    if (value instanceof File && value.size > 0) {
      const ext = value.name.split(".").pop() || "png"
      const filename = `${key}_${Date.now()}.${ext}`
      const buffer = Buffer.from(await value.arrayBuffer())
      await writeFile(path.join(uploadDir, filename), buffer)
      const filePath = `/uploads/settings/${filename}`
      await prisma.companySetting.upsert({
        where: { key },
        create: { key, value: filePath },
        update: { value: filePath },
      })
    } else if (typeof value === "string") {
      await prisma.companySetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    }
  }

  await logActivity(session.user.id, "Settings Changed", "setting", "", "Bulk update")
  revalidatePath("/dashboard/settings")
}
