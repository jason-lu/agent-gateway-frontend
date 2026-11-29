import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { UsageBucket } from '../api/types'

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

interface UsageChartProps {
  buckets: UsageBucket[]
}

/** Short axis label: `2026-02-01T14:00` → `02-01 14:00`, `2026-02-01` → `02-01`. */
function label(bucket: string): string {
  return granularityLabel(bucket).slice(5)
}

function granularityLabel(bucket: string): string {
  return bucket.includes('T') ? bucket.replace('T', ' ') : bucket
}

/**
 * Stacked token-consumption bars: prompt input against completion output.
 * reasoning/cached are subsets of those two and stay in the totals cards.
 */
export function UsageChart({ buckets }: UsageChartProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const chart = echarts.init(host)
    chartRef.current = chart
    const onResize = () => chart.resize()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      chart.dispose()
      chartRef.current = null
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const labels = buckets.map((b) => label(b.bucket))
    chart.setOption(
      {
        animationDuration: 200,
        grid: { left: 56, right: 16, top: 28, bottom: 32 },
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          formatter: (params: unknown) => {
            const items = params as Array<{ dataIndex: number; seriesName: string; value: number; marker: string }>
            if (!items.length) return ''
            const bucket = buckets[items[0].dataIndex]
            const rows = items
              .map((it) => `${it.marker}${it.seriesName}：${it.value.toLocaleString()}`)
              .join('<br/>')
            return `${granularityLabel(bucket.bucket)}<br/>${rows}<br/>合计：${bucket.totalTokens.toLocaleString()}`
          },
        },
        xAxis: {
          type: 'category',
          data: labels,
          axisLabel: { color: '#8a8f98', fontSize: 11 },
          axisLine: { lineStyle: { color: '#e5e7eb' } },
          axisTick: { show: false },
        },
        yAxis: {
          type: 'value',
          axisLabel: {
            color: '#8a8f98',
            fontSize: 11,
            formatter: (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)),
          },
          splitLine: { lineStyle: { color: '#f0f1f3' } },
        },
        series: [
          {
            name: '输入 tokens',
            type: 'bar',
            stack: 'tokens',
            barMaxWidth: 28,
            itemStyle: { color: '#6366f1', borderRadius: [0, 0, 0, 0] },
            data: buckets.map((b) => b.promptTokens),
          },
          {
            name: '输出 tokens',
            type: 'bar',
            stack: 'tokens',
            barMaxWidth: 28,
            itemStyle: { color: '#22c55e', borderRadius: [3, 3, 0, 0] },
            data: buckets.map((b) => b.completionTokens),
          },
        ],
      },
      { notMerge: true },
    )
  }, [buckets])

  return <div ref={hostRef} className="usage-chart" role="img" aria-label="token 消耗趋势" />
}
