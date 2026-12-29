export type SmileColorName =
  | 'bg'
  | 'surface'
  | 'surface-2'
  | 'cyan'
  | 'orange'
  | 'green'
  | 'amber'
  | 'red'
  | 'text'
  | 'muted'

/** A token colour as a canvas/Chart.js colour string ('' when tokens are not loaded). */
export function smileColor(name: SmileColorName, alpha?: number): string

/** A token font stack for canvas `ctx.font` or chart font options. */
export function smileFont(kind: 'display' | 'body' | 'mono'): string
