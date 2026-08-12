"use server"

import { revalidatePath } from "next/cache"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { PERMISSIONS, PERMISSION_KEYS } from "@/config/constants"
import { logActivity } from "./activity"

const VALID_ROLES = ["owner", "accountant", "operator", "viewer"]

function normalizePermissions(permissions: string[] | undefined, role: string): string[] {
  if (!permissions) return PERMISSIONS[role] ?? []
  const invalid = permissions.filter((p) => !PERMISSION_KEYS.includes(p))
  if (invalid.length > 0) throw new Error(`Invalid permission: ${invalid[0]}`)
  const template = PERMISSIONS[role] ?? []
  if (template.includes("*")) return []
  if (new Set(permissions).size === new Set(template).size && template.every((p) => permissions.includes(p)))
    return []
  return permissions
}

async function requireSuperAdmin() {
  const session = await auth()
  if (!session || !session.user.isSuperAdmin) throw new Error("Unauthorized")
  return session
}

export async function getUsers() {
  const session = await requireSuperAdmin()
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      permissions: true,
      isActive: true,
      isSuperAdmin: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  })
  return { users, currentUserId: session.user.id }
}

export async function createUser(data: {
  name: string
  email: string
  password: string
  role: string
  permissions?: string[]
}) {
  const session = await requireSuperAdmin()

  const name = data.name?.trim()
  const email = data.email?.trim().toLowerCase()
  const password = data.password || ""
  const role = data.role

  if (!name || !email || !password) throw new Error("Name, email and password are required")
  if (password.length < 6) throw new Error("Password must be at least 6 characters")
  if (!VALID_ROLES.includes(role)) throw new Error("Invalid role")

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) throw new Error("A user with this email already exists")

  const permissions = normalizePermissions(data.permissions, role)
  const hashed = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({
    data: { name, email, password: hashed, role, permissions, isActive: true },
  })

  await logActivity(session.user.id, "User Created", "user", user.id, `Created ${name} as ${role}`)
  revalidatePath("/settings")
  return user
}

export async function updateUser(
  id: string,
  data: {
    name?: string
    role?: string
    password?: string
    permissions?: string[]
    isActive?: boolean
    isSuperAdmin?: boolean
  }
) {
  const session = await requireSuperAdmin()
  if (id === session.user.id) throw new Error("You cannot modify your own account")

  const target = await prisma.user.findUnique({ where: { id } })
  if (!target) throw new Error("User not found")

  if (data.role && !VALID_ROLES.includes(data.role))
    throw new Error("Invalid role")

  if (data.isSuperAdmin && data.role && data.role !== "owner") {
    throw new Error("Only owners can be super admins")
  }

  if (target.isSuperAdmin && (data.isActive === false || (data.role && data.role !== "owner"))) {
    const activeSuperAdmins = await prisma.user.count({
      where: { isSuperAdmin: true, isActive: true },
    })
    if (activeSuperAdmins <= 1)
      throw new Error("Cannot disable or demote the last super admin")
  }

  const finalRole = data.role !== undefined ? data.role : target.role
  let finalIsSuperAdmin =
    data.isSuperAdmin !== undefined ? data.isSuperAdmin : target.isSuperAdmin
  if (finalRole !== "owner") finalIsSuperAdmin = false

  const update: any = {}
  if (data.name !== undefined) update.name = data.name?.trim() || target.name
  if (data.role !== undefined) update.role = finalRole
  if (data.permissions !== undefined)
    update.permissions = normalizePermissions(data.permissions, finalRole)
  if (data.isActive !== undefined) update.isActive = data.isActive
  if (data.isSuperAdmin !== undefined || data.role !== undefined)
    update.isSuperAdmin = finalIsSuperAdmin
  if (data.password) {
    if (data.password.length < 6) throw new Error("Password must be at least 6 characters")
    update.password = await bcrypt.hash(data.password, 12)
  }

  const user = await prisma.user.update({ where: { id }, data: update })

  await logActivity(
    session.user.id,
    "User Updated",
    "user",
    id,
    `Updated ${user.name || user.email} (${user.role}${user.isActive ? "" : ", disabled"})`
  )
  revalidatePath("/settings")
  return user
}
