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

Hasta publicar el bloque, las nuevas fichas, gastos, rutas y responsabilidades se guardan en el navegador de cada editor, separados por cuenta y viaje. No borres los datos del navegador antes de importarlos. Los preparativos y las invitaciones usan las reglas anteriores.

Los tres itinerarios son propuestas. En **Configurar viaje** se pueden ajustar las fechas, los viajeros, la franja de edad, el descuento y los gastos diarios. Al pulsar una parada se actualizan las noches. La simulación del 50 % para 2027 está pendiente de confirmación. Verificad horarios, cobertura y reservas antes de comprar.
