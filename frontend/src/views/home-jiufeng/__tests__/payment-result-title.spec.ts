import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { RouterView } from 'vue-router'
import router from '@/router'

vi.mock('vue-router', async (original) => {
  const actual = await original<typeof import('vue-router')>()
  return { ...actual, createWebHistory: actual.createMemoryHistory }
})

vi.mock('@/i18n', async () => {
  const { default: zh } = await import('@/i18n/locales/zh')
  const titles: Record<string, string> = {
    'payment.result.title': zh.payment.result.title,
    'payment.result.success': zh.payment.result.success,
  }
  return { i18n: { global: { t: (key: string) => titles[key] ?? key } } }
})
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ siteName: 'Jiufeng' }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ checkAuth: vi.fn(), isAuthenticated: false }) }))
vi.mock('@/stores/adminSettings', () => ({ useAdminSettingsStore: () => ({ customMenuItems: [] }) }))
vi.mock('@/stores/payment', () => ({ usePaymentStore: () => ({}) }))
vi.mock('@/stores/subscriptions', () => ({ useSubscriptionStore: () => ({}) }))
vi.mock('@/api/payment', () => ({ paymentAPI: {} }))
vi.mock('vue-i18n', async (original) => ({
  ...await original<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } }),
}))

describe('Jiufeng payment result title', () => {
  it('uses a neutral title before the page loads and on query-only navigation', async () => {
    expect(router.resolve('/payment/result').meta.titleKey).toBe('payment.result.title')
    await router.push('/payment/result')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    try {
      await flushPromises()
      expect(router.currentRoute.value.meta.titleKey).toBe('payment.result.title')
      expect(document.title).toBe('支付结果 - Jiufeng')
      await router.push('/payment/result?trade_status=failed')
      expect(router.currentRoute.value.meta.titleKey).toBe('payment.result.title')
      expect(document.title).toBe('支付结果 - Jiufeng')
      expect(wrapper.text()).toContain('payment.result.failed')
    } finally {
      wrapper.unmount()
    }
  })
})
