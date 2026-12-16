<!-- base: https://staging.guidesk.io -->
# Portal del equipo Guidesk

Solo lo ven las cuentas del equipo. Las demás personas ven «página no encontrada». Si no te dieron este acceso, salta esta parte.

- **Para entrar:** «Mi cuenta» → tarjeta «Admin Guidesk» → «Abrir Admin Guidesk».
- **Passkey:** la pide cada 12 horas, y otra vez antes de mover dinero o permisos. Abajo dice «pide passkey» en esos casos.
- **«Incluir demo»:** los datos de la demo están escondidos. Marca esta casilla en cada página para verlos.

> **Con datos reales, aquí solo se mira.** Corrige, anula, cobra o paga únicamente lo que tenga la etiqueta «Demo».

![Resumen con «Incluir demo» marcado](../img/staff-resumen-d.jpg)

## Páginas del equipo

### Resumen del equipo
- URL: `/es/admin`
- Para qué sirve: ver el mes de la red y lo que falta atender.
- Cómo se llega: «Resumen».
- Cómo funciona:
  - Elige el mes en «Mes» (el actual o los 12 anteriores).
  - Mira las cuatro cifras y «Ventas por comercio».
  - En «Pendientes», toca una fila para ir a resolverla.
- Datos que muestra y de dónde vienen:
  - «Compras del mes» y «Ventas en la red» → lo escribe el comercio al registrar
  - «Comisiones» y la parte de los anfitriones y la de Guidesk → calculado por Guidesk
  - «Comercios en la red» → lo escribe staff
  - «Pendientes» → calculado por Guidesk, al día de hoy
- Solo lectura: todo.
- Qué probar:
  - Marca «Incluir demo» → las cifras suben.
  - Registra una compra en un comercio demo y recarga con «Incluir demo» → suben compras y ventas.
  - Toca «Facturas por revisar» → abre esa pestaña.
  - Cambia a un mes anterior → cambian las cifras, pero no «Pendientes».

### Comercios y ofertas
- URL: `/es/admin/businesses`
- Para qué sirve: ver los comercios de la red.
- Cómo se llega: «Comercios».
- Cómo funciona:
  - Filtra con «Todos», «Activos», «Avisados» y «Fuera».
  - Toca un comercio para abrirlo. En computadora se abre a la derecha.
  - «Nuevo comercio» agrega uno.
- Datos que muestra y de dónde vienen:
  - Nombre, categoría y estado → lo escribe staff
  - Zona → calculado por Guidesk con el pin del mapa
  - «Faltan datos» → calculado por Guidesk (pin, oferta o foto)
- Solo lectura: la lista.
- Qué probar:
  - Sin «Incluir demo» → no salen los comercios demo; con ella, salen con la etiqueta «Demo».
  - Filtra por «Avisados» → solo salen los que tienen aviso.
  - Busca uno sin oferta → muestra «Faltan datos».

### Nuevo comercio
- URL: `/es/admin/businesses/new`
- Para qué sirve: agregar un comercio a la red.
- Cómo se llega: «Comercios» → «Nuevo comercio».
- Cómo funciona:
  - Llena nombre, categoría (Comida, Tours o Souvenirs), dirección y, si quieres, la fecha del contrato.
  - Pon el pin en «Ubicación en el mapa».
  - Agrega el horario (hasta dos por día) y los enlaces de redes.
  - Si quieres, marca «Recibe reservas por WhatsApp» y escribe el número.
  - Toca «Crear comercio». Las fotos, la oferta y los accesos se agregan después.
- Datos que muestra y de dónde vienen:
  - Todo el formulario → lo escribe staff
  - «Zona: …» → calculado por Guidesk con el pin
- Solo lectura: la zona.
- Qué probar:
  - Guarda sin nombre → «Revisa los campos marcados.»
  - Pon una fecha de contrato futura → «La fecha del contrato no puede ser futura.»
  - Marca «Recibe reservas por WhatsApp» sin número → «Escribe el número para recibir reservas.»
  - Pon la misma hora de apertura y cierre → «La hora de cierre no puede ser igual a la de apertura.»
  - Mueve el pin a otra zona → cambia «Zona: …»; fuera de las zonas, «Sin zona».
- Cuidado: lo que se crea aquí no es demo, sale en las guías reales y no se puede borrar. Prueba solo los avisos del formulario, sin tocar «Crear comercio» con todo lleno.

### Detalle de un comercio
- URL: `/es/admin/businesses/<comercio>`
- Para qué sirve: manejar los datos, la oferta, los accesos y el estado de un comercio.
- Cómo se llega: «Comercios» → toca uno.
- Cómo funciona:
  - «Editar» cambia los datos → «Guardar cambios».
  - «Oferta»: escribe el descuento al huésped, la comisión de Guidesk, la parte del anfitrión y la condición; elige «Ahora, al guardar» o «En otra fecha» → «Guardar oferta» (pide passkey).
  - «Accesos al panel»: «+ Agregar» → correo y rol → «Agregar acceso» (pide passkey).
  - «Fotos»: «Agregar foto» (hasta 6), «Antes», «Después» y «Quitar».
  - «Mandar aviso», «Sacar de la red» (pide passkey) y «Volver a activar» cambian el estado.
- Datos que muestra y de dónde vienen:
  - Datos, fotos, oferta y accesos → lo escribe staff
  - «El comercio paga X» → calculado por Guidesk (comisión más parte del anfitrión)
  - Última visita de cada acceso → actividad del comercio
  - Reservas confirmadas sin compra y zona → calculado por Guidesk
- Solo lectura: «Versiones anteriores» de la oferta y «Historial».
- Qué probar:
  - Guarda una oferta de 10 % «Ahora, al guardar» → el panel del comercio muestra 10 %.
  - Pon comisiones que sumen más de 50 % → no deja guardar.
  - Agrega un acceso → «Pendiente: todavía no entra al panel»; cuando la persona entra, dice «Activa».
  - Agrega el mismo correo otra vez → «Ese correo ya tiene acceso a este comercio.»
  - Toca «Mandar aviso» con un motivo → «Aviso guardado.» y el panel del comercio muestra «Tu comercio tiene un aviso.»
- Cuidado: los comercios demo son de todos, así que deja la oferta y el estado como estaban. «Sacar de la red» lo quita de las guías y bloquea sus accesos. Quitar una foto y cambiar un rol son inmediatos. Guidesk no manda correos en esta página: avísale tú a la persona que le diste acceso.

### Catálogo de souvenirs
- URL: `/es/admin/souvenirs`
- Para qué sirve: definir qué se puede canjear con puntos y en qué tienda.
- Cómo se llega: «Souvenirs» (teléfono: «Más» → «Souvenirs»).
- Cómo funciona:
  - «Nuevo souvenir»: tienda, nombre, puntos, costo acordado, foto y estado → «Crear souvenir».
  - «Editar» cambia cualquier dato → «Guardar cambios».
  - Para quitarlo del catálogo, ponlo en «Pausado».
- Datos que muestra y de dónde vienen:
  - Todo → lo escribe staff
- Solo lectura: Nada. No se puede borrar, solo pausar.
- Qué probar:
  - Crea uno en una tienda demo, con «Prueba» en el nombre → «… agregado al catálogo.» y sale en «Canjear puntos» de esa tienda.
  - Escribe 0 puntos → «Escribe un número entero de 1 a 100 000.»
  - Escribe un costo de ₡1 000 001 → «Escribe un monto entero de ₡1 a ₡1 000 000.»
  - Ponlo en «Pausado» al terminar → ya no sale al canjear.

### Compras y auditoría (solo redirige)
- URL: `/es/admin/purchases`
- Para qué sirve: lleva a la pestaña «Avisos».
- Cómo se llega: «Compras».
- Cómo funciona:
  - Abre `/es/admin/purchases/warnings`. Las otras pestañas son «Facturas por revisar», «¿Falta una compra?» y «Todas las compras».
- Datos que muestra y de dónde vienen:
  - Nada propio → solo redirige
- Solo lectura: todo.
- Qué probar:
  - Toca «Compras» → se abre «Avisos».
  - Escribe una pestaña que no existe en la dirección → página no encontrada.

### Compras: Avisos
- URL: `/es/admin/purchases/warnings`
- Para qué sirve: revisar actividad rara de códigos y comercios.
- Cómo se llega: «Compras» → «Avisos (N)».
- Cómo funciona:
  - Cada aviso dice qué pasó. «Solo avisan: nadie suspende el código.»
  - «Ver compras ›» muestra las compras de ese código.
  - «Marcar revisado» pide una nota y lo cierra.
  - «Levantar pausa» sale solo si el comercio espera a Guidesk (pide passkey).
  - Abajo está «Comercios que no registran».
- Datos que muestra y de dónde vienen:
  - Avisos → calculado por Guidesk: desde 6 compras en un día, desde 16 en toda la validez, 2 en el mismo comercio en 10 minutos, bloqueos y hora rara del teléfono
  - Nota → lo escribe staff
- Solo lectura: los avisos ya revisados.
- Qué probar:
  - Registra dos compras del mismo código en el mismo comercio en menos de 10 minutos → sale un aviso.
  - Marca un aviso como revisado → pasa a «Revisados» con tu nota.
- Cuidado: marcar revisado no se puede deshacer.

### Compras: Facturas por revisar
- URL: `/es/admin/purchases/invoices`
- Para qué sirve: comparar la foto de la factura con el monto registrado.
- Cómo se llega: «Compras» → «Facturas por revisar (N)».
- Cómo funciona:
  - Primero salen las marcadas: lejos del comercio, «Llegó tarde», «Hora rara» o «Código con aviso».
  - Abre una y compara con «Ver la foto en grande».
  - Toca «Factura correcta», o «Pedir aclaración» y escribe la pregunta.
  - También puedes «Corregir monto» o «Anular compra» (piden passkey).
- Datos que muestra y de dónde vienen:
  - Monto y foto → lo escribe el comercio
  - «En el comercio ✓» o «Lejos del comercio» → calculado por Guidesk (150 m de distancia)
  - «Llegó tarde» → calculado por Guidesk (más de 2 horas entre la compra y la llegada)
  - Comisión → calculado por Guidesk
- Solo lectura: la foto, la ubicación y las horas.
- Qué probar:
  - Registra una compra en un comercio con pin lejos de donde estás → sale «Lejos del comercio».
  - Toca «Factura correcta» → sale de la lista.
  - Abre una compra demo → «Pedir aclaración» está apagado: «Este comercio no tiene a quién escribir.»
- Cuidado: «Pedir aclaración» manda un correo a los dueños. Se puede pedir una sola vez por compra.

### Compras: ¿Falta una compra?
- URL: `/es/admin/purchases/missing`
- Para qué sirve: atender a huéspedes que no ven una compra en su guía.
- Cómo se llega: «Compras» → «¿Falta una compra? (N)».
- Cómo funciona:
  - Cada reporte dice comercio, fecha, monto aproximado y nota del huésped.
  - «Ver compras del código ›» ayuda a encontrarla.
  - «Marcar revisado» pide una nota.
- Datos que muestra y de dónde vienen:
  - Reporte → actividad de huéspedes (lo escribe en su guía)
  - Nota de revisión → lo escribe staff
- Solo lectura: el reporte.
- Qué probar:
  - Reporta una compra desde la guía de un huésped → sale en «Pendientes».
  - Márcala como revisada → el huésped ve que se revisó, pero no la nota.

### Compras: Todas las compras
- URL: `/es/admin/purchases/all`
- Para qué sirve: buscar, corregir o anular compras, y revertir canjes.
- Cómo se llega: «Compras» → «Todas las compras».
- Cómo funciona:
  - Cambia entre «Compras» y «Canjes».
  - Filtra por mes y comercio, o busca un «Código» (busca en todos los meses).
  - Abre una compra para «Corregir monto» o «Anular compra», siempre con un «Motivo» (pide passkey).
  - Abre un canje para «Revertir canje», con «Motivo» (pide passkey).
- Datos que muestra y de dónde vienen:
  - Compras y fotos → lo escribe el comercio
  - Canjes → actividad de huéspedes y comercio
  - Comisión y puntos → calculado por Guidesk
  - «Cambios de Guidesk» → lo escribe staff
- Solo lectura: el historial de cambios.
- Qué probar:
  - Busca un código que no existe → «No encontramos ese código.»
  - Corrige una compra demo → antes de confirmar ves el cambio de comisión y de puntos; después queda en «Cambios de Guidesk».
  - Escribe el mismo monto → no deja guardar.
  - Revierte un canje demo → queda «Revertido» y el huésped recupera los puntos.
- Cuidado: anular y revertir no se pueden deshacer. Las tres acciones mandan un correo a los dueños de un comercio real (con comercios demo, no). Mueven puntos y montos. Si el mes ya cerró, el ajuste va al siguiente estado de cuenta.

### Cobros a comercios
- URL: `/es/admin/collections`
- Para qué sirve: anotar qué comercios pagaron su comisión.
- Cómo se llega: «Cobros» (teléfono: «Más» → «Cobros»).
- Cómo funciona:
  - Elige el mes cerrado en «Mes».
  - «Marcar pagado»: fecha y medio («Transferencia» o «SINPE Móvil») (pide passkey).
  - «Registrar pago de Guidesk» es para tiendas a las que Guidesk les debe (pide passkey).
  - «Deshacer pago» lo devuelve a pendiente (pide passkey).
  - «Registrar llamada» guarda una nota si está vencido.
  - «Exportar para contabilidad» descarga una tabla.
  - «Empezar a cobrar los planes», al final, dice desde qué mes se cobran los planes de los anfitriones.
- Datos que muestra y de dónde vienen:
  - Comisión, canjes y total → calculado por Guidesk al cerrar el mes
  - Pagos y llamadas → lo escribe staff
- Solo lectura: los montos.
- Qué probar:
  - Marca «Incluir demo» → salen los estados de la demo; sin ella puede decir «Este mes aún no tiene estados de cuenta.»
  - Marca un cobro demo como pagado → dice «Pagado el …» y el panel del comercio también.
  - Toca «Deshacer pago» → vuelve a «Por pagar» o «Vencido».
  - Pon una fecha futura → no se acepta.
- Cuidado: **no cambies «Empezar a cobrar desde»**: manda un correo a cada dueño con casas de pago y activa los cobros para todas las cuentas. Debe decir «Los planes no se cobran: dura el piloto.» Lo demás solo anota; no mueve dinero real. «Deshacer pago» no se puede si un pago a un anfitrión ya depende de ese cobro. Los comercios reales reciben correos automáticos: al cerrar el mes y, si no pagan, el día 11 y el 15.

### Pagos a anfitriones
- URL: `/es/admin/payouts`
- Para qué sirve: preparar lo que Guidesk paga a cada anfitrión el último día hábil del mes.
- Cómo se llega: «Pagos» (teléfono: «Más» → «Pagos»).
- Cómo funciona:
  - Mira quién está «Listo», quién «Espera a …», quién «Pasa a …» (menos de ₡5 000) y a quién le «Faltan datos».
  - «Pedir datos» le escribe al anfitrión.
  - «Exportar lista para el banco» congela los pagos listos en un lote y descarga la lista (pide passkey).
  - Después de pagar en el banco, «Marcar como pagados»: marca solo los que salieron (pide passkey).
- Datos que muestra y de dónde vienen:
  - Montos y compras → calculado por Guidesk (parte del anfitrión en cada compra)
  - Datos de pago (solo una pista) → lo escribe el anfitrión en su cuenta
- Solo lectura: los montos y los «Lotes anteriores».
- Qué probar:
  - Marca «Incluir demo» → sale el pago demo con la etiqueta «Demo».
  - Mira los botones con solo datos demo → no se puede exportar ni pedir datos.
- Cuidado: «Pedir datos» manda un correo sin confirmar. «Marcar como pagados» manda un correo a cada anfitrión pagado. La lista del banco tiene datos completos: bórrala después. Si no te toca probar pagos, no uses «Exportar lista para el banco».

### Cuentas y planes
- URL: `/es/admin/accounts`
- Para qué sirve: ver las cuentas de anfitriones, su plan y sus respuestas de IA, y crear demos.
- Cómo se llega: «Cuentas» (teléfono: «Más» → «Cuentas»).
- Cómo funciona:
  - Busca con «Buscar cuenta o correo»; hay 25 cuentas por página. Filtra con «Todas», «Tarjeta falló» o «Llegó al tope».
  - «Abrir» muestra la cuenta. En «Planes y precios» elige el plan de cada casa, escribe la «Nota (por qué)» y toca «Guardar planes» (pide passkey).
  - «Tarjeta y cobros» muestra la tarjeta (marca y últimos 4 números) y los cobros por mes. En un cobro sin pagar salen «Reintentar» y «Condonar», con nota (piden passkey).
  - En «Recarga de respuestas» elige +50, +100 u «Otra cantidad», con nota → «Agregar recarga» (pide passkey).
  - Al final de la página, «Límites y herramientas» tiene el límite de ayuda con IA y la cuenta de demostración.
- Datos que muestra y de dónde vienen:
  - Cuenta, correo y casas → lo escribe el anfitrión
  - «Respuestas del mes» → actividad de huéspedes
  - Plan de cada casa → lo elige el dueño o staff
  - Precios propios y recargas → lo escribe staff
  - Tarjeta → la página de pago; cobros → calculado por Guidesk
  - «Al día», «Llegó al tope», «Tarjeta falló» o «Sin tarjeta» → calculado por Guidesk
- Solo lectura: el nombre, el correo y las casas.
- Qué probar:
  - Pon 3 casas activas en Free → «Una cuenta tiene como máximo 2 casas Free activas.»
  - Guarda sin nota → «Escribe una nota de 1 a 200 caracteres.»
  - Cambia una casa a Pro con nota → «Planes guardados.» y sube el límite de respuestas.
  - Agrega una recarga de 50 → «Recarga de 50 respuestas agregada.» y la ves en «Recargas abiertas».
  - Marca «Incluir demo» → salen las cuentas con estado «Demostración».
  - Toca «Tarjeta falló» sin ningún cobro fallido → «Ninguna cuenta tiene la tarjeta rechazada.»
  - Abre tu demo después de guardar una tarjeta → en «Tarjeta y cobros» sale la misma, y «Todavía no hay cobros.»
- Cuidado: no cambies «Ayuda con IA por propiedad (al mes)»: afecta a todas las propiedades de inmediato. En staging nada de esto cobra dinero.

## Cómo se crea una cuenta demo

1. La persona entra una vez a `staging.guidesk.io/es/sign-in` con su correo. Así la cuenta existe.
2. En «Cuentas», baja a «Límites y herramientas».
3. En «Cuenta de demostración: correo de la cuenta», escribe el correo y toca «Crear». Puede pedir tu passkey.
4. Espera «Demo · Guidesk creado. Sus guías:» con un enlace por casa. Si la persona ya había tenido una demo, la nueva se llama «Demo · Guidesk 2».
5. Avísale a la persona. Guidesk no le manda ningún correo.

Cada cuenta tiene una demo a la vez. Si ya la tiene, sale «Esa cuenta ya tiene una demostración» y no se crea nada.

![Crear una cuenta demo](../img/staff-crear-d.jpg)
