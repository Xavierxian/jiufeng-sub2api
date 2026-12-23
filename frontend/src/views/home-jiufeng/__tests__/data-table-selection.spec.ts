import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import JFDataTable from '../JFDataTable.vue'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))

const stubMatchMedia = (matches: boolean) => {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation(() => ({
    matches,
    media: '(min-width: 768px)',
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })))
}

const mountTable = (selectedKeys: number[] = [99]) => mount(JFDataTable, {
  props: {
    columns: [{ key: 'name', label: 'Name' }],
    data: [
      { id: 1, name: 'first' },
      { id: 2, name: 'second' },
    ],
    rowKey: 'id',
    selectable: true,
    selectedKeys,
  },
})

describe('Jiufeng data table selection', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    stubMatchMedia(true)
  })

  it('keeps both sort arrows alongside a custom billing rate header', async () => {
    const key = 'upstream_billing_rate'
    const wrapper = mount(JFDataTable, {
      props: {
        columns: [{ key, label: 'Rate', sortable: true }],
        data: [{ id: 1, upstream_billing_rate: 2 }],
        defaultSortKey: key,
        defaultSortOrder: 'asc',
        serverSideSort: true,
      },
      slots: { 'header-upstream_billing_rate': '<span>Billing rate</span>' },
    })
    await wrapper.vm.$nextTick()
    const header = wrapper.get('th')
    expect(header.text()).toContain('Billing rate')
    expect(header.findAll('svg')).toHaveLength(2)
    expect(header.attributes('aria-sort')).toBe('ascending')
    expect(header.findAll('svg')[0].classes()).toContain('text-primary-600')
    await header.trigger('click')
    expect(header.attributes('aria-sort')).toBe('descending')
    expect(header.findAll('svg')[1].classes()).toContain('text-primary-600')
    expect(wrapper.emitted('sort')?.at(-1)).toEqual([key, 'desc'])
    wrapper.unmount()
  })

  it('preserves keys from other pages when selecting and clearing visible rows', async () => {
    const wrapper = mountTable()

    await wrapper.get('[data-test="select-all"]').setValue(true)
    expect(wrapper.emitted('update:selectedKeys')?.at(-1)?.[0]).toEqual([99, 1, 2])
    expect(wrapper.emitted('selectionChange')?.at(-1)?.[0]).toEqual([99, 1, 2])

    await wrapper.setProps({ selectedKeys: [99, 1, 2] })
    await wrapper.findAll('[data-test="select-row"]')[0].setValue(false)
    expect(wrapper.emitted('update:selectedKeys')?.at(-1)?.[0]).toEqual([99, 2])

    await wrapper.setProps({ selectedKeys: [99, 1, 2] })
    await wrapper.get('[data-test="select-all"]').setValue(false)
    expect(wrapper.emitted('update:selectedKeys')?.at(-1)?.[0]).toEqual([99])
    wrapper.unmount()
  })

  it('supports current-page selection on the mobile card layout', async () => {
    stubMatchMedia(false)
    const wrapper = mountTable()

    await wrapper.get('[data-test="select-all-mobile"]').setValue(true)
    expect(wrapper.emitted('update:selectedKeys')?.at(-1)?.[0]).toEqual([99, 1, 2])
    expect(wrapper.findAll('[data-test="select-row"]')).toHaveLength(2)
    wrapper.unmount()
  })
})
