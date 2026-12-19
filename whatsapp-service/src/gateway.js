import makeWASocket, { DisconnectReason, generateMessageIDV2, initAuthCreds, proto } from '@whiskeysockets/baileys'
import pino from 'pino'
import QRCode from 'qrcode'

export class Gateway {
  #lifecycle = Promise.resolve()
  #halted = false
  #reconnectToken = 0
  #stopVersion = 0
  constructor({ store, rpc, workerEnabled = false, socketFactory = makeWASocket, qrEncoder = QRCode.toDataURL, schedule = setTimeout }) {
    this.store = store; this.rpc = rpc; this.factory = socketFactory; this.encodeQr = qrEncoder; this.schedule = schedule
    this.state = 'disconnected'; this.reconnects = 0; this.generation = 0; this.stopping = false
    this.workerEnabled = workerEnabled
  }
  status() { return { state: this.state, number: this.ready() ? this.number : null, reconnects: this.reconnects, workerEnabled: this.workerEnabled } }
  ready() { return this.state === 'connected' && Boolean(this.socket) && !this.stopping }
  async qr() { return { image: this.qrImage && this.qrUntil > Date.now() ? this.qrImage : null, expiresAt: this.qrUntil || null } }
  #serialize(work) {
    // Reserve ownership synchronously, before work can await PostgreSQL or logout.
    // Rejections release the queue; one failed operation cannot poison later ones.
    const result = this.#lifecycle.then(work)
    this.#lifecycle = result.catch(() => {})
    return result
  }
  #cancelReconnect() {
    ++this.#reconnectToken; clearTimeout(this.timer); this.timer = undefined
  }
  #retireSocket(sock = this.socket) {
    ++this.generation
    if (this.socket === sock) this.socket = null
    this.number = null; this.qrImage = null; this.qrUntil = null
    try { sock?.end(undefined) } catch { /* Never expose transport exception data. */ }
  }
  #resetCredentials() {
    for (const key of Object.keys(this.store.state.creds)) delete this.store.state.creds[key]
    Object.assign(this.store.state.creds, initAuthCreds())
  }
  connect() {
    const stopVersion = this.#stopVersion
    return this.#serialize(async () => {
      if (this.#halted) throw Error('GATEWAY_STOPPED')
      if (stopVersion !== this.#stopVersion) return this.status()
      if (this.socket) return this.status()
      this.#cancelReconnect(); this.stopping = false; this.reconnects = 0
      await this.#open(); return this.status()
    })
  }
  async #open() {
    if (this.#halted || this.stopping || this.socket) return
    this.state = 'connecting'; this.qrImage = null
    const generation = ++this.generation
    let sock
    try {
      await this.store.assertOwnership()
      // Disconnect/halt can cancel synchronously while the ownership check waits.
      if (this.#halted || this.stopping || generation !== this.generation) return
      sock = this.factory({ auth: this.store.state, logger: pino({ level: 'silent' }),
        markOnlineOnConnect: false, syncFullHistory: false, shouldSyncHistoryMessage: () => false,
        enableRecentMessageCache: false, enableAutoSessionRecreation: false, maxMsgRetryCount: 0, getMessage: async () => undefined,
        connectTimeoutMs: 20000, defaultQueryTimeoutMs: 10000 })
      this.socket = sock
      sock.ev.on('creds.update', () => {
        void this.#serialize(async () => {
          if (generation === this.generation && !this.stopping && !this.#halted) await this.store.saveCreds()
        }).catch(() => this.halt())
      })
      sock.ev.on('connection.update', update => {
        void this.#serialize(() => this.#connection(sock, generation, update)).catch(() => this.halt())
      })
      sock.ev.on('messages.update', updates => {
        if (generation !== this.generation) return
        for (const { key, update } of updates) {
          const s = proto.WebMessageInfo.Status
          if ([s.DELIVERY_ACK, s.READ, s.PLAYED].includes(update.status)) void this.receipt(key, update.status === s.DELIVERY_ACK ? 'delivery' : 'read')
        }
      })
      sock.ev.on('message-receipt.update', updates => {
        if (generation !== this.generation) return
        for (const { key, receipt } of updates) if (receipt?.receiptTimestamp || receipt?.readTimestamp) void this.receipt(key, receipt.readTimestamp ? 'read' : 'delivery')
      })
    } catch {
      if (generation === this.generation) { this.#retireSocket(sock); this.state = 'disconnected' }
      throw Error('GATEWAY_CONNECTION_UNAVAILABLE')
    }
  }
  async #connection(sock, generation, update) {
    if (generation !== this.generation || this.socket !== sock || this.stopping || this.#halted) return
    if (update.qr) {
      const image = await this.encodeQr(update.qr, { width: 256, margin: 2 })
      if (generation !== this.generation || this.stopping || this.#halted) return
      this.qrImage = image; this.qrUntil = Date.now() + 45000; this.state = 'pairing'
    }
    if (update.connection === 'open') {
      this.qrImage = null; this.qrUntil = null; this.state = 'connected'; this.reconnects = 0
      const phone = sock.user?.id?.split('@')[0].split(':')[0]
      this.number = sock.user?.id?.endsWith('@s.whatsapp.net') && /^[1-9]\d{7,14}$/.test(phone || '') ? phone : null
      await this.store.saveCreds()
    }
    if (update.connection === 'close') {
      this.#retireSocket(sock)
      const code = update.lastDisconnect?.error?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        this.#cancelReconnect(); this.state = 'logged_out'; await this.store.clear()
        this.#resetCredentials()
        return
      }
      if (this.stopping || code === DisconnectReason.connectionReplaced || this.reconnects >= 5) { this.state = 'disconnected'; return }
      this.state = 'reconnecting'; const delay = Math.min(30000, 1000 * 2 ** this.reconnects++)
      const expectedGeneration = this.generation, token = ++this.#reconnectToken
      this.timer = this.schedule(() => {
        void this.#serialize(async () => {
          if (this.#halted || this.stopping || expectedGeneration !== this.generation || token !== this.#reconnectToken || this.socket) return
          this.timer = undefined
          await this.#open()
        }).catch(() => { /* #open restores a disconnected state; a manual retry remains possible. */ })
      }, delay)
    }
  }
  async receipt(key, evidence) {
    if (!key?.fromMe || typeof key.id !== 'string' || typeof key.remoteJid !== 'string') return
    try { await this.rpc('receipt', null, null, { id: key.id, jid: key.remoteJid, fromMe: true, evidence }) } catch { /* No false delivery claim; later provider evidence may reconcile. */ }
  }
  async resolve(recipient) {
    if (!this.ready()) throw Error('GATEWAY_OFFLINE')
    const result = await this.socket.onWhatsApp(recipient)
    return result?.some(row => row.exists && row.jid === recipient + '@s.whatsapp.net') === true
  }
  assertOwnership() { return this.store.assertOwnership() }
  messageKey(recipient) { return { id: generateMessageIDV2(this.socket?.user?.id), jid: recipient + '@s.whatsapp.net' } }
  async send(recipient, text, id) {
    if (!this.ready()) throw Error('GATEWAY_OFFLINE')
    let timer
    try {
      return await Promise.race([this.socket.sendMessage(recipient + '@s.whatsapp.net', { text }, { messageId: id }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('SEND_UNCERTAIN')), 10000) })])
    } finally { clearTimeout(timer) }
  }
  disconnect() {
    // Stop sends and invalidate in-flight open/QR/reconnect work immediately.
    ++this.#stopVersion; this.stopping = true; this.#cancelReconnect(); ++this.generation
    this.state = 'disconnected'; this.number = null; this.qrImage = null; this.qrUntil = null
    return this.#serialize(async () => {
      if (this.#halted) return this.status()
      const registered = this.store.state.creds.registered, sock = this.socket
      // Retain the handle until finally so halt() can end a pending logout too.
      // Always terminate the old transport, even if remote logout fails. Keep
      // auth on failure for review, and release the lifecycle queue in either case.
      try { if (sock) await sock.logout() }
      catch { if (!this.#halted) this.state = 'logout_unconfirmed'; throw Error('LOGOUT_UNCONFIRMED') }
      finally { this.#retireSocket(sock) }
      if (this.#halted) return this.status()
      await this.store.clear()
      this.#resetCredentials()
      this.state = !sock && registered ? 'logout_unconfirmed' : 'disconnected'
      return this.status()
    })
  }
  halt() {
    // Shutdown must fence a currently awaited operation without waiting behind it.
    ++this.#stopVersion; this.#halted = true; this.stopping = true; this.#cancelReconnect()
    this.#retireSocket(); this.state = 'disconnected'
  }
}
