# Interrail con amigos

Una página estática en español para organizar un viaje Interrail en grupo. Reúne transporte y ruta, tesorería, turismo, comida y alojamiento, además de una lista rápida para los primeros preparativos.

## Ver la web

Abre `index.html` en un navegador o sirve la carpeta con cualquier servidor estático. No necesita compilación.

La web pide iniciar sesión con Google antes de mostrar el viaje. La lista rápida se guarda por cuenta y se sincroniza entre dispositivos mediante Firebase. Los ajustes del proyecto y las reglas de acceso están descritos en [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

## Publicar con GitHub Pages

El workflow de `.github/workflows/pages.yml` publica la web al subir cambios a `main`. En GitHub, configura **Settings → Pages → Build and deployment → Source: GitHub Actions** si el repositorio aún no tiene Pages configurado.

## Compartir el viaje

La interfaz permite crear enlaces de invitación, aprobar solicitudes y gestionar lectores y editores. Funciona con el plan Spark de Firebase dentro de sus cuotas gratuitas. Añade el bloque `firestore-sharing.rules` a las reglas existentes del proyecto como explica [COMPARTIR_SETUP.md](COMPARTIR_SETUP.md). El logotipo se ha obtenido de los recursos públicos de marca de Interrail.
