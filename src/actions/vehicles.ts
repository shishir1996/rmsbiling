"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { vehicleSchema } from "@/lib/validations"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { VEHICLE_TYPES } from "@/config/constants"

const TRANSPORT_FEE_KEYS = Object.keys(VEHICLE_TYPES).map(
  (t) => `transportFee_${t}`
)

export async function getTransportFees() {
  const settings = await prisma.companySetting.findMany({
    where: { key: { in: TRANSPORT_FEE_KEYS } },
  })
  const map: Record<string, number> = {}
  for (const s of settings) {
    const v = parseFloat(s.value)
    if (!isNaN(v)) map[s.key] = v
  }
  return map
}

export async function saveTransportFees(formData: FormData) {
  const session = await assertCan("vehicle.update")

  const updates: Record<string, string> = {}
  for (const key of TRANSPORT_FEE_KEYS) {
    const value = String(formData.get(key) ?? "").trim()
    updates[key] = value ? String(Math.max(0, Number(value))) : "0"
  }

  await prisma.$transaction(
    Object.entries(updates).map(([key, value]) =>
      prisma.companySetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    )
  )

  await logActivity(session.user.id, "Transport Fees Updated", "vehicle", "", JSON.stringify(updates))
  revalidatePath("/vehicles")
  return updates
}

export async function getVehicles(search?: string, status?: string) {
  const where: any = {}
  if (search) {
    where.OR = [
      { regNumber: { contains: search, mode: "insensitive" } },
      { driverName: { contains: search, mode: "insensitive" } },
    ]
  }
  if (status) where.status = status

  return prisma.vehicle.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { invoices: true } },
    },
  })
}

export async function getVehicle(id: string) {
  return prisma.vehicle.findUnique({
    where: { id },
    include: {
      invoices: {
        orderBy: { date: "desc" },
        take: 20,
        include: {
          customer: { select: { companyName: true } },
        },
      },
    },
  })
}

export async function createVehicle(formData: FormData) {
  const session = await assertCan("vehicle.create")

  const raw = Object.fromEntries(formData)
  const parsed = vehicleSchema.parse(raw)

  const vehicle = await prisma.vehicle.create({ data: parsed })

  await logActivity(session.user.id, "Vehicle Created", "vehicle", vehicle.id, JSON.stringify(parsed))
  revalidatePath("/dashboard/vehicles")
  return vehicle
}

export async function updateVehicle(id: string, formData: FormData) {
  const session = await assertCan("vehicle.update")

  const raw = Object.fromEntries(formData)
  const parsed = vehicleSchema.parse(raw)

  const vehicle = await prisma.vehicle.update({ where: { id }, data: parsed })

  await logActivity(session.user.id, "Vehicle Updated", "vehicle", id, JSON.stringify(parsed))
  revalidatePath("/dashboard/vehicles")
  return vehicle
}

export async function toggleVehicleStatus(id: string) {
  const session = await assertCan("vehicle.update")

  const vehicle = await prisma.vehicle.findUnique({ where: { id } })
  if (!vehicle) throw new Error("Vehicle not found")

  const newStatus = vehicle.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
  const updated = await prisma.vehicle.update({
    where: { id },
    data: { status: newStatus },
  })

  await logActivity(
    session.user.id,
    `Vehicle ${newStatus === "ACTIVE" ? "Activated" : "Deactivated"}`,
    "vehicle",
    id,
    updated.regNumber
  )

  revalidatePath("/vehicles")
  return updated
}

export async function deleteVehicle(id: string) {
  const session = await assertCan("vehicle.delete")

  await prisma.vehicle.delete({ where: { id } })
  await logActivity(session.user.id, "Vehicle Deleted", "vehicle", id, "")
  revalidatePath("/dashboard/vehicles")
}
