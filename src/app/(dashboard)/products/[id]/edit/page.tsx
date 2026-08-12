import { getProduct } from "@/actions/products"
import { notFound } from "next/navigation"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"
import { ProductForm } from "@/components/forms/product-form"
import { PageShell } from "@/components/layout/page-shell"

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requirePageView("product.view", "product.update")

  const product = await getProduct((await params).id)
  if (!product) notFound()

  return (
    <PageShell title="Edit Product" description={product.name}>
      <ProductForm
        productId={product.id}
        defaultValues={{
          name: product.name,
          unit: product.unit,
          price: String(product.price),
          hsnCode: product.hsnCode || "",
          description: product.description || "",
          currentStock: String(product.currentStock),
          minStockLevel: String(product.minStockLevel),
        }}
      />
    </PageShell>
  )
}