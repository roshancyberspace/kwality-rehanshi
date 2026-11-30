import { useRef, useState } from 'react'
import { adminApi } from '../../../services/adminApi'
import { buildBackendUrl } from '../../../config/urls'
import { showErrorAlert } from '../utils/confirmations'

// Several images per record (value: array of URLs). Each picked file uploads straight away via /media/upload,
// so the form only ever holds URLs. First image = first slide on the website.
const toList = (value) => {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try { return JSON.parse(value).filter(Boolean) } catch { return [] }
  }
  return []
}

function GalleryField({ field, onChange, value }) {
  const images = toList(value)
  const inputRef = useRef(null)
  const [uploadingCount, setUploadingCount] = useState(0)

  const setImages = (next) => onChange(field.name, next)

  const uploadFiles = async (fileList) => {
    const files = [...(fileList || [])].filter((file) => String(file.type || '').startsWith('image/'))
    if (!files.length) return
    setUploadingCount(files.length)
    const uploaded = []
    for (const file of files) {
      try {
        const formData = new FormData()
        formData.append('file', file)
        const response = await adminApi.uploadMedia(formData)
        if (response?.url) uploaded.push(response.url)
      } catch (error) {
        showErrorAlert('Upload failed', error.message || `Could not upload ${file.name}.`)
      }
      setUploadingCount((count) => Math.max(0, count - 1))
    }
    if (uploaded.length) setImages([...images, ...uploaded])
    if (inputRef.current) inputRef.current.value = ''
  }

  const move = (index, step) => {
    const target = index + step
    if (target < 0 || target >= images.length) return
    const next = [...images]
    ;[next[index], next[target]] = [next[target], next[index]]
    setImages(next)
  }

  return (
    <div className="col-span-full">
      {/* hideLabel: the step heading already names it, so only the hint and count are shown. */}
      <div className="flex items-baseline justify-between gap-2">
        {field.hideLabel ? (
          <span className="text-xs font-semibold text-slate-500">{field.hint}</span>
        ) : (
          <span className="text-sm font-bold text-slate-700">{field.label}</span>
        )}
        <span className="text-xs font-semibold text-slate-400">{images.length} image{images.length === 1 ? '' : 's'}</span>
      </div>
      {field.hint && !field.hideLabel ? <p className="mt-0.5 text-xs font-semibold text-slate-500">{field.hint}</p> : null}

      <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {images.map((url, index) => (
          <div className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-50" key={`${url}-${index}`}>
            <img alt={`Gallery ${index + 1}`} className="h-full w-full object-cover" loading="lazy" src={buildBackendUrl(url)} />
            {index === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded bg-[#67B529] px-1.5 py-0.5 text-[10px] font-black text-white">Cover</span>
            ) : null}
            <button
              aria-label="Remove image"
              className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white/95 text-red-500 shadow hover:bg-red-50"
              onClick={() => setImages(images.filter((_, itemIndex) => itemIndex !== index))}
              type="button"
            >
              <span className="text-xs font-black leading-none">✕</span>
            </button>
            <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between opacity-0 transition group-hover:opacity-100">
              <button aria-label="Move left" className="grid h-6 w-6 place-items-center rounded-full bg-white/95 text-slate-700 shadow disabled:opacity-30" disabled={index === 0} onClick={() => move(index, -1)} type="button">
                <span className="text-xs font-black leading-none">←</span>
              </button>
              <button aria-label="Move right" className="grid h-6 w-6 place-items-center rounded-full bg-white/95 text-slate-700 shadow disabled:opacity-30" disabled={index === images.length - 1} onClick={() => move(index, 1)} type="button">
                <span className="text-xs font-black leading-none">→</span>
              </button>
            </div>
          </div>
        ))}

        <button
          className="grid aspect-square place-items-center rounded-lg border-2 border-dashed border-slate-300 bg-white text-slate-500 transition hover:border-[#67B529] hover:text-[#4E9B1F] disabled:cursor-wait disabled:opacity-60"
          disabled={uploadingCount > 0}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          <span className="flex flex-col items-center gap-1">
            <span className="text-2xl font-light leading-none">{uploadingCount ? '…' : '+'}</span>
            <span className="text-[11px] font-bold">{uploadingCount ? `Uploading ${uploadingCount}` : 'Add images'}</span>
          </span>
        </button>
      </div>

      <input accept="image/*" className="hidden" multiple onChange={(event) => uploadFiles(event.target.files)} ref={inputRef} type="file" />
    </div>
  )
}

export default GalleryField
