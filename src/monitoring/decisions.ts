import type { CheckOutcome } from '@shared/types'

export type OutcomeAction = 'continue' | 'stop_found' | 'needs_intervention' | 'retry'

export function decideNextAction(
  outcome: CheckOutcome,
  consecutiveErrors: number,
  maxConsecutiveErrors: number
): OutcomeAction {
  switch (outcome) {
    case 'no_appointments':
      return 'continue'
    case 'availability':
      return 'stop_found'
    case 'unknown_screen':
    case 'captcha':
    case 'blocked':
    case 'session_expired':
      return 'needs_intervention'
    case 'timeout':
    case 'navigation_error':
    case 'error':
      return consecutiveErrors >= maxConsecutiveErrors ? 'needs_intervention' : 'retry'
    default:
      return 'needs_intervention'
  }
}
