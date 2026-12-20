# Servidor del asistente

Pendiente de autorización de costes. La web estática permite preparar consultas con el envío desactivado. No se necesitan cambios en las reglas de Firestore. Antes de activar, verifica las tarifas de OpenAI y las cuotas de Cloudflare Workers y D1.

## Activación tras la aprobación

1. Desde esta carpeta, inicia sesión con Wrangler y crea una base D1 en el plan gratuito con `npx wrangler d1 create interrail-quota`. Copia wrangler.toml.example a wrangler.toml y configura database_id y TRIP_ID. Usa el identificador de un único viaje autorizado por el propietario.
2. Ejecuta `npx wrangler d1 execute interrail-quota --remote --command "CREATE TABLE IF NOT EXISTS quota(day TEXT PRIMARY KEY, n INTEGER NOT NULL)"`.
3. Crea una clave restringida para Responses en un proyecto de OpenAI dedicado. Configura alertas de gasto. Despliega con `npx wrangler deploy` y guarda la clave mediante la entrada interactiva de `npx wrangler secret put OPENAI_API_KEY`. Nunca pegues la clave en GitHub, en la web o en el chat.
4. Prueba primero en un entorno controlado y configura endpoint en assistant.js con la URL HTTPS del Worker terminada en /chat. Publica el cliente y verifica respuesta, citas y denegación de acceso. Para suspender el servicio retira el secreto del Worker.

## Seguridad y costes

Firestore valida el token de Firebase en cada solicitud. El Worker comprueba el identificador del viaje, la pertenencia y el rol. Cualquier miembro, incluidos lectores, puede consumir la cuota compartida. D1 guarda solo fecha UTC y contador. Cada solicitud autorizada reserva un intento antes de consultar OpenAI, incluso si luego falla. Hay hasta 10 intentos diarios y una llamada web por intento. Esto no establece un tope monetario. El límite de salida es de 1000 tokens por consulta.

El cliente envía la selección visible, la pregunta y hasta cuatro mensajes anteriores. La selección puede incluir nombres y fechas. No se incluyen los campos de correo, enlaces ni notas privadas. Los textos escritos por los usuarios pueden contener información personal. El servidor usa store=false, sujeto a las políticas de retención de OpenAI. No registres cuerpos ni tokens.

Ejecuta `node test.mjs` desde esta carpeta con Node 24 para probar acceso y cuota con SQLite en memoria y servicios simulados.
