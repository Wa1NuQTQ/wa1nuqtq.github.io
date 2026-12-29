import type { Project } from './catalog'

// The client quotes these prices. The server validates the upload mode and
// persists its price on the job before the worker can start.
export const pricing = { pointsPerYuan: 10, front: 80, pair: 90, triple: 100, swiftcap: 10, eyegaze: 10 } as const

export const views = {
  'front': { count: 1, cost: pricing.front, label: '单张正面' },
  'front-left': { count: 2, cost: pricing.pair, label: '正面 + 左侧' },
  'front-right': { count: 2, cost: pricing.pair, label: '正面 + 右侧' },
  'front-left-right': { count: 3, cost: pricing.triple, label: '三视图' },
  'sheet-left-front-right': { count: 1, cost: pricing.triple, label: '三联图 · 左正右' },
  'sheet-front-left-right': { count: 1, cost: pricing.triple, label: '三联图 · 正左右' },
} as const

export type Mode = keyof typeof views

export function price(project: Project, mode: Mode) {
  return project === 'onecap' ? views[mode].cost : pricing[project]
}
