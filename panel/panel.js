(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => "$" + Number(n).toLocaleString("es-MX", { maximumFractionDigits: 2 });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SB = window.SUPABASE;
  const db = window.supabase.createClient(SB.url, SB.key);

  // Siguiente estatus según el tipo de entrega
  function siguiente(p) {
    if (p.estatus === "nuevo") return ["preparando", "Aceptar"];
    if (p.estatus === "preparando") return ["listo", "Marcar listo"];
    if (p.estatus === "listo") return p.entrega === "domicilio" ? ["en_camino", "Salió a entregar"] : ["entregado", "Entregado"];
    if (p.estatus === "en_camino") return ["entregado", "Entregado"];
    return null;
  }
  const ETIQUETA = { nuevo: "Nuevo", preparando: "Preparando", listo: "Listo", en_camino: "En camino", entregado: "Entregado", cancelado: "Cancelado" };
  const RESTAURANTE = (window.MENU && window.MENU.restaurante) || "el restaurante";
  const BASE = new URL("../", location.href).href;
  let avisarWa = localStorage.getItem("avisarWa") !== "0";

  // Abre WhatsApp con el aviso para el cliente (se llama dentro del clic para que el navegador lo permita)
  function avisarCliente(p, estatus) {
    if (!avisarWa || !p.telefono) return;
    const link = BASE + "pedido.html?id=" + p.id + "&t=" + p.token;
    const msg = window.ESTADOS.mensaje({ ...p, estatus }, RESTAURANTE, link);
    window.open("https://wa.me/" + p.telefono + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
  }

  let pedidos = [];
  let productos = [];
  let filtro = "activos";
  let vistos = new Set();
  let primeraCarga = true;
  let timer = null;

  $("nombreNegocio").textContent = (window.MENU && window.MENU.restaurante) || "Tu negocio";
  $("fecha").textContent = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });

  function toast(t) {
    $("toast").textContent = t;
    $("toast").hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => ($("toast").hidden = true), 2200);
  }

  // ---------- Sesión ----------
  async function iniciar() {
    const { data } = await db.auth.getSession();
    if (!data.session) return mostrarLogin();
    const { data: ok, error } = await db.rpc("es_dueno");
    if (error || !ok) {
      await db.auth.signOut();
      return mostrarLogin("Esta cuenta no tiene acceso al panel.");
    }
    $("usuario").textContent = data.session.user.email;
    $("vistaLogin").hidden = true;
    $("vistaPanel").hidden = false;
    await Promise.all([cargarConfig(), cargarPedidos(), cargarProductos()]);
    clearInterval(timer);
    timer = setInterval(cargarPedidos, 15000);
    // Revisar cada minuto si se publicó una versión nueva del panel
    setInterval(() => window.revisarVersion && window.revisarVersion(), 60000);
  }

  function mostrarLogin(msg) {
    clearInterval(timer);
    $("vistaPanel").hidden = true;
    $("vistaLogin").hidden = false;
    $("errorLogin").hidden = !msg;
    $("errorLogin").textContent = msg || "";
  }

  $("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("btnEntrar").disabled = true;
    const { error } = await db.auth.signInWithPassword({ email: $("correo").value.trim(), password: $("clave").value });
    $("btnEntrar").disabled = false;
    if (error) return mostrarLogin("Correo o contraseña incorrectos.");
    $("clave").value = "";
    iniciar();
  });

  $("avisarWa").checked = avisarWa;
  $("avisarWa").addEventListener("change", () => {
    avisarWa = $("avisarWa").checked;
    localStorage.setItem("avisarWa", avisarWa ? "1" : "0");
    toast(avisarWa ? "Se abrirá WhatsApp en cada cambio" : "Avisos por WhatsApp desactivados");
  });

  $("salir").onclick = async () => { await db.auth.signOut(); mostrarLogin(); };

  // ---------- Abierto / cerrado y envío ----------
  async function cargarConfig() {
    const { data } = await db.from("config").select("*").eq("id", 1).single();
    if (!data) return;
    pintarAbierto(data.abierto);
    $("costoEnvio").value = Number(data.costo_envio);
  }
  function pintarAbierto(v) {
    $("abierto").checked = v;
    $("txtAbierto").textContent = v ? "Abierto" : "Cerrado";
    $("pillAbierto").classList.toggle("cerrado", !v);
  }
  $("abierto").addEventListener("change", async () => {
    const v = $("abierto").checked;
    pintarAbierto(v);
    const { error } = await db.from("config").update({ abierto: v, actualizado: new Date().toISOString() }).eq("id", 1);
    if (error) { pintarAbierto(!v); return toast("No se pudo guardar"); }
    toast(v ? "Abierto: el menú recibe pedidos" : "Cerrado: el menú no recibe pedidos");
  });
  $("costoEnvio").addEventListener("change", async () => {
    const v = Math.max(0, Number($("costoEnvio").value) || 0);
    const { error } = await db.from("config").update({ costo_envio: v }).eq("id", 1);
    toast(error ? "No se pudo guardar" : "Costo de envío guardado");
  });

  // ---------- Pedidos ----------
  async function cargarPedidos() {
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    const { data, error } = await db.from("pedidos").select("*").gte("creado", inicio.toISOString()).order("creado", { ascending: false });
    if (error) { if (error.code === "PGRST301" || /JWT/i.test(error.message)) mostrarLogin("Tu sesión expiró."); return; }
    const nuevos = data.filter((p) => p.estatus === "nuevo" && !vistos.has(p.id));
    if (!primeraCarga && nuevos.length) {
      toast(nuevos.length === 1 ? "Nuevo pedido #" + nuevos[0].id : nuevos.length + " pedidos nuevos");
      try { navigator.vibrate && navigator.vibrate(200); } catch (e) {}
    }
    data.forEach((p) => vistos.add(p.id));
    primeraCarga = false;
    pedidos = data;
    pintarPedidos();
  }

  function pintarPedidos() {
    const validos = pedidos.filter((p) => p.estatus !== "cancelado");
    const ventas = validos.reduce((s, p) => s + Number(p.total), 0);
    $("kPedidos").textContent = validos.length;
    $("kVentas").textContent = fmt(ventas);
    $("kTicket").textContent = fmt(validos.length ? Math.round(ventas / validos.length) : 0);

    const activos = pedidos.filter((p) => ["nuevo", "preparando", "listo", "en_camino"].includes(p.estatus));
    $("cActivos").textContent = activos.length ? "(" + activos.length + ")" : "";
    const nNuevos = pedidos.filter((p) => p.estatus === "nuevo").length;
    $("puntoNuevos").hidden = !nNuevos;
    document.title = (nNuevos ? "(" + nNuevos + ") " : "") + "Panel del restaurante";

    const lista = filtro === "activos" ? activos : pedidos;
    $("sinPedidos").hidden = lista.length > 0;
    $("listaPedidos").innerHTML = lista.map((p) => {
      const hora = new Date(p.creado).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
      const items = (p.items || []).map((i) => "<li><span>" + i.cantidad + " × " + esc(i.nombre) + "</span><span>" + fmt(i.precio * i.cantidad) + "</span></li>").join("");
      const sig = siguiente(p);
      const tel = p.telefono ? p.telefono.replace(/^52/, "") : "";
      return '<article class="tarjeta pedido' + (p.estatus === "nuevo" ? " es-nuevo" : "") + '">' +
        '<div class="ped-head"><strong>#' + p.id + " · " + esc(p.cliente) + '</strong><span class="estatus e-' + p.estatus + '">' + ETIQUETA[p.estatus] + "</span></div>" +
        '<div class="ped-meta">' + hora + " · " + (p.entrega === "domicilio" ? "A domicilio: " + esc(p.direccion) : "Pasa a recoger") + "<br>Pago: " + esc(p.pago) + (tel ? ' · WhatsApp: <a href="https://wa.me/' + esc(p.telefono) + '" target="_blank" rel="noopener">' + esc(tel) + "</a>" : "") + "</div>" +
        '<ul class="ped-items">' + items + "</ul>" +
        (p.notas ? '<p class="ped-notas">' + esc(p.notas) + "</p>" : "") +
        '<div class="ped-pie"><span class="ped-total">Total ' + fmt(p.total) + (Number(p.envio) ? ' <span class="suave">(incluye envío ' + fmt(p.envio) + ")</span>" : "") + "</span>" +
        '<span class="ped-acciones">' +
        (sig ? '<button class="btn-texto" data-cancelar="' + p.id + '">Cancelar</button><button class="btn-negro" style="min-height:40px;font-size:13px" data-avanzar="' + p.id + '" data-a="' + sig[0] + '">' + sig[1] + "</button>" : "") +
        "</span></div></article>";
    }).join("");
  }

  async function cambiarEstatus(id, estatus) {
    const p = pedidos.find((x) => x.id === id);
    const antes = p.estatus;
    p.estatus = estatus;
    pintarPedidos();
    const { error } = await db.from("pedidos").update({ estatus }).eq("id", id);
    if (error) { p.estatus = antes; pintarPedidos(); toast("No se pudo actualizar"); }
  }

  $("listaPedidos").addEventListener("click", (e) => {
    const av = e.target.closest("[data-avanzar]");
    const ca = e.target.closest("[data-cancelar]");
    if (av) {
      const p = pedidos.find((x) => x.id === Number(av.dataset.avanzar));
      avisarCliente(p, av.dataset.a);
      cambiarEstatus(p.id, av.dataset.a);
    }
    if (ca && confirmarCancelar(ca)) {
      const p = pedidos.find((x) => x.id === Number(ca.dataset.cancelar));
      avisarCliente(p, "cancelado");
      cambiarEstatus(p.id, "cancelado");
    }
  });
  // Cancelar pide un segundo toque en vez de un cuadro de diálogo
  function confirmarCancelar(b) {
    if (b.dataset.seguro) return true;
    b.dataset.seguro = "1";
    b.textContent = "¿Seguro? Toca otra vez";
    b.style.color = "#A3261B";
    setTimeout(() => { if (b.isConnected) { delete b.dataset.seguro; b.textContent = "Cancelar"; b.style.color = ""; } }, 3000);
    return false;
  }

  document.querySelectorAll("[data-filtro]").forEach((b) => {
    b.onclick = () => {
      filtro = b.dataset.filtro;
      document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-selected", x === b));
      pintarPedidos();
    };
  });

  // ---------- Menú ----------
  async function cargarProductos() {
    const { data } = await db.from("productos").select("*").order("orden");
    productos = data || [];
    pintarProductos();
  }

  function pintarProductos() {
    const cats = [...new Set(productos.map((p) => p.categoria))];
    $("categorias").innerHTML = cats.map((c) => '<option value="' + esc(c) + '">').join("");
    $("listaProductos").innerHTML = cats.map((c) =>
      '<div class="cat-titulo">' + esc(c) + "</div>" +
      productos.filter((p) => p.categoria === c).map((p) =>
        '<div class="prod' + (p.activo ? "" : " inactivo") + '">' +
        '<span class="nom">' + esc(p.nombre) + "</span>" +
        '<label class="precio">$<input type="number" min="0" step="0.5" inputmode="decimal" value="' + Number(p.precio) + '" data-precio="' + esc(p.id) + '" aria-label="Precio de ' + esc(p.nombre) + '"></label>' +
        '<div class="checks">' +
        '<label><input type="checkbox" data-agotado="' + esc(p.id) + '"' + (p.agotado ? " checked" : "") + "> Agotado hoy</label>" +
        '<label><input type="checkbox" data-activo="' + esc(p.id) + '"' + (p.activo ? "" : " checked") + "> Ocultar del menú</label>" +
        "</div></div>"
      ).join("")
    ).join("");
  }

  async function guardarProducto(id, cambios, msg) {
    const { error } = await db.from("productos").update(cambios).eq("id", id);
    if (error) { toast("No se pudo guardar"); return cargarProductos(); }
    Object.assign(productos.find((p) => p.id === id), cambios);
    pintarProductos();
    toast(msg);
  }

  $("listaProductos").addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.precio) guardarProducto(t.dataset.precio, { precio: Math.max(0, Number(t.value) || 0) }, "Precio guardado");
    if (t.dataset.agotado) guardarProducto(t.dataset.agotado, { agotado: t.checked }, t.checked ? "Marcado como agotado" : "Disponible otra vez");
    if (t.dataset.activo) guardarProducto(t.dataset.activo, { activo: !t.checked }, t.checked ? "Oculto del menú" : "Visible en el menú");
  });

  $("formNuevo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = $("nNombre").value.trim();
    let id = nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "producto";
    if (productos.some((p) => p.id === id)) id += "-" + Date.now().toString(36).slice(-4);
    const fila = {
      id, nombre,
      categoria: $("nCategoria").value.trim(),
      precio: Math.max(0, Number($("nPrecio").value) || 0),
      descripcion: $("nDesc").value.trim(),
      orden: productos.reduce((m, p) => Math.max(m, p.orden), 0) + 1
    };
    const { error } = await db.from("productos").insert(fila);
    if (error) return toast("No se pudo agregar");
    e.target.reset();
    toast("Producto agregado");
    cargarProductos();
  });

  // ---------- Navegación ----------
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("[data-tab]").forEach((x) => x.removeAttribute("aria-current"));
      b.setAttribute("aria-current", "page");
      ["pedidos", "menu", "ajustes"].forEach((t) => ($("tab-" + t).hidden = t !== b.dataset.tab));
      window.scrollTo(0, 0);
    };
  });

  iniciar();
})();
