import { getSettings } from "@/actions/settings"
import { getExpenseCategories } from "@/actions/expense-categories"
import { SettingsClient } from "./settings-client"
import { requirePageView, can } from "@/lib/permissions"

export default async function SettingsPage() {
  const session = await requirePageView("settings.view")

  const [settings, categories] = await Promise.all([
    getSettings(),
    getExpenseCategories(false),
  ])

  return (
    <SettingsClient
      settings={settings}
      categories={categories}
      isOwner={can(session.user as any, "settings.write")}
      canManageUsers={!!session.user.isSuperAdmin}
    />
  )
}
