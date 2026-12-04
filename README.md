# Menú digital

Menú y catálogo para restaurantes. El cliente escanea un QR, arma su pedido y lo envía por WhatsApp, ya escrito, al número del negocio. Sin apps, sin comisiones y sin servidor.

## Cómo cambiar el menú

Todo está en **`menu.js`**:

- `restaurante`, `iniciales`, `horario`, `tiempoEntrega`, `costoEnvio`
- `whatsapp`: número con código de país, solo dígitos (México: `52` + 10 dígitos)
- `categorias` → `productos`: `nombre`, `desc`, `precio`, `img` (ruta a una foto, opcional), `etiquetas` (para la búsqueda, p. ej. `"sin picante"`), `agotado: true` para ocultar el botón de agregar
- `sugerido`: el `id` del producto que se ofrece en el carrito
- `pagos`: formas de pago

Las fotos van en una carpeta `img/` y se referencian como `"img/pastor.jpg"`.

## Base de datos y panel

- Los productos, precios, agotados y el estado abierto/cerrado viven en **Supabase** y se editan desde el panel: `/panel/`. `menu.js` queda como respaldo si la base no responde.
- Cada pedido se guarda con folio antes de abrir WhatsApp. Los precios y totales los calcula la base de datos (`supabase/schema.sql`).
- Solo las cuentas registradas en la tabla `duenos` pueden ver pedidos o editar el menú. Para dar acceso a otra persona: crea el usuario en Supabase (Authentication → Users) y ejecuta
  `insert into public.duenos (user_id) select id from auth.users where email = 'correo@ejemplo.com';`
- Antes de subir cambios de código, corre `sh publicar.sh`: marca una versión nueva y el panel, el menú y el seguimiento se recargan solos con ella.

## Publicación

Se publica con GitHub Pages desde la rama `main`. El QR apunta a la dirección de Pages.
