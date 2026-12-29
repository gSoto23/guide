<!-- base: https://guia.staging.guidesk.io -->
# Guía del huésped

Es lo que ve la persona que se hospeda. No pide cuenta: se abre con un enlace. Lo más importante de esta parte es entender qué enlace abre qué.

- **Enlace de la casa, solo.** Hay uno por casa y es el mismo para todas las reservas. El anfitrión lo copia en Compartir › «Enlace de la casa». Solo muestra el nombre, la foto, la zona y Emergencias.
- **Enlace de la casa con el código de reserva de Airbnb.** Es el enlace de la casa con `?r=` y el código de la reserva al final. Lo lleva el mensaje automático que el anfitrión programa en Airbnb. Abre la guía completa de esa reserva.
- **Enlace de estadía.** Hay uno por reserva. El anfitrión lo copia en Compartir › «Reservas». Sirve para Booking.com, Vrbo y las reservas directas. Abre la guía completa de esa reserva.
- **QR del televisor.** Abre la guía completa de la reserva que está en la casa en ese momento.

Una vez que un teléfono abrió la guía de una reserva, la guarda hasta 30 días después de la salida. En ese teléfono, el enlace de la casa solo ya muestra la guía completa durante la estadía, y después de la salida solo Beneficios.

> **Ojo:** al abrir un enlace de estadía, la dirección cambia sola y queda igual a la del enlace de la casa. Para ver la casa como una persona cualquiera, abre el enlace de la casa en una ventana de incógnito.

Las fotos de este capítulo son de la guía de ejemplo, «Casa de ejemplo». La guía de una estadía de «Casas de prueba» se ve igual, con sus propios datos.

![Inicio de la guía de ejemplo](../img/guia-estadia-m.jpg)
![«Check-in»](../img/llegada-checkin-m.jpg)
![«Cómo llegar»](../img/como-llegar-m.jpg)

## Qué se ve con cada enlace

«Durante» empieza a las 00:00 del día de entrada y termina 2 horas después de la hora de salida. «Después de la salida» va desde ahí hasta el final del día 30 después de la salida, en la hora de la casa. Pasado ese día, el enlace de la estadía muestra la casa sola con «Esta estadía ya terminó. La guía completa se abre solo durante la estadía.»

El código de Beneficios vale desde que la reserva está en Guidesk hasta el final del día 30 después de la salida. No hay que hacer nada para que dure.

| Qué se ve | Enlace de la casa, solo | Estadía: antes de llegar | Estadía: durante | Estadía: después de la salida (hasta el día 30) |
|---| --- |---| --- |---|
| Nombre, foto, zona, idioma y Emergencias | Sí | Sí | Sí | Sí |
| «Llegada», bloques de la guía y chat | No. Dice «Abre el enlace que te envió tu anfitrión» | Sí | Sí | No. Solo quedan Beneficios y Emergencias, con «Tu estadía ya terminó. Tus descuentos siguen activos hasta el ….» |
| Fechas de la estadía en «Check-in» | No | Sí | Sí | No |
| Códigos de caja o portón | No | «Disponible desde el ….» | Botón «Mostrar código» | No |
| Contraseña del Wi-Fi | No | Igual que los códigos, salvo que sea pública | «Mostrar código», o visible si es pública | No |
| Código de Beneficios | No | **Sí**, ya activo | Sí | Sí |
| Puntos y compras | No | Sí (normalmente en cero) | Sí | Sí |
| Pedir extras | No | **Sí** | Sí | No |
| Reservar en comercios | No | **Sí** | Sí | Sí |
| Avisar de una compra que falta | No | **Sí** | Sí | Sí |

## En computadora

Desde 1024 px de ancho la guía cambia de forma. Las pestañas pasan de abajo a una barra arriba, que siempre muestra el nombre de la casa y no cambia de lugar entre páginas. Las listas van en dos columnas y el chat se abre a un lado, sin tapar la página.

![La guía de ejemplo en computadora](../img/guia-estadia-d.jpg)

## Páginas de la guía

En estas direcciones, `<link>` es el código de la casa. En inglés, cambia `/es` por `/en`.

### La casa sola («Abre el enlace que te envió tu anfitrión»)
- URL: `/g/<link>/es`, abierta sin una estadía en ese navegador.
- Para qué sirve: muestra solo lo básico de la casa a quien no tiene una reserva en curso. Así nadie ve la guía ni los códigos sin una reserva.
- Cómo se llega: con el enlace de la casa, en un navegador que nunca abrió una reserva de esa casa, o cuya estadía terminó hace más de 30 días.
- Cómo funciona:
  - Arriba están la foto, el nombre de la casa y la zona.
  - Debajo dice «Abre el enlace que te envió tu anfitrión» y «Tu guía se abre desde el mensaje de tu reserva. Mientras tanto, aquí tienes Emergencias.»
  - La fila «Emergencias» abre la página de emergencias.
  - El menú de idioma funciona igual que en la guía completa.
  - No hay «Llegada», cuadros de la guía, Beneficios, extras ni chat. Cualquier otra página de la guía te devuelve aquí.
- Datos que muestra y de dónde vienen:
  - Foto, nombre e idiomas → lo escribe el anfitrión
  - Zona → calculado por Guidesk con la dirección de la casa
  - Aviso de estadía terminada o de enlace apagado → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Abre el enlace de la casa en una ventana de incógnito → ves solo la casa y Emergencias.
  - En esa ventana, agrega `/extras`, `/benefits` o `/arrival` al final de la dirección → vuelves a la casa sola.
  - Abre la guía con un enlace de estadía actual y luego, en el mismo navegador, el enlace de la casa → ves la guía completa.
  - En otro navegador, abre el enlace de una estadía que terminó hace más de 30 días → ves la casa sola con «Esta estadía ya terminó. La guía completa se abre solo durante la estadía.»
  - En el portal, revoca el enlace de una estadía que abriste en ese navegador y recarga → ves la casa sola con «Este enlace ya no está activo. Pídele uno nuevo a tu anfitrión.»
- Cuidado: revocar o cambiar un enlace de estadía corta la guía en todos los teléfonos que lo abrieron. Hazlo solo con estadías de las casas de prueba.

![La casa sola, con el enlace de Casa Prueba Completa](../img/casa-sola-m.jpg)

### Abrir con el código de reserva de Airbnb
- URL: `/g/<link>?r=<código de reserva>`
- Para qué sirve: abre la guía de una reserva de Airbnb sin que el huésped escriba nada. Airbnb pone el código de cada reserva al final del enlace del mensaje automático.
- Cómo se llega: con el enlace del mensaje automático de Airbnb. Para probar, arma el enlace a mano: el enlace de la casa, `?r=` y el «Código de reserva» de una estadía de Airbnb. Ese código sale en el portal al abrir la estadía desde el calendario.
- Cómo funciona:
  - Verás «Abriendo tu guía…» un momento. El código desaparece de la dirección enseguida.
  - Si el código es de una reserva de esa casa que no ha terminado, se abre su guía, igual que con su enlace de estadía. Si la estadía terminó hace 30 días o menos, se abre solo Beneficios (ver «Después de la salida: solo Beneficios»).
  - Si el código tiene la forma de un código de Airbnb pero el calendario todavía no tiene esa reserva, dice «Estamos buscando tu reserva…». Guidesk le pide a Airbnb el calendario de la casa y vuelve a buscar después de 30 segundos, 1, 2 y 4 minutos.
  - Si no la encuentra, dice «Todavía no encontramos tu reserva. Vuelve a abrir el enlace más tarde o pídele a tu anfitrión tu enlace personal.» y debajo muestra la casa sola.
  - Si lo que va después de `?r=` no es un código de Airbnb, muestra la casa sola.
  - Si el navegador ya tenía la guía de otra reserva, el código nuevo gana: se abre la guía de la reserva nueva. Si el código no se encuentra, el navegador se queda con la guía que ya tenía.
- Datos que muestra y de dónde vienen:
  - Reserva y sus fechas → calendario o estadía (el código de reserva viene en el calendario de Airbnb)
  - Mensajes de espera → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Arma el enlace con el código de una estadía de Airbnb de Casa Prueba Completa que no haya terminado → se abre su guía con las fechas en «Check-in», y la dirección ya no tiene `?r=`.
  - Escribe el mismo código en minúsculas → funciona igual.
  - Cambia una de las últimas letras del código → «Estamos buscando tu reserva…» y, unos 8 minutos después, «Todavía no encontramos tu reserva…».
  - Escribe `?r=hola` → ves la casa sola enseguida.
  - Usa el código de una estadía de otra casa → pasa lo mismo que con un código cambiado.
  - Con la guía de una estadía ya abierta, abre el enlace con el código de otra estadía de Airbnb de la misma casa → ves la guía de la otra estadía.
- Cuidado:
  - Cada navegador que abre la guía así cuenta en el límite de 30 dispositivos de esa estadía.
  - Una búsqueda que espera le pide el calendario a Airbnb. Guidesk lo pide como mucho 6 veces al día por casa, y no más de una vez cada 5 minutos.
  - Hay un máximo de 60 búsquedas por hora desde la misma conexión a internet.
  - Las estadías de Booking.com, Vrbo y las directas no traen código en el calendario: solo abren con su enlace de estadía.

![Con un código de Airbnb que Guidesk aún no conoce](../img/reserva-buscando-m.jpg)

### Abrir el enlace de estadía («Abriendo tu guía…»)
- URL: `/s/<código de estadía>`
- Para qué sirve: reconoce la reserva del huésped y lo lleva a la guía con sus datos.
- Cómo se llega: con el enlace que el anfitrión copia en Compartir › «Reservas» y manda por el chat de la reserva.
- Cómo funciona:
  - Abre el enlace. Verás «Abriendo tu guía…» un momento.
  - La guía de la casa se abre sola.
  - Si no hay internet, aparece «Intentar de nuevo».
- Datos que muestra y de dónde vienen:
  - Fechas y estado de la estadía → calendario o estadía
  - Mensajes de espera y error → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Abre un enlace de una estadía actual → llegas al inicio y ves las fechas en la fila «Check-in».
  - Abre un enlace de una estadía que terminó hace 30 días o menos → llegas a Beneficios con «Tu estadía ya terminó. Tus descuentos siguen activos hasta el ….»
  - Abre un enlace de una estadía que terminó hace más de 30 días → ves la casa sola con «Esta estadía ya terminó. La guía completa se abre solo durante la estadía.»
  - Abre un enlace revocado o reemplazado de una estadía que aún no termina → ves la casa sola con «Este enlace ya no está activo. Pídele uno nuevo a tu anfitrión.»
  - Cambia una letra del enlace → ves «Esta guía no está disponible».
  - Abre el mismo enlace dos veces en el mismo navegador → funciona igual las dos veces.
- Cuidado: cada enlace sirve para 30 dispositivos. Cada navegador y cada ventana de incógnito nueva cuenta como otro. Después sale la casa sola con «Este enlace ya se abrió en demasiados dispositivos. Pídele uno nuevo a tu anfitrión.» También hay un máximo de 60 aperturas por hora desde la misma conexión a internet.

### Después de la salida: solo Beneficios
- URL: `/g/<link>/es/benefits`. Cualquier otra página de la guía, menos Emergencias, te trae aquí.
- Para qué sirve: deja usar los descuentos hasta 30 días después de la salida, sin el resto de la guía.
- Cómo se llega: con el enlace de estadía, con el enlace de la casa con `?r=` o en un teléfono que ya tenía la guía, desde 2 horas después de la hora de salida hasta el final del día 30 después de la salida. Un teléfono nuevo también entra.
- Cómo funciona:
  - Arriba dice «Tu estadía ya terminó. Tus descuentos siguen activos hasta el ….», con el día 30 después de la salida.
  - Solo queda la pestaña «Beneficios». No hay «Inicio», «Extras» ni «Chat».
  - Funcionan el código y su QR, los comercios, «Mis puntos», «¿Falta una compra?» y «Reservar por WhatsApp».
  - No se ven las fechas de la estadía, los códigos de acceso, el Wi-Fi ni los bloques de la guía.
  - Si en el mismo navegador abres el enlace de una estadía más nueva, gana la nueva: se abre su guía con su código.
- Datos que muestra y de dónde vienen:
  - Fecha del aviso → calculado por Guidesk: 30 días después de la salida
  - Código, puntos y comercios → igual que en Beneficios
- Solo lectura: lo mismo que en Beneficios.
- Qué probar:
  - En el calendario de una casa de prueba, busca una estadía de Airbnb que terminó hace menos de 30 días y arma el enlace de la casa con `?r=` y su «Código de reserva» (o usa su enlace de estadía, si lo guardaste antes de la salida: «Reservas» en Compartir solo lista estadías próximas) → llegas a Beneficios con el aviso y la fecha del día 30 después de la salida.
  - Agrega `/arrival` o `/extras` a la dirección → vuelves a Beneficios.
  - Abre Emergencias → se abre.
  - Muestra el QR del código y valídalo desde el panel de un comercio de prueba → «Código válido».
  - Abre el mismo enlace en una ventana de incógnito → también llegas a Beneficios.
- Cuidado: revocar o cambiar el enlace, o cancelar la estadía, corta también los descuentos en todos los teléfonos. Hazlo solo con estadías de las casas de prueba.

### Inicio de la guía
- URL: `/g/<link>/es` (`/g/<link>` te lleva aquí)
- Para qué sirve: reúne lo más importante de la casa en una sola página.
- Cómo se llega: al abrir la guía con una estadía, con la pestaña «Inicio» o tocando el nombre de la casa.
- Cómo funciona:
  - «Llegada» tiene tres filas: «Check-in», «Wi-Fi» y «Cómo llegar». Cada una abre una ventana desde abajo. Toca el título «Llegada» para cerrar o abrir el bloque.
  - La fila «Check-in» muestra las fechas de la estadía: el día y la hora de entrada, una flecha, y el día y la hora de salida.
  - En la ventana «Check-in» están «Entrada, desde las …» con el día de llegada y «Salida, hasta las …» con el día de salida. Debajo, la forma de entrar, la nota del anfitrión y, si algún paso de llegada tiene foto o video, «Ver los pasos con fotos». Durante la estadía, «Mostrar código» enseña el código de la caja o del portón.
  - En «Wi-Fi», toca el botón de copiar junto a la red o la contraseña.
  - En «Cómo llegar», copia la dirección, o toca uno de los tres botones bajo el mapa: «Google Maps», «Waze» o «Uber».
  - Cierra cada ventana con la ✕ o con la tecla Esc.
  - En el bloque verde está «Tu código Guidesk», con «QR de descuento». Debajo, «Ver comercios con descuento».
  - Debajo del código, «Compartir con tu grupo» («Todos suman a los mismos puntos») abre una ventana para mandar el enlace de la estadía a quienes viajan contigo: «Compartir» (donde el teléfono puede) y «Copiar enlace». Ver «Compartir con tu grupo».
  - En «Tu guía» toca un cuadro para abrir ese bloque.
  - Ya no existe la tarjeta «Tu estadía»: las fechas están en «Check-in».
- Datos que muestra y de dónde vienen:
  - Foto y nombre de la casa → lo escribe el anfitrión
  - Zona → calculado por Guidesk con la dirección. Si el distrito y el cantón se llaman igual, sale una sola vez
  - Fechas y horas de «Check-in» → calendario o estadía (una estadía puede tener su propio horario; si no, usa el de la casa)
  - Forma de acceso, códigos, nota y Wi-Fi → lo escribe el anfitrión
  - «Dirección física» → calculado por Guidesk con la dirección que escribe el anfitrión
  - Mapa → lo escribe el anfitrión (el punto en el mapa); el dibujo es de Google
  - «Tu código Guidesk» → calculado por Guidesk, uno por estadía
  - Puntos → actividad del huésped (sus compras en comercios)
  - Cuadros de «Tu guía» y «Servicios extra» → lo escribe el anfitrión
- Solo lectura: todo. El huésped solo copia, revela y navega.
- Qué probar:
  - Con una estadía actual, mira la fila «Check-in» → dice los días y las horas de esa estadía.
  - Abre «Check-in» → arriba salen «Entrada, desde las …» y «Salida, hasta las …», cada una con su día.
  - Abre y cierra cada fila de «Llegada» con la ✕ → vuelves al mismo lugar del inicio.
  - En un iPhone, toca «Cómo llegar» → la ventana se abre sin un cuadro azul alrededor de la ✕.
  - En computadora, llega a «Cómo llegar» con la tecla Tab y ábrela con Enter → la ventana se abre en su título. Un Tab más llega a «Cerrar», con un anillo redondo alrededor de la ✕.
  - Cierra el bloque «Llegada» y recarga → vuelve a salir abierto.
  - Con una estadía actual, toca «Check-in» y «Mostrar código» → sale el código, con «Copiar» y «Tu anfitrión puede ver cuándo se vio el código.»
  - Con una estadía futura → dice «Disponible desde el ….» y no hay botón.
  - Toca el botón de copiar del Wi-Fi → el ícono cambia a un visto por 2 segundos.
  - Toca «Google Maps» o «Waze» → se abre en el punto de la casa.
  - En un iPhone (Safari), toca «Cómo llegar» → el mapa carga dentro de la ventana, sin un cuadro gris de Google. Apaga y prende el internet con la ventana abierta → el mapa vuelve a cargar.
  - Copia la dirección y pégala en otro lugar → sale el mismo texto.
  - Compara el código del bloque verde con el de «Beneficios» → es el mismo.
  - Debajo de un código de la casa (durante, antes o después de la estadía) ya no sale «Tus datos de acceso también están en los mensajes de tu reserva.».
  - Con una casa cuyos pasos de llegada son solo texto → «Check-in» no tiene «Ver los pasos con fotos»; los pasos se abren desde su cuadro en «Tu guía». Agrega una foto a un paso y publica → la fila aparece.
- Cuidado:
  - Cada «Mostrar código» queda en el historial que ve el anfitrión. Máximo 30 por hora por dispositivo.
  - «Uber» abre Uber de verdad. No confirmes un viaje. Solo aparece si la casa tiene punto en el mapa. Sin punto, «Google Maps» y «Waze» siguen ahí y buscan la dirección escrita.

### Llegada
- URL: `/g/<link>/es/arrival`
- Para qué sirve: reúne en una sola página «Check-in», «Wi-Fi» y «Cómo llegar».
- Cómo se llega: escribiendo la dirección. Es el respaldo de las ventanas del inicio si el navegador no puede abrirlas, y la página que se lee sin conexión.
- Cómo funciona:
  - Es lo mismo que las tres ventanas, una debajo de otra.
- Datos que muestra y de dónde vienen:
  - Fechas de la estadía → calendario o estadía
  - Horarios, acceso, Wi-Fi y dirección → lo escribe el anfitrión
- Solo lectura: todo.
- Qué probar:
  - Compárala con las ventanas del inicio → dicen lo mismo.
  - Ábrela con una conexión muy lenta, hasta que salga «Sin conexión. Copia guardada de las ….» → con internet, el mapa carga igual bajo la dirección.

### Compartir con tu grupo
- URL: no tiene: es una ventana del inicio y de «Beneficios».
- Para qué sirve: que todos los que viajan juntos abran la misma estadía en su teléfono y sumen a los mismos puntos.
- Cómo se llega: en el inicio de la guía, debajo del bloque verde del código; en «Beneficios», el botón «Compartir» junto al título (en teléfonos angostos, solo el ícono). Solo con una estadía abierta por su enlace o por el código de reserva de Airbnb, y con internet.
- Cómo funciona:
  - Toca «Compartir con tu grupo». Se abre «Comparte la guía con tu grupo».
  - Toca «Compartir» para mandarlo por WhatsApp u otra app (no sale en navegadores que no pueden compartir), o «Copiar enlace».
  - El texto «Todos reciben la guía completa en su celular, ya conectada a tu reserva. Las compras de todos suman puntos al mismo total.» y el aviso «Compártela solo con quienes se quedan contigo. Incluye información delicada, como la clave del Wi-Fi y los códigos de la puerta.» están siempre a la vista.
  - Si la casa pide el código de confirmación, la ventana dice que a los demás se lo pedirán para ver los códigos.
  - Lo que se manda es el nombre de la casa, una línea y el enlace. Nunca el código de confirmación, el de Airbnb ni un código de la casa.
  - Después de la salida (solo Beneficios) habla de los descuentos: el título es «Comparte tus descuentos con tu grupo», el aviso «Envíalo solo a quienes viajaron contigo: con él usan tu código Guidesk.» y el texto compartido «{casa}: los descuentos de nuestra estadía.».
- Datos que muestra y de dónde vienen:
  - El enlace → el mismo enlace de estadía que copió el anfitrión, pedido al abrir la ventana
- Solo lectura: todo.
- Qué probar:
  - Con una estadía de una casa de prueba, «Copiar enlace» → «Enlace copiado». Ábrelo en otro teléfono → se abre la misma estadía, con el mismo código Guidesk y los mismos puntos.
  - Con el enlace de la casa solo, o en la pantalla del televisor → no hay fila «Compartir con tu grupo».
  - En «Beneficios» a 320 px, en español y en inglés → el título queda en una línea y el botón de compartir a su lado; los comercios se ven sin bajar.
  - Sin internet → la fila no sale; vuelve al reconectar.
  - En la vista previa del anfitrión → la fila sale gris y no abre nada.
  - En inglés → «Share with your group».
- Cuidado: el enlace abre la guía completa, con los códigos en sus horas. Si llega a quien no debía, el anfitrión lo corta con «Cambiar enlace» o «Desactivar» en Compartir (corta a todos los teléfonos). Máximo 30 dispositivos por enlace.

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
- Cuidado:
  - 5 errores en 15 minutos bloquean 15 minutos o más, y **mandan un correo a los dueños y administradores** de la casa.
  - Este código no va en el mensaje automático de Airbnb. El anfitrión lo manda en el chat de cada reserva.

### Sección de la guía (Wi-Fi, Normas de la casa, Salida y otras)
- URL: `/g/<link>/es/<id de la sección>`
- Para qué sirve: muestra todo lo que el anfitrión escribió sobre un tema.
- Cómo se llega: Inicio › «Tu guía» › un cuadro. También desde los enlaces «De la guía:» del chat, y desde «Más de la guía» al final de otro bloque.
- Cómo funciona:
  - Arriba va la foto del bloque, como una franja ancha y baja, con el título encima.
  - Después, los textos, las fotos y las recomendaciones, en el orden del anfitrión. El primer texto y la foto que lo sigue van juntos en una tarjeta.
  - «Paso a paso» numera todos los pasos del bloque. Cada paso tiene su título, una línea y su foto pequeña a la derecha.
  - «Video» (o «Videos») reúne los videos. «Documentos» reúne los PDF: cada uno con la marca «PDF», su título, su tamaño y «Abrir».
  - Al final, la tarjeta «¿Te queda una duda?» con «Pregúntale al asistente» abre el chat.
  - Debajo, «Más de la guía» lleva a los tres bloques que siguen en el inicio. Al llegar al último, vuelve a empezar por el primero.
  - En el bloque Wi-Fi, arriba están la red y la contraseña, cada una con su botón de copiar. Si la contraseña no es pública, sale «Mostrar código».
  - En computadora hay dos columnas. Si el bloque tiene videos o documentos, van a la derecha, con la tarjeta del asistente y «Más de la guía». Si no, a la derecha van las fotos.
- Datos que muestra y de dónde vienen:
  - Textos, pasos, fotos, videos, PDF y recomendaciones → lo escribe el anfitrión (siempre la versión publicada)
  - Título de la sección → texto fijo, o el título que puso el anfitrión
  - Tamaño del PDF → calculado por Guidesk
  - «Más de la guía» → calculado por Guidesk con el orden de los bloques del inicio
  - «Todavía no está traducido.» → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Abre cada cuadro → el contenido coincide con lo publicado en el portal.
  - En Casa Prueba Completa, abre «Bienvenida y check-in» → ves «Paso a paso» con los pasos numerados, «Video» y «Documentos» con un PDF.
  - Toca «Abrir» en el PDF → se ve completo.
  - Mira «Más de la guía» en el último bloque → empieza otra vez por los primeros bloques y no repite el bloque en el que estás.
  - Toca «Pregúntale al asistente» → se abre el chat.
  - Abre el bloque Wi-Fi → arriba están la red y la contraseña, cada una con su botón de copiar. Ya no hay un botón grande «Copiar contraseña».
  - Abre «Bienvenida y check-in» en computadora → el video y el PDF van a la derecha.
  - Cambia a «English» → ves la misma sección en inglés, o el aviso de que falta la traducción.
  - Cambia algo en el portal **sin publicar** → la guía no cambia. Publica y espera 1 o 2 minutos → sí cambia.
- Cuidado: los videos no dicen cuánto duran. Es correcto: ese dato no se guarda.

![«Bienvenida y check-in» en el teléfono](../img/bloque-m.jpg)
![«Bienvenida y check-in» en computadora](../img/bloque-d.jpg)

### Emergencias
- URL: `/g/<link>/es/emergency`
- Para qué sirve: da los teléfonos y la dirección que se necesitan en una emergencia.
- Cómo se llega: con el botón «Emergencia» arriba a la derecha, en casi todas las páginas. Con el enlace de la casa solo, con la fila «Emergencias».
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
  - Abre la página con el enlace de la casa solo → se ve todo menos «Dirección de la casa», y no pide nada.
  - Ábrela con una estadía y compara la dirección con la del inicio → es la misma.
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
  - «Mis pedidos y reservas» está al final. Si algo espera respuesta, arriba sale «1 pedido pendiente ›», que te lleva ahí.
- Datos que muestra y de dónde vienen:
  - Foto, nombre, precio y descripción → lo escribe el anfitrión
  - «El pago se coordina directo con tu anfitrión. Guidesk no cobra los extras.» → texto fijo
  - Pedidos y su estado → actividad del huésped y respuesta del anfitrión
- Solo lectura: los servicios y los precios.
- Qué probar:
  - Con una estadía actual o futura → aparece «Pedir».
  - Pide un extra y vuelve a la lista → arriba dice «1 pedido pendiente». Tócalo → baja a «Mis pedidos y reservas».
  - Con el enlace de la casa solo, agrega `/extras` a la dirección → vuelves a la casa sola.
  - Con el enlace de una estadía de una casa tuya, oculta uno de sus extras en el portal → desaparece de la lista en 1 o 2 minutos.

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
- Cuidado:
  - **Al guardar el pedido se manda un correo y un aviso push al anfitrión, aunque no envíes el WhatsApp.**
  - Las casas de prueba usan un WhatsApp que no existe (+506 0000 0000). El mensaje no le llega a nadie.
  - Máximo 10 pedidos en espera y 20 pedidos en 24 horas por estadía.

### Mis pedidos y reservas
- URL: Es una lista dentro de `/g/<link>/es/extras`. Si la casa no tiene extras, las reservas están en Beneficios como «Mis reservas».
- Para qué sirve: muestra el estado de lo que el huésped pidió o reservó.
- Cómo se llega: pestaña «Extras», con al menos un pedido o reserva.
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
  - En las estadías actuales de las casas de prueba, busca la reserva que dice «Propuesta: …» y toca «Aceptar …» → queda «Confirmada». Hazlo en los 2 días siguientes a la carga de los datos de prueba.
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
  - Toca «Compartir», junto al título, para mandar el enlace a quienes viajan contigo. Ver «Compartir con tu grupo».
  - El título es «Tus beneficios Guidesk». La pestaña de abajo sigue diciendo «Beneficios».
  - Toca «QR de descuento» para ver el QR.
  - Mueve la barra de distancia: «10 km», «25 km», «50 km», «100 km» o «Todo el país». La lista cambia sin recargar la página.
  - Elige «Todos», «Comida», «Tours» o «Souvenirs».
  - Toca una tarjeta para ver el comercio.
  - Toca «Ver los … de … ›» si hay más de 6.
  - Abre «Cómo funciona» para leer los pasos.
  - Si la estadía todavía no tiene código, en su lugar dice «Tu código aparecerá aquí cuando esté listo».
- Datos que muestra y de dónde vienen:
  - Código y «Válido hasta el …» → calculado por Guidesk con las fechas de la estadía: vale hasta el día 30 después de la salida
  - Comercios, fotos y descuentos → red de comercios. Son los mismos que la administración lista en «Comercios» para esa zona <!-- complete -->
  - Comercios, fotos y descuentos → red de comercios <!-- partners -->
  - Distancia y cantidad de comercios → calculado por Guidesk, en línea recta desde la casa
  - Puntos → actividad del huésped
- Solo lectura: el código, los descuentos y la lista.
- Qué probar:
  - Abre la página sin tocar nada → dice «Hasta 10 km» y cuántos comercios hay.
  - Cambia a «Todo el país» → aparecen más comercios, o los mismos, nunca menos.
  - Mueve la barra → la página no salta arriba y el número de comercios cambia.
  - Mira una categoría → el más cercano va primero.
  - Entra a un comercio y vuelve → sigue la distancia que elegiste.
  - Con la cuenta del equipo Guidesk, compara la lista con «Comercios» en la administración → salen los mismos comercios de la zona. <!-- complete -->
  - Con una estadía futura → el código ya está activo, con «QR de descuento» y «Válido hasta el …» 30 días después de la salida.
  - Abre una casa sin punto en el mapa → no existe la pestaña «Beneficios» y la dirección te lleva al inicio.
  - Con el enlace de la casa solo, agrega `/benefits` a la dirección → vuelves a la casa sola.

### Tu código Guidesk (QR)
- URL: `/g/<link>/es/benefits/code`, o `/g/<link>/es/benefits/<id del comercio>/code`. Normalmente se abre como ventana, sin cambiar de página.
- Para qué sirve: enseña el código en grande para mostrarlo en caja.
- Cómo se llega: Beneficios › «QR de descuento», o comercio › «Mostrar mi código».
- Cómo funciona:
  - El título es «Tu código Guidesk» y debajo del QR dice «Muestra tu código QR antes de pagar para recibir el descuento».
  - Muestra el QR o dicta el código antes de pagar.
  - El comercio lo escanea y ve si es válido.
- Datos que muestra y de dónde vienen:
  - Código y QR → calculado por Guidesk, uno por estadía, igual para todos los comercios
  - Fecha de validez → calendario o estadía: el día 30 después de la salida
- Solo lectura: todo.
- Qué probar:
  - Escanea el QR con la cámara de otro teléfono → abre la página de validación del portal para ese código.
  - Compara el código en dos comercios → es el mismo.
  - Abre una estadía futura → el código y el QR ya salen: vale desde la reserva.
  - Ábrelo con internet, apaga los datos y vuelve a abrirlo → el código sigue ahí.

### Página de un comercio
- URL: `/g/<link>/es/benefits/<id del comercio>`
- Para qué sirve: da el descuento, el horario y la ubicación de un comercio.
- Cómo se llega: Beneficios › una tarjeta.
- Cómo funciona:
  - Lee «Tu descuento» y su condición.
  - Toca «Mostrar mi código».
  - Toca «Reservar por WhatsApp», si el comercio activó las reservas.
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
  - Abre un comercio que no activó las reservas → no hay botón «Reservar por WhatsApp», ni ningún aviso debajo.
  - Ábrela con una conexión muy lenta, hasta que salga «Sin conexión. Copia guardada de las ….» → con internet, el mapa carga igual.
- Cuidado: «Uber» abre Uber de verdad. No confirmes un viaje. Si el comercio no tiene punto en el mapa, «Uber» no sale; si tampoco tiene dirección, no sale ninguno.

### Reservar en un comercio
- URL: Se abre como ventana; también existe `/g/<link>/es/benefits/<id del comercio>/book`
- Para qué sirve: pide una reserva y deja listo el mensaje de WhatsApp para el comercio.
- Cómo se llega: página del comercio › «Reservar por WhatsApp», desde la reserva hasta el día 30 después de la salida.
- Cómo funciona:
  - Elige «Fecha», y «Hora» y «Personas» si el comercio las pide. Las fechas van desde hoy hasta el día 30 después de la salida, también antes de llegar.
  - Escribe una «Nota para el comercio (opcional)».
  - Toca «Abrir WhatsApp». La reserva se guarda y se abre el mensaje listo.
- Datos que muestra y de dónde vienen:
  - Días y horas posibles → red de comercios y fechas del código
  - Mensaje (fecha, hora, personas, nota, código y enlace para responder) → calculado por Guidesk
- Solo lectura: el código y el texto del enlace para responder.
- Qué probar:
  - Solo si el equipo Guidesk activó las reservas de un comercio de prueba: desde una estadía actual de una casa cercana, reserva ahí → se abre WhatsApp con el mensaje. No lo envíes. Los comercios no activan las reservas desde su panel.
  - Abre un comercio que no activó las reservas → no hay botón para reservar.
  - Con una estadía futura → sí se puede reservar: la primera fecha es hoy, no el día de llegada.
- Cuidado: todos los comercios de prueba empiezan con las reservas apagadas. Para ver reservas ya hechas, usa las que traen las estadías actuales de las casas de prueba. No reserves en comercios reales: **el mensaje le llega a una persona de verdad**.

### Mis puntos
- URL: `/g/<link>/es/benefits/points`
- Para qué sirve: muestra los puntos ganados y gastados.
- Cómo se llega: Beneficios › «Ver mis puntos».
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
  - Abre una estadía sin compras → dice «Todavía no hay compras registradas.»

### ¿Falta una compra?
- URL: Es un formulario dentro de `/g/<link>/es/benefits/points`
- Para qué sirve: avisa a Guidesk que un comercio no registró una compra.
- Cómo se llega: Mis puntos › «¿Falta una compra? Avísanos y la revisamos», desde la reserva hasta el día 30 después de la salida.
- Cómo funciona:
  - Elige el «Comercio» y la «Fecha de la compra». La fecha puede ir desde el día en que se creó el código (cuando la reserva entró a Guidesk) hasta hoy.
  - Escribe el «Monto aproximado (₡)» y una «Nota (opcional)».
  - Toca «Enviar».
- Datos que muestra y de dónde vienen:
  - Lista de comercios → red de comercios (los 100 más cercanos)
- Solo lectura: Nada.
- Qué probar:
  - Envía un aviso completo → «Lo revisamos. Gracias por avisar.»
  - Revisa el total de puntos → no cambia hasta que Guidesk revise.
  - Envía un sexto aviso el mismo día → «Ya enviaste varios avisos hoy. Inténtalo mañana.»
  - Con una estadía futura → también se puede avisar.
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
- Cómo se llega: pestaña «Chat», o «Pregúntale al asistente» al final de un bloque. Solo existe con una estadía: la casa sola no tiene chat.
- Cómo funciona:
  - Toca una pregunta sugerida o escribe en «Escribe tu pregunta».
  - Toca «Enviar».
  - Toca un enlace en «De la guía:» para ver de dónde salió la respuesta.
  - Si el asistente no sabe, te dice que le escribas al anfitrión, con un botón para hacerlo. En una reserva de Airbnb, Booking.com o Vrbo, el botón abre los mensajes de esa plataforma. En una reserva directa, la respuesta no nombra ninguna plataforma y el botón abre el WhatsApp o el correo del anfitrión.
- Datos que muestra y de dónde vienen:
  - Respuestas → calculado por Guidesk (IA) con lo que escribe el anfitrión
  - Preguntas sugeridas → calculado por Guidesk según las secciones que existen
  - Botón «Abrir Airbnb», «Escribir por WhatsApp» y similares → calendario o estadía (canal de la reserva)
- Solo lectura: lo ya enviado.
- Qué probar:
  - Pregunta algo que está en la guía («¿A qué hora es la salida?») → responde bien y enlaza la sección.
  - Pregunta el código de la puerta → **no lo dice**; explica en qué sección verlo.
  - Pregunta algo que no está en la guía → no inventa; te manda con el anfitrión.
  - En una casa de prueba, escribe que hay un incendio → sale la tarjeta «Emergencia» con el número para llamar.
  - Pregunta en inglés → responde en inglés.
  - Abre el enlace de la casa en incógnito → no hay pestaña «Chat».
- Cuidado:
  - **Cada respuesta cuesta IA y gasta las respuestas del mes del plan**, también en las casas de prueba. Haz pocas preguntas.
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
  - En la casa sola, cambia a «English» → la casa sola sale en inglés.
  - Copia el enlace de la casa, agrégale `?lang=en` al final y ábrelo → sale en inglés, si la casa publicó el inglés. Con `?lang=es`, sale en español. Con otra cosa, como `?lang=fr`, abre igual que el enlace sin esa parte.

### Instalar la guía
- URL: es una tarjeta al final del inicio.
- Para qué sirve: pone un ícono en la pantalla del teléfono.
- Cómo se llega: Inicio › «Instala la guía en tu teléfono», con una estadía.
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
- Cómo se llega: abre la guía con una estadía y con internet, apaga los datos y el Wi-Fi, y vuelve a entrar.
- Cómo funciona:
  - Las páginas ya abiertas muestran «Sin conexión. Copia guardada de las ….»
  - Las que no abriste muestran «Esta página no está guardada para usarla sin conexión.»
  - Sin internet, el mapa no carga: en su lugar sale la dirección. Con internet, el mapa carga aunque la página sea la copia guardada.
  - Solo se guardan las páginas de una guía abierta con una estadía. La casa sola no se guarda.
  - Cuando la estadía termina y el teléfono abre la casa sola con internet, se borran las páginas y fotos guardadas de esa casa.
- Datos que muestra y de dónde vienen:
  - Páginas guardadas → lo último que se abrió en ese dispositivo
- Solo lectura: todo. Sin internet no se puede pedir, reservar, cancelar ni chatear.
- Qué probar:
  - Abre el inicio y dos secciones, ponte en modo avión y vuelve a abrirlas → se leen, con el aviso de copia guardada.
  - Toca una sección que no habías abierto → sale el aviso de que no está guardada.
  - Busca el código de la puerta sin conexión → «Conéctate a internet para ver el código.» Es correcto: nunca se guarda.
  - Abre «Llegada» sin conexión → en vez del mapa sale la dirección. Quita el modo avión y recarga → el mapa carga.

### Esta guía no está disponible
- URL: cualquier dirección que no exista, o `/g/<link>` de una guía sin publicar.
- Para qué sirve: avisa que la guía no existe o no está activa, sin revelar nada de la casa.
- Cómo se llega: con un enlace mal copiado, reemplazado, o de una casa inactiva o sin publicar. También con una foto vieja del QR del televisor.
- Cómo funciona:
  - Lee el mensaje. No hay nada que tocar.
- Datos que muestra y de dónde vienen:
  - Mensaje → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Cambia una letra de `/g/<link>` → sale esta página.
  - En una casa tuya, crea un enlace nuevo de la casa en el portal y abre el viejo → sale esta página en 1 o 2 minutos.
  - Revisa el texto → no aparece el nombre de la casa.
- Cuidado: un enlace nuevo de la casa deja sin servir el del mensaje automático de Airbnb. Hazlo solo en una casa de prueba.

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

## La guía de ejemplo

### Guía de ejemplo
- URL: la abre «Ver una guía de ejemplo» en la página pública. Es el enlace de estadía de «Casa de ejemplo», del espacio de trabajo «Guía de ejemplo».
- Para qué sirve: deja que cualquier persona vea una guía completa, como la ve un huésped durante su estadía, sin tener una reserva.
- Cómo se llega: en la página pública de Guidesk, toca «Ver una guía de ejemplo». Se abre en otra pestaña.
- Cómo funciona:
  - Verás «Abriendo tu guía…» y después la guía de «Casa de ejemplo».
  - Abre en el idioma de la página pública: en español desde la página en español, en inglés desde «English». Si cambias el idioma dentro de la guía, se queda el que elegiste; al tocar otra vez el enlace de la página pública, abre de nuevo en el idioma de esa página.
  - Es una estadía que dura un año desde que se cargaron los datos de prueba: se ve todo, como en «durante». La salida es del año que viene, aunque la guía no muestra el año.
  - El contenido es el de Casa Prueba Completa con otro nombre. El código de la puerta y el Wi-Fi son de mentira.
  - Pedir un extra, reservar en un comercio, responder a una reserva o avisar de una compra no se envía. Sale «En la guía de ejemplo no se envían pedidos.»
  - El chat sí responde con IA, pero con límites: 5 mensajes por navegador al día, 30 al día entre todas las personas y 200 respuestas al mes. Pasado un límite, responde con un aviso fijo, sin IA.
  - Las preguntas no le mandan correo ni push al anfitrión.
- Datos que muestra y de dónde vienen:
  - Guía, extras y fotos → lo escribe el anfitrión (los cargan los datos de prueba)
  - Comercios → red de comercios
  - Código de Beneficios → calculado por Guidesk, el de esa estadía
- Solo lectura: todo. Nada de lo que hagas aquí le llega a nadie.
- Qué probar:
  - Toca «Ver una guía de ejemplo» en la página pública → se abre la guía de «Casa de ejemplo» en otra pestaña.
  - Desde la página pública en «English», abre la guía de ejemplo → sale en inglés. En el inicio de la guía, cámbiala a «Español»: la dirección termina en `/es`. Copia la dirección sin ese `/es`, cierra la pestaña y abre lo que copiaste en una nueva → sigue en español. Toca otra vez «See an example guide» → abre en inglés.
  - Toca «Check-in» y «Mostrar código» → sale un código de mentira.
  - Pide un extra → sale «En la guía de ejemplo no se envían pedidos.» y no se guarda nada.
  - En «Mis puntos», avisa de una compra que falta → sale el mismo aviso.
  - Haz una pregunta en el chat → responde.
- Cuidado:
  - Cada navegador nuevo que la abre cuenta: hay un máximo de 10 por hora desde la misma conexión a internet. Pasado eso, sale «No pudimos abrir tu guía. Revisa tu conexión e inténtalo de nuevo.» Espera una hora.
  - Un navegador la guarda 24 horas. Después ve la casa sola y tiene que volver a tocar «Ver una guía de ejemplo».
  - Cada respuesta del chat cuesta IA de verdad. Haz pocas preguntas.
  - Las conversaciones se borran cada día, cuando tienen más de 24 horas.

## El televisor

Esta parte cubre lo que se ve en el televisor y en el teléfono del huésped. Cómo el anfitrión copia el enlace, conecta pantallas y las quita está en la parte del anfitrión, en Compartir › «Pantalla del televisor».

### Pantalla del televisor
- URL: `/tv/<enlace del televisor>`. Para un marco que solo muestra imágenes, el mismo enlace con `.png` al final.
- Para qué sirve: muestra en el televisor de la casa un QR que abre la guía de la reserva en curso. Reemplaza al QR impreso y al póster.
- Cómo se llega: abre en el navegador del televisor el enlace que el anfitrión copia en Compartir › «Pantalla del televisor» › «Copiar enlace».
- Cómo funciona:
  - La primera vez muestra la foto de la casa, el logo, «Usar este televisor» y «Este navegador mostrará el QR de la guía de cada reserva. Úsalo solo en el televisor de la casa.» Nada se conecta hasta que tocas el botón «Usar este televisor».
  - Ya conectado, durante una estadía (desde la hora de entrada del día de llegada hasta la hora de salida) muestra el nombre de la casa, «Escanea para abrir tu guía», «Llegada, Wi-Fi, normas y qué hacer cerca», «Scan to open your guide» y un QR sobre una tarjeta blanca.
  - Entre estadías muestra la zona, el nombre de la casa y «Te damos la bienvenida · Welcome», sin QR.
  - Nunca muestra el nombre del huésped ni sus fechas.
  - La página se recarga sola cada minuto.
  - En otro navegador, el mismo enlace dice «Conecta este televisor desde Compartir». Cuando el anfitrión toca «Conectar otro televisor», en menos de un minuto sale «Usar este televisor».
  - Con 5 pantallas conectadas, dice «Esta casa ya tiene 5 pantallas».
- Datos que muestra y de dónde vienen:
  - Foto y nombre de la casa → lo escribe el anfitrión
  - Zona → calculado por Guidesk con la dirección
  - Si hay QR → calendario o estadía (la reserva en curso)
  - Textos → texto fijo, en español y en inglés a la vez
- Solo lectura: todo, menos el botón «Usar este televisor».
- Qué probar:
  - Abre el enlace en una computadora → ves la foto, el logo y «Usar este televisor».
  - Recarga varias veces sin tocar el botón → sigue sin conectarse.
  - Toca «Usar este televisor» con el enlace de Casa Prueba Completa, que tiene una estadía en curso → sale el QR con los textos en español e inglés.
  - Busca el nombre del huésped o las fechas → no aparecen.
  - Abre el mismo enlace en otro navegador → «Conecta este televisor desde Compartir».
  - Con el enlace de una casa sin estadía en curso → ves la zona, el nombre y «Te damos la bienvenida · Welcome», sin QR.
  - Con «Conectar otro televisor» abierto, abre el enlace con `.png` al final → ves una imagen con la foto, el logo y el QR, sin texto.
  - Después de que el anfitrión cambia el enlace, abre el viejo → sale «Esta guía no está disponible».
- Cuidado:
  - Tocar «Usar este televisor» conecta ese navegador como una de las 5 pantallas de la casa. Al terminar, quítalo en Compartir con «Quitar».
  - Quien tenga el enlace del televisor abre la guía de la reserva en curso. No lo compartas.

![El televisor antes de conectarlo](../img/tv-pair-d.jpg)
![El televisor durante una estadía (QR tapado)](../img/tv-qr-d.jpg)

### Abrir la guía con el QR del televisor
- URL: `/t/<…>`: el QR lleva aquí. Lo que va después de `/t/` desaparece de la dirección enseguida.
- Para qué sirve: abre en el teléfono la guía de la reserva en curso, como su enlace de estadía.
- Cómo se llega: escaneando con la cámara del teléfono el QR del televisor.
- Cómo funciona:
  - Verás «Abriendo tu guía…» un momento.
  - Se abre la guía completa de la reserva en curso, con sus fechas en «Check-in».
  - Si no hay internet, aparece «Intentar de nuevo».
- Datos que muestra y de dónde vienen:
  - Reserva → calendario o estadía (la que está en la casa)
- Solo lectura: todo.
- Qué probar:
  - Escanea el QR con un teléfono → se abre la guía de la estadía en curso de esa casa.
  - Compara las fechas de «Check-in» con la estadía en el calendario del portal → son las mismas.
  - Toma una foto del QR, espera más de 10 minutos y escanea la foto → sale «Esta guía no está disponible».
  - Escanea el QR que está en pantalla en ese momento → funciona.
- Cuidado: cada teléfono que escanea cuenta en el límite de 30 dispositivos de la estadía. Hay un máximo de 60 escaneos por hora desde la misma conexión a internet.
