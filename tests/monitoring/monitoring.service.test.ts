import { describe, expect, it } from 'vitest'
import { AppError } from '@core/errors'
import { createNoopLogger } from '@core/logger'
import { createDatabase } from '@database/connection'
import { createCipher, generateEncryptionKey } from '@database/crypto/cipher'
import { createRepositories } from '@database/repositories'
import { MonitoringService } from '@monitoring/monitoring.service'
import { SettingsService } from '@monitoring/settings.service'
import { procedureRegistry } from '@procedures/registry'
import { PROCEDURE_IDS } from '@shared/constants'
import type { ApplicantInput } from '@shared/types'

const applicantInput: ApplicantInput = {
  fullName: 'Ana Pérez Gómez',
  documentType: 'DNI',
  documentNumber: '12345678Z',
  birthYear: 1990,
  nationalityCode: '2',
  nationalityLabel: 'MARRUECOS'
}

function setup() {
  const db = createDatabase(':memory:')
  const repositories = createRepositories(db, createCipher(generateEncryptionKey()))
  const logger = createNoopLogger()
  const settings = new SettingsService(repositories.settings, logger)
  const service = new MonitoringService(repositories, procedureRegistry, settings, logger)
  const applicant = repositories.applicants.create(applicantInput)
  return { db, repositories, service, applicant }
}

describe('MonitoringService', () => {
  it('crea monitorizaciones y ajusta el intervalo a los límites configurados', () => {
    const { db, service, applicant } = setup()

    const low = service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: ' 99 ',
      intervalSeconds: 1
    })
    expect(low.intervalSeconds).toBe(60)
    expect(low.officeValue).toBe('99')

    const high = service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '',
      intervalSeconds: 99999
    })
    expect(high.intervalSeconds).toBe(3600)
    expect(high.officeValue).toBe('99')

    expect(service.listWithDetails()).toHaveLength(2)
    expect(service.listWithDetails()[0].applicantName).toBe('Ana Pérez Gómez')
    db.close()
  })

  it('permite reutilizar un solicitante en varias monitorizaciones', () => {
    const { db, service, applicant } = setup()

    service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 300
    })
    service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 600
    })

    expect(service.listWithDetails()).toHaveLength(2)
    db.close()
  })

  it('rechaza solicitantes o procedimientos inexistentes', () => {
    const { db, service, applicant } = setup()

    try {
      service.create({
        applicantId: 'no-existe',
        procedureId: PROCEDURE_IDS.madridNie,
        officeValue: '99',
        intervalSeconds: 300
      })
      throw new Error('La operación debería haber fallado')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe('NOT_FOUND')
    }

    expect(() =>
      service.create({
        applicantId: applicant.id,
        procedureId: 'procedimiento-inexistente',
        officeValue: '99',
        intervalSeconds: 300
      })
    ).toThrowError(/no está disponible/i)
    db.close()
  })

  it('marca como detenidas las monitorizaciones interrumpidas al arrancar', () => {
    const { db, repositories, service, applicant } = setup()

    const running = service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 300
    })
    const waiting = service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 300
    })
    const found = service.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 300
    })

    repositories.monitorings.updateStatus(running.id, { status: 'running' })
    repositories.monitorings.updateStatus(waiting.id, { status: 'waiting' })
    repositories.monitorings.updateStatus(found.id, { status: 'found' })

    service.reconcileInterrupted()

    expect(repositories.monitorings.getById(running.id)?.status).toBe('stopped')
    expect(repositories.monitorings.getById(waiting.id)?.status).toBe('stopped')
    expect(repositories.monitorings.getById(found.id)?.status).toBe('stopped')
    db.close()
  })
})
