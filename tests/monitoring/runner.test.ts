import { describe, expect, it } from 'vitest'
import type { BrowserSession } from '@core/browser/browser-manager'
import type { BrowserManager } from '@core/browser/browser-manager'
import type { AutomationEngine } from '@core/automation/engine'
import {
  CaptchaDetectedError,
  NavigationError,
  TimeoutError,
  UnknownRequiredFieldError
} from '@core/errors'
import { createNoopLogger } from '@core/logger'
import type { Logger } from '@core/logger'
import type { Notifier } from '@core/notifications/notifier'
import { MonitorRunner } from '@monitoring/monitor-runner'
import type { ProcedureDefinition, StageContext } from '@procedures/contract'
import { procedureRegistry } from '@procedures/registry'
import type { ProcedureRegistry } from '@procedures/registry'
import type { StatusPatch } from '@database/repositories/monitoring.repository'
import type { NewCheck } from '@database/repositories/check.repository'
import {
  DEFAULT_APP_SETTINGS,
  PROCEDURE_IDS
} from '@shared/constants'
import type {
  Applicant,
  AppNotification,
  CheckResult,
  Monitoring,
  MonitoringStatus
} from '@shared/types'

const applicant: Applicant = {
  id: 'applicant-1',
  fullName: 'Ana Pérez Gómez',
  documentType: 'DNI',
  documentNumber: '12345678Z',
  birthYear: 1990,
  nationalityCode: '2',
  nationalityLabel: 'MARRUECOS',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

function createMonitoring(): Monitoring {
  return {
    id: 'monitoring-1',
    applicantId: applicant.id,
    procedureId: PROCEDURE_IDS.madridNie,
    officeValue: '99',
    intervalSeconds: 300,
    status: 'idle',
    lastCheckAt: null,
    lastOutcome: null,
    lastError: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
}

function createSession() {
  let closed = false
  const page = {
    url: () => 'https://icp.administracionelectronica.gob.es/icpplus/citar'
  }
  const session = {
    context: {},
    page,
    userDataDir: '',
    isClosed: () => closed,
    close: async () => {
      closed = true
    }
  }
  return {
    page,
    session: session as unknown as BrowserSession,
    isClosed: () => closed
  }
}

function createRunner(
  engine: AutomationEngine,
  records: {
    statuses: MonitoringStatus[]
    checks: NewCheck[]
    notifications: AppNotification[]
  },
  sessionFactory: () => ReturnType<typeof createSession>,
  overrides: {
    sessionOpener?: () => Promise<BrowserSession>
    checksAdd?: (input: NewCheck) => CheckResult
  } = {}
) {
  const monitoring = createMonitoring()
  const fakeSession = sessionFactory()

  const monitorings = {
    getById: () => monitoring,
    list: () => [monitoring],
    updateStatus: (_id: string, patch: StatusPatch) => {
      records.statuses.push(patch.status)
      Object.assign(monitoring, patch)
    }
  }

  let opened = false
  let reserved = false
  const browser = {
    tryReserve: () => {
      if (reserved || (opened && !fakeSession.isClosed())) return false
      reserved = true
      return true
    },
    release: () => {
      reserved = false
    },
    openSession: async () => {
      opened = true
      return overrides.sessionOpener ? overrides.sessionOpener() : fakeSession.session
    },
    closeCurrent: async () => {
      opened = false
      await fakeSession.session.close()
    },
    isOpen: () => opened && !fakeSession.isClosed()
  } as unknown as BrowserManager

  const notifier: Notifier = {
    notify: (notification) => {
      records.notifications.push(notification)
    }
  }

  const logger: Logger = createNoopLogger()

  const runner = new MonitorRunner({
    engine,
    browser,
    registry: procedureRegistry as ProcedureRegistry,
    monitorings,
    applicants: { getById: () => applicant },
    checks: {
      add:
        overrides.checksAdd ??
        ((input: NewCheck) => {
          records.checks.push(input)
          return { id: 'check-1', ...input } satisfies CheckResult
        })
    },
    notifier,
    logger,
    artifactsDir: 'tests/.tmp/artifacts',
    browserProfileRoot: 'tests/.tmp/profiles',
    getSettings: () => DEFAULT_APP_SETTINGS,
    maxConsecutiveErrors: 3,
    now: () => new Date('2026-01-01T10:00:00.000Z'),
    random: () => 0.5
  })

  return { runner, monitoring, fakeSession }
}

async function waitFor(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('Tiempo de espera agotado en la prueba')
}

describe('MonitorRunner', () => {
  it('se detiene al detectar disponibilidad, notifica y conserva el navegador', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async (
          _procedure: ProcedureDefinition,
          _context: StageContext,
          session: BrowserSession
        ) => ({
          outcome: {
            kind: 'availability',
            message: 'Posible disponibilidad',
            confidence: 'possible',
            url: 'https://icp.administracionelectronica.gob.es/icpplus/citar'
          },
          lastStage: 'appointment-request',
          page: session.page,
          session
        })
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(() => records.notifications.length === 1 && !runner.isBusy())

    expect(monitoring.status).toBe('found')
    expect(records.statuses).toContain('found')
    expect(records.checks).toHaveLength(1)
    expect(records.checks[0].outcome).toBe('availability')
    expect(records.notifications[0].kind).toBe('availability')
    expect(fakeSession.isClosed()).toBe(false)

    await expect(runner.start('otra-monitorizacion')).rejects.toThrow(/navegador abierto/i)

    await fakeSession.session.close()
  })

  it('pide intervención ante un CAPTCHA y conserva el navegador', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async (
          _procedure: ProcedureDefinition,
          _context: StageContext,
          _session: BrowserSession
        ) => {
          throw new CaptchaDetectedError()
        }
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(
      () => records.statuses.includes('needs_intervention') && !runner.isBusy()
    )

    expect(monitoring.status).toBe('needs_intervention')
    expect(records.checks[0].outcome).toBe('captcha')
    expect(fakeSession.isClosed()).toBe(false)

    await runner.closeBrowser()
    expect(fakeSession.isClosed()).toBe(true)
    expect(monitoring.status).toBe('stopped')
  })

  it('impide dos sesiones simultáneas', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const session = createSession()
    const { runner, monitoring } = createRunner(
      {
        run: async (
          _procedure: ProcedureDefinition,
          _context: StageContext,
          currentSession: BrowserSession
        ) => {
          return {
            outcome: {
              kind: 'no_appointments',
              message: 'Sin citas'
            },
            lastStage: 'appointment-request',
            page: currentSession.page,
            session: currentSession
          }
        }
      } as unknown as AutomationEngine,
      records,
      () => session
    )

    await runner.start(monitoring.id)
    await expect(runner.start('otra-monitorizacion')).rejects.toThrow()
    await runner.dispose()
  })

  it('clasifica campos obligatorios desconocidos como pantalla desconocida', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async () => {
          throw new UnknownRequiredFieldError(['nuevoCampo'])
        }
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(() => records.checks.length === 1 && !runner.isBusy())

    expect(records.checks[0].outcome).toBe('unknown_screen')
    expect(monitoring.status).toBe('needs_intervention')
    expect(fakeSession.isClosed()).toBe(false)

    await runner.closeBrowser()
    expect(fakeSession.isClosed()).toBe(true)
    expect(monitoring.status).toBe('stopped')
  })

  it('no ejecuta el motor si se detiene durante la apertura de sesión', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const fakeSession = createSession()
    let openerStarted = false
    let resolveOpen!: (session: BrowserSession) => void
    const openPromise = new Promise<BrowserSession>((resolve) => {
      resolveOpen = resolve
    })
    let engineCalled = false

    const { runner, monitoring } = createRunner(
      {
        run: async () => {
          engineCalled = true
          throw new Error('El motor no debería ejecutarse')
        }
      } as unknown as AutomationEngine,
      records,
      () => fakeSession,
      {
        sessionOpener: () => {
          openerStarted = true
          return openPromise
        }
      }
    )

    await runner.start(monitoring.id)
    await waitFor(() => openerStarted)
    await runner.stop(monitoring.id)
    resolveOpen(fakeSession.session)
    await waitFor(() => fakeSession.isClosed())

    expect(engineCalled).toBe(false)
    expect(records.checks).toHaveLength(0)
    expect(monitoring.status).toBe('stopped')
  })

  it('persiste un estado de error si falla el bucle', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async (
          _procedure: ProcedureDefinition,
          _context: StageContext,
          session: BrowserSession
        ) => ({
          outcome: { kind: 'no_appointments', message: 'Sin citas' },
          lastStage: 'appointment-request',
          page: session.page,
          session
        })
      } as unknown as AutomationEngine,
      records,
      createSession,
      {
        checksAdd: () => {
          throw new Error('fallo de persistencia')
        }
      }
    )

    await runner.start(monitoring.id)
    await waitFor(() => records.statuses.includes('error') && !runner.isBusy())

    expect(monitoring.status).toBe('error')
    expect(monitoring.lastOutcome).toBe('error')
    expect(monitoring.lastError).toContain('error interno')
    expect(fakeSession.isClosed()).toBe(true)
  })

  it('no cierra el navegador ante un error de navegación y reintenta', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async () => {
          throw new NavigationError('No se ha podido acceder a la página inicial del portal.', {
            stage: 'entry',
            reason: 'net::ERR_CONNECTION_RESET'
          })
        }
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(() => records.checks.length === 1 && monitoring.status === 'waiting')

    expect(records.checks[0].outcome).toBe('navigation_error')
    expect(records.checks[0].stage).toBe('entry')
    expect(fakeSession.isClosed()).toBe(false)
    expect(monitoring.status).toBe('waiting')

    await runner.stop(monitoring.id)
    expect(fakeSession.isClosed()).toBe(true)
    expect(monitoring.status).toBe('stopped')
  })

  it('cierra la sesión conservada y devuelve la monitorización a detenida', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring, fakeSession } = createRunner(
      {
        run: async (
          _procedure: ProcedureDefinition,
          _context: StageContext,
          session: BrowserSession
        ) => ({
          outcome: { kind: 'availability', message: 'Posible disponibilidad' },
          lastStage: 'appointment-request',
          page: session.page,
          session
        })
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(() => monitoring.status === 'found' && !runner.isBusy())
    expect(fakeSession.isClosed()).toBe(false)

    await runner.closeBrowser()

    expect(fakeSession.isClosed()).toBe(true)
    expect(monitoring.status).toBe('stopped')
    expect(records.statuses).toContain('stopped')
  })

  it('conserva la etapa y la URL al registrar un timeout', async () => {
    const records: {
      statuses: MonitoringStatus[]
      checks: NewCheck[]
      notifications: AppNotification[]
    } = { statuses: [], checks: [], notifications: [] }

    const { runner, monitoring } = createRunner(
      {
        run: async () => {
          throw new TimeoutError('personal-data')
        }
      } as unknown as AutomationEngine,
      records,
      createSession
    )

    await runner.start(monitoring.id)
    await waitFor(() => records.checks.length === 1)

    expect(records.checks[0].outcome).toBe('timeout')
    expect(records.checks[0].stage).toBe('personal-data')
    expect(records.checks[0].url).toContain('icpplus')

    await runner.stop(monitoring.id)
  })
})
