<!-- base: https://staging.guidesk.io -->
# Panel del comercio

Es para los restaurantes, tours y tiendas de la red. Con él revisan el código del huésped y registran la compra. Está pensado para el teléfono.

**Cómo entrar con tu demo:** «Mi cuenta» → «Tus otros accesos» → «Panel de comercio». Tu cuenta es «Dueño» de los seis comercios ficticios. Cambia de comercio con el menú de arriba.

> **Los seis comercios demo son compartidos.** Lo que registres lo ven las demás personas que tienen demo. No hagas la prueba de escribir muchos códigos inventados: con 20 en un día, el comercio queda en pausa para todos.

![Código válido](../img/codigo-valido-m.jpg)
![Registrar la compra](../img/registrar-compra-m.jpg)
![Canjear puntos](../img/canjear-m.jpg)

| Qué puede hacer | Dueño | Caja |
|---|---|---|
| Validar, registrar compras y canjear puntos | Sí | Sí |
| Responder reservas | Sí | Sí |
| Corregir o anular una compra (30 minutos) | Cualquiera | Solo las suyas |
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
- Datos que muestra y de dónde vienen:
  - Todo el texto → texto fijo
- Solo lectura: Nada.
- Qué probar:
  - Entra con un correo con acceso → ves el panel del comercio.
  - Entra con un correo sin acceso → «Tu correo no tiene acceso a un comercio» y el botón «Entrar con otro correo».
  - Busca «Entrar con passkey» → aquí no aparece.
  - Abre sin sesión un enlace del panel y entra → vuelves a esa misma página.
- Cuidado: pedir el código manda un correo.

### Bienvenida
- URL: `/es/provider/welcome`
- Para qué sirve: explica el panel la primera vez.
- Cómo se llega: aparece sola la primera vez que abres el panel. Después solo con la dirección; no está en el menú.
- Cómo funciona:
  - Lee «Tu oferta en la red» y los tres pasos de «En caja, así funciona».
  - Toca «Empezar a validar».
  - Más abajo, «Ponla en la pantalla de inicio» explica cómo hacerlo en iPhone y en Android.
- Datos que muestra y de dónde vienen:
  - Nombre del comercio y su oferta (descuento y condición) → lo escribe staff
  - Los pasos → texto fijo
- Solo lectura: todo; la oferta la cambia Guidesk.
- Qué probar:
  - Toca «Empezar a validar» → llegas a «Validar» y la bienvenida no vuelve a salir sola.
  - Compara el descuento con la oferta del comercio en el portal de staff → es el mismo.
  - Busca la comisión de Guidesk → no aparece en esta página.

### Validar
- URL: `/es/provider`
- Para qué sirve: revisar el código de beneficios de un huésped.
- Cómo se llega: pestaña «Validar».
- Cómo funciona:
  - Escanea el QR del huésped con la cámara del teléfono, no con el panel; el QR abre el panel con el resultado.
  - O escribe el «Código» y toca «Validar». Sirve completo o solo con los 8 caracteres después de la zona.
- Datos que muestra y de dónde vienen:
  - El texto → texto fijo
  - El aviso «N compras por enviar» → compras guardadas en ese teléfono
  - Los avisos «Tu comercio tiene un aviso.» o «Tu comercio está fuera de la red» → lo escribe staff
- Solo lectura: Nada.
- Qué probar:
  - Toca «Validar» con el campo vacío → «Escribe el código.»
  - Escribe el código en minúsculas, sin guiones o con espacios → lo acepta igual.
  - Escribe solo los 8 caracteres → encuentra el código de la zona del comercio.
  - Escanea el QR con la cámara → se abre el panel con el resultado.
- Cuidado: cada validación queda guardada. 5 códigos que no existen en 15 minutos bloquean tu acceso 15 minutos.

### Resultado del código
- URL: `/es/provider/validate/<código>`
- Para qué sirve: decir si el código vale y qué hacer.
- Cómo se llega: «Validar» → escribe o escanea un código.
- Cómo funciona:
  - Si dice «Código válido», aplica en caja el descuento que indica y toca «Registrar la compra».
  - En una tienda de souvenirs también puede salir «Canjear puntos».
  - «Validar otro código» vuelve al inicio.
  - Recargar la página no cuenta como otra validación.
- Datos que muestra y de dónde vienen:
  - Válido o no, y «Vale hasta» → calculado por Guidesk, con las fechas de la estadía que escribió el anfitrión
  - «Casa en …» → calculado por Guidesk con la ubicación de la casa
  - «Aplica tu oferta en caja: …» → lo escribe staff
  - «Tiene N puntos» (solo tiendas de souvenirs) → calculado por Guidesk con las compras del huésped
  - «Reserva aquí: hoy …» → actividad de huéspedes
- Solo lectura: todo. Nunca muestra el nombre del huésped («Sin el nombre del huésped»).
- Qué probar:
  - Valida el código de una estadía actual → «Código válido» con el descuento del comercio.
  - Valida el de una estadía que ya terminó → «No es válido», «Vencido».
  - Valida el de una estadía futura → «No válido aún» con la fecha desde la que vale.
  - Valida un código inventado → «No existe», «No encontramos ese código: sin descuento».
  - Vuelve a «Compras» sin registrar → el código sale en «Validados sin registrar».
- Cuidado: valida una vez por visita. La validación no se puede hacer sin internet.

### Registrar compra
- URL: `/es/provider/validate/<código>/purchase`
- Para qué sirve: guardar el monto y la factura de la compra de un huésped.
- Cómo se llega: resultado del código → «Registrar la compra»; o «Compras» → «Validados sin registrar» → «Registrar»; o una reserva → «Vinieron: registrar».
- Cómo funciona:
  - Escribe «Monto total, antes del descuento», en colones y sin decimales.
  - Mira cuánto paga el huésped con el descuento.
  - Toca «Tomar la foto» y fotografía la factura.
  - Toca «Permitir la ubicación» y acepta en el teléfono → «Ubicación lista».
  - Toca «Registrar compra». Al terminar, «Validar otro código» atiende al siguiente huésped y «Ver en Compras» abre la lista.
- Datos que muestra y de dónde vienen:
  - Monto y foto → lo escribe el comercio
  - Lo que paga el huésped y los puntos que gana → calculado por Guidesk (1 punto por cada ₡1 000)
  - La ubicación → el teléfono, solo al registrar
- Solo lectura: el código y el descuento.
- Qué probar:
  - Registra ₡18 000 con foto y ubicación → «Compra registrada» y «El huésped ganó 18 puntos».
  - Deja el monto vacío → «Escribe el monto.»
  - Escribe 0 o 5 000 001 → «Entre ₡1 y ₡5 000 000, sin decimales.»
  - Registra sin foto → «Compra registrada»: la foto del recibo es opcional.
  - Niega la ubicación → «Sin ubicación no se puede registrar» y el botón queda apagado.
  - Pon el teléfono en modo avión antes de tocar «Registrar compra» → «Guardada en el teléfono». Sin cerrar la página, vuelve a conectarte → se envía sola y la misma página cambia a «Compra registrada». Mientras tanto no sale «1 compra por enviar» ahí, salvo que haya otra esperando.
- Cuidado: suma puntos al huésped y comisión al estado de cuenta. Hay 30 minutos para corregirla o anularla. Si sales de la cuenta con compras por enviar, se pierden.

### Canjear puntos
- URL: `/es/provider/validate/<código>/redeem`
- Para qué sirve: cambiar puntos del huésped por souvenirs.
- Cómo se llega: resultado del código → «Canjear puntos». Solo en comercios de categoría Souvenirs con al menos un souvenir activo.
- Cómo funciona:
  - Marca los souvenirs que quiere el huésped (uno de cada uno, hasta 20).
  - Revisa el resumen «N souvenirs · X puntos · Quedan Y».
  - Toca «Canjear X puntos» y entrega los souvenirs.
- Datos que muestra y de dónde vienen:
  - «Puntos disponibles» → calculado por Guidesk con las compras del huésped
  - Souvenirs y sus puntos → lo escribe staff
- Solo lectura: el catálogo y los puntos de cada souvenir.
- Qué probar:
  - Marca un souvenir que cuesta más de lo que tiene → dice «No alcanza» y no se puede marcar.
  - Canjea uno → «Canje registrado» y «Le quedan N puntos», con la resta correcta.
  - Intenta otro canje con la misma validación → «Ya se canjeó con esta validación. Valida el código de nuevo para otro canje.»
  - Abre la guía del huésped → los puntos bajaron.
- Cuidado: no pide confirmación y el comercio no lo puede deshacer. Solo staff puede revertirlo. No funciona sin internet.

### Compras
- URL: `/es/provider/purchases`
- Para qué sirve: ver las compras de hoy y terminar las pendientes.
- Cómo se llega: pestaña «Compras».
- Cómo funciona:
  - «Por enviar» muestra lo guardado en el teléfono; toca «Enviar ahora».
  - «Validados sin registrar» muestra los códigos de las últimas 24 horas sin compra; toca «Registrar».
  - «Registradas hoy» muestra cada compra; «con factura» abre la foto.
  - Toca «Corregir» para cambiar el monto o la foto, o para «Anular la compra», durante 30 minutos.
- Datos que muestra y de dónde vienen:
  - Montos y fotos → lo escribe el comercio
  - Puntos y «Total de hoy» → calculado por Guidesk
- Solo lectura: las compras de más de 30 minutos y las de otros días. La comisión no se muestra.
- Qué probar:
  - Corrige el monto antes de 30 minutos → cambian el monto, los puntos y el total.
  - Anula una compra → pide confirmar; queda «Anulada» y el código vuelve a «Validados sin registrar».
  - Espera más de 30 minutos → «Corregir» desaparece.
  - Entra como «Caja» y busca la compra que registró otra persona → no la puedes corregir.
- Cuidado: anular le quita los puntos al huésped.

### Reservas
- URL: `/es/provider/bookings`
- Para qué sirve: ver las reservas que pidieron los huéspedes.
- Cómo se llega: pestaña «Reservas» (solo si el comercio recibe reservas). El número es lo que falta responder.
- Cómo funciona:
  - «Por responder» son las nuevas; «Próximas», las confirmadas y las propuestas; «Pasadas sin compra», las confirmadas de los últimos 30 días sin compra.
  - Toca una fila para abrirla. En computadora se abre a la derecha.
- Datos que muestra y de dónde vienen:
  - Fecha, hora y personas → actividad de huéspedes
  - Estado → el comercio o el huésped al responder, o calculado por Guidesk al pasar la hora
- Solo lectura: la lista. No se pueden crear reservas aquí.
- Qué probar:
  - Abre el panel de un comercio que no recibe reservas → no hay pestaña «Reservas».
  - Responde una reserva → baja el número de la pestaña.
  - Comprueba que no salga el nombre del huésped → solo fecha, hora, personas, nota y código.

### Detalle de una reserva
- URL: `/es/provider/bookings/<reserva>`
- Para qué sirve: responder una reserva.
- Cómo se llega: «Reservas» → toca una; o el enlace del mensaje de WhatsApp.
- Cómo funciona:
  - «Confirmar» acepta la reserva.
  - «Proponer otra hora» abre fecha y hora (cada 15 minutos) → «Proponer». El huésped la acepta o la rechaza en su guía.
  - «No hay espacio» la rechaza.
  - Desde la hora de la reserva: «Vinieron: registrar» abre el registro de la compra; «No llegaron» la cierra.
- Datos que muestra y de dónde vienen:
  - Fecha, hora, personas y nota → actividad de huéspedes
  - Código y «Vale hasta» → calculado por Guidesk
- Solo lectura: lo que pidió el huésped.
- Qué probar:
  - Toca «Confirmar» → «Confirmada» y «El huésped ve tu respuesta en su guía.»; revísalo en la guía.
  - Propón otra hora y acéptala desde la guía → queda «Confirmada» con la hora nueva.
  - Propón una hora con el comercio cerrado → «El comercio está cerrado en ese momento.»
  - Propón una hora a menos de 30 minutos → no se ofrece, o «Esa hora está muy cerca. Elige una más tarde.»
  - No respondas antes de la hora (reserva real, no demo) → queda «Sin confirmar».
- Cuidado: «Confirmar» y «No hay espacio» no piden confirmación y no se pueden cambiar desde el panel. No sale ningún correo. La demo trae una sola reserva por responder y vence en 2 días.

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

### Estado de cuenta
- URL: `/es/provider/statement`
- Para qué sirve: ver lo que va del mes y lo que habrá que pagar.
- Cómo se llega: pestaña «Estado». Solo «Dueño».
- Cómo funciona:
  - Arriba está el «Total a pagar del mes, hasta hoy», o «Guidesk te paga» si los canjes suman más.
  - Debajo están las compras, con enlace a cada factura, y los «Canjes».
  - «Meses anteriores» abre los meses cerrados.
- Datos que muestra y de dónde vienen:
  - Compras y facturas → lo escribe el comercio
  - Total a pagar y notas de ajustes → calculado por Guidesk
  - Canjes → actividad de huéspedes
- Solo lectura: todo. La comisión por compra no se muestra.
- Qué probar:
  - Registra una compra y vuelve → aumentan «Compras», «Ventas con Guidesk» y el total.
  - Entra como «Caja» y escribe la dirección → te lleva a «Validar».
  - Toca «Factura» → se abre la foto correcta.

### Meses anteriores
- URL: `/es/provider/statement/history`
- Para qué sirve: revisar los estados de cuenta cerrados.
- Cómo se llega: «Estado» → «Meses anteriores». Solo «Dueño».
- Cómo funciona:
  - Muestra hasta 24 meses con su estado: «Por pagar · vence el …», «Vencido desde el …», «Pagado el …» y otros.
  - Toca un mes para ver el detalle.
- Datos que muestra y de dónde vienen:
  - Montos → calculado por Guidesk
  - Pagado, fecha y medio → lo escribe staff en «Cobros»
  - «Factura simulada SIM-…» → calculado por Guidesk; no es una factura real
- Solo lectura: todo. No se paga desde aquí.
- Qué probar:
  - Con la demo, abre un mes → las compras suman lo que dice el resumen.
  - Marca el mes como pagado desde staff y recarga → dice «Pagado el …» con el medio elegido.
  - Entra con un comercio nuevo → «Todavía no hay meses anteriores.»
