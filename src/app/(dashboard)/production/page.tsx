import { getProductions } from "@/actions/production"
import { getProducts } from "@/actions/products"
import { ProductionClient } from "./production-client"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ productId?: string; month?: string; year?: string }>
}) {
  const session = await requirePageView("production.view")

  const sp = await searchParams
  const [productions, products] = await Promise.all([
    getProductions({ productId: sp.productId, month: sp.month, year: sp.year }),
    getProducts(),
  ])

  return <ProductionClient productions={productions} products={products} permissions={resolvePermissions(session.user as any)} />
}
