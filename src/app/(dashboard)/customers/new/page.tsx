import { CustomerForm } from "@/components/forms/customer-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView } from "@/lib/permissions"

export default async function Page() {
  await requirePageView("customer.view", "customer.create")

  return (
    <PageShell title="Add Customer" description="Add a new GST or Non-GST customer">
      <CustomerForm />
    </PageShell>
  )
}
