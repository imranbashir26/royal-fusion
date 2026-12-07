import { useEffect, useState } from 'react'
import type { Banner } from '../types/admin'
import { API_BASE_URL } from './apiClient'
import { createPromotionRefreshController, type PromotionSnapshot } from './promotionSchedule'

export function usePublicPromotions() {
  const [items, setItems] = useState<Banner[]>([])
  useEffect(() => {
    const abort = new AbortController()
    const controller = createPromotionRefreshController({ accept: setItems, load: async () => {
      const response = await fetch(`${API_BASE_URL}/v1/public/promotions`, { cache: 'no-store', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(10000)]) })
      if (!response.ok) throw new Error('Promotions unavailable.')
      const { data } = await response.json() as { data: PromotionSnapshot }
      if (!data || !Array.isArray(data.items) || data.items.some(item => !item || typeof item.id !== 'string' || item.enabled !== true
        || !['Homepage hero', 'Top announcement bar'].includes(item.position) || ['title', 'subtitle', 'image', 'ctaText', 'ctaLink', 'startDate', 'endDate'].some(key => typeof item[key as keyof Banner] !== 'string')
        || item.startDate && !Number.isFinite(Date.parse(item.startDate)) || item.endDate && !Number.isFinite(Date.parse(item.endDate)))) throw new Error('Invalid public promotions.')
      return data
    } })
    const visible = () => { if (document.visibilityState === 'visible') void controller.refresh() }
    document.addEventListener('visibilitychange', visible); window.addEventListener('focus', visible)
    void controller.refresh()
    return () => { controller.dispose(); abort.abort(); document.removeEventListener('visibilitychange', visible); window.removeEventListener('focus', visible) }
  }, [])
  return items
}
