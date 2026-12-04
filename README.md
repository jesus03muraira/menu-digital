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

## Publicación

Se publica con GitHub Pages desde la rama `main`. El QR apunta a la dirección de Pages.
