# EL FLACO TUX

**Burguers de Res Casera, Boneless & Papas - Root de tu antojo**

Sitio web de pedidos para **EL FLACO TUX**, en Nanchital de Lázaro Cárdenas del Río, Veracruz. Incluye catálogo conectado a Cloud Firestore (`productos_tux`), panel de administración en vivo con Google Auth (`/#editar`), carrito interactivo y envío real de pedidos por WhatsApp con registro en Firestore (`pedidos`).

## Características

- Diseño editorial responsive con tipografías locales (**Anton** y **DM Sans**).
- Catálogo público leído desde Firestore (`productos_tux`) con fallback de imágenes locales.
- Panel de edición en `/#editar` protegido con Google Authentication (precio, disponibilidad, visibilidad y portada optimizada en WebP/JPEG).
- Carrito con selección de salsas, extras, notas, modalidad (recoger o domicilio), forma de pago y cálculo en tiempo real.
- Envío estructurado a WhatsApp (`wa.me/5215638316644`) y registro en segundo plano en la colección `pedidos` de Firestore.
- Metadatos SEO, tarjeta Open Graph, datos estructurados `Restaurant` y soporte PWA con Service Worker (`sw.js`).

## Desarrollo

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`.

## Comandos

```bash
npm run dev            # Servidor Express local en http://localhost:3000
npm run build          # Genera js/catalogo.js a partir de js/products.js
npm run check:modules  # Verifica imports/exports y declaraciones JS
npm run lint           # Valida sintaxis de server.js
npm run set:domain -- https://tudominio.com  # Actualiza URLs absolutas SEO/OG
npm run make:og        # Regenera tarjeta Open Graph y favicons
```

## Estructura

```text
.
├── assets/fonts/    # Fuentes locales Anton y DM Sans (con licencias OFL)
├── assets/icons/    # Iconos PWA y favicons
├── assets/images/   # Fotos, logo y tarjeta Open Graph
├── css/estilo.css   # Estilos del sitio y del editor
├── js/
│   ├── products.js  # Fuente de verdad de plantillas del menú y configuración
│   ├── catalogo.js  # Generado con `npm run build` (no editar a mano)
│   ├── app.js       # Lógica de tienda, carrito, checkout y editor
│   └── acceso.js    # Módulo ES de Firebase (Auth, productos_tux y pedidos)
├── scripts/         # Utilidades: build-catalogo, check-modules, make-og, set-domain
├── index.html       # Página principal con SEO, Open Graph y PWA
├── manifest.json    # Manifest de la PWA
├── sw.js            # Service Worker (caché offline)
├── vercel.json      # Configuración y redirección /v2 -> /
├── firebase.json    # Configuración de Hosting y redirección /v2 -> /
└── server.js        # Servidor Express para desarrollo
```

## Catálogo en Firestore y reglas

El editor en `/#editar` y la tienda usan el proyecto Firebase `entre3-finanzas`:

- **Reglas de seguridad:** Asegúrate de publicar las reglas de `productos_tux` y `productos_tux/{id}/fotos/portada` en Firebase Console. **No subas a GitHub** ningún archivo privado de reglas (como `Bloque-Tux-con-fotos.txt`).
- **Acceso al editor:** El botón «Editar menú» está oculto en la página pública. Para administrar el catálogo entra directamente a `/#editar`.
- **Carga inicial:** Si `productos_tux` está vacía, entra a `/#editar`, inicia sesión con la cuenta de Google autorizada y pulsa **Cargar los 19 productos** para crear las fichas iniciales desde `js/catalogo.js`.
- **Pedidos:** Al confirmar un pedido desde el carrito, se abre WhatsApp de inmediato y se guarda una copia en la colección `pedidos` con `estado: "Pendiente"` y `origen: "web"`.

## Publicación

Al cambiar de dominio definitivo, actualiza todas las URLs absolutas (`canonical`, Open Graph, Twitter, JSON-LD, `sitemap.xml` y `robots.txt`):

```bash
npm run set:domain -- https://tudominio.com
```

Las rutas heredadas `/v2` y `/v2/*` redirigen automáticamente a `/` tanto en Vercel como en Firebase Hosting y en el servidor local.

### Service Worker

Al publicar cambios en HTML, CSS, JS o fuentes, sube `CACHE_VERSION` en `sw.js` (actualmente `'v9'`) y ejecuta `npm run build` si modificaste `js/products.js`.
