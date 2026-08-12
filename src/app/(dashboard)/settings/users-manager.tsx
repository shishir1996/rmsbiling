"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { Loader2, Plus, Pencil, UserPlus, ShieldCheck, KeyRound } from "lucide-react"
import { getUsers, createUser, updateUser } from "@/actions/users"
import { PERMISSION_GROUPS, PERMISSIONS, ROLE_LABELS, ROLE_DESCRIPTIONS } from "@/config/constants"
import { ScrollArea } from "@/components/ui/scroll-area"
import { CheckSquare } from "lucide-react"

type UserRow = {
  id: string
  name: string | null
  email: string
  role: string
  permissions: string[]
  isActive: boolean
  isSuperAdmin: boolean
  createdAt: Date
}

function roleTemplatePermissions(role: string): string[] {
  const tpl = PERMISSIONS[role] ?? []
  if (tpl.includes("*")) return PERMISSION_GROUPS.flatMap((g) => g.permissions.map((pp) => pp.key))
  return [...tpl]
}

function isTemplateEqual(permissions: string[], role: string): boolean {
  const tpl = PERMISSIONS[role] ?? []
  if (tpl.includes("*")) return permissions.length === PERMISSION_GROUPS.flatMap((g) => g.permissions.map((pp) => pp.key)).length
  return permissions.length === tpl.length && tpl.every((pp) => permissions.includes(pp))
}

const ROLE_OPTIONS = ["owner", "accountant", "operator", "viewer"]

const ROLE_BADGE_STYLES: Record<string, string> = {
  owner: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  accountant: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  operator: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  viewer: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
}

export function UsersManager({ canManage }: { canManage: boolean }) {
  const router = useRouter()
  const [users, setUsers] = useState<UserRow[]>([])
  const [currentUserId, setCurrentUserId] = useState<string>("")
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "operator",
    permissions: roleTemplatePermissions("operator"),
    isActive: true,
    isSuperAdmin: false,
  })

  async function load() {
    try {
      const res = await getUsers()
      setUsers(res.users as UserRow[])
      setCurrentUserId(res.currentUserId)
    } catch (e: any) {
      toast.error(e.message || "Failed to load users")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  function openAdd() {
    setEditing(null)
    setForm({ name: "", email: "", password: "", role: "operator", permissions: roleTemplatePermissions("operator"), isActive: true, isSuperAdmin: false })
    setDialogOpen(true)
  }

  function openEdit(u: UserRow) {
    setEditing(u)
    setForm({
      name: u.name || "",
      email: u.email,
      password: "",
      role: u.role,
      permissions:
        u.permissions && u.permissions.length > 0
          ? [...u.permissions]
          : roleTemplatePermissions(u.role),
      isActive: u.isActive,
      isSuperAdmin: u.isSuperAdmin,
    })
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (editing) {
        await updateUser(editing.id, {
          name: form.name,
          role: form.role,
          permissions: form.permissions,
          password: form.password || undefined,
          isActive: form.isActive,
          isSuperAdmin: form.isSuperAdmin,
        })
        toast.success("User updated")
      } else {
        await createUser({
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          permissions: form.permissions,
        })
        toast.success("User created")
      }
      setDialogOpen(false)
      await load()
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || "Failed to save user")
    } finally {
      setSubmitting(false)
    }
  }

  async function toggleActive(u: UserRow) {
    try {
      await updateUser(u.id, { isActive: !u.isActive })
      toast.success(u.isActive ? "User disabled" : "User enabled")
      await load()
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || "Failed to update user")
    }
  }

  return (
    <Card className="border shadow-sm">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2">
              <UserPlus className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Users & Permissions</h2>
              <p className="text-xs text-muted-foreground">
                Create users and assign roles — Owner, Accountant, Operator, Viewer
              </p>
            </div>
          </div>
          <Button size="sm" onClick={openAdd} disabled={!canManage}>
            <Plus className="h-4 w-4 mr-2" />
            Add User
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Name</th>
                  <th className="text-left p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Email</th>
                  <th className="text-left p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Role</th>
                  <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Permissions</th>
                  <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                  <th className="text-right p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="p-2 font-medium whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        {u.name || "—"}
                        {u.isSuperAdmin && <ShieldCheck className="h-3.5 w-3.5 text-violet-500" />}
                        {u.id === currentUserId && (
                          <Badge variant="outline" className="text-2xs text-muted-foreground">You</Badge>
                        )}
                      </span>
                    </td>
                    <td className="p-2 text-muted-foreground">{u.email}</td>
                    <td className="p-2">
                      <Badge className={`text-2xs font-semibold ${ROLE_BADGE_STYLES[u.role] || ""}`}>
                        {ROLE_LABELS[u.role] || u.role}
                      </Badge>
                    </td>
                    <td className="p-2 text-center">
                      {u.isSuperAdmin ? (
                        <Badge variant="outline" className="text-2xs text-violet-600">Full access</Badge>
                      ) : u.permissions && u.permissions.length > 0 ? (
                        <Badge variant="outline" className="text-2xs">{u.permissions.length} custom</Badge>
                      ) : (
                        <Badge variant="outline" className="text-2xs text-muted-foreground">Role default</Badge>
                      )}
                    </td>
                    <td className="p-2 text-center">
                      {u.isActive ? (
                        <Badge variant="outline" className="text-2xs text-emerald-600">Active</Badge>
                      ) : (
                        <Badge variant="outline" className="text-2xs text-rose-600">Disabled</Badge>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(u)} disabled={!canManage || u.id === currentUserId}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => toggleActive(u)}
                          disabled={!canManage || u.id === currentUserId}
                        >
                          {u.isActive ? "Disable" : "Enable"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-xl p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-violet-600 to-purple-600 px-6 pt-6 pb-8">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                  <UserPlus className="h-5 w-5 text-white" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-semibold text-white">
                    {editing ? "Edit User" : "Add User"}
                  </DialogTitle>
                  <DialogDescription className="text-sm text-violet-100 mt-0.5">
                    {editing ? "Update role, password or access" : "Create a new login for this software"}
                  </DialogDescription>
                </div>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="px-6 pt-5 pb-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="e.g. Rakesh Kumar" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email</label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="user@company.com" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  {editing ? "New Password (leave blank to keep current)" : "Password"}
                </label>
                <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editing} placeholder={editing ? "••••••••" : "At least 6 characters"} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Role</label>
                <Select
                  value={form.role}
                  onValueChange={(v) => {
                    const role = v ?? "operator"
                    setForm({ ...form, role, permissions: roleTemplatePermissions(role) })
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]} — {ROLE_DESCRIPTIONS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground pt-1">{ROLE_DESCRIPTIONS[form.role]}</p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Permissions
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-2xs text-muted-foreground"
                    onClick={() => setForm({ ...form, permissions: roleTemplatePermissions(form.role) })}
                    disabled={form.isSuperAdmin}
                  >
                    <CheckSquare className="h-3 w-3 mr-1" />
                    Reset to {ROLE_LABELS[form.role] || form.role} defaults
                  </Button>
                </div>
                <div className="rounded-lg border bg-muted/20">
                  <ScrollArea className="max-h-56 overflow-y-auto">
                    <div className="p-2 space-y-2">
                      {PERMISSION_GROUPS.map((group) => {
                        const allChecked = group.permissions.every((pp) => form.permissions.includes(pp.key))
                        return (
                          <div key={group.id} className="rounded-md border bg-background p-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={allChecked || form.isSuperAdmin}
                                onChange={(e) => {
                                  const keys = group.permissions.map((pp) => pp.key)
                                  setForm({
                                    ...form,
                                    permissions: e.target.checked
                                      ? [...new Set([...form.permissions, ...keys])]
                                      : form.permissions.filter((pp) => !keys.includes(pp)),
                                  })
                                }}
                                disabled={form.isSuperAdmin}
                                className="h-3.5 w-3.5 rounded accent-violet-600"
                              />
                              <span className="text-xs font-semibold">{group.label}</span>
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-1.5 pl-1">
                              {group.permissions.map((pp) => (
                                <label key={pp.key} className="flex items-center gap-1.5 text-2xs text-muted-foreground cursor-pointer hover:text-foreground">
                                  <input
                                    type="checkbox"
                                    checked={form.permissions.includes(pp.key) || form.isSuperAdmin}
                                    onChange={(e) =>
                                      setForm({
                                        ...form,
                                        permissions: e.target.checked
                                          ? [...form.permissions, pp.key]
                                          : form.permissions.filter((k) => k !== pp.key),
                                      })
                                    }
                                    disabled={form.isSuperAdmin}
                                    className="h-3 w-3 rounded"
                                  />
                                  {pp.label}
                                </label>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </ScrollArea>
                </div>
                <p className="text-2xs text-muted-foreground">
                  {form.isSuperAdmin
                    ? "Super admins always have full access."
                    : isTemplateEqual(form.permissions, form.role)
                      ? `${form.permissions.length} permissions — same as ${ROLE_LABELS[form.role] || form.role} defaults.`
                      : `${form.permissions.length} of ${PERMISSION_GROUPS.flatMap((g) => g.permissions).length} permissions — custom.`}
                </p>
              </div>

              {editing && form.role === "owner" && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-50 dark:bg-violet-950/20 p-3 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isSuperAdmin}
                      onChange={(e) => setForm({ ...form, isSuperAdmin: e.target.checked })}
                      className="h-3.5 w-3.5 rounded accent-violet-600"
                    />
                    <span className="text-violet-700 dark:text-violet-300">
                      Super Admin — can manage users and roles (only you should have this)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border p-3 text-xs cursor-pointer hover:bg-muted/50">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="h-3.5 w-3.5 rounded"
                    />
                    <span className="font-medium">Account active</span>
                  </label>
                </div>
              )}

              {!editing && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <KeyRound className="h-3 w-3" />
                  New users start active. You can disable them anytime.
                </p>
              )}

              <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting}
                  className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white shadow-sm">
                  {submitting ? (
                    <><Loader2 className="h-4 w-4 animate-spin mr-2" />Saving...</>
                  ) : editing ? "Update User" : "Create User"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
