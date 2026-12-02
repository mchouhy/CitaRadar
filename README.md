# 🛰️ CitaRadar

### Monitor de citas previas de Extranjería en España

**Detecta disponibilidad. Gestiona solicitantes. No pierdas de vista las citas.**

CitaRadar es una aplicación de escritorio multiplataforma diseñada para monitorizar la disponibilidad de citas previas en el portal oficial de la Administración española (ICP Plus).

El proyecto nace con el objetivo de simplificar el seguimiento de citas de Extranjería, automatizando la navegación y las comprobaciones de disponibilidad, con una interfaz centralizada para gestionar solicitantes y monitorizaciones.

> 🚧 **Proyecto en desarrollo.** La primera versión se centrará en el procedimiento de asignación de NIE en Madrid. La arquitectura está pensada para incorporar progresivamente nuevos trámites y provincias.

---

## ✨ Características previstas

- 🔎 **Monitorización automática:** comprobación periódica de disponibilidad de citas.
- 👥 **Gestión de solicitantes:** perfiles reutilizables con los datos necesarios para cada procedimiento.
- 📋 **Múltiples monitorizaciones:** gestión centralizada de diferentes búsquedas.
- 🔔 **Notificaciones:** avisos cuando se detecte disponibilidad.
- 🌐 **Navegador integrado con la automatización:** seguimiento visual del proceso mediante Playwright.
- 🔐 **Privacidad local:** almacenamiento de información en el propio equipo.
- 🧩 **Arquitectura extensible:** preparada para incorporar distintos trámites y provincias.
- 🖥️ **Multiplataforma:** objetivo de compatibilidad con Windows y macOS.

## 🎯 Primer objetivo: Madrid

La primera versión se desarrollará para el siguiente procedimiento:

| Parámetro | Configuración |
|---|---|
| Provincia | Madrid |
| Organismo | Policía Nacional |
| Trámite | POLICIA-ASIGNACIÓN DE N.I.E. |
| Código | `4031` |
| Oficina | Cualquier oficina |

### ¿Cómo funcionará?

```text
┌──────────────────────────────┐
│       Crear monitorización   │
│                              │
│ Seleccionar solicitante      │
│ Seleccionar procedimiento    │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│    Navegación automatizada   │
│                              │
│ Provincia → Oficina → Trámite│
│ Datos personales             │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│     Solicitar cita           │
│                              │
│ Comprobar disponibilidad     │
└──────────────┬───────────────┘
               │
        ┌──────┴──────┐
        ▼             ▼
   Sin citas      Disponibilidad
        │             │
        ▼             ▼
   Reintentar     🔔 Notificar
   más adelante   Detener proceso
                      │
                      ▼
                Continuación
                  manual
```

Cuando se detecte disponibilidad, CitaRadar detendrá la monitorización, notificará al usuario y mantendrá abierta la sesión del navegador para que pueda continuar manualmente con la selección y confirmación de la cita.

**La reserva no se automatizará en la primera versión.**

## 🧱 Tecnologías

La arquitectura prevista combina tecnologías web modernas con automatización de navegador y ejecución local.

| Tecnología | Utilización |
|---|---|
| Electron | Aplicación de escritorio |
| React | Interfaz de usuario |
| TypeScript | Desarrollo tipado |
| Tailwind CSS | Diseño de interfaz |
| Node.js | Lógica de aplicación |
| Playwright | Automatización del navegador |
| SQLite | Base de datos local |

## 🗺️ Roadmap

- [ ] Diseño de arquitectura y estructura del proyecto.
- [ ] Configuración de Electron, React y TypeScript.
- [ ] Base de datos SQLite.
- [ ] Gestión de perfiles de solicitantes.
- [ ] Interfaz de dashboard.
- [ ] Motor de automatización con Playwright.
- [ ] Workflow Madrid – Asignación de NIE.
- [ ] Detección de disponibilidad.
- [ ] Notificaciones del sistema.
- [ ] Historial de monitorizaciones.
- [ ] Pruebas y documentación.
- [ ] Empaquetado para Windows.
- [ ] Empaquetado para macOS.
- [ ] Incorporación progresiva de nuevos procedimientos.

## 🔒 Privacidad y uso responsable

CitaRadar está concebido para funcionar localmente en el equipo del usuario.

Principios del proyecto:

- Los datos personales de los solicitantes deben almacenarse localmente y protegerse mediante cifrado.
- No se deben transmitir datos personales a servicios externos.
- No se deben incluir datos personales, cookies, tokens o credenciales en el repositorio.
- Las comprobaciones deben realizarse con intervalos prudentes.
- No se deben eludir CAPTCHA, bloqueos, límites ni mecanismos de protección del portal.
- Ante errores o pantallas desconocidas, la automatización debe detenerse y solicitar intervención manual.

El uso de la aplicación deberá respetar las condiciones y restricciones aplicables al portal oficial.

## ⚖️ Aviso legal

CitaRadar es un proyecto independiente y no está afiliado, respaldado ni desarrollado por el Ministerio del Interior, la Policía Nacional ni ninguna otra Administración pública española.

El proyecto tiene una finalidad de asistencia y monitorización. No garantiza la disponibilidad de citas ni sustituye los procedimientos oficiales de solicitud y reserva.

## 📌 Estado del proyecto

**En fase inicial de desarrollo.**

La primera versión está centrada en Madrid y en el procedimiento de asignación de NIE. Las funcionalidades descritas como previstas o incluidas en el roadmap todavía pueden no estar implementadas.

<p align="center">
  <strong>🛰️ CitaRadar</strong><br/>
  <sub>Menos comprobaciones manuales. Más control sobre la disponibilidad.</sub>
</p>
