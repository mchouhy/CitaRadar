import { describe, expect, it } from 'vitest'
import { ApplicantService } from '@applicants/applicant.service'
import { AppError } from '@core/errors'
import { createLogger } from '@core/logger'
import { createDatabase } from '@database/connection'
import { createCipher, generateEncryptionKey } from '@database/crypto/cipher'
import { createRepositories } from '@database/repositories'
import type { ApplicantInput } from '@shared/types'

const validInput: ApplicantInput = {
  fullName: 'Lucía Ferrer Soto',
  documentType: 'DNI',
  documentNumber: '12345678Z',
  birthYear: 1990,
  nationalityCode: '2',
  nationalityLabel: 'MARRUECOS'
}

function setup() {
  const db = createDatabase(':memory:')
  const cipher = createCipher(generateEncryptionKey())
  const repositories = createRepositories(db, cipher)
  const logs: string[] = []
  const logger = createLogger({ level: 'debug', sink: (line) => logs.push(line) })
  const service = new ApplicantService(repositories.applicants, logger)
  return { db, repositories, service, logs }
}

describe('ApplicantService', () => {
  it('crea, consulta, actualiza y elimina solicitantes', () => {
    const { db, service } = setup()

    const created = service.create(validInput)
    expect(service.list()).toHaveLength(1)
    expect(service.get(created.id).documentNumber).toBe('12345678Z')

    const updated = service.update(created.id, {
      ...validInput,
      documentType: 'PASSPORT',
      documentNumber: 'AB1234567'
    })
    expect(updated.documentType).toBe('PASSPORT')
    expect(updated.documentNumber).toBe('AB1234567')

    service.remove(created.id)
    expect(service.list()).toHaveLength(0)
    db.close()
  })

  it('normaliza espacios en los campos de nacionalidad', () => {
    const { db, service } = setup()

    const created = service.create({
      ...validInput,
      nationalityCode: '  2 ',
      nationalityLabel: '  MARRUECOS  '
    })

    expect(created.nationalityCode).toBe('2')
    expect(created.nationalityLabel).toBe('MARRUECOS')
    expect(service.get(created.id).nationalityLabel).toBe('MARRUECOS')
    db.close()
  })

  it('rechaza años de nacimiento futuros', () => {
    const { db, service } = setup()

    expect(() =>
      service.create({ ...validInput, birthYear: new Date().getFullYear() + 1 })
    ).toThrowError(/año de nacimiento/i)
    db.close()
  })

  it('devuelve NOT_FOUND al eliminar o consultar un solicitante inexistente', () => {
    const { db, service } = setup()

    try {
      service.remove('no-existe')
      throw new Error('La operación debería haber fallado')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe('NOT_FOUND')
    }

    expect(() => service.get('no-existe')).toThrowError(/no existe/i)
    db.close()
  })

  it('no registra datos personales en los logs', () => {
    const { db, service, logs } = setup()

    const created = service.create({ ...validInput, fullName: 'NombreSinteticoUnico' })
    service.update(created.id, { ...validInput, fullName: 'OtroNombreSintetico' })

    const output = logs.join('\n')
    expect(output).not.toContain('NombreSinteticoUnico')
    expect(output).not.toContain('OtroNombreSintetico')
    expect(output).not.toContain('12345678Z')
    expect(output).not.toContain('MARRUECOS')
    db.close()
  })
})
