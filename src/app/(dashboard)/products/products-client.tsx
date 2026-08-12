"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Plus, Package, AlertTriangle, Pencil, Trash2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { deleteProduct } from "@/actions/products"

import { hasPerm } from "@/hooks/use-current-role"
type Product = {
  id: string
  name: string
  unit: string
  price: number
  hsnCode: string | null
  description: string | null
  isDefault: boolean
  currentStock: number
  minStockLevel: number
}

export function ProductsClient({ products, permissions }: { products: Product[]; permissions: string[] }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState<string | null>(null)

  async function handleDelete(id: string) {
    setDeleting(id)
    try {
      await deleteProduct(id)
      toast.success("Product deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    } finally {
      setDeleting(null)
    }
  }

  return (
    <PageShell
      title="Products"
      description="Manage your brick products and pricing"
      actions={
        hasPerm(permissions, "product.create") ? (
        <Link href="/products/new">
          <Button className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            <Plus className="h-4 w-4 mr-2" />
            Add Product
          </Button>
        </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
      {products.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Package}
              title="No products yet"
              description="Add products to use in invoices"
              action={
                hasPerm(permissions, "product.create") ? (
        <Link href="/products/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Product
                  </Button>
                </Link>
              ) : undefined}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const isLowStock = product.minStockLevel > 0 && product.currentStock <= product.minStockLevel
            return (
            <div key={product.id} className="stat-card rounded-xl border bg-card p-5 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`rounded-lg p-1.5 ${isLowStock ? "bg-rose-100 dark:bg-rose-900/30" : "bg-primary/10"}`}>
                    <Package className={`h-3.5 w-3.5 ${isLowStock ? "text-rose-600 dark:text-rose-400" : "text-primary"}`} />
                  </div>
                  <span className="text-sm font-semibold">{product.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  {product.isDefault && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                      Default
                    </span>
                  )}
                  {isLowStock && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400">
                      <AlertTriangle className="h-3 w-3" />
                      Low Stock
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-2">
                {formatCurrency(product.price)} <span className="text-sm font-normal text-muted-foreground">/ {product.unit}</span>
              </p>
              <div className="flex items-center gap-3 mb-2">
                <div className={`text-sm font-semibold ${isLowStock ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                  Stock: {product.currentStock.toLocaleString()} {product.unit}
                </div>
                {product.minStockLevel > 0 && (
                  <span className="text-xs text-muted-foreground">Min: {product.minStockLevel.toLocaleString()}</span>
                )}
              </div>
              <div className="space-y-1 text-xs text-muted-foreground">
                {product.hsnCode && (
                  <p className="font-mono">HSN: {product.hsnCode}</p>
                )}
                {product.description && <p>{product.description}</p>}
              </div>
              <div className="flex items-center gap-2 mt-3 pt-3 border-t">
                {hasPerm(permissions, "product.update") && (
                <>
                <Link href={`/products/${product.id}/edit`}>
                  <Button variant="outline" size="sm">
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Edit
                  </Button>
                </Link>
                <AlertDialog>
                  <AlertDialogTrigger render={<Button variant="outline" size="sm" className="text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10">
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                      {deleting === product.id ? "Deleting..." : "Delete"}
                    </Button>} />
                  <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                    <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                        <Trash2 className="h-6 w-6 text-white" />
                      </div>
                      <AlertDialogTitle className="text-lg font-semibold text-white">Delete Product?</AlertDialogTitle>
                      <AlertDialogDescription className="text-sm text-rose-100 mt-1">This will permanently delete "{product.name}". This action cannot be undone.</AlertDialogDescription>
                    </div>
                    <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleDelete(product.id)} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete Product</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                </>
                )}
              </div>
            </div>
            )
          })}
        </div>
      )}
      </div>
    </PageShell>
  )
}
