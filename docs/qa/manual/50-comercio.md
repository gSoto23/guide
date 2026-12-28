<!-- base: https://staging.guidesk.io -->
# Panel del comercio

Es para los restaurantes, tours y tiendas de la red. Con él revisan el código del huésped y registran la compra. Está pensado para el teléfono. Desde 1024 px de ancho tiene su propio diseño de computadora, con un menú a la izquierda.

**Cómo entrar:** «Mi cuenta» → «Tus otros accesos» → «Panel de comercio», o abre `/es/provider`. Tu acceso es «Dueño» del comercio «Soda La Ceiba».

**Qué es «Soda La Ceiba»:** un restaurante (categoría «Comida») en Santa Teresa. Da 10 % de descuento «En consumo en el local» y abre todos los días de 07:00 a 20:00. No es una tienda de souvenirs, así que no canjea puntos.

**Para probar el canje** hace falta una tienda de souvenirs: «Artesanía El Guayabo» o «Café y Cacao La Loma», también en Santa Teresa. No tienes acceso a ellas, salvo que el fundador te lo dé.

**De dónde sale un código para probar:** de una estadía en curso de «Casas de prueba». Abre su guía como huésped y toca «Mostrar el QR en caja» (ver el capítulo del huésped). También sirve una estadía futura, o una que terminó hace 30 días o menos: el código vale desde la reserva hasta el día 30 después de la salida. Casa Brisa y Casa Prueba Completa están en Santa Teresa, como el comercio.

> **«Soda La Ceiba» es compartida.** Todos los socios entran al mismo comercio. Lo que registres lo ven los demás. No escribas muchos códigos inventados: con 5 en 15 minutos se bloquea tu acceso, y con 20 en un día el comercio queda en pausa para todos.

| Qué puede hacer | Dueño | Caja |
|---|---|---|
| Validar, registrar compras y canjear puntos | Sí | Sí |
| Responder reservas | Sí | Sí |
| Corregir o anular una compra (30 minutos) | Cualquiera | Solo las suyas |
| Ver las compras y los canjes de ayer en «Compras» | Sí | No |
| Ver «Estado» y «Meses anteriores» | Sí | No |

## Páginas del panel

### Entra a tu panel (Guidesk para comercios)
- URL: `/es/provider/sign-in`
- Para qué sirve: la entrada de los comercios de la red.
- Cómo se llega: «Para comercios» en el pie de las páginas públicas, o un código QR o enlace de reserva sin haber entrado.
- Cómo funciona:
  - Entra con Google o con un código por correo, usando el correo que registró Guidesk.
  - El código se escribe en la misma página «Revisa tu correo».
  - Después vas al panel, o a la página del panel que querías abrir.
  - Una cuenta que solo tiene comercio, sin espacio de trabajo, llega al panel aunque entre por la página normal del portal.
- Datos que muestra y de dónde vienen:
  - Todo el texto → texto fijo
- Solo lectura: Nada.
- Qué probar:
  - Entra con un correo con acceso → ves el panel del comercio.
  - Entra con un correo sin acceso → «Tu correo no tiene acceso a un comercio» y el botón «Entrar con otro correo».
  - Busca «Entrar con passkey» → aquí no aparece.
  - Abre sin sesión un enlace del panel y entra → vuelves a esa misma página.
  - Con una cuenta que solo tiene comercio, abre una página de anfitrión → «Todavía no tienes propiedades aquí» con «Ir al panel de comercio».
- Cuidado: pedir el código manda un correo.

![La entrada de los comercios](../img/comercio-entrar-m.jpg)

### Menú, tu cuenta y «Cerrar sesión»
- URL: todas las páginas de `/es/provider`
- Para qué sirve: moverse por el panel y salir de la cuenta.
- Cómo se llega: está siempre visible.
- Cómo funciona:
  - Arriba están el nombre del comercio y «Comida · Santa Teresa».
  - En el teléfono, el menú está abajo: «Validar», «Compras», «Reservas» y «Estado». Tus iniciales, arriba a la derecha, abren tu nombre, tu rol y «Cerrar sesión».
  - Desde 1024 px, el menú está a la izquierda. Al pie quedan tu nombre, tu rol y «Cerrar sesión», siempre a la vista.
  - Con dos o más comercios, el nombre del comercio lleva una flecha y abre la lista de tus comercios, y nada más. Con uno solo, es texto.
  - «Reservas» lleva el número de reservas por responder.
- Datos que muestra y de dónde vienen:
  - Nombre del comercio, categoría y zona → lo escribe el equipo Guidesk
  - Tu nombre y tu rol → tu cuenta y tu acceso
- Solo lectura: todo.
- Qué probar:
  - En el teléfono, toca tus iniciales → ves tu nombre, «Dueño» y «Cerrar sesión».
  - En computadora, mira el pie del menú → tu nombre, «Dueño» y «Cerrar sesión», sin bajar la página.
  - Toca el nombre de «Soda La Ceiba» → no pasa nada: tienes un solo comercio.
  - Guarda una compra sin internet y toca «Cerrar sesión» → «Hay compras por enviar en este teléfono» y «Si sales, se pierden. Envíalas primero.», con «Enviar ahora» y «Salir de todos modos».
- Cuidado: si sales con compras por enviar, se pierden.

![El menú de tu cuenta](../img/cuenta-comercio-m.jpg)

### Bienvenida
- URL: `/es/provider/welcome`
- Para qué sirve: explica el panel la primera vez.
- Cómo se llega: aparece sola la primera vez que tu acceso abre el panel. Después solo con la dirección.
- Cómo funciona:
  - Arriba están el comercio, «Activo en la red» y, justo debajo, «Empezar a validar».
  - Lee «Tu oferta en la red», los tres pasos de «En caja, así funciona» y el aviso «Registra cada compra».
  - Al final, «Ponla en la pantalla de inicio» explica cómo hacerlo en iPhone y en Android.
- Datos que muestra y de dónde vienen:
  - Nombre del comercio y su oferta (descuento y condición) → lo escribe el equipo Guidesk
  - Los pasos → texto fijo
- Solo lectura: todo; la oferta la cambia Guidesk.
- Qué probar:
  - Abre la bienvenida en una computadora → «Empezar a validar» se ve sin bajar, y el menú marca «Validar».
  - Toca «Empezar a validar» → llegas a «Validar» y la bienvenida no vuelve a salir sola.
  - Lee el tercer paso → dice que la foto del recibo es opcional.
  - Busca la comisión de Guidesk → no aparece en esta página.

![Bienvenida, en computadora](../img/bienvenida-comercio-d.jpg)

### Validar
- URL: `/es/provider`
- Para qué sirve: revisar el código de beneficios de un huésped.
- Cómo se llega: «Validar» en el menú.
- Cómo funciona:
  - Toca «Escanear código» y toma una foto del QR del huésped. El panel lee el código y abre la compra.
  - Si el navegador no sabe leer códigos (por ejemplo, Safari en iPhone), te dice que uses la cámara del teléfono. El QR abre el panel con el código.
  - O escribe el código en «¿No se puede leer? Escribe el código» y toca «Validar». Sirve completo o solo con los 8 caracteres después de la zona.
  - «Falta registrar la compra» lista los códigos validados en las últimas 24 horas sin compra. «Registrar» abre la compra.
- Datos que muestra y de dónde vienen:
  - El texto → texto fijo
  - «Falta registrar la compra» → validaciones del comercio
  - El aviso «N compras por enviar» → compras guardadas en ese teléfono
  - Los avisos «Tu comercio tiene un aviso.» o «Tu comercio está fuera de la red» → lo escribe el equipo Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Toca «Validar» con el campo vacío → «Escribe el código.»
  - Escribe el código en minúsculas, sin guiones o con espacios → lo acepta igual.
  - Escribe solo los 8 caracteres → encuentra el código de la zona del comercio.
  - En Android, toca «Escanear código» y fotografía el QR → se abre la compra de ese código.
  - Fotografía algo sin QR → «No encontramos un código en la foto. Toma otra o escribe el código.»
  - En iPhone, toca «Escanear código» → «Este navegador no lee el código: abre la cámara del teléfono, apunta al QR del huésped y toca el enlace.»
  - Escanea el QR con la cámara del teléfono → se abre el panel con el código.
  - Valida un código y vuelve sin registrar → sale en «Falta registrar la compra» una sola vez, aunque lo valides dos veces.
- Cuidado: cada validación queda guardada. 5 códigos que no existen en 15 minutos bloquean tu acceso 15 minutos.

![Validar](../img/validar-m.jpg)

### Registrar compra (código válido)
- URL: `/es/provider/validate/<código>`
- Para qué sirve: ver que el código vale y guardar la compra en la misma página.
- Cómo se llega: «Validar» → escanea o escribe un código; o «Falta registrar la compra» → «Registrar»; o una reserva → «Vinieron: registrar».
- Cómo funciona:
  - Arriba, «Código válido» con el código, hasta cuándo vale y la zona. Si el huésped reservó aquí, también «Reserva aquí: …».
  - Debajo, «Descuento» y, en una tienda de souvenirs, «Puntos del huésped».
  - Escribe el «Total de la compra, sin el descuento», en colones. Debajo ves «El huésped paga» y «Gana».
  - «Foto del recibo» dice «Opcional». «Tomar foto» abre la cámara; después dice «Tomada a las …» y «Tomar otra».
  - «Ubicación» es obligatoria. Toca «Permitir», o toca «Registrar compra» y acepta en el teléfono → «Lista».
  - Toca «Registrar compra». En una tienda de souvenirs también está «Canjear puntos».
  - Desde 1024 px hay dos columnas: el monto, la foto y la ubicación a la izquierda; el código, el descuento y, en una tienda, «Le alcanza para» a la derecha.
  - Al terminar sale «Compra registrada» con «Cobra al huésped», «Total sin descuento», «El huésped ganó» y «Foto» («Con foto» o «Sin foto»). «Validar otro código» atiende al siguiente huésped. «Corregir» sirve hasta la hora que indica.
  - Recargar la página no cuenta como otra validación.
- Datos que muestra y de dónde vienen:
  - Válido y hasta cuándo → calculado por Guidesk, con las fechas de la estadía que escribió el anfitrión: vale desde la reserva hasta el día 30 después de la salida
  - La zona → calculado por Guidesk con la ubicación de la casa
  - El descuento → lo escribe el equipo Guidesk
  - Monto y foto → lo escribe el comercio
  - Lo que paga el huésped y los puntos que gana → calculado por Guidesk (1 punto por cada ₡1 000 del total)
  - «Le alcanza para» y «Puntos del huésped» → calculado por Guidesk con las compras del huésped
  - La ubicación → el teléfono, solo al registrar
- Solo lectura: el código y el descuento. Nunca muestra el nombre del huésped.
- Qué probar:
  - Valida el código de una estadía en curso → «Código válido», «Descuento» 10 % y el formulario de la compra.
  - Valida el código de una estadía futura → también «Código válido», con el formulario de la compra: los códigos valen antes de que llegue el huésped.
  - Escribe 18000 → «El huésped paga» ₡16 200 y «Gana» 18 puntos.
  - Registra ₡18 000 con foto y ubicación → «Compra registrada», «Cobra al huésped» ₡16 200, «El huésped ganó» 18 puntos y «Con foto».
  - Registra otra sin foto → «Compra registrada» con «Sin foto».
  - Toca «Corregir» en «Compra registrada» → puedes cambiar el monto o agregar la foto que faltaba.
  - Deja el monto vacío → «Escribe el monto.»
  - Escribe 0 o 5000001 → «Entre ₡1 y ₡5 000 000, sin decimales.»
  - Niega la ubicación → «Sin ubicación no se puede registrar», los pasos para iPhone y Android y «Reintentar». «Registrar compra» queda apagado. El monto y la foto no se borran.
  - Mira la página en computadora (1440 px) → dos columnas, y ningún monto queda cortado.
  - Pon el teléfono en modo avión antes de tocar «Registrar compra» → «Guardada en el teléfono», con el código, «Total sin descuento» y «Hecha a las». Sin cerrar la página, vuelve a conectarte → se envía sola y la página cambia a «Compra registrada». Mientras tanto no sale «1 compra por enviar» ahí, salvo que haya otra esperando.
  - Guarda una sin foto en modo avión → también se envía sola.
- Cuidado: suma puntos al huésped y comisión al estado de cuenta. Hay 30 minutos para corregirla o anularla. Si sales de la cuenta con compras por enviar, se pierden.

![Registrar compra con ₡18 000](../img/registrar-compra-m.jpg)
![Registrar compra, en computadora](../img/registrar-compra-d.jpg)
![Compra registrada, sin foto](../img/compra-registrada-m.jpg)

### Resultado del código (cuando no se puede registrar)
- URL: `/es/provider/validate/<código>`
- Para qué sirve: decir por qué ese código no lleva compra.
- Cómo se llega: «Validar» → escanea o escribe un código que no vale, o uno que ya se usó.
- Cómo funciona:
  - Un código que no vale dice «No es válido», con la razón y lo que pasa con el descuento.
  - Un código válido que ya tiene compra dice «Código válido» y «Compra registrada con esta validación».
  - En una tienda de souvenirs, si el huésped todavía no canjeó con esa validación, sale «Canjear puntos».
  - «Validar otro código» vuelve al inicio.
- Datos que muestra y de dónde vienen:
  - Válido o no, y las fechas → calculado por Guidesk, con las fechas de la estadía que escribió el anfitrión (vale hasta el día 30 después de la salida)
  - «Casa en» → calculado por Guidesk con la ubicación de la casa
  - «Aplica tu oferta en caja: …» → lo escribe el equipo Guidesk
- Solo lectura: todo. Nunca muestra el nombre del huésped («Sin el nombre del huésped»).
- Qué probar:
  - Valida el de una estadía que terminó hace más de 30 días (el código sale en la estadía, en el portal del anfitrión) → «No es válido», «Vencido» y «Venció el …: sin descuento».
  - Valida el de una estadía futura → «Código válido». Ya no existe «Vale desde el …: todavía sin descuento». Una validación vieja que decía «No válido aún» se sigue viendo así al recargarla, sin fecha.
  - Valida un código inventado → «No es válido», «No existe» y «No encontramos ese código: sin descuento».
  - Recarga una compra ya registrada → «Compra registrada con esta validación».
  - Abre una validación de hace más de 24 horas → «Pasaron más de 24 horas desde la validación: valida el código de nuevo.»
  - Valida sin internet → «Sin conexión: el código no se validó. Inténtalo de nuevo cuando tengas señal.» y «Reintentar».
- Cuidado: valida una vez por visita. La validación no se puede hacer sin internet.

![El código de una estadía que ya terminó](../img/codigo-no-valido-m.jpg)

### Canjear puntos
- URL: `/es/provider/validate/<código>/redeem`
- Para qué sirve: cambiar puntos del huésped por souvenirs.
- Cómo se llega: la compra de un código → «Canjear puntos». Solo en tiendas de souvenirs con al menos un souvenir activo, como «Artesanía El Guayabo». No en «Soda La Ceiba».
- Cómo funciona:
  - Arriba, «Tiene» y los puntos del huésped.
  - Cada souvenir tiene «−» y «+». Se lleva uno de cada uno como máximo.
  - Los que ya no alcanzan dicen «No alcanza».
  - Abajo, «Va a usar» y «Le quedan» cambian al elegir.
  - Toca «Canjear N puntos» y entrega los souvenirs.
  - Al terminar sale «Canje registrado», con cada souvenir, «Le quedan» y «Entrega los souvenirs al huésped». Si todavía se puede registrar la compra, también «¿También compró algo? Registrar una compra».
- Datos que muestra y de dónde vienen:
  - Los puntos del huésped → calculado por Guidesk con sus compras
  - Souvenirs, fotos y puntos → lo escribe el equipo Guidesk
- Solo lectura: el catálogo y los puntos de cada souvenir.
- Qué probar:
  - Toca «+» en un souvenir → «Va a usar» sube y «Le quedan» baja.
  - Toca «+» otra vez en el mismo → no pasa de 1.
  - Elige hasta que no alcance → los demás dicen «No alcanza».
  - Canjea → «Canje registrado» y «Le quedan» con la resta correcta.
  - Busca «Juego de cuencos de madera» en «Artesanía El Guayabo» → no aparece: el equipo Guidesk lo puso en pausa.
  - Vuelve a abrir el canje con la misma validación → «Canje registrado con esta validación».
  - Abre la guía del huésped → los puntos bajaron.
- Cuidado: no pide confirmación y el comercio no lo puede deshacer. Solo el equipo Guidesk puede revertirlo. No funciona sin internet. Necesitas acceso a una tienda de souvenirs.

![Canjear puntos en Artesanía El Guayabo](../img/canjear-m.jpg)

### Compras
- URL: `/es/provider/purchases`
- Para qué sirve: ver las compras y los canjes del día, y terminar lo pendiente.
- Cómo se llega: «Compras» en el menú.
- Cómo funciona:
  - Arriba eliges «Registradas» o «Canjes».
  - En «Registradas», «Falta registrar» lista los códigos validados sin compra, con «Registrar».
  - «Por enviar» muestra lo guardado en el teléfono, con «Enviar ahora».
  - «Hoy» lista cada compra con su hora, sus puntos y «Factura» si tiene foto. Una sin foto dice «Sin foto».
  - El Dueño también ve «Ayer». La Caja solo ve hoy.
  - «Corregir» abre «Corregir la compra» durante 30 minutos: cambia el monto, agrega o cambia la foto, o toca «Anular la compra». La foto no se puede quitar.
  - «Canjes» lista los canjes de hoy (y de ayer para el Dueño), con los souvenirs y los puntos.
  - Al final hay un solo enlace: «¿Una compra mal registrada? Avísale a Guidesk».
- Datos que muestra y de dónde vienen:
  - Montos y fotos → lo escribe el comercio
  - Puntos y el total de cada día → calculado por Guidesk
  - Canjes → actividad de huéspedes
- Solo lectura: las compras de más de 30 minutos y las de otros días. La comisión no se muestra aquí.
- Qué probar:
  - Busca una compra sin foto → dice «Sin foto» y no tiene «Factura».
  - Corrige el monto antes de 30 minutos → cambian el monto, los puntos y el total del día.
  - Corrige una compra sin foto y agrega la foto → deja de decir «Sin foto» y, en unos segundos, tiene «Factura».
  - Toca «Anular la compra» → pide confirmar con «Sí, anular»; queda «Anulada» y el código vuelve a «Falta registrar».
  - Espera más de 30 minutos → «Corregir» desaparece.
  - Entra como «Caja» → no ves «Ayer», y no puedes corregir la compra que registró otra persona.
  - Abre «Canjes» sin canjes → «Todavía no hay canjes.» una sola vez.
  - Toca «¿Una compra mal registrada? Avísale a Guidesk» → se abre tu programa de correo, con un asunto que nombra el comercio y el día.
- Cuidado: anular le quita los puntos al huésped. El enlace «Avísale a Guidesk» abre un correo de verdad: no lo envíes.

![Compras](../img/compras-m.jpg)

### Reservas
- URL: `/es/provider/bookings`
- Para qué sirve: ver y responder las reservas que pidieron los huéspedes por WhatsApp.
- Cómo se llega: «Reservas» en el menú. Sale si el comercio recibe reservas o si todavía tiene reservas que ver. El número es lo que falta responder.
- Cómo funciona:
  - «Por responder» muestra cada reserva nueva como tarjeta, con hace cuánto llegó y las personas. Se responde ahí mismo: «Confirmar», «Otra hora» o «No hay espacio».
  - «Próximas» son las confirmadas y las propuestas. «Pasadas sin compra» son las confirmadas de los últimos 30 días sin compra.
  - Toca una reserva para abrirla. En el teléfono se abre en otra página; desde 1024 px, a la derecha.
  - En computadora, sin reserva abierta, la derecha dice «Elige una reserva de la lista.» dentro de una tarjeta.
- Datos que muestra y de dónde vienen:
  - Fecha, hora y personas → actividad de huéspedes
  - Estado → el comercio o el huésped al responder, o calculado por Guidesk al pasar la hora
- Solo lectura: la lista. No se pueden crear reservas aquí.
- Qué probar:
  - Abre «Reservas» en «Soda La Ceiba» → salen las reservas de la soda, aunque las nuevas estén apagadas.
  - Haz una reserva desde la guía de una estadía en curso y búscala en «Por responder». Si la soda no ofrece reservar, pídele al equipo Guidesk que encienda sus reservas. Toca «Confirmar» en la tuya → sale de «Por responder» y baja el número del menú.
  - Mira una reserva propuesta en computadora (1440 px) → «Propuesta: …» se lee en una sola línea.
  - Abre la página en computadora sin elegir reserva → «Elige una reserva de la lista.» en una tarjeta.
  - Comprueba que no salga el nombre del huésped → solo fecha, hora, personas, nota y código.
- Cuidado: todos los comercios empiezan con las reservas por WhatsApp apagadas. Para recibir reservas nuevas, la cuenta del equipo Guidesk marca «Recibe reservas por WhatsApp» en la ficha del comercio y escribe el «Número de WhatsApp» del propio comercio. Pídeselo al fundador; los mensajes llegan a ese número. Responde solo las reservas que hiciste tú.

![Reservas, en computadora](../img/reservas-comercio-d.jpg)

### Detalle de una reserva
- URL: `/es/provider/bookings/<reserva>`
- Para qué sirve: responder una reserva.
- Cómo se llega: «Reservas» → toca una; o el enlace del mensaje de WhatsApp.
- Cómo funciona:
  - Arriba dice cuándo llegó, por ejemplo «Reserva nueva · Llegó por WhatsApp hoy a las …».
  - «Confirmar» acepta la reserva.
  - «Proponer otra hora» abre fecha y hora (cada 15 minutos) → «Proponer». Las fechas van desde hoy hasta el último día del código (30 días después de la salida), también antes de que llegue el huésped. El huésped la acepta o la rechaza en su guía.
  - «No hay espacio» la rechaza.
  - Desde la hora de la reserva: «Vinieron: registrar» abre la compra; «No llegaron» pide confirmar y la cierra.
- Datos que muestra y de dónde vienen:
  - Fecha, hora, personas y nota → actividad de huéspedes
  - Código y «Vale hasta …» → calculado por Guidesk
- Solo lectura: lo que pidió el huésped.
- Qué probar:
  - Toca «Confirmar» → «Confirmada» y «El huésped ve tu respuesta en su guía.»; revísalo en la guía.
  - Propón otra hora y acéptala desde la guía → queda «Confirmada» con la hora nueva.
  - Propón una hora con el comercio cerrado → «El comercio está cerrado en ese momento.»
  - Propón una hora a menos de 30 minutos → no se ofrece, o «Esa hora está muy cerca. Elige una más tarde.»
  - No respondas antes de la hora → queda «Sin confirmar».
  - Toca «No llegaron» → «¿Marcar que no llegaron? El huésped verá la reserva como pasada.»
- Cuidado: «Confirmar» y «No hay espacio» no piden confirmación y no se pueden cambiar desde el panel. No sale ningún correo. Responde solo reservas que hiciste tú desde la guía: las demás son de todos los socios.

![Una reserva](../img/reserva-comercio-m.jpg)

### Enlace de reserva (solo redirige)
- URL: `/es/provider/bookings/link/<enlace>`
- Para qué sirve: abrir una reserva desde el mensaje de WhatsApp.
- Cómo se llega: el enlace del mensaje que el huésped manda al comercio.
- Cómo funciona:
  - Muestra «Abriendo la reserva…» y abre la reserva. Si tienes varios comercios, cambia al correcto.
  - Sin sesión, pide entrar y después abre la reserva.
- Datos que muestra y de dónde vienen:
  - Nada propio → solo redirige
- Solo lectura: todo.
- Qué probar:
  - Abre el enlace con una cuenta del comercio → ves la reserva.
  - Ábrelo con la cuenta de otro comercio → «No encontramos esta reserva.»
- Cuidado: solo llegan mensajes nuevos si el comercio tiene las reservas encendidas (ver «Reservas»).

### Estado de cuenta
- URL: `/es/provider/statement`
- Para qué sirve: ver cómo va el mes y cuánto habrá que pagar.
- Cómo se llega: «Estado» en el menú. Solo «Dueño».
- Cómo funciona:
  - Arriba, «Vas a pagar por …, hasta hoy», o «Guidesk te paga por …, hasta hoy» si los canjes suman más. Debajo dice cuándo sale el total y cómo se paga.
  - «Cómo sale» suma «Ventas · N compras», la comisión con su porcentaje y, en una tienda, «Souvenirs entregados · N».
  - «Compras de …» lista las compras del mes, las más nuevas primero, con su comisión, «Sin foto» o «Factura». En el teléfono se abre con «Ver las N compras»; en computadora se ven las primeras 7.
  - «Meses anteriores» muestra los últimos tres meses con «Pagado», «Pendiente» o «Vencido». Si hay más, «Ver todos los meses».
  - Desde 1024 px, arriba a la derecha, eliges el mes y tocas «Descargar» para bajar las compras del mes en un archivo CSV.
- Datos que muestra y de dónde vienen:
  - Compras y facturas → lo escribe el comercio
  - Total, comisión y notas de ajustes → calculado por Guidesk
  - Canjes → actividad de huéspedes
- Solo lectura: todo. Nunca muestra cuánto es para Guidesk y cuánto para el anfitrión.
- Qué probar:
  - Mira «Cómo sale» → «Comisión, 12 %».
  - Registra una compra y vuelve → aumentan las ventas, la comisión y el total.
  - Busca una compra sin foto en «Compras de …» → dice «Sin foto» y no tiene «Factura».
  - Toca «Factura» → se abre la foto correcta.
  - En el teléfono, toca «Ver las N compras» → aparece la lista; «Ver menos» la cierra.
  - En computadora, toca «Descargar» → baja un archivo con las columnas Día, Hora, Código, Venta, Comisión y Con foto.
  - Elige otro mes en el selector → ves ese mes cerrado.
  - Entra como «Caja» y escribe la dirección → te lleva a «Validar».
- Cuidado: el archivo CSV trae los códigos de los huéspedes: no lo compartas.

![Estado](../img/estado-comercio-m.jpg)
![Estado, en computadora: con el mes, «Descargar» y las compras](../img/estado-comercio-d.jpg)

### Meses anteriores
- URL: `/es/provider/statement/history`
- Para qué sirve: revisar los estados de cuenta cerrados.
- Cómo se llega: «Estado» → «Ver todos los meses», o un mes de «Meses anteriores». Solo «Dueño».
- Cómo funciona:
  - Muestra hasta 24 meses, cada uno con lo pagado o por pagar y «Pagado», «Pendiente» o «Vencido».
  - Toca un mes para verlo. Dice su estado: «Por pagar · vence el …», «Vencido desde el …», «Pagado el … por …», «Guidesk te paga», «Guidesk te pagó el …» o «Nada que pagar».
- Datos que muestra y de dónde vienen:
  - Montos → calculado por Guidesk
  - Pagado, fecha y medio → lo escribe el equipo Guidesk en «Cobros»
  - «Factura simulada …» → calculado por Guidesk; no es una factura real
- Solo lectura: todo. No se paga desde aquí.
- Qué probar:
  - Abre un mes → las compras suman lo que dice «Cómo sale».
  - Busca el mes pasado de «Soda La Ceiba» → los datos de prueba lo dejan sin pagar: «Vencido» o «Pendiente», según la fecha.
  - Cuando el equipo Guidesk marca un mes como pagado en «Cobros», recarga → dice «Pagado el …» con el medio elegido. <!-- complete -->
  - Entra con un comercio nuevo → «Todavía no hay meses anteriores.»
