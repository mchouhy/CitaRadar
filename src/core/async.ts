export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function applyJitter(baseMs: number, ratio: number, random: () => number = Math.random): number {
  const safeRatio = Math.min(Math.max(ratio, 0), 0.9)
  const factor = 1 + (random() * 2 - 1) * safeRatio
  return Math.max(1000, Math.round(baseMs * factor))
}

export function backoffMs(baseMs: number, consecutiveErrors: number, maxMs: number): number {
  const exponent = Math.min(Math.max(consecutiveErrors - 1, 0), 4)
  return Math.min(baseMs * 2 ** exponent, maxMs)
}

export function safeUrl(value: string): string {
  try {
    const url = new URL(value)
    return `${url.origin}${url.pathname}`
  } catch {
    return ''
  }
}
