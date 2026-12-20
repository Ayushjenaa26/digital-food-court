import { useRef, useState } from 'react'
import { ImageOff, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import { uploadImage } from '../services/restaurantService'
import { getErrorMessage } from '../services/api'

// Upload a file (stored by the server) or paste an image URL.
export default function ImageUpload({ label, value, onChange, error, rounded = false }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be 2 MB or smaller')
    setBusy(true)
    try {
      onChange(await uploadImage(file))
      toast.success('Image uploaded')
    } catch (err) {
      toast.error(getErrorMessage(err, 'Upload failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <div className="flex items-start gap-3">
        <div className={`flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-slate-100 text-slate-400 ${rounded ? 'rounded-full !w-20' : 'rounded-lg'}`}>
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <ImageOff size={22} />}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50">
              <Upload size={15} /> {busy ? 'Uploading…' : 'Upload'}
            </button>
            {value && <button type="button" onClick={() => onChange('')} className="rounded-lg px-3 py-1.5 text-sm text-red-600 hover:bg-red-50">Remove</button>}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFile} />
          </div>
          <input
            type="url"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="…or paste an image URL"
            aria-label={`${label} URL`}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-orange-400"
          />
          <p className="text-xs text-slate-400">JPEG, PNG or WebP, up to 2 MB.</p>
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
