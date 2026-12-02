import { describe, expect, it } from 'vitest'
import { decideNextAction } from '@monitoring/decisions'

describe('decisiones de monitorización', () => {
  it('continúa esperando cuando no hay citas', () => {
    expect(decideNextAction('no_appointments', 0, 3)).toBe('continue')
  })

  it('detiene y conserva al detectar disponibilidad', () => {
    expect(decideNextAction('availability', 0, 3)).toBe('stop_found')
  })

  it('requiere intervención ante CAPTCHA, bloqueo o pantalla desconocida', () => {
    expect(decideNextAction('captcha', 0, 3)).toBe('needs_intervention')
    expect(decideNextAction('blocked', 0, 3)).toBe('needs_intervention')
    expect(decideNextAction('unknown_screen', 0, 3)).toBe('needs_intervention')
    expect(decideNextAction('session_expired', 0, 3)).toBe('needs_intervention')
  })

  it('reintenta errores transitorios hasta el máximo', () => {
    expect(decideNextAction('timeout', 0, 3)).toBe('retry')
    expect(decideNextAction('navigation_error', 2, 3)).toBe('retry')
    expect(decideNextAction('error', 3, 3)).toBe('needs_intervention')
  })
})
