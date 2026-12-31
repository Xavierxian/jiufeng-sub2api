import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import Header from '../JFAppHeader.vue'

const { app, auth, performUpdate, getRollbackVersions } = vi.hoisted(() => ({
  app: {
    currentVersion: '0.2.31', latestVersion: '0.2.32', hasUpdate: true, buildType: 'release',
    siteLogo: '', publicSettingsLoaded: true, mobileOpen: false,
    siteName: 'Jiufeng', docUrl: '', cachedPublicSettings: {}, fetchVersion: vi.fn(), clearVersionCache: vi.fn(), setMobileOpen: vi.fn(),
  },
  auth: { isAdmin: true, isSimpleMode: false },
  performUpdate: vi.fn(async () => ({ need_restart: true })),
  getRollbackVersions: vi.fn(async () => ({ versions: [] })),
}))
vi.mock('@/stores', () => ({ useAuthStore: () => auth, useAppStore: () => app }))
vi.mock('@/stores/app', () => ({ useAppStore: () => app }))
vi.mock('@/api/admin/system', () => ({
  default: {}, performUpdate, getRollbackVersions, restartService: vi.fn(), rollback: vi.fn(),
}))
vi.mock('@/composables/useClipboard', () => ({ useClipboard: () => ({ copied: false, copyToClipboard: vi.fn() }) }))
vi.mock('vue-router', async original => ({
  ...await original<typeof import('vue-router')>(), useRouter: () => ({}),
}))
vi.mock('vue-i18n', async original => ({
  ...await original<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, locale: { value: 'zh' } }),
}))

enableAutoUnmount(afterEach)

function mountHeader() {
  return mount(Header, { global: { stubs: {
    RouterLink: RouterLinkStub, Icon: true, AnnouncementBell: true,
    LocaleSwitcher: true, SubscriptionProgressMini: true,
  } } })
}

describe('Jiufeng version management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.isAdmin = true
    auth.isSimpleMode = false
    app.siteLogo = ''
    app.hasUpdate = true
  })

  it.each([
    { admin: true, hidden: '/admin/users', kept: '/admin/accounts' },
    { admin: false, hidden: '/usage', kept: '/keys' },
  ])('filters wide header shortcuts in simple mode (admin=$admin)', ({ admin, hidden, kept }) => {
    auth.isAdmin = admin
    const shortcuts = () => mountHeader().get('.jf-cloud-header__center')
      .findAllComponents(RouterLinkStub).map(link => link.props('to'))
    expect(shortcuts()).toContain(hidden)
    auth.isSimpleMode = true
    const simple = shortcuts()
    expect(simple).not.toContain(hidden)
    expect(simple).toContain(kept)
  })

  it.each([
    ['//untrusted.example/logo.png', '/logo.png'],
    ['data:text/plain,not-an-image', '/logo.png'],
    ['/custom/brand.png', '/custom/brand.png'],
    ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
    ['https://cdn.example/logo.svg', 'https://cdn.example/logo.svg'],
  ])('filters configured header logos (%s)', (logo, expected) => {
    app.siteLogo = logo
    expect(mountHeader().get('.jf-cloud-brand img').attributes('src')).toBe(expected)
  })

  it('keeps the admin version badge in the desktop header only', () => {
    const header = mountHeader()
    const version = header.get('.jf-cloud-version')
    expect(version.classes()).toEqual(expect.arrayContaining(['hidden', 'lg:block']))
    expect(version.get('.jf-cloud-version__badge > button').text()).toContain(`v${app.currentVersion}`)
    expect(header.get('.jf-cloud-menu-toggle').text()).toBe('')
  })

  it.each([true, false])('opens the mobile drawer from the header (admin=%s)', async admin => {
    auth.isAdmin = admin
    await mountHeader().get('.jf-cloud-menu-toggle').trigger('click')
    expect(app.setMobileOpen).toHaveBeenCalledWith(true)
  })

  it('offers a separate restart step after an update', async () => {
    const wrapper = mountHeader()
    await wrapper.get('.jf-cloud-version__badge > button').trigger('click')
    expect(performUpdate).not.toHaveBeenCalled()
    await wrapper.findAll('button').find(b => b.text().includes('version.updateNow'))!.trigger('click')
    await flushPromises()
    expect(performUpdate).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('version.restartNow')
  })

  it('loads rollback options only when the administrator opens them', async () => {
    app.hasUpdate = false
    const wrapper = mountHeader()
    await wrapper.get('.jf-cloud-version__badge > button').trigger('click')
    expect(getRollbackVersions).not.toHaveBeenCalled()
    await wrapper.findAll('button').find(b => b.text().includes('version.rollback'))!.trigger('click')
    await flushPromises()
    expect(getRollbackVersions).toHaveBeenCalledOnce()
  })

  it('does not expose version management to regular users', () => {
    auth.isAdmin = false
    expect(mountHeader().find('.jf-cloud-version').exists()).toBe(false)
    expect(app.fetchVersion).not.toHaveBeenCalled()
  })
})
