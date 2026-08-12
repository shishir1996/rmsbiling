"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Plus, Search, Truck, TruckIcon, Save } from "lucide-react"
import { useDebounce } from "@/hooks/use-debounce"
import { VEHICLE_TYPES } from "@/config/constants"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { saveTransportFees } from "@/actions/vehicles"

import { hasPerm } from "@/hooks/use-current-role"
type Vehicle = {
  id: string
  regNumber: string
  type: string
  capacity: number | null
  driverName: string | null
  driverPhone: string | null
  status: string
  _count: { invoices: number }
}

export function VehiclesClient({ vehicles, transportFees, permissions }: { vehicles: Vehicle[]; transportFees: Record<string, number>; permissions: string[] }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(searchParams.get("search") || "")
  const [fees, setFees] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {}
    for (const key of Object.keys(VEHICLE_TYPES)) init[key] = String(transportFees[`transportFee_${key}`] ?? "")
    return init
  })
  const [savingFees, setSavingFees] = useState(false)
  const debouncedSearch = useDebounce(search)

  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set("search", debouncedSearch)
    router.push(`/vehicles?${params.toString()}`)
  }, [debouncedSearch, router])

  const typeLabels: Record<string, string> = {}
  for (const [key, val] of Object.entries(VEHICLE_TYPES)) {
    typeLabels[key] = val.label
  }

  return (
    <PageShell
      title="Vehicles"
      description="Manage dispatch vehicles"
      actions={
        hasPerm(permissions, "vehicle.create") ? (
        <Link href="/vehicles/new">
          <Button className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            <Plus className="h-4 w-4 mr-2" />
            Add Vehicle
          </Button>
        </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <TruckIcon className="h-4 w-4 text-primary" />Transport Fee per Trip
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(VEHICLE_TYPES).map(([key, val]) => (
              <div key={key}>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  {val.label} <span className="font-normal">({val.capacity} bricks)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    className="pl-7"
                    value={fees[key] ?? ""}
                    onChange={(e) => setFees((f) => ({ ...f, [key]: e.target.value }))}
                  />
                </div>
                <p className="mt-1 text-2xs text-muted-foreground">
                  Auto-used on invoices with this vehicle type and in the cost report.
                </p>
              </div>
            ))}
          </div>
          <Button
            size="sm"
            className="mt-4"
            disabled={savingFees}
            onClick={async () => {
              setSavingFees(true)
              try {
                const fd = new FormData()
                for (const [key, value] of Object.entries(fees)) fd.append(`transportFee_${key}`, value || "0")
                await saveTransportFees(fd)
                toast.success("Transport fees saved")
              } catch (error: any) {
                toast.error(error.message || "Failed to save transport fees")
              } finally {
                setSavingFees(false)
              }
            }}
          >
            {savingFees ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Save Fees
          </Button>
        </CardContent>
      </Card>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by number or driver..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {vehicles.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Truck}
              title="No vehicles yet"
              description="Add your first vehicle for dispatch tracking"
              action={
                hasPerm(permissions, "vehicle.create") ? (
                <Link href="/vehicles/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Vehicle
                  </Button>
                </Link>
                ) : undefined
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((vehicle, i) => (
            <Link key={vehicle.id} href={`/vehicles/${vehicle.id}`}>
              <div className="stat-card rounded-xl border bg-card p-5 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-primary/10 p-1.5">
                      <Truck className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <span className="font-mono text-sm font-semibold">
                      {vehicle.regNumber}
                    </span>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    vehicle.status === "ACTIVE"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full mr-1 ${
                      vehicle.status === "ACTIVE" ? "bg-emerald-500" : "bg-zinc-500"
                    }`} />
                    {vehicle.status === "ACTIVE" ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="space-y-1.5 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">{typeLabels[vehicle.type] || vehicle.type}</p>
                  {vehicle.capacity && <p>Capacity: {vehicle.capacity.toLocaleString()} bricks</p>}
                  {vehicle.driverName && <p>Driver: {vehicle.driverName}</p>}
                  {vehicle.driverPhone && <p>Phone: {vehicle.driverPhone}</p>}
                  <p className="pt-1 text-xs font-medium text-primary">
                    {vehicle._count.invoices} trip{vehicle._count.invoices !== 1 ? "s" : ""}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
      </div>
    </PageShell>
  )
}
