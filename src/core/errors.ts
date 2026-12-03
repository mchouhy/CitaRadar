export type AppErrorCode =
  | 'SCREEN_NOT_RECOGNIZED'
  | 'TIMEOUT'
  | 'NAVIGATION_ERROR'
  | 'SESSION_EXPIRED'
  | 'CAPTCHA'
  | 'BLOCKED'
  | 'VALIDATION_ERROR'
  | 'UNKNOWN_REQUIRED_FIELD'
  | 'ONLY_ONE_SESSION'
  | 'BROWSER_OPEN'
  | 'NOT_FOUND'
  | 'BROWSER_ERROR'
  | 'INTERNAL'

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly details: Record<string, unknown>

  constructor(code: AppErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }
}

export class ScreenNotRecognizedError extends AppError {
  readonly stage: string
  readonly url: string
  readonly screenshotPath: string | null

  constructor(stage: string, url: string, screenshotPath: string | null) {
    super(
      'SCREEN_NOT_RECOGNIZED',
      'No se ha podido reconocer la pantalla esperada del portal.',
      { stage, url }
    )
    this.name = 'ScreenNotRecognizedError'
    this.stage = stage
    this.url = url
    this.screenshotPath = screenshotPath
  }
}

export class TimeoutError extends AppError {
  constructor(stage: string, message = 'Se ha agotado el tiempo de espera.') {
    super('TIMEOUT', message, { stage })
    this.name = 'TimeoutError'
  }
}

export class NavigationError extends AppError {
  constructor(message = 'No se ha podido navegar en el portal.', details: Record<string, unknown> = {}) {
    super('NAVIGATION_ERROR', message, details)
    this.name = 'NavigationError'
  }
}

export class SessionExpiredError extends AppError {
  constructor() {
    super('SESSION_EXPIRED', 'La sesión del portal ha expirado.')
    this.name = 'SessionExpiredError'
  }
}

export class CaptchaDetectedError extends AppError {
  constructor() {
    super('CAPTCHA', 'Se ha detectado un CAPTCHA o verificación anti-automatización.')
    this.name = 'CaptchaDetectedError'
  }
}

export class BlockedError extends AppError {
  constructor(message = 'El portal muestra indicios de bloqueo o límite de peticiones.') {
    super('BLOCKED', message)
    this.name = 'BlockedError'
  }
}

export class UnknownRequiredFieldError extends AppError {
  readonly fields: string[]

  constructor(fields: string[]) {
    super(
      'UNKNOWN_REQUIRED_FIELD',
      'El portal ha mostrado campos obligatorios no contemplados en el perfil.',
      { fields }
    )
    this.name = 'UnknownRequiredFieldError'
    this.fields = fields
  }
}

export class OnlyOneSessionError extends AppError {
  constructor() {
    super(
      'ONLY_ONE_SESSION',
      'Ya hay una monitorización activa. Deténla antes de iniciar otra sesión contra el portal.'
    )
    this.name = 'OnlyOneSessionError'
  }
}

export function getErrorCode(error: unknown): AppErrorCode {
  if (error instanceof AppError) return error.code
  return 'INTERNAL'
}

export function getSafeErrorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message
  return 'Ha ocurrido un error interno.'
}
