// ============================================================
//  CONFIGURACIÓN DEL MENÚ — edita solo este archivo
// ============================================================
window.MENU = {
  restaurante: "Taquería La Esquina",
  iniciales: "LE",
  // Número de WhatsApp con código de país, solo dígitos (52 + 10 dígitos para México)
  whatsapp: "5218100000000",
  horario: "Abierto hasta 23:00",
  tiempoEntrega: "30–40 min",
  costoEnvio: 25,
  portada: "", // ruta a una foto, p. ej. "img/portada.jpg"
  // Producto que se sugiere en el carrito ("Combina bien con tu pedido")
  sugerido: "papas",

  categorias: [
    {
      id: "tacos",
      nombre: "Tacos",
      productos: [
        { id: "pastor", nombre: "Tacos al pastor", desc: "Orden de 3. Piña, cebolla y cilantro en tortilla de maíz.", precio: 75, img: "", etiquetas: ["cerdo"] },
        { id: "bistec", nombre: "Tacos de bistec", desc: "Orden de 3. Bistec a la plancha con salsa verde.", precio: 80, img: "", etiquetas: ["res", "picante"] },
        { id: "suadero", nombre: "Tacos de suadero", desc: "Orden de 3. Suadero dorado, cebolla y cilantro.", precio: 75, img: "", etiquetas: ["res"] },
        { id: "campechanos", nombre: "Campechanos", desc: "Orden de 3. Bistec con chorizo y chicharrón.", precio: 85, img: "", etiquetas: ["res", "cerdo"], agotado: true }
      ]
    },
    {
      id: "gringas",
      nombre: "Gringas",
      productos: [
        { id: "gringa-pastor", nombre: "Gringa de pastor", desc: "Tortilla de harina con queso gratinado y pastor.", precio: 65, img: "", etiquetas: ["cerdo", "queso"] },
        { id: "gringa-bistec", nombre: "Gringa de bistec", desc: "Tortilla de harina con queso gratinado y bistec.", precio: 70, img: "", etiquetas: ["res", "queso"] }
      ]
    },
    {
      id: "extras",
      nombre: "Extras",
      productos: [
        { id: "papas", nombre: "Papas a la francesa", desc: "Porción individual con sal de la casa.", precio: 35, img: "", etiquetas: ["vegetariano", "sin picante"] },
        { id: "frijoles", nombre: "Frijoles charros", desc: "Vaso de 300 ml.", precio: 30, img: "", etiquetas: ["sin picante"] }
      ]
    },
    {
      id: "bebidas",
      nombre: "Bebidas",
      productos: [
        { id: "horchata", nombre: "Agua de horchata", desc: "Vaso de 500 ml.", precio: 30, img: "", etiquetas: ["sin picante"] },
        { id: "jamaica", nombre: "Agua de jamaica", desc: "Vaso de 500 ml.", precio: 30, img: "", etiquetas: ["sin picante"] },
        { id: "refresco", nombre: "Refresco", desc: "Lata de 355 ml.", precio: 28, img: "", etiquetas: [] }
      ]
    }
  ],

  pagos: ["Transferencia", "Efectivo", "Tarjeta al recibir"]
};
