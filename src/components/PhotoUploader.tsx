import { Camera, GripVertical, ImagePlus, Loader2, Star, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import clsx from 'clsx'
import { EmptyState } from './ui'
import { uploadVehicleImage, uploadThumbnailToR2 } from '../services/storage.service'
import { resizeImage } from '../utils/imageResize'
import { setThumbnailForUrl } from '../utils/thumbnailCache'

const MAX_IMAGES = 20

export default function PhotoUploader({
  images,
  onChange,
  vehicleId,
  label = 'Thêm ảnh',
  emptyText = 'Chưa có ảnh',
  multiple = true,
  rightContent,
}: {
  images: string[]
  onChange: (images: string[]) => void
  vehicleId?: string
  label?: string
  emptyText?: string
  multiple?: boolean
  rightContent?: React.ReactNode
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const uploadingRef = useRef(false)
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ completed: number; total: number } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  async function handleFiles(fileArray: File[]) {
    if (fileArray.length === 0 || uploadingRef.current) return
    const remaining = MAX_IMAGES - images.length
    if (remaining <= 0) return
    const selected = fileArray.slice(0, remaining)

    uploadingRef.current = true
    setUploadError(null)
    setUploading(true)
    setUploadProgress({ completed: 0, total: selected.length })
    const uploaded: string[] = []
    try {
      for (let i = 0; i < selected.length; i++) {
        const file = selected[i]
        // Create and upload thumbnail directly to R2 (600px, 75% quality) without separate DB record
        let thumbKey: string | null = null
        try {
          const thumbBlob = await resizeImage(file, 600, 0.75)
          if (vehicleId) {
            thumbKey = await uploadThumbnailToR2(vehicleId, thumbBlob, file.name)
          }
        } catch (thumbErr) {
          // Thumbnail failure is non-critical — fall back to original
          console.warn('🔴 [PhotoUploader] Thumbnail creation failed:', thumbErr)
        }

        // Upload original image with thumbnail metadata — ONE record only!
        const result = await uploadVehicleImage(vehicleId ?? 'temp', file, {
          thumbnail: thumbKey,
        })
        uploaded.push(result.url)
        if (thumbKey) {
          setThumbnailForUrl(result.url, result.downloadUrl || result.url)
        }
        setUploadProgress({ completed: i + 1, total: selected.length })
      }
      onChange([...images, ...uploaded])
    } catch (err: any) {
      console.error('🔴 [PhotoUploader] Upload failed:', err)
      if (uploaded.length > 0) {
        onChange([...images, ...uploaded])
      }
      setUploadError(err?.message || 'Tải ảnh lên thất bại.')
    } finally {
      uploadingRef.current = false
      setUploading(false)
      setUploadProgress(null)
    }
  }

  function removeAt(idx: number) {
    onChange(images.filter((_, i) => i !== idx))
  }

  function setCover(idx: number) {
    if (idx === 0) return
    const next = [...images]
    const [cover] = next.splice(idx, 1)
    next.unshift(cover)
    onChange(next)
  }

  function reorder(from: number, to: number) {
    if (from === to) return
    const next = [...images]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files || [])
          e.target.value = ''
          void handleFiles(picked)
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files || [])
          e.target.value = ''
          void handleFiles(picked)
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => inputRef.current?.click()} className="btn-primary" disabled={uploading || images.length >= MAX_IMAGES}>
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
            {uploading && uploadProgress
              ? `Đang tải (${uploadProgress.completed}/${uploadProgress.total})...`
              : uploading
                ? 'Đang tải...'
                : label}
          </button>
          <button type="button" onClick={() => cameraInputRef.current?.click()} className="btn-secondary inline-flex items-center gap-1.5 sm:hidden" disabled={uploading || images.length >= MAX_IMAGES}>
            <Camera size={16} />
            Chụp ảnh
          </button>
        </div>
        {rightContent || (
          <span className="text-xs text-slate-400">
            {images.length}/{MAX_IMAGES} ảnh • Kéo thả để sắp xếp
          </span>
        )}
      </div>
      {rightContent && (
        <div className="mb-3 text-right text-xs text-slate-400">
          {images.length}/{MAX_IMAGES} ảnh • Kéo thả để sắp xếp
        </div>
      )}

      {uploadError && <div className="mt-2 text-xs text-red-600">{uploadError}</div>}

      {images.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200">
          <EmptyState icon={<Upload size={30} />} title={emptyText} subtitle="Ảnh đầu tiên sẽ là ảnh hiển thị" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
          {images.map((src, idx) => (
            <div
              key={src}
              draggable
              onDragStart={() => setDragIdx(idx)}
              onDragOver={(e) => {
                e.preventDefault()
                setOverIdx(idx)
              }}
              onDragLeave={() => setOverIdx(null)}
              onDrop={() => {
                if (dragIdx !== null) reorder(dragIdx, idx)
                setDragIdx(null)
                setOverIdx(null)
              }}
              onDragEnd={() => {
                setDragIdx(null)
                setOverIdx(null)
              }}
              className={clsx(
                'group relative aspect-[4/3] cursor-grab overflow-hidden rounded-lg border bg-slate-50 active:cursor-grabbing',
                idx === 0 ? 'border-brand-400 ring-2 ring-brand-100' : 'border-slate-200',
                overIdx === idx && dragIdx !== idx && 'scale-[0.98] border-brand-400'
              )}
            >
              <img src={src} className="h-full w-full object-cover" draggable={false} />
              <div className="absolute left-1 top-1 flex items-center gap-1">
                <span className="rounded-md bg-slate-900/60 p-0.5 text-white">
                  <GripVertical size={10} />
                </span>
                {idx === 0 && (
                  <span className="flex items-center gap-0.5 rounded-md bg-brand-600 px-1 py-0.5 text-[9px] font-semibold text-white">
                    <Star size={8} />
                    Hiển thị
                  </span>
                )}
              </div>
              <div className="absolute inset-x-1 bottom-1 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                {idx !== 0 && (
                  <button
                    type="button"
                    onClick={() => setCover(idx)}
                    className="flex-1 rounded-md bg-white/95 py-0.5 text-[9px] font-medium text-brand-700 shadow-sm"
                  >
                    Làm ảnh hiển thị
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  className="rounded-md bg-slate-900/70 p-1 text-white"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
