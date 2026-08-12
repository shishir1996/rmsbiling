import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import type { Session } from "next-auth"
import { PERMISSIONS } from "@/config/constants"

export type SessionUser = {
  id: string
  email: string
  name: string | null
  role: string
  permissions: string[]
  isActive: boolean
  isSuperAdmin: boolean
}

export function can(user: SessionUser | undefined, permission: string): boolean {
  if (!user) return false
  if (user.isSuperAdmin) return true
  if (user.permissions && user.permissions.length > 0)
    return user.permissions.includes(permission)
  const tpl = PERMISSIONS[user.role]
  return (tpl?.includes("*") ?? false) || (tpl?.includes(permission) ?? false)
}

export function canAny(user: SessionUser | undefined, permissions: string[]): boolean {
  return permissions.some((p) => can(user, p))
}

export function resolvePermissions(user: SessionUser): string[] {
  if (user.isSuperAdmin) return ["*"]
  if (user.permissions && user.permissions.length > 0) return user.permissions
  return PERMISSIONS[user.role] ?? []
}

export async function assertCan(permission: string): Promise<Session> {
  const session = await auth()
  if (!session || !can(session.user as SessionUser, permission))
    throw new Error("Unauthorized")
  return session
}

export async function requirePageView(
  viewPermission: string,
  actionPermission?: string
): Promise<Session> {
  const session = await auth()
  const user = session?.user as SessionUser | undefined
  if (!user || !can(user, viewPermission)) redirect("/")
  if (actionPermission && !can(user, actionPermission)) redirect("/")
  return session as Session
}

export const VIEWERS: string[] = ["owner", "accountant", "viewer"]
export const ALL_ROLES: string[] = ["owner", "accountant", "operator", "viewer"]
export const MANAGERS: string[] = ["owner", "accountant"]
export const FINANCIAL_VIEWERS: string[] = ["owner", "accountant", "viewer"]
