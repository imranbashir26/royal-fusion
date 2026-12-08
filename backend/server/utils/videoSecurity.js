import path from 'node:path'

export class VideoSecurityError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

const MAX_BYTES = 20 * 1024 * 1024
const MAX_SECONDS = 30

function invalid(message = 'The file is not a supported H.264 MP4 video.') {
  return new VideoSecurityError(415, 'INVALID_VIDEO_BYTES', message)
}

function boxes(buffer, start, end) {
  const result = []
  let offset = start
  while (offset < end) {
    if (end - offset < 8) throw invalid()
    let size = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    let header = 8
    if (size === 1) {
      if (end - offset < 16) throw invalid()
      const large = buffer.readBigUInt64BE(offset + 8)
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) throw invalid()
      size = Number(large)
      header = 16
    } else if (size === 0) size = end - offset
    if (size < header || offset + size > end || !/^[\x20-\x7e]{4}$/.test(type)) throw invalid()
    result.push({ type, start: offset + header, end: offset + size })
    offset += size
  }
  return result
}

function children(buffer, parent, type) {
  return boxes(buffer, parent.start, parent.end).filter((box) => box.type === type)
}

function movieDuration(buffer, moov) {
  const mvhd = children(buffer, moov, 'mvhd')[0]
  if (!mvhd) throw invalid()
  const version = buffer[mvhd.start]
  if (version === 0 && mvhd.end - mvhd.start >= 20) {
    const scale = buffer.readUInt32BE(mvhd.start + 12)
    const duration = buffer.readUInt32BE(mvhd.start + 16)
    return scale ? duration / scale : NaN
  }
  if (version === 1 && mvhd.end - mvhd.start >= 32) {
    const scale = buffer.readUInt32BE(mvhd.start + 20)
    const duration = buffer.readBigUInt64BE(mvhd.start + 24)
    return scale && duration <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(duration) / scale : NaN
  }
  throw invalid()
}

function trackCodecs(buffer, moov) {
  const codecs = []
  for (const trak of children(buffer, moov, 'trak')) {
    const mdia = children(buffer, trak, 'mdia')[0]
    if (!mdia) throw invalid()
    const hdlr = children(buffer, mdia, 'hdlr')[0]
    const minf = children(buffer, mdia, 'minf')[0]
    const stbl = minf && children(buffer, minf, 'stbl')[0]
    const stsd = stbl && children(buffer, stbl, 'stsd')[0]
    if (!hdlr || hdlr.end - hdlr.start < 12 || !stsd || stsd.end - stsd.start < 16) throw invalid()
    const kind = buffer.toString('ascii', hdlr.start + 8, hdlr.start + 12)
    const count = buffer.readUInt32BE(stsd.start + 4)
    if (count !== 1) throw invalid()
    const entrySize = buffer.readUInt32BE(stsd.start + 8)
    if (entrySize < 8 || stsd.start + 8 + entrySize > stsd.end) throw invalid()
    const codec = buffer.toString('ascii', stsd.start + 12, stsd.start + 16)
    codecs.push({ kind, codec })
  }
  return codecs
}

export function validateVideoFile({ buffer, originalname, mimetype, size }) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw invalid()
  if (size > MAX_BYTES || buffer.length > MAX_BYTES) {
    throw new VideoSecurityError(413, 'VIDEO_TOO_LARGE', 'Video exceeds the 20 MB limit.')
  }
  if (mimetype !== 'video/mp4' || path.extname(originalname || '').toLowerCase() !== '.mp4') throw invalid()
  const top = boxes(buffer, 0, buffer.length)
  const ftyp = top.find((box) => box.type === 'ftyp')
  const moov = top.find((box) => box.type === 'moov')
  if (!ftyp || ftyp.start !== 8 || ftyp.end - ftyp.start < 8 || !moov || !top.some((box) => box.type === 'mdat')) throw invalid()
  const brands = new Set([buffer.toString('ascii', ftyp.start, ftyp.start + 4)])
  for (let offset = ftyp.start + 8; offset + 4 <= ftyp.end; offset += 4) brands.add(buffer.toString('ascii', offset, offset + 4))
  if (![...brands].some((brand) => ['isom', 'iso2', 'mp41', 'mp42', 'avc1'].includes(brand))) throw invalid()
  const duration = movieDuration(buffer, moov)
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SECONDS) {
    throw new VideoSecurityError(422, 'VIDEO_DURATION_LIMIT', 'Video must be 30 seconds or shorter.')
  }
  const tracks = trackCodecs(buffer, moov)
  if (!tracks.some((track) => track.kind === 'vide' && track.codec === 'avc1') ||
    tracks.some((track) => track.kind === 'vide' && track.codec !== 'avc1' || track.kind === 'soun' && track.codec !== 'mp4a')) throw invalid()
  return { duration, codec: 'h264', format: 'mp4' }
}
