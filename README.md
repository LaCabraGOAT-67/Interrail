# Rumbo · Interrail con amigos

Una página estática en español para organizar un viaje Interrail en grupo. Reúne transporte y ruta, tesorería, turismo, comida y alojamiento, además de una lista rápida para los primeros preparativos.

## Ver la web

Abre `index.html` en un navegador o sirve la carpeta con cualquier servidor estático. No necesita compilación.

La lista rápida funciona sin iniciar sesión y guarda su progreso en el navegador. Para iniciar sesión con Google y sincronizar la lista de cada cuenta entre sus dispositivos, configura Firebase siguiendo [FIREBASE_SETUP.md](FIREBASE_SETUP.md) y añade los valores de la aplicación web en `firebase-config.js`.

## Publicar con GitHub Pages

El workflow de `.github/workflows/pages.yml` publica la web al subir cambios a `main`. En GitHub, configura **Settings → Pages → Build and deployment → Source: GitHub Actions** si el repositorio aún no tiene Pages configurado.
