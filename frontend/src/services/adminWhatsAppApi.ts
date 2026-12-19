import { adminAuthClient } from './adminAuthClient'
export interface WhatsAppStatus { state: string; number: string | null; reconnects: number; workerEnabled?: boolean }
export interface WhatsAppHistory {
  page: number; pageSize: number; total: number; counts: Record<string, number>
  control: { enabled: boolean; revision: string }
  messages: Array<{ id: string; order_id: string | null; kind: string; state: string; attempt_count: number; revision: string;
    created_at: string; sent_at: string | null; delivered_at: string | null; failure_code: string | null; retry_eligible: boolean; next_attempt_at: string }>
}
export const adminWhatsAppApi = {
  status: () => adminAuthClient.protectedRequest<WhatsAppStatus>('/v1/admin/whatsapp/status'),
  history: (page: number) => adminAuthClient.protectedRequest<WhatsAppHistory>(`/v1/admin/whatsapp/history?page=${page}`),
  action: <T = { ok: boolean }>(input: unknown) => adminAuthClient.protectedRequest<T>('/v1/admin/whatsapp/action', { method: 'POST', body: JSON.stringify(input) }),
}
