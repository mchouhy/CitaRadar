import { describe, expect, it } from 'vitest'
import type { BrowserSession } from '@core/browser/browser-manager'
import type { BrowserManager } from '@core/browser/browser-manager'
import type { AutomationEngine } from '@core/automation/engine'
import { CaptchaDetectedError } from '@core/errors'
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
  sessionFactory: () => ReturnType<typeof createSession>
) {
  const monitoring = createMonitoring()
  const fakeSession = sessionFactory()

  const monitorings = {
    getById: () => monitoring,
    updateStatus: (_id: string, patch: StatusPatch) => {
      records.statuses.push(patch.status)
      Object.assign(monitoring, patch)
    }
  }

  let opened = false
  const browser = {
    openSession: async () => {
      opened = true
      return fakeSession.session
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
      add: (input: NewCheck) => {
        records.checks.push(input)
        return { id: 'check-1', ...input } satisfies CheckResult
      }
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

  it('cierra el navegador y pide intervención ante un CAPTCHA', async () => {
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
    expect(fakeSession.isClosed()).toBe(true)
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
})
