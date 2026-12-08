import type { CouponConfig } from '../services/adminPhase3Api'
import { moneyCents } from '../services/checkoutPricing'
import { formatCheckoutCurrency } from '../utils/checkoutMoney'

export const couponMoney = formatCheckoutCurrency
// These columns are SQL DATE, not timestamps. Do not shift their calendar days.
export function couponDate(value: string | null) {
  if (!value) return 'Not set'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  return new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
}
export function couponTimestamp(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(date)
}
export function couponValidity(config: Pick<CouponConfig, 'startDate' | 'endDate'>, today: string) {
  if (config.endDate && config.endDate < today) return 'Expired'
  if (config.startDate && config.startDate > today) return 'Upcoming'
  return config.endDate ? 'Current' : 'No Expiry'
}

// Admin illustration of coupon_sale_choice_010, never used to quote or place orders.
// Reuse checkout's exact cents parser; SQL remains the sole pricing authority.
export function illustratePercentage(config: CouponConfig, regularInput: string, saleInput: string) {
  const parse = (value: string) => /^\d+(?:\.\d{1,2})?$/.test(value) ? moneyCents(Number(value)) : null
  const regular = parse(regularInput), sale = parse(saleInput)
  const minimum = moneyCents(config.minimumOrderAmount), rate = moneyCents(config.discountValue)
  const cap = config.maxDiscountAmount == null ? null : moneyCents(config.maxDiscountAmount)
  if (regular == null || sale == null || minimum == null || rate == null || regular <= 0n || sale <= 0n || sale > regular
    || rate <= 0n || rate > 10000n || (config.maxDiscountAmount != null && cap == null)) return null
  const eligible = regular >= minimum
  // SQL round(numeric, 2), half up for nonnegative money.
  const percentageDiscount = (regular * rate + 5000n) / 10000n
  let discount = cap != null && cap < percentageDiscount ? cap : percentageDiscount
  if (discount > regular) discount = regular
  const couponTotal = regular - discount
  return { eligible, percentageDiscount: Number(percentageDiscount) / 100, discount: Number(discount) / 100,
    couponTotal: Number(couponTotal) / 100, lowerTotal: Number(eligible && couponTotal < sale ? couponTotal : sale) / 100,
    choice: !eligible ? 'Minimum spend not met · sale total retained' : couponTotal < sale ? 'Coupon total is lower' : couponTotal === sale ? 'Equal totals · sale retained' : 'Active-sale total is lower' }
}
