import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'

import JFHomeView from '../JFHomeView.vue'
import { syncJiufengTheme } from '../theme'

const { appStore, authStore } = vi.hoisted(() => ({
  appStore: {
    cachedPublicSettings: {} as Record<string, unknown>,
    siteName: 'Fallback site',
    siteLogo: '',
    docUrl: '',
    publicSettingsLoaded: true,
    backendModeEnabled: false,
    fetchPublicSettings: vi.fn(),
  },
  authStore: {
    isAuthenticated: false,
    isAdmin: false,
    checkAuth: vi.fn(),
  },
}))

vi.mock('@/stores', () => ({
  useAppStore: () => appStore,
  useAuthStore: () => authStore,
}))

vi.mock('@/utils/featureFlags', () => ({
  FeatureFlags: { modelPlaza: { key: 'model_plaza_enabled' } },
  isFeatureFlagEnabled: () => false,
}))

vi.mock('vue-i18n', async () => {
  const actual = await vi.importActual<typeof import('vue-i18n')>('vue-i18n')
  return {
    ...actual,
    useI18n: () => ({
      locale: { value: 'en' },
      t: (key: string) => key,
    }),
  }
})

const mountHome = (settings: Record<string, unknown> = {}) => {
  appStore.cachedPublicSettings = {
    site_name: 'Jiufeng Test',
    site_subtitle: 'Test subtitle',
    ...settings,
  }

  return mount(JFHomeView, {
    global: {
      stubs: {
        RouterLink: RouterLinkStub,
        LocaleSwitcher: { template: '<div data-testid="locale-switcher" />' },
        Icon: { template: '<span data-testid="icon" />' },
        Transition: false,
      },
    },
  })
}

describe('Jiufeng compact home', () => {
  beforeEach(() => {
    authStore.isAuthenticated = false
    authStore.isAdmin = false
    authStore.checkAuth.mockClear()
    appStore.publicSettingsLoaded = true
    appStore.backendModeEnabled = false
    appStore.fetchPublicSettings.mockClear()
    localStorage.clear()
    sessionStorage.setItem('jiufeng_home_intro_seen', '1')
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
  })

  it('renders custom content before compact mode', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      home_content: '<section id="custom-home">Custom home</section>',
    })

    expect(wrapper.get('#custom-home').text()).toBe('Custom home')
    expect(wrapper.find('[data-testid="compact-home"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('treats whitespace content as empty and renders compact mode', () => {
    const wrapper = mountHome({ compact_home_enabled: true, home_content: ' \n\t ' })

    expect(wrapper.get('[data-testid="compact-home"]').text()).toContain('Jiufeng Test')
    expect(wrapper.get('[data-testid="compact-home"]').text()).toContain('Test subtitle')
    wrapper.unmount()
  })

  it('keeps the Jiufeng brand home when compact mode is disabled', () => {
    const wrapper = mountHome({ compact_home_enabled: false })

    expect(wrapper.find('[data-testid="compact-home"]').exists()).toBe(false)
    expect(wrapper.find('.sx-home').exists()).toBe(true)
    wrapper.unmount()
  })

  it('switches the branded home and persists the same theme as the rest of Jiufeng', async () => {
    document.documentElement.classList.remove('dark')
    syncJiufengTheme()
    const wrapper = mountHome({ compact_home_enabled: false })
    const toggle = wrapper.get('.sx-actions .sx-theme-toggle')
    expect(toggle.attributes('aria-label')).toBe('home.switchToDark')
    await toggle.trigger('click')
    expect(wrapper.get('.sx-home').classes()).toContain('is-dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(toggle.attributes('aria-label')).toBe('home.switchToLight')
    await toggle.trigger('click')
    expect(wrapper.get('.sx-home').classes()).not.toContain('is-dark')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
    wrapper.unmount()
  })

  it.each([
    { enabled: true, loaded: true, backend: false, signedIn: false, visible: true },
    { enabled: false, loaded: true, backend: false, signedIn: false, visible: false },
    { enabled: true, loaded: false, backend: false, signedIn: false, visible: false },
    { enabled: true, loaded: true, backend: true, signedIn: false, visible: false },
    { enabled: true, loaded: true, backend: false, signedIn: true, visible: false },
  ])('gates the branded home registration link ($enabled, $loaded, $backend, $signedIn)', ({
    enabled, loaded, backend, signedIn, visible,
  }) => {
    appStore.publicSettingsLoaded = loaded
    appStore.backendModeEnabled = backend
    authStore.isAuthenticated = signedIn
    const wrapper = mountHome({ registration_enabled: enabled })
    const links = wrapper.get('.sx-actions').findAllComponents(RouterLinkStub).map(link => link.props('to'))
    expect(links.includes('/register')).toBe(visible)
    expect(links).toContain(signedIn ? '/dashboard' : '/login')
    wrapper.unmount()
  })

  it('routes authenticated administrators to the admin dashboard', () => {
    authStore.isAuthenticated = true
    authStore.isAdmin = true
    const wrapper = mountHome({ compact_home_enabled: true })
    const destinations = wrapper
      .get('[data-testid="compact-home"]')
      .findAllComponents(RouterLinkStub)
      .map((link) => link.props('to'))

    expect(destinations).toContain('/admin/dashboard')
    expect(authStore.checkAuth).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('lets keyboard users select benefit demonstrations', async () => {
    const wrapper = mountHome()
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs[0]!.attributes('aria-selected')).toBe('true')
    await tabs[0]!.trigger('keydown', { key: 'ArrowDown' })
    expect(tabs[1]!.attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[role="tabpanel"]').attributes('aria-labelledby')).toBe('sx-benefit-02')
    await tabs[1]!.trigger('keydown', { key: 'End' })
    expect(tabs[5]!.attributes('tabindex')).toBe('0')
    await tabs[5]!.trigger('keydown', { key: 'Home' })
    expect(tabs[0]!.attributes('tabindex')).toBe('0')
    wrapper.unmount()
  })

  it('closes mobile navigation after choosing a section', async () => {
    const wrapper = mountHome()
    const toggle = wrapper.get('.sx-menu-toggle')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await wrapper.get('#sx-home-nav a[href="#models"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })
})
