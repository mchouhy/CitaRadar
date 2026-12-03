export const MADRID_NIE_SELECTORS = {
  provinceSelect: 'select#form',
  madridOptionValue: '/icpplustiem/citar?p=28&locale=es',
  acceptButton: 'input#btnAceptar',
  backButton: 'input#btnVolver',
  officeSelect: 'select#sede',
  defaultOfficeValue: '99',
  extrajeriaTramiteSelect: 'select[name="tramiteGrupo[0]"]',
  policiaTramiteSelect: 'select[name="tramiteGrupo[1]"]',
  nieTramiteValue: '4031',
  enterButton: 'input#btnEntrar',
  documentTypeDni: 'input#rdbTipoDocDni',
  documentTypePassport: 'input#rdbTipoDocPas',
  documentNumber: 'input#txtIdCitado',
  fullName: 'input#txtDesCitado',
  birthYear: 'input#txtAnnoCitado',
  nationalitySelect: 'select#txtPaisNac',
  personalDataSubmitButton: 'input#btnEnviar',
  requestAppointmentButton: 'input#btnEnviar',
  noAppointmentsMessage: 'p.mf-msg__info',
  portalErrorText: '.mf-msg__error, .alert, [role="alert"]'
} as const

export const PERSONAL_DATA_KNOWN_FIELDS = [
  'rdbTipoDocDni',
  'rdbTipoDocPas',
  'txtIdCitado',
  'txtDesCitado',
  'txtAnnoCitado',
  'txtPaisNac'
] as const
