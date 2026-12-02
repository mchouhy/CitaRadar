export type DocumentType = 'DNI' | 'PASSPORT'

export interface NationalityOption {
  code: string
  label: string
}

export interface ApplicantInput {
  fullName: string
  documentType: DocumentType
  documentNumber: string
  birthYear: number
  nationalityCode: string
  nationalityLabel: string
}

export interface Applicant extends ApplicantInput {
  id: string
  createdAt: string
  updatedAt: string
}

export type ApplicantFieldKey = keyof ApplicantInput

export interface ApplicantFieldRequirement {
  key: ApplicantFieldKey
  label: string
  required: boolean
}

export interface OfficeOption {
  value: string
  label: string
}

export interface ProcedureOptions {
  officeValue: string
}

export type MonitoringStatus =
  | 'idle'
  | 'running'
  | 'waiting'
  | 'found'
  | 'stopped'
  | 'needs_intervention'
  | 'error'

export type CheckOutcome =
  | 'no_appointments'
  | 'availability'
  | 'unknown_screen'
  | 'navigation_error'
  | 'timeout'
  | 'session_expired'
  | 'captcha'
  | 'blocked'
  | 'error'

export interface MonitoringInput {
  applicantId: string
  procedureId: string
  officeValue: string
  intervalSeconds: number
}

export interface Monitoring extends MonitoringInput {
  id: string
  status: MonitoringStatus
  lastCheckAt: string | null
  lastOutcome: CheckOutcome | null
  lastError: string | null
  createdAt: string
  updatedAt: string
}

export interface MonitoringWithDetails extends Monitoring {
  applicantName: string
  applicantDocumentType: DocumentType
  procedureName: string
}

export interface CheckResult {
  id: string
  monitoringId: string
  outcome: CheckOutcome
  startedAt: string
  finishedAt: string
  message: string
  url: string | null
  stage: string | null
  screenshotPath: string | null
}

export interface RunnerStatus {
  monitoringId: string
  status: MonitoringStatus
  lastOutcome: CheckOutcome | null
  lastCheckAt: string | null
  nextCheckAt: string | null
  consecutiveErrors: number
}

export type BrowserChannel = 'chromium' | 'chrome' | 'msedge'

export interface AppSettings {
  defaultIntervalSeconds: number
  minIntervalSeconds: number
  maxIntervalSeconds: number
  browserChannel: BrowserChannel
  notificationsEnabled: boolean
}

export interface ProcedureSummary {
  id: string
  name: string
  description: string
  province: string
  organism: string
  procedureName: string
  procedureCode: string
  defaultOffice: OfficeOption
  requiredFields: ApplicantFieldRequirement[]
}

export interface MonitoringUpdate {
  monitoringId: string
  status: MonitoringStatus
  lastOutcome: CheckOutcome | null
  lastCheckAt: string | null
  nextCheckAt: string | null
  message: string
}

export interface AppNotification {
  title: string
  body: string
  kind: 'availability' | 'error' | 'info'
}

export interface ValidationIssue {
  field: ApplicantFieldKey | 'form'
  message: string
}

export interface ValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}

export const OUTCOME_LABELS: Record<CheckOutcome, string> = {
  no_appointments: 'Sin citas disponibles',
  availability: 'Citas disponibles',
  unknown_screen: 'Pantalla desconocida',
  navigation_error: 'Error de navegación',
  timeout: 'Tiempo de espera agotado',
  session_expired: 'Sesión expirada',
  captcha: 'CAPTCHA detectado',
  blocked: 'Acceso bloqueado',
  error: 'Error'
}

export const STATUS_LABELS: Record<MonitoringStatus, string> = {
  idle: 'Preparada',
  running: 'Comprobando',
  waiting: 'En espera',
  found: 'Citas encontradas',
  stopped: 'Detenida',
  needs_intervention: 'Requiere intervención',
  error: 'Error'
}
