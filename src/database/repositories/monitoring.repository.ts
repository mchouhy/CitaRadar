import { randomUUID } from 'node:crypto'
import type {
  CheckOutcome,
  Monitoring,
  MonitoringInput,
  MonitoringStatus
} from '@shared/types'
import type { AppDatabase } from '../connection'

interface MonitoringRow {
  id: string
  applicant_id: string
  procedure_id: string
  office_value: string
  interval_seconds: number
  status: string
  last_check_at: string | null
  last_outcome: string | null
  last_error: string | null
  created_at: string
  updated_at: string
}

export interface StatusPatch {
  status: MonitoringStatus
  lastCheckAt?: string | null
  lastOutcome?: CheckOutcome | null
  lastError?: string | null
}

function mapRow(row: MonitoringRow): Monitoring {
  return {
    id: row.id,
    applicantId: row.applicant_id,
    procedureId: row.procedure_id,
    officeValue: row.office_value,
    intervalSeconds: row.interval_seconds,
    status: row.status as MonitoringStatus,
    lastCheckAt: row.last_check_at,
    lastOutcome: row.last_outcome as CheckOutcome | null,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class MonitoringRepository {
  constructor(private readonly db: AppDatabase) {}

  create(input: MonitoringInput): Monitoring {
    const now = new Date().toISOString()
    const id = randomUUID()

    this.db
      .prepare(
        `INSERT INTO monitorings (
          id, applicant_id, procedure_id, office_value, interval_seconds, status,
          last_check_at, last_outcome, last_error, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'idle', NULL, NULL, NULL, ?, ?)`
      )
      .run(
        id,
        input.applicantId,
        input.procedureId,
        input.officeValue,
        input.intervalSeconds,
        now,
        now
      )

    const created = this.getById(id)
    if (!created) throw new Error('No se ha podido crear la monitorización.')
    return created
  }

  getById(id: string): Monitoring | null {
    const row = this.db
      .prepare('SELECT * FROM monitorings WHERE id = ?')
      .get(id) as MonitoringRow | undefined
    return row ? mapRow(row) : null
  }

  list(): Monitoring[] {
    const rows = this.db
      .prepare('SELECT * FROM monitorings ORDER BY created_at DESC')
      .all() as MonitoringRow[]
    return rows.map(mapRow)
  }

  updateStatus(id: string, patch: StatusPatch): void {
    const current = this.getById(id)
    if (!current) return

    this.db
      .prepare(
        `UPDATE monitorings SET
          status = ?, last_check_at = ?, last_outcome = ?, last_error = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        patch.status,
        patch.lastCheckAt !== undefined ? patch.lastCheckAt : current.lastCheckAt,
        patch.lastOutcome !== undefined ? patch.lastOutcome : current.lastOutcome,
        patch.lastError !== undefined ? patch.lastError : current.lastError,
        new Date().toISOString(),
        id
      )
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM monitorings WHERE id = ?').run(id)
  }
}
