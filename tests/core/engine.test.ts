import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { AutomationEngine } from '@core/automation/engine'
import type { BrowserSession } from '@core/browser/browser-manager'
import { BlockedError, NavigationError } from '@core/errors'
import { createNoopLogger } from '@core/logger'
import type { ProcedureDefinition, StageContext } from '@procedures/contract'

let browser: Browser
let server: Server
let blockedUrl: string

const context: StageContext = {
  applicant: {
    fullName: '',
    documentType: 'DNI',
    documentNumber: '',
    birthYear: 1900,
    nationalityCode: '',
    nationalityLabel: ''
  },
  options: { officeValue: '99' },
  logger: createNoopLogger(),
  artifactsDir: '',
  procedureId: 'test'
}

function procedureFor(entryUrl: string): ProcedureDefinition {
  return {
    metadata: {
      id: 'test',
      name: 'Test',
      description: 'Test',
      province: 'Madrid',
      organism: 'Test',
      procedureName: 'Test',
      procedureCode: '0000',
      entryUrl
    },
    requiredApplicantFields: [],
    defaultOptions: { officeValue: '99' },
    stages: [],
    detectOutcome: async () => ({ kind: 'unknown_screen', message: 'test', url: entryUrl })
  }
}

async function sessionFor(): Promise<{ session: BrowserSession; page: Page; context: BrowserContext }> {
  const browserContext = await browser.newContext()
  const page = await browserContext.newPage()
  const session: BrowserSession = {
    context: browserContext,
    page,
    userDataDir: '',
    isClosed: () => false,
    close: async () => {
      await browserContext.close()
    }
  }
  return { session, page, context: browserContext }
}

beforeAll(async () => {
  browser = await chromium.launch({ headless: true })
  server = createServer((request, response) => {
    if (request.url === '/blocked') {
      response.writeHead(403, { 'content-type': 'text/html; charset=utf-8' })
      response.end('<html><body><h1>Intrusion Prevention Violation</h1></body></html>')
      return
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end('<html><body>ok</body></html>')
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No se pudo iniciar el servidor')
  blockedUrl = `http://127.0.0.1:${address.port}/blocked`
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await browser?.close()
})

describe('AutomationEngine: navegación inicial', () => {
  it('trata un HTTP 403 como bloqueo y no como pantalla desconocida', async () => {
    const engine = new AutomationEngine({ logger: createNoopLogger() })
    const { session, context: browserContext } = await sessionFor()

    await expect(
      engine.runPartial(procedureFor(blockedUrl), context, session, 0)
    ).rejects.toBeInstanceOf(BlockedError)

    await browserContext.close()
  })

  it('conserva el motivo real de un fallo de red', async () => {
    const engine = new AutomationEngine({ logger: createNoopLogger() })
    const { session, context: browserContext } = await sessionFor()
    const procedure = procedureFor('http://127.0.0.1:1/')

    try {
      await engine.runPartial(procedure, context, session, 0)
      throw new Error('La navegación debería haber fallado')
    } catch (error) {
      expect(error).toBeInstanceOf(NavigationError)
      expect((error as NavigationError).details.reason).toMatch(/net::ERR_/)
    }

    await browserContext.close()
  })
})
