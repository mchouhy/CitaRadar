import type { Page } from 'playwright'
import type {
  ApplicantFieldRequirement,
  DocumentType,
  NationalityOption,
  ProcedureOptions,
  ProcedureSummary
} from '@shared/types'
import type { Logger } from '@core/logger'

export interface ScreenDefinition {
  id: string
  description: string
  detect(page: Page): Promise<boolean>
}

export interface ProcedureApplicantData {
  fullName: string
  documentType: DocumentType
  documentNumber: string
  birthYear: number
  nationalityCode: string
  nationalityLabel: string
}

export interface StageContext {
  applicant: ProcedureApplicantData
  options: ProcedureOptions
  logger: Logger
  artifactsDir: string
  procedureId: string
}

export interface ProcedureStage {
  id: string
  description: string
  screen: ScreenDefinition
  run(page: Page, context: StageContext): Promise<void>
}

export interface ProcedureMetadata {
  id: string
  name: string
  description: string
  province: string
  organism: string
  procedureName: string
  procedureCode: string
  entryUrl: string
}

export type ProcedureOutcome =
  | { kind: 'no_appointments'; message: string }
  | {
      kind: 'availability'
      message: string
      confidence: 'possible' | 'confirmed'
      url: string
    }
  | { kind: 'unknown_screen'; message: string; url: string }
  | { kind: 'captcha'; message: string; url: string }
  | { kind: 'blocked'; message: string; url: string }
  | { kind: 'session_expired'; message: string; url: string }

export interface ProcedureDefinition {
  metadata: ProcedureMetadata
  requiredApplicantFields: ApplicantFieldRequirement[]
  defaultOptions: ProcedureOptions
  stages: ProcedureStage[]
  nationalityStageCount?: number
  detectOutcome(
    page: Page,
    context: StageContext,
    options?: { timeoutMs?: number }
  ): Promise<ProcedureOutcome>
  collectNationalities?(page: Page): Promise<NationalityOption[]>
}

export function toProcedureSummary(definition: ProcedureDefinition): ProcedureSummary {
  return {
    id: definition.metadata.id,
    name: definition.metadata.name,
    description: definition.metadata.description,
    province: definition.metadata.province,
    organism: definition.metadata.organism,
    procedureName: definition.metadata.procedureName,
    procedureCode: definition.metadata.procedureCode,
    defaultOffice: { value: definition.defaultOptions.officeValue, label: 'Cualquier oficina' },
    requiredFields: definition.requiredApplicantFields
  }
}
