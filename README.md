# LuisFSeries Plus

Web de catálogo en español desarrollada con React, Tailwind CSS, Lucide, Vite y Supabase. Conserva la identidad oscura y roja de [LuisFSeries](https://luisfseries.netlify.app/) e incorpora las 55 entradas del [catálogo Wix](https://luisfergz4858.wixsite.com/luisf-series/series1), incluidas sus 56 fichas de origen, carátulas, sinopsis, temporadas y datos técnicos disponibles. Las fichas enlazan a las páginas originales para consultar los recursos correspondientes.

## Desarrollo local

Requiere Node.js 20.19+ o 22.12+ y npm.

```bash
npm ci
npm run dev
```

Para generar los archivos de producción:

```bash
npm run build
npm run preview
```

La colección incluida en `src/data/catalog.json` permite navegar, buscar, filtrar y guardar favoritos localmente sin configurar ningún servicio.

## Supabase

1. Crea un proyecto en [Supabase](https://supabase.com/dashboard).
2. En SQL Editor ejecuta primero `supabase/schema.sql` y después `supabase/seed.sql`. El segundo archivo importa el catálogo inicial de 55 entradas y puede volver a ejecutarse para restaurar esos datos.
3. En la configuración de autenticación habilita el proveedor Email. Define **Site URL** con el dominio de producción y añade las URLs `/login` y `/update-password` del sitio a la lista de redirecciones permitidas (incluye las equivalentes de `http://localhost:5173` durante el desarrollo).
4. Copia `.env.example` a `.env`, e introduce la URL del proyecto y su clave pública publishable/anon en `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
5. Reinicia Vite o vuelve a desplegar el sitio para aplicar las variables.

El catálogo público se leerá desde Supabase. El servicio también gestiona el registro, inicio y recuperación de sesión, favoritos por cuenta y reportes de enlaces. Las políticas RLS protegen los favoritos de otros usuarios y permiten que un visitante autenticado envíe sus propios reportes. Consulta los reportes en el Table Editor de Supabase. La clave de servicio debe permanecer fuera del frontend.

## Administración del catálogo

Ejecuta `supabase/admin.sql` después del esquema para habilitar el panel `/admin` y las políticas de edición. Ejecuta también `supabase/image-albums.sql` para asociar cada título a un álbum de ImgBB. El propietario del proyecto puede conceder acceso a una cuenta de Supabase Auth existente desde SQL Editor:

```sql
insert into public.catalog_admins (user_id)
select id from auth.users where lower(email) = lower('correo-del-administrador@example.com')
on conflict (user_id) do nothing;
```

La pertenencia a esta tabla solo puede modificarse desde el backend autorizado. El administrador puede añadir y editar títulos, agregar temporadas con carátulas y enlaces y registrar datos técnicos desde la web. Los cambios de títulos existentes se guardan individualmente desde sus ventanas de edición. La descripción admite Markdown, incluida una vista previa con encabezados, listas, negritas, enlaces y tablas. Las cuentas normales pueden editar su propio nombre de usuario y avatar desde el perfil.

### Carga de imágenes con ImgBB

En Netlify, configura `IMGBB_API_KEY` en Environment variables como un secreto disponible para Functions. Para desarrollo local con Netlify Dev, utiliza la misma variable en `.env`, excluido de Git. Nunca añadas el prefijo `VITE_` a esta clave. En otro proyecto de Supabase, configura también `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de ejecución de la función de Netlify.

1. Crea el álbum correspondiente al nuevo título en ImgBB y vincula su URL desde Multimedia. Las series existentes ya tienen su álbum.
2. Pulsa Cambiar en la carátula, el fondo o la imagen de temporada y selecciona Subir imagen. Se convierte a WebP antes de enviarla a la función de Netlify.
3. La función verifica la cuenta y la pertenencia a `catalog_admins` en Supabase antes de usar la API de ImgBB. La imagen se guarda en tu cuenta y se devuelve su enlace directo.
4. La API pública de ImgBB no permite asignar imágenes a álbumes. Desde la ventana de edición, abre la imagen en ImgBB, selecciona el álbum del título en Editar y guarda. Después pulsa Verificar álbum en LuisFSeries Plus. Las imágenes subidas desde el panel solo se incorporan a la ficha después de comprobar su pertenencia al álbum.

## Publicidad con Adsterra

La web tiene zonas de banners identificadas en portada, catálogo y fichas de detalle. Para activarlas, registra el dominio y crea los bloques desde tu [panel de Adsterra](https://publishers.adsterra.com/). Obtén el código aprobado de cada banner con **Get Code**.

Configura estas variables en `.env` o en las variables de tu plataforma de alojamiento.

| Variable | Bloque |
| --- | --- |
| `VITE_ADSTERRA_HOST` | Dominio del script suministrado por Adsterra, sin `https://` |
| `VITE_ADSTERRA_SITE` | Dominio del sitio aprobado para mostrar los anuncios |
| `VITE_ADSTERRA_SCRIPT_PATH` | Ruta del script, con `{key}` en lugar de la clave (por ejemplo `/22/{key}`) |
| `VITE_ADSTERRA_TOP_KEY` | Banner de portada 728×90 |
| `VITE_ADSTERRA_CATALOG_KEY` | Banner de catálogo 468×60 |
| `VITE_ADSTERRA_DETAIL_KEY` | Banner de ficha 300×250 |
| `VITE_ADSTERRA_MOBILE_KEY` | Banner móvil 320×50 |

Las claves se obtienen del campo `key` del código iframe del proveedor. Los anuncios se cargan en iframes aislados cuando las variables están presentes. Sin credenciales se muestran espacios reservados. Comprueba el renderizado, el dominio de cada script y la aprobación de las zonas en Adsterra antes de activar la monetización.

## Despliegue

Importa este repositorio en Netlify y utiliza `npm run build` como comando de compilación y `dist` como directorio de publicación. `netlify.toml` incluye estos ajustes, la regla para acceder directamente a las rutas de React y las variables públicas de producción de Supabase y Adsterra aprobadas para `luisfseriesplus.netlify.app`. Para otro dominio, actualiza la configuración de autenticación y las zonas publicitarias correspondientes.

Las 55 series del catálogo están asociadas a álbumes individuales de [ImgBB](https://luis-fernando-gu4.imgbb.com/albums). Sus carátulas, fondos e imágenes de temporadas se sirven desde ImgBB en formato WebP. Las copias locales optimizadas se conservan como archivos del proyecto.
