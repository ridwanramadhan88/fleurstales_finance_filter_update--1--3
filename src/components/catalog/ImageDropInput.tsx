/**
 * @file ImageDropInput.tsx
 * @description Drag-and-drop (or click-to-browse) image input for Catalog
 * products, with a live preview and quick edit actions (replace / remove).
 * Since this is a client-only demo with no upload backend, the selected
 * file is read as a data URL and stored directly on the product's imageUrl.
 */

import type { FC } from 'react'
import { useRef, useState } from 'react'
import { ImageOff, Pencil, Trash2, UploadCloud } from 'lucide-react'

export interface ImageDropInputProps {
  /** Current image (data URL or remote URL), if any. */
  value?: string
  /** Called with the new data URL on selection, or undefined on remove. */
  onChange: (value: string | undefined) => void
  /** Accessible label for the input's alt text / aria-label. */
  label?: string
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024

/**
 * @description Square drop-zone: shows a preview when an image is set,
 * otherwise an upload prompt. Accepts drag-and-drop or a click-to-browse
 * file picker; both paths go through the same file handler.
 */
export const ImageDropInput: FC<ImageDropInputProps> = ({
  value,
  onChange,
  label = 'Product photo',
}) => {
  const [isDragActive, setIsDragActive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = (file: File | undefined) => {
    if (!file) return
    setError(null)

    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('Image is too large (max 5MB).')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange(reader.result)
      }
    }
    reader.onerror = () => setError('Could not read that file, try again.')
    reader.readAsDataURL(file)
  }

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground/90">{label}</label>

      {value ? (
        <div className="relative aspect-square w-full max-w-[220px] overflow-hidden rounded-lg bg-muted ring-1 ring-border/70">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={label} className="h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/60 to-transparent p-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-2xs font-medium text-foreground shadow-ios-sm hover:bg-white"
            >
              <Pencil className="h-3 w-3" />
              Replace
            </button>
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-2xs font-medium text-destructive shadow-ios-sm hover:bg-white"
            >
              <Trash2 className="h-3 w-3" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragOver={(event) => {
            event.preventDefault()
            setIsDragActive(true)
          }}
          onDragLeave={() => setIsDragActive(false)}
          onDrop={(event) => {
            event.preventDefault()
            setIsDragActive(false)
            handleFile(event.dataTransfer.files?.[0])
          }}
          className={`flex aspect-square w-full max-w-[220px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-3 text-center transition ${
            isDragActive
              ? 'border-primary bg-primary/5'
              : 'border-border bg-muted hover:border-primary/40 hover:bg-accent/40'
          }`}
        >
          {isDragActive ? (
            <UploadCloud className="h-6 w-6 text-primary" />
          ) : (
            <ImageOff className="h-6 w-6 text-muted-foreground/50" />
          )}
          <p className="text-2xs font-medium text-foreground/80">
            Drag &amp; drop an image
          </p>
          <p className="text-2xs text-muted-foreground">or click to browse</p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      {error && <p className="text-2xs text-destructive">{error}</p>}
    </div>
  )
}

export default ImageDropInput
