<!-- base: https://staging.guidesk.io -->
# Portal del anfitrión

Es donde el anfitrión maneja sus casas. Pide cuenta.

- **Menú en computadora:** a la izquierda están «Inicio», «Propiedades», «Calendario», «Preguntas», «Extras», «Ganancias», «Analítica» y «Ajustes». Al pie, siempre a la vista, están tu nombre con «Mi cuenta» y «Cerrar sesión». Si el menú no cabe en la pantalla, se desliza por detrás del pie, y al abrir una página su opción del menú queda a la vista, encima del pie.
- **Menú en teléfono:** abajo están «Inicio», «Propiedades», «Calendario» y «Más». En «Más» está el resto, y al final «Mi cuenta» y «Cerrar sesión».
- **Al lado de «Extras»** sale un número: los pedidos que esperan respuesta en todo el espacio. Sin pedidos, no sale.
- **Arriba está el espacio de trabajo.** Tócalo y elige «Casas de prueba». Ahí están las casas de prueba.
- **Tu rol en «Casas de prueba» es «Administrador».** Las pruebas que empiezan con **Solo el dueño:** no las puedes hacer ahí. Hazlas en un espacio tuyo: toca el nombre del espacio, arriba → «Crear espacio de trabajo». Ahí eres el dueño.
- **Los datos de prueba son de todos los socios.** Para borrar o cambiar mucho, usa una casa que crees tú.
- **«Confirma que eres tú»** sale antes de ver códigos, invitar gente o guardar datos de pago. Si entraste o confirmaste hace menos de 10 minutos, no sale. Es normal.

| Qué puede hacer | Dueño | Administrador | Invitado |
|---|---|---|---|
| Ver casas, guía, calendario y analítica | Sí | Sí | Sí |
| Crear, editar, publicar y eliminar casas | Sí | Sí | No |
| Ver códigos y copiar enlaces de estadía | Sí | Sí | No |
| Ver «Reservas» y «Pantalla del televisor» en Compartir | Sí | Sí | No |
| Crear y cambiar extras | Sí | Sí | No |
| Aprobar, rechazar o cancelar extras | Sí | Sí | Sí |
| Responder preguntas en la guía | Sí | Sí | No, solo descartar |
| Ganancias y Equipo | Sí | Sí | No |
| Plan: ver | Sí | Sí | No |
| Plan: cambiar planes y tarjeta, comprar respuestas de IA | Sí | No | No |
| Transferir, eliminar o restaurar el espacio | Sí | No | No |

## Entrada e inicio

### Destino automático al entrar
- URL: `/es/start`
- Para qué sirve: solo redirige; no tiene pantalla propia.
- Cómo se llega: al entrar, o tocando el logo.
- Cómo funciona:
  - Si ya contestaste u omitiste las preguntas iniciales → «Inicio».
  - Si el espacio de trabajo en que entras ya tiene alguna propiedad → «Inicio», aunque nunca hayas contestado las preguntas. Así pasa, por ejemplo, al entrar a un espacio al que te invitaron.
  - Si es tu primera vez y tu espacio todavía no tiene propiedades → «Cuéntanos de tus propiedades».
  - Si tu cuenta no tiene ningún espacio de trabajo:
    - del equipo Guidesk → Administración; <!-- complete -->
    - con acceso de comercio → panel de comercio;
    - cualquier otra → «Inicio», que muestra «Todavía no tienes propiedades aquí».
  - Del equipo Guidesk y con acceso de comercio, sin espacio → Administración. <!-- complete -->
- Datos que muestra y de dónde vienen:
  - ninguno
- Solo lectura: no aplica.
- Qué probar:
  - Tocar el logo con una cuenta ya en uso → abre «Inicio».
  - Entrar con una cuenta nueva, con su espacio vacío → abre «Cuéntanos de tus propiedades».
  - Entrar a un espacio que ya tiene casas sin haber contestado las preguntas (por ejemplo, después de aceptar una invitación) → abre «Inicio».
  - Entrar con una cuenta sin espacio de trabajo que solo tiene acceso de comercio → abre el panel de comercio.

### Cuéntanos de tus propiedades
- URL: `/es/onboarding`
- Para qué sirve: hacer 3 preguntas opcionales a una cuenta nueva para mostrarle primero lo que necesita.
- Cómo se llega: sale sola la primera vez que entras, si tu espacio todavía no tiene propiedades. También abre escribiendo la dirección.
- Cómo funciona:
  - Tiene su propio marco, como la página de entrada: sin menú del portal ni selector de espacio. Arriba están el logo y «Cerrar sesión».
  - En computadora, a la derecha está «Lo que sigue» con tres pasos: «Agrega tu primera propiedad», «Completa la guía» y «Comparte el enlace». En el teléfono no sale.
  - «¿Cuántas propiedades administras?»: toca una de tres tarjetas, «1 o 2», «De 3 a 10» o «Más de 10». Con el teclado, las flechas pasan de una a otra.
  - «¿Usas un programa para manejar tus reservas?»: elige «No» o «Sí». Con «Sí» sale «Elige un programa», y con «Otro» aparece «Nombre del programa» (hasta 80 letras).
  - «¿En qué país están?»: elige el país en la lista.
  - Toca «Continuar» u «Omitir por ahora». Las dos llevan a crear la primera casa.
- Datos que muestra y de dónde vienen:
  - respuestas → lo escribe el anfitrión
- Solo lectura: Nada.
- Qué probar:
  - Tocar «Omitir por ahora» sin contestar → abre «Crea tu primera propiedad» y las preguntas no vuelven a salir al entrar.
  - Elegir «Costa Rica» y «Continuar», y luego «A mano» → el país ya viene elegido.
  - Elegir «Sí» y luego «Otro» → aparece «Nombre del programa».
  - Elegir «Sí», un programa, y volver a «No» → la lista de programas desaparece y el programa se borra.
  - Elegir «Sí» sin programa y tocar «Continuar» → sigue sin ningún error.
  - Abrir en el teléfono → no sale «Lo que sigue» y las tres tarjetas caben en una fila.
- Cuidado: una cuenta sin espacio de trabajo no ve estas preguntas. Al abrir la dirección, va a donde la mandaría `/es/start`.

![Tres preguntas al crear la cuenta](../img/onboarding-d.jpg)
![En el teléfono](../img/onboarding-m.jpg)

### Sin espacio de trabajo
- URL: cualquier página del portal que necesita un espacio, por ejemplo `/es/home` o `/es/properties/new`.
- Para qué sirve: decirle a una cuenta sin espacio de trabajo qué puede hacer, en vez de quedarse cargando.
- Cómo se llega: entrar con una cuenta que no es de ningún espacio. Por ejemplo, alguien que salió de su último espacio, o del equipo Guidesk. <!-- complete -->
- Cómo se llega: entrar con una cuenta que no es de ningún espacio. Por ejemplo, alguien que salió de su último espacio. <!-- partners -->
- Cómo funciona:
  - Dice «Todavía no tienes propiedades aquí» y «Para manejar propiedades, crea un espacio de trabajo.».
  - Toca «Crear espacio», escribe el «Nombre del nuevo espacio de trabajo» y toca «Crear». «Cancelar» vuelve a los botones.
  - Con acceso de comercio también sale «Ir al panel de comercio».
  - Del equipo Guidesk dice «Entraste como administrador de Guidesk…», y el primer botón es «Ir a Administración». <!-- complete -->
  - El menú solo tiene «Mi cuenta» y «Seguridad», y no hay selector de espacio. Las dos páginas abren normal.
  - En computadora, «Cerrar sesión» está al pie del menú. En el teléfono, debajo de los botones.
- Datos que muestra y de dónde vienen:
  - ninguno; los botones dependen del tipo de cuenta → calculado por Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Con una cuenta sin espacio, abrir «Inicio» → sale esta pantalla y no se queda cargando.
  - Tocar «Crear espacio», escribir un nombre y «Crear» → sigue el camino de una cuenta nueva: las preguntas iniciales si nunca las contestó, o «Inicio».
  - Abrir «Mi cuenta» desde el menú → abre normal.
  - Si la cuenta no carga (por ejemplo, sin conexión) → «No pudimos cargar tu cuenta. Revisa tu conexión e inténtalo de nuevo.» con «Reintentar», nunca esta pantalla.
- Cuidado: tu cuenta de socio tiene espacio, así que no la verás. No salgas de tus espacios para probarla.

![Una cuenta sin espacio de trabajo](../img/sin-espacio-m.jpg)

### Inicio
- URL: `/es/home`
- Para qué sirve: ver de un vistazo lo de hoy y lo que está pendiente.
- Cómo se llega: menú «Inicio».
- Cómo funciona:
  - Toca un cuadro: «Llegan hoy» abre «Calendario», «Por aprobar» abre «Extras», «Sin respuesta» abre «Preguntas», «Este mes» abre «Ganancias». Debajo del número hay un dato más: la próxima llegada, cuándo vence el primer pedido, cuántas preguntas distintas hay y cuántas compras.
  - Los cuatro cuadros van en una fila si caben. Si no, van dos y dos.
  - En «Por hacer» hay hasta 5 tareas, en este orden: pedidos por aprobar, las dos preguntas más repetidas, guías por terminar o completar y tus datos de pago. Si hay más, debajo salen enlaces al resto.
  - En «Llegadas y salidas» está lo de hoy y mañana, y el siguiente día con llegadas.
  - En computadora, «Próximos 14 días» muestra cada casa con sus estadías. Toca una para abrirla.
  - En «Tus casas» salen hasta 6: cómo va su guía, hasta cuándo está ocupada y cuántas veces abrieron la guía este mes.
  - En «Primeros pasos», toca lo que falta. En una cuenta nueva sale arriba; cuando ya hay una guía publicada, al final. Desaparece cuando todo está hecho.
- Datos que muestra y de dónde vienen:
  - llegadas, salidas y «Próximos 14 días» → calendario (iCal) y estadías que escribe el anfitrión
  - «Por aprobar» → actividad de huéspedes (pedidos de extras)
  - «Sin respuesta» → actividad de huéspedes (chat, últimos 90 días)
  - «Este mes» (₡, solo dueño o administrador) → red de comercios, calculado por Guidesk
  - «Guía al N %» y «Primeros pasos» → calculado por Guidesk
- Solo lectura: todo. Aquí no se cambia nada.
- Qué probar:
  - Agregar una estadía a mano con llegada hoy, en el «Calendario» de una casa → sube «Llegan hoy» y sale en «Llegadas y salidas» con «Llega» y el nombre del huésped.
  - Aprobar un pedido pendiente en «Extras» y volver → «Por aprobar» baja en 1, y también el número al lado de «Extras» en el menú.
  - Tocar «Responder» en una pregunta → abre «Preguntas» en esa misma pregunta.
  - Ver «Tus casas» → Casa Brisa dice «Guía al N %», y en «Por hacer» sale «Completar la guía de Casa Brisa».
  - Achicar la ventana de la computadora → los cuatro cuadros pasan a dos y dos, nunca tres y uno.
  - Sin nada pendiente → «Por hacer» dice «Todo al día.».
  - Entrar como «Invitado» → no se ve el cuadro «Este mes» ni la tarea «Agregar tus datos de pago».
- Cuidado: una estadía que «Puede ser un bloqueo» no cuenta en «Llegan hoy». Las horas salen en formato de 24 horas, por ejemplo 18:35.

![Inicio: lo de hoy y lo pendiente](../img/inicio-d.jpg)

## Propiedades

### Propiedades
- URL: `/es/properties`
- Para qué sirve: ver todas tus casas, su avance y el plan del mes.
- Cómo se llega: menú «Propiedades».
- Cómo funciona:
  - Toca una casa para abrir su «Resumen».
  - Debajo del nombre está el lugar: distrito y cantón. Si se llaman igual, sale una sola vez.
  - Con más de 6 casas salen «Buscar por nombre o zona» (no importan las tildes) y los filtros «Todas (n)» y «Guía sin terminar (n)».
  - Toca «Agregar propiedad» para crear otra.
  - Si importaste casas, toca «Confirmar todas».
  - Toca «Ver propiedades eliminadas» para recuperar una.
- Datos que muestra y de dónde vienen:
  - foto y nombre → lo escribe el anfitrión
  - zona → calculado por Guidesk, según el pin de la casa
  - «Guía al N %» o «Guía publicada» → calculado por Guidesk
  - plan de cada casa (Free, Pro, Business) → lo elige el dueño en «Plan», o Guidesk (staff)
  - «Respuestas: X de Y este mes» → actividad de huéspedes, calculado por Guidesk
- Solo lectura: el plan de cada casa (se cambia en «Plan») y el tope de casas.
- Qué probar:
  - Abrir la lista de «Casas de prueba» → se ven Casa Prueba Completa, Casa Brisa y Loft Escazú.
  - Ver la tarjeta de Loft Escazú → el lugar dice «Escazú» una sola vez.
  - Solo el dueño: en tu propio espacio, tener 2 casas Free y ninguna tarjeta → en vez de «Agregar propiedad» sale «Ya tienes 2 propiedades Free, el máximo por cuenta…» con «Ver plan ›».
  - Entrar como «Invitado» → ve las casas, pero no el botón de agregar ni el plan.
- Cuidado: no agregues casas en «Casas de prueba»: queda un solo lugar Free y las siguientes quedarían en Pro para todos. Crea las tuyas en tu propio espacio de trabajo.

### Propiedades eliminadas
- URL: `/es/properties?view=removed`
- Para qué sirve: recuperar una casa eliminada en los últimos 30 días.
- Cómo se llega: «Propiedades» → «Ver propiedades eliminadas» (dueño o administrador).
- Cómo funciona:
  - Revisa cuántos días quedan: «Se borra en N días».
  - Toca «Restaurar».
- Datos que muestra y de dónde vienen:
  - casas eliminadas → lo que eliminó el anfitrión
  - días que quedan → calculado por Guidesk
- Solo lectura: el plazo de 30 días.
- Qué probar:
  - Eliminar una casa que creaste tú y tocar «Restaurar» → «Restauraste «…».» y la casa vuelve a la lista.
  - Restaurar una casa Free cuando ya hay 2 Free activas → «Ya tienes 2 propiedades Free activas…» y no se restaura.
  - Sin casas eliminadas → «No tienes propiedades eliminadas.».
- Cuidado: pasados los 30 días se borra para siempre. No elimines las tres casas de prueba.

### Nueva propiedad
- URL: `/es/properties/new`
- Para qué sirve: elegir cómo crear una casa: a mano o con la plantilla.
- Cómo se llega: «Propiedades» → «Agregar propiedad». Con una cuenta nueva el título es «Crea tu primera propiedad».
- Cómo funciona:
  - «A mano» → «Empezar».
  - «Con la plantilla» → «Descargar plantilla» y luego «Subir archivo».
- Datos que muestra y de dónde vienen:
  - etiqueta «Recomendado» → calculado por Guidesk (tus respuestas iniciales y el tamaño de la pantalla)
- Solo lectura: Nada.
- Qué probar:
  - Tocar «Empezar» → abre «Confirma los datos de la propiedad».
  - Tocar «Descargar plantilla» → baja un archivo CSV.
  - Entrar como «Invitado» → «Solo dueños y administradores pueden agregar propiedades.».
- Cuidado: **aquí ya no se pega el texto del anuncio.** Eso ahora está en la guía de cada casa: tarjeta «Ayuda con IA» → «Leer el anuncio ›».

### Confirma los datos de la propiedad (A mano)
- URL: `/es/properties/new/blank`
- Para qué sirve: crear una casa escribiendo sus datos básicos.
- Cómo se llega: «Propiedades» → «Agregar propiedad» → «A mano» → «Empezar».
- Cómo funciona:
  - Llena los campos con *.
  - En Costa Rica, elige provincia, cantón y distrito. El código postal se llena solo.
  - Marca la ubicación: «Abrir mapa», «Pegar enlace» (Google Maps, Waze o coordenadas) o «Usar mi ubicación».
  - Revisa las horas: ya vienen 15:00 de entrada y 11:00 de salida.
  - Deja marcado al menos un idioma de la guía.
  - Si eres el dueño y ya hay una tarjeta, elige el «Plan de esta propiedad». Un administrador no ve esa lista. Sin tarjeta, la casa queda en Free mientras haya lugar.
  - Toca «Guardar propiedad». Abre el «Resumen» de la casa.
- Datos que muestra y de dónde vienen:
  - todos los datos → lo escribe el anfitrión
  - código postal y zona horaria sugeridos → calculado por Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Guardar sin ubicación → «Marca la ubicación de la casa: abre el mapa, pega un enlace o usa tu ubicación.».
  - Quitar los dos idiomas → no deja guardar.
  - Poner 0 o 51 huéspedes → marca error (se acepta de 1 a 50).
  - Repetir la dirección de otra casa → «Ya tienes una propiedad en esta dirección: …» y el botón «Es otra propiedad».
  - Llenar la mitad y recargar la página → lo escrito sigue ahí (en la misma pestaña).
- Cuidado: con 3 casas o más puede pedir «Confirma que eres tú». Guardar crea la casa: hazlo en tu propio espacio de trabajo.

### Importar un archivo CSV
- URL: `/es/properties/new/csv`
- Para qué sirve: crear muchas casas de una vez con una plantilla.
- Cómo se llega: «Propiedades» → «Agregar propiedad» → «Con la plantilla» → «Subir archivo».
- Cómo funciona:
  - «Descargar la plantilla» y llénala, una fila por casa.
  - «Elegir archivo» y luego «Revisar el archivo».
  - En «Revisa el archivo», mira los errores y los avisos. Todavía no se creó nada.
  - Si hay más filas que espacio, marca en «Elige qué filas crear».
  - Toca «Crear N propiedades», o «Cancelar y subir otro archivo».
- Datos que muestra y de dónde vienen:
  - filas → lo escribe el anfitrión en la plantilla
  - errores y avisos → calculado por Guidesk
- Solo lectura: las filas no se corrigen aquí. Se corrigen en el archivo.
- Qué probar:
  - Subir la plantilla con una casa bien hecha → «1 fila se puede crear».
  - Dejar una fila sin ubicación → sale en «Filas con errores»: «falta la ubicación: pega el enlace del mapa o las coordenadas de la casa».
  - Subir un Excel (.xlsx) → «Ese archivo no es un CSV…».
  - Tocar «Cancelar y subir otro archivo» → «Cancelaste este archivo. No se creó nada.».
- Cuidado: límite de 500 filas y 2 MB. Los códigos y la contraseña del Wi-Fi no se vuelven a mostrar aquí. Al terminar la importación llega un correo a todos los dueños y administradores. Prueba en tu propio espacio: en «Casas de prueba», cada casa nueva después de la Free queda en Pro.

### Importación desde un archivo CSV
- URL: `/es/properties/imports/<importación>`
- Para qué sirve: ver el avance y el resultado de una importación.
- Cómo se llega: sola, después de «Crear N propiedades». También desde el aviso «Importando … de …».
- Cómo funciona:
  - Espera a que termine. El avance se actualiza solo.
  - Revisa los números: «Listas para confirmar», «Necesitan datos», «Fallaron», «Omitidas».
  - Abre cada casa, o toca «Ir a las propiedades».
  - Si hubo fallas, «Descargar el archivo de errores».
- Datos que muestra y de dónde vienen:
  - filas y resultado → lo escribe el anfitrión en el archivo, calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Importar 1 casa → sale como «Creada» o «Necesita datos» y su nombre abre la casa.
  - Volver a «Propiedades» → las casas nuevas dicen «Por confirmar» y sale «Confirmar todas».
  - Entrar como «Invitado» → «Solo dueños y administradores pueden ver las importaciones.».

## Dentro de una casa

Toda casa tiene estas pestañas: «Resumen», «Guía», «Vista previa», «Calendario», «Extras», «Compartir» y «Ajustes». Las pestañas quedan a la misma altura en todas; encima, salvo en «Resumen», va el nombre de la casa. «Calendario» abre el calendario general con esa casa ya elegida; debajo del mes están sus estadías y sus calendarios conectados.

### Resumen de la casa
- URL: `/es/properties/<casa>`
- Para qué sirve: ver cómo va la casa y completar sus datos.
- Cómo se llega: «Propiedades» → toca la casa (pestaña «Resumen»).
- Cómo funciona:
  - Sube la portada con «Agregar foto», al lado del nombre. Para cambiarla, toca la foto: dice «Editar» en computadora y tiene un lápiz en el teléfono.
  - Si la guía no está publicada, sigue los «Primeros pasos». Si ya lo está, un aviso dice qué le falta o si hay cambios sin publicar.
  - En «Datos de la casa» → «Horarios y capacidad» → «Editar», cambia lo básico y toca «Guardar cambios».
  - En «Datos de la casa» → «Acceso y ubicación» → «Editar», cambia Wi-Fi, acceso, códigos y pin.
  - Un dato que falta dice «Falta agregarlo». Tócalo para llenarlo.
  - Al final de «Datos de la casa» está «Plan». Solo el dueño lo cambia; el administrador ve el nombre del plan. Es el mismo de «Ajustes» → «Plan».
  - En «Enlace de la casa» están el enlace y «Copiar enlace». Dice «Muestra solo la casa y Emergencias…». «Más opciones» abre «Compartir», con los enlaces de cada reserva.
  - En computadora, «Ver como huésped» abre «Vista previa».
- Datos que muestra y de dónde vienen:
  - datos, foto, Wi-Fi y acceso → lo escribe el anfitrión
  - estadía de hoy → calendario (iCal) o lo escribe el anfitrión
  - «N de 4 listos» y «Tu guía está publicada, pero va al N %» → calculado por Guidesk
  - aperturas y preguntas respondidas → actividad de huéspedes
  - «compras con Beneficios» y «tu parte generada» (el invitado no ve la segunda) → red de comercios
  - código de Beneficios de la estadía de hoy → calculado por Guidesk
- Solo lectura: las cifras de «Este mes» y la estadía de hoy. El invitado solo mira: «Puedes ver esta propiedad. Los dueños y administradores pueden cambiarla.».
- Qué probar:
  - Abrir Casa Brisa → «Tu guía está publicada, pero va al N %», con «Falta: …» y «Completar la guía».
  - Abrir Loft Escazú → «Tienes cambios sin publicar», con «Revisar y publicar».
  - Abrir Casa Prueba Completa → no sale ningún aviso, porque está al 100 %.
  - Buscar el QR de la casa → ya no está. Solo hay enlace, «Copiar enlace» y «Más opciones».
  - En tu propio espacio, crear una casa sin Wi-Fi → dice «Guía en borrador», «N de 4 listos» y «Falta agregarlo».
  - Tocar «Ver» en «Cómo entrar» → pide confirmar, muestra el código y lo tapa en 60 segundos.

![Resumen de Casa Prueba Completa](../img/resumen-d.jpg)

### Datos de la casa
- URL: `/es/properties/<casa>/details`
- Para qué sirve: guardar horarios, Wi-Fi, forma de entrar, dirección, pin y centro de salud.
- Cómo se llega: casa → «Resumen» → «Acceso y ubicación» → «Editar». También desde el bloque «Bienvenida y check-in» de la guía. No tiene pestaña propia.
- Cómo funciona:
  - Llena «Entrada desde» y «Salida hasta».
  - Escribe la red y la contraseña del Wi-Fi. Decide si marcas «Mostrar la contraseña desde que el huésped abre su enlace».
  - Elige el método: «Caja de llaves», «Código de portón», «Portón y caja», «Llaves en persona» o «Recepción». Escribe los códigos que pida.
  - Escribe una «Nota de check-in» (hasta 200 letras, sin códigos).
  - Marca el «Pin en el mapa» (obligatorio): toca el mapa, o usa «Usar mi ubicación actual» o «Usar enlace» (pega un enlace de Google Maps o Waze).
  - Si la casa tiene un código guardado en «Campos protegidos» que tus huéspedes no ven (por ejemplo, el de la caja de llaves sin ponerlo en la llegada), sale un aviso con «Usarlo en la llegada» («Usarla en el Wi-Fi» para la contraseña). Si hay varios, el aviso lleva a «Revisar en Campos protegidos».
  - Toca «Guardar».
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
- Solo lectura: la contraseña y los códigos guardados no se muestran; solo dice «guardada» o «guardado». El invitado ve la página sin poder cambiarla.
- Qué probar:
  - En una casa tuya, guardar un código nuevo → pide «Confirma que eres tú» y luego «Datos guardados.».
  - En una casa tuya, cambiar solo un horario y guardar → guarda sin pedir confirmación.
  - Quitar el pin y guardar → «Marca la ubicación de la casa…».
  - Escribir el código del portón en la nota → «La nota tiene un código guardado de esta casa…».
  - Llenar solo el teléfono del centro de salud → «Escribe el nombre del centro de salud, o borra su teléfono, horario y ubicación.».
  - «Usar enlace» con un enlace compartido de Google Maps que solo nombra el lugar → «Ese enlace no trae el punto exacto. Abre el mapa y toca dónde está la casa.».
  - En una casa tuya con un código de la caja de llaves guardado solo en «Campos protegidos», tocar «Usarlo en la llegada» → pide «Confirma que eres tú» y luego «Listo: tus huéspedes lo ven con el enlace de la reserva.». El método pasa a «Caja de llaves» si estaba vacío.
- Cuidado: la contraseña marcada y la nota de check-in se ven desde que el huésped abre el enlace de su reserva, también antes de llegar. El enlace de la casa solo no las muestra. Usa una casa que creaste tú para cambiar códigos.

### Guía (editor)
- URL: `/es/properties/<casa>/guide`
- Para qué sirve: armar la guía por bloques y publicarla.
- Cómo se llega: casa → pestaña «Guía».
- Cómo funciona:
  - Toca un bloque para abrirlo.
  - Arrastra los bloques para ordenarlos. «Bienvenida y check-in» está fija.
  - Crea uno propio con «+ Agregar bloque» (nombre hasta 80 letras, máximo 10 propios).
  - Mira el resultado en «Vista previa».
  - Toca «Publicar», revisa los «Avisos» y toca «Publicar ahora».
  - En «Más» están «Versiones», «Traducciones», «Datos protegidos (n)» y «Despublicar».
- Datos que muestra y de dónde vienen:
  - contenido → lo escribe el anfitrión, o borradores de IA que él aprueba
  - «N % completa», «faltan N datos» → calculado por Guidesk
  - «… de … este mes» en «Ayuda con IA» → calculado por Guidesk (el tope lo fija Guidesk staff)
- Solo lectura: el bloque «Bienvenida y check-in» no se mueve ni se oculta. El invitado solo mira.
- Qué probar:
  - Cambiar un texto → arriba dice «cambios sin publicar» y el huésped todavía ve lo anterior.
  - «Publicar» → «Publicar ahora» → «Publicaste la versión N. Los huéspedes ya la ven.».
  - Dejar un texto «Por revisar» y publicar → sale en «Quedan fuera porque necesitan revisión» y no llega al huésped.
  - Crear el bloque propio número 11 → «Puedes tener hasta 10 secciones propias.».
  - En computadora, mirar la lista de bloques → los puntos para arrastrar quedan centrados con la foto y el nombre de cada bloque.
  - En una casa tuya, «Más» → «Despublicar» → pregunta antes y luego «La guía ya no está publicada.». Vuelve a publicarla.
- Cuidado: publicar cambia de inmediato lo que ve el huésped. Si un bloque está compartido, también se publica en las otras casas (el aviso las nombra). Cambia y publica en una casa tuya. No publiques Loft Escazú: sus cambios sin publicar son parte de la prueba.

![Editor de la guía de Casa Prueba Completa](../img/guia-editor-d.jpg)

### Bloque de la guía
- URL: `/es/properties/<casa>/guide/sections/<bloque>`
- Para qué sirve: escribir el contenido de un bloque.
- Cómo se llega: casa → «Guía» → toca un bloque. En el teléfono es una página aparte; en computadora se abre al lado.
- Cómo funciona:
  - Agrega contenido en «Agregar al bloque»: «Texto», «Video», «Pasos», «Fotos», «Documento». En «Recomendaciones locales» también «Recomendación». Lo nuevo queda al final del bloque y la página baja hasta ahí.
  - El texto se guarda solo al dejar de escribir.
  - Aprueba los borradores con «Aprobar» o «Aprobar todo».
  - Oculta el bloque con «Ocultar bloque», o bórralo con «Eliminar bloque» si es propio.
  - Usa el mismo bloque en varias casas con «Compartir con otras propiedades».
  - En «Ayuda con IA»: «Entrevista ›», «Leer el anuncio ›», «Borrador ›» y «Leer un manual ›».
- Datos que muestra y de dónde vienen:
  - textos, fotos, videos → lo escribe el anfitrión
  - «Lo que los huéspedes preguntan y aún falta aquí» → calculado por Guidesk
  - borradores «Por revisar» → IA, a partir de lo que dio el anfitrión
- Solo lectura: horarios, método de acceso, códigos y nota de llegada. Se cambian en «Editar datos de la casa».
- Qué probar:
  - Subir un video de más de 90 segundos → «Archivo rechazado: el video dura más de 90 segundos».
  - Escribir algo como «la clave es 4821» → sale el aviso de código, con «Mover a un campo protegido» y «Dejar como texto».
  - Guardar una recomendación sin contestar lo del beneficio → no deja guardar.
  - Compartir un bloque entre dos casas tuyas y cambiarlo → el cambio se ve en las dos.
  - Abrir «Leer el anuncio ›», pegar solo un enlace → «No abrimos enlaces…».
- Cuidado: «Entrevista», «Leer el anuncio» y «Borrador» gastan una ayuda de IA de la casa cada una. «Leer un manual» no gasta de ese tope, pero también usa IA. «Eliminar bloque» no se puede deshacer. Límites: fotos 10 MB; documento del bloque PDF de 10 MB; manual PDF de 20 MB y 60 páginas.

### Entrevista
- URL: `/es/properties/<casa>/guide/interview`
- Para qué sirve: completar la guía contestando preguntas; la IA redacta el texto.
- Cómo se llega: casa → «Guía» → «Ayuda con IA» → «Entrevista ›».
- Cómo funciona:
  - Lee la pregunta, escribe la respuesta (hasta 2000 letras) y toca «Guardar y seguir».
  - O toca «Grabar nota de voz» (hasta 2 minutos).
  - Toca «Saltar» si no aplica.
  - El Wi-Fi es una sola pregunta, «¿Cuál es el Wi-Fi de la casa?», con «Nombre de la red» y «Contraseña».
  - El código de entrada, «¿Con qué código entran?»: elige «Caja de llaves», «Puerta» o «Portón» y el campo se llama según eso (por ejemplo, «Código de la caja de llaves»).
  - Toca «Terminar» cuando quieras.
  - Al final, «Revisar la guía».
- Datos que muestra y de dónde vienen:
  - preguntas → calculado por Guidesk (solo lo que falta)
  - respuestas → lo escribe el anfitrión
  - textos redactados → IA
- Solo lectura: Nada.
- Qué probar:
  - Contestar una pregunta → en «Tus respuestas» pasa de «Redactando…» a «En la guía».
  - Ir a la guía → el texto nuevo dice «Por revisar» y no está publicado.
  - Escribir una clave en la respuesta → «Encontramos una clave en tu respuesta», con «Guardar la clave» o «Seguir sin guardarla». Al guardarla eliges qué es; con «Otro» pregunta «¿Para qué es?».
  - Contestar el Wi-Fi en una casa tuya → en «Datos de la casa» la contraseña sale «guardada», y el huésped la ve en su bloque Wi-Fi.
  - Guardar el código de la caja de llaves o del portón en una casa tuya → en «Datos de la casa» sale «guardado» y el método se llena si estaba vacío; el huésped lo ve en «Llegada». «Llaves en persona» o «Recepción» no cambian.
  - Guardar el código de la puerta → queda un bloque en el borrador de «Bienvenida y check-in» que lo nombra; el huésped lo ve después de publicar.
  - Guardar otra vez el código de la puerta → cambia el mismo campo; el borrador sigue con un solo bloque.
  - Saltar todas → «¡Listo! No quedan preguntas por ahora.».
- Cuidado: empezar gasta una ayuda de IA de la casa. Guardar un código pide confirmar. La voz usa el micrófono: hay que dar permiso.

### Campos protegidos
- URL: `/es/properties/<casa>/guide/locked-fields`
- Para qué sirve: guardar códigos y contraseñas cifrados y ver quién los abrió.
- Cómo se llega: casa → «Guía» → «Más» → «Datos protegidos (n)».
- Cómo funciona:
  - «Agregar campo protegido»: elige «Tipo», «Nombre» y «Clave», y «Guardar».
  - «Ver» muestra la clave y la tapa sola en 60 segundos.
  - «Cambiar valor» o «Eliminar».
  - En la contraseña del Wi-Fi, marca «Mostrar la contraseña desde que el huésped abre su enlace» si quieres. Antes pregunta «El huésped verá la contraseña del Wi-Fi…».
- Datos que muestra y de dónde vienen:
  - claves → lo escribe el anfitrión
  - «Quién los vio» → actividad del equipo y de huéspedes (últimos 20)
- Solo lectura: el historial «Quién los vio».
- Qué probar:
  - Tocar «Ver» → pide confirmar, muestra la clave y «Se oculta en N s».
  - Después de verla → aparece tu nombre en «Quién los vio».
  - En una casa tuya, eliminar un campo que la guía publicada usa → avisa que los huéspedes verán un espacio vacío.
  - Entrar como «Invitado» → «Los campos protegidos solo los ven dueños y administradores.», sin «Ver».
  - Un campo con valor que ni la guía publicada ni «Datos de la casa» usan → dice «Tus huéspedes no lo ven todavía» y qué hacer:
    - si el borrador ya lo nombra → «Lo verán cuando publiques la guía.»;
    - si es un código de portón, de caja de llaves o la clave del Wi-Fi → «Usarlo en la llegada» en «Datos de la casa» (el enlace abre esa página) o agregarlo a la guía;
    - cualquier otro → agregarlo a un bloque de la guía y publicarla.
- Cuidado: agregar, ver, cambiar y eliminar piden «Confirma que eres tú». Máximo 20 veces «Ver» por hora por persona; al pasarse, se bloquea y llega un correo al dueño. Para eliminar o cambiar campos, usa una casa que creaste tú.

### Vista previa
- URL: `/es/properties/<casa>/guide/preview`
- Para qué sirve: ver la guía como la ve el huésped y probar el chat.
- Cómo se llega: casa → pestaña «Vista previa», o «Guía» → «Vista previa».
- Cómo funciona:
  - En «Ver como», elige una de tres vistas. Abre en «Huésped durante su estadía».
    - «Huésped durante su estadía»: la guía completa.
    - «Con el enlace de la casa»: solo el nombre, la foto, la zona, «Abre el enlace que te envió tu anfitrión» y «Emergencias».
    - «Huésped que ya se fue»: lo mismo, con «Esta estadía ya terminó…».
  - Cambia «Idioma» (si la guía tiene dos) y «Contenido»: «Borrador» o «Publicada».
  - Toca los bloques dentro del teléfono de muestra para abrirlos.
  - En «Probar el chat», escribe una pregunta y toca «Enviar».
- Datos que muestra y de dónde vienen:
  - guía → lo escribe el anfitrión
  - respuestas del chat de prueba → IA, con la guía publicada
- Solo lectura: todo el contenido. Los códigos salen tapados.
- Qué probar:
  - Abrir la pestaña → sale «Huésped durante su estadía», con la guía completa.
  - Elegir «Con el enlace de la casa» → no salen la llegada, los bloques, Beneficios, los extras ni el chat. La dirección de la página cambia con la vista.
  - Cambiar un texto sin publicar → se ve en «Borrador» y no en «Publicada».
  - Preguntar algo que está en la guía → responde y muestra «Bloque: …».
  - Preguntar algo que no está → «El chat no respondería esta pregunta: le pediría al huésped escribirte.» o una respuesta parecida.
  - Sin publicar la guía → «Publica la guía para probar el chat.».
- Cuidado: usa IA. Hay 30 pruebas al día por cuenta; al pasarse dice «Llegaste a las 30 pruebas de hoy…». No gasta las respuestas del mes y no le llega nada a nadie. El chat siempre usa la guía **publicada**, aunque estés viendo el borrador.

### Traducciones
- URL: `/es/properties/<casa>/guide/translations`
- Para qué sirve: revisar y corregir la traducción automática de cada texto.
- Cómo se llega: casa → «Guía» → «Más» → «Traducciones» (solo si la guía tiene dos idiomas).
- Cómo funciona:
  - Compara «Original» con «Traducción».
  - Toca «Editar» y «Guardar traducción».
  - O toca «Marcar revisada».
  - Si dice «Desactualizada: el original cambió», elige «Traducir de nuevo» o «Mantener como está».
- Datos que muestra y de dónde vienen:
  - original → lo escribe el anfitrión
  - traducción → IA, o lo que corrigió el anfitrión
- Solo lectura: el original (se cambia en la guía). Los bloques compartidos no salen aquí.
- Qué probar:
  - En una casa tuya, escribir un texto nuevo en la guía → aquí pasa de «Traduciendo…» a «Traducción automática».
  - Tocar «Marcar revisada» → pasa a «Revisada».
  - En esa casa, cambiar el original de un texto «Revisada» → pasa a «Desactualizada: el original cambió» y tu traducción no se borra.
- Cuidado: traducir usa IA, con un tope diario. Para que el huésped vea la corrección, hay que publicar.

### Versiones publicadas
- URL: `/es/properties/<casa>/guide/versions`
- Para qué sirve: ver las últimas 20 publicaciones y volver a una anterior.
- Cómo se llega: casa → «Guía» → «Más» → «Versiones».
- Cómo funciona:
  - Toca «Ver» para mirar una versión.
  - Toca «Restaurar como borrador» y confirma.
  - Revisa en la guía y publica.
- Datos que muestra y de dónde vienen:
  - número, fecha y quién publicó → calculado por Guidesk
- Solo lectura: las versiones no se editan ni se borran. El invitado solo puede «Ver».
- Qué probar:
  - En una casa tuya, publicar dos veces → salen dos versiones y la última dice «La ven los huéspedes».
  - Restaurar la anterior en esa casa → «Restauraste la versión N como borrador…» y el huésped sigue viendo la actual.
- Cuidado: restaurar reemplaza tu borrador actual. Lo que no publicaste se pierde.

### Extras de la casa
- URL: `/es/properties/<casa>/extras`
- Para qué sirve: ver y cambiar los servicios que ofreces en esa casa.
- Cómo se llega: casa → pestaña «Extras».
- Cómo funciona:
  - Cada extra es una tarjeta (una fila en el teléfono): foto, nombre, precio, qué elige el huésped y sus reglas.
  - Prende o apaga «Visible» para mostrarlo u ocultarlo en la guía. Un extra oculto dice «Oculto».
  - Toca «Editar» (o la fila, en el teléfono) para abrir la página del extra.
  - En «…»: subir o bajar, «Copiar a otras propiedades» y «Eliminar».
  - Un extra sin foto tiene «Agregar foto».
  - «Nuevo extra», arriba, abre la página de un extra nuevo para esta casa.
  - Sin extras: «Todavía no hay extras.» y «Empieza con una sugerencia»: «Recogida en el aeropuerto», «Limpieza adicional», «Compras antes de llegar», «Salida tardía».
- Datos que muestra y de dónde vienen:
  - extras, fotos y precios → lo escribe el anfitrión
- Solo lectura: para el invitado, todo: «Solo dueños y administradores pueden cambiar los extras.».
- Qué probar:
  - En un extra de una casa tuya, apagar «Visible» → dice «Oculto» y ya no sale en la guía.
  - Copiar un extra a otra casa tuya → «Copiado a 1 propiedad.» y el extra sale allá.
  - En una casa nueva sin extras, tocar «Salida tardía» → abre la página del extra ya llena.
  - Eliminar un extra de una casa que creaste tú → pregunta «¿Eliminar “…”?…» y luego «Extra eliminado.».
- Cuidado: los cambios llegan al huésped en menos de un minuto, **sin publicar**.

### Compartir
- URL: `/es/properties/<casa>/share`
- Para qué sirve: preparar el mensaje para tus huéspedes, copiar el enlace de cada reserva y conectar el televisor.
- Cómo se llega: casa → pestaña «Compartir».
- Cómo funciona:
  - Hay cuatro tarjetas, en este orden: «Mensaje automático», «Enlace de la casa», «Reservas» y «Pantalla del televisor».
  - **«Mensaje automático»** tiene tres pestañas: Airbnb, Booking.com y Vrbo.
    - En Airbnb: el mensaje en «Español» o «Inglés». Su enlace termina en `?r=` seguido de una etiqueta verde, «Código de confirmación». Toca «Copiar mensaje» y sigue los cuatro pasos de «Cómo programarlo». Debajo: «Pruébalo con una reserva.».
    - En Booking.com y Vrbo: «Usa el enlace personal de cada reserva», porque su calendario no trae el código. Booking.com pide además autorizar el dominio de la guía.
  - **«Enlace de la casa»**: el mismo para todas las reservas. Sin el código de una reserva, muestra solo la casa y Emergencias. Toca «Copiar enlace» o «Ver como huésped». Dice cuántas veces se abrió en 30 días. En «…» está «Crear un enlace nuevo».
  - **«Reservas»**: una fila por estadía próxima.
    - Una reserva de Airbnb con código, que nadie abrió, dice «Lista» y «Abre con el código de reserva». Sus «Copiar enlace» y «Mensaje» están en su «…».
    - Las demás tienen «Copiar enlace» y «Mensaje» a la vista. En «…» están «Crear enlace nuevo» y «Revocar».
    - «Mensaje» → «Preparar mensaje» arma el texto para el chat de esa reserva.
    - Abajo está el interruptor «Pedir un código de confirmación». Viene apagado.
  - **«Pantalla del televisor»**: «Muestra el QR de la guía. Cambia solo con cada reserva.». Tiene un dibujo del televisor.
    - Toca «Copiar enlace». La primera vez pide confirmar.
    - Sigue los pasos: «Abre el enlace en el navegador del televisor.» y «Déjalo en pantalla completa.». En el televisor, toca «Usar este televisor».
    - Para un marco que solo muestra fotos, agrega .png al final del enlace.
    - Después salen «Cambiar enlace» y «Pantallas conectadas: N de 5». Cada pantalla dice «Televisor» o «Solo imagen», «Conectada el …», «Vista por última vez: …» y tiene «Quitar».
    - Para otro televisor, toca «Conectar otro televisor»: «Puedes conectar un televisor hasta las …». Son 10 minutos para una pantalla.
- Datos que muestra y de dónde vienen:
  - enlaces y mensajes → calculado por Guidesk
  - estadías → calendario (iCal) o lo escribe el anfitrión
  - «Sin abrir», «Lista» o «Abierto el …», con los dispositivos y los códigos vistos → actividad de huéspedes
  - pantallas conectadas → calculado por Guidesk
- Solo lectura: los textos de los mensajes (se copian; se cambian al pegarlos). El invitado solo ve «Mensaje automático» y «Enlace de la casa», sin «…».
- Qué probar:
  - Sin guía publicada → «Publica la guía para compartirla…» y el botón «Ir a la guía».
  - Tocar «Booking.com» → sale «Usa el enlace personal de cada reserva» y el aviso del dominio.
  - Buscar la descarga del QR o el póster para imprimir → ya no existen. La dirección `/share/poster` tampoco.
  - Tocar «Ver como huésped» → abre la casa con solo su nombre, su foto y «Emergencias».
  - Tocar «Copiar enlace» en una reserva que no es de Airbnb → pide confirmar y dice «Enlace copiado». Al abrirlo el día de llegada, se ven los códigos.
  - Abrir ese enlace como huésped y recargar «Compartir» → pasa de «Sin abrir» a «Abierto el …», con «1 dispositivo».
  - En una casa tuya, tocar «Revocar» en el menú de una estadía que agregaste → el estado pasa a «Revocado» y ese enlace deja de mostrar códigos.
  - En una casa tuya, prender «Pedir un código de confirmación» → al copiar el enlace sale «Código de confirmación: …» (6 letras o números).
  - En una casa que creaste tú, tocar «Copiar enlace» en «Pantalla del televisor» → el enlace sale con `/tv/` y aparecen «Cambiar enlace» y «Pantallas conectadas: 0 de 5».
  - Abrir ese enlace en otro navegador y tocar «Usar este televisor» → en Compartir sale «Televisor», «Conectada el …».
  - Abrirlo en un segundo navegador → no se conecta hasta tocar «Conectar otro televisor».
  - En esa misma casa, tocar «Cambiar enlace» y confirmar → el enlace viejo deja de funcionar y se quitan todas las pantallas.
- Cuidado:
  - «Crear un enlace nuevo» **apaga el enlace de la casa, también en tu mensaje automático de Airbnb**. No se puede deshacer.
  - **En las casas de prueba no toques «Crear un enlace nuevo», «Crear enlace nuevo», «Revocar», «Cambiar enlace», «Quitar» una pantalla ni «Pedir un código de confirmación»:** le quitan el enlace o la guía a los demás socios. Pruébalos en una casa tuya.
  - Copiar el enlace de una estadía o del televisor, «Crear enlace nuevo», «Preparar mensaje» y «Conectar otro televisor» piden confirmar identidad.
  - «Incluir los códigos de acceso (queda registrado)». Sin marcarlo, el mensaje tapa cada código con puntos y dice que está en el enlace de estadía.
  - El enlace de estadía muestra códigos desde las 00:00 del día de llegada hasta 2 horas después de la salida, en máximo 30 dispositivos.
  - 5 códigos de confirmación malos en 15 minutos pausan el enlace y llega un correo a dueños y administradores.
  - Quien tenga el enlace del televisor abre la guía de la reserva actual. Úsalo solo en un televisor. Máximo 5 pantallas por casa.

![Compartir: el mensaje automático y el enlace de la casa](../img/compartir-d.jpg)

### Ajustes de la propiedad
- URL: `/es/properties/<casa>/settings`
- Para qué sirve: elegir a dónde llegan los pedidos de esa casa, y eliminarla.
- Cómo se llega: casa → pestaña «Ajustes».
- Cómo funciona:
  - En «Cómo te llegan los pedidos de esta casa», escribe un WhatsApp o un correo solo para esa casa y toca «Guardar».
  - Vacío: usa el de la cuenta.
  - Para borrar la casa: «Eliminar propiedad» → escribe el nombre exacto → «Eliminar».
- Datos que muestra y de dónde vienen:
  - WhatsApp y correo → lo escribe el anfitrión
  - estadías próximas en el aviso → calendario (iCal) o lo escribe el anfitrión
- Solo lectura: el teléfono de urgencias (se cambia en «Ajustes» → «Contactos y avisos»). Para el invitado, todo.
- Qué probar:
  - Escribir un teléfono sin código de país → «Escribe un número con código de país, por ejemplo +506 8888 7777.».
  - En una casa tuya, guardar vacío → «Guardado.» y dice que usa el de la cuenta.
  - En «Eliminar propiedad», escribir mal el nombre → «El nombre no coincide. Escríbelo tal como aparece.».
  - Eliminar una casa que creaste tú → abre «Propiedades eliminadas» con «Se borra en N días».
- Cuidado: eliminar pide confirmar identidad. La casa se puede restaurar por 30 días; después se borra con sus estadías, su guía y sus códigos. No elimines las tres casas de prueba.

## Día a día

### Calendario
- URL: `/es/calendar` (con `?propertyId=<casa>` abre filtrado)
- Para qué sirve: ver en un solo lugar las estadías de todas las casas.
- Cómo se llega: menú «Calendario», o la pestaña «Calendario» de una casa.
- Cómo funciona:
  - Cambia de mes con las flechas. «Hoy» sale solo cuando estás en otro mes.
  - Filtra por «Propiedad» y «Canal», o marca «Mostrar canceladas». En el teléfono están en «Filtros».
  - Con todas las casas se ve una fila por casa.
  - Con una casa elegida se ve su mes. Cada estadía es una sola barra por semana. Si dos se cruzan, van en filas distintas.
  - Cada estadía empieza con el logo de su plataforma: Airbnb, Booking.com, o una casita para Vrbo, las directas y otros canales. Las agregadas a mano dicen «Directa».
  - Una barra corta muestra el logo y el nombre si cabe. Una estadía de una noche muestra solo el logo, centrado.
  - Debajo del mes hay dos líneas de leyenda. Arriba, las plataformas: Airbnb, Booking.com y «Vrbo, directas y otros canales». Abajo, las marcas: ✓ «Abrió el enlace», ◷ «Extras por aprobar», + «Extras aprobados», ? «Puede ser un bloqueo» y ✕ «Cancelada».
  - En el teléfono es una lista por día. Cada entrada dice, por ejemplo, «Llega» y el huésped, y debajo la plataforma y la casa.
  - En computadora, pasa el mouse sobre una estadía para ver el detalle.
  - Toca una estadía para abrirla.
  - Con una casa elegida, debajo del mes salen «Próximas estadías» y «Calendarios».
  - En «Próximas estadías», cada fila dice las fechas y el huésped, y debajo la plataforma y los huéspedes. Las horas salen solo si son distintas a las de la casa.
  - Agrega una estadía: «Agregar una estadía a mano» → fechas → «Agregar estadía».
  - En cada estadía de la lista, abre «…» para ocultarla, editarla, cancelarla o quitar el nombre del huésped.
  - Conecta un calendario: «Agregar un calendario» → pega el enlace iCal → «Revisar y guardar».
- Datos que muestra y de dónde vienen:
  - estadías y plataforma → calendario (iCal) o lo escribe el anfitrión
  - marcas de extras y «Abrió el enlace» → actividad de huéspedes
- Solo lectura: el mes, y las fechas que vienen de un calendario. «Solo lectura: Guidesk no cambia fechas ni disponibilidad en tus plataformas.». El invitado no ve «Calendarios».
- Qué probar:
  - Elegir Casa Prueba Completa → cada estadía empieza con el logo de Airbnb, Booking.com o la casita, y una estadía larga sale como una barra por semana.
  - Abrir en el teléfono → cada entrada dice «Llega» o «Sale», el huésped, y debajo la plataforma y la casa.
  - Elegir una casa y agregar una estadía a mano → sale en el mes de una vez, sin recargar, con la casita y «Directa».
  - Agregar una estadía de una sola noche → su barra muestra el logo de la plataforma, sin letras cortadas.
  - Agregar una estadía con la salida antes de la entrada → «La salida debe ser después de la entrada.».
  - Agregar un enlace que no es calendario → «Ese enlace no es un calendario para exportar (iCal).».
  - En una casa tuya, conectar un iCal bueno → «Calendario de … guardado…» y las estadías salen en «Próximas estadías».
  - Tocar «Actualizar ahora» dos veces seguidas → la segunda dice «Actualizaste hace poco…» (espera 5 minutos).
  - Pasar al mes siguiente → las flechas no se mueven de lugar y aparece «Hoy».
  - Elegir Casa Brisa y cambiar a tu propio espacio de trabajo → el calendario dice «Todas las propiedades» y no queda vacío.
  - Cancelar una estadía que agregaste tú a mano → desaparece, y vuelve a salir con «Mostrar canceladas».
  - Un huésped pide un extra → la estadía muestra «N extra por aprobar».
- Cuidado: con «Todas las propiedades» no salen las estadías en lista ni los calendarios; elige una casa. «Quitar nombre» no se puede deshacer. Máximo 5 calendarios por casa, uno por canal. Se leen solos cada 3 horas. Si uno falla 24 horas seguidas, llega un correo a dueños y administradores. Los filtros quedan guardados en ese dispositivo, para cada espacio de trabajo. Si la casa elegida ya no existe, vuelve a «Todas las propiedades».

![Calendario de las tres casas de prueba](../img/calendario-d.jpg)
![Debajo del mes, con una casa elegida: sus estadías y sus calendarios](../img/calendario-casa-d.jpg)
![Calendario en el teléfono](../img/calendario-m.jpg)

### Estadía
- URL: `/es/calendar/stays/<estadía>`
- Para qué sirve: ver dónde está una reserva y actuar: fechas, huésped, enlace, código de Beneficios y extras.
- Cómo se llega: «Calendario» → toca una estadía. También desde «Inicio».
- Cómo funciona:
  - Arriba, el nombre del huésped, y debajo casa · huéspedes · canal, con una etiqueta: «Llega en N días», «Llega hoy», «En la casa · sale en N días», «Sale hoy», «Terminó el …» o «Cancelada». Sin nombre dice «Reserva de …» y «Agregar nombre».
  - Una tarjeta con llegada → noches → salida y sus horas, y el «Código de reserva» con «Copiar» cuando lo hay.
  - Toca «Editar huésped» (o «Agregar nombre») para escribir nombre (hasta 120 letras) y cantidad, y «Guardar».
  - En «Guía del huésped» ves en palabras si la abrió, con «Copiar enlace» y «Mensaje» ahí mismo (piden «Confirma que eres tú» como en Compartir). Para cambiar o desactivar el enlace, «Ir a Compartir».
  - En «Código de Beneficios» ves el código, su estado («Vigente», «Venció» o «Anulado») y «Vale hasta el …»: el día 30 después de la salida. Ya no existe «Extender»: todos los códigos duran eso sin hacer nada.
  - En «Extras», los pedidos por aprobar van primero: «Aprobar», o «Ver en Extras» para rechazarlo. Sin pedidos, una línea gris.
- Datos que muestra y de dónde vienen:
  - fechas, canal y código de reserva → calendario (iCal) o lo escribe el anfitrión
  - nombre y cantidad → calendario (iCal) o lo escribe el anfitrión
  - dispositivos y códigos vistos → actividad de huéspedes
  - código de Beneficios y «Vale hasta» → calculado por Guidesk: vale desde la reserva hasta el día 30 después de la salida
  - extras pedidos → actividad de huéspedes
- Solo lectura: fechas, canal, código de reserva y código de Beneficios. El invitado no edita al huésped, pero sí aprueba extras.
- Qué probar:
  - Escribir un nombre y guardar → «Huésped guardado.» y «Escrito por … el …».
  - En el teléfono, el nombre ocupa una sola columna y la etiqueta va debajo.
  - Una estadía que llega mañana → «Llega en 1 día»; una que sale hoy → «Sale hoy» (días en la zona horaria de la casa).
  - «Copiar enlace» en «Guía del huésped» → pide confirmar y luego «Enlace copiado».
  - Abrir una estadía actual → el código dice «Vale hasta el …» con el día 30 después de la salida, y no hay botón «Extender».
  - Abrir una estadía futura → su código ya sale «Vigente», no «Aún no empieza».
  - Entrar como «Invitado» y abrir una estadía → ve el mismo código y la misma fecha.
  - Aprobar un pedido → pasa a «Aprobado» y cambia «Total aprobado».
  - Un pedido que nadie contestó a tiempo → dice «Venció sin respuesta».
  - Abrir una estadía de una casa sin pin → «La casa no tiene su ubicación en el mapa, así que esta estadía no tiene código.».
- Cuidado: aprobar un extra se muestra de una vez al huésped en la guía.

### Preguntas
- URL: `/es/questions`
- Para qué sirve: contestar lo que el chat no supo responder y agregarlo a la guía.
- Cómo se llega: menú «Preguntas» (en el teléfono, «Más» → «Preguntas»). También desde el correo de aviso.
- Cómo funciona:
  - Mira «Pendientes (n)» o «Resueltas», y filtra por «Propiedad».
  - Las preguntas iguales salen juntas: «N veces · N casas».
  - Toca «Responder», elige el «Bloque de la guía», escribe (hasta 2000 letras) y toca «Guardar en la guía».
  - Si hay otros cambios sin publicar, puedes usar «Guardar sin publicar».
  - Si no sirve, «Descartar». También puedes marcar varias y descartarlas juntas.
- Datos que muestra y de dónde vienen:
  - preguntas → actividad de huéspedes (chat)
  - motivo «Sin información» o «Tope de respuestas» → calculado por Guidesk
  - respuesta → lo escribe el anfitrión
- Solo lectura: la pregunta y lo ya resuelto. El invitado no ve «Responder», solo «Descartar».
- Qué probar:
  - Como huésped, preguntar en el chat algo que no está en la guía → sale aquí en «Pendientes».
  - Contestarla con «Guardar en la guía», en una casa que no sea Loft Escazú → «Respuesta guardada.» con «Ver el bloque», y el huésped ya la ve.
  - Escribir una clave en la respuesta → «La respuesta parece tener un código de acceso…» con «Guardar igual».
  - Descartar dos marcadas → pregunta «¿Descartar 2 preguntas?» y luego «2 preguntas descartadas.».
- Cuidado: «Guardar en la guía» **publica la guía**, junto con cualquier otro cambio pendiente. La respuesta no le llega al huésped que preguntó; queda en la guía para la próxima vez. Las pendientes de más de 90 días dejan de salir. No se puede reabrir una ya resuelta.

### Extras: Pedidos
- URL: `/es/extras` (con `?propertyId=<casa>` abre filtrado)
- Para qué sirve: aprobar o rechazar lo que piden los huéspedes, y ver lo aprobado que falta cumplir.
- Cómo se llega: menú «Extras» (en el teléfono, «Más» → «Extras»).
- Cómo funciona:
  - «Extras» tiene tres pestañas: «Pedidos», «Lo que ofreces» e «Historial». «Pedidos» lleva el número de los que esperan respuesta.
  - Con dos casas o más, a la derecha está la lista de casas. La casa elegida sigue al cambiar de pestaña y al recargar.
  - «Nuevo extra», al lado del título, abre la página de un extra nuevo (solo dueño o administrador).
  - En «Por aprobar», cada pedido muestra la foto del extra, el día y la hora pedidos, casa · huésped · estadía, la nota, el precio y cuándo vence.
  - Toca «Aprobar» o «Rechazar». Al rechazar, elige el «Motivo»: «No disponible», «Sin cupo», «Muy tarde para organizarlo» u «Otro». Toca «Enviar rechazo».
  - En «Ya aprobados, por cumplir» están los aprobados de hoy en adelante, el más próximo primero. En su «…» está «Cancelar el pedido», con motivo: «Enviar cancelación».
  - Al lado está el mes: lo «Aprobado» en cada moneda, «Pedidos aprobados» y «Rechazados».
  - Al pie dice por dónde te llegan los pedidos, con «Cambiar», y «Guidesk no cobra comisión por los extras.».
- Datos que muestra y de dónde vienen:
  - pedidos, nota y cantidad → actividad de huéspedes
  - nombre, foto y precio → lo escribe el anfitrión (la foto es la actual del extra)
  - números del mes → calculado por Guidesk
  - «Los pedidos te llegan por WhatsApp…» → lo escribe el anfitrión en «Ajustes» → «Contactos y avisos»
- Solo lectura: lo que pidió el huésped, y por dónde te llegan los pedidos (se cambia con «Cambiar»).
- Qué probar:
  - Como huésped, pedir un extra → sale en «Por aprobar», sube el número de «Pedidos» y el del menú. Dice cuándo vence, por ejemplo «Vence mañana, 14:00».
  - Tocar «Aprobar» → «Aprobado. El huésped lo ve en la guía; el pago se coordina directo contigo.». El pedido pasa a «Ya aprobados, por cumplir» y sube «Pedidos aprobados».
  - Rechazar con «Otro» sin mensaje → no deja enviar. El mensaje acepta hasta 200 letras.
  - Cancelar un pedido que aprobaste tú, desde su «…» → «Cancelado. El huésped ve el motivo en la guía.».
  - Elegir Casa Brisa en la lista y pasar a «Historial» → sigue elegida Casa Brisa.
  - Dos personas responden el mismo pedido → la segunda ve «Alguien ya respondió esta solicitud. Recargamos la lista.».
  - Sin pedidos → «No hay pedidos por aprobar.».
- Cuidado: no se cobra nada en Guidesk y no hay comisión por extras. Un pedido sin respuesta vence solo: según las horas de anticipación del extra, o en 48 horas si no tiene fecha. Cada pedido nuevo manda un correo a las personas de «A quién avisar». Al huésped no le llega correo: lo ve en la guía.

![Pedidos de extras](../img/extras-host-m.jpg)

### Extras: Lo que ofreces
- URL: `/es/extras/catalog` (con `?propertyId=<casa>` muestra solo esa casa)
- Para qué sirve: ver y cambiar los extras de todas las casas sin salir de «Extras».
- Cómo se llega: «Extras» → «Lo que ofreces».
- Cómo funciona:
  - Cada casa sale con su nombre y «N extras», y debajo sus tarjetas. Elige una casa en la lista de arriba para ver solo esa.
  - Cada tarjeta funciona igual que en la pestaña «Extras» de una casa: «Visible», «Editar», «…» y «Agregar foto».
- Datos que muestra y de dónde vienen:
  - extras → lo escribe el anfitrión
- Solo lectura: el invitado ve las tarjetas sin «Visible», «Editar» ni «…».
- Qué probar:
  - Abrir → salen las tres casas de prueba con sus extras. Casa Prueba Completa tiene uno «Oculto».
  - Elegir una casa en la lista → solo salen sus extras.
  - Crear un extra aquí con «Nuevo extra» → sale también en la pestaña «Extras» de esa casa.
  - Sin casas → «Todavía no tienes propiedades activas.» con «Ir a Propiedades».
- Cuidado: los cambios llegan al huésped en menos de un minuto, sin publicar.

![Lo que ofreces, por casa](../img/extras-ofreces-d.jpg)

### Extras: Historial
- URL: `/es/extras/history` (con `?propertyId=<casa>` abre filtrado)
- Para qué sirve: ver todos los pedidos ya contestados o vencidos.
- Cómo se llega: «Extras» → «Historial».
- Cómo funciona:
  - Los pedidos van por el mes en que se pidieron, el más nuevo primero. Cada mes dice lo aprobado, por ejemplo «USD 85 aprobado».
  - En computadora es una tabla: «Pedido el», «Extra», «Casa y huésped», «Respuesta» y «Precio». En el teléfono es una lista.
  - La respuesta es «Aprobado», «Rechazado» (con el motivo), «Cancelado por el huésped», «Cancelado por ti» o «Venció sin respuesta».
  - Solo lo aprobado conserva su precio; lo demás sale tachado.
  - Toca «Ver más» para cargar meses anteriores.
- Datos que muestra y de dónde vienen:
  - pedidos y respuestas → actividad de huéspedes y lo que contestó el equipo
  - montos del mes → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Abrir → salen los pedidos de prueba en todos sus estados, agrupados por mes.
  - Rechazar un pedido en «Pedidos» y volver → sale aquí con «Rechazado» y el motivo.
  - Elegir una casa sin pedidos → «Todavía no hay pedidos aprobados ni rechazados.».
- Cuidado: no dice quién contestó ni cuándo.

![Historial de pedidos](../img/extras-historial-d.jpg)

### Extra (nuevo o para editar)
- URL: `/es/extras/catalog/new` para uno nuevo; `/es/extras/catalog/edit?propertyId=<casa>&extraId=<extra>` para cambiar uno.
- Para qué sirve: escribir un extra y sus reglas, y ver cómo lo verá el huésped.
- Cómo se llega: «Nuevo extra», «Editar» en una tarjeta, una sugerencia, o tocar la fila en el teléfono.
- Cómo funciona:
  - **«Qué ofreces»**: la foto («Agregar foto», «Cambiar foto», «Quitar foto»), el nombre y la descripción en el idioma del portal, el otro idioma («Sin traducir» o el texto, con su botón para editar), el «Precio» y la «Moneda». Un extra nuevo desde «Lo que ofreces» pide además la «Propiedad».
  - **«Qué elige el huésped»**: «Fecha y hora», «Solo la fecha», «Entrada temprana o salida tardía» o «Nada». Con fecha, elige las «Fechas permitidas»: «Durante la estadía» o «Desde hoy hasta la llegada (servicios de llegada)».
  - **«Reglas»**: «Lo pide al menos» («Sin anticipación», 2, 4, 12, 24, 48 o 72 horas antes), «Máximo por estadía» (1 a 10), los «Días», «Aprobar sin preguntarme» y «Visible en la guía».
  - **«Así lo ve el huésped»**: la tarjeta del extra como en la guía. En computadora sale debajo de «Qué ofreces», o como tercera columna en pantallas anchas. En el teléfono no sale.
  - Toca «Guardar»: en computadora al lado del título, en el teléfono al pie de la pantalla. «Cancelar» vuelve sin guardar.
  - Al guardar vuelve a la página de donde vino, con «Guardado. Los huéspedes ven el cambio en menos de un minuto, sin volver a publicar.».
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
  - sugerencias → texto fijo de Guidesk
- Solo lectura: para el invitado, todo: «Solo dueños y administradores pueden cambiar los extras.».
- Qué probar:
  - Guardar sin nombre → «Escribe un nombre en el idioma en que está escrito.».
  - Poner precio 0 → la vista del huésped dice «Gratis». Poner 100001 → «Escribe un precio de 0 a 100.000 con hasta dos decimales.».
  - Quitar todos los días → «Elige al menos un día.».
  - Elegir «Entrada temprana o salida tardía» → salen «Entrada temprana (el día de llegada)» y «Salida tardía (el día de salida)», y desaparece «Máximo por estadía».
  - Cambiar el nombre → la tarjeta de «Así lo ve el huésped» cambia al escribir.
  - Abrir la dirección de un extra borrado → «Este extra ya no existe.».
- Cuidado: si marcas «Aprobar sin preguntarme», los pedidos que cumplen las reglas quedan aprobados sin que los veas. Los extras siempre son opcionales: no los uses para cargos que la estadía exige.

![Editar un extra, con «Así lo ve el huésped»](../img/extra-editar-d.jpg)

### Ganancias
- URL: `/es/earnings`
- Para qué sirve: ver tu parte de lo que compran tus huéspedes y decir cómo te pagan.
- Cómo se llega: menú «Ganancias» (en el teléfono, «Más» → «Ganancias»). Solo dueño o administrador.
- Cómo funciona:
  - Elige el «Mes».
  - Revisa «Generado en …», «Próximo pago» y «Pagado en …».
  - Mira cada compra y su estado en «Compras de tus huéspedes».
  - Toca «Agregar datos de pago» o «Cambiar», elige «SINPE Móvil» o «Cuenta IBAN», y «Guardar datos de pago».
  - Mientras el comercio no pague, la compra dice «Comercio aún no paga». Cuando ya pagó, si el total no llega a ₡5 000, dice a qué mes pasa: «Pasa a enero».
- Datos que muestra y de dónde vienen:
  - compras → red de comercios (el comercio registra la compra con el código del huésped)
  - «Tu parte» y fechas → calculado por Guidesk
  - «Pagado el …» → Guidesk (staff)
  - datos de pago → lo escribe el anfitrión
- Solo lectura: compras, montos, estados y fechas. De los datos de pago solo se ven los últimos 4 dígitos.
- Qué probar:
  - Escribir un SINPE que empiece con 2 o con 7 dígitos → «Revisa el número: 8 dígitos que empiezan con 5, 6, 7 u 8.».
  - Escribir un IBAN incompleto → «Revisa el IBAN: debe ser de Costa Rica (CR y 20 dígitos) y estar completo.».
  - Guardar bien → pide confirmar y dice «Datos de pago guardados.».
  - Elegir un mes sin compras → «Tus huéspedes no compraron en la red este mes.».
  - Abrir la dirección como «Invitado» → «Solo los dueños y administradores del espacio ven las ganancias.».
- Cuidado: usa datos de prueba en staging, no tu cuenta real. Guardar manda un correo al dueño. El pago mínimo es ₡5 000; si no se llega, pasa al mes siguiente.

![Ganancias](../img/ganancias-m.jpg)

### Analítica
- URL: `/es/analytics`
- Para qué sirve: ver cuánto usan tus huéspedes la guía y qué compran.
- Cómo se llega: menú «Analítica» (en el teléfono, «Más» → «Analítica»), o «Ver analítica» en una casa.
- Cómo funciona:
  - Al lado del título, elige la casa y 7, 30 o 90 días.
  - Mira los cuatro cuadros: «Aperturas de la guía», «Estadías que la abrieron», «Preguntas respondidas» y «Tus ganancias». Van en una fila si caben; si no, dos y dos.
  - En la gráfica, pasa el mouse, el dedo o las flechas del teclado para ver el número de cada día. «Ver como tabla» los muestra todos.
  - En «Sobre qué preguntan», toca «Ver los N temas» para ver el resto.
  - Toca «N sin respuesta» para ir a «Preguntas», o «Ver pedidos» para ir a «Extras».
- Datos que muestra y de dónde vienen:
  - aperturas, preguntas, temas y «Extras» → actividad de huéspedes
  - estadías → calendario (iCal) o lo escribe el anfitrión
  - «Red de comercios» y «Donde más compran» → red de comercios
  - «Tus ganancias» (el invitado ve «Compras en la red») → calculado por Guidesk
- Solo lectura: todo.
- Qué probar:
  - Cambiar a «7 días» → cambian los números y la dirección; al recargar, el filtro sigue.
  - Abrir la guía como huésped y volver → sube la apertura de hoy («Hoy, parcial»).
  - Elegir una casa sin datos → «Nadie abrió la guía en este periodo.».
  - Achicar la ventana de la computadora → los cuadros pasan a dos y dos, nunca tres y uno.
  - Entrar como «Invitado» → no sale «Tus ganancias», sino «Compras en la red».

![Analítica: cuánto usan la guía y qué compran](../img/analitica-d.jpg)

## Ajustes de la cuenta

### Ajustes
- URL: `/es/settings`
- Para qué sirve: ir a cada sección de ajustes.
- Cómo se llega: menú «Ajustes» (en el teléfono, «Más» → «Ajustes»).
- Cómo funciona:
  - Con el nombre del espacio de trabajo: «Asistente», «Contactos y avisos», «Plan», «Equipo» y «Espacio de trabajo».
  - En «Tú»: «Mi cuenta» y «Seguridad».
  - En computadora se abre «Asistente», con la lista a la izquierda.
- Datos que muestra y de dónde vienen:
  - ninguno; solo la lista
- Solo lectura: no aplica.
- Qué probar:
  - Entrar como dueño o administrador → salen las 7 secciones.
  - Entrar como «Invitado» → no salen «Plan» ni «Equipo». Si escribe la dirección: «No tienes acceso a esta sección.».
  - Solo el dueño: en tu propio espacio, eliminarlo → «Este espacio de trabajo se va a eliminar», con la fecha y «Restaurar espacio de trabajo». Sale también en «Inicio».

![Las secciones de «Ajustes»](../img/ajustes-m.jpg)

### Asistente
- URL: `/es/settings/assistant`
- Para qué sirve: definir cómo habla el chat.
- Cómo se llega: «Ajustes» → «Asistente».
- Cómo funciona:
  - Elige el «Tono»: «Cercano» o «Formal».
  - Escribe «Instrucciones» (hasta 1000 letras).
  - Toca «Guardar ajustes».
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
- Solo lectura: para el invitado, todo.
- Qué probar:
  - Poner un enlace o un teléfono en «Instrucciones» → no guarda y dice el motivo («Tienen un enlace.», «Tienen un número de teléfono.»).
  - En tu propio espacio, cambiar a «Formal», guardar y probar el chat → le habla de usted al huésped.
  - Guardar → «Ajustes guardados.».
- Cuidado: se aplica a **todas** las casas del espacio. Pruébalo en tu propio espacio; en «Casas de prueba», no lo cambies.

### Contactos y avisos
- URL: `/es/settings/contacts`
- Para qué sirve: decir a dónde llegan los pedidos y a quién se avisa.
- Cómo se llega: «Ajustes» → «Contactos y avisos». También con «Cambiar», al pie de «Extras» → «Pedidos».
- Cómo funciona:
  - En «Teléfono para urgencias», «Pedidos por WhatsApp» o «Pedidos por correo», toca «Agregar» o «Cambiar», escribe el dato y toca «Guardar».
  - Prende o apaga los pedidos por WhatsApp y por correo con el interruptor de cada fila.
  - En «A quién avisar», elige «Todo el equipo», o «Algunas personas» y marca cuáles.
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
- Solo lectura: para el invitado, todo.
- Qué probar:
  - En tu propio espacio, cambiar un dato y guardar → «Guardado.».
  - En tu propio espacio, apagar los pedidos por WhatsApp y por correo → al pie de «Extras» dice «No tienes WhatsApp ni correo activos para los pedidos…».
  - En una cuenta sin número, prender los pedidos por WhatsApp → abre el campo del número. Al guardarlo queda prendido.
  - Guardar ese campo vacío → «Escribe el dato para activar este canal.».
- Cuidado: se aplica a **todas** las casas. En «Casas de prueba», no lo cambies: los pedidos de los demás socios dejarían de avisar. Sin teléfono para urgencias, la página de emergencias de la guía muestra tu WhatsApp. Las emergencias siempre avisan también a dueños y administradores.

![Contactos y avisos](../img/contactos-m.jpg)

### Plan
- URL: `/es/settings/plan`
- Para qué sirve: ver el plan de cada casa, las respuestas de IA del mes y lo que cuesta; el dueño cambia planes y tarjeta y compra respuestas.
- Cómo se llega: «Ajustes» → «Plan», o «Ver plan ›». Solo dueño o administrador.
- Cómo funciona:
  - Arriba hay dos cuadros. En computadora van lado a lado.
  - **«Respuestas de IA, …»** (el mes): «Quedan N», cuántas se usaron de cuántas, una barra y «Se renuevan el … Las comparten todas tus casas.».
    - La etiqueta «Quedan N» es gris por debajo del 80 %, ámbar desde el 80 % o mientras responden las respuestas extra, y roja cuando se acaban.
    - Debajo: «100 respuestas más por USD 10» y «Se usan cuando se acaban las del mes. Duran 12 meses.». El dueño ve «Comprar».
    - Con respuestas extra dice «+ N extra» y «Duran hasta el …», con «Comprar más».
  - **«Total al mes»**: el total, cuántas casas y una línea sobre el cobro. Debajo, la tarjeta: marca y últimos 4 números, o «Sin tarjeta».
    - El dueño ve «Agregar tarjeta» o «Cambiar». Se abre la página de pago y luego vuelves aquí.
  - **«Plan de cada propiedad»**: cada casa con su foto, lo que da su plan y lo que cuesta. Free dice «50 respuestas en total · USD 0». El dueño elige Free, Pro o Business en la lista de cada casa y confirma con «Cambiar plan». El administrador ve el nombre del plan.
  - **«Precio al mes, por casa»**: Free USD 0, Pro USD 5 y Business USD 10, con las respuestas de cada uno.
- Cómo se cobra:
  - Cada casa cuesta lo de su plan, por los días que estuvo en él. El día 1 de cada mes se cobran los días del mes anterior a la tarjeta.
  - Solo se cobra desde el mes que fija Guidesk. Antes de eso dice «Durante el piloto no se cobra.». Con el mes fijado dice «Cobramos desde el …», y luego «El día 1 de cada mes cobramos los días usados del mes anterior.».
  - Las respuestas extra son una compra aparte, de una vez: USD 10 por cada 100. En staging es una compra de prueba y no se cobra nada.
- Datos que muestra y de dónde vienen:
  - plan de cada casa → lo elige el dueño, o Guidesk (staff)
  - precios → Guidesk (staff)
  - marca, últimos 4 números y vencimiento de la tarjeta → la página de pago; Guidesk no ve el número
  - total → calculado por Guidesk
  - respuestas usadas → actividad de huéspedes, calculado por Guidesk
  - respuestas extra → compradas por el dueño, o regaladas por Guidesk (staff)
- Solo lectura: los precios y el límite de respuestas. Un administrador ve todo, pero solo el dueño cambia planes y tarjeta y compra respuestas.
- Qué probar:
  - En «Casas de prueba», revisar el límite → 350: 50 por tener una casa Free (Loft Escazú), 100 por Casa Brisa (Pro) y 200 por Casa Prueba Completa (Business).
  - En «Casas de prueba», ver «Total al mes» → USD 15 y «3 casas.» (cambia si otro socio agregó casas).
  - Entrar como administrador → no hay listas, ni «Comprar», ni botones de tarjeta: «Solo la persona dueña de la cuenta cambia la tarjeta y los planes.».
  - Solo el dueño: sin tarjeta, tocar «Comprar» → «Agrega una tarjeta para comprar respuestas.» y no se abre nada.
  - Solo el dueño: sin tarjeta, elegir Business → «Agrega una tarjeta para usar Pro o Business.» y el plan no cambia.
  - Solo el dueño: tocar «Agregar tarjeta» y luego «Cancelar» → «No pudimos guardar la tarjeta. Inténtalo de nuevo.».
  - Solo el dueño: elegir una tarjeta de prueba → «Tarjeta guardada.» y se ven la marca y los últimos 4 números.
  - Solo el dueño: con tarjeta, tocar «Comprar» → abre «Comprar respuestas» con «Paquetes de 100», «USD 10 cada uno», «Recibes», «Duran hasta», «Tarjeta», «Pagas hoy» y «Compra de prueba: no se cobra nada.». El botón «+» llega hasta 10 paquetes.
  - Solo el dueño: tocar «Pagar USD 10» → puede pedir tu passkey; luego «Listo, tienes 100 respuestas más» y el cuadro dice «+ 100 extra» y «Comprar más».
  - Solo el dueño: con tarjeta, pasar una casa Pro a Business → pregunta «¿Pasar … a Business?», «Cuesta USD 10 al mes y cuenta desde hoy.»; el total sube USD 5 y el límite sube 100 respuestas.
  - Solo el dueño: con tarjeta, crear una casa → hay que escoger «Plan de esta propiedad»; ninguno viene elegido.
- Cuidado:
  - Las pruebas que empiezan con **Solo el dueño:** hazlas en tu propio espacio de trabajo, donde eres el dueño.
  - **Nunca escribas una tarjeta real.** En staging la página se llama «Pasarela de prueba» y no tiene dónde escribirla.
  - «Quitar» la tarjeta solo sale, junto a «Cambiar», con todas las casas en Free.
  - Puedes abrir la página de pago 5 veces al día por cuenta, y comprar respuestas 10 veces al día.
  - Al llegar al 80 % y al 100 % de las respuestas llega un correo al dueño. Al 100 % sin respuestas extra, el chat deja de contestar con IA hasta que se renuevan.

![Plan como administrador: «Sin tarjeta» en «Casas de prueba»](../img/plan-m.jpg)
![Comprar respuestas (como dueño, en un espacio con tarjeta)](../img/plan-comprar-m.jpg)
![Confirmar un cambio de plan (como dueño)](../img/plan-cambio-m.jpg)

### Pasarela de prueba
- URL: Se abre sola desde «Plan»; la dirección vence a los 30 minutos.
- Para qué sirve: hace de página de pago mientras no hay una real.
- Cómo se llega: «Plan» → «Agregar tarjeta» o «Cambiar». Solo el dueño.
- Cómo funciona:
  - Toca una de las tres tarjetas de prueba, o «Cancelar».
- Datos que muestra y de dónde vienen:
  - las tres tarjetas → texto fijo, inventadas
- Solo lectura: todo. No hay ningún campo para escribir.
- Qué probar:
  - Solo el dueño: elegir cualquiera → vuelves a «Plan» con «Tarjeta guardada.».
  - Solo el dueño: volver atrás con el navegador y elegir otra → «No pudimos guardar la tarjeta. Inténtalo de nuevo.» y se queda la primera.
- Cuidado: pruébala en tu propio espacio de trabajo. En staging no se cobra nada con ninguna de las tres.

![La pasarela de prueba](../img/pasarela-m.jpg)

### Equipo
- URL: `/es/settings/members`
- Para qué sirve: invitar gente y cambiar sus roles.
- Cómo se llega: «Ajustes» → «Equipo». Solo dueño o administrador.
- Cómo funciona:
  - Toca «Invitar», escribe el correo, elige el rol y toca «Enviar invitación».
  - Las personas y las invitaciones pendientes están en la misma lista.
  - En «…» de una persona: «Hacer administrador», «Hacer invitado» o «Quitar».
  - En «…» de una invitación: «Reenviar» o «Revocar».
- Datos que muestra y de dónde vienen:
  - personas e invitaciones → lo escribe el anfitrión
  - «Invitación enviada, vence en N días» → calculado por Guidesk
  - «Aceptada», «Vencida» o «Revocada», en «Invitaciones anteriores» → calculado por Guidesk
- Solo lectura: el dueño no se cambia ni se quita aquí. Tampoco puedes cambiarte a ti mismo.
- Qué probar:
  - En tu propio espacio, invitar un correo tuyo de prueba → «Invitación enviada a …» y llega el correo. Al aceptar, deja de decir «Invitación enviada» y queda como una persona más.
  - Tocar «Reenviar» → llega un enlace nuevo (el plazo sigue siendo el original).
  - Tocar «Revocar» → «Invitación revocada; el enlace dejó de funcionar.» y el enlace ya no sirve.
  - Quitar a alguien que invitaste tú → pierde el acceso de inmediato.
- Cuidado: invitar, cambiar rol y quitar piden «Confirma que eres tú» y mandan correo. El enlace vence en 7 días. Límites: 3 reenvíos al día por invitación, 20 invitaciones por hora. En «Casas de prueba», no invites, cambies ni quites a nadie.

### Espacio de trabajo
- URL: `/es/settings/workspace`
- Para qué sirve: cambiar el nombre del espacio, transferirlo, salir de él o eliminarlo.
- Cómo se llega: «Ajustes» → «Espacio de trabajo».
- Cómo funciona:
  - «Nombre» → «Cambiar» → «Guardar» (hasta 80 letras).
  - «Transferir la propiedad» a un administrador.
  - «Salir», si no eres el dueño. Pregunta «¿Salir de …?» antes de sacarte.
  - «Eliminar el espacio de trabajo»: escribe su nombre y toca «Eliminar espacio de trabajo».
- Datos que muestra y de dónde vienen:
  - nombre → lo escribe el anfitrión
  - ganancias sin pagar en el aviso → red de comercios
- Solo lectura: el invitado solo puede salir. Solo el dueño transfiere, elimina o restaura.
- Qué probar:
  - Cambiar el nombre de tu propio espacio y guardar → «Nombre guardado.» y cambia arriba en el selector.
  - Solo el dueño: «Salir» está apagado: «Como dueño, primero transfiere la propiedad a un administrador.».
  - Solo el dueño: en tu propio espacio, eliminarlo y luego tocar «Restaurar espacio de trabajo» → «Espacio de trabajo restaurado.».
- Cuidado:
  - Transferir y eliminar piden «Confirma que eres tú».
  - Transferir quita la tarjeta guardada. El dueño nuevo agrega la suya.
  - **No toques «Salir» en «Casas de prueba»:** pierdes el acceso hasta que te vuelvan a invitar. Tampoco le cambies el nombre.

### Mi cuenta
- URL: `/es/settings/account`
- Para qué sirve: cambiar tu correo, prender alertas, bajar tus datos y eliminar tu cuenta.
- Cómo se llega: tu nombre con «Mi cuenta», al pie del menú (en el teléfono, «Más» → «Mi cuenta»), o «Ajustes» → «Mi cuenta».
- Cómo funciona:
  - «Correo» → «Cambiar»: escribe el «Nuevo correo» → «Enviar código» → escribe el código de 6 dígitos → «Confirmar».
  - «Alertas en este dispositivo»: «Activar», y luego «Enviar una prueba» o «Desactivar».
  - «Mis datos» → «Descargar» baja un archivo.
  - «Tus otros accesos» abre el «Panel de comercio» y, si eres del equipo, «Admin Guidesk». <!-- complete -->
  - «Tus otros accesos» abre el «Panel de comercio». <!-- partners -->
  - «Eliminar mi cuenta» al final.
- Datos que muestra y de dónde vienen:
  - correo → lo escribe el anfitrión
  - otros accesos → calculado por Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Pedir cambio de correo a otro correo tuyo → llega el código al correo nuevo (vence en 10 minutos).
  - Tocar «Descargar» → baja un archivo con tu perfil y tu actividad.
  - Tocar «Panel de comercio» → abre el panel de Soda La Ceiba.
- Cuidado:
  - Cambiar el correo y eliminar la cuenta piden «Confirma que eres tú». Si tienes passkey o app, no sirve el código por correo.
  - Cambiar el correo cierra la sesión en los otros dispositivos.
  - «Eliminar mi cuenta» te saca de todos lados y borra en 30 días. **Volver a entrar la recupera.** No deja si eres dueño de un espacio de trabajo con más gente.

### Seguridad
- URL: `/es/settings/security`
- Para qué sirve: agregar una passkey o app de autenticación y ver tus sesiones.
- Cómo se llega: «Ajustes» → «Seguridad».
- Cómo funciona:
  - Toca «Agregar passkey» y sigue los pasos de tu teléfono o navegador.
  - En «App de autenticación», toca «Activar», agrega la clave en tu app, guarda los códigos de recuperación y escribe los 6 dígitos.
  - En «Sesiones abiertas» están este dispositivo y el más reciente; «Ver las N restantes» muestra los demás. Toca «Cerrar» en uno, o «Cerrar las demás».
  - Agregar una passkey y cerrar sesiones piden «Confirma que eres tú» si entraste o confirmaste hace más de 10 minutos. Ver la lista no pide nada.
  - Abajo salen los últimos movimientos. Toca «Ver todo el registro» para ver el resto.
  - Al final está «Cerrar sesión». También está al pie del menú.
- Datos que muestra y de dónde vienen:
  - passkeys → lo agrega el anfitrión
  - dispositivos → calculado por Guidesk
- Solo lectura: los datos de cada dispositivo.
- Qué probar:
  - Agregar una passkey, salir con «Cerrar sesión» del pie del menú y entrar con ella → entra sin código por correo.
  - Entrar desde otro navegador → sale un dispositivo más. Al cerrarlo dice «Cerramos la sesión de …» y allá pide entrar otra vez.
  - Esperar más de 10 minutos y cerrar una sesión → pide «Confirma que eres tú». Con «Cancelar» no se cierra nada.
  - Quitar una passkey → pregunta antes de quitarla.
  - Activar la app de autenticación → dice «Activada» y ya no sale el botón «Activar».
- Cuidado: cada cambio de passkey o app manda un correo. Guarda los códigos de recuperación: se muestran solo al activar. Entrar desde un dispositivo nuevo también manda un correo.

![Seguridad](../img/seguridad-m.jpg)

### Registro de seguridad
- URL: `/es/settings/security-log`
- Para qué sirve: ver quién hizo qué y cuándo.
- Cómo se llega: «Ajustes» → «Seguridad» → «Ver todo el registro».
- Cómo funciona:
  - Elige «Este espacio de trabajo» o «Mi cuenta».
  - Toca «Ver más» (50 por página).
- Datos que muestra y de dónde vienen:
  - eventos → calculado por Guidesk (acciones del equipo, del sistema y de Guidesk staff)
  - Cuando el equipo de Guidesk entra a la cuenta para dar soporte, sale «Guidesk entró a tu cuenta para darte soporte: «motivo»», lo que hizo adentro con «Guidesk» como autor (nunca el nombre de la persona), y al salir «Guidesk salió de tu cuenta» o «… e hizo cambios».
- Solo lectura: todo.
- Qué probar:
  - Ver un código de la casa y volver aquí → sale «Dato protegido visto» en «Este espacio de trabajo».
  - Copiar un enlace de estadía y volver → sale «Enlace de estadía copiado».
  - Agregar una passkey y abrir «Mi cuenta» → sale «Passkey agregada», con el navegador y el lugar aproximado si se conoce.
  - Entrar como «Invitado» → «Solo el dueño y los administradores ven el registro del espacio de trabajo.».

## Direcciones viejas que solo redirigen

Al abrirlas, llevan solas a otra página.

| Dirección vieja | A dónde lleva |
|---|---|
| `/es/inbox`, `/es/inbox/copilot` | «Inicio» |
| `/es/requests` | «Extras» |
| `/es/properties/<casa>/conversations`, `/assistant`, `/explore` | «Resumen» de la casa |
| `/es/properties/<casa>/guide/uploads` | «Guía» de la casa |
| `/es/properties/<casa>/analytics` | «Analítica» filtrada |
| `/es/properties/new/listing`, `/new/duplicate`, `/new/pms` | «Nueva propiedad» |
| `/es/settings/explore`, `/es/settings/integrations` | «Ajustes» |
| `/es/settings/payouts` | «Ganancias» |
