(function () {
  const M = window.MENU;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => "$" + n.toLocaleString("es-MX");
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  const productos = {};
  M.categorias.forEach((c) => c.productos.forEach((p) => (productos[p.id] = p)));

  const carrito = {}; // id -> cantidad
  let entrega = "domicilio";

  // ---------- Encabezado ----------
  document.title = M.restaurante + " · Menú";
  $("nombre").textContent = M.restaurante;
  $("logo").textContent = M.iniciales;
  $("horario").textContent = M.horario;
  $("tiempo").textContent = M.tiempoEntrega;
  $("envio").textContent = M.costoEnvio;
  if (M.portada) {
    $("cover").style.backgroundImage = "url('" + M.portada + "')";
    $("cover").classList.add("con-foto");
  }
  M.pagos.forEach((p) => {
    const o = document.createElement("option");
    o.textContent = p;
    $("pago").appendChild(o);
  });

  // ---------- Pestañas ----------
  M.categorias.forEach((c, i) => {
    const b = document.createElement("button");
    b.textContent = c.nombre;
    b.dataset.cat = c.id;
    if (i === 0) b.classList.add("activo");
    b.onclick = () => document.getElementById("cat-" + c.id)?.scrollIntoView({ behavior: "smooth" });
    $("tabs").appendChild(b);
  });

  // ---------- Lista ----------
  function botonAgregar(p) {
    const q = carrito[p.id] || 0;
    if (!q) {
      return '<button class="add" data-mas="' + p.id + '" aria-label="Agregar ' + p.nombre + '">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg></button>';
    }
    return '<div class="add"><button data-menos="' + p.id + '" aria-label="Quitar uno">−</button><span>' + q +
      '</span><button data-mas="' + p.id + '" aria-label="Agregar uno">+</button></div>';
  }

  function pintarLista() {
    const q = norm($("buscar").value.trim());
    let html = "";
    let hay = false;
    M.categorias.forEach((c) => {
      const lista = c.productos.filter((p) => {
        if (!q) return true;
        const texto = norm([p.nombre, p.desc, c.nombre, ...(p.etiquetas || [])].join(" "));
        return q.split(/\s+/).every((w) => texto.includes(w)) || (p.etiquetas || []).some((e) => norm(e) === q);
      });
      if (!lista.length) return;
      hay = true;
      html += '<h2 id="cat-' + c.id + '" data-cat="' + c.id + '">' + c.nombre + "</h2>";
      lista.forEach((p) => {
        const img = p.img ? ' style="background-image:url(\'' + p.img + '\')"' : "";
        html += '<div class="item' + (p.agotado ? " agotado" : "") + '">' +
          '<div class="txt"><span class="nom">' + p.nombre + '</span><span class="desc">' + p.desc +
          '</span><span class="precio">' + fmt(p.precio) + "</span></div>" +
          '<div class="foto"><div class="img"' + img + ">" + (p.img ? "" : "Foto") + "</div>" +
          (p.agotado ? '<span class="tag-agotado">Agotado</span>' : botonAgregar(p)) + "</div></div>";
      });
    });
    $("lista").innerHTML = html;
    $("vacio").hidden = hay;
  }

  // ---------- Carrito ----------
  function cambiar(id, d) {
    carrito[id] = Math.max(0, (carrito[id] || 0) + d);
    if (!carrito[id]) delete carrito[id];
    actualizar();
  }
  function subtotal() {
    return Object.entries(carrito).reduce((s, [id, q]) => s + productos[id].precio * q, 0);
  }
  function piezas() {
    return Object.values(carrito).reduce((s, q) => s + q, 0);
  }

  function pintarHoja() {
    $("lineas").innerHTML = Object.entries(carrito).map(([id, q]) => {
      const p = productos[id];
      return '<div class="linea"><div class="qty"><button data-menos="' + id + '" aria-label="Quitar uno">−</button><span>' + q +
        '</span><button data-mas="' + id + '" aria-label="Agregar uno">+</button></div><span class="n">' + p.nombre +
        '</span><span class="p">' + fmt(p.precio * q) + "</span></div>";
    }).join("");

    const s = productos[M.sugerido];
    $("sugerencia").innerHTML = s && !carrito[s.id] && !s.agotado
      ? '<h3>Combina bien con tu pedido</h3><div class="sug"><div class="img"' +
        (s.img ? ' style="background-image:url(\'' + s.img + '\')"' : "") + '></div><div class="t"><span>' + s.nombre +
        "</span><span>" + fmt(s.precio) + '</span></div><button class="btn-borde" data-mas="' + s.id + '">Agregar</button></div>'
      : "";

    const envio = entrega === "domicilio" ? M.costoEnvio : 0;
    $("subtotal").textContent = fmt(subtotal());
    $("envioTotal").textContent = fmt(envio);
    $("filaEnvio").hidden = entrega !== "domicilio";
    $("campoDireccion").hidden = entrega !== "domicilio";
    $("total").textContent = fmt(subtotal() + envio);
  }

  function actualizar() {
    pintarLista();
    $("barra").hidden = piezas() === 0;
    $("badge").textContent = piezas();
    $("subtotalBarra").textContent = fmt(subtotal());
    if (!$("hoja").hidden) {
      if (piezas() === 0) cerrar();
      else pintarHoja();
    }
  }

  function abrir() { pintarHoja(); $("hoja").hidden = false; document.body.style.overflow = "hidden"; }
  function cerrar() { $("hoja").hidden = true; document.body.style.overflow = ""; $("error").hidden = true; }

  // ---------- Enviar por WhatsApp ----------
  function enviar() {
    const nombre = $("cliente").value.trim();
    const dir = $("direccion").value.trim();
    if (!nombre || (entrega === "domicilio" && !dir)) {
      $("error").textContent = entrega === "domicilio" ? "Escribe tu nombre y dirección." : "Escribe tu nombre.";
      $("error").hidden = false;
      return;
    }
    const envio = entrega === "domicilio" ? M.costoEnvio : 0;
    const lineas = Object.entries(carrito).map(([id, q]) => "• " + q + " × " + productos[id].nombre + " — " + fmt(productos[id].precio * q));
    const msg = [
      "Hola, quiero hacer un pedido:",
      "",
      ...lineas,
      "",
      "Subtotal: " + fmt(subtotal()),
      entrega === "domicilio" ? "Envío: " + fmt(envio) : null,
      "*Total: " + fmt(subtotal() + envio) + "*",
      "",
      "Nombre: " + nombre,
      "Entrega: " + (entrega === "domicilio" ? "A domicilio — " + dir : "Paso a recoger"),
      "Pago: " + $("pago").value,
      $("notas").value.trim() ? "Notas: " + $("notas").value.trim() : null
    ].filter((l) => l !== null).join("\n");
    window.open("https://wa.me/" + M.whatsapp + "?text=" + encodeURIComponent(msg), "_blank");
  }

  // ---------- Eventos ----------
  document.addEventListener("click", (e) => {
    const mas = e.target.closest("[data-mas]");
    const menos = e.target.closest("[data-menos]");
    if (mas) cambiar(mas.dataset.mas, 1);
    if (menos) cambiar(menos.dataset.menos, -1);
  });
  $("buscar").addEventListener("input", () => pintarLista());
  $("verPedido").onclick = abrir;
  $("cerrar").onclick = cerrar;
  $("cerrarFondo").onclick = cerrar;
  $("enviar").onclick = enviar;
  document.querySelectorAll("[data-entrega]").forEach((b) => {
    b.onclick = () => {
      entrega = b.dataset.entrega;
      document.querySelectorAll("[data-entrega]").forEach((x) => x.setAttribute("aria-checked", x === b));
      pintarHoja();
    };
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("hoja").hidden) cerrar(); });

  // Pestaña activa al hacer scroll
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("activo", b.dataset.cat === en.target.dataset.cat));
      }
    });
  }, { rootMargin: "-60px 0px -70% 0px" });
  const observar = () => document.querySelectorAll(".lista h2").forEach((h) => obs.observe(h));
  const pintarOrig = pintarLista;
  pintarLista = function () { obs.disconnect(); pintarOrig(); observar(); };

  actualizar();
})();
