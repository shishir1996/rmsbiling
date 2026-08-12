import { useSession } from "next-auth/react"
import { PERMISSIONS } from "@/config/constants"

export function useCurrentUser() {
  const { data: session } = useSession()
  return session?.user as
    | {
        id: string
        role: string
        permissions: string[]
        isSuperAdmin: boolean
      }
    | undefined
}

export function canUser(
  user: { role: string; permissions: string[]; isSuperAdmin: boolean } | undefined,
  permission: string
): boolean {
  if (!user) return false
  if (user.isSuperAdmin) return true
  if (user.permissions && user.permissions.length > 0)
    return user.permissions.includes(permission)
  const tpl = PERMISSIONS[user.role]
  return (tpl?.includes("*") ?? false) || (tpl?.includes(permission) ?? false)
}

export function hasPerm(permissions: string[] | undefined, permission: string): boolean {
  if (!permissions) return false
  if (permissions.includes("*")) return true
  return permissions.includes(permission)
}

export function useCurrentRole() {
  return useCurrentUser()?.role
}

export function useCan(action: string) {
  const user = useCurrentUser()
  if (action === "deleteAny") return !!user && (user.isSuperAdmin || user.role === "owner")
  return canUser(user, PERMISSION_ACTIONS[action] ?? action)
}

export const PERMISSION_ACTIONS: Record<string, string> = {
  createInvoice: "invoice.create",
  editInvoice: "invoice.update",
  cancelInvoice: "invoice.cancel",
  deleteInvoice: "invoice.delete",
  manageCustomers: "customer.create",
  editCustomers: "customer.update",
  deleteCustomers: "customer.delete",
  manageVehicles: "vehicle.create",
  editVehicles: "vehicle.update",
  deleteVehicles: "vehicle.delete",
  manageProducts: "product.create",
  editProducts: "product.update",
  deleteProducts: "product.delete",
  manageProduction: "production.create",
  deleteProduction: "production.delete",
  manageSettings: "settings.write",
  viewReports: "report.view",
}
