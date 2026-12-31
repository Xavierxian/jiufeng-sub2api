import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import PaymentResultView from '../user/PaymentResultView.vue'

const { poll, refreshUser, refreshSubscriptions } = vi.hoisted(() => ({
  poll: vi.fn(),
  refreshUser: vi.fn(),
  refreshSubscriptions: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: { order_id: '42' } }),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/api/payment', () => ({ paymentAPI: {} }))
vi.mock('@/stores/payment', () => ({ usePaymentStore: () => ({ pollOrderStatus: poll }) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isAuthenticated: true, refreshUser }) }))
vi.mock('@/stores/subscriptions', () => ({
  useSubscriptionStore: () => ({ fetchActiveSubscriptions: refreshSubscriptions }),
}))

enableAutoUnmount(afterEach)

describe('Jiufeng payment fulfillment', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    poll.mockReset()
    refreshUser.mockReset().mockResolvedValue({})
    refreshSubscriptions.mockReset().mockResolvedValue([])
  })

  afterEach(() => { vi.useRealTimers() })

  it.each(['balance', 'subscription'])('refreshes %s only once after fulfillment', async (type) => {
    for (const status of ['PAID', 'RECHARGING', 'COMPLETED']) {
      poll.mockResolvedValueOnce({ id: 42, order_type: type, status })
    }
    mount(PaymentResultView, { global: { stubs: { OrderStatusBadge: true } } })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(2000)
    expect(refreshUser).not.toHaveBeenCalled()
    expect(refreshSubscriptions).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(6000)
    expect(poll).toHaveBeenCalledTimes(3)
    expect(refreshUser).toHaveBeenCalledTimes(type === 'balance' ? 1 : 0)
    expect(refreshSubscriptions).toHaveBeenCalledTimes(type === 'subscription' ? 1 : 0)
    if (type === 'subscription') expect(refreshSubscriptions).toHaveBeenCalledWith(true)
  })

  it('ignores a result received after leaving the page', async () => {
    poll.mockResolvedValueOnce({ id: 42, order_type: 'balance', status: 'COMPLETED' })
    const wrapper = mount(PaymentResultView)
    wrapper.unmount()
    await flushPromises()
    expect(poll).toHaveBeenCalledWith(42)
    expect(refreshUser).not.toHaveBeenCalled()
  })
})
