<!-- base: https://staging.guidesk.io -->
# Portal del anfitrión

Es donde el anfitrión maneja sus casas. Pide cuenta.

- **Menú en computadora:** a la izquierda están «Inicio», «Propiedades», «Calendario», «Preguntas», «Extras», «Ganancias», «Analítica» y «Ajustes». Abajo, «Mi cuenta».
- **Menú en teléfono:** abajo están «Inicio», «Propiedades», «Calendario» y «Más». En «Más» está el resto.
- **Arriba está el espacio de trabajo.** Tócalo y elige «Demo · Guidesk» para ver la demo. Si hay una «Demo · Guidesk 2», usa esa.
- **«Confirma que eres tú»** sale antes de ver códigos, invitar gente o guardar datos de pago. Si entraste o confirmaste hace menos de 10 minutos, no sale. Es normal.

| Qué puede hacer | Dueño | Administrador | Invitado |
|---|---|---|---|
| Ver casas, guía, calendario y analítica | Sí | Sí | Sí |
| Crear, editar, publicar y eliminar casas | Sí | Sí | No |
| Ver códigos y copiar enlaces de estadía | Sí | Sí | No |
| Aprobar, rechazar o cancelar extras | Sí | Sí | Sí |
| Responder preguntas en la guía | Sí | Sí | No, solo descartar |
| Ganancias y Equipo | Sí | Sí | No |
| Plan: ver | Sí | Sí | No |
| Plan: cambiar planes y tarjeta | Sí | No | No |
| Transferir, eliminar o restaurar el espacio | Sí | No | No |

## Entrada e inicio

![Inicio: lo de hoy y lo pendiente](../img/inicio-d.jpg)

### Destino automático al entrar
- URL: `/es/start`
- Para qué sirve: solo redirige; no tiene pantalla propia.
- Cómo se llega: al entrar, o tocando el logo.
- Cómo funciona:
  - Si ya contestaste u omitiste las preguntas iniciales → «Inicio».
  - Si es tu primera vez → «Cuéntanos un poco».
  - Si tu cuenta es solo de comercio (sin espacio de trabajo) → panel de comercio.
- Datos que muestra y de dónde vienen:
  - ninguno
- Solo lectura: no aplica.
- Qué probar:
  - Tocar el logo con una cuenta ya en uso → abre «Inicio».
  - Entrar con una cuenta nueva → abre «Cuéntanos un poco».

### Cuéntanos un poco
- URL: `/es/onboarding`
- Para qué sirve: hacer 3 preguntas opcionales a una cuenta nueva para mostrarle primero lo que necesita.
- Cómo se llega: sale sola la primera vez que entras. También abre escribiendo la dirección.
- Cómo funciona:
  - Contesta «¿Cuántas propiedades administras?»: «1 o 2», «De 3 a 10» o «Más de 10».
  - Contesta «¿Usas un sistema de gestión (PMS)?». Con «Otro» aparece «¿Cuál?» (hasta 80 letras).
  - Elige «¿En qué país están tus propiedades?».
  - Toca «Continuar» u «Omitir por ahora». Las dos llevan a crear la primera casa.
- Datos que muestra y de dónde vienen:
  - respuestas → lo escribe el anfitrión
- Solo lectura: Nada.
- Qué probar:
  - Tocar «Omitir por ahora» sin contestar → abre «Crea tu primera propiedad» y las preguntas no vuelven a salir al entrar.
  - Elegir «Costa Rica» y «Continuar», y luego «A mano» → el país ya viene elegido.
  - Elegir «Otro» en PMS → aparece el campo «¿Cuál?».

### Inicio
- URL: `/es/home`
- Para qué sirve: ver de un vistazo lo de hoy y lo que está pendiente.
- Cómo se llega: menú «Inicio».
- Cómo funciona:
  - Toca un cuadro: «Llegan hoy» abre «Calendario», «Por aprobar» abre «Extras», «Sin respuesta» abre «Preguntas», «Este mes» abre «Ganancias». Debajo del número hay un dato más: la próxima llegada, cuándo vence el primer pedido, cuántas preguntas distintas hay y cuántas compras.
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
  - Aprobar un pedido pendiente en «Extras» y volver → «Por aprobar» baja en 1.
  - Tocar «Responder» en una pregunta → abre «Preguntas» en esa misma pregunta.
  - Abrir Casa Brisa, volver y ver «Tus casas» → dice «Guía al N %», y en «Por hacer» sale «Completar la guía de Casa Brisa».
  - Sin nada pendiente → «Por hacer» dice «Todo al día.».
  - Entrar como «Invitado» → no se ve el cuadro «Este mes» ni la tarea «Agregar tus datos de pago».
- Cuidado: una estadía que «Puede ser un bloqueo» no cuenta en «Llegan hoy».

## Propiedades

### Propiedades
- URL: `/es/properties`
- Para qué sirve: ver todas tus casas, su avance y el plan del mes.
- Cómo se llega: menú «Propiedades».
- Cómo funciona:
  - Toca una casa para abrir su «Resumen».
  - Con más de 6 casas salen «Buscar por nombre o zona» (no importan las tildes) y los filtros «Todas (n)» y «Guía sin terminar (n)». La demo tiene 3, así que no los verás.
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
  - Abrir la lista de la demo → se ven las 3 casas, sin buscador ni filtros.
  - Tener 2 casas Free y ninguna tarjeta → en vez de «Agregar propiedad» sale «Ya tienes 2 propiedades Free, el máximo por cuenta…» con «Ver plan ›». En la demo no sale.
  - Entrar como «Invitado» → ve las casas, pero no el botón de agregar ni el plan.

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
  - Tocar «Restaurar» → «Restauraste «…».» y la casa vuelve a la lista.
  - Restaurar una casa Free cuando ya tienes 2 Free activas → «Ya tienes 2 propiedades Free activas…» y no se restaura.
  - Sin casas eliminadas → «No tienes propiedades eliminadas.».
- Cuidado: pasados los 30 días se borra para siempre.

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
- Cuidado: con 3 casas o más puede pedir «Confirma que eres tú».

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
- Cuidado: límite de 500 filas y 2 MB. Los códigos y la contraseña del Wi-Fi no se vuelven a mostrar aquí. Al terminar la importación llega un correo a todos los dueños y administradores.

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

Toda casa tiene estas pestañas: «Resumen», «Guía», «Vista previa», «Calendario», «Extras», «Compartir» y «Ajustes». «Calendario» abre el calendario general con esa casa ya elegida; debajo del mes están sus estadías y sus calendarios conectados.

![Editor de la guía de Casa Demo Completa](../img/guia-editor-d.jpg)

![Resumen de Casa Demo Completa](../img/resumen-d.jpg)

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
  - Al final de «Datos de la casa» está «Plan» (solo lo cambia el dueño, y con tarjeta). Es el mismo de «Ajustes» → «Plan».
  - En «Compartir la guía» están «Copiar enlace», «Código QR» y «Más opciones», que abre «Compartir».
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
  - Abrir Casa Demo Completa → no sale ningún aviso, porque está al 100 %. Cambia un texto de la guía y vuelve → «Tienes cambios sin publicar», con «Revisar y publicar».
  - Crear una casa sin Wi-Fi → dice «Guía en borrador», «N de 4 listos» y «Falta agregarlo».
  - Tocar «Ver» en «Cómo entrar» → pide confirmar, muestra el código y lo tapa en 60 segundos.

### Datos de la casa
- URL: `/es/properties/<casa>/details`
- Para qué sirve: guardar horarios, Wi-Fi, forma de entrar, dirección, pin y centro de salud.
- Cómo se llega: casa → «Resumen» → «Acceso y ubicación» → «Editar». También desde el bloque «Bienvenida y check-in» de la guía. No tiene pestaña propia.
- Cómo funciona:
  - Llena «Entrada desde» y «Salida hasta».
  - Escribe la red y la contraseña del Wi-Fi. Decide si la contraseña se ve sin enlace de estadía.
  - Elige el método: «Caja de llaves», «Código de portón», «Portón y caja», «Llaves en persona» o «Recepción». Escribe los códigos que pida.
  - Escribe una «Nota de check-in» (hasta 200 letras, sin códigos).
  - Marca el «Pin en el mapa» (obligatorio).
  - Toca «Guardar».
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
- Solo lectura: la contraseña y los códigos guardados no se muestran; solo dice «guardada» o «guardado». El invitado ve la página sin poder cambiarla.
- Qué probar:
  - Guardar un código nuevo → pide «Confirma que eres tú» y luego «Datos guardados.».
  - Cambiar solo un horario y guardar → guarda sin pedir confirmación.
  - Quitar el pin y guardar → «Marca la ubicación de la casa…».
  - Escribir el código del portón en la nota → sale el aviso de que cualquiera lo vería.
  - Llenar solo el teléfono del centro de salud → «Escribe el nombre del centro de salud, o borra su teléfono, horario y ubicación.».
- Cuidado: si marcas «Mostrar la contraseña en el enlace de la propiedad, sin enlace de estadía», la ve cualquiera que tenga el QR.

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
  - «Más» → «Despublicar» → pregunta antes y luego «La guía ya no está publicada.».
- Cuidado: publicar cambia de inmediato lo que ve el huésped. Si un bloque está compartido, también se publica en las otras casas (el aviso las nombra).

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
  - Compartir un bloque con otra casa y cambiarlo → el cambio se ve en las dos.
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
  - Escribir una clave en la respuesta → «Encontramos una clave en tu respuesta», con «Guardar la clave» o «Seguir sin guardarla».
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
  - En la contraseña del Wi-Fi, marca «Mostrar a cualquiera con el enlace de la guía» si quieres.
- Datos que muestra y de dónde vienen:
  - claves → lo escribe el anfitrión
  - «Quién los vio» → actividad del equipo y de huéspedes (últimos 20)
- Solo lectura: el historial «Quién los vio».
- Qué probar:
  - Tocar «Ver» → pide confirmar, muestra la clave y «Se oculta en N s».
  - Después de verla → aparece tu nombre en «Quién los vio».
  - Eliminar un campo que la guía publicada usa → avisa que los huéspedes verán un espacio vacío.
  - Entrar como «Invitado» → «Los campos protegidos solo los ven dueños y administradores.», sin «Ver».
- Cuidado: agregar, ver, cambiar y eliminar piden «Confirma que eres tú». Máximo 20 veces «Ver» por hora por persona; al pasarse, se bloquea y llega un correo al dueño.

### Vista previa
- URL: `/es/properties/<casa>/guide/preview`
- Para qué sirve: ver la guía como la ve el huésped y probar el chat.
- Cómo se llega: casa → pestaña «Vista previa», o «Guía» → «Vista previa».
- Cómo funciona:
  - En «Ver como», elige «Huésped durante su estadía», «Cualquiera con el QR de la casa» o «Huésped que ya se fue».
  - Cambia «Idioma» (si la guía tiene dos) y «Contenido»: «Borrador» o «Publicada».
  - Toca los bloques dentro del teléfono de muestra para abrirlos.
  - En «Probar el chat», escribe una pregunta y toca «Enviar».
- Datos que muestra y de dónde vienen:
  - guía → lo escribe el anfitrión
  - respuestas del chat de prueba → IA, con la guía publicada
- Solo lectura: todo el contenido. Los códigos salen tapados.
- Qué probar:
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
  - Escribir un texto nuevo en la guía → aquí pasa de «Traduciendo…» a «Traducción automática».
  - Tocar «Marcar revisada» → pasa a «Revisada».
  - Cambiar el original de un texto «Revisada» → pasa a «Desactualizada: el original cambió» y tu traducción no se borra.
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
  - Publicar dos veces → salen dos versiones y la última dice «La ven los huéspedes».
  - Restaurar la anterior → «Restauraste la versión N como borrador…» y el huésped sigue viendo la actual.
- Cuidado: restaurar reemplaza tu borrador actual. Lo que no publicaste se pierde.

### Extras de la casa
- URL: `/es/properties/<casa>/extras`
- Para qué sirve: definir los servicios que ofreces en esa casa y su precio.
- Cómo se llega: casa → pestaña «Extras». También en «Extras» → «Lo que ofreces».
- Cómo funciona:
  - Toca «Agregar un extra» (arriba a la derecha en computadora, debajo de la lista en el teléfono), o una sugerencia: «Recogida en el aeropuerto», «Limpieza adicional», «Compras antes de llegar», «Salida tardía».
  - Escribe nombre, precio y moneda.
  - Elige qué pide el huésped: sin fecha, fecha, fecha y hora, entrada temprana o salida tardía.
  - Define horas de anticipación, días y máximo por estadía.
  - Toca «Guardar».
  - Para cambiar uno, toca «Editar» en computadora, o la fila en el teléfono.
  - En «…»: «Ocultar», subir o bajar, «Copiar a otras propiedades», «Eliminar».
- Datos que muestra y de dónde vienen:
  - extras y precios → lo escribe el anfitrión
- Solo lectura: para el invitado, todo.
- Qué probar:
  - Guardar sin nombre → «Escribe un nombre en el idioma en que está escrito.».
  - Poner precio 0 → sale «Gratis». Poner 100001 → «Escribe un precio de 0 a 100.000 con hasta dos decimales.».
  - Poner 721 horas de anticipación → «Escribe horas enteras de 0 a 720.».
  - Copiar a otra casa → «Copiado a 1 propiedad.» y el extra sale allá.
  - Tocar «Ocultar» → dice «Oculto» y ya no sale en la guía.
- Cuidado: los cambios llegan al huésped en menos de un minuto, **sin publicar**. Si marcas «Confirmar automáticamente…», los pedidos quedan aprobados sin que los veas.

![Compartir: el enlace de la casa y los de cada estadía](../img/compartir-d.jpg)

### Compartir
- URL: `/es/properties/<casa>/share`
- Para qué sirve: obtener el enlace, el QR y los mensajes para tus huéspedes.
- Cómo se llega: casa → pestaña «Compartir».
- Cómo funciona:
  - En «Enlace de la casa», toca «Copiar enlace», o «Ver como huésped» para abrirlo. Es el mismo para todos.
  - Baja el QR con «Descargar QR» (PNG o SVG), o toca «Imprimir póster».
  - En «…» está «Crear un enlace nuevo».
  - En «Enlaces por estadía», toca «Copiar enlace» en la reserva. En su «…» están «Crear enlace nuevo» y «Revocar».
  - Con «Mensaje» → «Preparar mensaje» armas el texto para el chat de esa reserva.
  - Si quieres más seguridad, prende «Pedir un código de confirmación».
  - En «Mensaje para cada reserva», cópialo en español o inglés. Al lado están los pasos para programarlo en Airbnb, Booking.com y Vrbo.
- Datos que muestra y de dónde vienen:
  - enlaces, QR y mensajes → calculado por Guidesk
  - estadías → calendario (iCal) o lo escribe el anfitrión
  - «Sin abrir» o «Abierto», con el día, los dispositivos y los códigos vistos → actividad de huéspedes
- Solo lectura: los textos de los mensajes (se copian; se cambian al pegarlos). El invitado no ve la lista de estadías ni puede crear enlaces nuevos.
- Qué probar:
  - Sin guía publicada → «Publica la guía para compartirla…» y el botón «Ir a la guía».
  - Tocar «Ver como huésped» → abre la guía con los códigos bloqueados.
  - Tocar «Copiar enlace» en una estadía → pide confirmar y dice «Enlace copiado». Al abrirlo el día de llegada, se ven los códigos.
  - Abrir ese enlace como huésped y recargar «Compartir» → pasa de «Sin abrir» a «Abierto», con la fecha y «1 dispositivo».
  - Tocar «Revocar» en el menú de una estadía → el estado pasa a «Revocado» y ese enlace deja de mostrar códigos.
  - Prender «Pedir un código de confirmación» → al copiar el enlace sale «Código de confirmación: …» (6 letras o números).
- Cuidado:
  - «Crear un enlace nuevo» **apaga el enlace y los QR ya impresos**. No se puede deshacer.
  - Copiar el enlace de una estadía, «Crear enlace nuevo» y «Preparar mensaje» piden confirmar identidad.
  - «Incluir los códigos de acceso» queda en el registro.
  - El enlace de estadía muestra códigos desde las 00:00 del día de llegada hasta 2 horas después de la salida, en máximo 10 dispositivos.
  - 5 códigos de confirmación malos en 15 minutos pausan el enlace y llega un correo a dueños y administradores.

### Póster
- URL: `/es/properties/<casa>/share/poster`
- Para qué sirve: imprimir un póster con el QR para la casa.
- Cómo se llega: casa → «Compartir» → «Imprimir póster».
- Cómo funciona:
  - Escribe, si quieres, el «Nombre de la red wifi» (hasta 40 letras).
  - Toca «Imprimir» y elige Carta o A4.
- Datos que muestra y de dónde vienen:
  - nombre y foto → lo escribe el anfitrión
  - QR → calculado por Guidesk
- Solo lectura: el nombre, la foto y los textos.
- Qué probar:
  - Escribir la red → sale «Wi-Fi: …» en el póster. Al recargar, el campo queda vacío (no se guarda).
  - Escanear el QR con el teléfono → abre la guía pública.
  - Tocar «Imprimir» → abre la ventana de impresión con solo el póster.
- Cuidado: si después creas un enlace nuevo, este QR impreso deja de servir. Si la guía no está publicada, la página sale vacía.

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
  - Guardar vacío → «Guardado.» y dice que usa el de la cuenta.
  - En «Eliminar propiedad», escribir mal el nombre → «El nombre no coincide. Escríbelo tal como aparece.».
  - Eliminar una casa de prueba → abre «Propiedades eliminadas» con «Se borra en N días».
- Cuidado: eliminar pide confirmar identidad. La casa se puede restaurar por 30 días; después se borra con sus estadías, su guía y sus códigos.

## Día a día

![Calendario de las tres casas demo](../img/calendario-d.jpg)

![Debajo del mes, con una casa elegida: sus estadías y sus calendarios](../img/calendario-casa-d.jpg)

![Calendario en el teléfono](../img/calendario-m.jpg)
![Pedidos de extras](../img/extras-host-m.jpg)
![Ganancias](../img/ganancias-m.jpg)

### Calendario
- URL: `/es/calendar` (con `?propertyId=<casa>` abre filtrado)
- Para qué sirve: ver en un solo lugar las estadías de todas las casas.
- Cómo se llega: menú «Calendario», o la pestaña «Calendario» de una casa.
- Cómo funciona:
  - Cambia de mes con las flechas. «Hoy» sale solo cuando estás en otro mes.
  - Filtra por «Propiedad» y «Canal», o marca «Mostrar canceladas». En el teléfono están en «Filtros».
  - Con una casa elegida se ve como mes; con todas, una fila por casa. En el teléfono es una lista por día.
  - En computadora, pasa el mouse sobre una estadía para ver el detalle.
  - Toca una estadía para abrirla.
  - Con una casa elegida, debajo del mes salen «Próximas estadías» y «Calendarios».
  - Agrega una estadía: «Agregar una estadía a mano» → fechas → «Agregar estadía».
  - En cada estadía de la lista, abre «…» para ocultarla, editarla, cancelarla o quitar el nombre del huésped.
  - Conecta un calendario: «Agregar un calendario» → pega el enlace iCal → «Revisar y guardar».
- Datos que muestra y de dónde vienen:
  - estadías → calendario (iCal) o lo escribe el anfitrión
  - marcas de extras y «Abrió el enlace» → actividad de huéspedes
- Solo lectura: el mes, y las fechas que vienen de un calendario. «Solo lectura: Guidesk no cambia fechas ni disponibilidad en tus plataformas.». El invitado no ve «Calendarios».
- Qué probar:
  - Elegir una casa y agregar una estadía a mano → sale en el mes de una vez, sin recargar.
  - Agregar una estadía con la salida antes de la entrada → «La salida debe ser después de la entrada.».
  - Agregar un enlace que no es calendario → «Ese enlace no es un calendario para exportar (iCal).».
  - Conectar un iCal bueno → «Calendario de … guardado…» y las estadías salen en «Próximas estadías».
  - Tocar «Actualizar ahora» dos veces seguidas → la segunda dice «Actualizaste hace poco…» (espera 5 minutos).
  - Pasar al mes siguiente → las flechas no se mueven de lugar y aparece «Hoy».
  - Cancelar una estadía hecha a mano → desaparece, y vuelve a salir con «Mostrar canceladas».
  - Un huésped pide un extra → la estadía muestra «N extra por aprobar».
- Cuidado: con «Todas las propiedades» no salen las estadías en lista ni los calendarios; elige una casa. «Quitar nombre» no se puede deshacer. Máximo 5 calendarios por casa, uno por canal. Se leen solos cada 3 horas. Si uno falla 24 horas seguidas, llega un correo a dueños y administradores. Los filtros quedan guardados en ese dispositivo.

### Estadía
- URL: `/es/calendar/stays/<estadía>`
- Para qué sirve: ver todo sobre una reserva: fechas, huésped, enlace, código de Beneficios y extras.
- Cómo se llega: «Calendario» → toca una estadía. También desde «Inicio».
- Cómo funciona:
  - Toca «Editar huésped» para escribir nombre (hasta 120 letras) y cantidad, y «Guardar».
  - Toca «Copiar enlace o mensaje en Compartir» para ir a la página de enlaces.
  - En «Código de Beneficios», toca «Extender» para alargar su fecha.
  - En «Servicios», aprueba un pedido con «Aprobar», o toca «Abrir en Extras» para rechazarlo.
- Datos que muestra y de dónde vienen:
  - fechas, canal y código de reserva → calendario (iCal) o lo escribe el anfitrión
  - nombre y cantidad → calendario (iCal) o lo escribe el anfitrión
  - dispositivos y códigos vistos → actividad de huéspedes
  - código de Beneficios → calculado por Guidesk
  - extras pedidos → actividad de huéspedes
- Solo lectura: fechas, canal y código de reserva. El invitado no edita al huésped ni extiende el código, pero sí aprueba extras.
- Qué probar:
  - Escribir un nombre y guardar → «Huésped guardado.» y «Escrito por … el …».
  - Tocar «Extender» y elegir un día → solo acepta del día después de la salida hasta 30 días más. Al guardar: «Listo: el código vale hasta el …».
  - Tocar «Quitar la extensión» → vuelve a valer hasta el día de salida.
  - Aprobar un pedido → pasa a «Aprobado» y cambia «Total aprobado».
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
  - Contestarla con «Guardar en la guía» → «Respuesta guardada.» con «Ver el bloque», y el huésped ya la ve.
  - Escribir una clave en la respuesta → «La respuesta parece tener un código de acceso…» con «Guardar igual».
  - Descartar dos marcadas → pregunta «¿Descartar 2 preguntas?» y luego «2 preguntas descartadas.».
- Cuidado: «Guardar en la guía» **publica la guía**, junto con cualquier otro cambio pendiente. La respuesta no le llega al huésped que preguntó; queda en la guía para la próxima vez. Las pendientes de más de 90 días dejan de salir. No se puede reabrir una ya resuelta.

### Extras: Pedidos
- URL: `/es/extras`
- Para qué sirve: aprobar o rechazar lo que piden los huéspedes.
- Cómo se llega: menú «Extras» (en el teléfono, «Más» → «Extras»).
- Cómo funciona:
  - En «Por aprobar», toca «Aprobar» o «Rechazar». Con dos o más casas, puedes filtrar por casa.
  - Al rechazar, elige el «Motivo»: «No disponible», «Sin cupo», «Muy tarde para organizarlo» u «Otro». Toca «Enviar rechazo».
  - Toca «Historial» para ver los aprobados y rechazados. En el teléfono está debajo de la lista.
  - Un pedido aprobado se puede «Cancelar», con motivo: «Enviar cancelación».
- Datos que muestra y de dónde vienen:
  - pedidos, nota y cantidad → actividad de huéspedes
  - nombre y precio → lo escribe el anfitrión (catálogo)
  - «Este mes» → calculado por Guidesk
  - «Los pedidos te llegan por WhatsApp al …» → lo escribe el anfitrión en «Ajustes» → «Contactos y avisos»
- Solo lectura: lo que pidió el huésped, y por dónde te llegan los pedidos (se cambia con «Cambiar en Ajustes»).
- Qué probar:
  - Como huésped, pedir un extra → sale en «Por aprobar» y sube el número de «Pedidos». Dice cuándo vence: «Vence 17 dic», o la hora si es hoy.
  - Tocar «Aprobar» → «Aprobado. El huésped lo ve en la guía; el pago se coordina directo contigo.».
  - Rechazar con «Otro» sin mensaje → no deja enviar. El mensaje acepta hasta 200 letras.
  - Dos personas responden el mismo pedido → la segunda ve «Alguien ya respondió esta solicitud. Recargamos la lista.».
- Cuidado: no se cobra nada en Guidesk y no hay comisión por extras. Un pedido sin respuesta vence solo: según las horas de anticipación del extra, o en 48 horas si no tiene fecha. Cada pedido nuevo manda un correo a las personas de «A quién avisar». Al huésped no le llega correo: lo ve en la guía.

### Extras: Lo que ofreces
- URL: `/es/extras/catalog`
- Para qué sirve: editar los extras de cualquier casa sin salir de «Extras».
- Cómo se llega: «Extras» → «Lo que ofreces».
- Cómo funciona:
  - Elige la casa en la lista de arriba.
  - El resto funciona igual que «Extras de la casa».
- Datos que muestra y de dónde vienen:
  - extras → lo escribe el anfitrión
- Solo lectura: para el invitado, todo: «Solo dueños y administradores pueden cambiar los extras.».
- Qué probar:
  - Cambiar de casa → la lista cambia a los extras de esa casa.
  - Crear un extra aquí → sale también en la pestaña «Extras» de la casa.
  - Sin casas → «Todavía no tienes propiedades activas.».
- Cuidado: los cambios llegan al huésped en menos de un minuto, sin publicar.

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

![Analítica: cuánto usan la guía y qué compran](../img/analitica-d.jpg)

### Analítica
- URL: `/es/analytics`
- Para qué sirve: ver cuánto usan tus huéspedes la guía y qué compran.
- Cómo se llega: menú «Analítica» (en el teléfono, «Más» → «Analítica»), o «Ver analítica» en una casa.
- Cómo funciona:
  - Al lado del título, elige la casa y 7, 30 o 90 días.
  - Mira los cuatro cuadros: «Aperturas de la guía», «Estadías que la abrieron», «Preguntas respondidas» y «Tus ganancias».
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
  - Entrar como «Invitado» → no sale «Tus ganancias», sino «Compras en la red».

## Ajustes de la cuenta

![Las secciones de «Ajustes»](../img/ajustes-m.jpg)
![Contactos y avisos](../img/contactos-m.jpg)
![Seguridad](../img/seguridad-m.jpg)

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
  - Entrar como dueño → salen las 7 secciones.
  - Entrar como «Invitado» → no salen «Plan» ni «Equipo». Si escribe la dirección: «No tienes acceso a esta sección.».
  - Con el espacio de trabajo por eliminarse → «Este espacio de trabajo se va a eliminar», con la fecha y «Restaurar espacio de trabajo». Sale también en «Inicio».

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
  - Cambiar a «Formal», guardar y probar el chat → le habla de usted al huésped.
  - Guardar → «Ajustes guardados.».
- Cuidado: se aplica a **todas** las casas.

### Contactos y avisos
- URL: `/es/settings/contacts`
- Para qué sirve: decir a dónde llegan los pedidos y a quién se avisa.
- Cómo se llega: «Ajustes» → «Contactos y avisos». También con «Cambiar en Ajustes», en «Extras».
- Cómo funciona:
  - En «Teléfono para urgencias», «Pedidos por WhatsApp» o «Pedidos por correo», toca «Agregar» o «Cambiar», escribe el dato y toca «Guardar».
  - Prende o apaga los pedidos por WhatsApp y por correo con el interruptor de cada fila.
  - En «A quién avisar», elige «Todo el equipo», o «Algunas personas» y marca cuáles.
- Datos que muestra y de dónde vienen:
  - todo → lo escribe el anfitrión
- Solo lectura: para el invitado, todo.
- Qué probar:
  - Cambiar un dato y guardar → «Guardado.».
  - Apagar los pedidos por WhatsApp y por correo → en «Extras» dice que no tienes WhatsApp ni correo activos. Vuelve a prenderlos.
  - En una cuenta sin número, prender los pedidos por WhatsApp → abre el campo del número. Al guardarlo queda prendido.
  - Guardar ese campo vacío → «Escribe el dato para activar este canal.».
- Cuidado: se aplica a **todas** las casas. Sin teléfono para urgencias, la página de emergencias de la guía muestra tu WhatsApp. Las emergencias siempre avisan también a dueños y administradores.

### Plan
- URL: `/es/settings/plan`
- Para qué sirve: elegir el plan de cada casa, guardar la tarjeta y ver las respuestas de IA del mes.
- Cómo se llega: «Ajustes» → «Plan», o «Ver plan ›». Solo dueño o administrador.
- Cómo funciona:
  - Arriba, revisa «Total al mes», «Respuestas de IA» («… de …» y cuándo se renuevan) y la tarjeta.
  - En «Plan de cada propiedad», elige Free, Pro o Business en la lista de cada casa. Te dice el precio y pide confirmar con «Cambiar plan». Puede pedir tu passkey.
  - En la tarjeta, toca «Agregar tarjeta» o «Cambiar». Se abre la página de pago y luego vuelves aquí. Puede pedir tu passkey.
  - Para tener más respuestas: «Recargas» → «Cómo pedirlas».
  - Abre «Cómo se calcula»: tiene el estimado del mes, que cuenta los días de cada plan, y qué cuenta como respuesta.
- Datos que muestra y de dónde vienen:
  - plan de cada casa → lo elige el dueño, o Guidesk (staff)
  - precios y recargas → Guidesk (staff)
  - marca, últimos 4 números y vencimiento de la tarjeta → la página de pago; Guidesk no ve el número
  - total y estimado del mes → calculado por Guidesk
  - respuestas usadas → actividad de huéspedes, calculado por Guidesk
- Solo lectura: los precios, el límite de respuestas y las recargas. Un administrador ve todo, pero solo el dueño cambia planes y tarjeta.
- Qué probar:
  - Revisar el límite → 50 si tienes alguna Free, más 100 por cada Pro y 200 por cada Business (salvo un límite acordado).
  - Sin tarjeta, elegir Business → «Agrega una tarjeta para usar Pro o Business.» y el plan no cambia.
  - Tocar «Agregar tarjeta» y luego «Cancelar» → «No pudimos guardar la tarjeta. Inténtalo de nuevo.».
  - Elegir una tarjeta de prueba → «Tarjeta guardada.» y se ven la marca y los últimos 4 números.
  - Con tarjeta, pasar una casa Pro a Business → el total sube USD 5 y el límite sube 100 respuestas.
  - Con tarjeta, crear una casa → hay que escoger «Plan de esta propiedad»; ninguno viene elegido.
  - Entrar como administrador → no hay listas ni botones: «Solo la persona dueña de la cuenta cambia la tarjeta y los planes.».
  - Ver el total → abajo dice «Durante el piloto no se cobra.». En «Cómo se calcula» dice además «Te avisamos 30 días antes de empezar a cobrar.».
- Cuidado:
  - **Nunca escribas una tarjeta real.** En staging la página se llama «Pasarela de prueba» y no tiene dónde escribirla.
  - Nada se cobra: dura el piloto, y una cuenta demo no se cobra nunca. Por eso la tarjeta que «lo rechaza» también se guarda y no muestra ninguna falla.
  - «Quitar» solo sale, junto a «Cambiar», con todas las casas en Free. Como la cuenta admite 2 casas Free, con las tres de la demo no sale. Sí puedes cambiar la tarjeta.
  - Puedes abrir la página de pago 5 veces al día por cuenta.
  - Al llegar al 80 % y al 100 % de las respuestas llega un correo al dueño. Al 100 % sin recargas, el chat deja de contestar con IA hasta el día 1.

![Plan de cada casa](../img/plan-m.jpg)
![Confirmar un cambio de plan](../img/plan-cambio-m.jpg)
![La página de pago de staging](../img/pasarela-m.jpg)

### Pasarela de prueba
- URL: Se abre sola desde «Plan»; la dirección vence a los 30 minutos.
- Para qué sirve: hace de página de pago mientras no hay una real.
- Cómo se llega: «Plan» → «Agregar tarjeta» o «Cambiar».
- Cómo funciona:
  - Toca una de las tres tarjetas de prueba, o «Cancelar».
- Datos que muestra y de dónde vienen:
  - las tres tarjetas → texto fijo, inventadas
- Solo lectura: todo. No hay ningún campo para escribir.
- Qué probar:
  - Elegir cualquiera → vuelves a «Plan» con «Tarjeta guardada.».
  - Volver atrás con el navegador y elegir otra → «No pudimos guardar la tarjeta. Inténtalo de nuevo.» y se queda la primera.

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
  - Invitar un correo tuyo de prueba → «Invitación enviada a …» y llega el correo. Al aceptar, deja de decir «Invitación enviada» y queda como una persona más.
  - Tocar «Reenviar» → llega un enlace nuevo (el plazo sigue siendo el original).
  - Tocar «Revocar» → «Invitación revocada; el enlace dejó de funcionar.» y el enlace ya no sirve.
  - Quitar a alguien → pierde el acceso de inmediato.
- Cuidado: invitar, cambiar rol y quitar piden «Confirma que eres tú» y mandan correo. El enlace vence en 7 días. Límites: 3 reenvíos al día por invitación, 20 invitaciones por hora.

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
  - Cambiar el nombre y guardar → «Nombre guardado.» y cambia arriba en el selector.
  - Entrar como dueño → «Salir» está apagado: «Como dueño, primero transfiere la propiedad a un administrador.».
  - En un espacio de prueba que no sea la demo, eliminarlo y luego tocar «Restaurar espacio de trabajo» → «Espacio de trabajo restaurado.».
- Cuidado:
  - Transferir y eliminar piden «Confirma que eres tú».
  - Transferir quita la tarjeta guardada. El dueño nuevo agrega la suya.
  - No elimines el espacio principal de la prueba: todo el equipo recibe un correo y pierde el acceso.

### Mi cuenta
- URL: `/es/settings/account`
- Para qué sirve: cambiar tu correo, prender alertas, bajar tus datos y eliminar tu cuenta.
- Cómo se llega: «Mi cuenta» en el menú, o «Ajustes» → «Mi cuenta».
- Cómo funciona:
  - «Correo» → «Cambiar»: escribe el «Nuevo correo» → «Enviar código» → escribe el código de 6 dígitos → «Confirmar».
  - «Alertas en este dispositivo»: «Activar», y luego «Enviar una prueba» o «Desactivar».
  - «Mis datos» → «Descargar» baja un archivo.
  - «Tus otros accesos» abre el «Panel de comercio» y, si eres del equipo, «Admin Guidesk».
  - «Eliminar mi cuenta» al final.
- Datos que muestra y de dónde vienen:
  - correo → lo escribe el anfitrión
  - otros accesos → calculado por Guidesk
- Solo lectura: Nada.
- Qué probar:
  - Pedir cambio de correo a otro correo tuyo → llega el código al correo nuevo (vence en 10 minutos).
  - Tocar «Descargar» → baja un archivo con tu perfil y tu actividad.
  - Tocar «Panel de comercio» → abre el panel de los comercios demo.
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
- Datos que muestra y de dónde vienen:
  - passkeys → lo agrega el anfitrión
  - dispositivos → calculado por Guidesk
- Solo lectura: los datos de cada dispositivo.
- Qué probar:
  - Agregar una passkey, salir y entrar con ella → entra sin código por correo.
  - Entrar desde otro navegador → sale un dispositivo más. Al cerrarlo dice «Cerramos la sesión de …» y allá pide entrar otra vez.
  - Esperar más de 10 minutos y cerrar una sesión → pide «Confirma que eres tú». Con «Cancelar» no se cierra nada.
  - Quitar una passkey → pregunta antes de quitarla.
  - Activar la app de autenticación → dice «Activada» y ya no sale el botón «Activar».
- Cuidado: cada cambio de passkey o app manda un correo. Guarda los códigos de recuperación: se muestran solo al activar. Entrar desde un dispositivo nuevo también manda un correo.

### Registro de seguridad
- URL: `/es/settings/security-log`
- Para qué sirve: ver quién hizo qué y cuándo.
- Cómo se llega: «Ajustes» → «Seguridad» → «Ver todo el registro».
- Cómo funciona:
  - Elige «Este espacio de trabajo» o «Mi cuenta».
  - Toca «Ver más» (50 por página).
- Datos que muestra y de dónde vienen:
  - eventos → calculado por Guidesk (acciones del equipo, del sistema y de Guidesk staff)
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
