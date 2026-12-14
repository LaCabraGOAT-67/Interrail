# Activar viajes compartidos y correos

El código del cliente y del servicio está preparado. Para activar las invitaciones hay que desplegar `manageTrip` en el proyecto `ra3-centro-de-estudio` y añadir las reglas. GitHub Pages solo publica la parte visual de la web.

## Coste y aprobación

Se ha preparado **Resend por SMTP**. Su plan gratuito publicado incluye 3.000 correos al mes, con un máximo de 100 al día. Consulta los límites actuales en https://resend.com/pricing antes de crear la cuenta. Las invitaciones, solicitudes y aprobaciones consumen correos separados.

Cloud Functions requiere el plan **Blaze** de Firebase y una cuenta de facturación. Incluye cuotas gratuitas y cobra el uso que las supere, además de posibles costes de infraestructura del despliegue. Consulta https://firebase.google.com/pricing. Un presupuesto de Google Cloud genera alertas, pero no bloquea automáticamente el gasto.

La activación de Blaze y cualquier contratación requieren la aprobación del propietario. El código y la configuración del repositorio no activan facturación.

## Remitente de correo

1. Crea una cuenta en https://resend.com y verifica un dominio que controles mediante sus registros DNS. Los remitentes de prueba solo permiten enviar a la dirección de la propia cuenta. Para invitar a amigos hace falta verificar un dominio.
2. Crea una API key con permiso de envío y úsala como contraseña SMTP. Mantén esa clave en Secret Manager.
3. Edita `functions/.env.ra3-centro-de-estudio` y sustituye `TU_DOMINIO_VERIFICADO` por tu dominio remitente. El servidor `smtp.resend.com` y el usuario `resend` ya están preparados.

## Desplegar el servicio

Desde una máquina con acceso administrativo al proyecto, una vez aprobado y activado Blaze:

```sh
npm install -g firebase-tools
firebase login
cd functions
npm install
cd ..
firebase functions:secrets:set INTERRAIL_SMTP_PASSWORD
firebase deploy --only functions:interrail
```

Introduce la API key de Resend únicamente en la entrada segura del comando de secretos. No la añadas a archivos del repositorio ni al código del navegador.

## Añadir las reglas

Abre Firestore → Reglas y añade el contenido de `firestore-sharing.rules` **dentro de** `match /databases/{database}/documents`, antes de sus llaves finales. Conserva los bloques existentes de `ra3Progress`, `iphone18Progress` y `tripMembers`. Pulsa Publicar. El despliegue anterior no modifica las reglas del proyecto.

## Funcionamiento

- Cada usuario conserva su viaje propio. La primera creación copia su lista anterior de `tripMembers/{uid}`. Un selector permite abrir viajes compartidos o crear otro viaje.
- El propietario crea invitaciones por correo o enlace, con permiso de lectura o edición. Caducan en siete días y se pueden desactivar.
- Cada invitado inicia sesión con Google y solicita acceso. Los enlaces dirigidos a un correo solo admiten esa cuenta verificada.
- El propietario recibe una solicitud dentro de la web y un correo. Puede aprobarla, elegir el rol o rechazarla. El solicitante recibe un correo con la resolución.
- El propietario puede cambiar el rol o retirar a un miembro. El lector puede ver la lista y el editor puede modificarla. Firebase comprueba esos permisos.
- Si SMTP falla, la solicitud o invitación queda registrada y la interfaz indica que el correo no se ha enviado. El enlace se puede copiar.

## Comprobar tras activar

Con dos cuentas de Google distintas, crea una invitación, solicita acceso y aprueba como lector. Comprueba que esa cuenta ve el viaje y tiene las casillas deshabilitadas. Cambia a editor y comprueba la sincronización. Retira el acceso y comprueba que desaparece el viaje. Verifica los correos de invitación, solicitud y aprobación en ambas cuentas.
