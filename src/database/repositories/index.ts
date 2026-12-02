import type { AppDatabase } from '../connection'
import type { SecretCipher } from '../crypto/cipher'
import { ApplicantRepository } from './applicant.repository'
import { CheckRepository } from './check.repository'
import { MonitoringRepository } from './monitoring.repository'
import { ProcedureRepository } from './procedure.repository'
import { SettingsRepository } from './settings.repository'

export interface Repositories {
  applicants: ApplicantRepository
  monitorings: MonitoringRepository
  checks: CheckRepository
  procedures: ProcedureRepository
  settings: SettingsRepository
}

export function createRepositories(db: AppDatabase, cipher: SecretCipher): Repositories {
  return {
    applicants: new ApplicantRepository(db, cipher),
    monitorings: new MonitoringRepository(db),
    checks: new CheckRepository(db),
    procedures: new ProcedureRepository(db),
    settings: new SettingsRepository(db)
  }
}

export {
  ApplicantRepository,
  CheckRepository,
  MonitoringRepository,
  ProcedureRepository,
  SettingsRepository
}
