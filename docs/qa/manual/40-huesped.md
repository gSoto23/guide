<!-- base: https://guia.staging.guidesk.io -->
# Guía del huésped

Es lo que ve la persona que se hospeda. No pide cuenta: se abre con un enlace. Hay dos, y entender la diferencia es lo más importante de esta parte.

- **Enlace de la propiedad.** Hay uno por casa. Lo puede ver cualquiera, por ejemplo con el QR pegado en la pared. No muestra los códigos de la puerta.
- **Enlace de estadía.** Hay uno por reserva. Muestra los códigos durante la estadía, los puntos y los pedidos de esa persona.

> **Ojo:** al abrir un enlace de estadía, la dirección cambia sola y queda igual a la de la propiedad. Para ver la guía como una persona cualquiera, abre el enlace de la propiedad en una ventana de incógnito.

![Inicio con el enlace de estadía](../img/guia-estadia-m.jpg)
![«Check-in» con el enlace de estadía](../img/llegada-checkin-m.jpg)
![«Cómo llegar»](../img/como-llegar-m.jpg)

## Qué se ve con cada enlace

«Durante» empieza a las 00:00 del día de entrada y termina 2 horas después de la hora de salida.

| Qué se ve | Enlace de propiedad | Estadía: antes de llegar | Estadía: durante | Estadía: después de la salida |
|---| --- |---| --- |---|
| Secciones, dirección, mapa, horarios, emergencias, chat | Sí | Sí | Sí | Sí |
| Tarjeta «Tu estadía» con fechas | No | Sí | Sí | No |
| Códigos de caja o portón | «El código se ve con tu enlace de estadía.» | «Disponible desde el ….» | Botón «Mostrar código» | No se ven |
| Contraseña del Wi-Fi | Solo si el anfitrión la hizo pública | Igual que los códigos, salvo que sea pública | «Mostrar código» o visible si es pública | Solo si es pública |
| Código de Beneficios | **Sí, si hay una estadía en curso hoy**; si no, «Tu código aparece durante tu estadía» | «Tu código aparece durante tu estadía» | Sí | Debería verse hasta el final del día de salida; hoy puede que no (ver «Posibles fallas») |
| Puntos y compras | «Tus puntos se ven con tu enlace de estadía» | Sí (normalmente en cero) | Sí | No |
| Pedir extras | No, solo mirar | **Sí** | Sí | No |
| Reservar en comercios | No | No (el código aún no está activo) | Sí | No |
| Avisar de una compra que falta | No | No | Sí | No |

## En computadora

Desde 1024 px de ancho la guía cambia de forma. Las pestañas pasan de abajo a una barra arriba, que siempre muestra el nombre de la casa y no cambia de lugar entre páginas. Las listas van en dos columnas y el chat se abre a un lado, sin tapar la página.

![La guía en computadora](../img/guia-estadia-d.jpg)

## Páginas de la guía

En estas direcciones, `<link>` es el código de la casa. En inglés, cambia `/es` por `/en`.

### Abrir el enlace de estadía («Abriendo tu guía…»)
- URL: `/s/<código de estadía>`
- Para qué sirve: reconoce la reserva del huésped y lo lleva a la guía con sus datos.
- Cómo se llega: con el enlace que el anfitrión copia en el portal y manda por el chat de la reserva.
- Cómo funciona:
  - Abre el enlace. Verás «Abriendo tu guía…» un momento.
  - La guía de la casa se abre sola.
  - Si no hay internet, aparece «Intentar de nuevo».
- Datos que muestra y de dónde vienen:
  - Fechas y estado de la estadía → calendario o estadía
  - Mensajes de espera y error → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Abre un enlace de una estadía actual → llegas al inicio y ves «Tu estadía» con las fechas.
  - Abre un enlace de una estadía que ya terminó → ves «Este enlace de estadía terminó. Esta es la guía pública de la casa.»
  - Cambia una letra del enlace → ves «Esta guía no está disponible».
  - Abre el mismo enlace dos veces en el mismo navegador → funciona igual las dos veces.
- Cuidado: cada enlace sirve para 10 dispositivos. Cada navegador y cada ventana de incógnito nueva cuenta como otro. Después sale «Este enlace ya se abrió en demasiados dispositivos. Pídele uno nuevo a tu anfitrión.» También hay un máximo de 20 aperturas por hora desde la misma conexión a internet.

### Inicio de la guía
- URL: `/g/<link>/es` (`/g/<link>` te lleva aquí)
- Para qué sirve: reúne lo más importante de la casa en una sola página.
- Cómo se llega: al abrir cualquiera de los dos enlaces, con la pestaña «Inicio» o tocando el nombre de la casa.
- Cómo funciona:
  - «Llegada» tiene tres filas: «Check-in», «Wi-Fi» y «Cómo llegar». Cada una abre una ventana. Toca el título «Llegada» para cerrar o abrir el bloque.
  - En «Check-in» están los horarios, la forma de entrar, la nota del anfitrión y «Ver los pasos con fotos». Durante la estadía, «Mostrar código» enseña el código de la caja o del portón.
  - En «Wi-Fi», toca el botón de copiar junto a la red o la contraseña.
  - En «Cómo llegar», copia la dirección, o toca uno de los tres botones bajo el mapa: «Google Maps», «Waze» o «Uber».
  - En el bloque verde está tu código de Beneficios, con «Mostrar el QR en caja». Debajo, «Ver comercios con descuento».
  - En «Tu guía» toca un cuadro para abrir esa sección.
- Datos que muestra y de dónde vienen:
  - Foto, nombre de la casa y zona → lo escribe el anfitrión
  - Fechas de «Tu estadía» → calendario o estadía
  - Horarios de entrada y salida → lo escribe el anfitrión (una estadía puede tener su propio horario)
  - Forma de acceso, códigos, nota y Wi-Fi → lo escribe el anfitrión
  - «Dirección» y «Para el formulario de migración» → calculado por Guidesk con la dirección que escribe el anfitrión
  - Mapa → lo escribe el anfitrión (el punto en el mapa); el dibujo es de Google
  - Código de Beneficios → calculado por Guidesk, uno por estadía
  - Puntos → actividad del huésped (sus compras en comercios)
  - Cuadros de «Tu guía» y «Servicios extra» → lo escribe el anfitrión
- Solo lectura: todo. El huésped solo copia, revela y navega.
- Qué probar:
  - Con el enlace de la propiedad, busca el código de la caja → dice «El código se ve con tu enlace de estadía.»
  - Abre y cierra cada fila de «Llegada» con la ✕ → vuelves al mismo lugar del inicio.
  - Cierra el bloque «Llegada» y recarga → vuelve a salir abierto.
  - Con una estadía actual, toca «Check-in» y «Mostrar código» → sale el código, con «Copiar» y «Tu anfitrión puede ver cuándo se vio el código.»
  - Con una estadía futura → dice «Disponible desde el ….» y no hay botón.
  - Toca «Google Maps» o «Waze» → se abre en el punto de la casa.
  - Copia la dirección y pégala en otro lugar → sale el mismo texto.
  - Compara el código del bloque verde con el de «Beneficios» → es el mismo.
- Cuidado:
  - Cada «Mostrar código» queda en el historial que ve el anfitrión. Máximo 30 por hora por dispositivo.
  - «Uber» abre Uber de verdad. No confirmes un viaje. Solo aparece si la casa tiene punto en el mapa. Sin punto, «Google Maps» y «Waze» siguen ahí y buscan la dirección escrita.

### Llegada
- URL: `/g/<link>/es/arrival`
- Para qué sirve: reúne en una sola página «Check-in», «Wi-Fi» y «Cómo llegar».
- Cómo se llega: escribiendo la dirección. Es el respaldo de las ventanas del inicio si el navegador no puede abrirlas.
- Cómo funciona:
  - Es lo mismo que las tres ventanas, una debajo de otra.
- Datos que muestra y de dónde vienen:
  - Horarios, acceso, Wi-Fi y dirección → lo escribe el anfitrión
- Solo lectura: todo.
- Qué probar:
  - Compárala con las ventanas del inicio → dicen lo mismo.

### Confirma tu reserva
- URL: Sin dirección propia: es una ventana sobre la página.
- Para qué sirve: pide un código extra antes de mostrar los códigos de acceso, si el anfitrión lo activó.
- Cómo se llega: al tocar «Mostrar código», o al pedir un extra, en una casa con el código de confirmación activado.
- Cómo funciona:
  - Escribe los 6 caracteres en «Código de confirmación». Da igual mayúsculas o espacios.
  - Toca «Confirmar» o «Cancelar».
- Datos que muestra y de dónde vienen:
  - Código correcto → calculado por Guidesk para cada estadía; el anfitrión lo ve junto al enlace de estadía
  - Intentos que quedan → calculado por Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Escribe el código correcto → se muestra el código de acceso y no lo vuelve a pedir en ese dispositivo.
  - Escribe uno incorrecto → «Ese código no es correcto. Te quedan … intentos.»
- Cuidado: 5 errores en 15 minutos bloquean 15 minutos o más, y **mandan un correo a los dueños y administradores** de la casa.

### Sección de la guía (Wi-Fi, Normas de la casa, Salida y otras)
- URL: `/g/<link>/es/<id de la sección>`
- Para qué sirve: muestra todo lo que el anfitrión escribió sobre un tema.
- Cómo se llega: Inicio › «Tu guía» › un cuadro. También desde los enlaces «De la guía:» del chat.
- Cómo funciona:
  - Lee los textos, los pasos numerados y mira las fotos o videos.
  - Toca «Abrir» en un PDF.
  - En Wi-Fi, toca «Copiar contraseña» si es pública.
  - Toca «¿Te queda una duda? Pregúntale al asistente ›» para abrir el chat.
- Datos que muestra y de dónde vienen:
  - Textos, pasos, fotos, videos, PDF y recomendaciones → lo escribe el anfitrión (siempre la versión publicada)
  - Título de la sección → texto fijo, o el título que puso el anfitrión
  - «Todavía no está traducido.» → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Abre cada cuadro → el contenido coincide con lo publicado en el portal.
  - Cambia a «English» → ves la misma sección en inglés, o el aviso de que falta la traducción.
  - Cambia algo en el portal **sin publicar** → la guía no cambia. Publica y espera 1 o 2 minutos → sí cambia.
  - Abre un PDF → se ve completo.

### Emergencias
- URL: `/g/<link>/es/emergency`
- Para qué sirve: da los teléfonos y la dirección que se necesitan en una emergencia.
- Cómo se llega: con el botón «Emergencia» arriba a la derecha, en casi todas las páginas.
- Cómo funciona:
  - Toca «Llamar al 911» para llamar.
  - En «Dirección de la casa», toca el botón de copiar o «Abrir en el mapa».
  - En «Centro de salud más cercano» toca «Cómo llegar» o «Llamar».
  - En «Tu anfitrión» toca «Llamar a tu anfitrión» o «Escribir por WhatsApp».
- Datos que muestra y de dónde vienen:
  - Número de emergencias → texto fijo según el país de la casa (Costa Rica: 911)
  - Dirección, centro de salud, teléfonos e indicaciones → lo escribe el anfitrión
  - Distancia «en línea recta» → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Abre la página con el enlace de la propiedad → se ve completa, no pide nada.
  - Compara la dirección con la del inicio → es la misma.
  - Toca «Cómo llegar» del centro de salud → el mapa abre en ese lugar.
- Cuidado: **no llames al 911 para probar**. Si tocas el botón, cancela antes de marcar. «Llamar a tu anfitrión» y «Escribir por WhatsApp» usan números reales en casas reales.

![Servicios extra](../img/extras-huesped-m.jpg)
![Pedir un extra](../img/pedir-extra-m.jpg)
![Emergencias](../img/emergencias-m.jpg)

### Servicios extra (lista)
- URL: `/g/<link>/es/extras`
- Para qué sirve: muestra los servicios que el anfitrión ofrece, con precio.
- Cómo se llega: pestaña «Extras» o la fila «Servicios extra» del inicio. Si la casa no tiene extras visibles, la pestaña no aparece.
- Cómo funciona:
  - Toca una tarjeta para ver el detalle.
  - Toca «Pedir» para ir directo al formulario.
  - Con el enlace de estadía, «Mis pedidos y reservas» está al final. Si algo espera respuesta, arriba sale «1 pedido pendiente ›», que te lleva ahí.
- Datos que muestra y de dónde vienen:
  - Foto, nombre, precio y descripción → lo escribe el anfitrión
  - «El pago se coordina directo con tu anfitrión. Guidesk no cobra los extras.» → texto fijo
  - Pedidos y su estado → actividad del huésped y respuesta del anfitrión
- Solo lectura: los servicios y los precios.
- Qué probar:
  - Con el enlace de la propiedad → ves los servicios, sin botón «Pedir», y «Podrás pedirlos durante tu estadía.»
  - Con una estadía actual o futura → aparece «Pedir».
  - Con la estadía actual de Casa Demo Completa → arriba dice «1 pedido pendiente». Tócalo → baja a «Mis pedidos y reservas».
  - Oculta un extra en el portal → desaparece de la lista en 1 o 2 minutos.

### Un servicio extra y su formulario
- URL: `/g/<link>/es/extras/<id del extra>`
- Para qué sirve: explica un servicio y permite pedirlo.
- Cómo se llega: Extras › una tarjeta.
- Cómo funciona:
  - Lee «Descripción» y «Cómo funciona».
  - Toca «Pedir».
  - Llena «Fecha», «Hora» y «Cantidad» si aparecen, y «Nota para tu anfitrión (opcional)».
  - Toca «Pedir por WhatsApp» o «Pedir por correo».
  - El pedido queda guardado primero; luego se abre WhatsApp o el correo con el mensaje listo. Tú decides si lo envías.
- Datos que muestra y de dónde vienen:
  - Descripción, precio y reglas (anticipación, horario, máximo) → lo escribe el anfitrión
  - Texto del mensaje → calculado por Guidesk con lo que llenaste
- Solo lectura: precio y reglas.
- Qué probar:
  - Pide un extra con fecha válida → dice «Listo: tu pedido quedó Pendiente…» y aparece en «Mis pedidos y reservas».
  - Pide un extra que el anfitrión marcó como aprobado de antemano → queda «Aprobado».
  - Elige una fecha fuera de la estadía o sin la anticipación pedida → sale un aviso y no se guarda.
  - Envía dos veces lo mismo en menos de un minuto → «Ya enviaste esta misma solicitud hace un momento.»
  - Abre la página con el enlace de la propiedad → dice que abras la guía desde tu enlace de estadía.
- Cuidado:
  - **Al guardar el pedido se manda un correo y un aviso push al anfitrión, aunque no envíes el WhatsApp.**
  - Las casas demo usan un WhatsApp que no existe (+506 0000 0000). El mensaje no le llega a nadie.
  - Máximo 10 pedidos en espera y 20 pedidos en 24 horas por estadía.

### Mis pedidos y reservas
- URL: Es una lista dentro de `/g/<link>/es/extras`. Si la casa no tiene extras, las reservas están en Beneficios como «Mis reservas».
- Para qué sirve: muestra el estado de lo que el huésped pidió o reservó.
- Cómo se llega: pestaña «Extras», con el enlace de estadía y al menos un pedido o reserva.
- Cómo funciona:
  - Mira el estado de cada tarjeta.
  - Toca «Cancelar solicitud» en un extra que aún espera respuesta.
  - Toca «Abrir WhatsApp de nuevo» o «Abrir el correo de nuevo» si no enviaste el mensaje.
  - En una reserva con otra hora propuesta, toca «Aceptar …» o «No me sirve».
  - Toca «Cancelar reserva» y confirma con «Sí, cancelar».
- Datos que muestra y de dónde vienen:
  - Pedidos y reservas → actividad del huésped
  - Estado de un extra (Pendiente, Aprobado, Rechazado, Cancelado, Cancelado por tu anfitrión, Venció sin respuesta) → respuesta del anfitrión o calculado por Guidesk
  - Estado de una reserva (Pendiente, Propuesta, Confirmada, No hay espacio, Sin confirmar, Cancelada, Pasada, Fuiste) → red de comercios
- Solo lectura: un pedido ya respondido.
- Qué probar:
  - Aprueba un pedido en el portal y vuelve a abrir la página → dice «Aprobado».
  - Cancela un pedido en espera → dice «Cancelado» y ya no tiene botón.
  - En Casa Brisa o Loft Escazú, busca la reserva con otra hora propuesta y toca «Aceptar …» → queda «Confirmada». Hazlo en los 2 días después de crear la demo.
  - Abre la misma página con el enlace de la propiedad en incógnito → la lista no aparece.
- Cuidado: el huésped no recibe avisos cuando le responden. Tiene que volver a abrir la página. Un extra sin respuesta vence solo: a las 48 horas si no tiene fecha, o al acabarse el tiempo de anticipación.

![Beneficios: código y comercios](../img/benefits-m.jpg)
![Un comercio](../img/comercio-huesped-m.jpg)
![Mis puntos](../img/puntos-m.jpg)

![Un comercio: el mapa y los botones](../img/comercio-mapa-m.jpg)
![Canjear puntos](../img/canjear-huesped-m.jpg)

### Beneficios
- URL: `/g/<link>/es/benefits`. Opcional: `?r=10|25|50|100|country` (distancia) y `?c=food|tours|souvenirs` (categoría).
- Para qué sirve: muestra el código de descuento y los comercios cercanos que lo aceptan.
- Cómo se llega: pestaña «Beneficios» o «Ver comercios con descuento» en el inicio.
- Cómo funciona:
  - Toca «Mostrar el QR en caja» para ver el QR.
  - Mueve la barra de distancia: «10 km», «25 km», «50 km», «100 km» o «Todo el país». La lista cambia sin recargar la página.
  - Elige «Todos», «Comida», «Tours» o «Souvenirs».
  - Toca una tarjeta para ver el comercio.
  - Toca «Ver los … de … ›» si hay más de 6.
  - Abre «Cómo funciona» para leer los pasos.
- Datos que muestra y de dónde vienen:
  - Código y «Válido hasta el …» → calculado por Guidesk con las fechas de la estadía
  - Comercios, fotos y descuentos → red de comercios
  - Distancia y cantidad de comercios → calculado por Guidesk, en línea recta desde la casa
  - Puntos → actividad del huésped
- Solo lectura: el código, los descuentos y la lista.
- Qué probar:
  - Abre la página sin tocar nada → dice «Hasta 10 km» y cuántos comercios hay.
  - Cambia a «Todo el país» → aparecen más comercios, o los mismos, nunca menos.
  - Mueve la barra → la página no salta arriba y el número de comercios cambia.
  - Mira una categoría → el más cercano va primero.
  - Entra a un comercio y vuelve → sigue la distancia que elegiste.
  - Abre una casa sin punto en el mapa → no existe la pestaña «Beneficios» y la dirección te lleva al inicio.

### Tu código (QR)
- URL: `/g/<link>/es/benefits/code`, o `/g/<link>/es/benefits/<id del comercio>/code`. Normalmente se abre como ventana, sin cambiar de página.
- Para qué sirve: enseña el código en grande para mostrarlo en caja.
- Cómo se llega: Beneficios › «Mostrar el QR en caja», o comercio › «Mostrar mi código».
- Cómo funciona:
  - Muestra el QR o dicta el código antes de pagar.
  - El comercio lo escanea y ve si es válido.
- Datos que muestra y de dónde vienen:
  - Código y QR → calculado por Guidesk, uno por estadía, igual para todos los comercios
  - Fecha de validez → calendario o estadía
- Solo lectura: todo.
- Qué probar:
  - Escanea el QR con la cámara de otro teléfono → abre la página de validación del portal para ese código.
  - Compara el código en dos comercios → es el mismo.
  - Abre una estadía futura → dice «Tu código aparece durante tu estadía».
  - Ábrelo con internet, apaga los datos y vuelve a abrirlo con el enlace de estadía → el código sigue ahí.

### Página de un comercio
- URL: `/g/<link>/es/benefits/<id del comercio>`
- Para qué sirve: da el descuento, el horario y la ubicación de un comercio.
- Cómo se llega: Beneficios › una tarjeta.
- Cómo funciona:
  - Lee «Tu descuento» y su condición.
  - Toca «Mostrar mi código».
  - Toca «Reservar por WhatsApp» si el comercio acepta reservas.
  - En «Dirección», toca «Google Maps», «Waze» o «Uber», debajo del mapa.
  - Toca «Instagram» o «TikTok», si el comercio los tiene.
  - En una tienda de souvenirs, mira los productos y cuántos puntos te faltan.
- Datos que muestra y de dónde vienen:
  - Fotos, descuento, horario, dirección y redes → red de comercios
  - «Abierto ahora» / «Cerrado ahora» → calculado por Guidesk con el horario
  - Souvenirs y sus puntos → red de comercios
  - «Te faltan …» → calculado por Guidesk con los puntos del huésped
- Solo lectura: todo.
- Qué probar:
  - Compara «Abierto ahora» con el horario de hoy → coinciden. Si está cerrado, dice cuándo abre.
  - Abre una tienda de souvenirs → dice «Aquí canjeas tus puntos» y no muestra un descuento.
  - Toca «Google Maps» y «Waze» → abren en el comercio.
- Cuidado: «Uber» abre Uber de verdad. No confirmes un viaje. Si el comercio no tiene punto en el mapa, «Uber» no sale; si tampoco tiene dirección, no sale ninguno.

### Reservar en un comercio
- URL: Se abre como ventana; también existe `/g/<link>/es/benefits/<id del comercio>/book`
- Para qué sirve: pide una reserva y deja listo el mensaje de WhatsApp para el comercio.
- Cómo se llega: página del comercio › «Reservar por WhatsApp», durante la estadía y con el enlace de estadía.
- Cómo funciona:
  - Elige «Fecha», y «Hora» y «Personas» si el comercio las pide.
  - Escribe una «Nota para el comercio (opcional)».
  - Toca «Abrir WhatsApp». La reserva se guarda y se abre el mensaje listo.
- Datos que muestra y de dónde vienen:
  - Días y horas posibles → red de comercios y fechas del código
  - Mensaje (fecha, hora, personas, nota, código y enlace para responder) → calculado por Guidesk
- Solo lectura: el código y el texto del enlace para responder.
- Qué probar:
  - Abre un comercio demo → el botón está apagado y dice «Demo: las reservas por WhatsApp están desactivadas para este comercio.»
  - Entra con el enlace de la propiedad → dice que las reservas se hacen desde el enlace de tu estadía.
- Cuidado: con la demo no se pueden crear reservas. Para ver cómo quedan, usa las que ya trae, en las estadías en curso de Casa Brisa y Loft Escazú. No reserves en comercios reales: **el mensaje le llega a una persona de verdad**.

### Mis puntos
- URL: `/g/<link>/es/benefits/points`
- Para qué sirve: muestra los puntos ganados y gastados.
- Cómo se llega: Beneficios › «Ver mis puntos», con el enlace de estadía.
- Cómo funciona:
  - Mira el total y la lista de movimientos.
  - Toca «¿Falta una compra? Avísanos y la revisamos» si falta una.
  - Toca «Canjear puntos» para ver qué puedes obtener.
- Datos que muestra y de dónde vienen:
  - Total → calculado por Guidesk: 1 punto por cada ₡1.000 de cada compra
  - Compras → red de comercios (las registra el comercio)
  - Canjes y correcciones → red de comercios o Guidesk
- Solo lectura: los puntos y los movimientos.
- Qué probar:
  - Registra en el comercio una compra de ₡12.900 → suma 12 puntos, no 13.
  - Abre la página con el enlace de la propiedad → dice «Tus puntos se ven con tu enlace de estadía».
  - Abre una estadía sin compras → dice «Todavía no hay compras registradas.»

### ¿Falta una compra?
- URL: Es un formulario dentro de `/g/<link>/es/benefits/points`
- Para qué sirve: avisa a Guidesk que un comercio no registró una compra.
- Cómo se llega: Mis puntos › «¿Falta una compra? Avísanos y la revisamos», durante la estadía.
- Cómo funciona:
  - Elige el «Comercio» y la «Fecha de la compra».
  - Escribe el «Monto aproximado (₡)» y una «Nota (opcional)».
  - Toca «Enviar».
- Datos que muestra y de dónde vienen:
  - Lista de comercios → red de comercios (los 100 más cercanos)
- Solo lectura: Nada.
- Qué probar:
  - Envía un aviso completo → «Lo revisamos. Gracias por avisar.»
  - Revisa el total de puntos → no cambia hasta que Guidesk revise.
  - Envía un sexto aviso el mismo día → «Ya enviaste varios avisos hoy. Inténtalo mañana.»
- Cuidado: el aviso llega a la revisión del equipo de Guidesk en el panel de administración. Pon «PRUEBA» en la nota. Máximo 5 por día y 20 en total por estadía.

### Canjear puntos
- URL: `/g/<link>/es/benefits/redeem`
- Para qué sirve: muestra dónde y por qué productos se cambian los puntos.
- Cómo se llega: Mis puntos › «Canjear puntos».
- Cómo funciona:
  - Mira «Dónde canjear»: hasta 6 tiendas de souvenirs, la más cercana primero. «Cómo llegar» abre la página de la tienda en su dirección, con los botones de mapa.
  - Mira el «Catálogo» y cuántos puntos pide cada producto.
  - Ve a la tienda y muestra tu código. **El canje lo hace la tienda, no la guía.**
- Datos que muestra y de dónde vienen:
  - Tiendas, productos y puntos → red de comercios
  - «Te faltan …» → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Compara un producto más caro que tu total → dice cuántos puntos te faltan.
  - Haz un canje desde el panel de la tienda → en «Mis puntos» sale un «Canje» que resta.

### Chat («Asistente»)
- URL: Sin dirección propia: es una ventana sobre la página.
- Para qué sirve: responde preguntas con la información que publicó el anfitrión.
- Cómo se llega: pestaña «Chat», o «¿Te queda una duda? Pregúntale al asistente ›» en una sección.
- Cómo funciona:
  - Toca una pregunta sugerida o escribe en «Escribe tu pregunta».
  - Toca «Enviar».
  - Toca un enlace en «De la guía:» para ver de dónde salió la respuesta.
  - Si el asistente no sabe, te dice que le escribas al anfitrión. Con el enlace de estadía sale además un botón para hacerlo.
- Datos que muestra y de dónde vienen:
  - Respuestas → calculado por Guidesk (IA) con lo que escribe el anfitrión
  - Preguntas sugeridas → calculado por Guidesk según las secciones que existen
  - Botón «Abrir Airbnb», «Escribir por WhatsApp» y similares → calendario o estadía (canal de la reserva)
- Solo lectura: lo ya enviado.
- Qué probar:
  - Pregunta algo que está en la guía («¿A qué hora es la salida?») → responde bien y enlaza la sección.
  - Pregunta el código de la puerta → **no lo dice**; explica en qué sección verlo.
  - Pregunta algo que no está en la guía → no inventa; te manda con el anfitrión.
  - Escribe «Hay un incendio» en una casa demo → sale la tarjeta «Emergencia» con el número para llamar.
  - Pregunta en inglés → responde en inglés.
- Cuidado:
  - **Cada respuesta cuesta IA y gasta las respuestas del mes del plan**, también en casas demo. Haz pocas preguntas.
  - Una pregunta sin respuesta, una queja o una emergencia **mandan un correo y un push al anfitrión**. El correo incluye tu mensaje.
  - Máximo 25 mensajes en 10 minutos por dispositivo.

### Cambiar el idioma
- URL: Es un menú: cambia «/es» por «/en» en la dirección.
- Para qué sirve: muestra la guía en español o en inglés.
- Cómo se llega: botón con un globo, arriba. Dice «ES» o «EN» en el teléfono, y «Español» o «English» en una pantalla ancha. Solo aparece si la casa publicó más de un idioma.
- Cómo funciona:
  - Toca el idioma actual y elige «Español» o «English».
  - Te quedas en la misma página.
- Datos que muestra y de dónde vienen:
  - Idiomas disponibles → lo escribe el anfitrión (los que publicó)
- Solo lectura: Nada.
- Qué probar:
  - Estando en una sección, cambia a «English» → ves la misma sección en inglés.
  - Cierra y abre `/g/<link>` → abre en el último idioma que elegiste.
  - Cambia `/es` por `/en` en una casa solo en español → vuelve a español.

### Instalar la guía
- URL: es una tarjeta al final del inicio.
- Para qué sirve: pone un ícono en la pantalla del teléfono.
- Cómo se llega: Inicio › «Instala la guía en tu teléfono».
- Cómo funciona:
  - En Android con Chrome, toca «Instalar».
  - En iPhone con Safari, sigue «En Safari, toca Compartir y luego «Agregar a inicio».»
- Datos que muestra y de dónde vienen:
  - Instrucciones → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Instala y abre el ícono → debería abrir la guía de la casa. Puede que abra la página general: está en «Posibles fallas».
  - Abre la guía ya instalada → la tarjeta no aparece.

### Sin conexión
- URL: `/offline`, pero normalmente aparece en la página que intentas abrir.
- Para qué sirve: deja leer las páginas ya visitadas aunque no haya internet.
- Cómo se llega: abre la guía con internet, apaga los datos y el Wi-Fi, y vuelve a entrar.
- Cómo funciona:
  - Las páginas ya abiertas muestran «Sin conexión. Copia guardada de las ….»
  - Las que no abriste muestran «Esta página no está guardada para usarla sin conexión.»
- Datos que muestra y de dónde vienen:
  - Páginas guardadas → lo último que se abrió en ese dispositivo
- Solo lectura: todo. Sin internet no se puede pedir, reservar, cancelar ni chatear.
- Qué probar:
  - Abre el inicio y dos secciones, ponte en modo avión y vuelve a abrirlas → se leen, con el aviso de copia guardada.
  - Toca una sección que no habías abierto → sale el aviso de que no está guardada.
  - Busca el código de la puerta sin conexión → «Conéctate a internet para ver el código.» Es correcto: nunca se guarda.

### Esta guía no está disponible
- URL: cualquier dirección que no exista, o `/g/<link>` de una guía sin publicar.
- Para qué sirve: avisa que la guía no existe o no está activa, sin revelar nada de la casa.
- Cómo se llega: con un enlace mal copiado, reemplazado, o de una casa inactiva o sin publicar.
- Cómo funciona:
  - Lee el mensaje. No hay nada que tocar.
- Datos que muestra y de dónde vienen:
  - Mensaje → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Cambia una letra de `/g/<link>` → sale esta página.
  - Reemplaza el enlace de la propiedad en el portal y abre el viejo → sale esta página en 1 o 2 minutos.
  - Revisa el texto → no aparece el nombre de la casa.

### Un momento
- URL: la misma que estabas abriendo.
- Para qué sirve: avisa que hay demasiadas visitas seguidas o un fallo temporal.
- Cómo se llega: no se busca; aparece sola.
- Cómo funciona:
  - Espera un minuto y vuelve a cargar.
- Datos que muestra y de dónde vienen:
  - «Inténtalo de nuevo en un momento.» → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Si la ves sin haber recargado muchas veces → repórtala con la hora exacta.

### Guías para huéspedes (página general)
- URL: `/`
- Para qué sirve: explica que las guías se abren con el enlace del anfitrión.
- Cómo se llega: escribiendo la dirección sin código de casa.
- Cómo funciona:
  - Solo muestra «Las guías se abren desde el enlace que te envió tu anfitrión.»
- Datos que muestra y de dónde vienen:
  - Mensaje → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Ábrela → no muestra ninguna lista de casas.

### Explorar (dirección vieja)
- URL: `/g/<link>/es/explore`
- Para qué sirve: lleva los enlaces viejos a Beneficios. Ya no hay una página de mapa aparte.
- Cómo se llega: solo con un enlace viejo.
- Cómo funciona:
  - Te lleva sola a Beneficios.
- Datos que muestra y de dónde vienen:
  - Ninguno propio
- Solo lectura: todo.
- Qué probar:
  - Ábrela en una casa con Beneficios → llegas a Beneficios.
  - Ábrela en una casa sin Beneficios → llegas al inicio.
