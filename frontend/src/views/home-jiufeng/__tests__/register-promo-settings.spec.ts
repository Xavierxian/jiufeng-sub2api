import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RegisterView from '@/views/home-jiufeng/JFRegisterView.vue'

const {
  getPublicSettingsMock,
  registerMock,
  showErrorMock,
  pushMock,
  verifyActionMock,
  appStoreMock
} = vi.hoisted(() => ({
  getPublicSettingsMock: vi.fn(),
  registerMock: vi.fn(),
  showErrorMock: vi.fn(),
  pushMock: vi.fn(),
  verifyActionMock: vi.fn(),
  appStoreMock: {
    cachedPublicSettings: null as { promo_code_enabled?: boolean } | null,
    showError: (...args: unknown[]) => showErrorMock(...args),
    showSuccess: vi.fn(),
    showWarning: vi.fn()
  }
}))

const publicSettings = {
  registration_enabled: true,
  email_verify_enabled: false,
  promo_code_enabled: false,
  invitation_code_enabled: false,
  affiliate_enabled: true,
  turnstile_enabled: true,
  turnstile_site_key: 'site-key',
  site_name: 'Sub2API',
  registration_email_suffix_whitelist: [],
  linuxdo_oauth_enabled: false,
  wechat_oauth_enabled: false,
  oidc_oauth_enabled: false,
  github_oauth_enabled: false,
  google_oauth_enabled: false
}

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
  useRoute: () => ({ query: {} })
}))

vi.mock('vue-i18n', () => ({
  createI18n: () => ({
    global: {
      t: (key: string) => key
    }
  }),
  useI18n: () => ({
    t: (key: string, params?: { siteName: string }) => {
      if (key === 'auth.accountCreatedSuccess') return 'Welcome to ' + params?.siteName
      return key === 'auth.emailDomainRegistrationLimit'
        ? '该邮箱域名无法注册新账户。请使用主流邮箱注册；如需使用企业邮箱，请联系客服添加域名白名单。'
        : key
    },
    locale: { value: 'en' }
  })
}))

vi.mock('@/stores', () => ({
  useAuthStore: () => ({ register: (...args: unknown[]) => registerMock(...args) }),
  useAppStore: () => appStoreMock
}))

vi.mock('@/api/auth', async () => {
  const actual = await vi.importActual<typeof import('@/api/auth')>('@/api/auth')
  return {
    ...actual,
    getPublicSettings: (...args: unknown[]) => getPublicSettingsMock(...args)
  }
})

function mountRegister() {
  return mount(RegisterView, {
    global: {
      stubs: {
        LocaleSwitcher: true, AuthLayout: { template: '<div><slot /><slot name="footer" /></div>' },
        Icon: true,
        TurnstileWidget: {
          template: '<div data-testid="turnstile-widget" />',
          methods: { verifyAction: verifyActionMock, reset: vi.fn() }
        },
        LoginAgreementPrompt: {
          props: ['visible'],
          emits: ['accept'],
          template: '<button v-if="visible" type="button" data-test="accept-agreement" @click="$emit(\'accept\')" />',
        },
        EmailOAuthButtons: true,
        LinuxDoOAuthSection: true,
        WechatOAuthSection: true,
        OidcOAuthSection: true,
        RouterLink: true,
        transition: false
      }
    }
  })
}

enableAutoUnmount(afterEach)

describe('Jiufeng registration settings', () => {
  beforeEach(() => {
    getPublicSettingsMock.mockReset()
    registerMock.mockReset()
    showErrorMock.mockReset()
    appStoreMock.showSuccess.mockClear()
    pushMock.mockReset()
    verifyActionMock.mockReset()
    appStoreMock.cachedPublicSettings = null
    sessionStorage.removeItem('register_data')
    localStorage.removeItem('sub2api_login_agreement_consent')
    verifyActionMock.mockResolvedValue({ token: 'ticket', randstr: 'randstr' })
    getPublicSettingsMock.mockResolvedValue(publicSettings)
    registerMock.mockResolvedValue({})
  })

  it.each([
    { enabled: false, documents: [{ id: 'terms', title: 'Configured terms' }] },
    { enabled: true, documents: [] },
    { enabled: true, documents: [{ id: 'terms', title: ' ' }] },
  ])('hides disabled or unconfigured agreements without blocking signup ($enabled, $documents)', async ({
    enabled, documents,
  }) => {
    getPublicSettingsMock.mockResolvedValue({
      ...publicSettings,
      turnstile_enabled: false,
      login_agreement_enabled: enabled,
      login_agreement_documents: documents,
    })
    const wrapper = mountRegister()
    expect(wrapper.find('#register-agreement').exists()).toBe(false)
    await flushPromises()
    expect(wrapper.find('#register-agreement').exists()).toBe(false)
    expect(wrapper.find('[data-test="accept-agreement"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Terms of Service')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it.each(['checkbox', 'modal'])('requires consent for the configured %s agreement', async (mode) => {
    getPublicSettingsMock.mockResolvedValue({
      ...publicSettings,
      turnstile_enabled: false,
      login_agreement_enabled: true,
      login_agreement_mode: mode,
      login_agreement_documents: [{ id: 'terms', title: 'Configured terms', content_md: 'Terms' }],
    })
    const wrapper = mountRegister()
    await flushPromises()
    const checkbox = wrapper.get<HTMLInputElement>('#register-agreement')
    const submit = wrapper.get('button[type="submit"]')
    expect(wrapper.findAll('.jf-agreement-row button').map(button => button.text())).toEqual(['Configured terms'])
    expect(checkbox.element.checked).toBe(false)
    expect(submit.attributes('disabled')).toBeDefined()
    if (mode === 'modal') {
      await wrapper.get('[data-test="accept-agreement"]').trigger('click')
    } else {
      expect(wrapper.find('[data-test="accept-agreement"]').exists()).toBe(false)
      await checkbox.setValue(true)
    }
    expect(checkbox.element.checked).toBe(true)
    expect(submit.attributes('disabled')).toBeUndefined()
    await checkbox.setValue(false)
    expect(submit.attributes('disabled')).toBeDefined()
  })

  it('does not flash the promo-code field before disabled settings finish loading', async () => {
    let resolveSettings!: (settings: typeof publicSettings) => void
    getPublicSettingsMock.mockReturnValueOnce(
      new Promise<typeof publicSettings>((resolve) => {
        resolveSettings = resolve
      })
    )

    const wrapper = mountRegister()

    expect(wrapper.find('#register-promo-code').exists()).toBe(false)

    resolveSettings(publicSettings)
    await flushPromises()

    expect(wrapper.find('#register-promo-code').exists()).toBe(false)
  })

  it('uses injected public settings to show an enabled promo-code field on first render', () => {
    appStoreMock.cachedPublicSettings = { promo_code_enabled: true }
    getPublicSettingsMock.mockReturnValueOnce(new Promise(() => {}))

    const wrapper = mountRegister()

    expect(wrapper.find('#register-promo-code').exists()).toBe(true)
  })

  it.each([
    ['  Custom Site  ', 'Custom Site'],
    ['', 'Jiufeng'],
  ])('uses the configured site name in the registration confirmation (%s)', async (siteName, expected) => {
    getPublicSettingsMock.mockResolvedValue({ ...publicSettings, turnstile_enabled: false, site_name: siteName })
    const wrapper = mountRegister()
    await flushPromises()
    await wrapper.get('#register-email').setValue('new@example.com')
    await wrapper.get('#register-password').setValue('test-password-123')
    await wrapper.get('#register-confirm-password').setValue('test-password-123')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(appStoreMock.showSuccess).toHaveBeenCalledWith('Welcome to ' + expected)
    expect(pushMock).toHaveBeenCalledWith('/dashboard')
  })

  it('uses the dedicated blacklist message when registration is rejected', async () => {
    getPublicSettingsMock.mockResolvedValue({ ...publicSettings, turnstile_enabled: false })
    registerMock.mockRejectedValue({ reason: 'EMAIL_BLOCKED', message: 'raw error' })
    const wrapper = mountRegister()
    await flushPromises()
    await wrapper.get('#register-email').setValue('blocked@example.com')
    await wrapper.get('#register-password').setValue('test-password-123')
    await wrapper.get('#register-confirm-password').setValue('test-password-123')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(registerMock).toHaveBeenCalled()
    expect(showErrorMock).toHaveBeenCalledWith('auth.errors.EMAIL_BLOCKED')
  })

})
