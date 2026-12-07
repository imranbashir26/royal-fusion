import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { validateVideoFile } from '../utils/videoSecurity.js'

const valid = readFileSync(fileURLToPath(new URL('../../../frontend/src/assets/hero/royal-fusion-hero-bg.mp4', import.meta.url)))
const file = (buffer = valid) => ({ buffer, originalname: 'fragrance.mp4', mimetype: 'video/mp4', size: buffer.length })

test('actual H.264 MP4 bytes within 30 seconds are accepted', () => {
  const result = validateVideoFile(file())
  assert.equal(result.format, 'mp4')
  assert.equal(result.codec, 'h264')
  assert.ok(result.duration > 0 && result.duration <= 30)
})

test('type, content, size, duration and codec are validated before upload', () => {
  assert.throws(() => validateVideoFile({ ...file(), mimetype: 'image/png' }), { code: 'INVALID_VIDEO_BYTES' })
  assert.throws(() => validateVideoFile(file(Buffer.from('not an mp4'))), { code: 'INVALID_VIDEO_BYTES' })
  assert.throws(() => validateVideoFile({ ...file(), size: 20 * 1024 * 1024 + 1 }), { code: 'VIDEO_TOO_LARGE' })
  const long = Buffer.from(valid)
  const mvhd = long.indexOf('mvhd')
  assert.ok(mvhd > 0)
  const payload = mvhd + 4
  assert.equal(long[payload], 0)
  const scale = long.readUInt32BE(payload + 12)
  long.writeUInt32BE(scale * 31, payload + 16)
  assert.throws(() => validateVideoFile(file(long)), { code: 'VIDEO_DURATION_LIMIT' })
  const unsupported = Buffer.from(valid)
  const avc1 = unsupported.lastIndexOf('avc1')
  assert.ok(avc1 > 0)
  unsupported.write('hvc1', avc1, 'ascii')
  assert.throws(() => validateVideoFile(file(unsupported)), { code: 'INVALID_VIDEO_BYTES' })
})
