import { describe, expect, it } from 'vitest'
import type { AutomationEngine } from '@core/automation/engine'
import type { BrowserManager } from '@core/browser/browser-manager'
import { AppError, OnlyOneSessionError } from '@core/errors'
import { createNoopLogger } from '@core/logger'
import type { SettingsRepository } from '@database/repositories'
import {
  NationalityService,
  type NationalityServiceDeps
} from '@monitoring/nationality.service'
import type { MonitorRunner } from '@monitoring/monitor-runner'
import type { SettingsService } from '@monitoring/settings.service'
import { procedureRegistry } from '@procedures/registry'
import { DEFAULT_APP_SETTINGS } from '@shared/constants'

function createService(options: {
  busy: boolean
  reserved: boolean
  onReserve?: () => void
  onRelease?: () => void
}): NationalityService {
  const browser = {
    tryReserve: () => {
      options.onReserve?.()
      return options.reserved
    },
    release: () => options.onRelease?.()
  } as unknown as BrowserManager

  return new NationalityService({
    engine: {} as AutomationEngine,
    browser,
    registry: procedureRegistry,
    settingsRepository: {
      get: () => [],
      set: () => undefined
    } as unknown as SettingsRepository,
    settings: { get: () => DEFAULT_APP_SETTINGS } as unknown as SettingsService,
    runner: { isBusy: () => options.busy } as unknown as MonitorRunner,
    logger: createNoopLogger(),
    artifactsDir: '',
    browserProfileRoot: ''
  } satisfies NationalityServiceDeps)
}

describe('NationalityService', () => {
  it('no intenta reservar si hay una monitorización activa', async () => {
    let reserveCalled = false
    const service = createService({
      busy: true,
      reserved: true,
      onReserve: () => {
        reserveCalled = true
      }
    })

    await expect(service.refresh()).rejects.toBeInstanceOf(OnlyOneSessionError)
    expect(reserveCalled).toBe(false)
  })

  it('no abre el navegador si otro proceso lo tiene reservado', async () => {
    let releaseCalled = false
    const service = createService({
      busy: false,
      reserved: false,
      onRelease: () => {
        releaseCalled = true
      }
    })

    try {
      await service.refresh()
      throw new Error('La operación debería haber fallado')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe('BROWSER_OPEN')
    }
    expect(releaseCalled).toBe(false)
  })
})
