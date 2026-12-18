# JARVIS · Centro de control personal

Asistente personal web inspirado en los ordenadores de una batcueva: calendario (Google Calendar),
tareas, estudios, notas, objetivos, productividad, avisos y un asistente por texto que consulta y
modifica tus datos reales.

**Coste total: 0 €.** Sin backend, sin servidores locales, sin Docker, sin IA de pago, sin modelos locales,
sin claves privadas en el frontend.

---

## 1. Arquitectura

| Pieza | Tecnología | Por qué |
|---|---|---|
| Interfaz | React 19 + TypeScript + Tailwind CSS 4 + Lucide | Prioridades pedidas, todo código abierto |
| Estado y almacenamiento | Zustand + `localStorage` (con migraciones) | Los datos sobreviven a las actualizaciones de la app |
| Sincronización / copia en la nube | Google Drive **appDataFolder** (carpeta privada de la app) | Gratis, mismo inicio de sesión que Calendar, uso en varios dispositivos |
| Calendario | Google Calendar API v3 + OAuth 2.0 (Google Identity Services) | 100 % en el navegador, sin client secret |
| Asistente | Intérprete de instrucciones por reglas en español (`src/lib/assistant`) | Gratis, sin red, honesto: no simula una IA |
| Gráficos | SVG propios | Sin dependencias pesadas, integrados en la estética |
| App instalable | PWA (`vite-plugin-pwa`) | Instalable en Windows, funciona sin conexión |
| Alojamiento | GitHub Pages (workflow incluido) o Cloudflare Pages | Planes gratuitos |

```
src/
  lib/
    store.ts          datos del usuario, persistencia y migraciones
    google.ts         OAuth, Calendar, sincronización con Drive
    logic.ts          agenda, productividad, huecos libres, plan de estudio, avisos
    notify.ts         notificaciones del navegador (solo con la app abierta)
    demo.ts           datos de ejemplo (marcados, se borran con un clic)
    assistant/
      nlp.ts          fechas, horas, prioridades y categorías en español
      rules.ts        intenciones y acciones del asistente
      model.ts        interfaz para conectar en el futuro un modelo gratuito
  pages/              Centro de mando, Calendario, Estudios, Tareas, Notas, Objetivos,
                      Productividad, Asistente, Avisos, Configuración
  components/         Layout (cabecera + panel lateral), Chat, UI táctica
scripts/
  instalar-inicio-windows.ps1   inicio automático con Windows
  generate-icons.mjs            genera los iconos PNG de la PWA
.github/workflows/deploy.yml    publicación automática en GitHub Pages
```

### Limitaciones técnicas (honestas)

- **Token de Google de 1 hora.** Sin backend no hay *refresh tokens*. Cuando caduca, JARVIS lo renueva con
  **un clic** (botón «Reconectar» o automáticamente en el primer clic que hagas en la página, opción activada
  por defecto). Mientras tanto muestra los eventos guardados en caché.
- **Notificaciones** solo mientras JARVIS está abierto (no se instala ningún proceso en segundo plano).
- **El asistente no es una IA.** Entiende un conjunto amplio de frases concretas (escribe `ayuda`). Si no
  entiende algo, lo dice. `src/lib/assistant/model.ts` deja preparada la conexión a un modelo gratuito
  (por ejemplo, un Cloudflare Worker propio con la cuota gratuita de Workers AI, sin tarjeta), manteniendo
  la clave fuera del frontend.
- **Datos locales:** `localStorage` no está cifrado; la seguridad depende de tu cuenta de Windows y de tu
  navegador. La copia en Drive va a una carpeta privada que solo ve esta app.

---

## 2. Instalación y uso en local (solo para desarrollar)

Requisitos: Node.js 20+.

```powershell
npm install
npm run dev
```

Abre `http://localhost:5173`. El servidor local solo se usa para desarrollar; la app final se publica en un
alojamiento gratuito y no necesita nada ejecutándose en tu PC.

```powershell
npm run build      # genera dist/ listo para publicar
```

---

## 3. Publicar gratis

### Opción A · GitHub Pages (recomendada, workflow incluido)

1. Crea una cuenta gratuita en GitHub y un repositorio nuevo, por ejemplo `jarvis` (puede ser privado
   con GitHub Pro; en cuentas gratuitas Pages requiere repositorio **público** — tus datos personales
   **no** están en el código, solo en tu navegador y tu Drive).
2. Sube el proyecto:
   ```powershell
   git init
   git add .
   git commit -m "JARVIS"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/jarvis.git
   git push -u origin main
   ```
3. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Cada `push` a `main` publica la app en `https://TU_USUARIO.github.io/jarvis/`.

### Opción B · Cloudflare Pages

1. Cuenta gratuita en Cloudflare → **Workers & Pages → Create → Pages → Connect to Git**.
2. Build command: `npm run build` · Output directory: `dist`.
3. Obtendrás `https://jarvis-xxx.pages.dev`.

> Ninguna opción requiere tarjeta bancaria.

---

## 4. Conectar Google Calendar (gratis, sin tarjeta)

1. Entra en <https://console.cloud.google.com/> con tu cuenta de Google y crea un proyecto («JARVIS»).
   No hace falta activar facturación.
2. **APIs y servicios → Biblioteca**: habilita **Google Calendar API** y **Google Drive API**.
3. **Pantalla de consentimiento OAuth** (Google Auth Platform):
   - Tipo de usuario: **Externo**.
   - Nombre de la app: JARVIS; correo de asistencia: el tuyo.
   - Público / Usuarios de prueba: **añade tu propia dirección de Gmail**.
   - Deja la app en modo **Prueba** (no requiere verificación para tu uso personal).
4. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**.
   - **Orígenes de JavaScript autorizados**: la dirección donde publicaste JARVIS, sin ruta, por ejemplo
     `https://TU_USUARIO.github.io` (y `http://localhost:5173` si vas a desarrollar).
   - No necesitas URIs de redirección.
5. Copia el **ID de cliente** (`….apps.googleusercontent.com`). **No copies el client secret: no se usa.**
6. En JARVIS: **Configuración → Conexiones** → pega el Client ID → **Guardar** → **Conectar con Google**.
   Se abrirá la ventana oficial de Google (aquí es donde escribes tu contraseña, nunca en JARVIS). Como la app
   está en modo prueba, Google mostrará «Google no ha verificado esta aplicación»: pulsa *Continuar*.
7. Opcional: para no tener que pegar el Client ID en cada navegador, guárdalo en GitHub como variable
   `VITE_GOOGLE_CLIENT_ID` (**Settings → Secrets and variables → Actions → Variables**). Es un identificador
   público, no un secreto.

Permisos que pide JARVIS: `calendar.events` (leer y crear eventos), `calendar.calendarlist.readonly`
(elegir qué calendarios ver) y `drive.appdata` (una carpeta oculta y privada de la app; **no** puede ver tus
archivos de Drive).

Qué hace con Calendar: eventos de hoy y de los próximos 7 días, próximo compromiso con cuenta atrás, vista
mensual y semanal, duración y huecos libres, crear eventos (desde el calendario o escribiendo «Crea un evento
reunión el jueves de 10 a 11»), marcar eventos como importantes (★, se guarda en JARVIS), asociar tareas a
eventos, resumen de la jornada y planes de estudio que respetan tus eventos.

---

## 5. Inicio automático con Windows 11

**Opción 1 · Instalar como app (PWA).** Abre tu JARVIS publicado en Edge → icono «Aplicación disponible /
Instalar» en la barra de direcciones. Después, en `edge://apps`, menú de JARVIS → **Iniciar automáticamente
al iniciar sesión en el dispositivo**.

**Opción 2 · Acceso directo en la carpeta Inicio** (lo hace el script incluido; abre JARVIS en una ventana
propia de Edge, sin servidores ni procesos residentes):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\instalar-inicio-windows.ps1 -Url "https://TU_USUARIO.github.io/jarvis/"
```

Para quitarlo:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\instalar-inicio-windows.ps1 -Desinstalar
```

También tienes el comando listo para copiar, con tu URL ya puesta, en **Configuración → Inicio automático**.

---

## 6. Tus datos

- Se guardan automáticamente en el navegador; actualizar o volver a publicar la app **no** los borra
  (el almacenamiento tiene versión y migraciones).
- Con Google conectado y «Sincronizar con Google Drive» activo, cada cambio se sube a Drive a los pocos
  segundos. En otro dispositivo, abre la misma URL, conecta Google y se descargan.
- **Configuración → Datos**: exportar/importar copia JSON, cargar o **eliminar los datos de ejemplo**
  (todos van marcados como «ejemplo»), borrar todo (se guarda antes una copia de emergencia interna).

---

## 7. El asistente: qué entiende

Escribe `ayuda` en la consola. Ejemplos probados:

- ¿Qué tengo que hacer hoy? · ¿Qué eventos tengo esta semana? · Resume mis compromisos de mañana
- ¿Cuál es mi próximo evento? · ¿Qué tareas tengo pendientes? · ¿Qué tareas tengo atrasadas?
- Organiza mi semana teniendo en cuenta mi calendario (propone fechas y pide confirmación)
- Hazme un plan de estudio para esta semana (bloques en tus huecos libres; pide confirmación para guardarlos)
- ¿Qué debería estudiar hoy? · ¿Qué asignaturas tengo pendientes? · ¿Qué exámenes tengo próximamente?
- Añade estudiar estadística mañana a las 10 → crea la tarea (Universidad, mañana 10:00) y lo confirma
- Añade tarea urgente enviar presupuesto el viernes · Recuérdame llamar a mamá a las 8 de la tarde
- Crea una reunión con Ana el jueves de 10 a 11 · Añade examen de Estadística el 20 de enero a las 9
- He estudiado 2 horas de Economía · Completa la tarea llamar al dentista · Elimina la tarea X (pide confirmación)
- Anota: idea para el proyecto… · Añade objetivo semanal: correr 10 km · Busca en mis notas TFG

Sin micrófono, sin reconocimiento ni síntesis de voz, sin audio.

---

## 8. Servicios utilizados y costes

| Servicio | Uso | Coste |
|---|---|---|
| GitHub Pages **o** Cloudflare Pages | Alojamiento estático | 0 € (plan gratuito) |
| Google Cloud (proyecto + OAuth en modo prueba) | Inicio de sesión | 0 €, sin facturación |
| Google Calendar API | Eventos | 0 € (cuota gratuita, muy por encima del uso personal) |
| Google Drive API (appDataFolder) | Copia y sincronización | 0 € (usa tu cuota de Drive; ocupa unos KB) |
| Google Fonts vía `@fontsource` (Orbitron, Rajdhani, JetBrains Mono) | Tipografía, empaquetada en la app | 0 €, licencia OFL |
| React, Tailwind, Lucide, Zustand, date-fns, Vite | Código | 0 €, código abierto |
| IA de pago, servidores, suscripciones, pruebas de pago | — | **No se usan** |
