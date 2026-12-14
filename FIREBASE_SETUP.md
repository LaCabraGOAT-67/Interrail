# Configurar el inicio de sesión con Google

La web usa el proyecto Firebase `ra3-centro-de-estudio` que se facilitó como ejemplo. Firebase Authentication identifica a cada persona con Google y Cloud Firestore sincroniza su lista de preparativos entre sus propios dispositivos. Cada cuenta tiene su propio documento.

## 1. Comprobar el proyecto Firebase

1. En [Firebase Console](https://console.firebase.google.com/project/ra3-centro-de-estudio), comprueba que **Authentication → Sign-in method → Google** está activado.
2. En **Authentication → Settings → Authorized domains**, comprueba que figura `lacabragoat-67.github.io`.
3. En **Firestore Database**, comprueba que la base de datos está creada.

## 2. Configuración web

`firebase-config.js` contiene la configuración web del proyecto facilitado. Si cambias de proyecto, actualiza `apiKey`, `authDomain`, `projectId` y `appId` con los valores de la nueva aplicación web.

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

Las reglas restringen cada cuenta a su propio documento `tripMembers/{uid}`. La página solicita iniciar sesión antes de mostrar el viaje.

Para activar los proyectos compartidos, añade además el bloque `firestore-sharing.rules` según [COMPARTIR_SETUP.md](COMPARTIR_SETUP.md).
