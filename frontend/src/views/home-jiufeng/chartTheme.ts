import { Chart, type Plugin } from 'chart.js'

// Start each chart with the workspace accent. Lines need distinct hues
// where series overlap, while adjacent ring segments can use tonal steps.
export const jiufengChartPalette = ['#176b5b', '#718752', '#569e91', '#354844', '#ab772e', '#82746a', '#3d8970', '#797f77']
const darkPalette = ['#82d3b9', '#b0c689', '#4eaa9b', '#dae5df', '#d5b97e', '#c0aea2', '#61b393', '#9da6a1']
const lightDoughnutPalette = [jiufengChartPalette[0], '#559988', '#8ebfaf', '#bfdfd3', '#104c42', '#387f70', '#71ad9c', '#a7d0c2']
const darkDoughnutPalette = [darkPalette[0], '#53a58d', '#397969', '#bcead9', '#468e7c', '#68bca2', '#2c6356', '#9dddc8']

function optionObject(parent: any, key: string) {
  const current = parent?.[key]
  if (current && typeof current === 'object') return current
  parent[key] = {}
  return parent[key]
}

// Registered once, but only styles canvases owned by a Jiufeng workspace.
// Status/error charts keep their semantic series colours; generic analytics
// explicitly opt into the brand palette with .jf-chart-palette.
const studioCharts: Plugin = {
  id: 'jiufeng-studio',
  beforeUpdate(chart) {
    const shell = chart.canvas.closest<HTMLElement>('.jf-studio')
    if (!shell) return
    const dark = document.documentElement.classList.contains('dark')
    const text = dark ? '#bdbdbd' : '#50615b'
    const grid = dark ? 'rgba(255,255,255,.08)' : 'rgba(25,37,34,.10)'
    const options = chart.options as any
    // Chart.js exposes resolved option objects as Proxy instances. Mutating
    // their known fields is supported; spreading them can violate Proxy
    // invariants and crash chart mounting.
    const font = optionObject(options, 'font')
    font.family = 'Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif'
    font.size = 11
    options.color = text
    const elements = optionObject(options, 'elements')
    const point = optionObject(elements, 'point')
    point.radius = 0
    point.hoverRadius = 4
    point.hitRadius = 12
    const line = optionObject(elements, 'line')
    line.borderWidth = 2
    line.tension = 0.32
    const bar = optionObject(elements, 'bar')
    bar.borderRadius = 5
    bar.borderSkipped = false
    const legend = options.plugins?.legend as any
    if (legend) {
      const labels = optionObject(legend, 'labels')
      labels.color = text
      labels.boxWidth = 8
      labels.boxHeight = 8
      labels.padding = 18
      labels.usePointStyle = true
      labels.pointStyle = 'circle'
      const labelFont = optionObject(labels, 'font')
      labelFont.size = 11
      labelFont.family = 'Inter, "Microsoft YaHei", sans-serif'
    }
    const tooltip = options.plugins?.tooltip as any
    if (tooltip) {
      tooltip.backgroundColor = dark ? '#242424' : '#192522'
      tooltip.titleColor = '#fff'
      tooltip.bodyColor = dark ? '#e6e6e6' : '#f0f4f2'
      tooltip.footerColor = dark ? '#bdbdbd' : '#c4d2cc'
      tooltip.padding = 13
      tooltip.cornerRadius = 10
      tooltip.boxPadding = 5
      tooltip.displayColors = true
    }
    for (const id of Reflect.ownKeys(chart.scales)) {
      if (typeof id !== 'string') continue
      const axis = chart.scales[id]?.options as any
      if (!axis) continue
      const border = optionObject(axis, 'border')
      border.display = false
      const gridOptions = optionObject(axis, 'grid')
      gridOptions.color = grid
      gridOptions.drawTicks = false
      if (id.startsWith('x')) gridOptions.display = false
      const ticks = optionObject(axis, 'ticks')
      ticks.color = text
      ticks.padding = 10
      optionObject(ticks, 'font').size = 10
      if (id.startsWith('x')) {
        ticks.maxTicksLimit = 6
        ticks.maxRotation = 0
        ticks.minRotation = 0
      }
    }
    if (!chart.canvas.closest('.jf-chart-palette')) return
    const palette = dark ? darkPalette : jiufengChartPalette
    const doughnutPalette = dark ? darkDoughnutPalette : lightDoughnutPalette
    chart.data.datasets.forEach((dataset, index) => {
      const type = dataset.type || (chart.config as any).type
      if (type === 'doughnut' || type === 'pie') {
        const colors = type === 'doughnut' ? doughnutPalette : palette
        dataset.backgroundColor = dataset.data.map((_, i) => colors[i % colors.length])
        dataset.borderColor = dark ? '#101010' : '#fff'
        dataset.borderWidth = 3
      } else {
        dataset.borderColor = palette[index % palette.length]
        dataset.backgroundColor = `${palette[index % palette.length]}18`
      }
    })
  },
}

Chart.register(studioCharts)

export function refreshJiufengCharts(shell: HTMLElement) {
  for (const chart of Object.values(Chart.instances)) {
    if (shell.contains(chart.canvas)) chart.update('none')
  }
}
