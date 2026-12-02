import { mkdir } from 'node:fs/promises'
import { chromium, type BrowserContext, type Page } from 'playwright'
import type { BrowserChannel } from '@shared/types'
import type { Logger } from '@core/logger'
import { AppError } from '@core/errors'

export interface BrowserSession {
  context: BrowserContext
  page: Page
  readonly userDataDir: string
  isClosed(): boolean
  close(): Promise<void>
}

export interface OpenSessionOptions {
  userDataDir: string
  channel?: BrowserChannel
  logger: Logger
  headless?: boolean
}

class PlaywrightSession implements BrowserSession {
  private closed = false

  constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    readonly userDataDir: string,
    private readonly logger: Logger
  ) {}

  isClosed(): boolean {
    return this.closed
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    try {
      await this.context.close()
    } catch (error) {
      this.logger.warn('No se pudo cerrar el contexto del navegador', {
        reason: error instanceof Error ? error.message : 'unknown'
      })
    }
  }
}

export class BrowserManager {
  private current: BrowserSession | null = null

  constructor(private readonly logger: Logger) {}

  isOpen(): boolean {
    return this.current !== null && !this.current.isClosed()
  }

  getSession(): BrowserSession | null {
    return this.isOpen() ? this.current : null
  }

  async openSession(options: OpenSessionOptions): Promise<BrowserSession> {
    if (this.isOpen() && this.current) {
      return this.current
    }

    await mkdir(options.userDataDir, { recursive: true })

    const channel = options.channel && options.channel !== 'chromium' ? options.channel : undefined

    try {
      const context = await chromium.launchPersistentContext(options.userDataDir, {
        headless: options.headless ?? false,
        channel,
        viewport: { width: 1280, height: 900 },
        locale: 'es-ES',
        acceptDownloads: false
      })

      const page = context.pages()[0] ?? (await context.newPage())
      page.setDefaultTimeout(15000)
      page.setDefaultNavigationTimeout(45000)

      const session = new PlaywrightSession(context, page, options.userDataDir, options.logger)
      this.current = session

      context.on('close', () => {
        if (this.current === session) this.current = null
      })

      options.logger.info('Navegador iniciado', { channel: options.channel ?? 'chromium' })
      return session
    } catch (error) {
      throw new AppError('BROWSER_ERROR', 'No se ha podido iniciar el navegador automatizado.', {
        reason: error instanceof Error ? error.message : 'unknown'
      })
    }
  }

  async closeCurrent(): Promise<void> {
    if (!this.current) return
    const session = this.current
    this.current = null
    await session.close()
    this.logger.info('Navegador cerrado')
  }
}
