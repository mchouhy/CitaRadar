import type { Locator, Page } from 'playwright'
import { findUnknownRequiredFields } from '@core/automation/required-fields'
import { TimeoutError, UnknownRequiredFieldError } from '@core/errors'
import type { ProcedureApplicantData } from '@procedures/contract'
import { MADRID_NIE_SELECTORS as SEL, PERSONAL_DATA_KNOWN_FIELDS } from './selectors'

interface RequestBaseline {
  url: string
  windowCount: number
}

const requestBaselines = new WeakMap<Page, RequestBaseline>()

export function getRequestBaseline(page: Page): RequestBaseline | undefined {
  return requestBaselines.get(page)
}

async function selectStableValue(page: Page, selector: string, value: string): Promise<void> {
  await page.locator(selector).selectOption(value)
  await page.waitForFunction(
    ({ selector: targetSelector, expected }) => {
      const element = document.querySelector(targetSelector) as HTMLSelectElement | null
      return element !== null && element.value === expected
    },
    { selector, expected: value },
    { timeout: 10000 }
  )
}

async function bothSelectionsApplied(page: Page, officeValue: string): Promise<boolean> {
  return page
    .waitForFunction(
      ({ officeSelector, officeExpected, tramiteSelector, tramiteExpected }) => {
        const office = document.querySelector(officeSelector) as HTMLSelectElement | null
        const tramite = document.querySelector(tramiteSelector) as HTMLSelectElement | null
        return (
          office !== null &&
          tramite !== null &&
          office.value === officeExpected &&
          tramite.value === tramiteExpected
        )
      },
      {
        officeSelector: SEL.officeSelect,
        officeExpected: officeValue,
        tramiteSelector: SEL.policiaTramiteSelect,
        tramiteExpected: SEL.nieTramiteValue
      },
      { timeout: 3000 }
    )
    .then(() => true)
    .catch(() => false)
}

interface ButtonLabelRule {
  mustMatch?: RegExp
  mustNotMatch?: RegExp
}

async function findActionButton(
  page: Page,
  selector: string,
  rule: ButtonLabelRule
): Promise<Locator | null> {
  const candidates = page.locator(selector)
  const count = await candidates.count().catch(() => 0)
  const matches: Locator[] = []

  for (let index = 0; index < count; index += 1) {
    const candidate = candidates.nth(index)
    const visible = await candidate.isVisible().catch(() => false)
    const enabled = await candidate.isEnabled().catch(() => false)
    if (!visible || !enabled) continue

    const value = (await candidate.getAttribute('value').catch(() => null)) ?? ''
    const text = (await candidate.innerText().catch(() => '')) ?? ''
    const label = `${value} ${text}`.trim()
    if (label.length === 0) continue
    if (rule.mustMatch && !rule.mustMatch.test(label)) continue
    if (rule.mustNotMatch && rule.mustNotMatch.test(label)) continue
    matches.push(candidate)
  }

  return matches.length === 1 ? matches[0] : null
}

async function assertFormValid(page: Page, stage: string): Promise<void> {
  const state = await page
    .evaluate((scopeSelector) => {
      const scoped = document.querySelector(scopeSelector) as HTMLElement | null
      const form = scoped?.closest('form')
      if (!form) {
        return {
          formFound: false,
          invalidIds: [] as string[],
          nameHasDigits: false,
          nameHasSpecialChars: false
        }
      }

      const invalidIds = Array.from(form.querySelectorAll(':invalid'))
        .filter((element) => {
          const input = element as HTMLInputElement
          return !(
            input.id === 'txtDesCitado' &&
            input.validity.patternMismatch &&
            !input.validity.valueMissing
          )
        })
        .map((element) => (element as HTMLElement).id)
        .filter((id) => id.length > 0)

      const name = form.querySelector('#txtDesCitado') as HTMLInputElement | null
      const nameValue = name?.value ?? ''

      return {
        formFound: true,
        invalidIds,
        nameHasDigits: /\d/.test(nameValue),
        nameHasSpecialChars: /[!¿¡@#$%^&*()_+=\[\]{};':"\\|,.<>\/?]+/.test(nameValue)
      }
    }, SEL.documentNumber)
    .catch(() => ({
      formFound: false,
      invalidIds: [] as string[],
      nameHasDigits: false,
      nameHasSpecialChars: false
    }))

  if (!state.formFound) {
    throw new TimeoutError(stage, 'No se ha encontrado el formulario de datos personales.')
  }
  if (state.nameHasDigits || state.nameHasSpecialChars) {
    throw new TimeoutError(
      stage,
      'El nombre y apellidos no puede contener números ni caracteres especiales.'
    )
  }
  if (state.invalidIds.length > 0) {
    throw new TimeoutError(
      stage,
      `El formulario no supera la validación. Revisa los campos: ${state.invalidIds.join(', ') || 'desconocidos'}.`
    )
  }
}

async function fillAndBlur(
  page: Page,
  selector: string,
  value: string,
  stage: string
): Promise<void> {
  const field = page.locator(selector)
  await field.fill(value)
  await field.press('Tab')
  const actual = await field.inputValue()
  if (actual !== value) {
    throw new TimeoutError(stage, 'Un campo obligatorio no conserva el valor introducido.')
  }
}

export async function runProvinceSelection(page: Page): Promise<void> {
  await selectStableValue(page, SEL.provinceSelect, SEL.madridOptionValue)
  await page.locator(SEL.acceptButton).click()
}

export async function runOfficeProcedureSelection(
  page: Page,
  officeValue: string
): Promise<void> {
  let applied = false

  for (let attempt = 0; attempt < 3 && !applied; attempt += 1) {
    await selectStableValue(page, SEL.officeSelect, officeValue)
    await selectStableValue(page, SEL.policiaTramiteSelect, SEL.nieTramiteValue)
    applied = await bothSelectionsApplied(page, officeValue)
  }

  if (!applied) {
    throw new TimeoutError(
      'office-procedure-selection',
      'No se han podido fijar la oficina y el trámite en el portal.'
    )
  }

  await page.locator(SEL.acceptButton).click()
}

export async function runProcedureInfo(page: Page): Promise<void> {
  await page.locator(SEL.enterButton).click()
}

export async function applyDocumentType(
  page: Page,
  documentType: ProcedureApplicantData['documentType']
): Promise<void> {
  const radio = documentType === 'DNI' ? SEL.documentTypeDni : SEL.documentTypePassport
  const expected = documentType === 'DNI' ? { maxLength: 9, title: 'D.N.I.' } : { maxLength: 14, title: 'PASAPORTE' }

  await page.locator(radio).check()
  await page.locator(radio).press('Tab')

  try {
    await page.waitForFunction(
      ({ radioSelector, documentSelector, maxLength, title }) => {
        const selected = document.querySelector(radioSelector) as HTMLInputElement | null
        const input = document.querySelector(documentSelector) as HTMLInputElement | null
        if (!selected?.checked || !input || input.maxLength !== maxLength) return false
        const currentTitle = (input.getAttribute('title') ?? '').trim().toUpperCase()
        return currentTitle === '' || currentTitle.includes(title)
      },
      {
        radioSelector: radio,
        documentSelector: SEL.documentNumber,
        maxLength: expected.maxLength,
        title: expected.title
      },
      { timeout: 10000 }
    )
  } catch {
    throw new TimeoutError(
      'personal-data',
      'El campo de documento no se ha adaptado al tipo de documento seleccionado.'
    )
  }
}

export async function selectNationality(page: Page, code: string): Promise<void> {
  const select = page.locator(SEL.nationalitySelect)
  try {
    await select.selectOption(code)
    await select.press('Tab')
    await page.waitForFunction(
      ({ selector, expected }) => {
        const element = document.querySelector(selector) as HTMLSelectElement | null
        return element !== null && element.value === expected
      },
      { selector: SEL.nationalitySelect, expected: code },
      { timeout: 10000 }
    )
  } catch {
    throw new TimeoutError(
      'personal-data',
      'El país de nacionalidad del perfil no está disponible en el portal. Actualiza el listado de países.'
    )
  }
}

export async function fillPersonalDataFields(
  page: Page,
  applicant: ProcedureApplicantData
): Promise<void> {
  await applyDocumentType(page, applicant.documentType)
  await fillAndBlur(page, SEL.documentNumber, applicant.documentNumber.trim(), 'personal-data')
  await fillAndBlur(page, SEL.fullName, applicant.fullName.trim(), 'personal-data')
  await fillAndBlur(page, SEL.birthYear, String(applicant.birthYear), 'personal-data')
  await selectNationality(page, applicant.nationalityCode)
}

export async function assertNoUnknownRequiredFields(page: Page): Promise<void> {
  const unknown = await findUnknownRequiredFields(page, PERSONAL_DATA_KNOWN_FIELDS)
  if (unknown.length > 0) {
    throw new UnknownRequiredFieldError(unknown)
  }
}

export async function runPersonalData(
  page: Page,
  applicant: ProcedureApplicantData
): Promise<void> {
  await fillPersonalDataFields(page, applicant)
  await assertNoUnknownRequiredFields(page)
  await assertFormValid(page, 'personal-data')

  const advance = await findActionButton(page, SEL.personalDataSubmitButton, {
    mustNotMatch: /solicitar\s+cita/i
  })
  if (!advance) {
    throw new TimeoutError(
      'personal-data',
      'No se ha encontrado el botón de avance de datos personales.'
    )
  }

  await page.bringToFront().catch(() => undefined)
  await page.evaluate(() => window.dispatchEvent(new Event('resize'))).catch(() => undefined)
  await advance.scrollIntoViewIfNeeded()
  await advance.click()
  await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => undefined)
}

export async function isPersonalDataAdvanceVisible(page: Page): Promise<boolean> {
  return (
    (await findActionButton(page, SEL.personalDataSubmitButton, {
      mustNotMatch: /solicitar\s+cita/i
    })) !== null
  )
}

export async function runAppointmentRequest(page: Page): Promise<void> {
  requestBaselines.set(page, {
    url: page.url(),
    windowCount: page.context().pages().filter((candidate) => !candidate.isClosed()).length
  })

  const request = await findActionButton(page, SEL.requestAppointmentButton, {
    mustMatch: /solicitar\s+cita/i
  })
  if (!request) {
    throw new TimeoutError(
      'appointment-request',
      'No se ha encontrado el botón «Solicitar Cita» en la pantalla actual.'
    )
  }
  await request.click()
}

export async function isRequestButtonVisible(page: Page): Promise<boolean> {
  return (
    (await findActionButton(page, SEL.requestAppointmentButton, {
      mustMatch: /solicitar\s+cita/i
    })) !== null
  )
}
