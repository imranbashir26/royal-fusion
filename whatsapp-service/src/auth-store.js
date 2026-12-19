import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys'

export function sealAuth(key, name, value) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from('royal-fusion/whatsapp-auth/v1/' + name))
  const plain = Buffer.from(JSON.stringify(value, BufferJSON.replacer))
  try {
    const data = Buffer.concat([cipher.update(plain), cipher.final()])
    return { v: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') }
  } finally { plain.fill(0) }
}
export function openAuth(key, name, envelope) {
  if (envelope?.v !== 1) throw Error('AUTH_STORAGE_INVALID')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'))
  decipher.setAAD(Buffer.from('royal-fusion/whatsapp-auth/v1/' + name)); decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'))
  const plain = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()])
  try { return JSON.parse(plain.toString(), BufferJSON.reviver) } finally { plain.fill(0) }
}

// Dedicated direct PostgreSQL connection, never a transaction/session pooler.
// PostgreSQL releases this lock on disconnect; loss shuts down the socket/process.
export async function createAuthStore(client, key, fatal) {
  const locked = await client.query('select pg_try_advisory_lock(19190419, 1) locked')
  if (!locked.rows[0].locked) throw Error('SESSION_ALREADY_OWNED')
  let alive = true, queue = Promise.resolve()
  client.on('error', () => { if (alive) { alive = false; fatal() } })
  client.on('end', () => { if (alive) { alive = false; fatal() } })
  const serial = work => {
    const result = queue.then(() => { if (!alive) throw Error('AUTH_STORAGE_UNAVAILABLE'); return work() })
    queue = result.catch(() => { alive = false; fatal() })
    return result
  }
  const read = async name => {
    const r = await client.query('select envelope from whatsapp_private.auth_state where name=$1', [name])
    return r.rows[0] ? openAuth(key, name, r.rows[0].envelope) : null
  }
  const write = async (name, value) => {
    if (value == null) return client.query('delete from whatsapp_private.auth_state where name=$1', [name])
    return client.query('insert into whatsapp_private.auth_state(name,envelope) values($1,$2) on conflict(name) do update set envelope=excluded.envelope', [name, sealAuth(key, name, value)])
  }
  const creds = await serial(async () => {
    const saved = await read('creds')
    if (saved) return saved
    const value = initAuthCreds(); await write('creds', value); return value
  })
  return {
    state: { creds, keys: {
      get: (type, ids) => serial(async () => {
        const out = {}
        for (const id of ids) {
          let value = await read(`${type}:${id}`)
          if (type === 'app-state-sync-key' && value) value = proto.Message.AppStateSyncKeyData.fromObject(value)
          out[id] = value
        }
        return out
      }),
      set: data => serial(async () => {
        await client.query('begin')
        try {
          for (const [type, values] of Object.entries(data)) for (const [id, value] of Object.entries(values)) await write(`${type}:${id}`, value)
          await client.query('commit')
        } catch (error) { await client.query('rollback'); throw error }
      }),
    } },
    saveCreds: () => {
      const copy = JSON.parse(JSON.stringify(creds, BufferJSON.replacer), BufferJSON.reviver)
      return serial(() => write('creds', copy))
    },
    clear: () => serial(() => client.query('delete from whatsapp_private.auth_state')),
    assertOwnership: () => serial(async () => { await client.query('select 1') }),
    close: async () => { await queue; alive = false; await client.end() },
  }
}
