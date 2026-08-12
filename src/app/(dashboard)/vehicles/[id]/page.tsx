import { getVehicle } from "@/actions/vehicles"
import { notFound } from "next/navigation"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Pencil, Trash2, Power } from "lucide-react"
import { VEHICLE_TYPES } from "@/config/constants"
import { VehicleActions } from "./vehicle-actions"

export default async function VehicleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("vehicle.view")

  const vehicle = await getVehicle((await params).id)
  if (!vehicle) notFound()

  const typeInfo = VEHICLE_TYPES[vehicle.type as keyof typeof VEHICLE_TYPES]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/vehicles" className="p-2 hover:bg-accent rounded-md">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight font-mono">
                {vehicle.regNumber}
              </h1>
              <Badge variant={vehicle.status === "ACTIVE" ? "default" : "secondary"}>
                {vehicle.status === "ACTIVE" ? "In Service" : "Out of Service"}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              {typeInfo?.label || vehicle.type} · {vehicle.capacity} bricks capacity
            </p>
          </div>
        </div>
        <VehicleActions
          vehicleId={vehicle.id}
          regNumber={vehicle.regNumber}
          status={vehicle.status}
          permissions={resolvePermissions(session.user as any)}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Vehicle Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <Badge variant={vehicle.status === "ACTIVE" ? "default" : "secondary"}>
                {vehicle.status === "ACTIVE" ? "Active" : "Inactive"}
              </Badge>
            </div>
            {vehicle.driverName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Driver</span>
                <span>{vehicle.driverName}</span>
              </div>
            )}
            {vehicle.driverPhone && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Driver Phone</span>
                <span>{vehicle.driverPhone}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Trip History ({vehicle.invoices.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {vehicle.invoices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Invoice #</th>
                    <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                    <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Customer</th>
                    <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Qty</th>
                    <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {vehicle.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="py-2 font-mono text-xs">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2">{formatDate(inv.date)}</td>
                      <td className="py-2">{inv.customer.companyName}</td>
                      <td className="py-2 text-right">{inv.quantity}</td>
                      <td className="py-2 text-right font-medium">
                        {formatCurrency(inv.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              No trips yet
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
