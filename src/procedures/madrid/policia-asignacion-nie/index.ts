import type { ApplicantFieldRequirement, NationalityOption } from '@shared/types'
import { PROCEDURE_IDS, PORTAL } from '@shared/constants'
import type { ProcedureDefinition } from '@procedures/contract'
import { screens } from './screens'
import { detectMadridNieOutcome } from './outcome'
import { scrapeNationalities } from './nationalities'
import {
  runAppointmentRequest,
  runOfficeProcedureSelection,
  runPersonalData,
  runProcedureInfo,
  runProvinceSelection
} from './navigation'
import { MADRID_NIE_SELECTORS as SEL } from './selectors'

export const madridNieRequiredFields: ApplicantFieldRequirement[] = [
  { key: 'fullName', label: 'Nombre y apellidos', required: true },
  { key: 'documentType', label: 'Tipo de documento', required: true },
  { key: 'documentNumber', label: 'Número de documento', required: true },
  { key: 'birthYear', label: 'Año de nacimiento', required: true },
  { key: 'nationalityCode', label: 'País de nacionalidad', required: true }
]

export const madridPoliciaNieProcedure: ProcedureDefinition = {
  metadata: {
    id: PROCEDURE_IDS.madridNie,
    name: 'Madrid · Policía Nacional · Asignación de N.I.E.',
    description:
      'Comprueba la disponibilidad de citas para la asignación de N.I.E. en cualquier oficina de Madrid.',
    province: 'Madrid',
    organism: 'Policía Nacional',
    procedureName: 'POLICIA-ASIGNACIÓN DE N.I.E.',
    procedureCode: '4031',
    entryUrl: PORTAL.entryUrl
  },
  requiredApplicantFields: madridNieRequiredFields,
  defaultOptions: { officeValue: SEL.defaultOfficeValue },
  nationalityStageCount: 3,
  stages: [
    {
      id: 'province-selection',
      description: 'Seleccionar la provincia de Madrid',
      screen: screens.provinceSelection,
      run: (page) => runProvinceSelection(page)
    },
    {
      id: 'office-procedure-selection',
      description: 'Seleccionar oficina y trámite de Policía Nacional',
      screen: screens.officeProcedure,
      run: (page, context) => runOfficeProcedureSelection(page, context.options.officeValue)
    },
    {
      id: 'procedure-info',
      description: 'Entrar en la información del procedimiento',
      screen: screens.procedureInfo,
      run: (page) => runProcedureInfo(page)
    },
    {
      id: 'personal-data',
      description: 'Completar los datos personales del solicitante',
      screen: screens.personalData,
      run: (page, context) => runPersonalData(page, context.applicant)
    },
    {
      id: 'appointment-request',
      description: 'Solicitar la cita para comprobar disponibilidad',
      screen: screens.appointmentRequest,
      run: (page) => runAppointmentRequest(page)
    }
  ],
  detectOutcome: (page, context, options) => detectMadridNieOutcome(page, context, options),
  collectNationalities: (page): Promise<NationalityOption[]> => scrapeNationalities(page)
}
