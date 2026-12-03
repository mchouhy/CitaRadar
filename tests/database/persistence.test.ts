import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createNoopLogger } from '@core/logger'
import { createDatabase } from '@database/connection'
import { createCipher } from '@database/crypto/cipher'
import { FileKeyProvider } from '@database/crypto/key-store'
import { createRepositories } from '@database/repositories'
import { PROCEDURE_IDS } from '@shared/constants'

const sentinel = {
  fullName: 'NombreSinteticoPersistencia',
  documentNumber: 'DOCSINTETICO999',
  nationalityLabel: 'PAIS_SINTETICO'
}

let directory: string

afterEach(() => {
  if (directory) rmSync(directory, { recursive: true, force: true })
})

describe('persistencia cifrada en disco', () => {
  it('reabre la base de datos con la misma clave y no filtra datos personales', () => {
    directory = mkdtempSync(join(tmpdir(), 'citaradar-db-'))
    const databasePath = join(directory, 'citaradar.db')
    const keyPath = join(directory, 'secrets', 'encryption.key')
    const logger = createNoopLogger()

    const firstProvider = new FileKeyProvider(keyPath, null, logger)
    const firstCipher = createCipher(firstProvider.getKey())
    const firstDb = createDatabase(databasePath)
    const firstRepositories = createRepositories(firstDb, firstCipher)

    const applicant = firstRepositories.applicants.create({
      fullName: sentinel.fullName,
      documentType: 'DNI',
      documentNumber: sentinel.documentNumber,
      birthYear: 1990,
      nationalityCode: '2',
      nationalityLabel: sentinel.nationalityLabel
    })
    firstRepositories.monitorings.create({
      applicantId: applicant.id,
      procedureId: PROCEDURE_IDS.madridNie,
      officeValue: '99',
      intervalSeconds: 300
    })
    firstDb.close()

    for (const path of [databasePath, `${databasePath}-wal`]) {
      if (!existsSync(path)) continue
      const contents = readFileSync(path)
      expect(contents.includes(Buffer.from(sentinel.fullName))).toBe(false)
      expect(contents.includes(Buffer.from(sentinel.documentNumber))).toBe(false)
      expect(contents.includes(Buffer.from(sentinel.nationalityLabel))).toBe(false)
    }

    const secondProvider = new FileKeyProvider(keyPath, null, logger)
    const secondCipher = createCipher(secondProvider.getKey())
    const secondDb = createDatabase(databasePath)
    const secondRepositories = createRepositories(secondDb, secondCipher)

    const loaded = secondRepositories.applicants.getById(applicant.id)
    expect(loaded?.fullName).toBe(sentinel.fullName)
    expect(loaded?.documentNumber).toBe(sentinel.documentNumber)
    expect(loaded?.nationalityLabel).toBe(sentinel.nationalityLabel)
    expect(secondRepositories.monitorings.list()).toHaveLength(1)
    secondDb.close()
  })
})
