import type { Page } from 'playwright'
import type { ScreenDefinition } from '@procedures/contract'
import { MADRID_NIE_SELECTORS as SEL } from './selectors'
import { isPersonalDataAdvanceVisible, isRequestButtonVisible } from './navigation'

async function isVisible(page: Page, selector: string): Promise<boolean> {
  try {
    return await page.locator(selector).first().isVisible()
  } catch {
    return false
  }
}

export async function isProvinceSelectionScreen(page: Page): Promise<boolean> {
  if (!(await isVisible(page, SEL.provinceSelect))) return false
  try {
    const hasMadrid = await page
      .locator(`${SEL.provinceSelect} option[value="${SEL.madridOptionValue}"]`)
      .count()
    return hasMadrid > 0
  } catch {
    return false
  }
}

export async function isOfficeProcedureScreen(page: Page): Promise<boolean> {
  const hasOffice = await isVisible(page, SEL.officeSelect)
  const hasTramite = await isVisible(page, SEL.policiaTramiteSelect)
  return hasOffice && hasTramite
}

export async function isProcedureInfoScreen(page: Page): Promise<boolean> {
  return isVisible(page, SEL.enterButton)
}

export async function isPersonalDataScreen(page: Page): Promise<boolean> {
  const hasDocument = await isVisible(page, SEL.documentNumber)
  const hasName = await isVisible(page, SEL.fullName)
  const hasNationality = await isVisible(page, SEL.nationalitySelect)
  return hasDocument && hasName && hasNationality && (await isPersonalDataAdvanceVisible(page))
}

export async function isAppointmentRequestScreen(page: Page): Promise<boolean> {
  return isRequestButtonVisible(page)
}

export async function isNoAppointmentsScreen(page: Page): Promise<boolean> {
  const messages = page.locator(SEL.noAppointmentsMessage)
  const count = await messages.count().catch(() => 0)
  const visibleTexts: string[] = []

  for (let index = 0; index < count; index += 1) {
    const message = messages.nth(index)
    if (!(await message.isVisible().catch(() => false))) continue
    visibleTexts.push((await message.innerText().catch(() => '')) ?? '')
  }

  if (visibleTexts.length === 0) return false
  const text = visibleTexts.join(' ')
  const noAppointments = /no\s+hay\s+citas\s+disponibles|no\s+quedan\s+citas\s+disponibles/i.test(
    text
  )
  if (noAppointments) return true

  const upcoming = /en\s+breve.*nuevas\s+citas/i.test(text)
  return upcoming && !(await isRequestButtonVisible(page))
}

export const screens = {
  provinceSelection: {
    id: 'province-selection',
    description: 'Selección de provincia',
    detect: isProvinceSelectionScreen
  },
  officeProcedure: {
    id: 'office-procedure-selection',
    description: 'Selección de oficina y trámite',
    detect: isOfficeProcedureScreen
  },
  procedureInfo: {
    id: 'procedure-info',
    description: 'Información del procedimiento',
    detect: isProcedureInfoScreen
  },
  personalData: {
    id: 'personal-data',
    description: 'Datos personales del solicitante',
    detect: isPersonalDataScreen
  },
  appointmentRequest: {
    id: 'appointment-request',
    description: 'Solicitud de cita',
    detect: isAppointmentRequestScreen
  }
} satisfies Record<string, ScreenDefinition>
