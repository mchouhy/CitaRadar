# Madrid · Policía Nacional · POLICIA-ASIGNACIÓN DE N.I.E.

Procedimiento inicial de CitaRadar para el portal ICP Plus.

| Parámetro | Valor |
|---|---|
| Provincia | Madrid |
| Organismo | Policía Nacional |
| Trámite | POLICIA-ASIGNACIÓN DE N.I.E. |
| Código ICP | `4031` |
| Oficina | Cualquier oficina (`99`) |
| Entrada | `https://icp.administracionelectronica.gob.es/icpplus/index.html` |
| Implementación | `src/procedures/madrid/policia-asignacion-nie/` |

> Los selectores y textos fueron confirmados manualmente sobre el portal. La automatización está **validada contra el portal real hasta el formulario de datos personales** mediante `tests/manual/portal-smoke.test.ts`; no se ha rellenado ni enviado el formulario real. El resto del flujo se cubre con HTML simulado en `tests/fixtures`. El portal puede cambiar sin previo aviso.

## Flujo

```text
Entrada
  → Selección de provincia (Madrid)
  → Selección de oficina (99) y trámite (4031)
  → Información del procedimiento
  → Datos personales del solicitante
  → Solicitud de cita
      → Mensaje de ausencia de citas
      → Pantalla distinta / nueva pestaña / cambio de URL
```

El flujo **no** selecciona fecha, hora, oficina concreta ni confirma ninguna reserva. Al detectar posible disponibilidad, el motor se detiene y deja el navegador abierto.

## Selectores

| Elemento | Selector | Uso |
|---|---|---|
| Provincia | `select#form` | Seleccionar Madrid y aceptar |
| Oficina | `select#sede` | Seleccionar cualquier oficina (`99`) |
| Trámite | `select[name="tramiteGrupo[1]"]` | Seleccionar código `4031` |
| Aceptar | `input#btnAceptar` | Avanzar en provincia, oficina y trámite |
| Entrar | `input#btnEntrar` | Entrar al formulario |
| D.N.I. | `input#rdbTipoDocDni` | Seleccionar tipo de documento |
| Pasaporte | `input#rdbTipoDocPas` | Seleccionar tipo de documento |
| Documento | `input#txtIdCitado` | Número de documento |
| Nombre | `input#txtDesCitado` | Nombre y apellidos |
| Año | `input#txtAnnoCitado` | Año de nacimiento |
| Nacionalidad | `select#txtPaisNac` | País de nacimiento |
| Avance datos personales | `input#btnEnviar` | Avanzar desde datos personales; se excluye “Solicitar Cita” |
| Solicitar cita | `input#btnEnviar` | Solicitar cita; debe contener el texto/valor “Solicitar Cita” |
| Mensaje | `p.mf-msg__info` | Detectar ausencia de citas |

`input#btnEnviar` se repite en varias pantallas. La automatización no usa solo el id: comprueba visibilidad, estado habilitado y texto/valor del botón para distinguir el avance de datos personales del botón “Solicitar Cita”.

Los selectores viven en `selectors.ts` dentro de la carpeta del procedimiento. Cualquier cambio debe ir acompañado de un fixture y una prueba.

## Reglas de decisión

| Señal | Resultado |
|---|---|
| `p.mf-msg__info` contiene “no hay citas” o “no quedan citas” | `no_appointments` |
| Nueva pestaña tras solicitar | `availability` (posible) |
| URL distinta a la de solicitud | `availability` (posible) |
| Botón de solicitud ya no visible | `availability` (posible) |
| CAPTCHA o verificación anti-automatización | `captcha` → intervención manual |
| Indicios de bloqueo o límite, o HTTP `403`/`429` al entrar | `blocked` → intervención manual |
| Error de navegación o red al cargar el portal | `navigation_error` → intervención manual |
| Sesión expirada | `session_expired` → intervención manual |
| Pantalla no reconocida | `unknown_screen` → captura y parada |
| Campo obligatorio no contemplado | `unknown_screen` sin guardar valores |

La detección de disponibilidad es deliberadamente conservadora: ante una señal ambigua se prefiere parar y avisar antes que continuar automatizando.

Tras una detección de disponibilidad, un error de navegación, un CAPTCHA o un bloqueo, el navegador se conserva abierto para revisión. Para iniciar otra monitorización o actualizar el listado de países hay que cerrarlo desde la interfaz; así no se destruye la sesión que la persona usuaria esté revisando manualmente. Al cerrarlo, la monitorización conservada pasa a estado detenido. Si la aplicación se interrumpe, las monitorizaciones que habían quedado en ejecución, espera o con sesión conservada se reconcilian como detenidas al arrancar.

## Datos del solicitante

- Nombre completo (sin dígitos).
- Tipo de documento: `DNI` o `PASSPORT`.
- Número de documento (máximo 9 para D.N.I., 14 para pasaporte).
- Año de nacimiento entre 1900 y el año actual.
- Nacionalidad seleccionada por código y etiqueta del `select`.

El campo de documento se adapta antes de rellenar: `maxlength` y `title` se validan tras cambiar el radio. Si el portal no refleja el cambio, la etapa falla y no se envía el formulario.

`#txtDesCitado` declara en el portal `pattern="[a-zA-Z]*"`, pero su validación JavaScript permite espacios, acentos y guiones. CitaRadar no aplica ese patrón nativo: exige que el campo tenga valor y replica las reglas del portal, rechazando dígitos y caracteres como `!¿¡@#$%^&*()_+=[]{};':"|,.<>/?`. El fixture de pruebas reproduce el mismo `pattern` para evitar regresiones.

## Nacionalidades

`NationalityService` puede abrir una sesión de navegador independiente, recorrer el flujo de datos personales y extraer las opciones de `select#txtPaisNac`. No guarda datos de solicitantes ni envía formularios.

## Pruebas

```powershell
npm run playwright:install
npm test
```

Smoke real opcional, sin rellenar ni enviar datos personales:

```powershell
$env:PORTAL_SMOKE='1'; npx vitest run tests/manual/portal-smoke.test.ts
```

Fixtures relevantes:

- `tests/fixtures/province.html`
- `tests/fixtures/office.html`
- `tests/fixtures/info.html`
- `tests/fixtures/personal-data.html`
- `tests/fixtures/appointment-request.html`
- `tests/fixtures/no-appointments.html`
- `tests/fixtures/captcha.html`
- `tests/fixtures/unknown.html`

## Limitaciones conocidas

- El flujo real se ha validado hasta el formulario de datos personales; falta la validación manual del envío y del resultado de “Solicitar Cita”.
- No se automatiza la reserva ni la selección de fecha/hora.
- Un CAPTCHA, bloqueo o pantalla nueva detiene la monitorización; no se intenta evadir.
- El portal rechaza Chromium en modo headless con HTTP `403`; la app debe usar navegador visible.
- El portal puede requerir ajustes de tiempos o selectores.
- Los navegadores de Playwright no se empaquetan todavía con el instalador.
- El perfil de navegador se guarda por monitorización en el directorio de datos de la app.

## Checklist ante cambios del portal

1. Reproducir la pantalla manualmente y anotar el HTML relevante.
2. Actualizar selector o texto en `selectors.ts`/`screens.ts`.
3. Añadir o ajustar un fixture en `tests/fixtures`.
4. Actualizar la prueba correspondiente.
5. Ejecutar `npm run typecheck` y `npm test`.
6. Documentar el cambio y la fecha de verificación manual.
