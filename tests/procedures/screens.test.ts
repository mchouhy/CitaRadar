import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from 'playwright'
import { createNoopLogger } from '@core/logger'
import { detectBlockingState } from '@core/automation/screen'
import { TimeoutError, UnknownRequiredFieldError } from '@core/errors'
import type { ProcedureApplicantData, StageContext } from '@procedures/contract'
import {
  isAppointmentRequestScreen,
  isNoAppointmentsScreen,
  isOfficeProcedureScreen,
  isPersonalDataScreen,
  isProcedureInfoScreen,
  isProvinceSelectionScreen
} from '@procedures/madrid/policia-asignacion-nie/screens'
import {
  applyDocumentType,
  assertNoUnknownRequiredFields,
  fillPersonalDataFields,
  runAppointmentRequest,
  runPersonalData
} from '@procedures/madrid/policia-asignacion-nie/navigation'
import {
  classifyOutcomeSignals,
  detectMadridNieOutcome
} from '@procedures/madrid/policia-asignacion-nie/outcome'

let browser: Browser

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
  procedureId: 'madrid/policia-asignacion-nie'
}

async function loadFixture(name: string): Promise<Page> {
  const page = await browser.newPage()
  const html = await readFile(resolve('tests/fixtures', name), 'utf8')
  await page.setContent(html, { waitUntil: 'domcontentloaded' })
  return page
}

beforeAll(async () => {
  browser = await chromium.launch({ headless: true })
})

afterAll(async () => {
  await browser?.close()
})

describe('detección de pantallas simuladas', () => {
  it('detecta la pantalla de provincia', async () => {
    const page = await loadFixture('province.html')
    expect(await isProvinceSelectionScreen(page)).toBe(true)
    expect(await isOfficeProcedureScreen(page)).toBe(false)
    await page.close()
  })

  it('detecta la pantalla de oficina y trámite', async () => {
    const page = await loadFixture('office.html')
    expect(await isOfficeProcedureScreen(page)).toBe(true)
    expect(await isProvinceSelectionScreen(page)).toBe(false)
    await page.close()
  })

  it('detecta la pantalla de información del procedimiento', async () => {
    const page = await loadFixture('info.html')
    expect(await isProcedureInfoScreen(page)).toBe(true)
    expect(await isPersonalDataScreen(page)).toBe(false)
    await page.close()
  })

  it('detecta la pantalla de datos personales y no la confunde con Solicitar Cita', async () => {
    const page = await loadFixture('personal-data.html')
    expect(await isPersonalDataScreen(page)).toBe(true)
    expect(await isAppointmentRequestScreen(page)).toBe(false)
    await page.close()
  })

  it('detecta la pantalla de solicitud de cita y no la confunde con datos personales', async () => {
    const page = await loadFixture('appointment-request.html')
    expect(await isAppointmentRequestScreen(page)).toBe(true)
    expect(await isPersonalDataScreen(page)).toBe(false)
    expect(await isNoAppointmentsScreen(page)).toBe(false)
    await page.close()
  })
})

describe('resultado de disponibilidad', () => {
  it('detecta la ausencia de citas por el mensaje del portal', async () => {
    const page = await loadFixture('no-appointments.html')
    expect(await isNoAppointmentsScreen(page)).toBe(true)

    const outcome = await detectMadridNieOutcome(page, context)
    expect(outcome.kind).toBe('no_appointments')
    await page.close()
  })

  it('no interpreta como disponibilidad una pantalla sin cambios', async () => {
    const page = await loadFixture('appointment-request.html')
    const outcome = await detectMadridNieOutcome(page, context, { timeoutMs: 1200 })
    expect(outcome.kind).toBe('unknown_screen')
    await page.close()
  })

  it('trata una pantalla distinta como posible disponibilidad', () => {
    const outcome = classifyOutcomeSignals(
      {
        noAppointmentsVisible: false,
        requestButtonVisible: false,
        urlChanged: false,
        newPageOpened: false
      },
      'https://icp.administracionelectronica.gob.es/icpplus/citar'
    )
    expect(outcome?.kind).toBe('availability')
  })

  it('trata una nueva pestaña como posible disponibilidad', () => {
    const outcome = classifyOutcomeSignals(
      {
        noAppointmentsVisible: false,
        requestButtonVisible: true,
        urlChanged: false,
        newPageOpened: true
      },
      ''
    )
    expect(outcome?.kind).toBe('availability')
  })

  it('prioriza la ausencia de citas sobre otros cambios de pantalla', () => {
    const outcome = classifyOutcomeSignals(
      {
        noAppointmentsVisible: true,
        requestButtonVisible: false,
        urlChanged: true,
        newPageOpened: true
      },
      ''
    )
    expect(outcome?.kind).toBe('no_appointments')
  })

  it('no concluye nada si la pantalla sigue igual', () => {
    const outcome = classifyOutcomeSignals(
      {
        noAppointmentsVisible: false,
        requestButtonVisible: true,
        urlChanged: false,
        newPageOpened: false
      },
      ''
    )
    expect(outcome).toBeNull()
  })
})

describe('datos personales y tipos de documento', () => {
  const applicant: ProcedureApplicantData = {
    fullName: 'Ana Pérez Gómez',
    documentType: 'PASSPORT',
    documentNumber: 'AB1234567',
    birthYear: 1990,
    nationalityCode: '2',
    nationalityLabel: 'MARRUECOS'
  }

  it('adapta el campo al pasaporte y rellena los datos', async () => {
    const page = await loadFixture('personal-data.html')
    await fillPersonalDataFields(page, applicant)

    expect(await page.locator('#txtIdCitado').getAttribute('maxlength')).toBe('14')
    expect(await page.locator('#txtIdCitado').getAttribute('title')).toBe('PASAPORTE')
    expect(await page.inputValue('#txtIdCitado')).toBe('AB1234567')
    expect(await page.inputValue('#txtDesCitado')).toBe('Ana Pérez Gómez')
    expect(await page.inputValue('#txtAnnoCitado')).toBe('1990')
    expect(await page.inputValue('#txtPaisNac')).toBe('2')
    await page.close()
  })

  it('pulsa el botón de avance correcto y dispara input, change y blur', async () => {
    const page = await loadFixture('personal-data.html')
    await runPersonalData(page, { ...applicant, documentType: 'DNI', documentNumber: '12345678Z' })

    const result = await page.evaluate(() => {
      const state = window as unknown as {
        __advanceClicked: boolean
        __formValidAtClick: boolean
        __events: { input: number; change: number; blur: number }
      }
      return {
        advanceClicked: state.__advanceClicked,
        formValidAtClick: state.__formValidAtClick,
        events: state.__events
      }
    })

    expect(result.advanceClicked).toBe(true)
    expect(result.formValidAtClick).toBe(true)
    expect(result.events.input).toBeGreaterThanOrEqual(3)
    expect(result.events.change).toBeGreaterThanOrEqual(4)
    expect(result.events.blur).toBeGreaterThanOrEqual(4)
    await page.close()
  })

  it('rechaza nombres con caracteres que el portal no admite', async () => {
    const page = await loadFixture('personal-data.html')

    await expect(
      runPersonalData(page, {
        ...applicant,
        documentType: 'DNI',
        documentNumber: '12345678Z',
        fullName: 'Ana Pérez Gómez!'
      })
    ).rejects.toThrow(/nombre y apellidos no puede contener/i)

    await page.close()
  })

  it('no pulsa un #btnEnviar de «Solicitar Cita» desde la pantalla de datos personales', async () => {
    const page = await browser.newPage()
    await page.setContent(`
      <form>
        <input type="radio" id="rdbTipoDocDni" checked />
        <input id="txtIdCitado" maxlength="9" required />
        <input id="txtDesCitado" maxlength="50" required />
        <input id="txtAnnoCitado" type="number" min="1900" max="2999" required />
        <select id="txtPaisNac" required>
          <option value="0">Seleccionar ...</option>
          <option value="2">MARRUECOS</option>
        </select>
        <input type="button" id="btnEnviar" value="Solicitar Cita" />
      </form>
    `)
    await page.evaluate(() => {
      ;(window as unknown as { __clicked: boolean }).__clicked = false
      document.getElementById('btnEnviar')?.addEventListener('click', () => {
        ;(window as unknown as { __clicked: boolean }).__clicked = true
      })
    })

    await expect(
      runPersonalData(page, { ...applicant, documentType: 'DNI', documentNumber: '12345678Z' })
    ).rejects.toBeInstanceOf(TimeoutError)
    expect(await page.evaluate(() => (window as unknown as { __clicked: boolean }).__clicked)).toBe(
      false
    )
    await page.close()
  })

  it('pulsa exactamente el botón «Solicitar Cita»', async () => {
    const page = await loadFixture('appointment-request.html')
    await page.evaluate(() => {
      ;(window as unknown as { __clicked: string[] }).__clicked = []
      for (const button of Array.from(document.querySelectorAll<HTMLInputElement>('#btnEnviar'))) {
        button.addEventListener('click', () => {
          ;(window as unknown as { __clicked: string[] }).__clicked.push(button.value)
        })
      }
    })

    await runAppointmentRequest(page)
    const clicked = await page.evaluate(
      () => (window as unknown as { __clicked: string[] }).__clicked
    )
    expect(clicked).toEqual(['Solicitar Cita'])
    await page.close()
  })

  it('vuelve a adaptar el campo al D.N.I.', async () => {
    const page = await loadFixture('personal-data.html')
    await applyDocumentType(page, 'PASSPORT')
    expect(await page.locator('#txtIdCitado').getAttribute('maxlength')).toBe('14')

    await applyDocumentType(page, 'DNI')
    expect(await page.locator('#txtIdCitado').getAttribute('maxlength')).toBe('9')
    expect(await page.locator('#txtIdCitado').getAttribute('title')).toBe('D.N.I.')
    await page.close()
  })

  it('detecta campos obligatorios no contemplados sin exponer valores', async () => {
    const page = await loadFixture('personal-data-extra-required.html')
    await expect(assertNoUnknownRequiredFields(page)).rejects.toBeInstanceOf(
      UnknownRequiredFieldError
    )
    await page.close()
  })
})

describe('estados de bloqueo', () => {
  it('detecta un CAPTCHA visible', async () => {
    const page = await loadFixture('captcha.html')
    expect(await detectBlockingState(page)).toBe('captcha')
    await page.close()
  })

  it('no marca bloqueo en una pantalla normal', async () => {
    const page = await loadFixture('appointment-request.html')
    expect(await detectBlockingState(page)).toBeNull()
    await page.close()
  })
})
