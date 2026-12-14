# Activar las invitaciones gratuitas

Esta versión utiliza Firebase Authentication, Firestore y GitHub Pages. Funciona con el plan Spark dentro de sus cuotas gratuitas. No necesita Cloud Functions, SMTP, tarjeta ni dominio remitente. Las notificaciones se muestran dentro de la web. Las cuotas gratuitas de Firebase se pueden consultar en https://firebase.google.com/pricing.

## Único paso de activación en Firebase

1. Abre tu proyecto en Firebase Console → Firestore → Reglas.
2. Copia el contenido completo de `firestore-sharing.rules`.
3. Pégalo dentro de `match /databases/{database}/documents`, antes de las dos llaves finales. Conserva los bloques existentes de `ra3Progress`, `iphone18Progress` y `tripMembers`.
4. Pulsa **Publicar** y recarga la web.

Estas reglas permiten crear un viaje propio y consultar los viajes a los que perteneces. El propietario puede gestionar miembros. Los editores pueden cambiar la lista. Los lectores solo pueden verla. Las solicitudes se crean bajo la cuenta autenticada y se validan contra una invitación activa. Los permisos se comprueban en Firestore.

## Uso

- La primera vez que se activa, cada cuenta crea su viaje y copia su lista anterior. El selector de la parte superior permite cambiar entre el viaje propio y los compartidos.
- Pulsa **Invitar al viaje**. Crea un enlace general o uno limitado a un correo concreto. Selecciona lector o editor y copia el enlace para enviarlo por WhatsApp, correo u otro medio.
- Los enlaces caducan en siete días y el propietario puede desactivarlos.
- La persona abre el enlace, inicia sesión con Google y pulsa **Solicitar acceso**.
- El propietario ve el aviso de solicitudes pendientes en el botón **Invitar al viaje**. Puede aprobar o rechazar y elegir el rol definitivo.
- Una vez aprobada, el viaje aparece en el selector de la persona invitada. El propietario puede cambiar el rol o retirar su acceso.
- Los límites de lectura y escritura del plan Spark siguen aplicándose. Esta versión no envía correos automáticos.

## Comprobar tras publicar las reglas

Con dos cuentas de Google distintas, crea una invitación, solicita acceso y aprueba como lector. Comprueba que esa cuenta ve el viaje y tiene las casillas deshabilitadas. Cambia a editor y comprueba la sincronización. Retira el acceso y comprueba que desaparece el viaje. También comprueba un enlace desactivado y otro limitado a un correo diferente.
