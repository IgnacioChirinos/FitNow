# FitNow

Aplicación web móvil (PWA) diseñada para usarse como app en el celular y desplegarse en Vercel.

## Qué incluye
- **Registro de comidas con IA (Gemini API):** toma una foto del plato o escribe lo que comiste en lenguaje natural; la IA desglosa ingredientes, calorías y macros (editable antes de guardar). Las fotos se comprimen en el cliente y no se almacenan.
- **Armar comidas y menús con IA:** genera 3 opciones para una comida según las calorías y proteína restantes del día, o arma un menú completo diario.
- **Tracker de peso, % grasa y metas por mes:** define objetivos para un mes o fecha específica, visualiza tu curva de tendencia vs. trayectoria ideal y calcula tu ritmo semanal real vs. necesario.
- **Garmin Connect Personal API:** sincroniza gasto diario total (reposo + activas + pasos) y entrenamientos directamente desde tu cuenta personal de Garmin, con respaldo manual.
- **Autenticación privada con Supabase:** login con correo/contraseña o enlace mágico, aislamiento por usuario (RLS) y lista blanca opcional (`ALLOWED_EMAILS`).

## Configuración paso a paso

### 1. Supabase (Base de datos + Auth)
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Abre **SQL Editor → New Query**, pega el contenido de `supabase/schema.sql` y ejecútalo.
3. En **Project Settings → API**, copia `Project URL` y `anon public key`.
4. En **Authentication → URL Configuration**, agrega tu URL local (`http://localhost:3000/auth/callback`) y tu URL de producción en Vercel (`https://tu-app.vercel.app/auth/callback`).

### 2. Gemini API
1. Crea una API key en [Google AI Studio](https://aistudio.google.com/apikey).
2. Guárdala en `GEMINI_API_KEY`.

### 3. Garmin Connect (opcional)
1. Entra a **Garmin Connect Web → Configuración de cuenta → Personal API Key**.
2. Genera una llave personal y cópiala.
3. Puedes ponerla en `GARMIN_PERSONAL_API_KEY` (recomendado si la app es solo para ti) o guardarla cifrada desde **Ajustes** dentro de la app (requiere `APP_ENCRYPTION_SECRET`).

### 4. Variables de entorno (`.env.local` y Vercel)
Copia `.env.example` a `.env.local` y completa tus valores:

```bash
cp .env.example .env.local
```

### 5. Ejecutar en local
```bash
npm install
npm run dev
```

Abre `http://localhost:3000`. Si aún no configuras Supabase, la app inicia en **modo vista previa local** para que puedas explorar todas las pantallas.

### 6. Subir a Vercel e instalar en tu celular
1. Sube este repositorio a GitHub e impórtalo en [vercel.com](https://vercel.com).
2. Agrega las mismas variables de entorno en **Project Settings → Environment Variables**.
3. Abre la URL de Vercel en Safari (iPhone) o Chrome (Android) y elige **Agregar a pantalla de inicio**.
