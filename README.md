# Interrail con amigos

Una página estática en español para organizar un viaje Interrail en grupo. Reúne transporte y ruta, tesorería, turismo, comida y alojamiento, además de una lista rápida para los primeros preparativos.

## Ver la web

Abre `index.html` en un navegador o sirve la carpeta con cualquier servidor estático. No necesita compilación.

La web pide iniciar sesión con Google antes de mostrar el viaje. La lista rápida se guarda por cuenta y se sincroniza entre dispositivos mediante Firebase. Los ajustes del proyecto y las reglas de acceso están descritos en [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

## Publicar con GitHub Pages

El workflow de `.github/workflows/pages.yml` publica la web al subir cambios a `main`. En GitHub, configura **Settings → Pages → Build and deployment → Source: GitHub Actions** si el repositorio aún no tiene Pages configurado.

## Compartir el viaje

La interfaz permite invitar por correo o enlace, aprobar solicitudes y gestionar lectores y editores. Su activación requiere desplegar el servicio Firebase, añadir las reglas y conectar Resend. Consulta [COMPARTIR_SETUP.md](COMPARTIR_SETUP.md). El logotipo se ha obtenido de los recursos públicos de marca de Interrail.
