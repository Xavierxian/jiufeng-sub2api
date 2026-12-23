import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import router from '@/router'

const state = vi.hoisted(() => ({
  auth: {
    checkAuth: vi.fn(), isAuthenticated: true, isAdmin: true,
    isSimpleMode: true, hasPendingAuthSession: false,
  },
  app: {
    siteName: 'Jiufeng', backendModeEnabled: false, publicSettingsLoaded: true,
    cachedPublicSettings: {} as Record<string, unknown> | null,
    fetchPublicSettings: vi.fn(), showError: vi.fn(),
  },
  getSubscriptions: vi.fn(),
}))
const auth = reactive(state.auth)
const app = reactive(state.app)

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return { ...actual, createWebHistory: actual.createMemoryHistory }
})
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/app', () => ({ useAppStore: () => app }))
vi.mock('@/stores/adminSettings', () => ({ useAdminSettingsStore: () => ({ customMenuItems: [] }) }))
vi.mock('@/stores/adminCompliance', () => ({ useAdminComplianceStore: () => ({ initialized: true }) }))
vi.mock('@/composables/useNavigationLoading', () => ({
  useNavigationLoadingState: () => ({ startNavigation: vi.fn(), endNavigation: vi.fn() }),
}))
vi.mock('@/composables/useRoutePrefetch', () => ({
  useRoutePrefetch: () => ({ triggerPrefetch: vi.fn() }),
}))
vi.mock('vue-i18n', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('../admin/GroupsView.vue', () => ({ __esModule: true, default: { template: '<p data-test="groups">Groups</p>' } }))
vi.mock('../admin/DashboardOverview.vue', () => ({ __esModule: true, default: { template: '<p data-test="overview">Overview</p>' } }))
vi.mock('../user/DashboardView.vue', () => ({ __esModule: true, default: { template: '<p>User dashboard</p>' } }))
vi.mock('../JFLoginView.vue', () => ({ __esModule: true, default: { template: '<p>Login</p>' } }))
vi.mock('@/api/subscriptions', () => ({ default: { getMySubscriptions: state.getSubscriptions } }))

enableAutoUnmount(afterEach)

beforeEach(async () => {
  vi.clearAllMocks()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.assign(auth, { isAuthenticated: true, isAdmin: true, isSimpleMode: true })
  Object.assign(app, { publicSettingsLoaded: true, cachedPublicSettings: {}, backendModeEnabled: false })
  state.getSubscriptions.mockResolvedValue([])
  state.app.fetchPublicSettings.mockReset().mockResolvedValue(undefined)
  await router.replace('/admin/dashboard')
})

describe('Jiufeng group navigation', () => {
  it.each([true, false])('opens the group route directly and supports back/forward (simple=%s)', async (simple) => {
    auth.isSimpleMode = simple
    await router.push('/admin/groups')
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    expect(router.currentRoute.value.fullPath).toBe('/admin/groups')
    expect(router.currentRoute.value.name).toBe('AdminGroups')
    expect(router.currentRoute.value.redirectedFrom).toBeUndefined()
    expect(router.currentRoute.value.meta.titleKey).toBe('admin.groups.title')
    expect(wrapper.find('[data-test="groups"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="overview"]').exists()).toBe(false)

    await router.push('/admin/dashboard')
    await vi.waitFor(() => expect(wrapper.find('[data-test="overview"]').exists()).toBe(true))
    router.back()
    await vi.waitFor(() => expect(wrapper.find('[data-test="groups"]').exists()).toBe(true))
    expect(router.currentRoute.value.fullPath).toBe('/admin/groups')
    router.forward()
    await vi.waitFor(() => expect(wrapper.find('[data-test="overview"]').exists()).toBe(true))
  })

  it.each(['/dashboard', '/admin/dashboard'])('canonicalizes old bookmarks from %s', async (from) => {
    await router.push(from)
    const wrapper = mount(RouterView, { global: { plugins: [router] } })
    await router.push('/admin/dashboard?view=groups&filter=active#list')
    expect(router.currentRoute.value.fullPath).toBe('/admin/groups?filter=active#list')
    expect(wrapper.find('[data-test="groups"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="overview"]').exists()).toBe(false)
  })

  it.each([false, true])('blocks both group URLs for non-admins (authenticated=%s)', async (authenticated) => {
    auth.isAuthenticated = authenticated
    auth.isAdmin = false
    for (const url of ['/admin/groups', '/admin/dashboard?view=groups']) {
      await router.push(url)
      expect(router.currentRoute.value.path).toBe(authenticated ? '/dashboard' : '/login')
      if (!authenticated) expect(router.currentRoute.value.query.redirect).toBe(url)
    }
  })
})

describe('Jiufeng subscription entry guard', () => {
  it.each([false, true])('redirects before mounting when subscriptions are disabled (admin=%s)', async (isAdmin) => {
    auth.isSimpleMode = false
    auth.isAdmin = isAdmin
    app.cachedPublicSettings = { subscription_enabled: false }
    await router.push('/subscriptions')
    expect(router.currentRoute.value.path).toBe(isAdmin ? '/admin/dashboard' : '/dashboard')
    expect(state.getSubscriptions).not.toHaveBeenCalled()
  })

  it('waits for settings before deciding access', async () => {
    auth.isSimpleMode = false
    app.publicSettingsLoaded = false
    app.cachedPublicSettings = null
    let resolveSettings!: () => void
    state.app.fetchPublicSettings.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveSettings = () => {
        app.publicSettingsLoaded = true
        app.cachedPublicSettings = { subscription_enabled: false }
        resolve()
      }
    }))
    const navigation = router.push('/subscriptions')
    await vi.waitFor(() => expect(state.app.fetchPublicSettings).toHaveBeenCalledOnce())
    expect(router.currentRoute.value.path).toBe('/admin/dashboard')
    resolveSettings()
    await navigation
    expect(router.currentRoute.value.path).toBe('/admin/dashboard')
  })

  it.each([{}, { subscription_enabled: true }])('allows opt-out settings %j', async (settings) => {
    auth.isSimpleMode = false
    app.cachedPublicSettings = settings
    await router.push('/subscriptions')
    expect(router.currentRoute.value.path).toBe('/subscriptions')
  })

  it('does not treat a settings outage as an explicit disable', async () => {
    auth.isSimpleMode = false
    app.publicSettingsLoaded = false
    app.cachedPublicSettings = null
    state.app.fetchPublicSettings.mockRejectedValue(new Error('Temporary outage'))
    await router.push('/subscriptions')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/subscriptions')
  })
})
