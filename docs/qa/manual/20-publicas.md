<!-- base: https://staging.guidesk.io -->
# Páginas públicas y entrada

No piden cuenta. Sirven para conocer Guidesk, entrar y crear la cuenta.

![Página pública, con «Ver una guía de ejemplo»](../img/publica-d.jpg)

## Páginas públicas

### Página pública
- URL: `/es`
- Para qué sirve: presenta Guidesk a los anfitriones y los lleva a crear su cuenta.
- Cómo se llega: abre la dirección del sitio, o toca el logo desde las páginas públicas y de entrada.
- Cómo funciona:
  - El menú de arriba baja a cada sección: «La guía» (`#guide`), «Asistente» (`#assistant`), «Extras» (`#extras`) y «Planes» (`#plans`).
  - «Entrar» y «Empieza gratis» llevan a `/es/sign-in`.
  - Junto a «Empieza gratis», arriba, «Ver una guía de ejemplo ›» abre en otra pestaña la guía de «Casa de ejemplo», como la ve un huésped durante su estadía. Está explicada en la parte del huésped, «Guía de ejemplo».
  - Más abajo están las secciones «La guía. En cualquier teléfono.», «Pregunta lo que sea. A las 3 a. m. también.», «Extras que se ofrecen solos.», «Sabes qué preguntan. Y qué ya se resolvió.», «Tres pasos.», «Elige tu plan.» y «Prepara tu primera guía hoy.».
  - El pie tiene «Privacidad», «Términos», «Para comercios» y el cambio de idioma «Español · English».
- Datos que muestra y de dónde vienen:
  - Textos, imágenes, chat y gráfico «Lo más preguntado · ejemplo» → texto fijo (son ejemplos, no datos reales)
  - Precios y límites de la tabla de planes → calculado por Guidesk (salen de las mismas reglas que usa el producto)
  - Adónde lleva «Ver una guía de ejemplo» → lo configura el equipo Guidesk para cada ambiente. Es el enlace de estadía de la guía de ejemplo
- Solo lectura: todo.
- Qué probar:
  - Toca «Planes» en el menú → la página baja a «Elige tu plan.».
  - Revisa los precios → Free US$0, Pro US$5 y Business US$10 «al mes por propiedad».
  - Revisa los límites → Free «Hasta 2» propiedades por cuenta y 50 respuestas de IA al mes por cuenta; Pro 100 y Business 200 respuestas al mes por propiedad, propiedades «Sin límite».
  - Busca un botón para comprar Pro o Business → no existe; solo la columna Free tiene «Empieza gratis».
  - Toca «English» en el pie → la misma página en inglés.
  - Ábrela en un teléfono → cada plan sale en su propia tarjeta y nada se desliza hacia los lados.
  - Toca «Para comercios» en el pie → abre la entrada de los comercios.
  - Toca «Ver una guía de ejemplo» → se abre otra pestaña con «Abriendo tu guía…» y luego la guía de «Casa de ejemplo».
  - Con la página en «English», toca «See an example guide» → la guía de ejemplo abre en inglés.
- Cuidado: si «Ver una guía de ejemplo» no aparece, el enlace de ejemplo no está configurado en staging. Repórtalo.

### Política de privacidad
- URL: `/es/privacy`
- Para qué sirve: explica qué datos guarda Guidesk y para qué.
- Cómo se llega: pie de las páginas públicas → «Privacidad», o el enlace «Política de privacidad» al entrar.
- Cómo funciona:
  - «En esta página» es un índice; cada enlace baja a su sección.
  - Son 14 secciones, de «Quién es responsable» a «Contacto».
- Datos que muestra y de dónde vienen:
  - Todo el texto y «Última actualización: 8 de diciembre de 2026» → texto fijo
  - Correo de contacto → texto fijo. En staging no está puesto, así que esas líneas pueden faltar
- Solo lectura: todo.
- Qué probar:
  - Toca un título del índice → baja a esa sección.
  - Cambia a «English» → la política en inglés.
  - Ábrela sin haber entrado → se ve completa, sin pedir cuenta.
  - Ábrela desde el pie de la guía del huésped → arriba solo sale el logo, sin «Entrar» ni «Empieza gratis».

### Términos del servicio
- URL: `/es/terms`
- Para qué sirve: muestra las condiciones de uso.
- Cómo se llega: pie de las páginas públicas → «Términos», o el enlace «Términos» al entrar.
- Cómo funciona:
  - Igual que la política: índice «En esta página» y 12 secciones, de «El servicio» a «Contacto».
- Datos que muestra y de dónde vienen:
  - Todo el texto y la fecha de actualización → texto fijo
- Solo lectura: todo.
- Qué probar:
  - Toca «Pagos» en el índice → baja a esa sección.
  - Compara lo que dice de planes con la tabla de la página de inicio → no deben contradecirse.

## Entrar y crear cuenta

### Entra a Guidesk
- URL: `/es/sign-in`
- Para qué sirve: entrar y también crear una cuenta. No hay una página de registro aparte: un correo nuevo crea la cuenta.
- Cómo se llega: «Entrar» o «Empieza gratis» en la página de inicio. Con `?to=admin` al final, desde el correo que invita a alguien a ser administrador de Guidesk. <!-- complete -->
- Cómo se llega: «Entrar» o «Empieza gratis» en la página de inicio. <!-- partners -->
- Cómo funciona:
  - «Continuar con Google» usa tu cuenta de Google.
  - «Entrar con passkey» usa la huella, la cara o el PIN del equipo (solo si ya agregaste una passkey a tu cuenta).
  - O escribe «Tu correo» y toca «Enviarme un código».
  - Al terminar vas al inicio de tu cuenta, en el último espacio de trabajo que usaste.
  - Si la cuenta es nueva y su espacio de trabajo no tiene propiedades, vas a «Cuéntanos de tus propiedades», las tres preguntas del comienzo. Están en la parte del anfitrión. Si el espacio ya tiene alguna, vas al inicio.
  - Si la cuenta no tiene espacio de trabajo: la cuenta del equipo Guidesk va a la administración, una cuenta de comercio va a su panel y cualquier otra va al inicio, que ofrece «Crear espacio». <!-- complete -->
  - Si la cuenta no tiene espacio de trabajo: una cuenta de comercio va a su panel y cualquier otra va al inicio, que ofrece «Crear espacio». <!-- partners -->
  - Con `?to=admin`, al terminar vas a la administración. <!-- complete -->
- Datos que muestra y de dónde vienen:
  - Todo el texto → texto fijo
- Solo lectura: Nada.
- Qué probar:
  - Deja «Tu correo» vacío o sin «@» y toca «Enviarme un código» → «Escribe un correo completo, como nombre@ejemplo.com».
  - Escribe tu correo y toca «Enviarme un código» → pasas a «Revisa tu correo» y llega un código.
  - Toca «Entrar con passkey» y cancela → «No pudimos usar tu passkey. Intenta con Google o con un código por correo.»
  - Busca un campo de contraseña → no hay; dice «Guidesk no usa contraseñas.»
  - Entra con la cuenta de anfitrión → llegas a «Inicio» de «Casas de prueba».
  - Con la cuenta del equipo Guidesk, abre `/es/sign-in?to=admin` y entra → llegas a la administración. <!-- complete -->
  - Pide más de 5 códigos en una hora con el mismo correo → «Demasiados intentos. Espera un momento y vuelve a intentarlo.» (deja esta prueba para el final)
- Cuidado: «Enviarme un código» manda un correo. Entrar desde un equipo nuevo también puede mandar un aviso por correo.

![Entrar o crear una cuenta](../img/entrar-m.jpg)

### Revisa tu correo
- URL: `/es/verify`
- Para qué sirve: escribir el código que llegó por correo.
- Cómo se llega: solo después de «Enviarme un código». Si la abres directo, te devuelve a `/es/sign-in`.
- Cómo funciona:
  - Escribe los 6 números en «Código» y toca «Entrar».
  - Si no llegó, espera 30 segundos y toca «Reenviar código».
  - Sigue en la misma pestaña: si abres otra, empieza de nuevo.
- Datos que muestra y de dónde vienen:
  - El correo en «Enviamos un código de 6 dígitos a …» → lo escribiste tú en el paso anterior
- Solo lectura: el correo; para cambiarlo vuelve al paso anterior.
- Qué probar:
  - Escribe 5 números → «Entrar» sigue apagado; con 6 se activa.
  - Escribe letras → no se aceptan.
  - Escribe un código equivocado → «El código no es válido o ya venció. Pide uno nuevo.»
  - Toca «Reenviar código» → «Te enviamos un código nuevo.» y llega otro correo.
  - Usa un código después de 10 minutos → el mismo mensaje de código vencido.
- Cuidado: «Reenviar código» manda un correo. Con 5 códigos equivocados en 15 minutos, ese correo queda bloqueado 15 minutos y, si la cuenta existe, recibe un aviso por correo.

### Invitación a un equipo
- URL: `/es/invite/<invitación>`
- Para qué sirve: unirse al equipo de un anfitrión.
- Cómo se llega: el enlace del correo de invitación.
- Cómo funciona:
  - Sin sesión: toca «Continuar», entra con el correo que recibió la invitación y vuelves aquí.
  - Con sesión: toca «Aceptar invitación».
  - Con otro correo: toca «Cerrar sesión» y entra con el correcto.
- Datos que muestra y de dónde vienen:
  - Nombre del equipo, quién invita y el rol (administrador o invitado) → lo escribió el anfitrión al invitar
- Solo lectura: el equipo, el rol y el correo invitado.
- Qué probar:
  - Acepta con el correo correcto → «¡Listo! Ya formas parte de …».
  - Ábrela con otra cuenta → dice que la invitación es para otra dirección y ofrece «Cerrar sesión».
  - Abre el mismo enlace después de usarlo → «Esta invitación ya no es válida…».
  - Como administrador, toca «Ir al equipo» → la página de miembros.
- Cuidado: aceptar le avisa por correo a quien te invitó. Cada enlace sirve una sola vez.
