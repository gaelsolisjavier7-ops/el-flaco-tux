# EL FLACO TUX

**Burguers de Res Casera, Boneless & Papas - Root de tu antojo**

Sitio web de pedidos para **EL FLACO TUX**, en Nanchital de Lázaro Cárdenas del Río, Veracruz. Arquitectura 100% Vanilla (cero frameworks ni CDNs de fuentes/iconos), catálogo en Cloud Firestore (`productos_tux`), panel administrativo oculto con Google Auth (`/#editar`), carrito resiliente con envío síncrono a WhatsApp y registro en Firestore (`pedidos`).

## Características

- **Diseño editorial street-food + WCAG AA/AAA:** Tipografías locales en `.woff2` (**Anton** y **DM Sans**) con `font-display: swap` y `preload`, hero inmediato sin CLS, skeletons estructurados, barra sticky de categorías y `<dialog id="sheet">` *bottom-sheet* nativo.
- **Horario real de Nanchital (`America/Mexico_City`):** Indicador en vivo Abierto / Últimos minutos / Cerrado (Jue–Dom 18:00–24:00) y aviso no bloqueante fuera de horario.
- **Conversión y personalización:** Salsas obligatorias (1–2), exclusiones opcionales (`Sin Cebolla Caramelizada`, `Sin Chile`, etc.), extras en tiempo real, upsell contextual de botanas en el carrito, persistencia en `localStorage` (`tux_bag_v1`, TTL 12 h) reconciliada con precios/stock de Firestore y pantalla post-pedido con botón de respaldo para WebViews (Instagram/Facebook/iOS) y copia rápida del mensaje.
- **Ahorro de cuota en Firestore (`entre3-finanzas`):** Caché persistente de portadas en IndexedDB indexada por `${id}:${fotoVersion}` y cola de descarga con concurrencia máxima de 3.
- **Seguridad y protocolos:** Cabeceras sincronizadas en `vercel.json`, `firebase.json` y `server.js` (`CSP`, `HSTS`, `COOP: same-origin-allow-popups`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`), bloqueo 404 de archivos internos, construcción DOM segura sin `innerHTML`, validación de URLs (`https:`), honeypot anti-bots y reglas endurecidas en `firestore.rules`.

## Desarrollo

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`.

## Comandos

```bash
npm run dev            # Servidor Express local en http://localhost:3000 (con cabeceras de seguridad)
npm run build          # Genera js/catalogo.js a partir de js/products.js
npm run check:modules  # Verifica imports/exports y declaraciones JS
npm run lint           # Valida sintaxis de server.js
npm run set:domain -- https://tudominio.com  # Actualiza URLs absolutas SEO/OG
npm run make:og        # Regenera tarjeta Open Graph y favicons
```

## Estructura

```text
.
├── assets/fonts/    # Fuentes Anton y DM Sans (.woff2 + fallback .ttf y licencias OFL)
├── assets/icons/    # Iconos PWA y favicons
├── assets/images/   # Fotos, logo y tarjeta Open Graph
├── css/
│   ├── estilo.css   # Sistema de diseño, tokens y bottom-sheet
│   └── 404.css      # Estilos dedicados de 404.html (compatible con style-src 'self')
├── js/
│   ├── products.js  # Fuente de verdad del menú, exclusiones, extras y configuración
│   ├── catalogo.js  # Generado con `npm run build` (no editar a mano)
│   ├── app.js       # Tienda, horario Nanchital, carrito, checkout, IndexedDB y editor
│   └── acceso.js    # Módulo ES de Firebase (Auth, App Check opcional, productos_tux y pedidos)
├── scripts/         # Utilidades: build-catalogo, check-modules, make-og, set-domain
├── firestore.rules  # Plantilla endurecida de reglas (reemplazar correos antes de publicar)
├── index.html       # Página principal con SEO, Open Graph, preload y PWA
├── 404.html         # Página 404 sin estilos inline
├── manifest.json    # Manifest de la PWA (iconos any + maskable)
├── sw.js            # Service Worker v11 (caché offline sin interceptar Firebase/Google)
├── vercel.json      # Cabeceras de seguridad, bloqueo de internos y redirección /v2 -> /
├── firebase.json    # Hosting, Firestore rules, cabeceras de seguridad y redirección /v2 -> /
└── server.js        # Servidor Express endurecido para desarrollo local
```

## Firestore Rules, Editor y Firebase App Check

- **Reglas de seguridad (`firestore.rules`):** El archivo en el repositorio usa correos de ejemplo (`super_admin@example.com` y `admin_hamburguesas@example.com`) para no exponer correos personales en GitHub. Antes de publicarlas en **Firebase Console → Firestore → Reglas** (o con `firebase deploy --only firestore:rules`), reemplaza ambos correos por tus correos reales de la whitelist.
- **Acceso al editor:** El botón «Editar menú» permanece oculto en la página pública. Para administrar precios, stock, visibilidad o portadas (comprimidas automáticamente a `<= 160 KiB`), entra directamente a `/#editar`.
- **Firebase App Check (reCAPTCHA Enterprise configurado):**
  - `js/acceso.js` ya inicializa `ReCaptchaEnterpriseProvider` con la clave pública de sitio antes de consultar Firestore.
  - En **Google Cloud → reCAPTCHA Enterprise**, asegúrate de tener autorizados `el-flaco-tux.vercel.app` (y `localhost` si pruebas en local).
  - En **Firebase Console → App Check → Apps**, vincula la app web de `entre3-finanzas` con **reCAPTCHA Enterprise** usando la misma clave y comprueba las métricas en monitoreo antes de activar *Enforce* sobre Cloud Firestore.

## Publicación y Service Worker

Al cambiar de dominio definitivo:

```bash
npm run set:domain -- https://tudominio.com
```

Al publicar cambios en HTML, CSS, JS o fuentes, sube `CACHE_VERSION` en `sw.js` (actualmente `'v12'`) y ejecuta `npm run build` si modificaste `js/products.js`.
