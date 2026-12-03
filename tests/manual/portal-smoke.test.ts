import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AutomationEngine } from '@core/automation/engine'
import { waitForScreen } from '@core/automation/screen'
import { BrowserManager } from '@core/browser/browser-manager'
import { createNoopLogger } from '@core/logger'
import { madridPoliciaNieProcedure } from '@procedures/madrid/policia-asignacion-nie'
import type { StageContext } from '@procedures/contract'

const enabled = process.env.PORTAL_SMOKE === '1'

describe.skipIf(!enabled)('Smoke real del portal', () => {
  it(
    'llega hasta el formulario de datos sin rellenarlo',
    async () => {
      const logger = createNoopLogger()
      const browser = new BrowserManager(logger)
      const profileDir = await mkdtemp(join(tmpdir(), 'citaradar-smoke-'))
      const artifactsDir = await mkdtemp(join(tmpdir(), 'citaradar-artifacts-'))
      const context: StageContext = {
        applicant: {
          fullName: '',
          documentType: 'DNI',
          documentNumber: '',
          birthYear: 1900,
          nationalityCode: '',
          nationalityLabel: ''
        },
        options: madridPoliciaNieProcedure.defaultOptions,
        logger,
        artifactsDir,
        procedureId: madridPoliciaNieProcedure.metadata.id
      }

      try {
        const session = await browser.openSession({
          userDataDir: profileDir,
          channel: 'chromium',
          logger,
          headless: false
        })
        const engine = new AutomationEngine({ logger, screenTimeoutMs: 30000 })

        await engine.runPartial(madridPoliciaNieProcedure, context, session, 3)

        const personalData = await waitForScreen(
          session.page,
          madridPoliciaNieProcedure.stages[3]!.screen,
          { timeoutMs: 30000 }
        )

        expect(personalData).toBe(true)
        expect(session.page.url()).toContain('icpplustiem')
      } finally {
        await browser.closeCurrent()
        await rm(profileDir, { recursive: true, force: true })
        await rm(artifactsDir, { recursive: true, force: true })
      }
    },
    120000
  )
})
