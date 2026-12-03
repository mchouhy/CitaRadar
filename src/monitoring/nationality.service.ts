import { join } from 'node:path'
import type { AutomationEngine } from '@core/automation/engine'
import { detectBlockingState, waitForScreen } from '@core/automation/screen'
import type { BrowserManager } from '@core/browser/browser-manager'
import {
  AppError,
  BlockedError,
  CaptchaDetectedError,
  OnlyOneSessionError,
  ScreenNotRecognizedError,
  SessionExpiredError
} from '@core/errors'
import type { Logger } from '@core/logger'
import type { SettingsRepository } from '@database/repositories'
import type { ProcedureRegistry } from '@procedures/registry'
import type { StageContext } from '@procedures/contract'
import { PROCEDURE_IDS } from '@shared/constants'
import type { NationalityOption } from '@shared/types'
import type { SettingsService } from './settings.service'
import type { MonitorRunner } from './monitor-runner'

const NATIONALITIES_KEY = 'nationalities'

export interface NationalityServiceDeps {
  engine: AutomationEngine
  browser: BrowserManager
  registry: ProcedureRegistry
  settingsRepository: SettingsRepository
  settings: SettingsService
  runner: MonitorRunner
  logger: Logger
  artifactsDir: string
  browserProfileRoot: string
}

export class NationalityService {
  constructor(private readonly deps: NationalityServiceDeps) {}

  list(): NationalityOption[] {
    return this.deps.settingsRepository.get<NationalityOption[]>(NATIONALITIES_KEY) ?? []
  }

  async refresh(): Promise<NationalityOption[]> {
    if (this.deps.runner.isBusy()) {
      throw new OnlyOneSessionError()
    }

    if (!this.deps.browser.tryReserve()) {
      throw new AppError(
        'BROWSER_OPEN',
        'Hay un navegador abierto. Ciérralo antes de actualizar el listado de países.'
      )
    }

    try {
      const procedure = this.deps.registry.get(PROCEDURE_IDS.madridNie)
      if (!procedure || !procedure.collectNationalities) {
        throw new AppError(
          'NOT_FOUND',
          'El procedimiento no permite obtener el listado de países.'
        )
      }

      const settings = this.deps.settings.get()
      const session = await this.deps.browser.openSession({
        userDataDir: join(this.deps.browserProfileRoot, 'nationalities'),
        channel: settings.browserChannel,
        logger: this.deps.logger
      })

      try {
        const context: StageContext = {
          applicant: {
            fullName: '',
            documentType: 'DNI',
            documentNumber: '',
            birthYear: 1900,
            nationalityCode: '',
            nationalityLabel: ''
          },
          options: procedure.defaultOptions,
          logger: this.deps.logger,
          artifactsDir: this.deps.artifactsDir,
          procedureId: procedure.metadata.id
        }

        await this.deps.engine.runPartial(
          procedure,
          context,
          session,
          procedure.nationalityStageCount ?? 3
        )

        const personalDataStage = procedure.stages.find(
          (stage) => stage.screen.id === 'personal-data'
        )
        if (!personalDataStage) {
          throw new AppError(
            'INTERNAL',
            'El procedimiento no define la pantalla de datos personales.'
          )
        }

        const detected = await waitForScreen(session.page, personalDataStage.screen, {
          timeoutMs: 30000
        })

        if (!detected) {
          const blocking = await detectBlockingState(session.page)
          if (blocking === 'captcha') throw new CaptchaDetectedError()
          if (blocking === 'blocked') throw new BlockedError()
          if (blocking === 'session_expired') throw new SessionExpiredError()
          throw new ScreenNotRecognizedError(personalDataStage.id, session.page.url(), null)
        }

        const options = await procedure.collectNationalities(session.page)
        if (options.length === 0) {
          throw new AppError(
            'INTERNAL',
            'El portal no ha devuelto opciones de países. No se ha modificado la caché local.'
          )
        }

        this.deps.settingsRepository.set(NATIONALITIES_KEY, options)
        this.deps.logger.info('Listado de países actualizado', { count: options.length })
        return options
      } finally {
        await this.deps.browser.closeCurrent()
      }
    } finally {
      this.deps.browser.release()
    }
  }
}
