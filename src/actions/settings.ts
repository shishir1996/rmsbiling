"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { uploadFile } from "@/lib/supabase-storage"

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

  const entries = Array.from(formData.entries())
  for (const [key, value] of entries) {
    if (key.startsWith("$") || key === "ACTION") continue

    if (value instanceof File && value.size > 0) {
      const ext = value.name.split(".").pop() || "png"
      const filename = `${key}_${Date.now()}.${ext}`
      const buffer = Buffer.from(await value.arrayBuffer())
      const url = await uploadFile("settings", filename, buffer, value.type || `image/${ext}`)
      await prisma.companySetting.upsert({
        where: { key },
        create: { key, value: url },
        update: { value: url },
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
