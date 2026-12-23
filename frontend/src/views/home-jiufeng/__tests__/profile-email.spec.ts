import { describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import Profile from '../JFProfileView.vue'

const { auth } = vi.hoisted(() => ({
  auth: { user: {} as Record<string, unknown>, refreshUser: vi.fn(async () => {}) },
}))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ fetchPublicSettings: async () => null }) }))
vi.mock('vue-i18n', async original => ({
  ...await original<typeof import('vue-i18n')>(), useI18n: () => ({ t: (key: string) => key }),
}))

describe('Jiufeng profile email display', () => {
  it.each([
    [{ email_bound: true }, true],
    [{ email_bound: false, auth_bindings: { email: true } }, false],
    [{ identity_bindings: { email: { provider_key: 'email' } } }, true],
    [{ auth_bindings: { email: { bound: false } } }, false],
    [{}, false],
  ])('respects email binding information %o', (binding, visible) => {
    const email = 'user@example.invalid'
    auth.user = { username: 'Profile', email, ...binding }
    const wrapper = shallowMount(Profile, {
      global: { stubs: { AppLayout: { template: '<main><slot /></main>' } } },
    })
    expect(wrapper.get('.profile-hero').text().includes(email)).toBe(visible)
    wrapper.unmount()
  })
})
