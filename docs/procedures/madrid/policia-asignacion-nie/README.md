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

> Los selectores y textos fueron confirmados manualmente sobre el portal, pero la automatización **no se ha validado contra el portal real**. Las pruebas actuales usan HTML simulado en `tests/fixtures`. El portal puede cambiar sin previo aviso.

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
| Aceptar | `input#btnAceptar` | Avanzar entre pantallas |
| Entrar | `input#btnEntrar` | Entrar al formulario |
| D.N.I. | `input#rdbTipoDocDni` | Seleccionar tipo de documento |
| Pasaporte | `input#rdbTipoDocPas` | Seleccionar tipo de documento |
| Documento | `input#txtIdCitado` | Número de documento |
| Nombre | `input#txtDesCitado` | Nombre y apellidos |
| Año | `input#txtAnnoCitado` | Año de nacimiento |
| Nacionalidad | `select#txtPaisNac` | País de nacimiento |
| Enviar | `input#btnEnviar` | Solicitar cita |
| Mensaje | `p.mf-msg__info` | Detectar ausencia de citas |

Los selectores viven en `selectors.ts` dentro de la carpeta del procedimiento. Cualquier cambio debe ir acompañado de un fixture y una prueba.

## Reglas de decisión

| Señal | Resultado |
|---|---|
| `p.mf-msg__info` contiene “no hay citas” o “no quedan citas” | `no_appointments` |
| Nueva pestaña tras solicitar | `availability` (posible) |
| URL distinta a la de solicitud | `availability` (posible) |
| Botón de solicitud ya no visible | `availability` (posible) |
| CAPTCHA o verificación anti-automatización | `captcha` → intervención manual |
| Indicios de bloqueo o límite | `blocked` → intervención manual |
| Sesión expirada | `session_expired` → intervención manual |
| Pantalla no reconocida | `unknown_screen` → captura y parada |
| Campo obligatorio no contemplado | `unknown_screen` sin guardar valores |

La detección de disponibilidad es deliberadamente conservadora: ante una señal ambigua se prefiere parar y avisar antes que continuar automatizando.

Tras una detección de disponibilidad el navegador se conserva abierto. Para iniciar otra monitorización o actualizar el listado de países hay que cerrarlo desde la interfaz; así no se destruye la sesión que la persona usuaria esté revisando manualmente.

## Datos del solicitante

- Nombre completo (sin dígitos).
- Tipo de documento: `DNI` o `PASSPORT`.
- Número de documento (máximo 9 para D.N.I., 14 para pasaporte).
- Año de nacimiento entre 1900 y el año actual.
- Nacionalidad seleccionada por código y etiqueta del `select`.

El campo de documento se adapta antes de rellenar: `maxlength` y `title` se validan tras cambiar el radio. Si el portal no refleja el cambio, la etapa falla y no se envía el formulario.

## Nacionalidades

`NationalityService` puede abrir una sesión de navegador independiente, recorrer el flujo de datos personales y extraer las opciones de `select#txtPaisNac`. No guarda datos de solicitantes ni envía formularios.

## Pruebas

```powershell
npm run playwright:install
npm test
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

- No se ha ejecutado el flujo completo contra el portal real.
- No se automatiza la reserva ni la selección de fecha/hora.
- Un CAPTCHA, bloqueo o pantalla nueva detiene la monitorización; no se intenta evadir.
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
