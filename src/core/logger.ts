export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogMeta = Record<string, string | number | boolean | null | undefined>

export interface Logger {
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  warn(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
  child(scope: string): Logger
}

export interface LoggerOptions {
  level?: LogLevel
  scope?: string
  sink?: (line: string) => void
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
}

function serializeMeta(meta?: LogMeta): string {
  if (!meta) return ''
  const parts: string[] = []
  for (const [key, value] of Object.entries(meta)) {
    if (value === undefined || value === null) continue
    parts.push(`${key}=${String(value)}`)
  }
  return parts.length > 0 ? ` ${parts.join(' ')}` : ''
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? 'info'
  const scope = options.scope ?? 'app'
  const sink =
    options.sink ??
    ((line: string) => {
      if (level === 'error') console.error(line)
      else if (level === 'warn') console.warn(line)
      else console.log(line)
    })

  const write = (entryLevel: LogLevel, message: string, meta?: LogMeta): void => {
    if (LEVEL_WEIGHT[entryLevel] < LEVEL_WEIGHT[level]) return
    const timestamp = new Date().toISOString()
    sink(`${timestamp} ${entryLevel.toUpperCase()} [${scope}] ${message}${serializeMeta(meta)}`)
  }

  return {
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    child: (childScope) => createLogger({ level, sink, scope: `${scope}:${childScope}` })
  }
}

export function createNoopLogger(): Logger {
  const noop = (): void => undefined
  return {
    debug: noop,
    info: noop,
    warn: noop,
    error: noop,
    child: () => createNoopLogger()
  }
}
