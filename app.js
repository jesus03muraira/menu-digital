(async function () {
  const M = window.MENU;
  const SB = window.SUPABASE || {};
  const conBase = SB.url && SB.key && SB.key !== "PENDIENTE";
  const headers = { apikey: SB.key, "Content-Type": "application/json" };
  let abierto = true;

  // ---------- Cargar menú y configuración desde la base de datos ----------
  if (conBase) {
    try {
      const [rp, rc] = await Promise.all([
        fetch(SB.url + "/rest/v1/productos?select=*&activo=eq.true&order=orden", { headers }),
        fetch(SB.url + "/rest/v1/config?select=*&id=eq.1", { headers })
      ]);
      if (!rp.ok || !rc.ok) throw new Error("respuesta " + rp.status + "/" + rc.status);
      const filas = await rp.json();
      const cfg = (await rc.json())[0];
      if (filas.length) {
        const cats = [];
        filas.forEach((f) => {
          let c = cats.find((x) => x.nombre === f.categoria);
          if (!c) { c = { id: f.categoria.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-"), nombre: f.categoria, productos: [] }; cats.push(c); }
          c.productos.push({ id: f.id, nombre: f.nombre, desc: f.descripcion, precio: Number(f.precio), img: f.img, etiquetas: f.etiquetas || [], agotado: f.agotado });
        });
        M.categorias = cats;
      }
      if (cfg) { abierto = cfg.abierto; M.costoEnvio = Number(cfg.costo_envio); }
    } catch (err) {
      console.warn("No se pudo leer la base de datos; se usa menu.js", err);
    }
  }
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
  if (!abierto) {
    document.querySelector(".open").textContent = "Cerrado";
    document.querySelector(".open").classList.add("cerrado");
    $("avisoCerrado").hidden = false;
  }
  if (M.portada) {
    $("cover").style.backgroundImage = "url('" + M.portada + "')";
    $("cover").classList.add("con-foto");
  }
  M.pagos.forEach((p) => {
    const o = document.createElement("option");
    o.textContent = p;
    $("pago").appendChild(o);
  });

  // Datos del cliente de su pedido anterior y aviso de pedido en curso
  try {
    const d = JSON.parse(localStorage.getItem("datosCliente") || "null");
    if (d) { $("cliente").value = d.nombre || ""; $("telefono").value = d.tel || ""; $("direccion").value = d.dir || ""; }
    const a = JSON.parse(localStorage.getItem("pedidoActivo") || "null");
    if (a && Date.now() - a.desde < 6 * 3600 * 1000) {
      $("enCurso").href = "pedido.html?id=" + a.id + "&t=" + a.t;
      $("enCursoTxt").textContent = "Tienes un pedido en curso (#" + a.id + ")";
      $("enCurso").hidden = false;
    }
  } catch (e) {}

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
          (p.agotado ? '<span class="tag-agotado">Agotado</span>' : abierto ? botonAgregar(p) : "") + "</div></div>";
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
  async function enviar() {
    const nombre = $("cliente").value.trim();
    const dir = $("direccion").value.trim();
    const tel = $("telefono").value.replace(/\D/g, "").slice(-10);
    if (!nombre) return mostrarError("Escribe tu nombre.");
    if (tel.length !== 10) return mostrarError("Escribe tu WhatsApp a 10 dígitos para avisarte cómo va tu pedido.");
    if (entrega === "domicilio" && !dir) return mostrarError("Escribe tu dirección.");
    const boton = $("enviar");
    boton.disabled = true;
    $("error").hidden = true;

    let folio = null;
    let token = null;
    let envio = entrega === "domicilio" ? M.costoEnvio : 0;
    let total = subtotal() + envio;
    if (conBase) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        const r = await fetch(SB.url + "/rest/v1/rpc/crear_pedido", {
          method: "POST", headers, signal: ctrl.signal,
          body: JSON.stringify({
            p_cliente: nombre, p_telefono: "52" + tel, p_entrega: entrega, p_direccion: entrega === "domicilio" ? dir : "",
            p_pago: $("pago").value, p_notas: $("notas").value.trim(),
            p_items: Object.entries(carrito).map(([id, cantidad]) => ({ id, cantidad }))
          })
        });
        clearTimeout(t);
        const datos = await r.json();
        if (!r.ok) {
          // El restaurante cerró o un producto se agotó: avisar en vez de mandar el pedido
          if (datos && /cerrado|no disponible|inválido/i.test(datos.message || "")) {
            mostrarError(/cerrado/i.test(datos.message) ? "El restaurante está cerrado en este momento." : "Uno de tus productos ya no está disponible. Actualiza la página.");
            boton.disabled = false;
            return;
          }
          throw new Error(datos && datos.message);
        }
        folio = datos.id;
        token = datos.token;
        envio = Number(datos.envio);
        total = Number(datos.total);
      } catch (err) {
        console.warn("No se guardó el pedido; se envía solo por WhatsApp", err);
      }
    }

    const lineas = Object.entries(carrito).map(([id, q]) => "• " + q + " × " + productos[id].nombre + " — " + fmt(productos[id].precio * q));
    const msg = [
      folio ? "Hola, quiero hacer un pedido (#" + folio + "):" : "Hola, quiero hacer un pedido:",
      "",
      ...lineas,
      "",
      "Subtotal: " + fmt(subtotal()),
      entrega === "domicilio" ? "Envío: " + fmt(envio) : null,
      "*Total: " + fmt(total) + "*",
      "",
      "Nombre: " + nombre,
      "WhatsApp: " + tel,
      "Entrega: " + (entrega === "domicilio" ? "A domicilio — " + dir : "Paso a recoger"),
      "Pago: " + $("pago").value,
      $("notas").value.trim() ? "Notas: " + $("notas").value.trim() : null
    ].filter((l) => l !== null).join("\n");
    boton.disabled = false;
    const wa = "https://wa.me/" + M.whatsapp + "?text=" + encodeURIComponent(msg);
    if (folio && token) {
      // Pedido guardado: ir a la página de seguimiento, que tiene el botón para mandarlo por WhatsApp
      const seguimiento = "pedido.html?id=" + folio + "&t=" + token;
      const link = new URL(seguimiento, location.href).href;
      const msgConLink = msg + "\n\nSeguimiento: " + link;
      try {
        localStorage.setItem("pedidoActivo", JSON.stringify({ id: folio, t: token, desde: Date.now() }));
        localStorage.setItem("datosCliente", JSON.stringify({ nombre, tel, dir }));
        sessionStorage.setItem("wa-" + folio, "https://wa.me/" + M.whatsapp + "?text=" + encodeURIComponent(msgConLink));
      } catch (e) {}
      window.location.href = seguimiento + "&nuevo=1";
    } else {
      window.location.href = wa;
    }
  }

  function mostrarError(t) {
    $("error").textContent = t;
    $("error").hidden = false;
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
