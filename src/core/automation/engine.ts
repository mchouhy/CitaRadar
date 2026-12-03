import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from 'playwright'
import type { Logger } from '@core/logger'
import {
  AppError,
  BlockedError,
  CaptchaDetectedError,
  NavigationError,
  ScreenNotRecognizedError,
  SessionExpiredError,
  TimeoutError
} from '@core/errors'
import { detectBlockingState, waitForScreen } from './screen'
import type {
  ProcedureDefinition,
  ProcedureOutcome,
  StageContext
} from '@procedures/contract'
import type { BrowserSession } from '@core/browser/browser-manager'

export interface AutomationEngineOptions {
  logger: Logger
  screenTimeoutMs?: number
  actionTimeoutMs?: number
  navigationTimeoutMs?: number
}

export interface AutomationResult {
  outcome: ProcedureOutcome
  lastStage: string
  page: Page
  session: BrowserSession
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && /timeout/i.test(`${error.name} ${error.message}`)
}

function safeReason(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown'
  const message = error.message.replace(/\s+/g, ' ').trim()
  return message.length > 240 ? `${message.slice(0, 240)}…` : message
}

export class AutomationEngine {
  private readonly logger: Logger
  private readonly screenTimeoutMs: number
  private readonly actionTimeoutMs: number
  private readonly navigationTimeoutMs: number

  constructor(options: AutomationEngineOptions) {
    this.logger = options.logger.child('engine')
    this.screenTimeoutMs = options.screenTimeoutMs ?? 30000
    this.actionTimeoutMs = options.actionTimeoutMs ?? 15000
    this.navigationTimeoutMs = options.navigationTimeoutMs ?? 45000
  }

  async run(
    procedure: ProcedureDefinition,
    context: StageContext,
    session: BrowserSession
  ): Promise<AutomationResult> {
    const { lastStage } = await this.runPartial(
      procedure,
      context,
      session,
      procedure.stages.length
    )

    const outcome = await procedure.detectOutcome(session.page, context)

    return { outcome, lastStage, page: session.page, session }
  }

  async runPartial(
    procedure: ProcedureDefinition,
    context: StageContext,
    session: BrowserSession,
    stageCount: number
  ): Promise<{ lastStage: string }> {
    const page = session.page
    page.setDefaultTimeout(this.actionTimeoutMs)
    page.setDefaultNavigationTimeout(this.navigationTimeoutMs)

    let response
    try {
      response = await page.goto(procedure.metadata.entryUrl, {
        waitUntil: 'domcontentloaded',
        timeout: this.navigationTimeoutMs
      })
    } catch (error) {
      if (isTimeoutError(error)) {
        throw new TimeoutError('entry', 'No se ha podido cargar la página inicial del portal.')
      }
      throw new NavigationError('No se ha podido acceder a la página inicial del portal.', {
        stage: 'entry',
        reason: safeReason(error)
      })
    }

    if (response && !response.ok()) {
      const status = response.status()
      if (status === 403 || status === 429) {
        throw new BlockedError(`El portal ha rechazado el acceso con el estado HTTP ${status}.`)
      }
      throw new NavigationError(
        `El portal ha devuelto el estado HTTP ${status} al acceder a la página inicial.`,
        { stage: 'entry', status }
      )
    }

    const stages = procedure.stages.slice(0, Math.max(0, stageCount))
    let lastStage = 'entry'

    for (const stage of stages) {
      await this.assertNoBlocking(page)
      const detected = await waitForScreen(page, stage.screen, {
        timeoutMs: this.screenTimeoutMs
      })

      if (!detected) {
        await this.assertNoBlocking(page)
        const screenshotPath = await this.capture(page, context.artifactsDir, stage.id)
        throw new ScreenNotRecognizedError(stage.id, page.url(), screenshotPath)
      }

      try {
        await stage.run(page, context)
      } catch (error) {
        if (error instanceof AppError) throw error
        if (isTimeoutError(error)) {
          throw new TimeoutError(stage.id, `Se ha agotado el tiempo en la etapa "${stage.id}".`)
        }
        throw new NavigationError(`No se ha podido completar la etapa "${stage.id}".`, {
          stage: stage.id
        })
      }

      lastStage = stage.id
      this.logger.debug('Etapa completada', { procedure: procedure.metadata.id, stage: stage.id })
    }

    return { lastStage }
  }

  private async assertNoBlocking(page: Page): Promise<void> {
    const state = await detectBlockingState(page)
    if (state === 'captcha') throw new CaptchaDetectedError()
    if (state === 'blocked') throw new BlockedError()
    if (state === 'session_expired') throw new SessionExpiredError()
  }

  private async capture(
    page: Page,
    artifactsDir: string,
    stage: string
  ): Promise<string | null> {
    try {
      await mkdir(artifactsDir, { recursive: true })
      const safeStage = stage.replace(/[^a-z0-9-]/gi, '_')
      const filePath = join(artifactsDir, `${Date.now()}-${safeStage}.png`)
      await page.screenshot({ path: filePath, fullPage: false })
      return filePath
    } catch {
      this.logger.warn('No se pudo guardar la captura de diagnóstico', { stage })
      return null
    }
  }
}
