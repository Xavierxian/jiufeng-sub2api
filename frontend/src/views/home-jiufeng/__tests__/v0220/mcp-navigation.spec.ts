import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import router from '@/router'
import Sidebar from '../../JFAppSidebar.vue'
import { installJiufengMcpRoutes } from '../../mcpRoutes'

const state = vi.hoisted(() => ({
  auth: { checkAuth: vi.fn(), isAuthenticated: true, isAdmin: false, isSimpleMode: false },
  app: {
    siteName: 'Jiufeng', backendModeEnabled: false, publicSettingsLoaded: true,
    cachedPublicSettings: { mcp_enabled: true } as Record<string, unknown>,
    sidebarScrollTop: 0, mobileOpen: true, setMobileOpen: vi.fn(), fetchPublicSettings: vi.fn(),
  },
  admin: { customMenuItems: [], fetch: vi.fn(), opsMonitoringEnabled: true },
}))
const auth = reactive(state.auth)
const app = reactive(state.app)
vi.mock('vue-router', async (original) => {
  const actual = await original<typeof import('vue-router')>()
  return { ...actual, createWebHistory: actual.createMemoryHistory }
})
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => app }))
vi.mock('@/stores/adminSettings', () => ({ useAdminSettingsStore: () => state.admin }))
vi.mock('@/stores/adminCompliance', () => ({ useAdminComplianceStore: () => ({ initialized: true }) }))
vi.mock('@/stores', () => ({
  useAuthStore: () => auth, useAppStore: () => app,
  useAdminSettingsStore: () => state.admin,
  useOnboardingStore: () => ({ isCurrentStep: () => false }),
}))
vi.mock('@/composables/useNavigationLoading', () => ({
  useNavigationLoadingState: () => ({ startNavigation: vi.fn(), endNavigation: vi.fn() }),
}))
vi.mock('@/composables/useRoutePrefetch', () => ({ useRoutePrefetch: () => ({ triggerPrefetch: vi.fn() }) }))
vi.mock('@/composables/useBatchImageAccess', () => ({
  useBatchImageAccess: () => ({ canUseBatchImage: { value: false }, refreshBatchImageAccess: vi.fn() }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...await original<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, locale: { value: 'zh-CN' } }),
}))
vi.mock('../../JFPublicHeader.vue', () => ({ default: { template: '<header />' } }))
vi.mock('../../JFLoginView.vue', () => ({ default: { template: '<p>Login</p>' } }))
vi.mock('../../user/DashboardView.vue', () => ({ default: { template: '<p>Dashboard</p>' } }))
vi.mock('../../admin/GroupsView.vue', () => ({ default: { template: '<p>Groups</p>' } }))
vi.mock('../../user/MCPView.vue', () => ({ default: { template: '<p data-test="connections">Connections</p>' } }))
vi.mock('../../auth/MCPOAuthAuthorizeView.vue', () => ({ default: { template: '<p data-test="consent">Consent</p>' } }))

const authorizationURL = '/oauth/mcp/authorize?' + new URLSearchParams({
  response_type: 'code', client_id: 'desktop', redirect_uri: 'http://127.0.0.1:54321/callback',
  resource: 'https://api.example.com/api/v1/mcp', state: 'a+b&x=1',
  code_challenge: 'a'.repeat(43), code_challenge_method: 'S256',
}).toString()
enableAutoUnmount(afterEach)
beforeEach(async () => {
  vi.clearAllMocks()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.assign(auth, { isAuthenticated: true, isAdmin: false, isSimpleMode: false })
  Object.assign(app, { sidebarScrollTop: 0, mobileOpen: true, backendModeEnabled: false, publicSettingsLoaded: true, cachedPublicSettings: { mcp_enabled: true } })
  await router.replace('/dashboard')
  for (const name of ['MCP', 'MCPOAuthAuthorize']) if (router.hasRoute(name)) router.removeRoute(name)
})

describe('Jiufeng MCP routes through the unchanged shared router', () => {
  it.each(['/settings/mcp', '/settings/mcp/', authorizationURL])('opens a direct link before rendering 404: %s', async (url) => {
    expect(router.hasRoute('MCP')).toBe(false)
    await router.push(url)
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()
    expect(router.currentRoute.value.name).toBe(url.startsWith('/settings') ? 'MCP' : 'MCPOAuthAuthorize')
    // Vue Router normalizes percent encoding when following a guard redirect;
    // all decoded values (especially OAuth state and redirect_uri) must survive.
    const expected = router.resolve(url)
    expect(router.currentRoute.value.path).toBe(expected.path)
    expect(router.currentRoute.value.query).toEqual(expected.query)
    expect(router.currentRoute.value.hash).toBe(expected.hash)
    expect(wrapper.find('.jf-not-found').exists()).toBe(false)
    expect(wrapper.find('[data-test]').exists()).toBe(true)
    expect(router.currentRoute.value.meta.titleKey).toBe(url.startsWith('/settings') ? 'mcp.title' : 'mcp.consentTitle')
    expect(document.title).toBe(url.startsWith('/settings') ? 'MCP Connection - Jiufeng' : 'Authorize MCP Application - Jiufeng')
  })

  it('preserves the complete OAuth query across login and rematching', async () => {
    auth.isAuthenticated = false
    await router.push(authorizationURL)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe(authorizationURL)
    const destination = router.currentRoute.value.query.redirect as string
    auth.isAuthenticated = true
    await router.push(destination)
    expect(router.currentRoute.value.name).toBe('MCPOAuthAuthorize')
    expect(router.currentRoute.value.query.state).toBe('a+b&x=1')
  })

  it('handles navigation from an already-mounted 404 page and keeps unrelated URLs as 404', async () => {
    await router.push('/missing-page')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await flushPromises()
    expect(wrapper.find('.jf-not-found').exists()).toBe(true)
    await router.push('/settings/mcp')
    await flushPromises()
    expect(wrapper.find('[data-test="connections"]').exists()).toBe(true)
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/missing-page'))
    expect(wrapper.find('.jf-not-found').exists()).toBe(true)
    router.forward()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('MCP'))
    await router.push('/settings/mcp/not-a-route')
    await flushPromises()
    expect(wrapper.find('.jf-not-found').exists()).toBe(true)
  })

  it('retains the backend-only restriction for non-admin users', async () => {
    app.backendModeEnabled = true
    await router.push(authorizationURL)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.hasRoute('MCPOAuthAuthorize')).toBe(false)
  })

  it('registers idempotently and retains login requirements after registration', async () => {
    installJiufengMcpRoutes(router)
    installJiufengMcpRoutes(router)
    expect(router.getRoutes().filter(route => route.name === 'MCP')).toHaveLength(1)
    auth.isAuthenticated = false
    await router.push('/settings/mcp')
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe('/settings/mcp')
  })
})

describe('Jiufeng administrator navigation', () => {
  it('shows the site name without a version badge in the mobile drawer', () => {
    auth.isAdmin = true
    const wrapper = mount(Sidebar, { global: {
      plugins: [router],
      stubs: { Icon: true, VersionBadge: { template: '<span>v0.2.33</span>' } },
    } })
    expect(wrapper.get('.jf-workspace-drawer__header').text()).toBe(app.siteName)
  })

  it('names single links after their actual destinations in the desktop menu and drawer', async () => {
    Object.assign(auth, { isAdmin: true, isSimpleMode: true })
    app.cachedPublicSettings = { risk_control_enabled: false }
    state.admin.opsMonitoringEnabled = false
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined)
    try {
      const wrapper = mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
      for (const selector of ['.jf-workspace-chip', '.jf-workspace-drawer__group-head']) {
        const buttons = wrapper.findAll(selector)
        const labels = buttons.map(button => button.text())
        expect(labels).not.toContain('nav.ops')
        expect(labels).not.toContain('nav.riskControl')
        for (const [label, path] of [['nav.usage', '/admin/usage'], ['nav.proxies', '/admin/proxies']]) {
          expect(labels).toContain(label)
          await buttons[labels.indexOf(label)].trigger('click')
          expect(push).toHaveBeenLastCalledWith(path)
        }
      }
    } finally {
      push.mockRestore()
      state.admin.opsMonitoringEnabled = true
    }
  })

  it('toggles the active horizontal menu without navigating and dismisses it on Escape and outside clicks', async () => {
    auth.isAdmin = true
    await router.push('/admin/groups')
    const wrapper = mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
    const button = wrapper.get('button[aria-controls="jf-popover-users"]')
    expect(button.classes()).toContain('jf-workspace-chip--active')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('false')
    await button.trigger('click')
    await button.trigger('keydown', { key: 'Escape' })
    expect(button.attributes('aria-expanded')).toBe('false')
    await button.trigger('click')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(router.currentRoute.value.path).toBe('/admin/groups')
    expect(app.setMobileOpen).not.toHaveBeenCalled()
  })

  it('collapses active drawer groups independently and restores scroll on reopen and remount', async () => {
    auth.isAdmin = true
    await router.push('/admin/groups')
    const mountSidebar = () => mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
    const wrapper = mountSidebar()
    const group = wrapper.get('button[aria-controls="jf-drawer-users"]')
    const nav = '.jf-workspace-drawer__body'
    await group.trigger('click')
    expect(group.attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('#jf-drawer-users').attributes('style')).toContain('display: none')
    expect(wrapper.get('button[aria-controls="jf-drawer-system"]').attributes('aria-expanded')).toBe('true')
    expect(app.setMobileOpen).not.toHaveBeenCalled()
    await group.trigger('click')
    expect(group.attributes('aria-expanded')).toBe('true')
    wrapper.get(nav).element.scrollTop = 127
    app.mobileOpen = false
    await flushPromises()
    expect(app.sidebarScrollTop).toBe(127)
    app.mobileOpen = true
    await flushPromises()
    expect(wrapper.get(nav).element.scrollTop).toBe(127)
    wrapper.get(nav).element.scrollTop = 240
    wrapper.unmount()
    expect(mountSidebar().get(nav).element.scrollTop).toBe(240)
  })

  it('labels the simple-mode group shortcut and opens the real groups route', async () => {
    Object.assign(auth, { isAdmin: true, isSimpleMode: true })
    const wrapper = mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
    const shortcut = wrapper.findAll('.jf-workspace-chip').find(button => button.text() === 'nav.groups')
    expect(shortcut).toBeDefined()
    await shortcut!.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/admin/groups'))
    expect(shortcut!.classes()).toContain('jf-workspace-chip--active')
  })
})

describe('Jiufeng channel navigation', () => {
  it.each([true, false])('respects both channel flags in simple mode (admin=%s)', async (isAdmin) => {
    Object.assign(auth, { isAdmin, isSimpleMode: true })
    app.cachedPublicSettings = { available_channels_enabled: true, channel_monitor_enabled: true }
    const wrapper = mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
    const links = (path: string) => wrapper.findAll('a[href="' + path + '"]')
    expect(links('/available-channels')).toHaveLength(2)
    expect(links('/monitor')).toHaveLength(2)
    expect(links('/admin/channels/monitor')).toHaveLength(isAdmin ? 2 : 0)
    expect(links('/admin/channels/pricing')).toHaveLength(0)
    app.cachedPublicSettings = { available_channels_enabled: false, channel_monitor_enabled: true }
    await flushPromises()
    expect(links('/available-channels')).toHaveLength(0)
    expect(links('/monitor')).toHaveLength(2)
    app.cachedPublicSettings = { available_channels_enabled: true, channel_monitor_enabled: false }
    await flushPromises()
    expect(links('/monitor')).toHaveLength(0)
    expect(links('/admin/channels/monitor')).toHaveLength(0)
    if (isAdmin) {
      const entry = wrapper.findAll('.jf-workspace-chip').find(button => button.text() === 'nav.availableChannels')
      expect(entry).toBeDefined()
      const push = vi.spyOn(router, 'push').mockResolvedValueOnce(undefined)
      try {
        await entry!.trigger('click')
        expect(push).toHaveBeenCalledWith('/available-channels')
      } finally {
        push.mockRestore()
      }
    } else {
      expect(links('/available-channels')).toHaveLength(2)
    }
  })
})

describe('MCP menu feature flag', () => {
  it.each([[false, false], [false, true], [true, false], [true, true]])(
    'reacts to the flag for admin=%s simple=%s in desktop and mobile navigation', async (admin, simple) => {
      Object.assign(auth, { isAdmin: admin, isSimpleMode: simple })
      // Open this group so desktop subnavigation is rendered too.
      installJiufengMcpRoutes(router)
      await router.push('/settings/mcp')
      const wrapper = mount(Sidebar, { global: { plugins: [router], stubs: { Icon: true } } })
      await flushPromises()
      expect(wrapper.findAll('a[href="/settings/mcp"]').length).toBeGreaterThanOrEqual(2)
      app.cachedPublicSettings = { mcp_enabled: false }
      await flushPromises()
      expect(wrapper.find('a[href="/settings/mcp"]').exists()).toBe(false)
      app.cachedPublicSettings = {}
      await flushPromises()
      expect(wrapper.find('a[href="/settings/mcp"]').exists()).toBe(false)
    },
  )
})
