import { afterEach, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, shallowMount } from '@vue/test-utils'
import { read, utils } from 'xlsx'
import { saveAs } from 'file-saver'
import UsageView from '../admin/UsageView.vue'
import AdminAffiliateRecordsTable from '../admin/affiliates/AdminAffiliateRecordsTable.vue'

vi.mock('vue-i18n', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('vue-router', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-router')>(),
  useRoute: () => ({ query: {} }),
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({ showSuccess: vi.fn(), showError: vi.fn() }) }))
vi.mock('@/api/admin', () => ({
  adminAPI: {
    usage: { list: async () => ({ items: [], total: 0 }), getStats: async () => ({}) },
    dashboard: { getModelStats: async () => ({ models: [] }), getSnapshotV2: async () => ({}) },
  },
}))
vi.mock('@/api/admin/usage', () => ({
  adminUsageAPI: {
    list: async () => ({
      items: [
        { cache_read_cost: 0.00000012, cache_creation_cost: 0.12345678, total_cost: 1 },
        { cache_read_cost: null, total_cost: 0 },
      ],
      total: 2,
    }),
  },
}))
vi.mock('file-saver', () => ({ saveAs: vi.fn() }))
vi.mock('@/api/admin/affiliates', () => ({
  affiliatesAPI: {
    listRebateRecords: async () => ({
      items: [{ order_amount: null }, { order_amount: 0 }, { order_amount: 12.5 }],
      total: 3,
    }),
  },
}))

enableAutoUnmount(afterEach)
const AppLayout = { template: '<main><slot /></main>' }

it('shows four usage summary cards and keeps the token trend chart', async () => {
  const wrapper = shallowMount(UsageView, {
    global: { stubs: { AppLayout, UsageStatsCards: false } },
  })
  await flushPromises()

  const summary = wrapper.getComponent({ name: 'UsageStatsCards' })
  expect(summary.findAll('.card').map(card => card.get('p').text())).toEqual([
    'usage.totalRequests', 'usage.totalTokens', 'usage.totalCost', 'usage.avgDuration',
  ])
  expect(wrapper.findComponent({ name: 'TokenUsageTrend' }).exists()).toBe(true)
})

it('keeps both Excel cache costs numeric at full precision and defaults missing costs to zero', async () => {
  const wrapper = shallowMount(UsageView, { global: { stubs: { AppLayout } } })
  wrapper.getComponent({ name: 'UsageFilters' }).vm.$emit('export')
  await vi.waitFor(() => expect(saveAs).toHaveBeenCalledOnce())
  const blob = vi.mocked(saveAs).mock.calls[0][0] as Blob
  const reader = new FileReader()
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
  const sheet = read(buffer, { type: 'array' }).Sheets.Usage
  const [headers, ...rows] = utils.sheet_to_json<unknown[]>(sheet, { header: 1 })
  const columns = ['admin.usage.cacheReadCost', 'admin.usage.cacheCreationCost'].map(key => headers.indexOf(key))
  expect(rows.map(row => columns.map(index => row[index]))).toEqual([[0.00000012, 0.12345678], [0, 0]])
})

it('distinguishes rebates without an order amount from a real zero-dollar order', async () => {
  const wrapper = mount(AdminAffiliateRecordsTable, {
    props: { type: 'rebates' },
    global: { stubs: {
      AppLayout,
      TablePageLayout: { template: '<div><slot name="table" /></div>' },
      DataTable: {
        props: ['data'],
        template: '<div><p v-for="(row, i) in data" :key="i"><slot name="cell-order_amount" :row="row" /></p></div>',
      },
      BaseDialog: true,
      AffiliateOfflineWithdrawDialog: true,
    } },
  })
  await flushPromises()
  expect(wrapper.findAll('p').map(cell => cell.text())).toEqual(['-', '$0.00', '$12.50'])
})
