import { createWriteStream, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createLogger, type Logger } from '@core/logger'

export function createFileLogger(logsDir: string): Logger {
  mkdirSync(logsDir, { recursive: true })
  const stream = createWriteStream(join(logsDir, 'citaradar.log'), { flags: 'a' })

  return createLogger({
    level: 'info',
    sink: (line) => {
      stream.write(`${line}\n`)
      if (process.env.NODE_ENV !== 'production') {
        console.log(line)
      }
    }
  })
}
