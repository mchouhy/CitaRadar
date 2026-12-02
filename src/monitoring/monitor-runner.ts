import { join } from 'node:path'
import type { BrowserSession, BrowserManager } from '@core/browser/browser-manager'
import { AutomationEngine } from '@core/automation/engine'
import {
  AppError,
  BlockedError,
  CaptchaDetectedError,
  NavigationError,
  OnlyOneSessionError,
  ScreenNotRecognizedError,
  SessionExpiredError,
  TimeoutError
} from '@core/errors'
import type { Logger } from '@core/logger'
import { applyJitter, backoffMs, safeUrl } from '@core/async'
import type { Notifier } from '@core/notifications/notifier'
import type { ProcedureRegistry } from '@procedures/registry'
import type {
  ProcedureApplicantData,
  ProcedureDefinition,
  ProcedureOutcome,
  StageContext
} from '@procedures/contract'
import type {
  AppSettings,
  Applicant,
  CheckOutcome,
  CheckResult,
  Monitoring,
  MonitoringStatus,
  MonitoringUpdate
} from '@shared/types'
import { LIMITS } from '@shared/constants'
import {
  formatValidationIssues,
  validateApplicantInput
} from '@shared/applicant-validation'
import type { StatusPatch } from '@database/repositories/monitoring.repository'
import type { NewCheck } from '@database/repositories/check.repository'
import { decideNextAction } from './decisions'

export interface MonitoringStore {
  getById(id: string): Monitoring | null
  updateStatus(id: string, patch: StatusPatch): void
}

export interface ApplicantStore {
  getById(id: string): Applicant | null
}

export interface CheckStore {
  add(input: NewCheck): CheckResult
}

export interface MonitorRunnerDeps {
  engine: AutomationEngine
  browser: BrowserManager
  registry: ProcedureRegistry
  monitorings: MonitoringStore
  applicants: ApplicantStore
  checks: CheckStore
  notifier: Notifier
  logger: Logger
  artifactsDir: string
  browserProfileRoot: string
  getSettings: () => AppSettings
  onUpdate?: (update: MonitoringUpdate) => void
  maxConsecutiveErrors?: number
  now?: () => Date
  random?: () => number
}

interface ActiveRun {
  id: string
  cancelled: boolean
  session: BrowserSession | null
  timer: ReturnType<typeof setTimeout> | null
  wake: (() => void) | null
  consecutiveErrors: number
  status: MonitoringStatus
  lastOutcome: CheckOutcome | null
  lastCheckAt: string | null
  nextCheckAt: string | null
}

function toCheckOutcome(outcome: ProcedureOutcome): CheckOutcome {
  return outcome.kind
}

function classifyError(error: unknown): { outcome: CheckOutcome; message: string } {
  if (error instanceof ScreenNotRecognizedError) {
    return {
      outcome: 'unknown_screen',
      message:
        'No se ha reconocido una pantalla del portal. Se ha guardado una captura local para diagnóstico.'
    }
  }
  if (error instanceof CaptchaDetectedError) {
    return {
      outcome: 'captcha',
      message: 'Se ha detectado un CAPTCHA o verificación anti-automatización.'
    }
  }
  if (error instanceof BlockedError) {
    return {
      outcome: 'blocked',
      message: 'El portal muestra indicios de bloqueo o límite de peticiones.'
    }
  }
  if (error instanceof SessionExpiredError) {
    return { outcome: 'session_expired', message: 'La sesión del portal ha expirado.' }
  }
  if (error instanceof TimeoutError) {
    return { outcome: 'timeout', message: error.message }
  }
  if (error instanceof NavigationError) {
    return { outcome: 'navigation_error', message: error.message }
  }
  if (error instanceof AppError && error.code === 'VALIDATION_ERROR') {
    return { outcome: 'error', message: 'El perfil del solicitante no es válido.' }
  }
  return {
    outcome: 'error',
    message: 'Ha ocurrido un error inesperado durante la comprobación.'
  }
}

export class MonitorRunner {
  private active: ActiveRun | null = null
  private currentId: string | null = null

  constructor(private readonly deps: MonitorRunnerDeps) {}

  isBusy(): boolean {
    return this.currentId !== null
  }

  getActiveId(): string | null {
    return this.currentId
  }

  async start(monitoringId: string): Promise<void> {
    if (this.currentId !== null && this.currentId !== monitoringId) {
      throw new OnlyOneSessionError()
    }
    if (this.currentId === monitoringId) return

    if (this.deps.browser.isOpen()) {
      throw new AppError(
        'BROWSER_OPEN',
        'Hay un navegador abierto. Ciérralo antes de iniciar otra monitorización para no perder la sesión actual.'
      )
    }

    const monitoring = this.deps.monitorings.getById(monitoringId)
    if (!monitoring) {
      throw new AppError('NOT_FOUND', 'La monitorización no existe.')
    }

    const applicant = this.deps.applicants.getById(monitoring.applicantId)
    if (!applicant) {
      throw new AppError('NOT_FOUND', 'El solicitante de la monitorización no existe.')
    }

    const procedure = this.deps.registry.get(monitoring.procedureId)
    if (!procedure) {
      throw new AppError('NOT_FOUND', 'El procedimiento de la monitorización no está disponible.')
    }

    const validation = validateApplicantInput(applicant)
    if (!validation.valid) {
      throw new AppError(
        'VALIDATION_ERROR',
        `El perfil del solicitante no es válido: ${formatValidationIssues(validation.issues)}`
      )
    }

    const run: ActiveRun = {
      id: monitoringId,
      cancelled: false,
      session: null,
      timer: null,
      wake: null,
      consecutiveErrors: 0,
      status: 'running',
      lastOutcome: monitoring.lastOutcome,
      lastCheckAt: monitoring.lastCheckAt,
      nextCheckAt: null
    }

    this.active = run
    this.currentId = monitoringId

    this.deps.monitorings.updateStatus(monitoringId, { status: 'running', lastError: null })
    this.emit(
      monitoringId,
      'running',
      monitoring.lastOutcome,
      monitoring.lastCheckAt,
      null,
      'Iniciando monitorización...'
    )
    this.deps.logger.info('Monitorización iniciada', { monitoringId })

    void this.loop(run, procedure).catch((error: unknown) => {
      this.deps.logger.error('Fallo no controlado en el bucle de monitorización', {
        monitoringId,
        reason: error instanceof AppError ? error.code : 'unknown'
      })
      this.emit(
        monitoringId,
        'error',
        'error',
        this.nowIso(),
        null,
        'La monitorización se ha detenido por un error interno.'
      )
    })
  }

  private async loop(run: ActiveRun, procedure: ProcedureDefinition): Promise<void> {
    try {
      while (!run.cancelled) {
        const monitoring = this.deps.monitorings.getById(run.id)
        if (!monitoring) return

        const applicant = this.deps.applicants.getById(monitoring.applicantId)
        if (!applicant) {
          this.markIntervention(run, 'error', 'El solicitante de la monitorización no existe.')
          return
        }

        const settings = this.deps.getSettings()
        const startedAt = this.nowIso()
        let outcome: CheckOutcome
        let message: string
        let url: string | null = null
        let stage: string | null = null
        let screenshotPath: string | null = null

        try {
          const session = await this.ensureSession(run, settings)
          const result = await this.deps.engine.run(
            procedure,
            this.buildContext(applicant, monitoring, procedure),
            session
          )
          outcome = toCheckOutcome(result.outcome)
          message = result.outcome.message
          stage = result.lastStage
          url = safeUrl(result.page.url()) || null
        } catch (error) {
          if (run.cancelled) return
          const classified = classifyError(error)
          outcome = classified.outcome
          message = classified.message

          if (error instanceof ScreenNotRecognizedError) {
            stage = error.stage
            url = safeUrl(error.url) || null
            screenshotPath = error.screenshotPath
          }

          await this.closeSession(run)
          this.deps.logger.warn('Comprobación fallida', {
            monitoringId: run.id,
            outcome
          })
        }

        if (run.cancelled) return

        const finishedAt = this.nowIso()
        this.deps.checks.add({
          monitoringId: run.id,
          outcome,
          startedAt,
          finishedAt,
          message,
          url,
          stage,
          screenshotPath
        })

        if (outcome === 'no_appointments') {
          run.consecutiveErrors = 0
        } else if (outcome !== 'availability') {
          run.consecutiveErrors += 1
        }

        const maxErrors = this.deps.maxConsecutiveErrors ?? LIMITS.MAX_CONSECUTIVE_ERRORS
        const action = decideNextAction(outcome, run.consecutiveErrors, maxErrors)

        if (action === 'stop_found') {
          run.nextCheckAt = null
          this.deps.monitorings.updateStatus(run.id, {
            status: 'found',
            lastCheckAt: finishedAt,
            lastOutcome: outcome,
            lastError: null
          })
          this.emit(run.id, 'found', outcome, finishedAt, null, message)
          this.deps.logger.info('Disponibilidad detectada; sesión conservada', {
            monitoringId: run.id
          })

          if (settings.notificationsEnabled) {
            this.deps.notifier.notify({
              title: 'CitaRadar: posibles citas disponibles',
              body: 'Se ha detectado una pantalla distinta a la de ausencia de citas. El navegador se mantiene abierto para que continúes manualmente.',
              kind: 'availability'
            })
          }

          run.cancelled = true
          return
        }

        if (action === 'needs_intervention') {
          this.markIntervention(run, outcome, message)
          await this.closeSession(run)
          return
        }

        const baseMs = this.clampInterval(monitoring.intervalSeconds, settings) * 1000
        const delay =
          action === 'retry'
            ? backoffMs(baseMs, run.consecutiveErrors, Math.min(baseMs * 8, settings.maxIntervalSeconds * 1000))
            : applyJitter(baseMs, LIMITS.JITTER_RATIO, this.deps.random)

        const nextCheckAt = new Date(this.now().getTime() + delay).toISOString()
        this.deps.monitorings.updateStatus(run.id, {
          status: 'waiting',
          lastCheckAt: finishedAt,
          lastOutcome: outcome,
          lastError: action === 'retry' ? message : null
        })
        this.emit(
          run.id,
          'waiting',
          outcome,
          finishedAt,
          nextCheckAt,
          action === 'retry'
            ? 'Error detectado. Se reintentará con espera progresiva.'
            : 'Esperando a la siguiente comprobación.'
        )

        await this.waitInterruptible(run, delay)
      }
    } finally {
      if (this.currentId === run.id) {
        this.currentId = null
        this.active = null
      }
    }
  }

  async stop(monitoringId: string, options: { keepBrowser?: boolean } = {}): Promise<void> {
    const run = this.active
    if (run && run.id === monitoringId) {
      run.cancelled = true
      run.wake?.()
      if (!options.keepBrowser) {
        await this.closeSession(run)
      }
      this.active = null
      this.currentId = null
    }

    const monitoring = this.deps.monitorings.getById(monitoringId)
    if (monitoring && monitoring.status !== 'found') {
      this.deps.monitorings.updateStatus(monitoringId, { status: 'stopped', lastError: null })
      this.emit(
        monitoringId,
        'stopped',
        monitoring.lastOutcome,
        monitoring.lastCheckAt,
        null,
        'Monitorización detenida.'
      )
    }
  }

  async closeBrowser(): Promise<void> {
    if (this.active) {
      await this.stop(this.active.id)
      return
    }
    await this.deps.browser.closeCurrent()
  }

  getStatus(monitoringId: string) {
    const run = this.active
    if (run && run.id === monitoringId) {
      return {
        monitoringId,
        status: run.status,
        lastOutcome: run.lastOutcome,
        lastCheckAt: run.lastCheckAt,
        nextCheckAt: run.nextCheckAt,
        consecutiveErrors: run.consecutiveErrors
      }
    }

    const monitoring = this.deps.monitorings.getById(monitoringId)
    if (!monitoring) return null
    return {
      monitoringId,
      status: monitoring.status,
      lastOutcome: monitoring.lastOutcome,
      lastCheckAt: monitoring.lastCheckAt,
      nextCheckAt: null,
      consecutiveErrors: 0
    }
  }

  async dispose(): Promise<void> {
    const run = this.active
    if (run) {
      run.cancelled = true
      run.wake?.()
      await this.closeSession(run)
      this.active = null
      this.currentId = null
    }
    await this.deps.browser.closeCurrent()
  }

  private markIntervention(run: ActiveRun, outcome: CheckOutcome, message: string): void {
    run.nextCheckAt = null
    this.deps.monitorings.updateStatus(run.id, {
      status: 'needs_intervention',
      lastCheckAt: this.nowIso(),
      lastOutcome: outcome,
      lastError: message
    })
    this.emit(run.id, 'needs_intervention', outcome, this.nowIso(), null, message)
    run.cancelled = true
    this.deps.logger.warn('Intervención manual necesaria', { monitoringId: run.id, outcome })
  }

  private async ensureSession(
    run: ActiveRun,
    settings: AppSettings
  ): Promise<BrowserSession> {
    if (run.session && !run.session.isClosed()) return run.session

    const session = await this.deps.browser.openSession({
      userDataDir: join(this.deps.browserProfileRoot, run.id),
      channel: settings.browserChannel,
      logger: this.deps.logger
    })
    run.session = session
    return session
  }

  private async closeSession(run: ActiveRun): Promise<void> {
    if (!run.session) return
    const session = run.session
    run.session = null
    await session.close()
  }

  private buildContext(
    applicant: Applicant,
    monitoring: Monitoring,
    procedure: ProcedureDefinition
  ): StageContext {
    const applicantData: ProcedureApplicantData = {
      fullName: applicant.fullName,
      documentType: applicant.documentType,
      documentNumber: applicant.documentNumber,
      birthYear: applicant.birthYear,
      nationalityCode: applicant.nationalityCode,
      nationalityLabel: applicant.nationalityLabel
    }

    return {
      applicant: applicantData,
      options: { officeValue: monitoring.officeValue },
      logger: this.deps.logger,
      artifactsDir: join(this.deps.artifactsDir, monitoring.id),
      procedureId: procedure.metadata.id
    }
  }

  private clampInterval(intervalSeconds: number, settings: AppSettings): number {
    return Math.min(
      Math.max(intervalSeconds, settings.minIntervalSeconds),
      settings.maxIntervalSeconds
    )
  }

  private waitInterruptible(run: ActiveRun, ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (run.cancelled) {
        resolve()
        return
      }
      run.timer = setTimeout(() => {
        run.timer = null
        run.wake = null
        resolve()
      }, ms)
      run.wake = () => {
        if (run.timer) clearTimeout(run.timer)
        run.timer = null
        run.wake = null
        resolve()
      }
    })
  }

  private emit(
    monitoringId: string,
    status: MonitoringStatus,
    lastOutcome: CheckOutcome | null,
    lastCheckAt: string | null,
    nextCheckAt: string | null,
    message: string
  ): void {
    const run = this.active
    if (run && run.id === monitoringId) {
      run.status = status
      run.lastOutcome = lastOutcome
      run.lastCheckAt = lastCheckAt
      run.nextCheckAt = nextCheckAt
    }
    this.deps.onUpdate?.({
      monitoringId,
      status,
      lastOutcome,
      lastCheckAt,
      nextCheckAt,
      message
    })
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date()
  }

  private nowIso(): string {
    return this.now().toISOString()
  }
}
