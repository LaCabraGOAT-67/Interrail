# Configurar el inicio de sesión con Google

La web usa Firebase Authentication para identificar cada persona con Google y Cloud Firestore para sincronizar su lista de preparativos entre sus propios dispositivos. Cada cuenta tiene su propio documento; las listas no se comparten automáticamente entre amigos.

## 1. Crear un proyecto Firebase

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/) o usa uno que controles.
2. En **Authentication → Sign-in method**, activa **Google**.
3. En **Authentication → Settings → Authorized domains**, añade `lacabragoat-67.github.io`. Para pruebas locales, añade también `localhost`.
4. En **Firestore Database**, crea una base de datos en modo producción.
5. Registra una aplicación web en la configuración del proyecto y copia su configuración web.

## 2. Añadir la configuración web

Edita `firebase-config.js` y completa `apiKey`, `authDomain`, `projectId` y `appId` con los valores de la aplicación web de Firebase. La configuración web y su API key son identificadores públicos. No pongas aquí una clave privada, contraseña ni clave de cuenta de servicio.

## 3. Proteger los datos

En Firebase Console → **Firestore Database → Rules**, publica estas reglas:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /tripMembers/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Las reglas restringen cada cuenta a su propio documento `tripMembers/{uid}`. El resto de la página puede usarse sin iniciar sesión; al acceder, la lista de preparativos de esa persona se sincroniza con Firebase.
