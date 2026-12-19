import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAdminAuth } from './AdminAuthProvider'
import { adminWhatsAppApi, type WhatsAppHistory, type WhatsAppStatus } from '../services/adminWhatsAppApi'
import './AdminWhatsAppPage.css'

export function AdminWhatsAppPage() {
  const { can } = useAdminAuth()
  const allowed = can('*')
  const [status, setStatus] = useState<WhatsAppStatus | null>(null)
  const [history, setHistory] = useState<WhatsAppHistory | null>(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState<{ image: string | null; expiresAt: number | null } | null>(null)
  const testId = useRef<string | null>(null)
  const load = useCallback(async () => {
    if (!allowed) return
    const [connection, messages] = await Promise.all([adminWhatsAppApi.status(), adminWhatsAppApi.history(page)])
    setStatus(connection); setHistory(messages)
  }, [allowed, page])
  useEffect(() => {
    let active = true
    async function refresh() { try { await load(); if (active) setError('') } catch (e) { if (active) setError(e instanceof Error ? e.message : 'Unable to load WhatsApp.') } }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [load])
  useEffect(() => {
    if (status?.state !== 'pairing') setQr(null)
  }, [status?.state])
  useEffect(() => {
    if (!qr?.expiresAt) return
    const timer = window.setTimeout(() => setQr(null), Math.max(0, qr.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [qr])
  async function action(input: { action: string; [key: string]: unknown }) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (input.operation !== 'qr') setQr(null)
      const result = await adminWhatsAppApi.action<{ image?: string | null; expiresAt?: number | null }>(input)
      if (input.operation === 'qr') {
        setQr({ image: result.image ?? null, expiresAt: result.expiresAt ?? null })
        setNotice(result.image ? 'Scan privately using WhatsApp Linked Devices.' : 'No current QR. Connect, then check again.')
      } else setNotice(input.action === 'test' ? 'Test queued for the connected number. Check history for its result.' : 'Action recorded. Status refreshed.')
      if (input.action === 'test') testId.current = null
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : 'The action could not be confirmed. Refresh before retrying.') }
    finally { setBusy(false) }
  }
  if (!allowed) return <div className="admin-panel"><h1>WhatsApp</h1><p>Owner access required.</p></div>
  return <div className="wa-admin">
    <header><h1>WhatsApp order confirmations</h1><p>Transactional order receipts only. Session controls require a recent sign-in.</p></header>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <section className="admin-panel" aria-label="WhatsApp connection">
      <h2>Connection</h2>
      <p role="status">{status ? `Status: ${status.state.replaceAll('_', ' ')}` : 'Loading connection…'}</p>
      {status?.number && <p>Connected number: +{status.number}</p>}
      {status && <p>Background worker: {status.workerEnabled === undefined ? 'unavailable' : status.workerEnabled ? 'enabled' : 'disabled'}</p>}
      <div className="wa-actions">
        <button disabled={busy || !status || ['disabled','unavailable','connected','connecting','pairing','reconnecting'].includes(status.state)} onClick={() => void action({ action: 'gateway', operation: 'connect' })}>Connect / reconnect</button>
        <button disabled={busy || !status || ['disabled','unavailable','disconnected','logged_out'].includes(status.state)} onClick={() => void action({ action: 'gateway', operation: 'disconnect' })}>Disconnect</button>
        <button disabled={busy || status?.state !== 'pairing'} onClick={() => void action({ action: 'gateway', operation: 'qr' })}>Show private QR</button>
        <button disabled={busy} onClick={() => { setError(''); void load().catch(() => setError('Unable to refresh WhatsApp.')) }}>Refresh status</button>
      </div>
      {qr?.image && <div className="wa-qr"><img src={qr.image} width={256} height={256} alt="Private WhatsApp Linked Devices pairing QR" /><button onClick={() => setQr(null)}>Hide QR</button></div>}
    </section>
    <section className="admin-panel" aria-label="Automatic confirmations">
      <h2>Automatic confirmations</h2>
      <p>{history ? history.control.enabled ? 'Enabled in the database. Gateway and worker must also be enabled.' : 'Paused. New consented orders remain queued.' : 'Loading controls…'}</p>
      <div className="wa-actions">
        <button disabled={busy || !history || !history.control.enabled && ['disabled','unavailable'].includes(status?.state ?? 'unavailable')} onClick={() => history && void action({ action: 'toggle', enabled: !history.control.enabled, revision: history.control.revision })}>{history?.control.enabled ? 'Pause confirmations' : 'Enable confirmations'}</button>
        <button disabled={busy || status?.state !== 'connected'} onClick={() => { testId.current ??= crypto.randomUUID(); void action({ action: 'test', id: testId.current }) }}>Queue fixed test to connected number</button>
      </div>
      <p>Pausing stops new automatic send authorizations. A send already authorized may finish.</p>
    </section>
    <section className="admin-panel" aria-label="Message history">
      <h2>Message history</h2>
      <p>Sent means the gateway returned a message key. Delivered requires matching WhatsApp delivery evidence. Uncertain outcomes require review and cannot be resent here.</p>
      {history && <><p>{history.total} notifications. {['pending','sending','sent','delivered','failed','uncertain'].map(state => `${state}: ${history.counts[state] ?? 0}`).join(' · ')}</p>
        <div className="wa-table" tabIndex={0} role="region" aria-label="Scrollable WhatsApp message history"><table><thead><tr><th>Order</th><th>Created</th><th>Status</th><th>Attempts</th><th>Result</th><th>Recovery</th></tr></thead><tbody>
          {history.messages.map(message => <tr key={message.id}>
            <td>{message.order_id ? <Link to={`/admin/orders/${message.order_id}`}>{message.order_id}</Link> : 'Connection test'}</td>
            <td>{new Date(message.created_at).toLocaleString()}</td><td>{message.state}</td><td>{message.attempt_count} / 4</td>
            <td>{message.failure_code?.replaceAll('_', ' ') || (message.delivered_at ? `Delivered ${new Date(message.delivered_at).toLocaleString()}` : message.sent_at ? `Sent ${new Date(message.sent_at).toLocaleString()}` : '—')}</td>
            <td>{message.retry_eligible ? <button disabled={busy || Date.parse(message.next_attempt_at) > Date.now()} onClick={() => void action({ action: 'retry', id: message.id, revision: message.revision })}>Retry before-send failure</button> : message.state === 'uncertain' ? 'Review required — no resend' : '—'}</td>
          </tr>)}
        </tbody></table></div>
        {!history.messages.length && <p>No notifications recorded.</p>}
        <nav className="wa-actions" aria-label="Message history pages"><button disabled={busy || page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page} of {Math.max(1, Math.ceil(history.total / history.pageSize))}</span><button disabled={busy || page * history.pageSize >= history.total} onClick={() => setPage(p => p + 1)}>Next</button></nav>
      </>}
    </section>
  </div>
}
