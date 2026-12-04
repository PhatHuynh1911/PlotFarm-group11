import { useEffect, useState } from 'react'

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const showToast = (message, type = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((items) => [...items, { id, message, type }])
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 3600)
  }

  useEffect(() => {
    const onToast = (event) => showToast(event.detail?.message, event.detail?.type)
    window.addEventListener('plotfarm-toast', onToast)
    return () => window.removeEventListener('plotfarm-toast', onToast)
  }, [])

  return <>{children}<div className="toast-stack" aria-live="polite">{toasts.map((toast) => <div className={`toast toast-${toast.type}`} key={toast.id}><span>{toast.type === 'error' ? '!' : '✓'}</span>{toast.message}</div>)}</div></>
}
