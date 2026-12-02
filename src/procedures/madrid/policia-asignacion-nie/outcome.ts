import type { Page } from 'playwright'
import { sleep, safeUrl } from '@core/async'
import { detectBlockingState } from '@core/automation/screen'
import type { StageContext, ProcedureOutcome } from '@procedures/contract'
import { isNoAppointmentsScreen } from './screens'
import { getRequestBaseline, isRequestButtonVisible } from './navigation'

export interface OutcomeSignals {
  noAppointmentsVisible: boolean
  requestButtonVisible: boolean
  urlChanged: boolean
  newPageOpened: boolean
}

export const MESSAGES = {
  noAppointments: 'En este momento no hay citas disponibles.',
  availability:
    'Se ha detectado una pantalla distinta a la de ausencia de citas. Puede haber disponibilidad y requiere revisión manual.',
  unknown:
    'La pantalla posterior a la solicitud de cita no se ha podido identificar. No se han pulsado más botones.'
} as const

export function classifyOutcomeSignals(
  signals: OutcomeSignals,
  url: string
): ProcedureOutcome | null {
  if (signals.noAppointmentsVisible) {
    return { kind: 'no_appointments', message: MESSAGES.noAppointments }
  }

  if (signals.newPageOpened || signals.urlChanged || !signals.requestButtonVisible) {
    return {
      kind: 'availability',
      confidence: 'possible',
      message: MESSAGES.availability,
      url
    }
  }

  return null
}

function blockingOutcome(
  kind: 'captcha' | 'blocked' | 'session_expired',
  url: string
): ProcedureOutcome {
  if (kind === 'captcha') {
    return {
      kind,
      message: 'Se ha detectado un CAPTCHA o verificación de seguridad. La sesión queda detenida.',
      url
    }
  }
  if (kind === 'blocked') {
    return {
      kind,
      message: 'El portal muestra indicios de bloqueo o límite de peticiones.',
      url
    }
  }
  return { kind, message: 'La sesión del portal ha expirado.', url }
}

export async function detectMadridNieOutcome(
  page: Page,
  _context: StageContext,
  options?: { timeoutMs?: number }
): Promise<ProcedureOutcome> {
  const timeoutMs = options?.timeoutMs ?? 20000
  const baseline = getRequestBaseline(page) ?? {
    url: page.url(),
    windowCount: page.context().pages().filter((candidate) => !candidate.isClosed()).length
  }

  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const currentUrl = safeUrl(page.url())

    const blocking = await detectBlockingState(page)
    if (blocking) return blockingOutcome(blocking, currentUrl)

    const noAppointmentsVisible = await isNoAppointmentsScreen(page)
    if (noAppointmentsVisible) {
      return { kind: 'no_appointments', message: MESSAGES.noAppointments }
    }

    const requestButtonVisible = await isRequestButtonVisible(page)
    const openPages = page.context().pages().filter((candidate) => !candidate.isClosed())
    const urlChanged = page.url() !== baseline.url
    const newPageOpened = openPages.length > baseline.windowCount

    if (urlChanged || newPageOpened) {
      await sleep(1200)
      if (await isNoAppointmentsScreen(page)) {
        return { kind: 'no_appointments', message: MESSAGES.noAppointments }
      }
      return {
        kind: 'availability',
        confidence: 'possible',
        message: MESSAGES.availability,
        url: safeUrl(page.url()) || currentUrl
      }
    }

    if (!requestButtonVisible) {
      await sleep(900)
      if (await isNoAppointmentsScreen(page)) {
        return { kind: 'no_appointments', message: MESSAGES.noAppointments }
      }
      if (!(await isRequestButtonVisible(page))) {
        return {
          kind: 'availability',
          confidence: 'possible',
          message: MESSAGES.availability,
          url: safeUrl(page.url()) || currentUrl
        }
      }
    }

    await sleep(400)
  }

  if (await isNoAppointmentsScreen(page)) {
    return { kind: 'no_appointments', message: MESSAGES.noAppointments }
  }

  if (await isRequestButtonVisible(page)) {
    return { kind: 'unknown_screen', message: MESSAGES.unknown, url: safeUrl(page.url()) }
  }

  return {
    kind: 'availability',
    confidence: 'possible',
    message: MESSAGES.availability,
    url: safeUrl(page.url())
  }
}

export function isNoAppointmentsMessage(text: string): boolean {
  return /no\s+hay\s+citas\s+disponibles/i.test(text)
}
