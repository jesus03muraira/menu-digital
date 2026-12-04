(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => "$" + Number(n).toLocaleString("es-MX", { maximumFractionDigits: 2 });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SB = window.SUPABASE;
  const E = window.ESTADOS;
  const q = new URLSearchParams(location.search);
  const id = Number(q.get("id"));
  const token = q.get("t");
  let anterior = null;
  let timer = null;

  // Botón para mandar el pedido por WhatsApp (solo justo después de pedir)
  const wa = sessionStorage.getItem("wa-" + id);
  if (wa) {
    $("btnWa").href = wa;
    $("pasoWa").hidden = false;
    $("btnWa").addEventListener("click", () => {
      setTimeout(() => { $("pasoWa").hidden = true; }, 800);
      sessionStorage.removeItem("wa-" + id);
    });
  }
  if (q.get("nuevo")) history.replaceState(null, "", location.pathname + "?id=" + id + "&t=" + token);

  async function consultar() {
    try {
      const r = await fetch(SB.url + "/rest/v1/rpc/estado_pedido", {
        method: "POST",
        headers: { apikey: SB.key, "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: id, p_token: token })
      });
      const p = await r.json();
      if (!r.ok || !p) throw new Error("no encontrado");
      pintar(p);
    } catch (e) {
      if (anterior === null) {
        $("titulo").textContent = "No encontramos este pedido";
        $("detalle").textContent = "Revisa que el link esté completo.";
        clearInterval(timer);
      }
    }
  }

  function pintar(p) {
    const t = E.texto(p.estatus, p.entrega);
    $("folio").textContent = "Pedido #" + p.id + " · " + (p.entrega === "domicilio" ? "A domicilio" : "Para recoger");
    $("titulo").textContent = t.titulo;
    $("detalle").textContent = t.detalle;
    document.title = t.titulo + " · #" + p.id;

    const pasos = E.pasos(p.entrega);
    const idx = pasos.findIndex(([k]) => k === p.estatus);
    $("pasos").classList.toggle("cancelado", p.estatus === "cancelado");
    $("pasos").innerHTML = pasos.map(([k, nombre], i) => {
      const cls = p.estatus === "cancelado" ? "" : i < idx || p.estatus === "entregado" ? "hecho" : i === idx ? "actual" : "";
      return '<li class="' + cls + '"><span class="bola">' + (cls === "hecho" ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>' : "") + "</span>" + esc(nombre) + "</li>";
    }).join("");

    $("items").innerHTML = (p.items || []).map((i) => "<li><span>" + i.cantidad + " × " + esc(i.nombre) + "</span><span>" + fmt(i.precio * i.cantidad) + "</span></li>").join("");
    $("totales").innerHTML = (Number(p.envio) ? "<div><span>Envío</span><span>" + fmt(p.envio) + "</span></div>" : "") +
      '<div class="total"><span>Total</span><span>' + fmt(p.total) + "</span></div>";
    $("resumen").hidden = false;

    if (p.estatus !== "nuevo") { $("pasoWa").hidden = true; sessionStorage.removeItem("wa-" + id); }
    if (anterior && anterior !== p.estatus) avisar(t.titulo, t.detalle);
    anterior = p.estatus;

    const terminado = p.estatus === "entregado" || p.estatus === "cancelado";
    if (terminado) {
      clearInterval(timer);
      try {
        const a = JSON.parse(localStorage.getItem("pedidoActivo") || "null");
        if (a && a.id === p.id) localStorage.removeItem("pedidoActivo");
      } catch (e) {}
    }
    prepararAvisos(terminado);
  }

  // ---------- Notificaciones en el teléfono ----------
  function soporta() { return "Notification" in window && "serviceWorker" in navigator; }

  function prepararAvisos(terminado) {
    if (terminado) { $("avisos").hidden = true; return; }
    if (!soporta()) {
      $("notaAvisos").hidden = false;
      $("notaAvisos").textContent = /iPhone|iPad/.test(navigator.userAgent)
        ? "En iPhone las notificaciones de páginas web no están disponibles: deja esta página abierta o espera el WhatsApp del restaurante."
        : "Tu navegador no permite notificaciones: deja esta página abierta o espera el WhatsApp del restaurante.";
      return;
    }
    $("avisos").hidden = false;
    if (Notification.permission === "granted") {
      $("btnAvisos").hidden = true;
      $("avisosTxt").textContent = "Activados. Deja esta página abierta en segundo plano.";
    } else if (Notification.permission === "denied") {
      $("btnAvisos").hidden = true;
      $("avisosTxt").textContent = "Bloqueaste los avisos para esta página. Puedes activarlos en los ajustes del navegador.";
    }
  }

  $("btnAvisos").addEventListener("click", async () => {
    try {
      await navigator.serviceWorker.register("sw.js");
      await Notification.requestPermission();
    } catch (e) {}
    prepararAvisos(false);
  });

  async function avisar(titulo, cuerpo) {
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
    if (!soporta() || Notification.permission !== "granted") return;
    try {
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("sw.js"));
      await reg.showNotification(titulo, { body: cuerpo + " (pedido #" + id + ")", tag: "pedido-" + id, renotify: true, data: { url: location.href } });
    } catch (e) {
      try { new Notification(titulo, { body: cuerpo }); } catch (e2) {}
    }
  }

  if (!id || !token) {
    $("titulo").textContent = "No encontramos este pedido";
    $("detalle").textContent = "Revisa que el link esté completo.";
    return;
  }
  if (soporta() && Notification.permission === "granted") navigator.serviceWorker.register("sw.js").catch(() => {});
  consultar();
  timer = setInterval(consultar, 8000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) consultar(); });
})();
