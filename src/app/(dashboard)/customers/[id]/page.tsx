import { getCustomer } from "@/actions/customers"
import { notFound } from "next/navigation"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { FileText } from "lucide-react"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("customer.view")

  const customer = await getCustomer((await params).id)
  if (!customer) notFound()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          {customer.companyName}
        </h1>
        <p className="text-muted-foreground">
          Customer since {formatDate(customer.createdAt)}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Customer Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Type</span>
              <Badge variant={customer.type === "GST" ? "default" : "secondary"}>
                {customer.type === "GST" ? "GST" : "Non-GST"}
              </Badge>
            </div>
            {customer.contactPerson && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Contact</span>
                <span>{customer.contactPerson}</span>
              </div>
            )}
            {customer.gstin && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">GSTIN</span>
                <span className="font-mono">{customer.gstin}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Phone</span>
              <span>{customer.phone}</span>
            </div>
            {customer.email && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Email</span>
                <span>{customer.email}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">State</span>
              <span>{customer.state || "-"}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Addresses</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <p className="text-muted-foreground mb-1">Billing Address</p>
              <p>{customer.billingAddress || "-"}</p>
            </div>
            {customer.deliveryAddress && (
              <div>
                <p className="text-muted-foreground mb-1">Delivery Address</p>
                <p>{customer.deliveryAddress}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Invoice History ({customer._count.invoices})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {customer.invoices.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Invoice #</th>
                    <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                    <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Qty</th>
                    <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                    <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {customer.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="py-2 font-mono text-xs">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2">{formatDate(inv.date)}</td>
                      <td className="py-2 text-right">{inv.quantity}</td>
                      <td className="py-2 text-right font-medium">
                        {formatCurrency(inv.grandTotal)}
                      </td>
                      <td className="py-2 text-right">
                        <Badge
                          variant={
                            inv.paymentStatus === "PAID"
                              ? "default"
                              : inv.paymentStatus === "PARTIAL"
                              ? "secondary"
                              : "destructive"
                          }
                        >
                          {inv.paymentStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={FileText}
              title="No invoices yet"
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
