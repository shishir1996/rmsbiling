import { getProducts } from "@/actions/products"
import { ProductsClient } from "./products-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function ProductsPage() {
  const session = await requirePageView("product.view")

  const products = await getProducts()
  return <ProductsClient products={products} permissions={resolvePermissions(session.user as any)} />
}
