import type { Page } from 'playwright'
import type { ScreenDefinition } from '@procedures/contract'
import { sleep } from '@core/async'

export type BlockingState = 'captcha' | 'blocked' | 'session_expired' | null

const BLOCKED_PATTERN =
  /demasiadas\s+(solicitudes|peticiones)|acceso\s+(ha\s+sido\s+)?bloqueado|bloqueo\s+temporal|too\s+many\s+requests|ha\s+realizado\s+demasiadas/i
const SESSION_PATTERN =
  /sesi[oó]n\s+(ha\s+)?(expirado|caducado|no\s+v[aá]lida)|vuelva\s+a\s+iniciar\s+la\s+sesi[oó]n/i
const CAPTCHA_PATTERN =
  /no\s+soy\s+un\s+robot|verificaci[oó]n\s+de\s+seguridad|introduce\s+el\s+c[oó]digo\s+(de\s+la\s+imagen|mostrado)/i
const PORTAL_ERROR_PATTERN =
  /intrusion\s+prevention|se\s+ha\s+producido\s+un\s+error|no\s+se\s+(ha|han)\s+podido|servicio\s+no\s+disponible|int[ée]ntelo\s+de\s+nuevo/i

async function readVisibleText(page: Page): Promise<string> {
  try {
    return await page.locator('body').innerText({ timeout: 1500 })
  } catch {
    return ''
  }
}

export async function hasCaptchaWidget(page: Page): Promise<boolean> {
  try {
    const count = await page
      .locator(
        'iframe[src*="captcha" i], iframe[src*="recaptcha" i], iframe[title*="captcha" i], .g-recaptcha, .h-captcha'
      )
      .count()
    return count > 0
  } catch {
    return false
  }
}

export async function detectBlockingState(page: Page): Promise<BlockingState> {
  const text = await readVisibleText(page)
  if (CAPTCHA_PATTERN.test(text) || (await hasCaptchaWidget(page))) return 'captcha'
  if (BLOCKED_PATTERN.test(text) || PORTAL_ERROR_PATTERN.test(text)) return 'blocked'
  if (SESSION_PATTERN.test(text)) return 'session_expired'
  return null
}

export interface WaitForScreenOptions {
  timeoutMs: number
  intervalMs?: number
}

export async function waitForScreen(
  page: Page,
  screen: ScreenDefinition,
  options: WaitForScreenOptions
): Promise<boolean> {
  const deadline = Date.now() + options.timeoutMs
  const interval = options.intervalMs ?? 300

  while (true) {
    const detected = await screen.detect(page).catch(() => false)
    if (detected) return true
    if (Date.now() >= deadline) return false
    await sleep(interval)
  }
}
