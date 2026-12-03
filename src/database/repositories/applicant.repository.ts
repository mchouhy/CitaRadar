import { randomUUID } from 'node:crypto'
import type { Applicant, ApplicantInput, DocumentType } from '@shared/types'
import type { AppDatabase } from '../connection'
import type { SecretCipher } from '../crypto/cipher'

interface ApplicantRow {
  id: string
  full_name_enc: string
  document_type: string
  document_number_enc: string
  birth_year: number
  nationality_code: string
  nationality_label_enc: string
  created_at: string
  updated_at: string
}

export class ApplicantRepository {
  constructor(
    private readonly db: AppDatabase,
    private readonly cipher: SecretCipher
  ) {}

  private mapRow(row: ApplicantRow): Applicant {
    return {
      id: row.id,
      fullName: this.cipher.decrypt(row.full_name_enc),
      documentType: row.document_type as DocumentType,
      documentNumber: this.cipher.decrypt(row.document_number_enc),
      birthYear: row.birth_year,
      nationalityCode: row.nationality_code,
      nationalityLabel: this.cipher.decrypt(row.nationality_label_enc),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  create(input: ApplicantInput): Applicant {
    const now = new Date().toISOString()
    const id = randomUUID()

    this.db
      .prepare(
        `INSERT INTO applicants (
          id, full_name_enc, document_type, document_number_enc, birth_year,
          nationality_code, nationality_label_enc, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        this.cipher.encrypt(input.fullName.trim()),
        input.documentType,
        this.cipher.encrypt(input.documentNumber.trim()),
        input.birthYear,
        input.nationalityCode.trim(),
        this.cipher.encrypt(input.nationalityLabel.trim()),
        now,
        now
      )

    return {
      id,
      ...input,
      fullName: input.fullName.trim(),
      documentNumber: input.documentNumber.trim(),
      nationalityCode: input.nationalityCode.trim(),
      nationalityLabel: input.nationalityLabel.trim(),
      createdAt: now,
      updatedAt: now
    }
  }

  update(id: string, input: ApplicantInput): Applicant {
    const now = new Date().toISOString()
    this.db
      .prepare(
        `UPDATE applicants SET
          full_name_enc = ?, document_type = ?, document_number_enc = ?,
          birth_year = ?, nationality_code = ?, nationality_label_enc = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        this.cipher.encrypt(input.fullName.trim()),
        input.documentType,
        this.cipher.encrypt(input.documentNumber.trim()),
        input.birthYear,
        input.nationalityCode.trim(),
        this.cipher.encrypt(input.nationalityLabel.trim()),
        now,
        id
      )

    const updated = this.getById(id)
    if (!updated) throw new Error('No se ha podido actualizar el solicitante.')
    return updated
  }

  getById(id: string): Applicant | null {
    const row = this.db
      .prepare('SELECT * FROM applicants WHERE id = ?')
      .get(id) as ApplicantRow | undefined
    return row ? this.mapRow(row) : null
  }

  list(): Applicant[] {
    const rows = this.db
      .prepare('SELECT * FROM applicants ORDER BY created_at DESC')
      .all() as ApplicantRow[]
    return rows.map((row) => this.mapRow(row))
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM applicants WHERE id = ?').run(id)
  }
}
