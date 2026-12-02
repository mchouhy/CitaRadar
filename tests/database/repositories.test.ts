import { describe, expect, it } from 'vitest'
import { createDatabase } from '@database/connection'
import { createCipher, generateEncryptionKey } from '@database/crypto/cipher'
import { createRepositories } from '@database/repositories'
import { procedureRegistry } from '@procedures/registry'
import type { ApplicantInput, MonitoringInput } from '@shared/types'

const applicantInput: ApplicantInput = {
  fullName: 'Ana Pérez Gómez',
  documentType: 'DNI',
  documentNumber: '12345678Z',
  birthYear: 1990,
  nationalityCode: '2',
  nationalityLabel: 'MARRUECOS'
}

const monitoringInput: MonitoringInput = {
  applicantId: '',
  procedureId: 'madrid/policia-asignacion-nie',
  officeValue: '99',
  intervalSeconds: 300
}

function setup() {
  const db = createDatabase(':memory:')
  const cipher = createCipher(generateEncryptionKey())
  const repos = createRepositories(db, cipher)
  return { db, repos }
}

describe('repositorios SQLite', () => {
  it('cifra los datos personales en disco y los descifra al leer', () => {
    const { db, repos } = setup()
    const created = repos.applicants.create(applicantInput)

    const row = db
      .prepare('SELECT full_name_enc, document_number_enc FROM applicants WHERE id = ?')
      .get(created.id) as { full_name_enc: string; document_number_enc: string }

    expect(row.full_name_enc.startsWith('v1:')).toBe(true)
    expect(row.full_name_enc).not.toContain('Ana')
    expect(row.document_number_enc).not.toContain('12345678Z')

    const loaded = repos.applicants.getById(created.id)
    expect(loaded?.fullName).toBe('Ana Pérez Gómez')
    expect(loaded?.documentNumber).toBe('12345678Z')
    expect(repos.applicants.list()).toHaveLength(1)
    db.close()
  })

  it('crea monitorizaciones, actualiza estado y registra comprobaciones', () => {
    const { db, repos } = setup()
    const applicant = repos.applicants.create(applicantInput)
    const monitoring = repos.monitorings.create({
      ...monitoringInput,
      applicantId: applicant.id
    })

    expect(monitoring.status).toBe('idle')

    repos.monitorings.updateStatus(monitoring.id, {
      status: 'waiting',
      lastCheckAt: '2026-01-01T10:00:00.000Z',
      lastOutcome: 'no_appointments',
      lastError: null
    })

    const updated = repos.monitorings.getById(monitoring.id)
    expect(updated?.status).toBe('waiting')
    expect(updated?.lastOutcome).toBe('no_appointments')

    repos.checks.add({
      monitoringId: monitoring.id,
      outcome: 'no_appointments',
      startedAt: '2026-01-01T09:59:50.000Z',
      finishedAt: '2026-01-01T10:00:00.000Z',
      message: 'Sin citas',
      url: 'https://example.test/resultado',
      stage: 'appointment-request',
      screenshotPath: null
    })

    expect(repos.checks.listByMonitoring(monitoring.id)).toHaveLength(1)
    expect(repos.checks.listAll()).toHaveLength(1)
    db.close()
  })

  it('propaga el borrado de un solicitante a sus monitorizaciones y comprobaciones', () => {
    const { db, repos } = setup()
    const applicant = repos.applicants.create(applicantInput)
    const monitoring = repos.monitorings.create({
      ...monitoringInput,
      applicantId: applicant.id
    })
    repos.checks.add({
      monitoringId: monitoring.id,
      outcome: 'no_appointments',
      startedAt: '2026-01-01T09:59:50.000Z',
      finishedAt: '2026-01-01T10:00:00.000Z',
      message: 'Sin citas',
      url: null,
      stage: null,
      screenshotPath: null
    })

    repos.applicants.remove(applicant.id)

    expect(repos.applicants.list()).toHaveLength(0)
    expect(repos.monitorings.list()).toHaveLength(0)
    expect(repos.checks.listAll()).toHaveLength(0)
    db.close()
  })

  it('guarda y recupera ajustes y procedimientos', () => {
    const { db, repos } = setup()

    repos.settings.set('app', { defaultIntervalSeconds: 120 })
    expect(repos.settings.get<{ defaultIntervalSeconds: number }>('app')).toEqual({
      defaultIntervalSeconds: 120
    })
    expect(repos.settings.get('inexistente')).toBeNull()

    repos.procedures.seed(procedureRegistry.summaries())
    const procedures = repos.procedures.list()
    expect(procedures).toHaveLength(1)
    expect(procedures[0].procedureCode).toBe('4031')
    expect(procedures[0].defaultOffice.value).toBe('99')
    expect(procedures[0].requiredFields.length).toBeGreaterThan(0)

    repos.procedures.seed(procedureRegistry.summaries())
    expect(repos.procedures.list()).toHaveLength(1)
    db.close()
  })
})
