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
  private contextClosed = false
  private readonly closeListeners = new Set<() => void>()

  constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    readonly userDataDir: string,
    private readonly logger: Logger
  ) {
    context.on('close', () => {
      this.contextClosed = true
      this.markClosed()
    })
    page.on('close', () => {
      this.markClosed()
    })
  }

  onClosed(listener: () => void): void {
    this.closeListeners.add(listener)
  }

  private markClosed(): void {
    if (this.closed) return
    this.closed = true
    for (const listener of this.closeListeners) {
      listener()
    }
  }

  isClosed(): boolean {
    return this.closed
  }

  async close(): Promise<void> {
    this.markClosed()
    if (this.contextClosed) return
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
  private reserved = false

  constructor(private readonly logger: Logger) {}

  isOpen(): boolean {
    return this.current !== null && !this.current.isClosed()
  }

  isReserved(): boolean {
    return this.reserved
  }

  tryReserve(): boolean {
    if (this.reserved || this.isOpen()) return false
    this.reserved = true
    return true
  }

  release(): void {
    this.reserved = false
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

      session.onClosed(() => {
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
    const session = this.current
    this.current = null
    this.reserved = false
    if (!session) return
    await session.close()
    this.logger.info('Navegador cerrado')
  }
}
