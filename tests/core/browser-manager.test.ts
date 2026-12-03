import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BrowserManager } from '@core/browser/browser-manager'
import { createNoopLogger } from '@core/logger'

const { launchPersistentContext } = vi.hoisted(() => ({
  launchPersistentContext: vi.fn()
}))

vi.mock('playwright', () => ({
  chromium: { launchPersistentContext }
}))

function createContext() {
  const context = new EventEmitter() as EventEmitter & {
    pages: () => unknown[]
    newPage: () => Promise<unknown>
    close: () => Promise<void>
  }
  const page = new EventEmitter() as EventEmitter & {
    setDefaultTimeout: ReturnType<typeof vi.fn>
    setDefaultNavigationTimeout: ReturnType<typeof vi.fn>
    url: () => string
  }
  page.setDefaultTimeout = vi.fn()
  page.setDefaultNavigationTimeout = vi.fn()
  page.url = () => 'https://example.test/'
  context.pages = () => [page]
  context.newPage = async () => page
  context.close = async () => {
    context.emit('close')
  }
  return context
}

let directory: string
let manager: BrowserManager

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'citaradar-browser-'))
  launchPersistentContext.mockReset()
  launchPersistentContext.mockImplementation(async () => createContext())
  manager = new BrowserManager(createNoopLogger())
})

afterEach(() => {
  rmSync(directory, { recursive: true, force: true })
})

function openOptions() {
  return {
    userDataDir: join(directory, 'profile'),
    logger: createNoopLogger()
  }
}

describe('BrowserManager', () => {
  it('reutiliza la sesión abierta hasta cerrarla', async () => {
    const first = await manager.openSession(openOptions())
    const second = await manager.openSession(openOptions())

    expect(second).toBe(first)
    expect(launchPersistentContext).toHaveBeenCalledTimes(1)
    expect(manager.isOpen()).toBe(true)

    await manager.closeCurrent()

    expect(first.isClosed()).toBe(true)
    expect(manager.isOpen()).toBe(false)
  })

  it('detecta el cierre externo del contexto y permite abrir otra sesión', async () => {
    const first = await manager.openSession(openOptions())
    const context = first.context as unknown as EventEmitter
    context.emit('close')

    expect(first.isClosed()).toBe(true)
    expect(manager.isOpen()).toBe(false)

    const second = await manager.openSession(openOptions())
    expect(second).not.toBe(first)
    expect(launchPersistentContext).toHaveBeenCalledTimes(2)

    await manager.closeCurrent()
  })

  it('detecta el cierre de la página como cierre de sesión', async () => {
    const first = await manager.openSession(openOptions())
    const page = first.page as unknown as EventEmitter
    page.emit('close')

    expect(first.isClosed()).toBe(true)
    expect(manager.isOpen()).toBe(false)

    await manager.closeCurrent()
  })

  it('libera la reserva al cerrar el navegador', async () => {
    expect(manager.tryReserve()).toBe(true)
    expect(manager.isReserved()).toBe(true)

    await manager.closeCurrent()

    expect(manager.isReserved()).toBe(false)
  })

  it('impide reservar mientras hay una sesión o reserva activa', async () => {
    expect(manager.tryReserve()).toBe(true)
    expect(manager.isReserved()).toBe(true)
    expect(manager.tryReserve()).toBe(false)

    manager.release()
    expect(manager.isReserved()).toBe(false)

    const session = await manager.openSession(openOptions())
    expect(manager.tryReserve()).toBe(false)

    await session.close()
    expect(manager.isOpen()).toBe(false)
  })
})
