import { ProductForm } from "@/components/forms/product-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView } from "@/lib/permissions"

export default async function Page() {
  await requirePageView("product.view", "product.create")

  return (
    <PageShell title="Add Product" description="Add a new product for billing">
      <ProductForm />
    </PageShell>
  )
}
