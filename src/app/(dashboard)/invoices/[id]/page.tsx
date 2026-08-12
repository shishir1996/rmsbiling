import { getInvoice } from "@/actions/invoices"
import { notFound } from "next/navigation"
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { InvoiceActions } from "./invoice-actions"

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("invoice.view")

  const invoice = await getInvoice((await params).id)
  if (!invoice) notFound()

  const isGst = invoice.type === "GST"
  const settingsPromise = import("@/actions/settings").then((m) => m.getSettings())
  const gstTotal = invoice.cgst + invoice.sgst + invoice.igst
  const gstRateDisplay = gstTotal > 0 && invoice.subtotal > 0
    ? Math.round((gstTotal / invoice.subtotal) * 100)
    : 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/invoices"
            className="p-2 hover:bg-accent rounded-md"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {invoice.invoiceNumber}
              </h1>
              <Badge
                variant={
                  invoice.status === "FINAL"
                    ? "default"
                    : invoice.status === "CANCELLED"
                    ? "destructive"
                    : "outline"
                }
              >
                {invoice.status}
              </Badge>
              <Badge variant={isGst ? "default" : "secondary"}>
                {isGst ? "Tax Invoice" : "Delivery Challan"}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              Created {formatDateTime(invoice.createdAt)}
            </p>
          </div>
        </div>
        <div className="no-print">
          <InvoiceActions
            invoiceId={invoice.id}
            invoiceNumber={invoice.invoiceNumber}
            permissions={resolvePermissions(session.user as any)}
            status={invoice.status}
            paymentStatus={invoice.paymentStatus}
            grandTotal={invoice.grandTotal}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Customer Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-medium">{invoice.customer.companyName}</p>
            {invoice.customer.gstin && (
              <p className="text-muted-foreground font-mono text-xs">
                GST: {invoice.customer.gstin}
              </p>
            )}
            <p>{invoice.customer.billingAddress}</p>
            {invoice.customer.state && <p>{invoice.customer.state}</p>}
            <p>{invoice.customer.phone}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Dispatch Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {invoice.vehicle ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Vehicle</span>
                  <span className="font-mono">{invoice.vehicle.regNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <span>{invoice.vehicle.type}</span>
                </div>
                {invoice.dispatchDate && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Dispatch Date</span>
                    <span>{formatDate(invoice.dispatchDate)}</span>
                  </div>
                )}
                {invoice.dispatchTime && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Time</span>
                    <span>{invoice.dispatchTime}</span>
                  </div>
                )}
                {invoice.loadedQuantity != null && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Loaded Qty</span>
                    <span>{invoice.loadedQuantity}</span>
                  </div>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">No vehicle assigned</p>
            )}
            {invoice.deliveryAddress && (
              <div className="mt-2 pt-2 border-t">
                <span className="text-muted-foreground block text-xs mb-1">Delivery Address</span>
                <p className="whitespace-pre-wrap">{invoice.deliveryAddress}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Invoice Items</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">#</th>
                  <th className="text-left py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Product</th>
                  <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Qty</th>
                  <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Rate (₹/pc)</th>
                  <th className="text-right py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, i) => (
                  <tr key={item.id} className="border-b last:border-0">
                    <td className="py-2">{i + 1}</td>
                    <td className="py-2">{item.product.name}</td>
                    <td className="py-2 text-right">{item.quantity}</td>
                    <td className="py-2 text-right">
                      {formatCurrency(item.rate)}
                    </td>
                    <td className="py-2 text-right font-medium">
                      {formatCurrency(item.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 space-y-2 text-sm border-t pt-4">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(invoice.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Loading Charges</span>
              <span>{formatCurrency(invoice.loadingCharges)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Transport Charges</span>
              <span>{formatCurrency(invoice.transportCharges)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="text-destructive">
                  -{formatCurrency(invoice.discount)}
                </span>
              </div>
            )}
            {isGst && gstTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">GST @{gstRateDisplay}%</span>
                <span>{formatCurrency(gstTotal)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base border-t pt-2">
              <span>Grand Total</span>
              <span>{formatCurrency(invoice.grandTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Status</span>
              <Badge
                variant={
                  invoice.paymentStatus === "PAID"
                    ? "default"
                    : invoice.paymentStatus === "PARTIAL"
                    ? "secondary"
                    : "destructive"
                }
              >
                {invoice.paymentStatus}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Mode</span>
              <span>{invoice.paymentMode}</span>
            </div>
          </div>

          {invoice.remarks && (
            <div className="mt-4 text-sm">
              <span className="text-muted-foreground">Remarks: </span>
              {invoice.remarks}
            </div>
          )}
        </CardContent>
      </Card>

      {invoice.emailLogs.length > 0 && (
        <Card className="no-print">
          <CardHeader>
            <CardTitle className="text-sm">Email History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              {invoice.emailLogs.map((log) => (
                <div key={log.id} className="flex justify-between">
                  <span>
                    To: {log.recipient}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateTime(log.sentAt)} ·{" "}
                    <Badge
                      variant={
                        log.status === "SENT" ? "default" : "destructive"
                      }
                      className="text-xs"
                    >
                      {log.status}
                    </Badge>
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <style>{`
        @page { margin: 0; }
        @media print {
          .no-print, .no-print * { display: none !important; }
          a[href]::after { content: none !important; }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>
    </div>
  )
}
