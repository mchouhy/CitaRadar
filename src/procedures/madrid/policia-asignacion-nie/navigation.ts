import type { Page } from 'playwright'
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

async function isVisible(page: Page, selector: string): Promise<boolean> {
  try {
    return await page.locator(selector).first().isVisible()
  } catch {
    return false
  }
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
  const radio =
    documentType === 'DNI' ? SEL.documentTypeDni : SEL.documentTypePassport
  const expected =
    documentType === 'DNI'
      ? { maxLength: 9, title: 'D.N.I.' }
      : { maxLength: 14, title: 'PASAPORTE' }

  await page.locator(radio).check()

  try {
    await page.waitForFunction(
      ({ selector, maxLength, title }) => {
        const input = document.querySelector(selector) as HTMLInputElement | null
        if (!input) return false
        const currentTitle = (input.getAttribute('title') ?? '').trim().toUpperCase()
        return input.maxLength === maxLength && currentTitle.includes(title)
      },
      { selector: SEL.documentNumber, maxLength: expected.maxLength, title: expected.title },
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
  await page.locator(SEL.documentNumber).fill(applicant.documentNumber.trim())
  await page.locator(SEL.fullName).fill(applicant.fullName.trim())
  await page.locator(SEL.birthYear).fill(String(applicant.birthYear))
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
  await page.locator(SEL.acceptButton).click()
}

export async function runAppointmentRequest(page: Page): Promise<void> {
  requestBaselines.set(page, {
    url: page.url(),
    windowCount: page.context().pages().filter((candidate) => !candidate.isClosed()).length
  })
  await page.locator(SEL.requestAppointmentButton).click()
}

export async function isRequestButtonVisible(page: Page): Promise<boolean> {
  return isVisible(page, SEL.requestAppointmentButton)
}
