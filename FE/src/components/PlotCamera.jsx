import { useEffect, useState } from 'react'
import { apiRequest } from '../api.js'
import CameraPreview from './CameraPreview.jsx'

export default function PlotCamera({ plotId, editable = false }) {
  const [url, setUrl] = useState('')
  const [saved, setSaved] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    apiRequest(`/camera/stream/${encodeURIComponent(plotId)}`)
      .then(({ data }) => { if (active) { const next = data?.luong_truc_tuyen_url || ''; setUrl(next); setSaved(next); setError('') } })
      .catch((err) => { if (active) { setSaved(''); setError(err.message) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [plotId, reload])
  async function save(event) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const { data } = await apiRequest(`/camera/plot/${encodeURIComponent(plotId)}`, { method: 'PUT', body: JSON.stringify({ url }) })
      setSaved(data.luong_truc_tuyen_url); setNotice('Đã lưu liên kết camera cho ô đất.')
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <div className="plot-camera">
    {loading ? <p role="status">Đang tải cấu hình camera…</p> : <>
      {editable && <form onSubmit={save}>
        <label>Liên kết camera ô {plotId}<input aria-label={`Liên kết camera ô ${plotId}`} type="url" required maxLength={500} value={url} onChange={(event) => { setUrl(event.target.value); setNotice('') }} /></label>
        <button className="outline-button" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu camera'}</button>
      </form>}
      {notice && <p role="status">{notice}</p>}
      {saved ? <CameraPreview url={saved} editable={editable} /> : !error && <p role="status">Camera chưa kết nối</p>}
    </>}
    {error && <div role="alert"><p>{error}</p><button className="outline-button" onClick={() => { setLoading(true); setError(''); setReload((value) => value + 1) }}>Tải lại cấu hình</button></div>}
    <p className="camera-help">Liên kết đã lưu không xác nhận camera đang trực tuyến. Khả năng phát phụ thuộc định dạng video trình duyệt hỗ trợ.</p>
  </div>
}
