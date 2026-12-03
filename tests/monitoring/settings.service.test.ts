import { describe, expect, it } from 'vitest'
import { createNoopLogger } from '@core/logger'
import { createDatabase } from '@database/connection'
import { createCipher, generateEncryptionKey } from '@database/crypto/cipher'
import { createRepositories } from '@database/repositories'
import { SettingsService } from '@monitoring/settings.service'
import { DEFAULT_APP_SETTINGS } from '@shared/constants'
import type { AppSettings } from '@shared/types'

function setup() {
  const db = createDatabase(':memory:')
  const repositories = createRepositories(db, createCipher(generateEncryptionKey()))
  const service = new SettingsService(repositories.settings, createNoopLogger())
  return { db, repositories, service }
}

describe('SettingsService', () => {
  it('devuelve los valores por defecto cuando no hay configuración guardada', () => {
    const { db, service } = setup()

    expect(service.get()).toEqual(DEFAULT_APP_SETTINGS)
    db.close()
  })

  it('normaliza intervalos y canales no válidos', () => {
    const { db, service } = setup()

    const normalized = service.update({
      minIntervalSeconds: 10,
      maxIntervalSeconds: 5,
      defaultIntervalSeconds: 99999,
      browserChannel: 'edge' as AppSettings['browserChannel'],
      notificationsEnabled: false
    })

    expect(normalized.minIntervalSeconds).toBe(60)
    expect(normalized.maxIntervalSeconds).toBe(60)
    expect(normalized.defaultIntervalSeconds).toBe(60)
    expect(normalized.browserChannel).toBe(DEFAULT_APP_SETTINGS.browserChannel)
    expect(normalized.notificationsEnabled).toBe(false)
    db.close()
  })

  it('persiste la configuración normalizada', () => {
    const { db, repositories, service } = setup()

    service.update({
      minIntervalSeconds: 120,
      maxIntervalSeconds: 600,
      defaultIntervalSeconds: 300,
      browserChannel: 'msedge',
      notificationsEnabled: true
    })

    const reloaded = new SettingsService(repositories.settings, createNoopLogger())
    expect(reloaded.get()).toEqual({
      minIntervalSeconds: 120,
      maxIntervalSeconds: 600,
      defaultIntervalSeconds: 300,
      browserChannel: 'msedge',
      notificationsEnabled: true
    })
    db.close()
  })
})
