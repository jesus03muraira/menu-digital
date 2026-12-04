// Textos de cada estatus del pedido. Los usan la página de seguimiento y el panel.
window.ESTADOS = {
  pasos(entrega) {
    return entrega === "domicilio"
      ? [["nuevo", "Recibido"], ["preparando", "Preparando"], ["listo", "Listo"], ["en_camino", "En camino"], ["entregado", "Entregado"]]
      : [["nuevo", "Recibido"], ["preparando", "Preparando"], ["listo", "Listo para recoger"], ["entregado", "Entregado"]];
  },

  texto(estatus, entrega) {
    const dom = entrega === "domicilio";
    return {
      nuevo: { titulo: "Recibimos tu pedido", detalle: "Esperando a que el restaurante lo confirme." },
      preparando: { titulo: "Estamos preparando tu pedido", detalle: dom ? "Te avisamos cuando esté listo." : "Te avisamos cuando puedas pasar por él." },
      listo: dom
        ? { titulo: "Tu pedido está listo", detalle: "En unos minutos sale con el repartidor." }
        : { titulo: "Tu pedido está listo para recoger", detalle: "Ya puedes pasar por él." },
      en_camino: { titulo: "Tu pedido va en camino", detalle: "El repartidor ya salió hacia tu dirección." },
      entregado: dom
        ? { titulo: "Tu pedido fue entregado", detalle: "¡Buen provecho! Gracias por tu compra." }
        : { titulo: "Pedido entregado", detalle: "¡Buen provecho! Gracias por tu compra." },
      cancelado: { titulo: "Tu pedido fue cancelado", detalle: "Si tienes dudas, escríbenos por WhatsApp." }
    }[estatus];
  },

  // Mensaje de WhatsApp que el restaurante le manda al cliente
  mensaje(p, restaurante, link) {
    const t = this.texto(p.estatus, p.entrega);
    const nombre = (p.cliente || "").split(" ")[0];
    return "Hola " + nombre + ", te escribimos de " + restaurante + ".\n\n*" + t.titulo + "* (pedido #" + p.id + ").\n" + t.detalle +
      (link && p.estatus !== "entregado" && p.estatus !== "cancelado" ? "\n\nSigue tu pedido aquí: " + link : "");
  }
};
