import type { ProcedureSummary } from '@shared/types'
import type { ProcedureDefinition } from './contract'
import { toProcedureSummary } from './contract'
import { madridPoliciaNieProcedure } from './madrid/policia-asignacion-nie'

const procedures: ProcedureDefinition[] = [madridPoliciaNieProcedure]
const byId = new Map(procedures.map((procedure) => [procedure.metadata.id, procedure]))

export class ProcedureRegistry {
  get(id: string): ProcedureDefinition | null {
    return byId.get(id) ?? null
  }

  list(): ProcedureDefinition[] {
    return [...procedures]
  }

  summaries(): ProcedureSummary[] {
    return procedures.map(toProcedureSummary)
  }
}

export const procedureRegistry = new ProcedureRegistry()
