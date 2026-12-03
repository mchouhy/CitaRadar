import { join } from 'node:path'
import { app } from 'electron'
import { AutomationEngine } from '@core/automation/engine'
import { BrowserManager } from '@core/browser/browser-manager'
import type { Logger } from '@core/logger'
import { createDatabase, type AppDatabase } from '@database/connection'
import { createCipher } from '@database/crypto/cipher'
import { createRepositories, type Repositories } from '@database/repositories'
import { ApplicantService } from '@applicants/applicant.service'
import { MonitoringService } from '@monitoring/monitoring.service'
import { MonitorRunner } from '@monitoring/monitor-runner'
import { NationalityService } from '@monitoring/nationality.service'
import { SettingsService } from '@monitoring/settings.service'
import { procedureRegistry, type ProcedureRegistry } from '@procedures/registry'
import { createElectronKeyProvider } from './electron-key-provider'
import { ElectronNotifier } from './electron-notifier'
import { AppEvents } from './events'
import { createFileLogger } from './file-logger'

export interface AppContext {
  logger: Logger
  database: AppDatabase
  repositories: Repositories
  registry: ProcedureRegistry
  events: AppEvents
  applicantService: ApplicantService
  monitoringService: MonitoringService
  settingsService: SettingsService
  nationalityService: NationalityService
  runner: MonitorRunner
  dispose(): Promise<void>
}

export async function createAppContext(): Promise<AppContext> {
  const userData = app.getPath('userData')
  const logger = createFileLogger(join(userData, 'logs'))
  const events = new AppEvents()

  const keyProvider = createElectronKeyProvider(logger)
  const cipher = createCipher(keyProvider.getKey())

  const database = createDatabase(join(userData, 'citaradar.db'))
  const repositories = createRepositories(database, cipher)
  const registry = procedureRegistry

  repositories.procedures.seed(registry.summaries())

  const settingsService = new SettingsService(repositories.settings, logger)
  const applicantService = new ApplicantService(repositories.applicants, logger)
  const monitoringService = new MonitoringService(
    repositories,
    registry,
    settingsService,
    logger
  )

  monitoringService.reconcileInterrupted()

  const browserManager = new BrowserManager(logger)
  const engine = new AutomationEngine({ logger })
  const notifier = new ElectronNotifier(logger, (notification) =>
    events.emitNotification(notification)
  )

  const browserProfileRoot = join(userData, 'browser-profiles')
  const artifactsDir = join(userData, 'diagnostics')

  const runner = new MonitorRunner({
    engine,
    browser: browserManager,
    registry,
    monitorings: repositories.monitorings,
    applicants: repositories.applicants,
    checks: repositories.checks,
    notifier,
    logger,
    artifactsDir,
    browserProfileRoot,
    getSettings: () => settingsService.get(),
    onUpdate: (update) => events.emitMonitoringUpdate(update)
  })

  const nationalityService = new NationalityService({
    engine,
    browser: browserManager,
    registry,
    settingsRepository: repositories.settings,
    settings: settingsService,
    runner,
    logger,
    artifactsDir,
    browserProfileRoot
  })

  logger.info('Aplicación iniciada')

  return {
    logger,
    database,
    repositories,
    registry,
    events,
    applicantService,
    monitoringService,
    settingsService,
    nationalityService,
    runner,
    async dispose(): Promise<void> {
      await runner.dispose()
      database.close()
      logger.info('Aplicación cerrada')
    }
  }
}
