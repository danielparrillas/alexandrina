# Plataforma de publicación

Plataforma genérica y multilingüe (español e inglés) para publicar contenido. Cada cliente tiene su propia instalación: su base de datos, su bucket, sus proyectos de Pages y sus dominios.

| App | Qué es | Dónde corre |
|---|---|---|
| `apps/api` | API en Hono, con D1, R2 y Better Auth (solo Google) | Cloudflare Workers, desplegada con la CLI `cf` |
| `apps/web` | Sitio público 100 % estático en Astro | Cloudflare Pages |
| `apps/admin` | Panel SPA en SvelteKit | Cloudflare Pages |
| `packages/shared` | Esquema de la base, validación con Zod, Markdown, idiomas e iconos | — |

El sitio solo lee la API al compilar: el navegador del visitante nunca la llama, y las imágenes y documentos salen directamente de R2. Los cambios de contenido aparecen en el sitio cuando un administrador pulsa **Publicar sitio** y termina la compilación.

## Índice

1. [Instalación local](#1-instalación-local)
2. [Preparar un cliente nuevo](#2-preparar-un-cliente-nuevo)
3. [Configurar Google](#3-configurar-google)
4. [Primer administrador](#4-primer-administrador)
5. [Despliegue](#5-despliegue)
6. [Comandos](#6-comandos)
7. [Agregar un idioma](#7-agregar-un-idioma)

## 1. Instalación local

Requisitos: Node 24 o posterior y pnpm (la versión exacta está en `packageManager` de `package.json`; con Corepack: `corepack enable`).

```sh
pnpm install
pnpm dev:setup   # crea .dev.vars y los .env que falten, genera ADMIN_AUTH_SECRET, migra y carga el seed
pnpm dev         # API en :8787, sitio en :4321 y panel en :5173
```

`dev:setup` no sobrescribe archivos que ya existan. En local todo es simulado: la base D1 y el bucket R2 viven en `apps/api/.cloudflare/`, y los archivos se sirven desde `http://localhost:8787/media/<clave>`.

Para entrar al panel en local hace falta un cliente OAuth de Google ([sección 3](#3-configurar-google)) con `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `apps/api/.dev.vars`, y un administrador creado con `pnpm db:create-admin` ([sección 4](#4-primer-administrador)).

Sin `CLOUDFLARE_DEPLOY_HOOK_URL`, el botón **Publicar sitio** responde con un aviso: en local el sitio se compila con `pnpm web:build`, que necesita la API en marcha.

### Variables

| Archivo | Para qué |
|---|---|
| `apps/api/.dev.vars` | API en local. Ver `apps/api/.dev.vars.example` |
| `apps/web/.env` | `API_URL`, `SITE_URL` y `MEDIA_URL` del sitio. Ver `apps/web/.env.example` |
| `apps/admin/.env` | `PUBLIC_API_URL` y `PUBLIC_MEDIA_URL` del panel. Ver `apps/admin/.env.example` |
| `.env.deploy` | Datos de una instalación en Cloudflare. Ver `.env.deploy.example` |
| `.env.secrets` | Secretos de producción de la API. Ver `.env.secrets.example` |

Ninguno de esos archivos se versiona, ni tampoco la carpeta `clients/`.

## 2. Preparar un cliente nuevo

El código no cambia entre clientes. Lo propio de cada uno está en dos archivos que no se versionan:

- **`clients/<cliente>.json`:** su configuración y sus secciones. Se carga con `db:import`.
- **`.env.deploy`:** sus recursos de Cloudflare y sus dominios. Lo leen `apps/api/cloudflare.config.ts` y los comandos `prod:`.

Ejemplo de archivo de cliente:

```json
{
  "version": 1,
  "settings": {
    "siteName": { "es": "Mi sitio", "en": "My site" },
    "shortName": { "es": "Mi sitio", "en": "My site" },
    "description": { "es": "Publicaciones y novedades.", "en": "Posts and updates." },
    "tagline": { "es": "Un lema breve", "en": "A short tagline" },
    "colorPrimary": "#2563EB",
    "colorAccent": "#64748B",
    "defaultLocale": "es",
    "enabledLocales": ["es", "en"],
    "timeZone": "UTC",
    "contactEmail": "hola@example.com"
  },
  "sections": [
    {
      "key": "noticias",
      "icon": "newspaper",
      "sortOrder": 1,
      "translations": {
        "es": { "slug": "noticias", "name": "Noticias", "description": "Novedades del equipo" },
        "en": { "slug": "news", "name": "News", "description": "Team updates" }
      }
    }
  ]
}
```

- Los campos de `settings` son los de `packages/shared/src/schemas/settings.ts`; los que se omiten conservan su valor.
- Los iconos permitidos están en `packages/shared/src/icons.ts`.
- `db:import` muestra los cambios y pide confirmación. Repetirlo con el mismo archivo da el mismo resultado y nunca modifica posts.
- Si la sección `general` del seed no tiene posts y el archivo no la incluye, se elimina.

Para probarlo en local:

```sh
pnpm db:reset
pnpm db:import clients/mi-cliente.json
```

Para instalar otro cliente: crea sus recursos en Cloudflare, llena otro `.env.deploy` y sigue la [sección 5](#5-despliegue). Antes de cada comando `prod:`, comprueba qué `.env.deploy` está en la raíz: el comando lo muestra y pide escribir `prod` para continuar.

## 3. Configurar Google

En [Google Cloud Console](https://console.cloud.google.com/), dentro del proyecto del cliente:

1. **Pantalla de consentimiento de OAuth:** tipo de usuario externo, con el nombre del sitio. Bastan los permisos `openid`, `email` y `profile`.
2. **Credenciales → Crear credenciales → ID de cliente de OAuth**, de tipo **Aplicación web**, con estos URI de redireccionamiento autorizados exactos:
   - Local: `http://localhost:8787/auth/admin/callback/google`
   - Producción: `https://api.example.com/auth/admin/callback/google`, con el `API_DOMAIN` del cliente.
3. Copia el ID de cliente a `GOOGLE_CLIENT_ID` (`apps/api/.dev.vars` y `.env.deploy`) y el secreto a `GOOGLE_CLIENT_SECRET` (`apps/api/.dev.vars` y `.env.secrets`).
4. **Antes de abrir el panel al equipo**, pasa la aplicación de "Prueba" a "En producción" en la pantalla de consentimiento. En modo de prueba solo entran los correos agregados a mano en Google.

Nadie se registra solo: el panel solo deja entrar a correos que un administrador autorizó antes. Una cuenta de Google no autorizada ve "Tu cuenta no tiene acceso" y no deja rastro en la base.

## 4. Primer administrador

El primer administrador se crea desde la terminal; los siguientes usuarios los autoriza un administrador desde **Usuarios** en el panel.

```sh
# Local
pnpm db:create-admin --email persona@example.com --name "Nombre Apellido"

# Producción (después de las migraciones remotas, paso 5.4)
pnpm prod:db:create-admin --email persona@example.com --name "Nombre Apellido"
```

Sin `--email` ni `--name`, el comando los pregunta. La persona entra con **Entrar con Google** usando esa misma cuenta; en su primer acceso la cuenta de Google queda vinculada.

Roles:

- **ADMIN:** todo, incluidas secciones, usuarios, configuración y **Publicar sitio**.
- **EDITOR:** posts y archivos.

Siempre debe quedar al menos un administrador activo. Desactivar a un usuario le quita el acceso de inmediato.

## 5. Despliegue

En producción usa subdominios de un mismo dominio propio, en la misma cuenta de Cloudflare que el bucket: por ejemplo `www.example.com`, `admin.example.com`, `api.example.com` y `media.example.com`.

Con direcciones `*.pages.dev` y `*.workers.dev`, el navegador trata al panel y a la API como sitios distintos y no envía la cookie de sesión. Por eso el inicio de sesión tampoco funciona en las vistas previas de Pages.

Inicia sesión una vez en la CLI de Cloudflare:

```sh
pnpm --filter @repo/api exec cf auth login
```

Copia `.env.deploy.example` a `.env.deploy` y `.env.secrets.example` a `.env.secrets`. Sigue estos pasos en orden.

### 5.1 Recursos D1 y R2

```sh
pnpm --filter @repo/api exec cf d1 create --name mi-sitio-db
pnpm --filter @repo/api exec cf d1 list
pnpm --filter @repo/api exec cf r2 buckets create --name mi-sitio-media
```

Anota en `.env.deploy` el `CLOUDFLARE_ACCOUNT_ID`, el nombre y el ID de la base (`D1_DATABASE_NAME` y `D1_DATABASE_ID`), el bucket (`R2_BUCKET_NAME`), el nombre del Worker (`API_WORKER_NAME`) y los dominios.

### 5.2 Dominio personalizado del bucket

```sh
pnpm --filter @repo/api exec cf r2 buckets domains custom create mi-sitio-media --domain media.example.com --zone-id <ID de la zona>
```

También se puede hacer desde el panel de Cloudflare, en **R2 → el bucket → Settings → Custom Domains**. Ese dominio es el `MEDIA_DOMAIN` de `.env.deploy` y la base de `MEDIA_URL` y `PUBLIC_MEDIA_URL`.

Todo lo que se sube al bucket es público para quien tenga la dirección; el panel lo advierte al subir.

### 5.3 API

Llena `.env.secrets`:

- `ADMIN_AUTH_SECRET`: genéralo con el comando del archivo de ejemplo.
- `GOOGLE_CLIENT_SECRET`.
- `CLOUDFLARE_DEPLOY_HOOK_URL`: queda vacía hasta el paso 5.7.
- `CLOUDFLARE_API_TOKEN`: un token exclusivo con el único permiso **Pages Read**, para el contador de compilaciones.

```sh
pnpm prod:api:deploy
```

El Worker queda en `https://<API_DOMAIN>` (sin `workers.dev`). Los secretos viajan con cada versión que se despliega con `.env.secrets` presente; sin ese archivo, la versión nueva conserva los que ya tenía.

### 5.4 Migraciones remotas y datos iniciales

```sh
pnpm prod:db:migrate
pnpm prod:db:seed
pnpm prod:db:import clients/mi-cliente.json
pnpm prod:db:create-admin --email persona@example.com --name "Nombre Apellido"
```

Desde aquí, `pnpm prod:deploy` hace en orden `typecheck`, `test`, `prod:db:migrate` y `prod:api:deploy`, y se detiene al primer error. Todos los comandos `prod:` piden escribir `prod`; en CI se omite con `--yes`.

### 5.5 Proyecto de Pages del panel

En **Workers & Pages → Crear → Pages → Conectar con Git**, elige este repositorio:

| Opción | Valor |
|---|---|
| Rama de producción | la del repositorio, por ejemplo `main` |
| Comando de compilación | `pnpm admin:build` |
| Carpeta de salida | `apps/admin/build` |
| Directorio raíz | la raíz del repositorio |
| Variables | `PUBLIC_API_URL=https://api.example.com`, `PUBLIC_MEDIA_URL=https://media.example.com`, `NODE_VERSION=24` |

- **Build watch paths** (Settings → Build): incluir `apps/admin/*`, `packages/shared/*` y `apps/api/src/*`.
- **Dominio personalizado:** `admin.example.com` (el `ADMIN_DOMAIN`).
- **Vistas previas:** desactiva las compilaciones de vistas previas que no necesites (Settings → Build → Branch control); cada una cuenta para el límite mensual.

El panel es una SPA: como no hay `404.html`, Pages sirve `index.html` en cualquier ruta, así que recargar `/posts/new` funciona. Se despliega con cada commit en la rama de producción que toque esas rutas.

pnpm se toma de `packageManager`; si Pages usara otra versión, define `PNPM_VERSION`.

### 5.6 Proyecto de Pages del sitio

Otro proyecto conectado al mismo repositorio:

| Opción | Valor |
|---|---|
| Rama de producción | la misma |
| Comando de compilación | `pnpm web:build` |
| Carpeta de salida | `apps/web/dist` |
| Directorio raíz | la raíz del repositorio |
| Variables | `API_URL=https://api.example.com`, `SITE_URL=https://www.example.com`, `MEDIA_URL=https://media.example.com`, `NODE_VERSION=24` |

- **Build watch paths:** incluir `apps/web/*`, `packages/shared/*` y `apps/api/src/*`.
- **Dominio personalizado:** `www.example.com` (el `WEB_DOMAIN`).
- **Compilaciones automáticas de producción:** desactívalas (Settings → Build → Branch control). Si no, cada commit de código compila el sitio y saca los cambios de contenido pendientes sin que nadie pulse **Publicar sitio**. Según la documentación de Pages, los deploy hooks se ejecutan aunque las compilaciones automáticas estén desactivadas; compruébalo con la primera publicación (paso 5.7).
- **Vistas previas:** desactívalas si no las necesitas.

Si la API no responde durante la compilación, la compilación falla: nunca se publica un sitio vacío.

### 5.7 Deploy hook

1. En el proyecto del sitio: **Settings → Build → Deploy hooks → Add deploy hook**, sobre la rama de producción.
2. Copia la URL a `CLOUDFLARE_DEPLOY_HOOK_URL` en `.env.secrets`. Esa URL funciona como una credencial: no la compartas.
3. Despliega de nuevo la API: `pnpm prod:api:deploy`.
4. Entra al panel como administrador, pulsa **Publicar sitio** y comprueba que aparezca una compilación en el proyecto del sitio y que termine bien.

Si con las compilaciones automáticas desactivadas el deploy hook no compilara, vuelve a activarlas. En ese caso, cada commit de código en la rama de producción también publica el contenido pendiente.

### Límite de compilaciones

El plan gratuito de Pages incluye 500 compilaciones al mes en toda la cuenta (`PAGES_BUILD_LIMIT`). Cada uso de **Publicar sitio** consume una, sin importar cuántos posts incluya, y también cuentan las del panel.

El panel muestra una estimación del mes, que suma todos los proyectos de la cuenta. Al llegar al límite, pide confirmar antes de publicar. Si la API de Cloudflare no responde, el contador se oculta y se puede publicar igual.

### Plan de Workers

La API funciona en el plan gratuito de Workers (10 ms de CPU por petición). Si alguna ruta lo supera de forma sostenida, revisa las métricas del Worker antes de cambiar de plan.

## 6. Comandos

Todos se ejecutan desde la raíz:

- **Sin prefijo:** todo el proyecto, solo en local.
- **`api:`, `web:`, `admin:`:** una sola app.
- **`db:`:** la base local.
- **`prod:`:** afecta producción.

| Comando | Qué hace |
|---|---|
| `dev:setup` | Primera vez: crea los archivos de variables que falten, genera `ADMIN_AUTH_SECRET`, migra y carga el seed |
| `dev` | Aplica las migraciones locales pendientes y levanta API, sitio y panel |
| `build`, `typecheck`, `test` | Compila (el sitio necesita la API en marcha), revisa tipos o prueba todo |
| `api:dev`, `web:dev`, `admin:dev` | Levanta solo esa app; `web` y `admin` necesitan la API |
| `api:build`, `web:build`, `admin:build` | Compila solo esa app; `web:build` necesita la API |
| `api:test`, `web:test`, `admin:test` | Prueba solo esa app |
| `db:generate` | Genera el SQL de migración a partir de `packages/shared/src/db/schema.ts` |
| `db:migrate`, `db:seed` | Migra o carga los datos iniciales en local |
| `db:import <archivo>` | Carga la configuración y las secciones de un cliente en local |
| `db:create-admin` | Crea un administrador en local |
| `db:reset` | Borra la base local y la crea de nuevo |
| `prod:db:migrate`, `prod:db:seed` | Lo mismo en producción |
| `prod:db:import <archivo>` | Carga un cliente en producción |
| `prod:db:create-admin` | Crea un administrador en producción |
| `prod:api:deploy` | Despliega solo la API |
| `prod:deploy` | `typecheck`, `test`, `prod:db:migrate` y `prod:api:deploy`, en ese orden |

No existen `prod:web:deploy` ni `prod:admin:deploy`: Pages despliega el panel con cada commit y el sitio con **Publicar sitio**. No existe `prod:db:reset`.

`pnpm test` corre todas las pruebas (`api:test`, `web:test` y `admin:test` corren las de una app):

- **API:** en el entorno local de Workers, con las respuestas de Google y de la API de Cloudflare simuladas.
- **Sitio:** compila el sitio completo contra una API simulada y revisa los archivos generados.
- **Panel:** la lógica en Node y los componentes en Chromium real. La primera vez hace falta el navegador: `pnpm --filter @repo/admin exec playwright install chromium`.
- **`packages/shared`:** el Markdown y la configuración del sitio.

## 7. Agregar un idioma

No requiere migraciones ni cambios de lógica:

1. Agrega el idioma a `LOCALES` en `packages/shared/src/locales.ts`, con su nombre propio y su formato regional.
2. Crea su archivo de textos en `apps/web/src/messages/` y en `apps/admin/src/lib/messages/`, y súmalo al objeto `messages` del `index.ts` de cada carpeta. Si falta una clave, `pnpm typecheck` falla.
3. Despliega. Después, en el panel, traduce cada sección a ese idioma y actívalo en **Configuración**; no se puede activar mientras alguna sección no lo tenga.

Los idiomas que se leen de derecha a izquierda no están contemplados en esta versión.
