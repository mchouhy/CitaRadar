import type { ApplicantFieldRequirement, ProcedureSummary } from '@shared/types'
import type { AppDatabase } from '../connection'

interface ProcedureRow {
  id: string
  name: string
  description: string
  province: string
  organism: string
  procedure_name: string
  procedure_code: string
  default_office_value: string
  default_office_label: string
  required_fields_json: string
}

export class ProcedureRepository {
  constructor(private readonly db: AppDatabase) {}

  seed(procedures: ProcedureSummary[]): void {
    const now = new Date().toISOString()
    const statement = this.db.prepare(
      `INSERT INTO procedures (
        id, name, description, province, organism, procedure_name, procedure_code,
        default_office_value, default_office_label, required_fields_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        province = excluded.province,
        organism = excluded.organism,
        procedure_name = excluded.procedure_name,
        procedure_code = excluded.procedure_code,
        default_office_value = excluded.default_office_value,
        default_office_label = excluded.default_office_label,
        required_fields_json = excluded.required_fields_json,
        updated_at = excluded.updated_at`
    )

    const transaction = this.db.transaction((items: ProcedureSummary[]) => {
      for (const item of items) {
        statement.run(
          item.id,
          item.name,
          item.description,
          item.province,
          item.organism,
          item.procedureName,
          item.procedureCode,
          item.defaultOffice.value,
          item.defaultOffice.label,
          JSON.stringify(item.requiredFields),
          now
        )
      }
    })

    transaction(procedures)
  }

  list(): ProcedureSummary[] {
    const rows = this.db
      .prepare('SELECT * FROM procedures ORDER BY name ASC')
      .all() as ProcedureRow[]

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      province: row.province,
      organism: row.organism,
      procedureName: row.procedure_name,
      procedureCode: row.procedure_code,
      defaultOffice: { value: row.default_office_value, label: row.default_office_label },
      requiredFields: JSON.parse(row.required_fields_json) as ApplicantFieldRequirement[]
    }))
  }
}
