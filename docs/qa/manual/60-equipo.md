<!-- edition: complete -->
<!-- base: https://staging.guidesk.io -->
# Portal del equipo Guidesk

Solo lo abren las cuentas de administrador de Guidesk. Las demás cuentas ven la página de error 404, como si la dirección no existiera. Si no te dieron este acceso, salta esta parte.

- **Quién lo prueba:** solo los administradores de Guidesk. Los socios no tienen este acceso.
- **Para entrar:** «Mi cuenta» → «Tus otros accesos» → «Admin Guidesk». Si tu cuenta no tiene espacio de trabajo, entras directo aquí al iniciar sesión.
- **Passkey:** el portal la pide cada 12 horas. Sin passkey, sale «Necesitas una passkey» con el botón «Agregar una passkey». Las acciones marcadas abajo con (pide passkey) la piden otra vez si no la confirmaste en los últimos 10 minutos.
- **«Usuarios»:** solo la cuenta principal (la del fundador) agrega o quita administradores. Los demás administradores ven la página sin botones.

> **Todo es de prueba, pero es compartido.** Lo que cambies aquí lo ven en sus guías y paneles todas las personas que prueban. Si cambias una oferta, un estado o un plan, déjalo como estaba.

**Los datos de prueba del portal:**
- Siete comercios en dos zonas. En Santa Teresa: «Marisquería Brisa», «Artesanía El Guayabo», «Café y Cacao La Loma», «Soda La Ceiba» y «Heladería Las Garzas». En La Fortuna: «Bosque Nuboso Tours» y «Volcán Aventura».
- «Bosque Nuboso Tours» tiene un aviso. «Volcán Aventura» no tiene oferta. «Heladería Las Garzas» está fuera de la red.
- «Soda La Ceiba» es el comercio de la cuenta de comercio de prueba. Los dueños de los otros comercios son ficticios: los correos que Guidesk les manda no le llegan a nadie.
- Unas dos docenas de compras de los últimos meses. Cuatro se registraron sin foto de la factura.
- Además de «Casas de prueba», hay cinco cuentas de anfitrión ficticias. Todas dicen «(prueba)» en el nombre. Sirven para ver una tarjeta que falla, una cuenta al tope y los pagos en cada estado.

## Cómo se ve el portal

- **En computadora (desde 1024 px):** el menú está a la izquierda. Arriba, «Resumen». Debajo, tres grupos: «Red» (Comercios, Souvenirs y Compras), «Dinero» (Cobros y Pagos) y «Personas» (Cuentas y Usuarios).
- **Números en el menú:** al lado de Compras, Cobros y Cuentas sale cuántas cosas esperan. Si no espera nada, no sale número.
- **Pie del menú:** «Portal de anfitrión» (solo si tu cuenta tiene un espacio de trabajo), tu nombre con «Equipo Guidesk · Admin Guidesk» y «Cerrar sesión». El pie siempre se ve, aunque la ventana sea baja. El menú de arriba se desliza por debajo del pie y se desvanece.
- **En el teléfono:** la barra de abajo tiene Resumen, Comercios, Compras (con su número) y «Más». «Más» abre Souvenirs, Cobros, Pagos, Cuentas, Usuarios, «Portal de anfitrión» (solo con espacio de trabajo) y «Cerrar sesión».
- Qué probar:
  - Pon la ventana de la computadora en 1280 × 640 → «Cerrar sesión» se sigue viendo abajo y el menú se desliza.
  - Pon el navegador al 200 % → «Más» abre una lista que se desliza, con «Cerrar sesión» al final.
  - Revisa una compra en Compras y cambia de página → el número de Compras en el menú baja.
  - Toca «Cerrar sesión» → sales del portal.
  - Entra con una cuenta de staff sin espacio de trabajo (una persona que invitaste en «Usuarios») → no sale «Portal de anfitrión», ni en el pie ni en «Más».

![El menú del portal y su pie, con «Cerrar sesión»](../img/staff-pie-d.jpg)
![En el teléfono, «Más»](../img/staff-mas-m.jpg)

## Páginas del equipo

### Resumen del equipo
- URL: `/es/admin`
- Para qué sirve: ver el mes de la red y lo que falta atender hoy.
- Cómo se llega: «Resumen».
- Cómo funciona:
  - Elige el mes en el selector de arriba (el actual o uno anterior).
  - Arriba hay cuatro números: «Ventas en la red», «Comisiones», «Comercios activos» y «Cuentas de anfitriones».
  - «Por atender» lista solo lo que espera hoy. Toca una fila para ir a resolverla.
  - Abajo están «Ventas por comercio» y «Cómo se reparte la comisión» entre Guidesk y los anfitriones.
- Datos que muestra y de dónde vienen:
  - «Ventas en la red» y número de compras → lo escribe el comercio al registrar
  - «Comisiones» y su reparto → calculado por Guidesk
  - «Comercios activos» → calculado por Guidesk (no cuenta los incompletos; debajo dice cuántos tienen aviso y cuántos están incompletos)
  - «Cuentas de anfitriones» y casas → lo escribe el anfitrión
  - «Por atender» → calculado por Guidesk, al día de hoy
- Solo lectura: todo.
- Qué probar:
  - Abre Resumen → en «Por atender» sale «1 huésped dice que falta una compra», con «Café y Cacao La Loma · cerca de ₡12 000».
  - Toca «Revisar» en la fila de compras por revisar → abre Compras en «Por revisar».
  - Busca en «Por atender» una fila de compras sin foto → no hay: una compra sin foto no es un aviso.
  - Cambia a un mes anterior → cambian los números y las ventas, pero no «Por atender».
  - Elige un mes sin compras → «No hubo compras en este mes.»

![Resumen del equipo](../img/staff-resumen-d.jpg)

### Comercios
- URL: `/es/admin/businesses`
- Para qué sirve: ver los comercios de la red y su estado.
- Cómo se llega: «Comercios».
- Cómo funciona:
  - Filtra con «Todos», «Activos», «Con aviso», «Incompletos» y «Fuera». Cada uno dice cuántos hay.
  - Filtra por zona («Todas las zonas») o busca con «Buscar comercio».
  - En computadora es una tabla: comercio, «Descuento al huésped», «Comisión», ventas del mes y «Estado». En el teléfono, una tarjeta por comercio.
  - Toca un comercio para abrir su página.
  - «Nuevo comercio» agrega uno.
- Datos que muestra y de dónde vienen:
  - Nombre, categoría, oferta y estado → lo escribe staff
  - Zona → calculado por Guidesk con el pin del mapa
  - «Incompleto» y «Falta …» → calculado por Guidesk (pin, oferta o foto)
  - Ventas del mes → lo escribe el comercio al registrar
- Solo lectura: la lista.
- Qué probar:
  - Abre la página → arriba dice «6 en la red» y salen los siete comercios.
  - Toca «Con aviso» → solo «Bosque Nuboso Tours».
  - Toca «Incompletos» → solo «Volcán Aventura», con «Falta la oferta».
  - Toca «Fuera» → solo «Heladería Las Garzas», con «Fuera de la red».
  - Elige la zona La Fortuna → solo los dos comercios de La Fortuna.
  - Busca un nombre que no existe → «Ningún comercio con estos filtros.»

### Nuevo comercio
- URL: `/es/admin/businesses/new`
- Para qué sirve: agregar un comercio a la red.
- Cómo se llega: «Comercios» → «Nuevo comercio» (teléfono: «Nuevo»).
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
- Cuidado: un comercio creado no se puede borrar. Con oferta, sale en las guías de las casas de su zona. Prueba solo los avisos del formulario, sin tocar «Crear comercio» con todo lleno.

### Página de un comercio
- URL: `/es/admin/businesses/<comercio>`
- Para qué sirve: manejar los datos, la oferta, las fotos, los accesos y el estado de un comercio.
- Cómo se llega: «Comercios» → toca uno.
- Cómo funciona:
  - Arriba: la foto, el estado y una línea con categoría, zona y contrato. Al lado, «Editar» y el menú «…».
  - El menú «…» cambia el estado: «Mandar aviso», «Volver a activar» y, en rojo, «Sacar de la red» (pide passkey).
  - «Oferta» muestra tres cuadros: «descuento al huésped», «para Guidesk» y «para el anfitrión». «Cambiar oferta» abre el editor: elige «Ahora, al guardar» o «En otra fecha» → «Guardar oferta» (pide passkey).
  - «Fotos» dice «N de 6». Para cambiarlas, toca «Agregar o quitar»: salen «Agregar foto», «Antes», «Después» y «Quitar». «Listo» cierra.
  - «Datos del comercio» muestra dirección, redes y reservas. Con reservas apagadas dice «Reservas por WhatsApp apagadas» y que se encienden en «Editar», con el número del comercio.
  - A la derecha: ventas y comisión del mes, el último estado de cuenta y «Ver compras».
  - «Quién entra al panel»: «Agregar persona» → correo y rol (Dueño o Caja) → «Agregar acceso» (pide passkey). Guidesk le manda a esa persona un correo con el botón «Entrar al panel». Cada persona tiene su menú «…» para cambiar el rol o «Quitar» (pide passkey). Mientras está «Pendiente», el menú empieza con «Reenviar correo».
  - «Historial» muestra los tres cambios más recientes. «Ver todo» muestra el resto.
- Datos que muestra y de dónde vienen:
  - Datos, fotos, oferta y accesos → lo escribe staff
  - «El comercio paga …» → calculado por Guidesk (comisión más parte del anfitrión)
  - Ventas, comisión y último estado de cuenta → calculado por Guidesk con las compras del comercio
  - Última visita de cada acceso → actividad del comercio
  - Reservas confirmadas sin compra y zona → calculado por Guidesk
- Solo lectura: «Versiones anteriores» de la oferta, las ventas del mes y el «Historial».
- Qué probar:
  - Abre «Soda La Ceiba» → la oferta dice 10 % al huésped, 7 % para Guidesk y 5 % para el anfitrión: «El comercio paga 12 % de cada compra. Vigente desde el …»
  - Abre «Volcán Aventura» → «Falta la oferta» y «Sin oferta todavía. Sin oferta, el comercio no aparece en las guías.»
  - Abre «Bosque Nuboso Tours» → el aviso dice «Aviso: No registró 3 compras».
  - En «Cambiar oferta», pon comisiones que sumen más de 50 % → «Las dos comisiones juntas no pueden pasar de 50 %.»
  - Agrega un acceso con un correo tuyo de prueba → sale «Acceso agregado. Le enviamos un correo a …» y «Pendiente». Al correo llega «Ya puedes entrar al panel de …» con el rol y el botón «Entrar al panel». Cuando esa persona entra al panel, dice «Activo».
  - En el «…» de un acceso «Pendiente», toca «Reenviar correo» → «Le enviamos el correo de nuevo a …» y llega otro correo igual. Un acceso «Activo» no tiene esa opción.
  - Agrega el mismo correo otra vez → «Ese correo ya tiene acceso a este comercio.»
  - Toca «Ver compras» → abre Compras con las compras de ese comercio.
- Cuidado: «Sacar de la red» quita el comercio de las guías y bloquea sus accesos. Quitar una foto y cambiar un rol son inmediatos. Cambiar un rol o quitar un acceso no manda correo. Un comercio fuera de la red no manda correos. Si a un correo ya le llegaron 5 de estos correos hoy, el acceso se agrega igual pero sale solo «Acceso agregado.». No cambies «Soda La Ceiba»: con ese comercio se prueba el panel de comercio.

### Souvenirs
- URL: `/es/admin/souvenirs`
- Para qué sirve: definir qué se puede canjear con puntos y en qué tienda.
- Cómo se llega: «Souvenirs» (teléfono: «Más» → «Souvenirs»).
- Cómo funciona:
  - Los souvenirs salen en tarjetas, agrupados por tienda. Cada tarjeta tiene foto, puntos, «Guidesk paga ₡…» y su estado («Activo» o «Pausado»).
  - Filtra con «Todos», «Activos» y «Pausados», o por tienda («Todas las tiendas»).
  - «Nuevo souvenir» o «Agregar a esta tienda»: tienda, nombre, puntos, costo acordado, foto y estado → «Crear souvenir».
  - Toca una tarjeta para editarla → «Guardar cambios».
  - Para quitar un souvenir del catálogo, ponlo en «Pausado».
- Datos que muestra y de dónde vienen:
  - Todo → lo escribe staff
- Solo lectura: nada. No se puede borrar, solo pausar.
- Qué probar:
  - Abre la página → «Artesanía El Guayabo» tiene 4 souvenirs y «Café y Cacao La Loma» tiene 2.
  - Toca «Pausados» → solo «Juego de cuencos de madera».
  - Crea uno con «Prueba» en el nombre → «… agregado al catálogo.» y sale en «Canjear puntos» de esa tienda.
  - Escribe 0 puntos → «Escribe un número entero de 1 a 100 000.»
  - Escribe un costo de ₡1 000 001 → «Escribe un monto entero de ₡1 a ₡1 000 000.»
  - Ponlo en «Pausado» al terminar → ya no sale al canjear.

### Compras (solo redirige)
- URL: `/es/admin/purchases`
- Para qué sirve: lleva a la pestaña «Por revisar».
- Cómo se llega: «Compras».
- Cómo funciona:
  - Abre `/es/admin/purchases/invoices`. Las pestañas son «Por revisar», «Avisos», «Faltantes», «Todas» y «Canjes». Las tres primeras dicen cuántas hay.
- Datos que muestra y de dónde vienen:
  - Nada propio → solo redirige
- Solo lectura: todo.
- Qué probar:
  - Toca «Compras» → se abre «Por revisar».
  - Escribe una pestaña que no existe en la dirección → página de error 404.

### Compras: Por revisar
- URL: `/es/admin/purchases/invoices`
- Para qué sirve: comparar la foto de la factura con el monto registrado, y revisar las compras sin foto.
- Cómo se llega: «Compras» → «Por revisar».
- Cómo funciona:
  - Primero salen las que tienen algo raro: lejos del comercio, «Llegó tarde», «Hora rara» o «Código con aviso».
  - Una compra sin foto lleva la etiqueta «Sin foto». No es un aviso: está en la lista como las demás.
  - «Solo sin foto» deja solo esas. El selector filtra por comercio.
  - Abre una compra. En computadora se abre a la derecha; en el teléfono, en su propia vista.
  - El panel muestra la factura al lado del «Monto registrado». Debajo: lo raro, el código, la comisión, cuándo se validó, quién la registró (Dueño o Caja) y la ubicación.
  - Con foto: «Ver la foto en grande» y «La foto coincide». Sin foto: «Se registró sin la foto de la factura.» y «Marcar revisada».
  - «Pedir aclaración» le escribe una pregunta al comercio.
  - El menú «…» del panel tiene «Corregir monto» y «Anular compra» (piden passkey).
  - «Exportar» descarga la lista.
- Datos que muestra y de dónde vienen:
  - Monto, foto y quién registró → lo escribe el comercio
  - «En el comercio ✓» o «Lejos del comercio, …» → calculado por Guidesk (150 m de distancia)
  - «Llegó tarde» → calculado por Guidesk (más de 2 horas entre la compra y la llegada)
  - Comisión → calculado por Guidesk
  - Pregunta → lo escribe staff
- Solo lectura: la foto, la ubicación y las horas.
- Qué probar:
  - Toca «Solo sin foto» → solo salen compras con «Sin foto».
  - Abre una compra sin foto → dice «Se registró sin la foto de la factura.» y el botón es «Marcar revisada».
  - Toca «Marcar revisada» → sale de la lista y el número de la pestaña baja.
  - Abre una compra con foto y toca «La foto coincide» → sale de la lista.
  - Abre una compra con «Aclaración pedida» → muestra la pregunta que ya se hizo.
  - Registra una compra en un comercio con pin lejos de donde estás → sale «Lejos del comercio, …».
- Cuidado: «Pedir aclaración» manda un correo a los dueños, y se puede pedir una sola vez por compra. Si el comercio es «Soda La Ceiba», el correo le llega a la cuenta de comercio de prueba.

![Por revisar, solo las compras sin foto](../img/staff-sin-foto-d.jpg)

### Compras: Avisos
- URL: `/es/admin/purchases/warnings`
- Para qué sirve: revisar actividad rara de códigos y comercios.
- Cómo se llega: «Compras» → «Avisos».
- Cómo funciona:
  - Cada aviso dice qué pasó. «Solo avisan: nadie suspende el código.»
  - Cambia entre «Abiertos» y «Revisados».
  - «Ver compras ›» muestra las compras de ese código.
  - «Marcar revisado» pide una nota y lo cierra.
  - «Levantar pausa» sale solo si el comercio está en pausa (pide passkey).
  - Abajo está «Comercios que no registran».
- Datos que muestra y de dónde vienen:
  - Avisos → calculado por Guidesk: desde 6 compras en un día, desde 16 en toda la validez, 2 en el mismo comercio en 10 minutos, bloqueos y hora rara del teléfono
  - Nota → lo escribe staff
- Solo lectura: los avisos ya revisados.
- Qué probar:
  - Abre «Abiertos» → hay un aviso «La hora del teléfono no cuadra».
  - Abre «Revisados» → hay otro igual, con su nota.
  - Registra dos compras del mismo código en el mismo comercio en menos de 10 minutos → sale un aviso.
  - Marca un aviso como revisado → pasa a «Revisados» con tu nota.
- Cuidado: marcar revisado no se puede deshacer.

### Compras: Faltantes
- URL: `/es/admin/purchases/missing`
- Para qué sirve: atender a huéspedes que no ven una compra en su guía.
- Cómo se llega: «Compras» → «Faltantes».
- Cómo funciona:
  - Cada reporte dice comercio, fecha, monto aproximado y nota del huésped.
  - Cambia entre «Pendientes» y «Revisados».
  - «Ver compras del código ›» ayuda a encontrarla.
  - «Marcar revisado» pide una nota.
- Datos que muestra y de dónde vienen:
  - Reporte → actividad de huéspedes (lo escribe en su guía)
  - Nota de revisión → lo escribe staff
- Solo lectura: el reporte.
- Qué probar:
  - Abre «Pendientes» → sale el reporte de «Café y Cacao La Loma», cerca de ₡12 000.
  - Abre «Revisados» → sale el de «Bosque Nuboso Tours», con su nota.
  - Reporta una compra desde la guía de un huésped → sale en «Pendientes».
  - Márcala como revisada → el huésped ve que se revisó, pero no la nota.

### Compras: Todas y Canjes
- URL: `/es/admin/purchases/all` (Canjes: `/es/admin/purchases/all?kind=redemptions`)
- Para qué sirve: buscar, corregir o anular compras, y revertir canjes.
- Cómo se llega: «Compras» → «Todas» o «Canjes».
- Cómo funciona:
  - Filtra por mes y comercio, o busca un «Código» (busca en todos los meses). Al pasar entre «Todas» y «Canjes», los filtros se quedan.
  - Una compra sin foto lleva «Sin foto».
  - Abre una compra. Su menú «…» tiene «Corregir monto» y «Anular compra», siempre con un «Motivo» (pide passkey).
  - Abre un canje para «Revertir canje», con «Motivo» (pide passkey).
  - En «Todas», «Exportar» descarga la lista.
- Datos que muestra y de dónde vienen:
  - Compras y fotos → lo escribe el comercio
  - Canjes → actividad de huéspedes y comercio
  - Comisión y puntos → calculado por Guidesk
  - «Cambios de Guidesk» → lo escribe staff
- Solo lectura: el historial de cambios.
- Qué probar:
  - Busca un código que no existe → «No encontramos ese código.»
  - Corrige una compra → antes de confirmar ves el cambio de comisión y de puntos; después queda en «Cambios de Guidesk».
  - Escribe el mismo monto → «Escribe un monto entre ₡1 y ₡5 000 000 distinto del actual.»
  - Abre «Canjes» → salen canjes en «Artesanía El Guayabo».
  - Revierte un canje → queda «Revertido» y el huésped recupera los puntos.
- Cuidado: anular y revertir no se pueden deshacer. Las tres acciones mandan un correo a los dueños del comercio. Mueven puntos y montos. Si el mes ya cerró, el ajuste va al siguiente estado de cuenta.

### Cobros
- URL: `/es/admin/collections`
- Para qué sirve: anotar qué comercios pagaron su comisión del mes.
- Cómo se llega: «Cobros» (teléfono: «Más» → «Cobros»).
- Cómo funciona:
  - Elige el mes cerrado en «Mes».
  - Arriba hay tres números: «Por cobrar» (en rojo si ya venció), «Cobrado» y «Guidesk paga».
  - Filtra con «Todos», «Por cobrar», «Pagados» y «Guidesk paga».
  - Cada fila muestra ventas, comisión, canjes, total y estado.
  - Sin pagar: «Registrar pago» → fecha y medio («Transferencia» o «SINPE Móvil») (pide passkey). Si está vencido, también «Registrar llamada», que guarda una nota.
  - Pagado: «Ver» muestra las cifras, el pago, la factura y «Deshacer pago» (pide passkey).
  - «Exportar» descarga la tabla para contabilidad.
- Datos que muestra y de dónde vienen:
  - Ventas, comisión, canjes y total → calculado por Guidesk al cerrar el mes
  - Recordatorios → calculado por Guidesk (salen el día 11 y el 15)
  - Pagos y llamadas → lo escribe staff
- Solo lectura: los montos.
- Qué probar:
  - Abre el último mes cerrado → «Marisquería Brisa» y «Café y Cacao La Loma» salen pagados.
  - Mira «Soda La Ceiba» y «Bosque Nuboso Tours» → sin pagar: «Por cobrar» o «Vencido», según la fecha.
  - Mira «Artesanía El Guayabo» → «Guidesk le paga»: sus canjes valen más que su comisión.
  - Toca «Ver» en uno pagado → la factura es de prueba (empieza con PRUEBA-), no una factura real.
  - Registra un pago con fecha futura → «La fecha debe estar entre el inicio del mes y hoy.»
  - Registra un pago y luego «Deshacer pago» → vuelve a «Por cobrar» o «Vencido».
- Cuidado: solo anota; no mueve dinero. Un pago registrado aquí lo ve el comercio en su panel. «Deshacer pago» no se puede si un pago a un anfitrión ya depende de ese cobro: «Un pago a anfitriones ya depende de este cobro; no se puede deshacer.» Los dueños reciben correos automáticos al cerrar el mes y, si no pagan, el día 11 y el 15.

### Pagos
- URL: `/es/admin/payouts`
- Para qué sirve: preparar lo que Guidesk les paga a los anfitriones el último día hábil del mes.
- Cómo se llega: «Pagos» (teléfono: «Más» → «Pagos»).
- Cómo funciona:
  - Arriba están los tres pasos: «Descargar la lista para el banco», «Pagar en el banco» y «Marcar como pagados». El paso de ahora está marcado.
  - Tres números: «Listo para pagar», «Faltan datos» y «Espera a comercios».
  - Cada anfitrión sale «Listo», «Faltan datos», «Espera a N comercios» (con todos los comercios que no han pagado) o «Pasa a …» (menos de ₡5 000).
  - «Pedir datos» le escribe al anfitrión que no tiene datos de pago.
  - «Descargar lista del banco» congela los pagos listos en un lote y descarga la lista (pide passkey).
  - Después de pagar en el banco, «Marcar como pagados»: marca solo los que salieron (pide passkey).
  - «Pagos anteriores» lista los pagos por día, con cuántos anfitriones y el monto.
- Datos que muestra y de dónde vienen:
  - Montos y compras → calculado por Guidesk (parte del anfitrión en cada compra)
  - Datos de pago (solo una pista) → lo escribe el anfitrión en su cuenta
- Solo lectura: los montos y los «Pagos anteriores».
- Qué probar:
  - Abre la página → «Casas del Bosque (prueba)» y «Villas Colibrí (prueba)» salen «Listo».
  - Mira «Cabaña al tope (prueba)» → «Faltan datos» y el botón «Pedir datos».
  - Mira «Casa Tucán (prueba)» → «Espera a 1 comercio» y «Bosque Nuboso Tours no ha pagado».
  - Toca «Pedir datos» dos veces → la segunda vez: «Ya le pedimos los datos en los últimos 7 días.»
  - Mira «Pagos anteriores» → sale un día con «1 anfitrión».
- Cuidado: «Pedir datos» manda un correo sin confirmar (a las cuentas ficticias no les llega). «Marcar como pagados» manda un correo a cada anfitrión pagado. La lista del banco tiene datos completos: bórrala después. Si no te toca probar pagos, no uses «Descargar lista del banco».

### Cuentas
- URL: `/es/admin/accounts`; la guía de una casa: `/es/admin/accounts/<cuenta>/properties/<casa>/guide`
- Para qué sirve: ver las cuentas de anfitriones, su equipo, sus casas con el plan de cada una, sus respuestas de IA y su tarjeta.
- Cómo se llega: «Cuentas» (teléfono: «Más» → «Cuentas»).
- Cómo funciona:
  - Arriba dice «N cuentas de anfitriones · M casas».
  - Filtra con «Todas», «Tarjeta falló» y «Llegó al tope». Cada uno dice cuántas hay. Busca con «Buscar cuenta o correo»; hay 25 cuentas por página.
  - Cada fila muestra las casas y sus planes, y las respuestas del mes con una barra. La barra se pone naranja desde 80 %.
  - Toca una cuenta: su panel se abre al lado y la fila queda marcada.
  - El panel muestra lo que paga «al mes» y las respuestas del mes.
  - «Casas»: cada casa con su foto, su nombre, «zona · Guía publicada» (o «Sin publicar», o «Sin guía») y su selector de plan. Al cambiar un plan salen «Nota (por qué)» y «Guardar planes» (pide passkey).
  - Toca el nombre de una casa: su ficha reemplaza el panel. Muestra la foto, el estado de la guía, «Lugar», «Plan», «Idiomas de la guía», «Última publicación», «Falta por completar», «Calendarios conectados» (solo el nombre del canal) y «Reservas próximas» (solo cuántas). «‹ nombre de la cuenta» vuelve al panel.
  - «Ver la guía» (solo con la guía publicada) abre, en la misma pestaña, «Guía de …»: la guía publicada como la ve un huésped con reserva, solo para ver. Debajo del título dice «Publicada el … · nombre de la cuenta».
  - En «Guía de …», la tarjeta «Es la guía publicada, solo para ver» dice que los códigos, la clave del Wi-Fi y la nota de check-in salen ocultos, que no muestra chats ni datos de huéspedes y que la visita no cuenta en las estadísticas del anfitrión. «Idioma» cambia entre «Español» e «Inglés» (solo si la guía tiene los dos). Abre en el idioma de Admin si la guía lo tiene. «Editar casa» abre «Entrar a …». «‹ nombre de la casa» vuelve a la ficha.
  - «Equipo»: cada persona con su correo y su rol (Dueño, Administrador, Invitado), y abajo las invitaciones que no han vencido, con «Invitación pendiente».
  - «Agregar casa», a la derecha de «Casas», y «Editar casa», en la ficha de una casa, abren «Entrar a …»: el soporte de Guidesk dentro de la cuenta (ver «Soporte en la cuenta de un anfitrión»).
  - «Tope y precio propios» → «Cambiar»: tope de respuestas y precios propios de la cuenta.
  - «Tarjeta»: marca y últimos 4 números, y «Ver cobros». Si un mes está sin pagar, los cobros ya salen abiertos, con «Reintentar» y «Condonar» (piden passkey).
  - «Regalar respuestas»: «+100» abre el formulario; también hay +50 y «Otra cantidad». Con nota → «Regalar» (pide passkey).
  - «Cobros y límites», arriba de la página, abre «Empezar a cobrar los planes» y «Ayuda con IA por propiedad (al mes)».
- Datos que muestra y de dónde vienen:
  - Cuenta, correo y casas → lo escribe el anfitrión
  - «Equipo» → las personas que el dueño invitó; «Invitación pendiente» → invitaciones sin aceptar
  - Ficha de una casa → lo escribe el anfitrión; «Reservas próximas» → sus calendarios y reservas; «Falta por completar» → calculado por Guidesk
  - «Guía de …» → la última versión que publicó el anfitrión (no su borrador); el código de Beneficios es el de ejemplo
  - «Respuestas del mes» → actividad de huéspedes
  - Plan de cada casa → lo elige el dueño o staff
  - Precios propios y respuestas regaladas → lo escribe staff
  - Tarjeta → la página de pago; cobros → calculado por Guidesk
  - «Al día», «Llegó al tope», «Tarjeta falló» o «Sin tarjeta» → calculado por Guidesk
- Solo lectura: el nombre, el correo, las casas, el equipo, la ficha y la guía de cada casa. Ni la ficha ni la guía muestran nombres de huéspedes, códigos de acceso, la clave del Wi-Fi ni direcciones de calendarios. Cada vez que alguien abre «Guía de …», Guidesk anota quién y qué casa; el anfitrión no recibe aviso.
- Qué probar:
  - Toca «Tarjeta falló» → sale «Cabinas Sol (prueba)». En su panel, los cobros ya están abiertos: «Falló» y «próximo intento el …».
  - Toca «Llegó al tope» → sale «Cabaña al tope (prueba)», con la barra naranja.
  - Abre «Casas del Bosque (prueba)» y toca «Ver cobros» → la tarjeta es Visa •••• 4242 y su último mes dice «Pagado».
  - En una cuenta «(prueba)», pon 3 casas activas en Free → «Una cuenta tiene como máximo 2 casas Free activas.»
  - Guarda planes sin nota → «Escribe una nota de 1 a 200 caracteres.»
  - Regala 100 respuestas con nota → «Recarga de 100 respuestas agregada.» y la ves en «Recargas abiertas».
  - Abre «Casas de prueba» → en «Equipo» sale el dueño primero, después los administradores e invitados, y al final las invitaciones pendientes.
  - Toca una casa con la guía publicada → la ficha dice «Guía publicada» y sus filas; «Ver la guía» abre «Guía de …» en la misma pestaña, en español. Ningún código ni la clave del Wi-Fi se ven. Toca «Inglés» → la guía cambia a inglés. Vuelve con «‹ nombre de la casa» a la ficha y con «‹ Casas de prueba» al panel.
  - Una casa sin publicar → la ficha no tiene «Ver la guía».
- Cuidado: prueba en las cuentas que dicen «(prueba)». «Casas de prueba» es la cuenta con la que todos prueban el portal de anfitrión. En staging los cobros son simulados: no se cobra dinero. **No cambies «Empezar a cobrar desde»**: manda un correo a cada dueño con casas de pago y activa los cobros de todas las cuentas. Debe decir «Los planes no se cobran: dura el piloto.» Tampoco cambies «Ayuda con IA por propiedad (al mes)»: afecta a todas las casas de inmediato. «Condonar» no se puede deshacer.

![Cuentas](../img/staff-cuentas-d.jpg)

### Soporte en la cuenta de un anfitrión
- URL: las páginas del anfitrión (`/es/properties/<casa>`, `/es/properties/new/blank` y las que se abren desde ahí), con la barra de soporte arriba
- Para qué sirve: crear casas y editar casas, guías y extras de un cliente para darle el servicio o soporte, sin pedirle permiso antes.
- Cómo se llega: «Cuentas» → una cuenta → «Agregar casa», o una casa → «Editar casa».
- Cómo funciona:
  - «Entrar a …» pide el «Motivo» (de 3 a 200 caracteres) y después la passkey del administrador, cada vez. «Cancelar» no abre nada. Mientras espera la passkey, la ventana deja usar el selector de passkeys de un gestor de contraseñas (por ejemplo LastPass) que aparece sobre la página.
  - El acceso dura 60 minutos. Arriba de cada página sale «Estás en la cuenta de … como Guidesk · quedan N min» y «Salir». La barra sigue arriba al bajar por la página.
  - El menú muestra solo «Propiedades» y «Extras». Cualquier otra página dice «No encontramos lo que buscas.» y la barra sigue arriba.
  - La casa muestra «Datos y fotos», «Guía», sus códigos y la clave del Wi-Fi como «•••• Oculto» u «Oculta» con «Cambiar», en tarjetas: dos columnas en computadora, una en el teléfono. Las pestañas son «Resumen», «Guía», «Vista previa» y «Extras».
  - «Vista previa» muestra la guía sin «Probar el chat». «Extras» muestra «Lo que ofreces» sin las pestañas «Pedidos» e «Historial».
  - En «Propiedades», «Agregar propiedad» abre el formulario de una casa nueva, igual que «Agregar casa».
  - En «Datos y fotos» se escribe un código o una clave nueva sin ver la guardada. La nota de check-in sale como «•••• Oculta · Cambiar»: se reemplaza, no se lee. No se borra ningún código.
  - «Agregar casa» abre el formulario de una casa nueva. Dice el plan en que queda y su precio («Esta casa queda en Free, sin costo.»); el soporte no elige el plan. Si no caben más casas: «Esta cuenta no puede agregar más casas. Cambia su plan en «Cuentas».»
  - «Salir» cierra el acceso y vuelve a la cuenta en «Cuentas». Al terminar el tiempo sale «Se terminó el tiempo de soporte.» con «Volver a Administración».
  - Entrar a otra cuenta cierra el acceso anterior: hay uno abierto a la vez.
- Datos que muestra y de dónde vienen:
  - Casas, guías y extras → lo escribe el anfitrión (o el soporte)
  - Si un código, la clave o la nota están guardados → calculado por Guidesk (nunca el valor)
  - Plan y precio de la casa nueva → el ajuste «casas nuevas» de la cuenta y sus precios
  - Minutos que quedan → calculado por Guidesk
- Solo lectura: códigos, clave del Wi-Fi y nota (solo se reemplazan). El soporte no ve ni cambia reservas, huéspedes, conversaciones, direcciones de calendarios, el equipo, la tarjeta, los pagos ni el dueño, y no puede quitar casas ni borrar guías.
- Qué probar:
  - En «Casas de prueba», «Editar casa» sin motivo → «Escribe el motivo, de 3 a 200 caracteres.»
  - Escribe un motivo y confirma con tu passkey → abre la casa con la barra «quedan 60 min».
  - Con LastPass (u otro gestor que muestre su propio selector de passkeys), «Entrar con mi passkey» → el selector se puede tocar; ciérralo → la ventana sigue abierta para volver a intentar.
  - Baja por la casa en el teléfono → la barra de soporte sigue arriba y la barra del teléfono queda debajo de ella.
  - Abre `/es/calendar` → «No encontramos lo que buscas.», con la barra arriba.
  - Cambia la clave del Wi-Fi en «Datos y fotos» → «Datos guardados.» y el campo queda vacío. Si la clave no se muestra a los huéspedes, «Mostrar la contraseña desde que el huésped abre su enlace» está desactivado, con «Solo el anfitrión puede activarlo.» debajo. Si ya se mostraba, sigue igual con la clave nueva.
  - «Salir» → vuelves a la cuenta en «Cuentas».
  - Con el dueño de esa cuenta, abre «Registro de seguridad» → «Guidesk entró a tu cuenta para darte soporte: «tu motivo»» y «Guidesk salió de tu cuenta e hizo cambios».
- Cuidado: cada entrada queda en el registro de seguridad del dueño, y si cambias algo, el dueño recibe un correo «Guidesk hizo cambios en tu cuenta» al terminar. Prueba solo en las cuentas que dicen «(prueba)» o en «Casas de prueba», nunca en la cuenta de un anfitrión real. Cada cambio queda en el historial del equipo con el valor anterior y el nuevo (los códigos solo como «cambiado»). Se puede entrar hasta 10 veces por hora.

### Usuarios
- URL: `/es/admin/users`
- Para qué sirve: ver quién administra Guidesk. La cuenta principal también agrega y quita administradores.
- Cómo se llega: «Usuarios» (teléfono: «Más» → «Usuarios»).
- Cómo funciona:
  - La lista muestra cada administrador, quién lo agregó y cuándo. La cuenta principal lleva «Principal» y dice «No se puede quitar».
  - Debajo salen las invitaciones: «Pendiente» («Entra con este correo y crea su passkey») o «Venció» («Pasaron 7 días sin que entrara»).
  - Al final, «Quién crea cada usuario» explica quién crea cada tipo de cuenta.
  - Solo la cuenta principal ve «Agregar administrador» → «Correo» → «Continuar». Después confirma con su passkey. El aviso dice «Vas a darle a … acceso de administrador a Guidesk.»
  - La persona invitada recibe un correo. Entra con ese correo y llega al portal del equipo, que le pide una passkey.
  - «Quitar acceso» pregunta «¿Quitar el acceso de …?» y pide la passkey. La persona deja de ser administrador y se cierran todas sus sesiones.
  - En una invitación, «Quitar acceso» la borra e «Invitar de nuevo» manda otra.
  - Los demás administradores ven la página sin botones, con «Solo … puede agregar o quitar administradores.»
- Datos que muestra y de dónde vienen:
  - Administradores e invitaciones → lo escribe la cuenta principal
  - «Pendiente» o «Venció» → calculado por Guidesk (7 días)
- Solo lectura: todo, salvo para la cuenta principal.
- Qué probar:
  - Abre la página con una cuenta que no es la principal → no hay botones y sale «Solo … puede agregar o quitar administradores.»
  - (Cuenta principal) Invita un correo tuyo de prueba → passkey → «Le enviamos un correo a …» y sale «Pendiente».
  - (Cuenta principal) Invita el mismo correo otra vez → «Ese correo ya tiene una invitación pendiente.»
  - (Cuenta principal) Haz dos cambios seguidos → cada uno pide la passkey otra vez.
  - Entra con el correo invitado → llegas al portal del equipo y te pide una passkey.
  - (Cuenta principal) Quita esa invitación o ese acceso → la lista se actualiza y la persona ya no puede abrir el portal.
- Cuidado: solo la cuenta principal (el fundador) prueba los cambios. Quitar un acceso cierra todas las sesiones de esa persona al instante. Se pueden hacer hasta 10 cambios por hora.

![Usuarios, como administrador que no es el principal](../img/staff-usuarios-d.jpg)

### Inicio sin espacio de trabajo (cuenta del equipo)
- URL: `/es/home`
- Para qué sirve: lo que ve una cuenta del equipo sin casas propias cuando abre el portal de anfitrión.
- Cómo se llega: inicia sesión con una cuenta de administrador sin espacio de trabajo y abre `/es/home`, o cualquier página del portal de anfitrión que necesite casas.
- Cómo funciona:
  - Al iniciar sesión, esta cuenta va directo al portal del equipo.
  - Las páginas que necesitan casas muestran «Todavía no tienes propiedades aquí» y «Entraste como administrador de Guidesk. Para manejar propiedades propias, crea un espacio de trabajo.»
  - «Ir a Administración» (el botón principal) abre Resumen.
  - «Crear espacio» abre el formulario con «Nombre del nuevo espacio de trabajo» → «Crear». «Cancelar» vuelve a los botones.
  - Si la cuenta también tiene un comercio, sale «Ir al panel de comercio».
  - Abajo está «Cerrar sesión».
  - El menú solo muestra «Mi cuenta» y «Seguridad», que sí abren.
- Datos que muestra y de dónde vienen:
  - El texto y los botones → calculado por Guidesk según la cuenta
- Solo lectura: todo, salvo «Crear espacio».
- Qué probar:
  - Inicia sesión con una cuenta del equipo sin espacio → llegas a Resumen.
  - Abre `/es/home` → sale «Todavía no tienes propiedades aquí» con «Ir a Administración» y «Crear espacio».
  - Toca «Ir a Administración» → abre Resumen.
  - Toca «Crear espacio» y luego «Cancelar» → vuelven los botones.
  - Abre «Seguridad» → funciona normal.
- Cuidado: «Crear espacio» con un nombre crea un espacio de trabajo de verdad. Úsalo solo si te toca probar eso.

![Una cuenta del equipo sin espacio de trabajo](../img/staff-sin-espacio-d.jpg)

