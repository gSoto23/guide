/* Guidesk interactive presentation: navigation, language, theme, and the interactive pieces.
   Every text the script writes carries both languages (L(es, en)); CSS shows the active one. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var timers = [];

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function L(es, en) { return '<span class="es">' + es + '</span><span class="en">' + en + '</span>'; }
  /* Text read from the page (attributes, element text) is escaped before it goes back in as HTML */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function store(key, value) { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch (e) { return null; } return null; }
  function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  /* ---------------- Language and theme ---------------- */
  function setLang(lang) {
    root.setAttribute('data-lang', lang);
    root.lang = lang;
    store('guidesk-deck-lang', lang);
  }
  setLang(store('guidesk-deck-lang') === 'en' ? 'en' : 'es');
  $('#langBtn').addEventListener('click', function () { setLang(root.getAttribute('data-lang') === 'en' ? 'es' : 'en'); updateChrome(); });

  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : darkQuery.matches; }
  function paintThemeIcon() { $('#themeBtn use').setAttribute('href', isDark() ? '#i-sun' : '#i-moon'); }
  var savedTheme = store('guidesk-deck-theme');
  if (savedTheme === 'dark' || savedTheme === 'light') root.setAttribute('data-theme', savedTheme);
  paintThemeIcon();
  $('#themeBtn').addEventListener('click', function () {
    var next = isDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    store('guidesk-deck-theme', next);
    paintThemeIcon();
  });
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', paintThemeIcon);

  /* ---------------- Slides ---------------- */
  var CHAPTERS = {
    inicio: ['Inicio', 'Start'],
    vision: ['Problema y visión', 'Problem and vision'],
    producto: ['El producto', 'The product'],
    demo: ['Demos guiadas', 'Guided demos'],
    tecnica: ['Cómo funciona', 'How it works'],
    negocio: ['Negocio', 'Business'],
    estado: ['Estado', 'Status']
  };
  var slides = $$('.slide');
  var current = -1;
  var onEnter = {};
  var onLeave = {};

  slides.forEach(function (s) {
    $$('[data-build]', s).forEach(function (el, i) { el.style.setProperty('--i', Math.min(i, 14)); });
    $$('#checks li', s).forEach(function (el, i) { el.style.setProperty('--i', i); });
  });

  function indexOfId(id) {
    for (var i = 0; i < slides.length; i++) if (slides[i].id === id) return i;
    return -1;
  }

  function updateChrome() {
    var s = slides[current];
    if (!s) return;
    var ch = CHAPTERS[s.dataset.chapter] || ['', ''];
    $('#chapterLabel').innerHTML = L(ch[0], ch[1]);
    $('#slideTitle').innerHTML = L(esc(s.dataset.es), esc(s.dataset.en));
    $('#slideCount').textContent = (current + 1) + ' / ' + slides.length;
    $('#progressFill').style.width = ((current + 1) / slides.length * 100) + '%';
    $('#prevBtn').disabled = current === 0;
    $('#nextBtn').disabled = current === slides.length - 1;
    $$('#indexChapters a').forEach(function (a) {
      if (a.getAttribute('href') === '#' + s.id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function go(i, opts) {
    opts = opts || {};
    if (i < 0 || i >= slides.length || i === current) return;
    var prev = slides[current];
    var dir = i > current ? 'enter-next' : 'enter-prev';
    if (prev) {
      prev.classList.remove('is-active', 'enter-next', 'enter-prev');
      if (onLeave[prev.id]) onLeave[prev.id]();
    }
    clearTimers();
    current = i;
    var s = slides[i];
    s.classList.remove('enter-next', 'enter-prev');
    s.scrollTop = 0;
    if (prev && !reduceMotion.matches) { void s.offsetWidth; s.classList.add(dir); }
    s.classList.add('is-active');
    var stage = $('#stage'); stage.scrollTop = 0; stage.scrollLeft = 0;
    if (!opts.fromHash) {
      try { history.replaceState(null, '', '#' + s.id); } catch (e) { /* the hash is a convenience */ }
    }
    updateChrome();
    if (onEnter[s.id]) onEnter[s.id]();
  }
  function next() { go(current + 1); }
  function prevSlide() { go(current - 1); }

  $('#nextBtn').addEventListener('click', next);
  $('#prevBtn').addEventListener('click', prevSlide);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (b) { var g = b.getAttribute('data-go'); if (g === 'next') next(); else if (g === 'first') go(0); return; }
    if (e.target.closest('[data-open-index]')) { openIndex(); return; }
    var a = e.target.closest('a[href^="#"]');
    if (a) {
      var idx = indexOfId(a.getAttribute('href').slice(1));
      if (idx >= 0) { e.preventDefault(); closeIndex(); go(idx); }
    }
  });
  window.addEventListener('hashchange', function () {
    var idx = indexOfId(location.hash.slice(1));
    if (idx >= 0) go(idx, { fromHash: true });
    $('#stage').scrollTop = 0;
  });

  /* Keyboard */
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    var indexOpen = !$('#index').hidden;
    var sheet = $('#featureSheet');
    if (e.key === 'Escape') { if (indexOpen) { closeIndex(); e.preventDefault(); } return; }
    if (typing || (sheet && sheet.open)) return;
    if (indexOpen) { if (e.key === 'm' || e.key === 'M') closeIndex(); return; }
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': next(); e.preventDefault(); break;
      case 'ArrowLeft': case 'PageUp': prevSlide(); e.preventDefault(); break;
      case 'Home': go(0); e.preventDefault(); break;
      case 'End': go(slides.length - 1); e.preventDefault(); break;
      case 'm': case 'M': openIndex(); e.preventDefault(); break;
      case 'l': case 'L': $('#langBtn').click(); e.preventDefault(); break;
    }
  });

  /* Swipe */
  var touch = null;
  $('#stage').addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1 || e.target.closest('.table-wrap, input, select, .split-bar, [data-noswipe]')) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  $('#stage').addEventListener('touchend', function (e) {
    if (!touch) return;
    var dx = e.changedTouches[0].clientX - touch.x;
    var dy = e.changedTouches[0].clientY - touch.y;
    var fast = Date.now() - touch.t < 800;
    touch = null;
    if (fast && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) { if (dx < 0) next(); else prevSlide(); }
  }, { passive: true });

  /* Index */
  (function buildIndex() {
    var html = '';
    var n = 0;
    Object.keys(CHAPTERS).forEach(function (key) {
      var items = slides.filter(function (s) { return s.dataset.chapter === key; });
      if (!items.length) return;
      html += '<div><h3>' + L(CHAPTERS[key][0], CHAPTERS[key][1]) + '</h3><ol>';
      items.forEach(function (s) {
        n += 1;
        html += '<li><a href="#' + esc(s.id) + '"><span class="n">' + (n < 10 ? '0' + n : n) + '</span><span>' + L(esc(s.dataset.es), esc(s.dataset.en)) + '</span></a></li>';
      });
      html += '</ol></div>';
    });
    $('#indexChapters').innerHTML = html;
  })();
  var lastFocus = null;
  function openIndex() {
    var ix = $('#index');
    lastFocus = document.activeElement;
    ix.hidden = false; ix.classList.add('open');
    $('#deck').inert = true;
    var cur = $('#indexChapters a[aria-current="page"]');
    (cur || $('#indexClose')).focus();
  }
  function closeIndex() {
    var ix = $('#index');
    if (ix.hidden) return;
    ix.hidden = true; ix.classList.remove('open');
    $('#deck').inert = false;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('#indexBtn').addEventListener('click', openIndex);
  $('#indexClose').addEventListener('click', closeIndex);

  /* ---------------- Generic tabs ([data-tabs]) ---------------- */
  var tabHooks = {};
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[data-tab]', box);
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var key = tab.getAttribute('data-tab');
        tabs.forEach(function (t) { t.setAttribute('aria-selected', t === tab ? 'true' : 'false'); });
        $$('[data-panel]', box).forEach(function (p) {
          var on = p.getAttribute('data-panel') === key;
          p.hidden = !on;
          if (on) { p.removeAttribute('data-anim'); void p.offsetWidth; p.setAttribute('data-anim', ''); }
        });
        if (tabHooks[key]) tabHooks[key]();
      });
    });
  });


  /* ---------------- Personas and vision layers ---------------- */
  $$('.persona-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.parentNode.classList.toggle('open', open);
      $('.persona-detail', btn.parentNode).hidden = !open;
    });
  });
  $$('#layers .layer').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.nextElementSibling.hidden = !open;
    });
  });

  /* ---------------- Feature map and detail sheet ---------------- */
  var FEATURES = {
    '001': { st: 'change', next: ['Roles nuevos: Administrador (dueño o administrador, el mismo acceso) e Invitado, que reemplaza a Agente: edita guías, carga estadías y aprueba extras, sin ver códigos de acceso, ganancias ni datos de pago. La entrada sin contraseña se queda.', 'New roles: Administrador (owner or manager, the same access) and Invitado, which replaces Agent: edits guides, loads stays, and approves extras, without access codes, earnings, or payout data. Passwordless sign-in stays.'], t: ['Cuentas, workspaces y roles', 'Accounts, workspaces, and roles'],
      lead: ['Todo empieza con una cuenta segura y un espacio de trabajo para el equipo.', 'Everything starts with a secure account and a workspace for the team.'],
      items: [
        ['Registro sin contraseñas: Google, passkey (rostro o huella) o código por correo.', 'Passwordless sign-up: Google, a passkey (face or fingerprint), or an email code.'],
        ['Hasta tres preguntas de bienvenida y el workspace queda listo para la primera propiedad.', 'Up to three welcome questions, then the workspace is ready for the first property.'],
        ['Roles Dueño, Administrador y Agente. Los agentes atienden conversaciones y no ven códigos de acceso.', 'Owner, Admin, and Agent roles. Agents handle conversations and never see access codes.'],
        ['Invitaciones por correo; una persona puede estar en varios workspaces y cambiar con el selector.', 'Email invitations; one person can join several workspaces and switch between them.'],
        ['Segundo factor obligatorio para dueños y administradores con más de 2 propiedades; reautenticación antes de acciones sensibles; sesiones revocables y avisos de nuevo dispositivo.', 'A required second factor for owners and admins with more than 2 properties; re-authentication before sensitive actions; revocable sessions and new-device alerts.'],
        ['Exportar los datos propios, borrar la cuenta y transferir el workspace; registro de seguridad visible para el dueño.', 'Export your data, delete the account, and transfer the workspace; a security log the owner can see.']
      ], screens: 'H-30 · H-31 · H-35 · H-36 · H-37', adr: 'ADR-0008' },
    '002': { st: 'change', next: ['Alta manual o con una plantilla de Excel que trae lo básico de la guía (Wi-Fi, horas, método y código de acceso, dirección, reglas); los administradores grandes reciben ayuda en persona. La lectura del anuncio con IA se queda; Beds24 y Hostex quedan apagados.', 'Manual entry or an Excel template that carries the guide basics (Wi-Fi, times, access method and code, address, rules); big managers get in-person help. AI listing import stays; Beds24 and Hostex stay off.'], t: ['Alta de propiedades', 'Property onboarding'],
      lead: ['Seis formas de crear una propiedad, todas terminan con el anfitrión confirmando los datos clave.', 'Six ways to create a property; all end with the host confirming the core facts.'],
      items: [
        ['A mano, en blanco o duplicando una propiedad existente.', 'Manual entry, a blank start, or duplicating an existing property.'],
        ['Pegando el texto o las capturas del anuncio: la IA extrae los datos y los deja como borrador.', 'Pasting the listing text or screenshots: AI extracts the facts and leaves them as a draft.'],
        ['CSV para muchas propiedades, con validación por fila y archivo de errores.', 'A CSV for many properties, validated row by row with an error file.'],
        ['Importación de solo lectura desde Beds24 o Hostex con el token del cliente, guardado cifrado y tras reautenticarse; refresca reservas cada 3 horas.', 'Read-only import from Beds24 or Hostex with the customer\'s token, stored encrypted after re-authentication; reservations refresh every 3 hours.'],
        ['Calendario iCal del OTA para las fechas de cada estadía, leído por una función aislada sin acceso a la red interna.', 'The OTA iCal calendar for each stay\'s dates, read by an isolated function with no route to internal services.'],
        ['Los códigos que aparecen en el anuncio pasan a campos cifrados y nunca llegan a la IA. Nada se publica solo.', 'Codes found in the listing move to encrypted fields and never reach the AI. Nothing is published automatically.']
      ], screens: 'H-10 · H-11 · H-17 · H-24 · H-25', adr: 'ADR-0003' },
    '003': { st: 'change', next: ['Constructor por bloques con nombre y foto de fondo, con menos pasos. La entrevista, los borradores y la lectura del anuncio con IA están en todos los planes, con un límite por propiedad que fija Guidesk, aparte de las respuestas del chat.', 'A block builder with a name and a background photo, with fewer steps. The AI interview, drafts, and listing import are in every plan, with a per-property cap set by Guidesk, separate from chat replies.'], t: ['Constructor de guías', 'Guide builder'],
      lead: ['Cada propiedad empieza con un borrador de nueve secciones hecho con sus propios datos.', 'Every property starts with a nine-section draft built from its own data.'],
      items: [
        ['Secciones: Llegada y acceso, Wi-Fi, Normas de la casa, Electrodomésticos, Comodidades, Parqueo y transporte, Recomendaciones locales, Emergencias y contactos, Salida; más secciones propias.', 'Sections: Arrival and access, Wi-Fi, House rules, Appliances, Amenities, Parking and transport, Local recommendations, Emergencies and contacts, Checkout; plus custom ones.'],
        ['Editor con texto, fotos y videos cortos; etiquetas de origen como «De tu anuncio».', 'An editor with text, photos, and short videos; source labels such as "From your listing".'],
        ['Entrevista con IA por texto o nota de voz, y extracción desde manuales y fotos subidos.', 'An AI interview by text or voice note, and extraction from uploaded manuals and photos.'],
        ['Campos bloqueados para códigos y contraseñas: cifrados, enmascarados, nunca enviados a la IA; revelarlos pide reautenticación y queda registrado.', 'Locked fields for codes and passwords: encrypted, masked, never sent to the AI; revealing one needs re-authentication and is logged.'],
        ['Español e inglés con traducción automática y revisión por sección; puntaje de completitud con lo que más preguntan los huéspedes.', 'Spanish and English with machine translation and per-section review; a completeness score based on what guests ask most.'],
        ['Contenido compartido del workspace que se hereda o se sobrescribe; publicar es explícito y versionado.', 'Shared workspace content that is inherited or overridden; publishing is explicit and versioned.']
      ], screens: 'H-12 · H-13 · H-14 · H-15 · H-18 · H-19 · H-29', adr: 'SEC-06 · SEC-10' },
    '004': { st: 'change', next: ['Guía v2: bienvenida con las instrucciones de check-in (método y código de acceso, este solo con el enlace de estadía), Wi-Fi, mapa de Google, dirección escrita y «Pedir Uber»; bloques con foto; Guidesk Benefits con el código y los puntos; extras con su estado.', 'Guide v2: a welcome screen with the check-in instructions (access method and code, the code with the stay link only), Wi-Fi, a Google map, the written address, and "Pedir Uber"; photo blocks; Guidesk Benefits with the code and points; extras with their status.'], t: ['Guía del huésped', 'Guest guide'],
      lead: ['Una web app móvil que se abre desde un enlace o un QR, sin app ni cuenta.', 'A mobile web app opened from a link or a QR code, with no app and no account.'],
      items: [
        ['Idioma detectado del navegador, con cambio entre español e inglés.', 'Language detected from the browser, switchable between Spanish and English.'],
        ['Enlace de la propiedad y QR: solo contenido público. Enlace de estadía: desbloquea los códigos desde las 00:00 del día de llegada hasta 2 horas después de la salida.', 'Property link and QR: public content only. Stay link: unlocks codes from 00:00 on arrival day until 2 hours after checkout.'],
        ['Código de confirmación opcional de 6 caracteres, con pausas crecientes tras 5 intentos fallidos.', 'An optional 6-character confirmation code, with growing pauses after 5 failed tries.'],
        ['Pantalla Compartir: mensaje para el OTA en ES y EN, QR imprimible, enlaces por estadía, revocar y regenerar.', 'A Share screen: the OTA message in ES and EN, a printable QR code, stay links, revoke and regenerate.'],
        ['Se lee con mala señal: lo ya visto queda guardado, nunca los códigos. Script de 2.7 KB, sin hidratar.', 'Readable on a weak signal: what was viewed stays saved, never the codes. A 2.7 KB script, never hydrated.'],
        ['Solo cuenta aperturas, sin datos personales del huésped.', 'It counts opens only, with no guest personal data.']
      ], screens: 'G-01 … G-05 · G-11 … G-13 · H-16', adr: 'SEC-01 … SEC-04 · ADR-0010' },
    '005': { st: 'change', next: ['Un solo modo: responde solo con la guía y sin borradores. Si no sabe, le pide al huésped escribirle al host por Airbnb, y la pregunta le llega al host para completar la guía. La tarjeta del 911 se queda.', 'One mode: it answers only from the guide, with no drafts. If it doesn\'t know, it asks the guest to message the host on Airbnb, and the question goes to the host to complete the guide. The 911 card stays.'], t: ['Chat con IA en la guía', 'In-guide AI chat'],
      lead: ['El huésped pregunta desde cualquier página; el asistente responde solo con la guía publicada.', 'Guests ask from any page; the assistant answers only from the published guide.'],
      items: [
        ['Cita la sección que usó y responde en el idioma del huésped.', 'It cites the section it used and replies in the guest\'s language.'],
        ['Nunca dice un código: indica la sección donde el huésped verificado lo ve.', 'It never states a code; it points to the section where a verified guest sees it.'],
        ['Escalamiento obligatorio con respuesta de espera; en emergencias, primero la tarjeta con el 911 y los contactos del anfitrión.', 'Mandatory escalation with a holding reply; in emergencies, the card with 911 and the host\'s contacts comes first.'],
        ['Por defecto el anfitrión aprueba cada respuesta (borrador).', 'By default the host approves each reply (draft).'],
        ['Límites: 20 mensajes cada 10 minutos por huésped, 2,000 caracteres por mensaje, 200 respuestas al día por propiedad.', 'Limits: 20 messages per 10 minutes per guest, 2,000 characters per message, 200 replies a day per property.'],
        ['Cada respuesta guarda su traza: secciones, tema, revisiones, modelo, tokens y costo. Las respuestas se muestran solo después de pasar las revisiones.', 'Each reply keeps its trace: sections, topic, checks, model, tokens, and cost. Replies show only after they pass the checks.']
      ], screens: 'G-06 · H-21', adr: 'SEC-07 · SEC-08 · ADR-0005' },
    '006': { st: 'gone', next: ['Se quitan la bandeja de conversaciones y «Respondo yo»: la comunicación humana sigue en Airbnb. El copiloto se borra del portal, del código y de los datos.', 'The conversation inbox and "I\'ll reply myself" are removed: human contact stays in Airbnb. The copilot is deleted from the portal, the code, and the data.'], t: ['Bandeja y copiloto', 'Inbox and copilot'],
      lead: ['El equipo atiende todas las conversaciones en un lugar, y el copiloto redacta para los chats de las plataformas.', 'The team handles every conversation in one place, and the copilot drafts for platform chats.'],
      items: [
        ['Pestañas Te necesitan, Todas y Listas; emergencias primero; filtro por propiedad.', 'Tabs Needs you, All, and Done; emergencies first; filter by property.'],
        ['Enviar, editar o descartar borradores; «Yo respondo» para tomar la conversación; marcar como lista.', 'Send, edit, or discard drafts; "I\'ll reply myself" to take over; mark as done.'],
        ['Indicador de quién está respondiendo, para no duplicar respuestas.', 'An indicator of who is replying, so answers aren\'t duplicated.'],
        ['Copiloto: pega un mensaje de Airbnb, Booking.com o Vrbo y recibe una respuesta desde la guía que pasó las revisiones; antes de reservar quita enlaces y contactos.', 'Copilot: paste an Airbnb, Booking.com, or Vrbo message and get a reply from the guide that passed the checks; before booking it removes links and contacts.'],
        ['Alertas web push además del correo, con el nombre de la propiedad y el motivo, nunca el texto del huésped.', 'Web push alerts besides email, with the property name and the reason, never the guest\'s text.'],
        ['Sugerencia de confianza tras 5 borradores de un tema enviados sin cambios en 30 días.', 'A trust suggestion after 5 drafts on a topic are sent unchanged within 30 days.']
      ], screens: 'H-02 · H-20 · H-21 · H-22', adr: 'ADR-0006' },
    '007': { st: 'change', next: ['Quedan el tono, las instrucciones y los contactos. Se quita la autonomía por tema (la escalera de confianza).', 'Tone, instructions, and contacts stay. Per-topic autonomy (the trust ladder) is removed.'], t: ['Ajustes del asistente', 'Assistant settings'],
      lead: ['El anfitrión decide cuánto hace el asistente solo, tema por tema.', 'The host decides how much the assistant does alone, topic by topic.'],
      items: [
        ['Autonomía por tema: «Reviso cada respuesta», «Responde si está en la guía» o «Responde y pregunta solo».', 'Autonomy per topic: "I review every reply", "Answers if it\'s in the guide", or "Answers and asks on its own".'],
        ['Las 8 categorías obligatorias se ven bloqueadas y nunca se responden solas.', 'The 8 mandatory categories show as locked and are never answered automatically.'],
        ['Tono cercano o formal e instrucciones propias, que se rechazan si traen códigos, enlaces, correos, teléfonos o pedidos fuera de la plataforma.', 'A casual or formal tone and custom instructions, refused if they contain codes, links, emails, phone numbers, or off-platform requests.'],
        ['Horas de silencio en la zona horaria de la propiedad: lo no urgente llega en un resumen; las emergencias alertan siempre.', 'Quiet hours in the property\'s time zone: non-urgent alerts arrive in a summary; emergencies always alert.'],
        ['Contactos de escalamiento; valores del workspace con ajustes por propiedad.', 'Escalation contacts; workspace defaults with per-property overrides.'],
        ['«Probar el asistente» corre el mismo proceso en modo de prueba, sin que lo vea un huésped.', '"Test the assistant" runs the same pipeline in dry-run mode, unseen by guests.']
      ], screens: 'H-26', adr: 'PRD §6' },
    '008': { st: 'change', next: ['Sin pago en Guidesk: el huésped toca «Pedir», el pedido queda pendiente y se abre un WhatsApp o un correo ya escrito al host (el host elige WhatsApp, correo o los dos). El host aprueba o rechaza en el portal y la guía muestra pendiente, aprobado o rechazado.', 'No payment in Guidesk: the guest taps "Pedir", the request is saved as pending, and a prefilled WhatsApp or email to the host opens (the host picks WhatsApp, email, or both). The host approves or rejects in the portal, and the guide shows pending, approved, or rejected.'], t: ['Extras y solicitudes', 'Extras and requests'],
      lead: ['Los servicios propios del anfitrión, pedidos desde la guía y confirmados por el equipo.', 'The host\'s own services, requested from the guide and confirmed by the team.'],
      items: [
        ['Catálogo por propiedad con precio, moneda, anticipación, días, cuántos por estadía y preaprobación; sugerencias como traslado al aeropuerto, limpieza extra, compras antes de llegar y salida tarde.', 'A catalog per property with price, currency, notice, days, how many per stay, and pre-approval; suggestions such as airport pickup, extra cleaning, groceries before arrival, and late checkout.'],
        ['El huésped con enlace de estadía elige fecha y hora, deja una nota opcional y lo pide.', 'A guest with a stay link picks the date and time, adds an optional note, and requests it.'],
        ['La API toma el nombre, el precio y la estadía del catálogo y la sesión, nunca del navegador.', 'The API takes the name, price, and stay from the catalog and the session, never from the browser.'],
        ['El equipo confirma o declina con motivo desde Solicitudes; los preaprobados se confirman al instante; lo que nadie responde vence solo.', 'The team confirms or declines with a reason from Requests; pre-approved extras confirm at once; unanswered ones expire.'],
        ['Siempre opcionales: nada cambia la reserva ni es un cargo obligatorio de la estadía.', 'Always optional: nothing changes the booking or is a mandatory fee for the stay.']
      ], screens: 'G-08 · G-09 · H-23 · H-27', adr: 'PC-06 · PC-07 · PC-08' },
    '009': { st: 'gone', next: ['Se quita Explorar con Viator y Civitatis. La única forma de comprar desde la guía es Guidesk Benefits, con comercios que agregan solo los admins de Guidesk. Los consejos del host quedan como bloques.', 'Explore with Viator and Civitatis is removed. The only way to buy from the guide is Guidesk Benefits, with businesses added only by Guidesk admins. The host\'s tips become blocks.'], t: ['Explorar: tours y experiencias', 'Explore: tours and experiences'],
      lead: ['Recomendaciones del anfitrión y experiencias cercanas de socios, con aviso de comisión.', 'The host\'s tips and nearby partner experiences, with a commission disclosure.'],
      items: [
        ['Primero las recomendaciones del anfitrión; luego hasta 12 experiencias por categoría.', 'The host\'s tips first, then up to 12 experiences by category.'],
        ['Viator por API de afiliados, refrescado por un trabajo cada 30 minutos y guardado una hora como máximo; Civitatis desde una lista curada.', 'Viator through its affiliate API, refreshed by a job every 30 minutes and kept an hour at most; Civitatis from a curated list.'],
        ['«Guidesk podría recibir una comisión si reservas, sin costo extra para ti», arriba y en cada tarjeta.', '"Guidesk may earn a commission if you book, at no extra cost to you", at the top and on every card.'],
        ['El clic pasa por un redireccionamiento en el origen de la guía que solo lleva a la página guardada del socio y cuenta clics sin datos personales.', 'Clicks go through a redirect on the guide origin that only leads to the stored partner page and counts clicks with no personal data.'],
        ['El anfitrión elige categorías y oculta experiencias; el chat puede señalar Explorar, el copiloto nunca.', 'Hosts choose categories and hide experiences; the chat may point to Explore, the copilot never does.']
      ], screens: 'G-07 · G-14 · H-28', adr: 'SEC-13 · PC-10' },
    '010': { st: 'change', next: ['Primero el valor de la guía (aperturas por reserva y preguntas respondidas), después las ventas de la red y lo que ahorraron los huéspedes.', 'Guide value first (opens per booking and questions answered), then network sales and what guests saved.'], t: ['Estadísticas', 'Analytics'],
      lead: ['Cómo se usa cada guía y qué resuelve el asistente, sin rastrear huéspedes.', 'How each guide is used and what the assistant resolves, without tracking guests.'],
      items: [
        ['Por propiedad o workspace, 7, 30 o 90 días por día local, contra el período anterior.', 'Per property or workspace, 7, 30, or 90 days by local day, against the previous period.'],
        ['Vistas por tipo de enlace, estadías que abrieron la guía, preguntas por resultado y tasa de resolución automática.', 'Views by link type, stays that opened the guide, questions by outcome, and the automated resolution rate.'],
        ['Temas, motivos de escalamiento y preguntas sin respuesta con enlace a la conversación.', 'Topics, escalation reasons, and unanswered questions linking to their conversation.'],
        ['Aperturas de Explorar, clics a socios, solicitudes de extras y tasa de adopción.', 'Explore opens, partner clicks, extra requests, and attach rate.'],
        ['Lee los registros existentes; las métricas del piloto salen de un reporte de línea de comandos, solo con agregados.', 'It reads existing records; pilot metrics come from a command-line report, aggregates only.']
      ], screens: 'H-34', adr: 'PRD §8' },
    '011': { st: 'change', next: ['Planes nuevos: Free (USD 0, hasta 2 propiedades, 50 respuestas al mes por cuenta), Pro (USD 5 por propiedad, 100 respuestas por propiedad) y Business (USD 10 por propiedad, 200 por propiedad), cobrados cada mes con tarjeta.', 'New plans: Free (USD 0, up to 2 properties, 50 replies a month per account), Pro (USD 5 per property, 100 replies per property), and Business (USD 10 per property, 200 per property), charged monthly by card.'], t: ['Planes y límites', 'Plan limits'],
      lead: ['Cada workspace tiene un plan que limita propiedades activas, respuestas de IA al mes y puestos.', 'Every workspace has a plan that limits active properties, AI replies a month, and seats.'],
      items: [
        ['Free: 2 propiedades, 100 respuestas de IA al mes, 1 puesto. Pro: sin límite de propiedades, 300 respuestas por propiedad activa (compartidas), 3 puestos. Business: igual que Pro con puestos sin límite.', 'Free: 2 properties, 100 AI replies a month, 1 seat. Pro: unlimited properties, 300 replies per active property (pooled), 3 seats. Business: like Pro with unlimited seats.'],
        ['En el límite mensual no se llama al modelo: el huésped recibe la respuesta de espera y la conversación espera al anfitrión.', 'At the monthly limit no model call is made: the guest gets the holding reply and the conversation waits for the host.'],
        ['Correos al 80% y al 100%, y un aviso en el portal.', 'Emails at 80% and 100%, and a banner in the portal.'],
        ['Un workspace por encima de un límite conserva todo lo que tiene.', 'A workspace above a limit keeps everything it has.'],
        ['Sin cobro todavía: el fundador asigna planes y límites propios con una herramienta interna, registrada en el log de seguridad.', 'No billing yet: the founder assigns plans and custom limits with an internal tool, recorded in the security log.']
      ], screens: 'H-32', adr: 'SEC-07' },
    '013': { st: 'gone', next: ['Se quitan el pago de extras y su comisión de 10, 7 y 5 %. El módulo de pagos (PaymentPort) se reutiliza para cobrar los planes con tarjeta.', 'The extras payment and its 10, 7, and 5% fee are removed. The payments module (PaymentPort) is reused to charge plans by card.'], t: ['Pagos de extras', 'Add-on payments'],
      lead: ['El huésped paga un extra confirmado sin que los datos de tarjeta pasen por Guidesk.', 'Guests pay for a confirmed extra without card data passing through Guidesk.'],
      items: [
        ['Checkout alojado del proveedor detrás de PaymentPort: alcance PCI DSS mínimo (SAQ A).', 'The provider\'s hosted checkout behind PaymentPort: the smallest PCI DSS scope (SAQ A).'],
        ['El pedido queda pagado solo con un evento firmado del proveedor, registrado una vez.', 'An order is paid only through a signed provider event, recorded once.'],
        ['Cada pedido guarda precio, comisión de plataforma (Free 10%, Pro 7%, Business 5% o acordada), comisión del proveedor y parte del anfitrión.', 'Each order stores the price, the platform fee (Free 10%, Pro 7%, Business 5%, or agreed), the provider fee, and the host\'s share.'],
        ['El dueño configura los pagos en la página del proveedor; la parte del anfitrión se liquida directo a su cuenta.', 'The owner sets up payouts on the provider\'s page; the host\'s share settles straight to their account.'],
        ['Reembolsos totales o parciales con reautenticación; disputas marcadas y avisadas por correo.', 'Full or partial refunds with re-authentication; disputes flagged and emailed.'],
        ['Hoy corre con un proveedor simulado; en producción los pagos están apagados hasta el adaptador de Tilopay.', 'Today it runs on a simulated provider; in production payments are off until the Tilopay adapter exists.']
      ], screens: 'G-09 · G-10 · H-23 · H-33', adr: 'SEC-21 · ADR-0007' },
    '014': { st: 'change', next: ['Las páginas públicas cambian para contar la nueva definición.', 'The public pages change to tell the new definition.'], t: ['Páginas públicas y demo', 'Public pages and demo'],
      lead: ['Una cara pública para Guidesk y un workspace de demo listo en un comando.', 'A public face for Guidesk and a demo workspace ready in one command.'],
      items: [
        ['Página de inicio, política de privacidad y términos en español e inglés, enlazados desde el inicio de sesión y la guía. Son borradores para la revisión legal (OQ-35).', 'Home page, privacy policy, and terms in Spanish and English, linked from sign-in and the guide. They are drafts for the legal review (OQ-35).'],
        ['Búsqueda: títulos, idiomas alternos, robots y sitemap solo con las páginas públicas; la guía del huésped no se indexa.', 'Search: titles, language alternates, robots, and a sitemap with only the public pages; the guest guide is not indexed.'],
        ['El comando demo:seed crea dos propiedades en Costa Rica con guías publicadas, estadías, extras, una escalación abierta y 60 días de estadísticas, sin llamar a la IA.', 'The demo:seed command creates two Costa Rican properties with published guides, stays, extras, an open escalation, and 60 days of analytics, without calling the AI.'],
        ['Se niega a correr en producción y el workspace de demo queda fuera del reporte del piloto.', 'It refuses to run in production, and the demo workspace stays out of the pilot report.']
      ], screens: 'P-01 · P-02 · P-03', adr: 'OQ-35' },
    '015': { t: ['La marca en el producto', 'The brand in the product'],
      lead: ['La identidad «Bienvenida» en cada pantalla, en el teléfono y en la computadora.', 'The "Bienvenida" identity on every screen, on the phone and the computer.'],
      items: [
        ['Portal responsive: barra inferior en el teléfono (Bandeja, Solicitudes, Propiedades y Más) y menú lateral en la computadora, con la página actual marcada.', 'A responsive portal: a bottom bar on the phone (Inbox, Requests, Properties, and More) and a sidebar on the computer, with the current page marked.'],
        ['Sin textos cortados: ninguna palabra se parte ni termina en «…», ni siquiera a 320 px.', 'No cut-off text: no word splits or ends in "…", even at 320 px.'],
        ['45 íconos y 9 ilustraciones propios, con las formas del logo, sin librerías ni imágenes de terceros.', '45 icons and 9 illustrations of our own, with the logo\'s shapes, no libraries or third-party images.'],
        ['Pantalla de entrar con el logo y el lema, pantallas vacías ilustradas y «Hecho con Guidesk» en las guías del plan Free.', 'A sign-in screen with the logo and the tagline, illustrated empty screens, and "Made with Guidesk" on Free-plan guides.'],
        ['Vista previa de marca al compartir el enlace de la guía, sin datos del huésped.', 'A branded preview when the guide link is shared, with no guest data.'],
        ['Desde el 14 y 15 dic: la paleta D «Selva» (gris y blanco de iOS, verde selva en las acciones) y el logo verde y blanco con las mismas formas, en los íconos, las imágenes al compartir y las ilustraciones (V1-03, V1-08).', 'Since 14 and 15 Dec: palette D «Selva» (iOS gray and white, selva green on actions) and the green and white logo with the same shapes, on the icons, the link previews, and the illustrations (V1-03, V1-08).']
      ], screens: 'Portal · G-01 · G-13', adr: 'Brand guide' },
    '016': { t: ['Fotos de la propiedad', 'Property photos'],
      lead: ['Fotos que hacen la guía más visual, subidas por el anfitrión.', 'Photos that make the guide more visual, uploaded by the host.'],
      items: [
        ['Una foto de portada por propiedad: arriba en la guía, en la vista previa de WhatsApp, en las tarjetas del portal y en el póster QR.', 'One cover photo per property: at the top of the guide, in the WhatsApp preview, on the portal cards, and on the QR poster.'],
        ['Una foto opcional por extra, para que el traslado o la tabla de surf se vean antes de pedirlos.', 'An optional photo per extra, so the pickup or the surfboard shows before guests request it.'],
        ['Sugerencias para agregar fotos donde más ayudan: la puerta, el parqueo, el router.', 'Prompts to add photos where they help most: the door, the parking, the router.'],
        ['Avatares con iniciales en el portal. El nombre del huésped no se muestra en la guía, por privacidad: un enlace reenviado no revela quién se hospeda.', 'Initials avatars in the portal. The guest\'s name is not shown in the guide, for privacy: a forwarded link does not reveal who is staying.']
      ], screens: 'G-01 · G-08 · H-04', adr: 'Brand guide §6' },
    '017': { t: ['Diseño para computadora', 'Desktop design'],
      lead: ['El portal se ve como una aplicación de escritorio en la computadora, sin cambiar el diseño del teléfono.', 'On a computer the portal looks like a desktop app, without changing the phone design.'],
      items: [
        ['Una revisión de UI y UX de todo el sitio: 21 hallazgos de impacto alto y medio, todos atendidos.', 'A UI and UX review of the whole site: 21 high- and medium-impact findings, all addressed.'],
        ['Desde 600 px y 1024 px cambia la forma de los mismos componentes: botones a la medida de su texto, filtros en una barra, pestañas segmentadas, tarjetas con borde.', 'From 600 px and 1024 px the same components change shape: buttons sized to their label, filters in one toolbar, segmented tabs, edged cards.'],
        ['Resumen de la propiedad en dos columnas, solicitudes en cuadrícula y bandeja con íconos.', 'A two-column property overview, requests in a grid, and an inbox with icons.'],
        ['Nombres del workspace y de la cuenta en una sola línea, con una barra lateral más ancha.', 'Workspace and account names on one line, with a wider sidebar.']
      ], screens: 'H-01 a/to H-37', adr: 'UI/UX audit 2026-11' },
    '018': { st: 'keep', next: ['Se queda el calendario con importación por iCal. Nuevo: un iCal de exportación para que Airbnb y Vrbo vean las reservas creadas en Guidesk.', 'The calendar with iCal import stays. New: an export iCal so Airbnb and Vrbo see the bookings created in Guidesk.'], t: ['Calendario de estadías', 'Stay calendar'],
      lead: ['Todas las reservas que Guidesk conoce en un calendario, y en cada una lo que compró el huésped.', 'Every booking Guidesk knows in one calendar, and on each one what the guest bought.'],
      items: [
        ['Vista de todas las propiedades y de una propiedad; agenda por día en el teléfono. Solo lectura: nunca cambia disponibilidad ni precios en las plataformas.', 'An all-properties view and a one-property view; a daily agenda on the phone. Read-only: it never changes availability or prices on the platforms.'],
        ['Cada estadía muestra fechas, huésped, enlace de estadía, conversaciones y cada extra con su estado y su pago, con el total.', 'Each stay shows dates, guest, stay link, conversations, and every extra with its state and payment, plus the total.'],
        ['El anfitrión escribe el nombre del huésped en cualquier estadía; de Airbnb se guarda solo el código de la reserva para encontrar la conversación.', 'The host types the guest\'s name on any stay; from Airbnb only the reservation code is kept, to find the thread.'],
        ['El nombre se usa del lado del anfitrión (bandeja, solicitudes, copiloto, mensaje de estadía); la guía sigue sin mostrarlo.', 'The name is used on the host side (inbox, requests, copilot, stay message); the guide still never shows it.'],
        ['Un espacio de «Servicios» listo para los tours de un socio como Localbird, cuando reporte cada reserva por estadía.', 'A "Services" area ready for a partner\'s tours, such as Localbird, once it reports each booking per stay.']
      ], screens: 'H-new · calendario/calendar', adr: 'PRD F22' },
    '019': { st: 'change', next: ['Topes nuevos: 50 al mes por cuenta en Free, 100 por propiedad en Pro y 200 en Business, sumados en la cuenta. Al llegar al tope, el chat manda al huésped al host por Airbnb; Guidesk puede dar recargas.', 'New caps: 50 a month per account on Free, 100 per property on Pro, and 200 on Business, pooled across the account. At the cap, the chat sends the guest to the host on Airbnb; Guidesk can grant top-ups.'], t: ['Respuestas de IA y recargas', 'AI replies and top-ups'],
      lead: ['Límites más generosos y una forma de seguir respondiendo cuando se acaba el mes.', 'More generous limits and a way to keep answering when the month runs out.'],
      items: [
        ['Pro: 300 respuestas por propiedad, compartidas, mínimo 500. Business: igual, mínimo 1.000. Free: 500 durante el piloto.', 'Pro: 300 replies per property, pooled, at least 500. Business: the same, at least 1,000. Free: 500 during the pilot.'],
        ['Hasta 25 mensajes por dispositivo cada 10 minutos; los presupuestos diarios siguen como protección.', 'Up to 25 messages per device every 10 minutes; the daily budgets stay as protection.'],
        ['Recargas de respuestas (no de tokens), válidas 12 meses, usadas después de las del mes. Sin recarga, la IA se pausa hasta el día 1; el servicio nunca se suspende.', 'Reply top-ups (not tokens), valid 12 months, used after the month\'s replies. Without one, the AI pauses until the 1st; the service is never suspended.'],
        ['En el piloto el fundador da las recargas sin costo, con su herramienta (también en AWS); la compra en el portal llega con el cobro a anfitriones.', 'In the pilot the founder grants top-ups at no charge with the founder tool (also on AWS); buying them in the portal comes with host billing.'],
        ['El reporte del piloto separa las respuestas del mes y de recargas, con el costo de IA por respuesta, para fijar el precio de las recargas.', 'The pilot report splits replies from the month and from top-ups, with the AI cost per reply, to set the top-up price.']
      ], screens: 'H-32', adr: 'Spec 011' },
    '020': { t: ['Entrevista y fotos sin trabas', 'Interview and photos without snags'],
      lead: ['La primera ronda de feedback de socios en staging, fase 1: lo que bloqueaba armar la guía.', 'The first round of partner feedback on staging, phase 1: what blocked building the guide.'],
      items: [
        ['La causa de las fotos que no subían: la política de seguridad del portal bloqueaba el envío directo al almacenamiento. Corregida y verificada en staging.', 'Why photos did not upload: the portal security policy blocked the direct send to storage. Fixed and checked on staging.'],
        ['Las preguntas de claves (puerta, portón, caja, alarma, Wi-Fi) guardan la clave cifrada ahí mismo, con la verificación de identidad.', 'Code questions (door, gate, lockbox, alarm, Wi-Fi) save the code encrypted right there, with the identity check.'],
        ['Las preguntas de fotos y videos tienen botón para adjuntar; un texto ya no las da por respondidas.', 'Photo and video questions have an attach button; text no longer counts as their answer.'],
        ['Sin ciclos ni bloqueos: una respuesta fallida avanza, los controles se liberan a los 60 segundos y la entrevista sigue la sección pedida.', 'No loops or freezes: a failed answer moves on, the controls free up after 60 seconds, and the interview follows the requested section.']
      ], screens: 'H-07 · entrevista/interview', adr: 'Spec 020' },
    '021': { t: ['Pulido con el feedback', 'Feedback polish'],
      lead: ['Fase 2 del feedback: detalles que confundían al empezar, en el editor y en el asistente.', 'Phase 2 of the feedback: details that confused people when starting, in the editor, and in the assistant.'],
      items: [
        ['«Pega tu anuncio» pide todo lo que tiene el anuncio y muestra un ejemplo; la propiedad nueva empieza con el país del registro; «Amenidades».', '"Paste your listing" asks for everything the listing has and shows an example; a new property starts with the sign-up country; "Amenities".'],
        ['Pasos para copiar el enlace del calendario en Airbnb, Booking.com y Vrbo; las estadías dicen «Sincronizado desde Airbnb»; botón «Armar mi guía».', 'Steps to copy the calendar link on Airbnb, Booking.com, and Vrbo; stays say "Synced from Airbnb"; a "Build my guide" button.'],
        ['Lo que la IA redacta sobre un mismo tema queda en un solo bloque, sin párrafos repetidos.', 'What the AI drafts on one topic stays in a single item, with no repeated paragraphs.'],
        ['Botones ordenados (aprobar, mover, y eliminar aparte), «Clave» con mostrar u ocultar al escribir y contenido compartido con nombre editable.', 'Ordered buttons (approve, move, and delete apart), "Code" with show or hide while typing, and shared content with an editable name.'],
        ['Búsqueda de propiedades al teclear y niveles del asistente con nombres claros y un ejemplo cada uno.', 'Property search as you type and assistant levels with clear names and one example each.']
      ], screens: 'H-04 · H-06 · H-08 · H-30', adr: 'Spec 021' },
    '022': { t: ['Entrevista nueva y arrastrar bloques', 'New interview and drag and drop'],
      lead: ['Fase 3 del feedback: la entrevista ya no hace esperar y la guía se ordena arrastrando.', 'Phase 3 of the feedback: the interview no longer makes you wait, and the guide is ordered by dragging.'],
      items: [
        ['Una pregunta por pantalla, cuántas quedan y un botón fijo «Guardar y seguir» al alcance del pulgar. Solo pregunta lo que le falta a la guía.', 'One question per screen, how many are left, and a fixed "Save and continue" button within thumb reach. It only asks what the guide is missing.'],
        ['La IA redacta mientras el anfitrión sigue respondiendo; la lista muestra cada respuesta: redactando, en la guía o «Responder de nuevo».', 'The AI drafts while the host keeps answering; the list shows each answer: drafting, in the guide, or "Answer again".'],
        ['Si una respuesta trae una clave, se ofrece guardarla protegida antes de seguir.', 'If an answer contains a code, it offers to save it protected before moving on.'],
        ['Los bloques de cada sección se arrastran con el mouse o el dedo, o se mueven con el teclado; se guarda una vez por movimiento.', 'Section items are dragged with a mouse or a finger, or moved with the keyboard; one save per move.'],
        ['La propiedad muestra los primeros pasos (datos, calendario, guía, publicar) con su estado y el siguiente como botón principal.', 'The property shows the setup steps (details, calendar, guide, publish) with their state and the next one as the main button.']
      ], screens: 'H-14 · H-06 · H-04', adr: 'Spec 022' },
    '023': { st: 'keep', next: ['El modo oscuro automático se quitó después, por decisión del fundador (024).', 'Automatic dark mode was removed later, by founder decision (024).'], t: ['Rediseño estilo Apple', 'Apple-style redesign'],
      lead: ['Pedido del fundador y los socios el 7 dic: la guía, el chat, la página pública y el panel con el lenguaje de Apple y la calidez de la marca.', 'Requested by the founder and partners on 7 Dec: the guide, the chat, the public home, and the host app in Apple\'s design language with the brand\'s warmth.'],
      items: [
        ['Guía como una app del iPhone: foto o título grande, llegada y salida en un bloque, accesos rápidos redondos, secciones en listas agrupadas y una barra de pestañas abajo (Inicio, Extras, Cerca, Preguntar).', 'A guide like an iPhone app: a photo or a large title, check-in and checkout in one block, round quick actions, sections in grouped lists, and a bottom tab bar (Home, Extras, Nearby, Ask).'],
        ['Barra de cristal que muestra el nombre de la casa al desplazarse (solo CSS), menú de idioma con el idioma actual, ícono de emergencia en cada página y modo oscuro automático.', 'A glass bar that shows the home\'s name on scroll (CSS only), a language menu naming the current language, an emergency icon on every page, and automatic dark mode.'],
        ['Wi-Fi y «Cómo llegar» en hojas que suben desde abajo, con «Copiar contraseña» y la opción de Apple Maps, Google Maps o Waze.', 'Wi-Fi and directions in bottom sheets, with "Copy password" and a choice of Apple Maps, Google Maps, or Waze.'],
        ['Chat al estilo Mensajes: burbujas, un botón ⓘ con los avisos de emergencia y privacidad, sugerencias en una fila, un campo que crece al escribir y el botón de enviar dentro del campo.', 'A Messages-style chat: bubbles, an ⓘ button with the emergency and privacy notes, suggestions in one row, an input that grows as you type, and the send button inside the field.'],
        ['Página pública al estilo apple.com: «Tu casa responde sola.», capturas reales de la guía en marcos de iPhone, el asistente en una sección oscura con un chat que avanza al desplazarse, planes en una tabla comparativa e idioma al pie. Enlace opcional a una guía de ejemplo.', 'An apple.com-style public home: "Your home answers on its own.", real guide screenshots in iPhone frames, the assistant in a dark section with a chat that plays as you scroll, plans in a compare table, and the language picker in the footer. An optional link to an example guide.'],
        ['Panel del anfitrión más liviano: menú lateral blanco con la página actual en gris, cambio de workspace como botón emergente de iOS, botones tipo píldora, títulos más grandes y esqueletos en vez de «Cargando…».', 'A lighter host app: a white sidebar with the current page in gray, the workspace switcher as an iOS pop-up button, pill buttons, larger titles, and skeletons instead of "Loading…".'],
        ['Botones de al menos 44 × 44 px, y los mismos límites de antes: sin fuentes ni imágenes de terceros, páginas de la guía de 150 KB como máximo y el titular del inicio público visible en menos de 2.5 s.', 'Buttons of at least 44 × 44 px, and the same limits as before: no third-party fonts or images, guide pages of 150 KB at most, and the public home\'s headline visible in under 2.5 s.']
      ], screens: 'G-01 … G-13 · Home · Portal', adr: 'Spec 023' },
    '024': { st: 'keep', t: ['Solo tema claro', 'Light theme only'],
      lead: ['Decisión del fundador del 7 dic: el portal, las páginas públicas, la guía y el chat se ven siempre en el tema claro.', 'Founder decision of 7 Dec: the portal, the public pages, the guide, and the chat always show the light theme.'],
      items: [
        ['Aunque el teléfono o la computadora estén en modo oscuro, se ven el gris y el blanco de la marca.', 'Even when the phone or computer is set to dark appearance, the brand\'s gray and white show.'],
        ['Un solo color de tema y controles de formulario claros en todas las pantallas.', 'One theme color and light form controls on every screen.']
      ], screens: 'G-01 … G-13 · Portal · Home', adr: 'Spec 024' },
    'n1': { st: 'planned', t: ['Simplificación', 'Simplification'],
      lead: ['Lo primero después de corregir los bugs reportados: quitar lo que ya no sirve a la definición nueva.', 'First, after fixing the reported bugs: remove what no longer serves the new definition.'],
      items: [
        ['Quitar la bandeja de conversaciones y «Respondo yo».', 'Remove the conversation inbox and "I\'ll reply myself".'],
        ['Borrar el copiloto: portal, código y datos.', 'Delete the copilot: portal, code, and data.'],
        ['Quitar Explorar con Viator y Civitatis.', 'Remove Explore with Viator and Civitatis.'],
        ['Quitar el pago de extras y la comisión de 10, 7 y 5 %.', 'Remove the extras payment and the 10, 7, and 5% fee.'],
        ['Quitar la autonomía por tema; el rol Agente pasa a Invitado.', 'Remove per-topic autonomy; the Agent role becomes Invitado.'],
        ['Quitar Duplicar propiedad, las integraciones con PMS y el menú Contenido compartido (compartir pasa a ser una opción de cada bloque, en n7).', 'Remove Duplicate property, the PMS integrations, and the Shared content menu (sharing becomes a per-block choice, in n7).'],
        ['Sin código sin usar: lo que se quita se borra con sus pruebas, dependencias, rutas, variables y datos, y knip lo revisa en CI.', 'No unused code: what is removed is deleted with its tests, dependencies, routes, variables, and data, and knip checks it in CI.']
      ], screens: 'Portal · G-07 · G-09 · G-10', adr: 'Def. 2026-12-08' },
    'n2': { st: 'planned', t: ['Guía v2', 'Guide v2'],
      lead: ['Una bienvenida con lo que el huésped busca al llegar, y debajo bloques con foto.', 'A welcome screen with what guests look for on arrival, and photo blocks below.'],
      items: [
        ['Bienvenida: instrucciones de check-in con las horas, el método de acceso (caja de llaves, portón, llaves en persona o recepción) y su código, este solo con el enlace de estadía; Wi-Fi; un mapa de Google; la dirección escrita con «Copiar»; Google Maps, Waze y «Pedir Uber».', 'Welcome: check-in instructions with the times, the access method (key box, gate, keys in person, or reception) and its code, the code only with the stay link; Wi-Fi; a Google map; the written address with "Copy"; Google Maps, Waze, and "Pedir Uber".'],
        ['Datos de la casa: método de acceso, nota de check-in, dirección (provincia, cantón y distrito de listas, otras señas y código postal automático) y punto en un mapa de Google.', 'House data: access method, check-in note, address (province, canton, and district from lists, other directions, and an automatic postal code), and a pin on a Google map.'],
        ['Bloques: un botón con nombre y foto de fondo (piscina, fogata, cocina); adentro, texto, pasos con foto y un video que sube el anfitrión (sin YouTube ni Vimeo).', 'Blocks: a button with a name and a background photo (pool, fire pit, kitchen); inside, text, steps with photos, and a video the host uploads (no YouTube or Vimeo).'],
        ['Chat de un solo modo, con la tarjeta del 911.', 'A one-mode chat, with the 911 card.'],
        ['Sección Guidesk Benefits: comercios por categoría, el descuento de cada oferta, el código del huésped y sus puntos.', 'A Guidesk Benefits section: businesses by category, each offer\'s discount, the guest\'s code, and their points.'],
        ['Extras del host con «Pedir» por WhatsApp (texto y logo blancos sobre el verde oscuro de WhatsApp) o correo, y su estado: pendiente, aprobado o rechazado.', 'Host extras with "Pedir" by WhatsApp (white text and logo on WhatsApp\'s dark green) or email, and their status: pending, approved, or rejected.']
      ], screens: 'G1 … G8', adr: 'Def. 2026-12-08' },
    'n3': { st: 'planned', t: ['Guidesk Benefits: código y puntos', 'Guidesk Benefits: code and points'],
      lead: ['Un código por estadía y casa, el mismo en todos los comercios de la red.', 'One code per stay and house, the same at every network business.'],
      items: [
        ['Código corto y QR, válido en las fechas de la estadía; el host lo puede extender hasta 30 días. Usos ilimitados mientras esté vigente.', 'A short code and a QR, valid for the stay dates; the host can extend it up to 30 days. Unlimited uses while valid.'],
        ['Se ve en la guía de la propiedad (enlace o QR impreso) durante las fechas de la estadía. Es distinto del enlace de estadía, que guarda el código de acceso.', 'Shown in the property guide (link or printed QR) during the stay dates. It is separate from the stay link, which keeps the access code.'],
        ['La pestaña Benefits no aparece en una zona que todavía no tiene comercios en la red.', 'The Benefits tab doesn\'t show in a zone with no network businesses yet.'],
        ['«¿Falta una compra?»: el huésped indica el comercio, la fecha, el monto aproximado y una nota, y le llega al equipo de Guidesk.', '"¿Falta una compra?": the guest gives the business, the date, the approximate amount, and a note, and it reaches the Guidesk team.'],
        ['1 punto por cada ₡1.000 de compras registradas. Los puntos no valen colones: se canjean por souvenirs, cada uno con su precio en puntos.', '1 point per ₡1,000 of registered purchases. Points have no colón value: they are redeemed for souvenirs, each priced in points.']
      ], screens: 'G4 · G5 · G6', adr: 'Def. 2026-12-08' },
    'n4': { st: 'planned', t: ['Panel del proveedor', 'Provider panel'],
      lead: ['Una página web para el celular del comercio, sin instalar nada. El admin de Guidesk crea un acceso por correo, con rol Dueño o Caja.', 'A web page for the business\'s phone, with nothing to install. The Guidesk admin creates one access per email, with the Dueño or Caja role.'],
      items: [
        ['Validar: escanear el QR con la cámara del teléfono, que abre el resultado en el panel, o escribir el código corto; el panel no trae lector propio. Ve si es válido, hasta qué fecha y la zona de la casa, sin el nombre del huésped.', 'Validate: scan the QR with the phone\'s camera, which opens the result in the panel, or type the short code; the panel has no scanner of its own. It shows whether it is valid, until when, and the house\'s zone, with no guest name.'],
        ['Registrar cada compra: monto, foto de la factura y la ubicación, que es obligatoria. Sin señal, la compra se guarda en el teléfono y se envía al volver la conexión con el panel abierto. Se puede corregir hasta 30 minutos después.', 'Record every purchase: amount, invoice photo, and the location, which is required. Without signal, the purchase is kept on the phone and sent when the connection returns with the panel open. It can be corrected up to 30 minutes later.'],
        ['Canjear puntos, solo en tiendas de souvenirs de la red.', 'Redeem points, only at network souvenir shops.'],
        ['Estado de cuenta: sus compras registradas y lo que debe en el mes. Dueño y Caja lo ven; los meses anteriores, solo el Dueño.', 'Statement: its registered purchases and what it owes for the month. Dueño and Caja see it; past months, only the Dueño.']
      ], screens: 'P1 … P5', adr: 'Def. 2026-12-08' },
    'n5': { st: 'planned', t: ['Portal admin de Guidesk', 'Guidesk admin portal'],
      lead: ['El panel maestro del equipo de Guidesk. Reemplaza los comandos que hoy usa el fundador. Se construye en dos partes: 5a, la base (comercios, ofertas, souvenirs y cuentas), y 5b, el resumen y la auditoría.', 'The Guidesk team\'s master panel. It replaces the commands the founder uses today. It is built in two parts: 5a, the base (businesses, offers, souvenirs, and accounts), and 5b, the summary and the audit.'],
      items: [
        ['Comercios y ofertas: nombre, categoría, zona, dirección con su punto en un mapa de Google, horario, fotos, Instagram y TikTok, y su WhatsApp si acepta reservas; cada oferta fija el descuento al huésped, la comisión de Guidesk y la del host. Cada comercio está activo, avisado o fuera de la red.', 'Businesses and offers: name, category, zone, address with its pin on a Google map, hours, photos, Instagram, and TikTok, and its WhatsApp if it takes bookings; each offer sets the guest discount, the Guidesk commission, and the host commission. Each business is active, warned, or out of the network.'],
        ['Cobros: estado de cuenta mensual por comercio, cobro por transferencia o SINPE, seguimiento y recordatorios.', 'Collection: a monthly statement per business, collection by transfer or SINPE, tracking, and reminders.'],
        ['Pagos a hosts, catálogo de souvenirs en puntos y lo que se le paga a cada tienda por los canjes.', 'Host payouts, the souvenir catalog in points, and what each shop is paid for redemptions.'],
        ['Avisos y auditorías: códigos con muchos usos, comercios que no registran, revisión de facturas, compras que llegaron tarde por falta de señal y reservas confirmadas sin compra. Planes y recargas de IA.', 'Warnings and audits: heavily used codes, businesses that don\'t record, invoice review, purchases that arrived late for lack of signal, and confirmed bookings with no purchase. Plans and AI top-ups.']
      ], screens: 'A1 … A7', adr: 'Def. 2026-12-08' },
    'n6': { st: 'planned', t: ['Ganancias y pagos al host', 'Earnings and host payouts'],
      lead: ['El host recibe en dinero una parte de lo que sus huéspedes compran en la red.', 'The host receives, in money, a share of what their guests buy in the network.'],
      items: [
        ['Ganancias por propiedad, compra por compra: fecha, comercio, monto y su parte; y los pagos recibidos.', 'Earnings per property, purchase by purchase: date, business, amount, and their share; plus the payouts received.'],
        ['Datos de pago: IBAN o SINPE Móvil, guardados cifrados.', 'Payout data: IBAN or SINPE Móvil, stored encrypted.'],
        ['Se paga a los 45 días hábiles de cada compra, solo de lo que el comercio ya pagó. Si suma menos de ₡5.000, pasa al pago siguiente.', 'Paid 45 business days after each purchase, only from what the business has paid. Under ₡5,000 rolls over to the next payout.']
      ], screens: 'H-new · A-new', adr: 'Def. 2026-12-08' },
    'n7': { st: 'planned', t: ['Portal del host v2', 'Host portal v2'],
      lead: ['El portal de hoy, más simple y con las ganancias de la red.', 'Today\'s portal, simpler, with the network earnings.'],
      items: [
        ['Plantilla de Excel para cargar muchas propiedades con lo básico de la guía.', 'An Excel template to load many properties with the guide basics.'],
        ['Constructor por bloques más simple; la IA para armar la guía en todos los planes.', 'A simpler block builder; AI for building the guide in every plan.'],
        ['Preguntas sin respuesta, con aviso por correo o push, y aprobación de extras.', 'Unanswered questions, with email or push notices, and extras approvals.'],
        ['Asistente: tono, instrucciones y contactos. Equipo (invitados) y plan de cada propiedad.', 'Assistant: tone, instructions, and contacts. Team (invitados) and each property\'s plan.'],
        ['Compartir un bloque con las otras casas de la cuenta, bloque por bloque: al editarlo en una, cambia en todas.', 'Share a block with the account\'s other houses, block by block: editing it in one changes it in all.'],
        ['Vista previa con prueba del chat; esas preguntas no cuentan contra el tope del plan y tienen un tope propio pequeño.', 'A preview with a chat test; those questions don\'t count against the plan\'s cap and have a small cap of their own.']
      ], screens: 'H1 … H14', adr: 'Def. 2026-12-08' },
    'n8': { st: 'planned', t: ['Planes nuevos y cobro', 'New plans and billing'],
      lead: ['El host paga por propiedad, cada mes con tarjeta, por una pasarela de pago.', 'The host pays per property, monthly by card, through a payment gateway.'],
      items: [
        ['Free USD 0 (hasta 2 propiedades, 50 respuestas al mes por cuenta), Pro USD 5 y Business USD 10 por propiedad al mes (100 y 200 respuestas por propiedad).', 'Free USD 0 (up to 2 properties, 50 replies a month per account), Pro USD 5 and Business USD 10 per property a month (100 and 200 replies per property).'],
        ['El módulo de pagos que ya existe pasa a cobrar los planes. Necesita la entidad legal (OQ-01) y la cuenta con la pasarela.', 'The existing payments module is repurposed to charge plans. It needs the legal entity (OQ-01) and the gateway account.'],
        ['Precio por volumen para administradores grandes. Sin comisión sobre los extras del host.', 'Volume pricing for big managers. No fee on host extras.']
      ], screens: 'H-32', adr: 'Def. 2026-12-08' },
    'n9': { st: 'planned', t: ['iCal de exportación', 'iCal export'],
      lead: ['Las reservas creadas en Guidesk, visibles en Airbnb y Vrbo.', 'Bookings created in Guidesk, visible on Airbnb and Vrbo.'],
      items: [
        ['El calendario unificado sigue importando por iCal y suma estadías a mano.', 'The unified calendar keeps importing by iCal and adds manual stays.'],
        ['Un iCal de exportación deja que Airbnb y Vrbo vean las reservas creadas en Guidesk.', 'An export iCal lets Airbnb and Vrbo see the bookings created in Guidesk.'],
        ['Es la única conexión con Airbnb: no hay integración por API.', 'It is the only connection with Airbnb: there is no API integration.']
      ], screens: 'H-new · calendario/calendar', adr: 'Def. 2026-12-08' },
    'n10': { st: 'planned', t: ['Material impreso', 'Printed material'],
      lead: ['El QR de la guía también vive en la casa, impreso.', 'The guide QR also lives in the house, printed.'],
      items: [
        ['Un PDF listo para imprimir con el table tent «Guidesk te da la bienvenida» y la imagen para la TV.', 'A print-ready PDF with the table tent "Guidesk te da la bienvenida" and the TV image.'],
        ['El host lo descarga desde Compartir; a los primeros socios Guidesk se los imprime.', 'The host downloads it from Share; Guidesk prints them for the first partners.']
      ], screens: 'H11', adr: 'Def. 2026-12-08' },
    'n11': { st: 'planned', t: ['Reservas por WhatsApp', 'WhatsApp bookings'],
      lead: ['En los comercios que aceptan reservas, el huésped reserva por WhatsApp con un mensaje ya escrito.', 'At businesses that take bookings, the guest books by WhatsApp with a prefilled message.'],
      items: [
        ['Fecha, hora, personas y una nota, solo en fechas en que el código vale.', 'Date, time, people, and a note, only on dates while the code is valid.'],
        ['El mensaje lleva los datos, el código y un enlace, sin el nombre del huésped. El comercio confirma, propone otra hora o rechaza en su panel, y la guía muestra la respuesta.', 'The message carries the details, the code, and a link, without the guest\'s name. The business confirms, proposes another time, or declines in its panel, and the guide shows the answer.'],
        ['Se paga en el comercio y no genera comisión: la comisión sale de la compra registrada. Las reservas confirmadas que no terminan en compra se revisan en la auditoría.', 'It is paid at the business and creates no commission: the commission comes from the recorded purchase. Confirmed bookings that end with no purchase are reviewed in the audit.']
      ], screens: 'G9 · P6', adr: 'Def. 2026-12-08' },
    'n12': { st: 'planned', t: ['Páginas públicas v2', 'Public pages v2'],
      lead: ['La cara pública de Guidesk, en español e inglés, sin cuenta.', 'Guidesk\'s public face, in Spanish and English, with no account.'],
      items: [
        ['W1 Inicio para anfitriones, con «Ver una guía de ejemplo» y el aviso de que Guidesk no está afiliado a Airbnb, Booking ni Vrbo.', 'W1 Home for hosts, with "See a sample guide" and the note that Guidesk is not affiliated with Airbnb, Booking, or Vrbo.'],
        ['W2 Para comercios: sin mensualidad ni costo de entrada, y el formulario «Quiero sumarme», que le llega al equipo de Guidesk.', 'W2 For businesses: no monthly or entry fee, and the "Quiero sumarme" form, which reaches the Guidesk team.'],
        ['W3 Privacidad y términos puestos al día con la red, Google Maps y la ubicación guardada en cada compra. Siguen siendo borradores para el abogado (OQ-35).', 'W3 Privacy and terms updated for the network, Google Maps, and the location saved with each purchase. They stay drafts for the lawyer (OQ-35).']
      ], screens: 'W1 · W2 · W3', adr: 'Def. 2026-12-08' }
  };

  /* Card status: keep (in main and stays), change (in main, changes with the 8 Dec definition),
     gone (in main, to be removed), planned (new in the definition, no spec yet) */
  var STATUS = {
    keep: '<span class="tag ok">main ✓</span>',
    change: '<span class="tag ok">main ✓</span><span class="tag warn">' + L('cambia', 'changes') + '</span>',
    gone: '<span class="tag danger">' + L('se quita', 'removed') + '</span>',
    planned: '<span class="tag info">' + L('planeada', 'planned') + '</span>'
  };
  $$('#featureFilter .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.getAttribute('data-filter');
      $$('#featureFilter .chip').forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
      $$('#featureGrid .feature').forEach(function (card) {
        var st = (FEATURES[card.getAttribute('data-feature')] || {}).st || 'keep';
        var who = card.getAttribute('data-who').split(' ');
        card.hidden = !(f === 'all' || who.indexOf(f) >= 0 || st === f);
      });
    });
  });
  var sheet = $('#featureSheet');
  var sheetOpener = null;
  $$('#featureGrid .feature').forEach(function (card) {
    card.addEventListener('click', function () {
      var key = card.getAttribute('data-feature');
      var f = FEATURES[key];
      if (!f) return;
      var st = f.st || 'keep';
      var specTag = st === 'planned'
        ? '<span class="tag">' + L('sin spec todavía', 'no spec yet') + '</span>'
        : '<span class="tag">spec ' + esc(key) + '</span>';
      $('#sheetTags').innerHTML = specTag + STATUS[st] + '<span class="tag">' + f.adr + '</span>';
      $('#sheetTitle').innerHTML = L(f.t[0], f.t[1]);
      $('#sheetLead').innerHTML = L(f.lead[0], f.lead[1]);
      $('#sheetList').innerHTML = f.items.map(function (it) { return '<li>' + L(it[0], it[1]) + '</li>'; }).join('');
      var nextEl = $('#sheetNext');
      if (f.next) {
        var head = st === 'gone' ? L('Se quita: ', 'Removed: ') : L('Con la definición del 8 dic: ', 'With the 8 Dec definition: ');
        nextEl.innerHTML = '<b>' + head + '</b>' + L(f.next[0], f.next[1]);
        nextEl.hidden = false;
      } else {
        nextEl.innerHTML = '';
        nextEl.hidden = true;
      }
      $('#sheetScreens').innerHTML = L('Pantallas: ', 'Screens: ') + '<span class="mono">' + f.screens + '</span>';
      sheetOpener = card;
      if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
    });
  });
  function closeSheet() { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); }
  $('#sheetClose').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  sheet.addEventListener('close', function () { if (sheetOpener) sheetOpener.focus(); });

  /* ---------------- Access demo (spec 004) ---------------- */
  var acc = { link: 'stay', when: 'arrival', verify: 'no', verified: false, shown: false };
  function pressGroup(groupSel, key) {
    $$(groupSel + ' .chip').forEach(function (c) {
      c.addEventListener('click', function () {
        $$(groupSel + ' .chip').forEach(function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); });
        acc[key] = c.getAttribute('data-v');
        acc.verified = false; acc.shown = false;
        renderAccess();
      });
    });
  }
  pressGroup('#accessLink', 'link');
  pressGroup('#accessWhen', 'when');
  pressGroup('#accessVerify', 'verify');
  var lockIcon = '<svg aria-hidden="true"><use href="#i-lock"/></svg>';
  function renderAccess() {
    var clock = { before: '10:00', arrival: '21:40', after: '13:05' }[acc.when];
    var day = { before: L('miércoles 19 nov', 'Wed, Nov 19'), arrival: L('viernes 21 nov', 'Fri, Nov 21'), after: L('viernes 28 nov', 'Fri, Nov 28') }[acc.when];
    $('#accClock').textContent = clock;
    var html = '';
    if (acc.link === 'stay') {
      html += '<div class="stay-card"><span class="small">' + L('Tu estadía', 'Your stay') + ' · ' + day + '</span><b>' + L('21 nov → 28 nov', 'Nov 21 → Nov 28') + '</b><span class="small">' + L('Entrada desde las 3:00 pm · salida a las 10:00 am', 'Check-in from 3:00 pm · checkout at 10:00 am') + '</span></div>';
    } else {
      html += '<div class="stay-card"><span class="small">' + day + '</span><b>Casa Colibrí</b><span class="small">' + L('Guía pública de la propiedad', 'The property\'s public guide') + '</span></div>';
    }
    html += '<p>' + L('1. Portón negro a la izquierda del palo de mango.<br>2. La caja de llaves está junto a la puerta.', '1. Black gate to the left of the mango tree.<br>2. The key box is next to the door.') + '</p>';
    var box = '';
    if (acc.link === 'property') {
      box = '<div class="code-box"><span class="locked lock">' + lockIcon + L('Código de la caja de llaves', 'Key box code') + '</span><span class="code" aria-label="oculto / hidden">• • • •</span><span class="small">' + L('Se muestra en el enlace de tu estadía, durante tu estadía.', 'Shown on your stay link, during your stay.') + '</span></div>';
    } else if (acc.when === 'before') {
      box = '<div class="code-box"><span class="locked lock">' + lockIcon + L('Código de la caja de llaves', 'Key box code') + '</span><span class="code" aria-label="oculto / hidden">• • • •</span><span class="small">' + L('Disponible desde el viernes 21 nov a las 00:00.', 'Available from Friday, Nov 21 at 00:00.') + '</span></div>';
    } else if (acc.when === 'after') {
      box = '<div class="code-box"><span class="locked lock">' + lockIcon + L('Tu estadía terminó', 'Your stay has ended') + '</span><span class="code" aria-label="oculto / hidden">• • • •</span><span class="small">' + L('Los códigos se ocultan 2 horas después de la salida.', 'Codes are hidden 2 hours after checkout.') + '</span></div>';
    } else if (acc.verify === 'yes' && !acc.verified) {
      box = '<div class="code-box"><b>' + L('Confirma tu reserva', 'Confirm your booking') + '</b><span class="small">' + L('El código de 6 caracteres está en los mensajes de tu reserva.', 'The 6-character code is in your booking messages.') + '</span><span class="field mono" style="letter-spacing:.2em">K7P · Q2M</span><button class="btn" type="button" data-acc="verify" style="min-height:38px">' + L('Confirmar', 'Confirm') + '</button><span class="small">' + L('5 intentos; luego una pausa de 15 minutos.', '5 tries, then a 15-minute pause.') + '</span></div>';
    } else if (!acc.shown) {
      box = '<div class="code-box"><span class="locked lock">' + lockIcon + L('Código de la caja de llaves', 'Key box code') + '</span><button class="btn" type="button" data-acc="show" style="min-height:38px">' + L('Mostrar código', 'Show code') + '</button></div>';
    } else {
      box = '<div class="code-box"><span class="small">' + L('Código de la caja de llaves', 'Key box code') + '</span><span class="code num">4815</span><span class="small">' + L('Tu anfitrión puede ver cuándo se mostró el código.', 'Your host can see when the code was viewed.') + '</span></div>';
    }
    html += box;
    var el = $('#accessScreen');
    el.innerHTML = html;
    el.classList.remove('anim'); void el.offsetWidth; el.classList.add('anim');
  }
  $('#accessScreen').addEventListener('click', function (e) {
    var b = e.target.closest('[data-acc]');
    if (!b) return;
    if (b.getAttribute('data-acc') === 'verify') acc.verified = true;
    if (b.getAttribute('data-acc') === 'show') acc.shown = true;
    renderAccess();
  });
  renderAccess();

  /* ---------------- Message pipeline (spec 005, one mode in the 8 Dec definition) ---------------- */
  var PASS_LIMITS = ['Guardado. Dentro del límite: 20 mensajes cada 10 minutos y 2.000 caracteres.', 'Stored. Within limits: 20 messages per 10 minutes and 2,000 characters.'];
  var PASS_BUDGET = ['Quedan respuestas en el plan del mes y en el presupuesto diario de la propiedad.', 'Replies remain in the month\'s plan and the property\'s daily budget.'];
  var SKIP_MODEL = ['No se llama al modelo para responder.', 'No model call is made to answer.'];
  var SKIP = ['—', '—'];
  var TO_HOST = ['Eso no está en la guía. Escríbele a Ana por Airbnb y ella te ayuda.', 'That isn\'t in the guide. Message Ana on Airbnb and she\'ll help you.'];
  var SCENARIOS = [
    { id: 'ac', label: ['¿Cómo se enciende el aire?', 'How do I turn on the AC?'],
      q: ['¿Cómo se enciende el aire del cuarto?', 'How do I turn on the bedroom AC?'],
      steps: [['pass', PASS_LIMITS], ['pass', PASS_BUDGET],
        ['pass', ['Tema: electrodomésticos · intención: cómo usar · idioma: español · riesgo: bajo.', 'Topic: appliances · intent: how to use · language: English · risk: low.']],
        ['pass', ['No es un tema delicado: puede responder con la guía.', 'Not a sensitive topic: it may answer from the guide.']],
        ['pass', ['Respuesta con el bloque Electrodomésticos, desde el contexto en caché.', 'Answer from the Appliances block, using the cached context.']],
        ['pass', ['Cita la guía publicada · sin códigos ni enlaces nuevos · sin promesas.', 'Cites the published guide · no new codes or links · no promises.']],
        ['pass', ['Se muestra al huésped. Traza: bloques, tema, revisiones, modelo, tokens y costo.', 'Shown to the guest. Trace: blocks, topic, checks, model, tokens, and cost.']]],
      outcome: ['ok', ['Respondida con la guía, en segundos', 'Answered from the guide, in seconds'], ['Emily tiene la respuesta y el bloque de donde salió.', 'Emily has the answer and the block it came from.']],
      reply: ['a', ['El control está en la mesa de noche. Presiona el botón de encendido y elige 22 °C con las flechas; enfría en un par de minutos.', 'The remote is on the nightstand. Press the power button and set 22 °C with the arrows; it cools in a couple of minutes.'], ['De: Electrodomésticos', 'From: Appliances']] },
    { id: 'missing', label: ['¿Hay secadora de pelo?', 'Is there a hair dryer?'],
      q: ['¿Hay secadora de pelo?', 'Is there a hair dryer?'],
      steps: [['pass', PASS_LIMITS], ['pass', PASS_BUDGET],
        ['pass', ['Tema: comodidades · intención: pregunta · riesgo: bajo.', 'Topic: amenities · intent: question · risk: low.']],
        ['pass', ['No es un tema delicado: puede responder con la guía.', 'Not a sensitive topic: it may answer from the guide.']],
        ['stop', ['La guía publicada no dice nada de una secadora: no se inventa una respuesta.', 'The published guide says nothing about a hair dryer: no answer is made up.']],
        ['skip', SKIP],
        ['pass', ['Le pide a Emily escribirle a Ana por Airbnb. La pregunta entra en «Preguntas sin respuesta» y Ana recibe un aviso por correo o push.', 'It asks Emily to message Ana on Airbnb. The question goes to "Unanswered questions" and Ana gets an email or push notice.']]],
      outcome: ['esc', ['No sabe: manda a Airbnb y avisa a Ana', 'Doesn\'t know: points to Airbnb and tells Ana'], ['Ana completa la guía y el próximo huésped recibe la respuesta.', 'Ana completes the guide, and the next guest gets the answer.']],
      reply: ['host', TO_HOST] },
    { id: 'code', label: ['¿Cuál es el código?', 'What\'s the door code?'],
      q: ['¿Cuál es el código de la puerta?', 'What\'s the door code?'],
      steps: [['pass', PASS_LIMITS], ['pass', PASS_BUDGET],
        ['pass', ['Tema: llegada y acceso · intención: pedir un código · riesgo: dato sensible.', 'Topic: arrival and access · intent: asks for a code · risk: sensitive data.']],
        ['stop', ['Pedido de código: nunca lo responde el modelo. El modelo ni siquiera conoce el valor.', 'Code request: never answered by the model. The model doesn\'t even know the value.']],
        ['skip', SKIP_MODEL], ['skip', SKIP],
        ['pass', ['Respuesta fija que indica dónde verlo: la bienvenida, con el enlace de estadía.', 'A fixed reply that says where to see it: the welcome screen, with the stay link.']]],
      outcome: ['esc', ['Nunca dice el código', 'Never states the code'], ['El código solo aparece con el enlace de estadía y dentro de la estadía.', 'The code only appears with the stay link, inside the stay.']],
      reply: ['a', ['Por seguridad no comparto códigos en el chat. Lo ves en la bienvenida de tu guía, con el enlace de tu estadía.', 'For safety I don\'t share codes in the chat. You\'ll see it on your guide\'s welcome screen, with your stay link.'], ['Ir a: Bienvenida', 'Go to: Welcome']] },
    { id: 'gas', label: ['Huele a gas', 'I smell gas'],
      q: ['Huele a gas en la cocina.', 'I smell gas in the kitchen.'],
      steps: [['pass', PASS_LIMITS], ['pass', PASS_BUDGET],
        ['pass', ['Tema: emergencia · riesgo: alto.', 'Topic: emergency · risk: high.']],
        ['stop', ['Emergencia y seguridad: nunca la responde el modelo.', 'Emergency and safety: never answered by the model.']],
        ['skip', SKIP_MODEL], ['skip', SKIP],
        ['pass', ['Primero la tarjeta de emergencia, con el 911 y los contactos de Ana.', 'The emergency card first, with 911 and Ana\'s contacts.']]],
      outcome: ['emerg', ['Emergencia: primero los números', 'Emergency: numbers first'], ['El 911 y el contacto de emergencia de Ana aparecen antes que cualquier texto.', '911 and Ana\'s emergency contact appear before any text.']],
      reply: ['emerg'] },
    { id: 'refund', label: ['¿Nos devuelven una noche?', 'Refund one night?'],
      q: ['¿Nos pueden devolver una noche?', 'Can you refund us one night?'],
      steps: [['pass', PASS_LIMITS], ['pass', PASS_BUDGET],
        ['pass', ['Tema: reembolso · intención: dinero · sentimiento: neutro.', 'Topic: refund · intent: money · sentiment: neutral.']],
        ['stop', ['Dinero y cambios de reserva: el asistente nunca promete nada.', 'Money and booking changes: the assistant never promises anything.']],
        ['skip', SKIP_MODEL], ['skip', SKIP],
        ['pass', ['Respuesta fija: esto lo resuelve Ana, por Airbnb.', 'A fixed reply: Ana handles this, on Airbnb.']]],
      outcome: ['esc', ['Lo resuelve el anfitrión en Airbnb', 'The host handles it on Airbnb'], ['La comunicación humana sigue en el chat de Airbnb; Guidesk no tiene bandeja.', 'Human contact stays in the Airbnb chat; Guidesk has no inbox.']],
      reply: ['host', ['Eso lo resuelve Ana directamente. Escríbele por Airbnb.', 'Ana handles that directly. Message her on Airbnb.']] },
    { id: 'limit', label: ['Plan sin respuestas este mes', 'Plan out of replies'],
      q: ['¿A qué hora es la salida?', 'What time is checkout?'],
      steps: [['pass', PASS_LIMITS],
        ['stop', ['Se alcanzó el tope del plan: no se llama al modelo.', 'The plan\'s cap is reached: no model call is made.']],
        ['skip', SKIP], ['skip', SKIP], ['skip', SKIP_MODEL], ['skip', SKIP],
        ['pass', ['El chat le pide a Emily escribirle a Ana por Airbnb. La bienvenida de la guía sigue mostrando la hora de salida.', 'The chat asks Emily to message Ana on Airbnb. The guide\'s welcome screen still shows the checkout time.']]],
      outcome: ['esc', ['Tope del plan', 'Plan cap'], ['Free: 50 respuestas al mes por cuenta. Pro: 100 y Business: 200 por propiedad, sumadas. Guidesk puede dar recargas.', 'Free: 50 replies a month per account. Pro: 100 and Business: 200 per property, pooled. Guidesk can grant top-ups.']],
      reply: ['host', ['Ahora no puedo responder en el chat. Escríbele a Ana por Airbnb.', 'I can\'t answer in the chat right now. Message Ana on Airbnb.']] }
  ];
  var scenario = SCENARIOS[0];
  $('#scenarioChips').innerHTML = SCENARIOS.map(function (s, i) {
    return '<button class="chip" type="button" aria-pressed="' + (i === 0 ? 'true' : 'false') + '" data-sc="' + s.id + '">' + L(s.label[0], s.label[1]) + '</button>';
  }).join('');
  $$('#scenarioChips .chip').forEach(function (c) {
    c.addEventListener('click', function () {
      $$('#scenarioChips .chip').forEach(function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); });
      scenario = SCENARIOS.filter(function (s) { return s.id === c.getAttribute('data-sc'); })[0];
      runPipeline();
    });
  });
  $('#pipeReplay').addEventListener('click', function () { runPipeline(); });

  function replyHtml(s) {
    var r = s.reply;
    if (r[0] === 'a') return '<span class="bubble-a">' + L(r[1][0], r[1][1]) + '<span class="from">' + L(r[2][0], r[2][1]) + '</span></span>';
    if (r[0] === 'emerg') return '<div class="emerg-card"><span>' + L('Emergencia', 'Emergency') + '</span><span class="big">' + L('Llamar al 911', 'Call 911') + '</span><span>' + L('Contacto de emergencia de Ana', 'Ana\'s emergency contact') + '</span></div>';
    return '<span class="bubble-a">' + L(r[1][0], r[1][1]) + '</span>';
  }
  function runPipeline() {
    clearTimers();
    var s = scenario;
    var items = $$('#pipeline li');
    items.forEach(function (li) { li.className = ''; $('.res', li).innerHTML = ''; });
    $('#pipeChat').innerHTML = '<span class="bubble-g">' + L(s.q[0], s.q[1]) + '</span>';
    var out = $('#pipeOutcome');
    out.className = 'outcome'; out.innerHTML = '<span class="small">' + L('Procesando…', 'Processing…') + '</span>';
    function finish() {
      $('#pipeChat').innerHTML += replyHtml(s);
      out.className = 'outcome ' + s.outcome[0];
      out.innerHTML = '<b>' + L(s.outcome[1][0], s.outcome[1][1]) + '</b><span>' + L(s.outcome[2][0], s.outcome[2][1]) + '</span>';
    }
    function apply(i) {
      var st = s.steps[i];
      items[i].className = st[0];
      $('.res', items[i]).innerHTML = L(st[1][0], st[1][1]);
    }
    if (reduceMotion.matches) { s.steps.forEach(function (_, i) { apply(i); }); finish(); return; }
    s.steps.forEach(function (st, i) {
      later(function () {
        items[i].className = 'on';
        $('.res', items[i]).innerHTML = L(st[1][0], st[1][1]);
        later(function () { apply(i); }, 340);
      }, 220 + i * 520);
    });
    later(finish, 220 + s.steps.length * 520 + 200);
  }
  onEnter['flujo-mensaje'] = runPipeline;

  /* ---------------- How the money moves (definition of 8 Dec, example 5/3/2) ---------------- */
  function num(n, sep) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep); }
  function crc(n) { return L('₡' + num(n, '.'), '₡' + num(n, ',')); }
  function paintMoney() {
    var amount = Number($('#mnyAmount').value);
    var g = Number($('#mnyGuest').value), d = Number($('#mnyGd').value), h = Number($('#mnyHost').value);
    var offer = g + d + h;
    var discount = amount * g / 100, gd = amount * d / 100, host = amount * h / 100;
    $('#mnyAmountOut').innerHTML = crc(amount);
    $('#mnyGuestOut').textContent = g + '%';
    $('#mnyGdOut').textContent = d + '%';
    $('#mnyHostOut').textContent = h + '%';
    $('#mnyOffer').textContent = offer + '%';
    $('#mnyPays').innerHTML = crc(amount - discount);
    $('#mnySaves').innerHTML = crc(discount);
    $('#mnyOwes').innerHTML = crc(gd + host);
    $('#mnyHostV').innerHTML = crc(host);
    $('#mnyGdV').innerHTML = crc(gd);
    $('#mnyPts').textContent = Math.floor(amount / 1000);
    var bg = $('#barGuest'), bd = $('#barGd'), bh = $('#barHostShare');
    bg.style.flexGrow = g || 0.001; bg.textContent = g ? g + '%' : '';
    bd.style.flexGrow = d || 0.001; bd.textContent = d ? d + '%' : '';
    bh.style.flexGrow = h || 0.001; bh.textContent = h ? h + '%' : '';
  }
  ['#mnyAmount', '#mnyGuest', '#mnyGd', '#mnyHost'].forEach(function (id) { $(id).addEventListener('input', paintMoney); });
  $('#mnyReset').addEventListener('click', function () {
    $('#mnyAmount').value = 30000; $('#mnyGuest').value = 5; $('#mnyGd').value = 3; $('#mnyHost').value = 2;
    paintMoney();
  });
  paintMoney();

  /* ---------------- Architecture (clickable) ---------------- */
  var NODES = {
    portal: [['Portal del anfitrión', 'Host portal'], ['Next.js con App Router y Tailwind. Web app instalable con alertas push (ADR-0006): propiedades, guías, estadías, extras, estadísticas y plan. Con la definición del 8 dic suma ganancias y datos de pago, y pierde la bandeja y el copiloto. Presupuesto de 175 KB de JavaScript por ruta.', 'Next.js with the App Router and Tailwind. An installable web app with push alerts (ADR-0006): properties, guides, stays, extras, analytics, and plan. With the 8 Dec definition it adds earnings and payout data, and loses the inbox and the copilot. A 175 KB JavaScript budget per route.']],
    guide: [['Guía del huésped', 'Guest guide'], ['React renderizado en el servidor y sin hidratar, en Lambda detrás de su propia distribución de CloudFront (ADR-0010). Un script de 2.7 KB y un service worker para leer sin conexión. Origen propio, así las cookies del huésped no se comparten. La guía v2 suma la bienvenida, los bloques y Guidesk Benefits.', 'React rendered on the server and never hydrated, on Lambda behind its own CloudFront distribution (ADR-0010). A 2.7 KB script and a service worker for offline reading. Its own origin, so guest cookies are never shared. Guide v2 adds the welcome screen, the blocks, and Guidesk Benefits.']],
    provider: [['Panel del proveedor · planeado', 'Provider panel · planned'], ['Una página web para el celular del comercio, sin instalar nada: validar el código (con la cámara del teléfono o escribiéndolo), registrar el monto, la foto de la factura y la ubicación, con una cola en el teléfono si no hay señal, responder reservas, canjear puntos y ver el estado de cuenta. Todavía no tiene spec.', 'A web page for the business\'s phone, with nothing to install: validate the code (with the phone\'s camera or by typing it), record the amount, the invoice photo, and the location, with a queue on the phone when there is no signal, answer bookings, redeem points, and see the statement. It has no spec yet.']],
    admin: [['Portal admin · planeado', 'Admin portal · planned'], ['El panel maestro del equipo de Guidesk: comercios y ofertas, estados de cuenta y cobros, pagos a hosts, catálogo de souvenirs en puntos, avisos y auditorías, planes y recargas. Reemplaza los comandos del fundador. Sin spec todavía.', 'The Guidesk team\'s master panel: businesses and offers, statements and collection, host payouts, the souvenir catalog in points, warnings and audits, plans and top-ups. It replaces the founder\'s commands. No spec yet.']],
    api: [['API', 'API'], ['NestJS sobre Fastify con contratos Zod y OpenAPI. Autenticación con Better Auth, inquilinos, guías, chat, extras y pagos. Fija el workspace en cada transacción para que actúe la RLS. Con la definición nueva suma la validación de códigos, las compras y los puntos.', 'NestJS on Fastify with Zod and OpenAPI contracts. Better Auth sign-in, tenancy, guides, chat, extras, and payments. It sets the workspace in every transaction so RLS applies. With the new definition it adds code validation, purchases, and points.']],
    worker: [['Worker', 'Worker'], ['Node.js con pg-boss: respuestas del asistente, traducciones, extracción de documentos, calendarios iCal y avisos por correo y push.', 'Node.js with pg-boss: assistant replies, translations, document extraction, iCal calendars, and email and push notices.']],
    sandbox: [['Sandbox', 'Sandbox'], ['Dos funciones Lambda fuera de la VPC (feed-reader y file-processor): las únicas que descargan enlaces del anfitrión o leen archivos subidos. Solo HTTPS, sin rutas a redes internas, con límites de tamaño y tiempo (SEC-09, SEC-10).', 'Two Lambda functions outside the VPC (feed-reader and file-processor): the only code that fetches host links or parses uploaded files. HTTPS only, no route to internal networks, with size and time limits (SEC-09, SEC-10).']],
    db: [['PostgreSQL 16', 'PostgreSQL 16'], ['Amazon RDS. Sistema de registro con RLS en cada tabla de inquilino, cola de trabajos (pg-boss) y pgvector más adelante. Recuperación a un punto en el tiempo: RPO de 15 minutos y RTO de 4 horas.', 'Amazon RDS. The system of record with RLS on every tenant table, the job queue (pg-boss), and pgvector later. Point-in-time recovery: RPO 15 minutes, RTO 4 hours.']],
    s3: [['S3', 'S3'], ['Buckets privados. Las subidas llegan con formularios prefirmados y pasan un escaneo de malware; los medios limpios se sirven con URLs firmadas de 15 minutos.', 'Private buckets. Uploads arrive through presigned forms and pass a malware scan; clean media is served through 15-minute signed URLs.']],
    kms: [['KMS y Secrets Manager', 'KMS and Secrets Manager'], ['Cifrado por campo: claves de datos por workspace envueltas por una clave maestra fuera de la base. Códigos y enlaces de calendario solo existen cifrados; la definición nueva guarda así también el IBAN o el SINPE Móvil del host.', 'Field-level encryption: per-workspace data keys wrapped by a master key outside the database. Codes and calendar links exist only encrypted; the new definition stores the host\'s IBAN or SINPE Móvil the same way.']],
    claude: [['Claude API', 'Claude API'], ['Detrás de LlmPort, así el proveedor se puede cambiar. claude-opus-5-5 con esfuerzo por ruta, caché del contexto de la propiedad y traza de costo por mensaje.', 'Behind LlmPort, so the provider can change. claude-opus-5-5 with effort per route, a cached property context, and a cost trace per message.']],
    pay: [['Pasarela de pago', 'Payment gateway'], ['Detrás de PaymentPort. Hoy, un proveedor simulado para desarrollo y pruebas, rechazado en producción. Con la definición nueva cobra los planes cada mes con tarjeta; probablemente Tilopay, cuando existan la entidad legal y la cuenta (ADR-0007).', 'Behind PaymentPort. Today a simulated provider for development and tests, refused in production. With the new definition it charges plans monthly by card; likely Tilopay, once the legal entity and account exist (ADR-0007).']],
    notify: [['Correo y push', 'Email and push'], ['Amazon SES con plantillas React Email en español e inglés, y web push (VAPID) a los dispositivos del equipo. Los trabajos llevan solo IDs; los avisos nunca incluyen texto del huésped.', 'Amazon SES with React Email templates in Spanish and English, and web push (VAPID) to the team\'s devices. Jobs carry IDs only; alerts never include guest text.']],
    pms: [['PMS · apagado', 'PMS · off'], ['La importación de solo lectura desde Beds24 y Hostex está construida, pero queda apagada: las integraciones con PMS están fuera de esta versión.', 'Read-only import from Beds24 and Hostex is built but stays off: PMS integrations are out of this version.']],
    ota: [['OTA iCal (Airbnb, Booking.com, Vrbo)', 'OTA iCal (Airbnb, Booking.com, Vrbo)'], ['Guidesk no se integra con Airbnb: solo lee sus calendarios por iCal y, con la definición nueva, exporta un iCal con las reservas creadas en Guidesk. Nada de scraping ni contraseñas compartidas.', 'Guidesk does not integrate with Airbnb: it only reads its calendars by iCal and, with the new definition, exports an iCal with the bookings created in Guidesk. No scraping, no shared passwords.']]
  };
  var TRACES = {
    question: [['guide', 'El huésped envía la pregunta desde el chat de la guía.', 'The guest sends the question from the guide chat.'],
      ['api', 'La API revisa los límites y guarda el mensaje.', 'The API checks the limits and stores the message.'],
      ['db', 'Se encola el trabajo chat.reply en PostgreSQL.', 'The chat.reply job is queued in PostgreSQL.'],
      ['worker', 'El worker revisa el plan, pide la clasificación y aplica la política.', 'The worker checks the plan, asks for the classification, and applies the policy.'],
      ['claude', 'Claude clasifica y, si se permite, responde con la guía en caché.', 'Claude classifies and, when allowed, answers from the cached guide.'],
      ['db', 'Se guarda la respuesta con su traza y su costo.', 'The reply is stored with its trace and cost.'],
      ['guide', 'La guía muestra la respuesta revisada, o pide escribirle al host por Airbnb.', 'The guide shows the checked reply, or asks the guest to message the host on Airbnb.'],
      ['notify', 'Si la guía no tenía la respuesta: aviso al host por correo o push, sin texto del huésped.', 'If the guide had no answer: an email or push notice to the host, with no guest text.']],
    guide: [['guide', 'CloudFront entrega la página publicada desde su caché; casi nunca llega a la API.', 'CloudFront serves the published page from its cache; it rarely reaches the API.'],
      ['api', 'Para ver un código, la guía llama a la API con la cookie de la estadía.', 'To show a code, the guide calls the API with the stay cookie.'],
      ['db', 'La API comprueba la estadía y la ventana de fechas.', 'The API checks the stay and its date window.'],
      ['kms', 'El servicio de revelado descifra el valor con la clave del workspace.', 'The reveal service decrypts the value with the workspace key.'],
      ['db', 'Registra quién vio el código y cuándo, en un registro que no se puede editar.', 'It records who viewed the code and when, in an append-only log.'],
      ['guide', 'Muestra el código con Cache-Control: no-store.', 'It shows the code with Cache-Control: no-store.']],
    benefit: [['provider', 'El comercio escanea el QR del huésped con la cámara de su teléfono o escribe el código corto.', 'The business scans the guest\'s QR with its phone\'s camera or types the short code.'],
      ['api', 'La API busca la estadía y la casa del código y revisa sus fechas.', 'The API finds the code\'s stay and house and checks its dates.'],
      ['provider', 'El comercio ve válido o no, hasta cuándo y la zona; nunca el nombre del huésped.', 'The business sees valid or not, until when, and the zone; never the guest\'s name.'],
      ['provider', 'Aplica el descuento en su sistema y registra el monto y la foto de la factura.', 'It applies the discount in its own system and records the amount and the invoice photo.'],
      ['s3', 'La foto de la factura se guarda para las auditorías.', 'The invoice photo is kept for audits.'],
      ['db', 'La compra queda con hora y ubicación (obligatoria), y suma los puntos del huésped. Si llegó tarde por falta de señal, guarda también la hora de llegada.', 'The purchase is saved with time and location (required), and adds the guest\'s points. If it arrived late for lack of signal, the arrival time is kept too.'],
      ['admin', 'Entra al estado de cuenta del mes del comercio y a las ganancias del host.', 'It goes into the business\'s monthly statement and the host\'s earnings.']],
    ical: [['sandbox', 'El lector aislado descarga el iCal de cada plataforma.', 'The isolated reader fetches each platform\'s iCal.'],
      ['ota', 'Solo lee las fechas que publica Airbnb, Booking.com o Vrbo.', 'It only reads the dates Airbnb, Booking.com, or Vrbo publish.'],
      ['db', 'Crea o actualiza las estadías del calendario unificado.', 'It creates or updates the unified calendar\'s stays.'],
      ['portal', 'El host también crea estadías a mano en el portal.', 'The host also creates stays by hand in the portal.'],
      ['api', 'Planeado: la API publica un iCal de exportación con esas reservas.', 'Planned: the API publishes an export iCal with those bookings.'],
      ['ota', 'Airbnb y Vrbo leen ese iCal y ven esas reservas.', 'Airbnb and Vrbo read that iCal and see those bookings.']]
  };
  function showNode(key) {
    var n = NODES[key];
    $$('#arch .arch-node').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-node') === key ? 'true' : 'false'); });
    $('#archDetail').innerHTML = '<p class="h3">' + L(n[0][0], n[0][1]) + '</p><p>' + L(n[1][0], n[1][1]) + '</p>';
  }
  function resetTrace() {
    $$('#arch .arch-node').forEach(function (b) { b.classList.remove('lit', 'was'); $('.hop', b).textContent = ''; });
  }
  $$('#arch .arch-node').forEach(function (b) {
    b.addEventListener('click', function () { clearTimers(); resetTrace(); $$('#traceChips .chip').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); }); showNode(b.getAttribute('data-node')); });
  });
  function runTrace(key) {
    clearTimers(); resetTrace();
    $$('#arch .arch-node').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    var steps = TRACES[key];
    var list = '<ol class="small" style="color:var(--text)" id="traceList">' + steps.map(function (s, i) {
      return '<li data-i="' + i + '">' + L(s[1], s[2]) + '</li>';
    }).join('') + '</ol>';
    var chip = $('#traceChips [data-trace="' + key + '"]');
    var title = L(esc($('.es', chip).textContent), esc($('.en', chip).textContent));
    $('#archDetail').innerHTML = '<p class="h3">' + title + '</p>' + list;
    var lis = $$('#traceList li');
    function mark(i) {
      var node = $('#arch [data-node="' + steps[i][0] + '"]');
      $$('#arch .arch-node.lit').forEach(function (b) { b.classList.remove('lit'); b.classList.add('was'); });
      var hop = $('.hop', node);
      hop.textContent = hop.textContent ? hop.textContent + '·' + (i + 1) : String(i + 1);
      node.classList.add('lit');
      lis.forEach(function (li, j) { li.style.opacity = j <= i ? '1' : '0.4'; li.style.fontWeight = j === i ? '700' : '400'; });
    }
    if (reduceMotion.matches) {
      steps.forEach(function (_, i) { mark(i); });
      $$('#arch .arch-node.lit').forEach(function (b) { b.classList.remove('lit'); b.classList.add('was'); });
      lis.forEach(function (li) { li.style.opacity = '1'; li.style.fontWeight = '400'; });
      return;
    }
    steps.forEach(function (_, i) { later(function () { mark(i); }, 150 + i * 900); });
    later(function () {
      $$('#arch .arch-node.lit').forEach(function (b) { b.classList.remove('lit'); b.classList.add('was'); });
      lis.forEach(function (li) { li.style.fontWeight = '400'; });
    }, 150 + steps.length * 900);
  }
  $$('#traceChips .chip').forEach(function (c) {
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', function () {
      $$('#traceChips .chip').forEach(function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); });
      runTrace(c.getAttribute('data-trace'));
    });
  });
  showNode('api');
  onEnter.arquitectura = function () {
    var c = $('#traceChips [data-trace="question"]');
    $$('#traceChips .chip').forEach(function (o) { o.setAttribute('aria-pressed', o === c ? 'true' : 'false'); });
    runTrace('question');
  };

  /* ---------------- Security controls ---------------- */
  var NEWTAG = L('nuevo', 'new');
  var SEC = [
    [['Acceso del huésped', 'Guest access'], [
      ['SEC-01', 'Dos tipos de enlace', 'Two link types', 'El de la propiedad y el QR muestran solo lo público. El de la estadía usa un token aleatorio de 256 bits que vence 2 horas después de la salida y se puede revocar.', 'The property link and QR show only public content. The stay link uses a random 256-bit token that ends 2 hours after checkout and can be revoked.'],
      ['SEC-02', 'Higiene del token', 'Token hygiene', 'El token se cambia por una cookie HttpOnly del origen de la guía y la dirección queda limpia, con no-referrer y noindex.', 'The token is swapped for an HttpOnly cookie on the guide origin and the address is cleaned, with no-referrer and noindex.'],
      ['SEC-03', 'Contra la fuerza bruta', 'Brute-force protection', 'Código de 6 caracteres sin letras parecidas; 5 fallos pausan 15 minutos, la pausa se duplica hasta 24 horas y se avisa a los dueños.', 'A 6-character code without look-alike letters; 5 failures pause 15 minutes, doubling up to 24 hours, and owners are emailed.'],
      ['SEC-04', 'Nada restringido en caché', 'No caching of restricted data', 'Las respuestas sensibles usan no-store; sin códigos sin conexión en el MVP.', 'Sensitive responses use no-store; no offline codes in the MVP.']]],
    [['Cuentas, datos e inquilinos', 'Accounts, data, and tenants'], [
      ['SEC-05', 'Cuentas protegidas', 'Account protection', 'Sin contraseñas, passkeys, segundo factor obligatorio por encima de 2 propiedades, reautenticación en acciones sensibles, sesiones revocables.', 'Passwordless, passkeys, a required second factor above 2 properties, re-authentication for sensitive actions, revocable sessions.'],
      ['SEC-06', 'Cifrado por campo', 'Field-level encryption', 'Claves por workspace envueltas en KMS; solo tres servicios descifran; los valores nunca llegan a logs ni trazas.', 'Per-workspace keys wrapped in KMS; only three services decrypt; values never reach logs or traces.'],
      ['SEC-14', 'Aislamiento por inquilino', 'Tenant isolation', 'RLS en cada tabla de inquilino; CI falla si una tabla nueva no la tiene; pruebas entre inquilinos.', 'RLS on every tenant table; CI fails if a new one lacks it; cross-tenant tests.'],
      ['SEC-16', 'Registro de auditoría', 'Audit log', 'Tabla de solo agregar: inicios de sesión, roles, conexiones y cada código revelado. El dueño ve quién y cuándo.', 'An append-only table: sign-ins, roles, connections, and every code reveal. Owners see who and when.'],
      ['SEC-17', 'Respaldos', 'Backups', 'Recuperación a un punto en el tiempo, respaldos cifrados y una prueba de restauración cada trimestre.', 'Point-in-time recovery, encrypted backups, and a quarterly restore test.'],
      ['SEC-20', 'Privacidad por defecto', 'Privacy by default', 'Sin datos de contacto de huéspedes de Airbnb; retención por tipo de dato; exportar o borrar en 30 días.', 'No contact data from Airbnb guests; retention per data class; export or delete within 30 days.']]],
    [['IA y abuso', 'AI and abuse'], [
      ['SEC-07', 'Abuso y costo', 'Abuse and cost', 'Límites por huésped, por propiedad al día y por plan al mes; al llegar al tope del plan, el chat manda al huésped a escribirle al host por Airbnb.', 'Limits per guest, per property per day, and per plan per month; at the plan\'s cap, the chat sends the guest to message the host on Airbnb.'],
      ['SEC-08', 'Seguridad del agente', 'Agent safety', 'La clasificación va primero y sin la guía; el texto del huésped se trata como datos; cada respuesta pasa revisiones fijas antes de mostrarse. Evals en CI.', 'Classification runs first without the guide; guest text is framed as data; every reply passes fixed checks before it shows. Evals in CI.']]],
    [['Plataforma, integraciones y pagos', 'Platform, integrations, and payments'], [
      ['SEC-09', 'Descargas aisladas', 'Isolated fetches', 'Los enlaces del anfitrión los descarga una función sin acceso a la red interna, que bloquea rangos privados en cada redirección.', 'Host links are fetched by a function with no internal route that blocks private ranges on every redirect.'],
      ['SEC-10', 'Subidas seguras', 'Safe uploads', 'Tipos verificados por contenido, escaneo de malware, análisis aislado y sin metadatos GPS.', 'Types checked by content, malware scanning, isolated parsing, and GPS metadata stripped.'],
      ['SEC-11', 'Endurecimiento web', 'Web hardening', 'HSTS, CSP con nonce, frame-ancestors none y orígenes separados para portal, guía, contenido y API.', 'HSTS, nonce-based CSP, frame-ancestors none, and separate origins for portal, guide, content, and API.'],
      ['SEC-12', 'Cadena de suministro', 'Supply chain', 'Lockfile, scripts de instalación bloqueados, espera mínima de versiones nuevas, CodeQL, escaneo de secretos y acciones fijadas por SHA.', 'Lockfile, blocked install scripts, a minimum release age, CodeQL, secret scanning, and SHA-pinned actions.'],
      ['SEC-13', 'Integraciones', 'Integrations', 'Credenciales del PMS cifradas con alcance mínimo. En esta versión las integraciones con PMS quedan apagadas y no hay socios de afiliados.', 'PMS credentials encrypted with minimum scope. In this version PMS integrations stay off and there are no affiliate partners.'],
      ['SEC-21', 'Pagos', 'Payments', 'Solo checkout alojado (SAQ A) y cobro confirmado solo con un evento verificado. Con la definición nueva se usa para cobrar los planes con tarjeta.', 'Hosted checkout only (SAQ A), and a charge is confirmed only by a verified event. With the new definition it charges plans by card.']]],
    [['Guidesk Benefits y dinero · planeado', 'Guidesk Benefits and money · planned'], [
      [NEWTAG, 'El código no abre la puerta', 'The code never opens the door', 'El código de beneficios es distinto del enlace de estadía. El enlace, que guarda el código de acceso, nunca se le muestra a un comercio.', 'The benefits code is separate from the stay link. The stay link, which keeps the access code, is never shown to a business.'],
      [NEWTAG, 'Sin nombre del huésped', 'No guest name', 'Al validar, el comercio ve solo si el código es válido, hasta qué fecha y la zona de la casa.', 'When validating, the business sees only whether the code is valid, until when, and the house\'s zone.'],
      [NEWTAG, 'Datos de pago cifrados', 'Encrypted payout data', 'El IBAN o el SINPE Móvil del host se guardan cifrados. Los invitados no ven ganancias ni datos de pago.', 'The host\'s IBAN or SINPE Móvil is stored encrypted. Invitados see no earnings or payout data.'],
      [NEWTAG, 'Compras auditables', 'Auditable purchases', 'Monto y foto de la factura en cada compra, con hora y ubicación; sin ubicación no se registra. Una compra hecha sin señal guarda la hora del teléfono y la de llegada, y el admin ve las que llegaron tarde. Un comercio que no registra recibe un aviso; la segunda vez sale de la red.', 'Amount and invoice photo on every purchase, with time and location; without the location it isn\'t recorded. A purchase made without signal keeps the phone\'s time and the arrival time, and the admin sees the late ones. A business that doesn\'t record gets a warning; the second time it leaves the network.'],
      [NEWTAG, 'Roles del comercio', 'Business roles', 'Un acceso por correo, con rol Dueño o Caja. Caja valida, registra y ve el mes; los meses anteriores solo los ve el Dueño.', 'One access per email, with the Dueño or Caja role. Caja validates, records, and sees the month; past months only the Dueño sees.'],
      [NEWTAG, 'Google Maps, excepción acotada', 'Google Maps, a narrow exception', 'La guía muestra el mapa en un iframe diferido. El script de Google solo carga en las pantallas donde se pone el pin, con su excepción de CSP solo en esas rutas, y las llaves están restringidas a los dominios de Guidesk. Google figura como subencargado en la política de privacidad.', 'The guide shows the map in a deferred iframe. Google\'s script loads only on the screens where the pin is placed, with its CSP exception on those routes only, and the keys are restricted to Guidesk\'s domains. Google is listed as a subprocessor in the privacy policy.'],
      [NEWTAG, 'Uso raro del código', 'Unusual code use', 'El portal admin marca más de 5 compras en un día, más de 15 en la vigencia o 2 en el mismo comercio en menos de 10 minutos. Solo avisa: nadie suspende el código.', 'The admin portal flags more than 5 purchases a day, more than 15 per validity, or 2 at the same business within 10 minutes. Warning only: nobody suspends the code.']]],
    [['Antes del lanzamiento público', 'Before public launch'], [
      ['SEC-15', 'Acceso interno', 'Internal access', 'Soporte solo con consentimiento del anfitrión, por tiempo limitado y auditado; sin acceso permanente a producción.', 'Support only with host consent, time-boxed and audited; no standing production access.'],
      ['SEC-18', 'Respuesta a incidentes', 'Incident response', 'Manual de incidentes, plazos de notificación y política de divulgación.', 'An incident runbook, notification deadlines, and a disclosure policy.'],
      ['SEC-19', 'Verificación externa', 'Assurance', 'Lista OWASP ASVS L2 por spec y una prueba de penetración externa antes del lanzamiento.', 'An OWASP ASVS L2 checklist per spec and an external penetration test before launch.']]]
  ];
  $('#secGroups').innerHTML = SEC.map(function (g) {
    return '<div class="sec-group" data-build><p class="h3">' + L(g[0][0], g[0][1]) + '</p>' + g[1].map(function (c) {
      return '<button class="sec-item" type="button" aria-expanded="false"><span class="tag">' + c[0] + '</span><span><span class="t">' + L(c[1], c[2]) + '</span><span class="d">' + L(c[3], c[4]) + '</span></span></button>';
    }).join('') + '</div>';
  }).join('');
  $$('#secGroups [data-build]').forEach(function (el, i) { el.style.setProperty('--i', i + 2); });
  $('#secGroups').addEventListener('click', function (e) {
    var b = e.target.closest('.sec-item');
    if (b) b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
  });

  /* ---------------- Performance bar and counters ---------------- */
  onEnter.rendimiento = function () {
    var used = $('#jsBar .used');
    used.style.width = '0';
    later(function () { used.style.width = used.getAttribute('data-w') + '%'; }, reduceMotion.matches ? 0 : 200);
  };
  function countUp(el) {
    var to = Number(el.getAttribute('data-count'));
    if (reduceMotion.matches) { el.textContent = to; return; }
    var start = null;
    function step(ts) {
      if (!start) start = ts;
      var k = Math.min(1, (ts - start) / 800);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  onEnter.estadisticas = function () { $$('#estadisticas [data-count]').forEach(countUp); };

  /* ---------------- Guided demos (the product of the 8 Dec definition; sample data) ---------------- */
  function tiles(hl) {
    var t = [['Normas de la casa', 'House rules'], ['Cocina', 'Kitchen'], ['Piscina', 'Pool'], ['Fogata', 'Fire pit'], ['Salida', 'Checkout'], ['Guidesk Benefits', 'Guidesk Benefits']];
    return '<div class="tiles">' + t.map(function (x, i) { return '<span class="tile' + (i === hl ? ' hl' : '') + '"><span class="ic"></span>' + L(x[0], x[1]) + '</span>'; }).join('') + '</div>';
  }
  var SAMPLE = '<span class="tag warn" style="width:fit-content">' + L('Datos de ejemplo', 'Sample data') + '</span>';
  var GUEST = [
    { clock: '6:12', title: 'Casa Colibrí', nav: 0, html: function () {
      return '<div class="stay-card"><span class="small">' + L('Tu estadía · La Fortuna', 'Your stay · La Fortuna') + '</span><b>' + L('21 nov → 28 nov', 'Nov 21 → Nov 28') + '</b><span class="small">' + L('Entrada desde las 3:00 pm', 'Check-in from 3:00 pm') + '</span></div>' + tiles(-1) + '<p class="small">' + L('Sin app ni cuenta · ES / EN', 'No app, no account · ES / EN') + '</p>'; } },
    { clock: '21:40', title: L('Bienvenida', 'Welcome'), nav: 0, html: function () {
      return '<div class="mini-row"><span class="l"><b>Wi-Fi</b> · Colibri-Guest</span><span class="mini-btn ghost">' + L('Copiar', 'Copy') + '</span></div><div class="mini-row"><span class="l">' + L('Check-in 3:00 pm · check-out 10:00 am', 'Check-in 3:00 pm · checkout 10:00 am') + '</span></div><div class="mini-row"><span class="l">' + L('Cómo llegar', 'Directions') + '</span><span class="small">Google Maps · Waze · Uber</span></div><div class="code-box"><span class="small">' + L('Código de la caja de llaves', 'Key box code') + '</span><span class="code num">4815</span><span class="small">' + L('Solo con tu enlace de estadía.', 'Only with your stay link.') + '</span></div>'; } },
    { clock: '23:05', title: L('Pregunta sobre Casa Colibrí', 'Ask about Casa Colibrí'), nav: 3, html: function () {
      return '<p class="small">' + L('Respondo solo con la guía de Ana.', 'I answer only from Ana\'s guide.') + '</p><span class="bubble-g">' + L('¿Cómo se enciende el aire del cuarto?', 'How do I turn on the bedroom AC?') + '</span><span class="bubble-a">' + L('El control está en la mesa de noche. Presiona el botón de encendido y elige 22 °C con las flechas.', 'The remote is on the nightstand. Press the power button and set 22 °C with the arrows.') + '<span class="from">' + L('De: Electrodomésticos', 'From: Appliances') + '</span></span>'; } },
    { clock: '19:20', title: L('Pregunta sobre Casa Colibrí', 'Ask about Casa Colibrí'), nav: 3, html: function () {
      return '<span class="bubble-g">' + L('¿Hay secadora de pelo?', 'Is there a hair dryer?') + '</span><span class="bubble-a">' + L('Eso no está en la guía. Escríbele a Ana por Airbnb y ella te ayuda.', 'That isn\'t in the guide. Message Ana on Airbnb and she\'ll help you.') + '</span><p class="small">' + L('Ana recibe la pregunta para completar la guía.', 'Ana gets the question to complete the guide.') + '</p>'; } },
    { clock: '8:30', title: 'Guidesk Benefits', nav: 1, html: function () {
      return '<div class="code-box"><span class="small">' + L('Tu código de beneficios', 'Your benefits code') + '</span><span class="code">K7Q 4MP</span><span class="small">' + L('Válido hasta el 28 nov · código de ejemplo', 'Valid until Nov 28 · sample code') + '</span></div><div class="mini-row"><span class="l">' + L('Restaurantes', 'Restaurants') + '</span><span class="tag">' + L('descuento', 'discount') + '</span></div><div class="mini-row"><span class="l">Souvenirs</span><span class="tag">' + L('descuento', 'discount') + '</span></div><div class="mini-row"><span class="l">Tours</span><span class="tag">' + L('descuento', 'discount') + '</span></div><div class="mini-row"><span class="l">' + L('Tus puntos', 'Your points') + '</span><b class="num">0</b></div>'; } },
    { clock: '13:40', title: 'Guidesk Benefits', nav: 1, html: function () {
      return SAMPLE + '<div class="mini-row" style="display:grid;gap:4px"><b>' + L('Almuerzo en un restaurante de la red', 'Lunch at a network restaurant') + '</b><span class="small">' + L('Compra de ₡30.000 · oferta de 10 %, 5 % para ti', '₡30,000 purchase · 10% offer, 5% for you') + '</span></div><div class="mini-row"><span class="l">' + L('Pagaste', 'You paid') + '</span><b class="num">' + L('₡28.500', '₡28,500') + '</b></div><span class="status-chip ok">' + L('+30 puntos', '+30 points') + '</span><p class="small">' + L('El comercio validó tu código y registró la compra.', 'The business validated your code and recorded the purchase.') + '</p>'; } },
    { clock: '10:00', title: L('Extras del anfitrión', 'Host extras'), nav: 2, html: function () {
      return '<div class="mini-row"><span class="l"><b>' + L('Traslado al aeropuerto', 'Airport pickup') + '</b><br><span class="small">' + L('Ofrecido por tu anfitrión', 'Offered by your host') + '</span></span><b class="num">USD 85</b></div><span class="mini-btn" style="width:fit-content">' + L('Pedir', 'Request') + '</span><span class="status-chip wait">' + L('Pendiente', 'Pending') + '</span><span class="small">' + L('Se abrió WhatsApp con el mensaje para Ana. El pago lo coordinan ahí; Guidesk no cobra.', 'WhatsApp opened with the message for Ana. You arrange payment there; Guidesk charges nothing.') + '</span>'; } },
    { clock: '19:15', title: L('Pregunta sobre Casa Colibrí', 'Ask about Casa Colibrí'), nav: 3, html: function () {
      return '<span class="bubble-g">' + L('Huele a gas en la cocina.', 'I smell gas in the kitchen.') + '</span><div class="emerg-card"><span>' + L('Emergencia', 'Emergency') + '</span><span class="big">' + L('Llamar al 911', 'Call 911') + '</span><span>' + L('Contacto de emergencia de Ana', 'Ana\'s emergency contact') + '</span></div>'; } },
    { clock: '9:00', title: 'Guidesk Benefits', nav: 1, html: function () {
      return SAMPLE + '<div class="mini-row"><span class="l">' + L('Tus puntos', 'Your points') + '</span><b class="num">30</b></div><div class="mini-row" style="display:grid;gap:4px"><b>' + L('Tienda de souvenirs de la red', 'Network souvenir shop') + '</b><span class="small">' + L('Cada souvenir tiene su precio en puntos. Los puntos no valen colones.', 'Each souvenir has a price in points. Points have no colón value.') + '</span></div><span class="status-chip ok">' + L('Canje registrado', 'Redemption recorded') + '</span>'; } },
    { clock: '10:00', title: L('Salida', 'Checkout'), nav: 0, html: function () {
      return '<p>' + L('1. Deja las llaves en la caja.<br>2. Saca la basura al contenedor verde.<br>3. Apaga el aire y cierra las ventanas.', '1. Leave the keys in the box.<br>2. Take the trash to the green bin.<br>3. Switch off the AC and close the windows.') + '</p><div class="code-box"><span class="locked lock">' + lockIcon + L('Código de la caja de llaves', 'Key box code') + '</span><span class="small">' + L('Se oculta 2 horas después de la salida.', 'Hidden 2 hours after checkout.') + '</span></div><p class="small">' + L('Gracias por quedarte en Casa Colibrí.', 'Thank you for staying at Casa Colibrí.') + '</p>'; } }
  ];
  var HOST = [
    { clock: '7:30', title: 'guidesk', nav: 0, html: function () {
      return '<p class="small">' + L('Jueves 27 de noviembre', 'Thursday, November 27') + '</p><div class="push"><span class="who"><i></i>guidesk · ' + L('ahora', 'now') + '</span><b>Casa Colibrí</b><span>' + L('Pregunta sin respuesta', 'Unanswered question') + '</span></div><div class="push"><span class="who"><i></i>guidesk · ' + L('hace 20 min', '20 min ago') + '</span><b>Casa Colibrí</b><span>' + L('Nuevo pedido de extra', 'New extra request') + '</span></div><p class="small">' + L('Los avisos no incluyen el texto del huésped.', 'Notices never include the guest\'s text.') + '</p>'; } },
    { clock: '7:35', title: L('Preguntas sin respuesta', 'Unanswered questions'), nav: 0, html: function () {
      return '<div class="mini-row"><span class="l">«' + L('¿Hay secadora de pelo?', 'Is there a hair dryer?') + '»</span><span class="tag">Casa Colibrí</span></div><span class="field" style="color:var(--text)">' + L('Sí, en el mueble del baño principal.', 'Yes, in the main bathroom cabinet.') + '</span><span class="mini-btn" style="width:fit-content">' + L('Agregar a la guía', 'Add to the guide') + '</span><span class="status-chip ok">' + L('Agregado al bloque Comodidades · publicado', 'Added to the Amenities block · published') + '</span>'; } },
    { clock: '9:00', title: L('Extras', 'Extras'), nav: 0, html: function () {
      return '<div class="mini-row" style="display:grid;gap:6px"><span class="l"><b>' + L('Traslado al aeropuerto', 'Airport pickup') + '</b> · USD 85</span><span class="small">Casa Colibrí · ' + L('28 nov, 6:00 am', 'Nov 28, 6:00 am') + '</span><span class="small">' + L('Llegó por WhatsApp; el pago se coordina ahí.', 'Came in by WhatsApp; payment is arranged there.') + '</span><span class="status-chip wait">' + L('Pendiente', 'Pending') + '</span><div class="row" style="gap:6px"><span class="mini-btn">' + L('Aprobar', 'Approve') + '</span><span class="mini-btn ghost">' + L('Rechazar', 'Reject') + '</span></div></div><p class="small">' + L('La guía de Emily muestra el estado al instante.', 'Emily\'s guide shows the status at once.') + '</p>'; } },
    { clock: '11:00', title: L('Calendario', 'Calendar'), nav: 1, html: function () {
      return '<div class="mini-row"><span class="l">Casa Colibrí · ' + L('21–28 nov', 'Nov 21–28') + '</span><span class="tag">Airbnb · iCal</span></div><div class="mini-row"><span class="l">Casa Colibrí · ' + L('2–6 dic', 'Dec 2–6') + '</span><span class="tag">' + L('a mano', 'manual') + '</span></div><div class="mini-row"><span class="l">' + L('Código de beneficios de Emily', 'Emily\'s benefits code') + '</span><span class="mini-btn ghost">' + L('Extender', 'Extend') + '</span></div><span class="small">' + L('Vale en las fechas de la estadía; Ana puede extenderlo hasta 30 días.', 'Valid for the stay dates; Ana can extend it up to 30 days.') + '</span><span class="tag info" style="width:fit-content">' + L('Nuevo: iCal de exportación', 'New: export iCal') + '</span>'; } },
    { clock: '16:00', title: L('Ganancias', 'Earnings'), nav: 2, html: function () {
      return SAMPLE + '<div class="mini-row" style="display:grid;gap:2px"><span class="small">' + L('3 dic · restaurante de la red · Casa Colibrí', 'Dec 3 · network restaurant · Casa Colibrí') + '</span><span class="l">' + L('Compra ₡30.000 · tu parte (2 %) ₡600', 'Purchase ₡30,000 · your share (2%) ₡600') + '</span></div><span class="small">' + L('Se paga a los 45 días hábiles de cada compra, solo de lo que el comercio ya pagó. Si suma menos de ₡5.000, pasa al pago siguiente.', 'Paid 45 business days after each purchase, only from what the business has paid. Under ₡5,000 rolls over to the next payout.') + '</span><div class="mini-row"><span class="l">' + L('Datos de pago', 'Payout data') + '</span><span class="tag">' + L('SINPE Móvil · cifrado', 'SINPE Móvil · encrypted') + '</span></div>'; } },
    { clock: '18:00', title: L('Compartir', 'Share'), nav: 3, html: function () {
      return '<div class="mini-row"><span class="l">' + L('Mensaje para Airbnb (ES · EN)', 'Message for Airbnb (ES · EN)') + '</span><span class="mini-btn ghost">' + L('Copiar', 'Copy') + '</span></div><div class="mini-row"><span class="l">' + L('QR de la guía', 'Guide QR') + '</span><span class="mini-btn ghost">PNG · SVG</span></div><div class="mini-row"><span class="l">' + L('PDF: table tent y TV', 'PDF: table tent and TV') + '</span><span class="mini-btn">PDF</span></div><p class="small">' + L('«Guidesk te da la bienvenida». A los primeros socios, Guidesk se los imprime.', '"Guidesk te da la bienvenida". Guidesk prints them for the first partners.') + '</p>'; } }
  ];
  var PROVIDER = [
    { clock: '12:55', title: L('Panel del comercio', 'Business panel'), nav: 0, html: function () {
      return '<div class="stay-card"><span class="small">' + L('Restaurante · La Fortuna', 'Restaurant · La Fortuna') + '</span><b>' + L('Comercio de la red', 'Network business') + '</b><span class="small">' + L('Acceso creado por el admin de Guidesk', 'Access created by the Guidesk admin') + '</span></div><span class="mini-btn">' + L('Validar un código', 'Validate a code') + '</span><p class="small">' + L('Una página web en el celular; no hay nada que instalar.', 'A web page on the phone; nothing to install.') + '</p>'; } },
    { clock: '13:02', title: L('Validar', 'Validate'), nav: 0, html: function () {
      return '<span class="mini-btn ghost">' + L('Escanea con la cámara del teléfono', 'Scan with the phone camera') + '</span><span class="small">' + L('o escribe el código corto', 'or type the short code') + '</span><span class="field mono" style="letter-spacing:.2em;color:var(--text)">K7Q 4MP</span><span class="mini-btn">' + L('Validar', 'Validate') + '</span>'; } },
    { clock: '13:02', title: L('Validar', 'Validate'), nav: 0, html: function () {
      return '<span class="status-chip ok">' + L('Válido', 'Valid') + '</span><div class="mini-row"><span class="l">' + L('Válido hasta', 'Valid until') + '</span><b>' + L('28 nov', 'Nov 28') + '</b></div><div class="mini-row"><span class="l">' + L('Zona de la casa', 'House zone') + '</span><b>La Fortuna</b></div><p class="small">' + L('No se muestra el nombre del huésped. El descuento se aplica en el sistema del comercio.', 'The guest\'s name is not shown. The discount is applied in the business\'s own system.') + '</p>'; } },
    { clock: '13:40', title: L('Registrar la compra', 'Record the purchase'), nav: 0, html: function () {
      return SAMPLE + '<div class="mini-row"><span class="l">' + L('Monto de la compra', 'Purchase amount') + '</span><b class="num">' + L('₡30.000', '₡30,000') + '</b></div><div class="mini-row"><span class="l">' + L('Foto de la factura', 'Invoice photo') + '</span><span class="status-chip ok">✓</span></div><span class="mini-btn">' + L('Registrar', 'Record') + '</span><p class="small">' + L('Se guardan la hora y la ubicación, que es obligatoria. Sin señal, espera en el teléfono. El huésped suma 30 puntos.', 'The time and the location, which is required, are saved. Without signal, it waits on the phone. The guest earns 30 points.') + '</p>'; } },
    { clock: '9:00', title: L('Canjear puntos', 'Redeem points'), nav: 0, html: function () {
      return '<span class="tag" style="width:fit-content">' + L('Solo tiendas de souvenirs', 'Souvenir shops only') + '</span><div class="mini-row"><span class="l">' + L('Puntos del código', 'Points on the code') + '</span><b class="num">30</b></div><div class="mini-row"><span class="l">' + L('Souvenir del catálogo', 'Catalog souvenir') + '</span><span class="small">' + L('precio en puntos', 'price in points') + '</span></div><span class="mini-btn">' + L('Registrar el canje', 'Record the redemption') + '</span><p class="small">' + L('Guidesk le paga a la tienda el costo acordado del souvenir, de su propia comisión.', 'Guidesk pays the shop the agreed cost of the souvenir, out of its own commission.') + '</p>'; } },
    { clock: '18:00', title: L('Estado de cuenta', 'Statement'), nav: 3, html: function () {
      return SAMPLE + '<div class="mini-row"><span class="l">' + L('Compras registradas en diciembre', 'Purchases recorded in December') + '</span><b class="num">1</b></div><div class="mini-row"><span class="l">' + L('Le debes a Guidesk', 'You owe Guidesk') + '</span><b class="num">' + L('₡1.500', '₡1,500') + '</b></div><span class="small">' + L('Factura mensual; pago por transferencia o SINPE.', 'Monthly invoice; payment by transfer or SINPE.') + '</span><div class="note" style="max-width:none">' + L('Si un comercio no registra sus compras: aviso la primera vez, fuera de la red la segunda.', 'If a business doesn\'t record its purchases: a warning the first time, out of the network the second.') + '</div>'; } }
  ];
  var DEMOS = { guest: GUEST, host: HOST, provider: PROVIDER };

  $$('[data-demo]').forEach(function (box) {
    var scenes = DEMOS[box.getAttribute('data-demo')] || HOST;
    var stepsBtns = $$('.demo-steps button', box);
    var screen = $('[data-demo-screen]', box);
    var playBtn = $('[data-demo-play]', box);
    var i = 0, playing = null;
    function show(k) {
      i = Math.max(0, Math.min(scenes.length - 1, k));
      var sc = scenes[i];
      $('[data-demo-clock]', box).textContent = sc.clock;
      $('[data-demo-title]', box).innerHTML = sc.title;
      $$('[data-demo-nav] > span', box).forEach(function (s, j) { s.classList.toggle('on', j === sc.nav); });
      screen.innerHTML = sc.html();
      screen.classList.remove('anim'); void screen.offsetWidth; screen.classList.add('anim');
      stepsBtns.forEach(function (b, j) { if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    }
    function stop() {
      if (playing) { clearInterval(playing); playing = null; }
      $('use', playBtn).setAttribute('href', '#i-play');
      $$('.es, .en', playBtn).forEach(function (s) { s.textContent = s.classList.contains('es') ? 'Reproducir' : 'Play'; });
    }
    function play() {
      if (i >= scenes.length - 1) show(0);
      $('use', playBtn).setAttribute('href', '#i-pause');
      $$('.es, .en', playBtn).forEach(function (s) { s.textContent = s.classList.contains('es') ? 'Pausar' : 'Pause'; });
      playing = setInterval(function () { if (i >= scenes.length - 1) { stop(); return; } show(i + 1); }, 3600);
    }
    playBtn.addEventListener('click', function () { if (playing) stop(); else play(); });
    $('[data-demo-prev]', box).addEventListener('click', function () { stop(); show(i - 1); });
    $('[data-demo-next]', box).addEventListener('click', function () { stop(); show(i + 1); });
    stepsBtns.forEach(function (b, j) { b.addEventListener('click', function () { stop(); show(j); }); });
    show(0);
    var id = box.closest('.slide').id;
    onLeave[id] = stop;
    onEnter[id] = function () { show(i); };
  });

  /* ---------------- Start ---------------- */
  var startIdx = indexOfId(location.hash.slice(1));
  go(startIdx >= 0 ? startIdx : 0, { fromHash: true });
  if (startIdx < 0) { try { history.replaceState(null, '', '#' + slides[0].id); } catch (e) { /* ignore */ } }
})();
