# 🛰️ CitaRadar

### Monitor de citas previas de Extranjería en España

**Detecta disponibilidad. Gestiona solicitantes. No pierdas de vista las citas.**

CitaRadar es una aplicación de escritorio multiplataforma para monitorizar la disponibilidad de citas previas en el portal oficial ICP Plus.

La primera implementación cubre **Madrid · Policía Nacional · POLICIA-ASIGNACIÓN DE N.I.E. (`4031`)**. El motor recorre el flujo, detecta si hay citas y se detiene cuando encuentra una señal de posible disponibilidad.

> **Estado:** implementación funcional en local, con pruebas automáticas sobre HTML simulado y un smoke real opcional. **Validado contra el portal real hasta el formulario de datos personales**; no se ha enviado un formulario real ni se ha validado la solicitud de cita completa. No se automatiza la reserva.

---

## ✨ Funcionalidades implementadas

- 🔎 **Monitorización automática** con intervalos configurables, jitter y backoff.
- 👥 **Gestión de solicitantes** con datos cifrados en SQLite.
- 📋 **Múltiples monitorizaciones** y una sola sesión de navegador activa.
- 🔔 **Notificaciones nativas** al detectar disponibilidad.
- 🌐 **Navegador visible** (Playwright + perfil propio) para seguimiento y continuación manual.
- 🛑 **Parada segura** ante CAPTCHA, bloqueo, sesión expirada, pantalla desconocida o campo nuevo.
- 🔒 **Sesión conservada** tras disponibilidad o ante un error de navegación/intervención: hay que cerrar el navegador antes de iniciar otra monitorización o refrescar países. Al cerrarla, la monitorización vuelve a estado detenido.
- 🧾 **Historial de comprobaciones** con capturas de diagnóstico cuando aplica.
- 🔐 **Privacidad local**: cifrado AES-256-GCM y clave protegida con `safeStorage` cuando está disponible.
- 🧩 **Arquitectura por procedimientos** para añadir nuevas provincias y trámites.

## 🚫 Qué no hace

- No selecciona fecha, hora ni oficina concreta.
- No confirma ni reserva citas.
- No resuelve CAPTCHA ni elude bloqueos o límites del portal.
- No envía datos personales a servicios externos.
- No garantiza que el portal mantenga sus selectores o comportamiento.

## 🎯 Primer procedimiento

| Parámetro | Configuración |
|---|---|
| Provincia | Madrid |
| Organismo | Policía Nacional |
| Trámite | POLICIA-ASIGNACIÓN DE N.I.E. |
| Código | `4031` |
| Oficina | Cualquier oficina |
| Documentación | [`docs/procedures/madrid/policia-asignacion-nie`](docs/procedures/madrid/policia-asignacion-nie/README.md) |

### Flujo

```text
Crear monitorización
        │
        ▼
Provincia → Oficina → Trámite → Datos personales
        │
        ▼
Solicitar cita
        │
   ┌────┴─────────────┐
   ▼                  ▼
Sin citas        Posible disponibilidad
   │                  │
   ▼                  ▼
Esperar y        Detener + notificar
reintentar       conservar navegador
                      │
                      ▼
              Continuación manual
```

Al detectar disponibilidad, CitaRadar detiene el bucle, notifica y **mantiene abierta la sesión** para que la persona usuaria continúe manualmente.

## 🧱 Tecnologías

| Tecnología | Uso |
|---|---|
| Electron | Aplicación de escritorio |
| React + TypeScript | Interfaz y lógica tipada |
| Tailwind CSS 4 | Diseño de interfaz |
| Playwright | Automatización del navegador |
| better-sqlite3 | Persistencia local |
| electron-vite | Build de main, preload y renderer |
| Vitest | Pruebas unitarias e integración simulada |
| electron-builder | Empaquetado |

## 🚀 Puesta en marcha

Requisitos: Node.js 20+ y npm.

```powershell
npm install
npm run playwright:install
npm run rebuild:electron
npm run dev
```

`better-sqlite3` es un módulo nativo. La compilación para Node (pruebas) y para Electron (aplicación) no es la misma:

```powershell
npm run rebuild:electron   # antes de ejecutar la app
npm run rebuild:node       # antes de ejecutar los tests
```

## 🧪 Pruebas y verificación

```powershell
npm run typecheck
npm test
npm run build
```

Estado actual: **71 pruebas automáticas en 14 archivos**, sobre fixtures HTML que reproducen las pantallas conocidas, más **1 smoke real opcional desactivado por defecto**. Incluyen cifrado y persistencia en disco, repositorios SQLite, CRUD de solicitantes, configuración, servicio de monitorizaciones, reglas de decisión, detección de pantallas, campos desconocidos, CAPTCHA, parada y recuperación del runner, reserva del navegador, errores HTTP de entrada, eventos y conservación/cierre de la sesión.

> Las pruebas con Playwright necesitan Chromium: `npm run playwright:install`.

El smoke real recorre provincia, oficina, trámite y llegada al formulario de datos personales, sin rellenarlo ni enviarlo:

```powershell
$env:PORTAL_SMOKE='1'; npx vitest run tests/manual/portal-smoke.test.ts
```

El portal rechaza Chromium en modo headless con HTTP `403` (`Intrusion Prevention Violation`). CitaRadar usa navegador visible, que sí carga el portal.

## 🗂️ Arquitectura

```text
src/
  core/          errores, logger, esperas, motor Playwright, navegador, notificaciones
  procedures/    contrato y workflows por provincia/trámite
  applicants/    validación y servicio de solicitantes
  monitoring/    decisiones, runner, servicio y nacionalidades
  database/      SQLite, cifrado, claves y repositorios
  main/          proceso principal Electron, IPC, ventana, notificador
  preload/       API segura expuesta al renderer
  renderer/      interfaz React
  shared/        tipos, constantes, contrato IPC y validación compartida
tests/
  fixtures/      pantallas HTML simuladas
  manual/        smoke real opcional contra el portal
docs/
  procedures/    documentación de cada procedimiento
```

Principios:

- Los selectores viven en el procedimiento, no en la interfaz.
- Las decisiones de monitorización son funciones puras y testeables.
- La UI nunca recibe el contenido de datos personales desde logs.
- El proceso principal es el único que accede a base de datos, cifrado y navegador.

## 🔒 Privacidad y uso responsable

- Los datos de solicitantes se cifran antes de guardarse en SQLite.
- La clave se protege con el almacén seguro del sistema cuando está disponible; si no, se guarda en un archivo local restringido y se registra una advertencia sin incluir la clave.
- Los logs no incluyen nombre, documento, nacionalidad ni contenido de páginas.
- Las comprobaciones usan intervalos mínimos y espera progresiva ante errores.
- Ante CAPTCHA, bloqueo, sesión expirada o pantalla desconocida se detiene la automatización y se pide intervención manual.
- No se implementan técnicas de evasión de detección.
- El uso debe respetar las condiciones del portal oficial.

## 🗺️ Roadmap

- [x] Arquitectura y estructura del proyecto.
- [x] Configuración de Electron, React y TypeScript.
- [x] Base de datos SQLite, cifrado y repositorios.
- [x] Gestión de perfiles de solicitantes.
- [x] Interfaz de dashboard, solicitantes, monitorizaciones, historial y ajustes.
- [x] Motor de automatización con Playwright.
- [x] Workflow Madrid – Asignación de NIE.
- [x] Detección conservadora de disponibilidad.
- [x] Notificaciones del sistema.
- [x] Historial de comprobaciones.
- [x] Pruebas simuladas y documentación del procedimiento.
- [x] Configuración de empaquetado con electron-builder.
- [x] Smoke real hasta el formulario de datos personales.
- [ ] Generación y prueba de instaladores en Windows y macOS.
- [ ] Validación manual del flujo completo contra el portal real.
- [ ] Empaquetado de navegadores Playwright en el instalador.
- [ ] Incorporación progresiva de nuevos procedimientos.

## ⚖️ Aviso legal

CitaRadar es un proyecto independiente y no está afiliado, respaldado ni desarrollado por el Ministerio del Interior, la Policía Nacional ni ninguna otra Administración pública española.

No garantiza la disponibilidad de citas ni sustituye los procedimientos oficiales de solicitud y reserva.

<p align="center">
  <strong>🛰️ CitaRadar</strong><br/>
  <sub>Menos comprobaciones manuales. Más control sobre la disponibilidad.</sub>
</p>
