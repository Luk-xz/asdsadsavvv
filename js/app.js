/* =====================================================================
   APP BASE – Maquetador UX (HCI)
   Se copia COMPLETO como js/app.js. Todo funciona con atributos data-*
   en el HTML, así que normalmente NO hace falta escribir JS nuevo.
   Para personalizar respuestas del chat IA, en el HTML (antes de app.js):
     <script>window.RESPUESTAS_IA = [{ claves:["requisito"], texto:"..." }];</script>
   ===================================================================== */
(function () {
  "use strict";

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- Almacenamiento seguro (puede fallar en algunos navegadores) ---------- */
  function leer(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }
  function guardar(clave, valor) { try { localStorage.setItem(clave, valor); } catch (e) { /* sin almacenamiento */ } }

  /* ---------- 1. TOAST (feedback / visibilidad del estado) ----------
     Uso: <button data-toast="Postulación enviada correctamente">Enviar</button>
     Opcional: data-deshacer="true" muestra botón "Deshacer". */
  var toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  document.body.appendChild(toast);
  var temporizador;

  function mostrarToast(mensaje, alDeshacer) {
    toast.innerHTML = "";
    var span = document.createElement("span");
    span.textContent = mensaje;
    toast.appendChild(span);
    if (alDeshacer) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "Deshacer";
      b.addEventListener("click", function () { alDeshacer(); ocultarToast(); });
      toast.appendChild(b);
    }
    toast.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(ocultarToast, alDeshacer ? 6000 : 3500);
  }
  function ocultarToast() { toast.classList.remove("visible"); }
  window.mostrarToast = mostrarToast;

  /* ---------- 2. ACCESIBILIDAD: tamaño de texto y alto contraste ----------
     Uso: <button data-acc="menos">A−</button> <button data-acc="mas">A+</button>
          <button data-acc="contraste" aria-pressed="false">◐</button> */
  var html = document.documentElement;
  var nivel = parseInt(leer("acc-texto") || "0", 10);
  function aplicarTexto() {
    html.classList.remove("texto-1", "texto-2", "texto-3");
    if (nivel > 0) html.classList.add("texto-" + nivel);
  }
  aplicarTexto();
  if (leer("acc-contraste") === "1") html.classList.add("alto-contraste");

  /* ---------- 3. Pestañas ARIA ---------- */
  $$(".pestanas").forEach(function (cont) {
    var tabs = $$('[role="tab"]', cont);
    function activar(tab) {
      tabs.forEach(function (t) {
        var activo = t === tab;
        t.setAttribute("aria-selected", activo ? "true" : "false");
        t.tabIndex = activo ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !activo;
      });
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { activar(t); });
      t.addEventListener("keydown", function (e) {
        var sig = null;
        if (e.key === "ArrowRight") sig = tabs[(i + 1) % tabs.length];
        if (e.key === "ArrowLeft") sig = tabs[(i - 1 + tabs.length) % tabs.length];
        if (sig) { sig.focus(); activar(sig); e.preventDefault(); }
      });
    });
    var inicial = tabs.filter(function (t) { return t.getAttribute("aria-selected") === "true"; })[0] || tabs[0];
    if (inicial) activar(inicial);
  });

  /* ---------- 4. Delegación de clics (data-*) ---------- */
  document.addEventListener("click", function (e) {
    var el;

    // Accesibilidad
    if ((el = e.target.closest("[data-acc]"))) {
      var acc = el.getAttribute("data-acc");
      if (acc === "mas" && nivel < 3) nivel++;
      if (acc === "menos" && nivel > 0) nivel--;
      if (acc === "mas" || acc === "menos") {
        aplicarTexto(); guardar("acc-texto", String(nivel));
        mostrarToast("Tamaño de texto: " + (100 + nivel * 12.5) + " %");
      }
      if (acc === "contraste") {
        var on = html.classList.toggle("alto-contraste");
        guardar("acc-contraste", on ? "1" : "0");
        $$('[data-acc="contraste"]').forEach(function (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); });
        mostrarToast(on ? "Alto contraste activado" : "Alto contraste desactivado");
      }
      return;
    }

    // Mostrar / ocultar (desplegables, filtros, "¿Por qué veo esto?")
    // Uso: <button data-toggle="#idPanel" aria-expanded="false">...</button>
    if ((el = e.target.closest("[data-toggle]"))) {
      var obj = $(el.getAttribute("data-toggle"));
      if (obj) {
        obj.hidden = !obj.hidden;
        el.setAttribute("aria-expanded", obj.hidden ? "false" : "true");
      }
    }

    // Abrir modal: <button data-abrir="#idDialog">  Cerrar: <button data-cerrar>
    if ((el = e.target.closest("[data-abrir]"))) {
      var dlg = $(el.getAttribute("data-abrir"));
      if (dlg && dlg.showModal) dlg.showModal();
      return;
    }
    if ((el = e.target.closest("[data-cerrar]"))) {
      var d = el.closest("dialog");
      if (d) d.close();
    }

    // Chips de filtro: <button class="chip" aria-pressed="false" data-filtro="remoto">
    // Contenedor: <div data-filtrable> con hijos data-cat="remoto presencial"
    if ((el = e.target.closest(".chip:not([data-preguntar])"))) {
      var pres = el.getAttribute("aria-pressed") === "true";
      el.setAttribute("aria-pressed", pres ? "false" : "true");
      var grupo = el.closest(".chips");
      var destino = grupo && grupo.getAttribute("data-destino") ? $(grupo.getAttribute("data-destino")) : $("[data-filtrable]");
      if (destino && el.hasAttribute("data-filtro")) {
        var activos = $$(".chip[aria-pressed='true'][data-filtro]", grupo).map(function (c) { return c.getAttribute("data-filtro"); });
        var visibles = 0;
        $$("[data-cat]", destino).forEach(function (item) {
          var cats = item.getAttribute("data-cat").split(" ");
          var ok = activos.length === 0 || activos.every(function (a) { return cats.indexOf(a) > -1; });
          item.hidden = !ok;
          if (ok) visibles++;
        });
        mostrarToast(visibles + " resultado(s) con los filtros aplicados");
      }
    }

    // Guardar / favorito con recordatorio
    // Uso: <button data-guardar="Te avisaremos 3 días antes del cierre">☆ Guardar</button>
    if ((el = e.target.closest("[data-guardar]"))) {
      var guardado = el.getAttribute("aria-pressed") === "true";
      el.setAttribute("aria-pressed", guardado ? "false" : "true");
      el.innerHTML = guardado ? "☆ Guardar" : "★ Guardado";
      mostrarToast(guardado ? "Eliminado de guardados" : (el.getAttribute("data-guardar") || "Guardado"));
      return;
    }

    // Descartar recomendación de IA (con Deshacer = control del usuario)
    // Uso: <button data-descartar>No me interesa</button> dentro de .tarjeta
    if ((el = e.target.closest("[data-descartar]"))) {
      var tarjeta = el.closest(".tarjeta, .ia-sugerencia, li");
      if (tarjeta) {
        tarjeta.hidden = true;
        mostrarToast(el.getAttribute("data-descartar") || "Recomendación descartada. Ajustaremos tus sugerencias.", function () { tarjeta.hidden = false; });
      }
      return;
    }

    // Aceptar sugerencia de IA: <button data-aceptar="#idCampo" data-valor="texto">
    if ((el = e.target.closest("[data-aceptar]"))) {
      var campo = $(el.getAttribute("data-aceptar"));
      var anterior = campo ? campo.value : null;
      if (campo) campo.value = el.getAttribute("data-valor") || "";
      mostrarToast("Sugerencia aplicada. Puedes editarla.", campo ? function () { campo.value = anterior; } : null);
      return;
    }

    // Voz simulada: <button class="btn-voz" data-voz="#idInput" data-voz-texto="texto dictado">🎤</button>
    if ((el = e.target.closest("[data-voz]"))) {
      var entrada = $(el.getAttribute("data-voz"));
      el.classList.add("escuchando");
      el.setAttribute("aria-label", "Escuchando…");
      mostrarToast("🎤 Escuchando… (simulación)");
      setTimeout(function () {
        el.classList.remove("escuchando");
        el.setAttribute("aria-label", "Buscar por voz");
        if (entrada) { entrada.value = el.getAttribute("data-voz-texto") || "texto dictado"; entrada.focus(); }
        mostrarToast("Texto reconocido. Revísalo antes de continuar.");
      }, 1800);
      return;
    }

    // Avanzar estado (demo de seguimiento): <button data-avanzar="#idListaPasos">
    if ((el = e.target.closest("[data-avanzar]"))) {
      var lista = $(el.getAttribute("data-avanzar"));
      if (lista) {
        var actual = $("li.actual", lista);
        if (actual) {
          actual.classList.remove("actual"); actual.classList.add("hecho");
          var sig = actual.nextElementSibling;
          if (sig) { sig.classList.add("actual"); mostrarToast("Estado actualizado: " + (sig.querySelector(".paso-titulo") || sig).textContent); }
          else mostrarToast("Proceso completado");
        }
      }
      return;
    }

    // Toast genérico (al final para que conviva con otras acciones)
    if ((el = e.target.closest("[data-toast]")) && el.type !== "submit") {
      mostrarToast(el.getAttribute("data-toast"));
    }
  });

  /* ---------- 5. Rango con salida visible ----------
     <input type="range" data-salida="#valor"> <output id="valor"></output>
     Opcional data-prefijo="S/ " data-sufijo=" km" */
  $$("input[type=range][data-salida]").forEach(function (r) {
    var out = $(r.getAttribute("data-salida"));
    function act() { if (out) out.textContent = (r.getAttribute("data-prefijo") || "") + r.value + (r.getAttribute("data-sufijo") || ""); }
    r.addEventListener("input", act); act();
  });

  /* ---------- 6. Validación de formularios (prevención de errores) ----------
     <form data-validar data-exito="Registro completado">
       <div class="campo"><label for="x">Nombre <span class="requerido">*</span></label>
         <input id="x" required aria-describedby="x-error"><p class="msg-error" id="x-error"></p></div>
     </form>
     Opcional en el form: data-confirmar="#idDialog" para pedir confirmación antes de enviar. */
  $$("form[data-validar]").forEach(function (form) {
    form.setAttribute("novalidate", "");
    function validarCampo(input) {
      var cont = input.closest(".campo");
      var err = cont ? $(".msg-error", cont) : null;
      var msg = "";
      if (input.validity.valueMissing) msg = "Este campo es obligatorio.";
      else if (input.validity.typeMismatch && input.type === "email") msg = "Escribe un correo válido, por ejemplo nombre@correo.com";
      else if (!input.checkValidity()) msg = input.getAttribute("data-msg") || "Revisa el formato de este campo.";
      if (cont) cont.classList.toggle("invalido", !!msg);
      input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (err) err.textContent = msg;
      return !msg;
    }
    $$("input, select, textarea", form).forEach(function (i) {
      i.addEventListener("blur", function () { if (i.value) validarCampo(i); });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var primero = null;
      $$("input, select, textarea", form).forEach(function (i) {
        if (!validarCampo(i) && !primero) primero = i;
      });
      if (primero) { primero.focus(); mostrarToast("Revisa los campos marcados en rojo"); return; }
      var confirmar = form.getAttribute("data-confirmar");
      var dlg = confirmar ? $(confirmar) : null;
      function enviar() {
        mostrarToast(form.getAttribute("data-exito") || "Enviado correctamente");
        var siguiente = form.getAttribute("data-siguiente");
        if (siguiente && $(siguiente)) { $(siguiente).hidden = false; $(siguiente).scrollIntoView({ behavior: "smooth" }); }
      }
      if (dlg && dlg.showModal) {
        dlg.showModal();
        var ok = $("[data-confirmar-ok]", dlg);
        if (ok) ok.onclick = function () { dlg.close(); enviar(); };
      } else enviar();
    });
  });

  /* ---------- 7. Chat asistente IA (simulado) ----------
     <section class="chat" data-chat> ... <div class="chat-mensajes"></div>
       <form class="chat-form"><input ...><button class="btn btn-primario">Enviar</button></form></section>
     Botones de sugerencia: <button class="chip" data-preguntar="¿Qué requisitos me faltan?"> */
  var RESPUESTAS_BASE = [
    { claves: ["hola", "buenas"], texto: "¡Hola! Soy el asistente. Puedo explicarte términos, resumir requisitos o sugerirte opciones. Tú decides qué aplicar." },
    { claves: ["requisit", "necesito", "cumplo"], texto: "Según tu perfil, cumples la mayoría de requisitos. Te falta 1: revisa la lista marcada con ✗ antes de continuar." },
    { claves: ["significa", "qué es", "que es", "término", "termino"], texto: "Te lo explico en palabras simples: es un requisito que indica la experiencia o conocimiento mínimo que se pide." },
    { claves: ["recomienda", "sugier", "opcion", "opción"], texto: "Te sugiero 3 opciones según tus preferencias. Puedes ver por qué las recomiendo o cambiar tus criterios." },
    { claves: ["estado", "avance", "seguimiento"], texto: "Tu proceso está en revisión. Te avisaremos cuando cambie de estado." },
    { claves: ["privacidad", "datos", "quién ve", "quien ve"], texto: "Tú controlas tus datos: puedes elegir qué información es visible y retirarla cuando quieras." }
  ];
  function responder(pregunta) {
    var base = (window.RESPUESTAS_IA || []).concat(RESPUESTAS_BASE);
    var p = pregunta.toLowerCase();
    for (var i = 0; i < base.length; i++) {
      for (var j = 0; j < base[i].claves.length; j++) {
        if (p.indexOf(base[i].claves[j].toLowerCase()) > -1) return base[i].texto;
      }
    }
    return "Entiendo tu consulta. Esta es una respuesta simulada: verifica la información antes de decidir. ¿Quieres que te muestre opciones relacionadas?";
  }
  $$("[data-chat]").forEach(function (chat) {
    var caja = $(".chat-mensajes", chat);
    var form = $(".chat-form", chat);
    var input = form ? $("input", form) : null;
    if (caja) { caja.setAttribute("role", "log"); caja.setAttribute("aria-live", "polite"); }
    function agregar(texto, quien) {
      var m = document.createElement("div");
      m.className = "msg " + (quien === "ia" ? "msg-ia" : "msg-usuario");
      m.textContent = texto;
      caja.appendChild(m);
      caja.scrollTop = caja.scrollHeight;
    }
    function preguntar(texto) {
      if (!texto.trim()) return;
      agregar(texto, "usuario");
      var escribiendo = document.createElement("div");
      escribiendo.className = "msg msg-ia";
      escribiendo.textContent = "Escribiendo…";
      caja.appendChild(escribiendo);
      setTimeout(function () { escribiendo.remove(); agregar(responder(texto), "ia"); }, 700);
    }
    if (form) form.addEventListener("submit", function (e) { e.preventDefault(); preguntar(input.value); input.value = ""; input.focus(); });
    $$("[data-preguntar]", chat).forEach(function (b) {
      b.addEventListener("click", function () { preguntar(b.getAttribute("data-preguntar")); });
    });
    var bienvenida = chat.getAttribute("data-chat");
    if (caja && !caja.children.length) agregar(bienvenida || "Hola, ¿en qué te ayudo? Mis respuestas son sugerencias: tú tienes el control.", "ia");
  });

  /* ---------- 8. Marcar enlace activo del menú automáticamente ---------- */
  var archivo = location.pathname.split("/").pop() || "index.html";
  $$(".nav a, .nav-inferior a").forEach(function (a) {
    var href = (a.getAttribute("href") || "").split("#")[0];
    if (href === archivo || (archivo === "" && href === "index.html")) a.setAttribute("aria-current", "page");
  });
  $$('[data-acc="contraste"]').forEach(function (b) {
    b.setAttribute("aria-pressed", html.classList.contains("alto-contraste") ? "true" : "false");
  });
})();
```[cite: 1]

### Pasos para subir a GitHub Pages
1. Crea un repositorio público en GitHub (por ejemplo, `conecta-empleo-ux`).
2. Sube los archivos respetando la estructura exacta: `index.html`, `pantalla2.html`, `pantalla3.html` en la raíz, `estilos.css` dentro de `css/` y `app.js` dentro de `js/`.
3. Entra a **Settings > Pages** en tu repositorio.
4. En **Build and deployment > Branch**, selecciona `main` (o `master`) con la carpeta `/ (root)` y haz clic en **Save**.
5. Espera 1 a 2 minutos y abre el enlace público generado por GitHub Pages.
