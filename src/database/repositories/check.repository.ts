import { randomUUID } from 'node:crypto'
import type { CheckOutcome, CheckResult } from '@shared/types'
import type { AppDatabase } from '../connection'

interface CheckRow {
  id: string
  monitoring_id: string
  outcome: string
  started_at: string
  finished_at: string
  message: string
  url: string | null
  stage: string | null
  screenshot_path: string | null
}

export interface NewCheck {
  monitoringId: string
  outcome: CheckOutcome
  startedAt: string
  finishedAt: string
  message: string
  url: string | null
  stage: string | null
  screenshotPath: string | null
}

function mapRow(row: CheckRow): CheckResult {
  return {
    id: row.id,
    monitoringId: row.monitoring_id,
    outcome: row.outcome as CheckOutcome,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    message: row.message,
    url: row.url,
    stage: row.stage,
    screenshotPath: row.screenshot_path
  }
}

export class CheckRepository {
  constructor(private readonly db: AppDatabase) {}

  add(input: NewCheck): CheckResult {
    const id = randomUUID()
    const createdAt = new Date().toISOString()

    this.db
      .prepare(
        `INSERT INTO checks (
          id, monitoring_id, outcome, started_at, finished_at, message,
          url, stage, screenshot_path, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.monitoringId,
        input.outcome,
        input.startedAt,
        input.finishedAt,
        input.message,
        input.url,
        input.stage,
        input.screenshotPath,
        createdAt
      )

    return { id, ...input }
  }

  listByMonitoring(monitoringId: string, limit = 100): CheckResult[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM checks WHERE monitoring_id = ?
         ORDER BY created_at DESC LIMIT ?`
      )
      .all(monitoringId, limit) as CheckRow[]
    return rows.map(mapRow)
  }

  listAll(limit = 200): CheckResult[] {
    const rows = this.db
      .prepare('SELECT * FROM checks ORDER BY created_at DESC LIMIT ?')
      .all(limit) as CheckRow[]
    return rows.map(mapRow)
  }
}
