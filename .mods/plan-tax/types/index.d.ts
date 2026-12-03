/** One plan window as the band draws it: its label, how much is used, and what a cold send would add. */
export type PlanWindow = {
  label: string
  percentUsed: number
  /** The cold write as percent of this window, or null before calibration or without a price row. */
  coldPercent: number | null
  /** "full in 1h20m" when the window would fill before it resets, else "". */
  note: string
  /** The context bar's status colour from 80 % and 90 %, else null. */
  tone: 'yellow' | 'red' | null
}

/** What the row above the prompt reads: computed after each turn, drawn by ui.render. */
export type PlanRow = {
  text: string
  windows: PlanWindow[]
  /** This session's spend per 15-minute slot over the last five hours, oldest first. */
  spark: number[]
}

declare module 'claude-code' {
  interface PluginState {
    'plan-tax': { row: PlanRow | null; isHidden: boolean; color: string; isCompacting: boolean; gap: string; text: string; sharesReplayRow: boolean }
  }
}
