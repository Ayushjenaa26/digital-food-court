import { Loader2 } from 'lucide-react'

export default function Spinner({ fullScreen = false }) {
  const el = <Loader2 className="h-6 w-6 animate-spin text-orange-500" aria-label="Loading" />
  return fullScreen ? <div className="flex min-h-screen items-center justify-center">{el}</div> : el
}
