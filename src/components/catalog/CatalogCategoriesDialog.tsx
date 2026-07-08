/**
 * @file CatalogCategoriesDialog.tsx
 * @description "Manage categories" dialog for the Catalog tab. Lets a shop
 * add, rename, and delete its own top-level product categories, backed by
 * catalogStore's `categories` state (see catalogStoreTypes.ts). Categories
 * are plain user data now, not a fixed union — this is the UI for that.
 */

import type { FC } from 'react'
import { useState } from 'react'
import { Pencil, Plus, Trash2, Check, X } from 'lucide-react'
import { useCatalogStore } from '../../store/catalogStore'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog'
import { toast } from '../../hooks/use-toast'

export interface CatalogCategoriesDialogProps {
  open: boolean
  onClose: () => void
}

export const CatalogCategoriesDialog: FC<CatalogCategoriesDialogProps> = ({
  open,
  onClose,
}) => {
  const categories = useCatalogStore((state) => state.categories)
  const products = useCatalogStore((state) => state.products)
  const addCategory = useCatalogStore((state) => state.addCategory)
  const renameCategory = useCatalogStore((state) => state.renameCategory)
  const deleteCategory = useCatalogStore((state) => state.deleteCategory)

  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')

  const productCountFor = (categoryName: string) =>
    products.filter((product) => product.category === categoryName).length

  const handleAdd = () => {
    const result = addCategory(newName)
    if (!result.ok) {
      toast({ description: result.reason })
      return
    }
    setNewName('')
  }

  const startEditing = (id: string, currentName: string) => {
    setEditingId(id)
    setEditingValue(currentName)
  }

  const cancelEditing = () => {
    setEditingId(null)
    setEditingValue('')
  }

  const commitEditing = () => {
    if (!editingId) return
    const result = renameCategory(editingId, editingValue)
    if (!result.ok) {
      toast({ description: result.reason })
      return
    }
    cancelEditing()
  }

  const handleDelete = (id: string, name: string) => {
    const result = deleteCategory(id)
    if (!result.ok) {
      toast({ description: result.reason })
      return
    }
    toast({ description: `Deleted category "${name}".` })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Manage categories</DialogTitle>
          <DialogDescription>
            Add, rename, or remove the top-level categories used across your catalog.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          {categories.length === 0 && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No categories yet. Add one below.
            </p>
          )}
          {categories.map((category) => {
            const count = productCountFor(category.name)
            const isEditing = editingId === category.id
            return (
              <div
                key={category.id}
                className="flex items-center gap-2 rounded-lg border border-border/70 bg-card px-3 py-2"
              >
                {isEditing ? (
                  <>
                    <input
                      autoFocus
                      value={editingValue}
                      onChange={(event) => setEditingValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitEditing()
                        if (event.key === 'Escape') cancelEditing()
                      }}
                      className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-sm outline-none focus:border-primary/50"
                    />
                    <button
                      type="button"
                      onClick={commitEditing}
                      aria-label="Save category name"
                      className="tap-scale flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      aria-label="Cancel editing"
                      className="tap-scale flex h-7 w-7 items-center justify-center rounded-full bg-muted text-muted-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{category.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Prefix {category.prefix} · {count} product{count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditing(category.id, category.name)}
                      aria-label={`Rename ${category.name}`}
                      className="tap-scale flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(category.id, category.name)}
                      aria-label={`Delete ${category.name}`}
                      disabled={count > 0}
                      className="tap-scale flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-muted p-3 ring-1 ring-border/60">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleAdd()
            }}
            placeholder="New category name"
            className="h-9 flex-1 rounded-full border border-border bg-background px-3.5 text-sm outline-none placeholder:text-muted-foreground/60 focus:border-primary/50"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="tap-scale inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-white hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default CatalogCategoriesDialog
