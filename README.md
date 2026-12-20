# Interrail con amigos

Una página estática en español para organizar un viaje Interrail en grupo. Reúne transporte y ruta, tesorería, turismo, comida y alojamiento, además de una lista rápida para los primeros preparativos.

## Ver la web

Sirve la carpeta con un servidor estático, por ejemplo `python3 -m http.server 8000`, y abre http://localhost:8000. No necesita compilación.

La web pide iniciar sesión con Google antes de mostrar el viaje. La lista de preparativos se guarda por viaje y se sincroniza entre dispositivos mediante Firebase. Los ajustes del proyecto y las reglas de acceso están descritos en [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

## Publicar con GitHub Pages

El workflow de `.github/workflows/pages.yml` publica la web al subir cambios a `main`. En GitHub, configura **Settings → Pages → Build and deployment → Source: GitHub Actions** si el repositorio aún no tiene Pages configurado.

## Compartir el viaje

La interfaz permite crear enlaces de invitación, aprobar solicitudes y gestionar lectores y editores. Funciona con el plan Spark de Firebase dentro de sus cuotas gratuitas. Añade el bloque `firestore-sharing.rules` a las reglas existentes del proyecto como explica [COMPARTIR_SETUP.md](COMPARTIR_SETUP.md). El logotipo se ha obtenido de los recursos públicos de marca de Interrail.

## Activar la planificación compartida

1. Si ya puedes invitar a amigos, conserva todas tus reglas actuales.
2. Copia [planner.rules](planner.rules) y pégalo en **Firestore → Reglas** justo antes de las dos últimas llaves, dentro de `match /databases/{database}/documents`. Pulsa **Publicar**.
3. Recarga la web. Si aparece **Revisar antes de compartir**, úsalo en el dispositivo donde hiciste los cambios. La importación conserva los registros del grupo cuando ya existe un documento con la misma clave, incluidos los ajustes y la ruta.

Si Firestore no autoriza la lectura, el planificador se bloquea. No borres los datos locales de versiones anteriores antes de importarlos desde el navegador que usaste. La importación guarda una copia de seguridad local y conserva los documentos compartidos en caso de conflicto.

## Comprobar el acceso

Abre una invitación en otra cuenta. El viaje queda oculto mientras la solicitud esté pendiente. Tras aprobarla, comprueba el nombre del propietario en el selector. Un lector puede consultar las asignaciones. Al darle permisos de edición, los cambios en Equipo deben verse en las demás sesiones del mismo viaje. Retirar al miembro debe cerrar su vista del viaje compartido.

## Personalizar la ruta

El itinerario inicial va de Sofía a Cádiz. En Transporte y ruta, pulsa Añadir destino o selecciona una parada para modificarla, moverla o quitarla. El mapa representa las ciudades del catálogo. Las fechas incluyen los trenes nocturnos conocidos. Los precios de transporte siguen siendo estimaciones de la ruta original y el descuento del 50 % para 2027 está pendiente de confirmación.

## Administradores y turismo

Añade [admin.rules](admin.rules) una vez dentro de `match /databases/{database}/documents`, antes de las dos llaves finales. Conserva los bloques de viajes y planificación. El permiso Administrador añade gestión de miembros e invitaciones al rol de editor. El propietario conserva su cuenta y nadie puede cambiar su propio rol desde la interfaz.

Las visitas se agrupan por ciudad en el orden de la ruta. Los nombres se comparan ignorando tildes, espacios adicionales y mayúsculas. Las fichas sin ciudad se muestran juntas. La duración opcional se guarda en minutos. Los totales por ciudad suman únicamente duraciones conocidas.
