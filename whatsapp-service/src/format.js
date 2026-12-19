const clean = (value, max = 200) => {
  if (typeof value !== 'string' || !value.trim()) throw Error('INVALID_SNAPSHOT')
  return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069*_~`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
}
export function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[+0-9 ()-]+$/.test(value)) throw Error('INVALID_SNAPSHOT')
  let digits = value.replace(/[^0-9]/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (/^03\d{9}$/.test(digits)) digits = '92' + digits.slice(1)
  if (!/^[1-9]\d{7,14}$/.test(digits)) throw Error('INVALID_SNAPSHOT')
  return digits
}
// Input is the frozen database snapshot; never a browser/gateway send payload.
export function formatOrder(snapshot) {
  const o = snapshot?.order
  if (!o || !Array.isArray(snapshot.items) || !snapshot.items.length || snapshot.items.length > 100
    || o.currency !== 'PKR' || !['Cash on Delivery', 'Bank Transfer'].includes(o.payment_method)
    || !/^\d+(\.\d{1,2})?$/.test(String(o.total)) || !Number.isFinite(Date.parse(o.created_at))) throw Error('INVALID_SNAPSHOT')
  const recipient = normalizePhone(o.customer_phone)
  const header = `Royal Fusion — Order received\nHello ${clean(o.customer_name, 120)},\nOrder: ${clean(o.order_number, 100)}\nDate: ${new Date(o.created_at).toISOString().slice(0, 10)}\n\nProducts\n`
  const footer = `\nTotal: PKR ${Number(o.total).toFixed(2)}\nPayment method: ${o.payment_method}\nThis confirms receipt of your order, not payment verification.\n\nDelivery\n${clean(o.customer_name, 120)}\nPhone: +${recipient}\n${clean(o.shipping_address, 500)}, ${clean(o.shipping_city, 100)}, ${clean(o.shipping_province, 100)}\n\nThank you for shopping with Royal Fusion.`
  const lines = []
  for (const i of snapshot.items) {
    if (!Number.isInteger(i.quantity) || i.quantity < 1 || !Array.isArray(i.components) || i.components.length > 100) throw Error('INVALID_SNAPSHOT')
    lines.push(`${clean(i.product_name, 160)} — ${clean(i.size || 'Standard', 60)} × ${i.quantity}`)
    for (const c of i.components) {
      if (!Number.isInteger(c.quantity) || c.quantity < 1) throw Error('INVALID_SNAPSHOT')
      lines.push(`  Included: ${clean(c.tester_name, 120)} — ${clean(c.size, 30)} × ${c.quantity}`)
    }
  }
  let middle = '', included = 0
  const reserve = 110
  for (const line of lines) {
    if (header.length + middle.length + line.length + footer.length + reserve > 4000) break
    middle += line + '\n'; included++
  }
  if (included < lines.length) middle += `… ${lines.length - included} more product/component lines. Full details are on your order receipt.\n`
  const text = header + middle + footer
  if (text.length > 4000) throw Error('INVALID_SNAPSHOT')
  return { text, recipient }
}
