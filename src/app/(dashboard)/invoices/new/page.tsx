import { getCustomers } from "@/actions/customers"
import { getVehicles } from "@/actions/vehicles"
import { getProducts } from "@/actions/products"
import { getSettings } from "@/actions/settings"
import { getGstConfig } from "@/lib/gst-config"
import { InvoiceForm } from "@/components/forms/invoice-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function NewInvoicePage() {
  const session = await requirePageView("invoice.view", "invoice.create")

  const [customers, vehicles, products, settings, gstConfig] = await Promise.all([
    getCustomers(),
    getVehicles(undefined, "ACTIVE"),
    getProducts(),
    getSettings(),
    getGstConfig(),
  ])

  return (
    <PageShell title="New Invoice" description="Create a new billing invoice or delivery challan">
      <InvoiceForm
        customers={customers}
        vehicles={vehicles}
        products={products}
        settings={settings}
        gstConfig={gstConfig}
      />
    </PageShell>
  )
}
