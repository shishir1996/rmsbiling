"use client"

import { useState } from "react"
import { Users, CalendarDays, Banknote, Wallet, FileBarChart, ClipboardList } from "lucide-react"
import { PageShell } from "@/components/layout/page-shell"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { WorkersTab } from "./workers-tab"
import { AttendanceTab } from "./attendance-tab"
import { AttendanceRecordsTab } from "./attendance-records-tab"
import { PaymentsTab } from "./payments-tab"
import { AdvancesTab } from "./advances-tab"
import { ReportsTab } from "./reports-tab"
import type { Worker } from "./types"

const TABS = [
  { value: "workers", label: "Workers", icon: Users },
  { value: "attendance", label: "Attendance", icon: CalendarDays },
  { value: "records", label: "Attendance Records", icon: ClipboardList },
  { value: "payments", label: "Payments", icon: Banknote },
  { value: "advances", label: "Advances", icon: Wallet },
  { value: "reports", label: "Reports", icon: FileBarChart },
] as const

type TabValue = (typeof TABS)[number]["value"]

export function LabourClient({
  workers: initial,
  permissions,
  isSuperAdmin,
}: {
  workers: Worker[]
  permissions: string[]
  isSuperAdmin: boolean
}) {
  const [tab, setTab] = useState<TabValue>("workers")
  const [workers, setWorkers] = useState<Worker[]>(initial)

  return (
    <PageShell
      title="Labour & Attendance"
      description="Manage workers, mark attendance, record payments, track advances"
    >
      <div className="space-y-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
          <TabsList className="h-auto grid w-full grid-cols-2 gap-0.5 p-1 sm:flex sm:w-fit sm:flex-nowrap">
            {TABS.map((t) => {
              const Icon = t.icon
              return (
                <TabsTrigger
                  key={t.value}
                  value={t.value}
                  className="h-auto gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm sm:flex-none"
                >
                  <Icon className="h-4 w-4" />
                  {t.label}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>

        {tab === "workers" && <WorkersTab workers={workers} setWorkers={setWorkers} permissions={permissions} />}
        {tab === "attendance" && <AttendanceTab permissions={permissions} />}
        {tab === "records" && <AttendanceRecordsTab />}
        {tab === "payments" && <PaymentsTab workers={workers} permissions={permissions} />}
        {tab === "advances" && <AdvancesTab workers={workers} permissions={permissions} isSuperAdmin={isSuperAdmin} />}
        {tab === "reports" && <ReportsTab />}
      </div>
    </PageShell>
  )
}
