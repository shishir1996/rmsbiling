import { getInvoice } from "@/actions/invoices"
import { getCustomers } from "@/actions/customers"
import { getVehicles } from "@/actions/vehicles"
import { getProducts } from "@/actions/products"
import { getSettings } from "@/actions/settings"
import { getGstConfig } from "@/lib/gst-config"
import { InvoiceForm } from "@/components/forms/invoice-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { notFound } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

function toDateInputValue(date: Date): string {
  return date.toISOString().split("T")[0]
}

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("invoice.view")

  const invoice = await getInvoice((await params).id)
  if (!invoice) notFound()
  if (invoice.status === "CANCELLED") redirect(`/invoices/${invoice.id}`)

  const [customers, vehicles, products, settings, gstConfig] = await Promise.all([
    getCustomers(),
    getVehicles(undefined, "ACTIVE"),
    getProducts(),
    getSettings(),
    getGstConfig(),
  ])

  const firstItem = invoice.items[0]

  const defaultValues = {
    date: toDateInputValue(new Date(invoice.date)),
    customerId: invoice.customerId,
    vehicleId: invoice.vehicleId || "",
    productId: firstItem?.productId || "",
    quantity: invoice.quantity,
    rate: invoice.rate,
    loadingCharges: invoice.loadingCharges,
    transportCharges: invoice.transportCharges,
    discount: invoice.discount,
    paymentMode: invoice.paymentMode as any,
    paymentStatus: invoice.paymentStatus as any,
    remarks: invoice.remarks || "",
    status: invoice.status as any,
    transportFundedByOwner: invoice.transportFundedByOwner,
    dispatchDate: invoice.dispatchDate ? toDateInputValue(new Date(invoice.dispatchDate)) : "",
    dispatchTime: invoice.dispatchTime || "",
    loadedQuantity: invoice.loadedQuantity || undefined,
    deliveryAddress: invoice.deliveryAddress || "",
  }

  return (
    <PageShell
      title={`Edit Invoice ${invoice.invoiceNumber}`}
      description="Update invoice details"
      actions={
        <Link href={`/invoices/${invoice.id}`} className="p-2 hover:bg-accent rounded-md">
          <ArrowLeft className="h-4 w-4" />
        </Link>
      }
    >
      <InvoiceForm
        customers={customers}
        vehicles={vehicles}
        products={products}
        settings={settings}
        gstConfig={gstConfig}
        defaultValues={defaultValues}
        invoiceId={invoice.id}
      />
    </PageShell>
  )
}
