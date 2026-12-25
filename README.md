# LuisFSeries Plus

Web de catálogo en español desarrollada con React, Tailwind CSS, Lucide, Vite y Supabase. Conserva la identidad oscura y roja de [LuisFSeries](https://luisfseries.netlify.app/) e incorpora las 55 entradas del [catálogo Wix](https://luisfergz4858.wixsite.com/luisf-series/series1), sus carátulas, sinopsis, temporadas y datos técnicos disponibles. Los botones Descargar utilizan los enlaces de las temporadas publicados en las fichas de Wix.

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

### Fotos de perfil

Ejecuta `supabase/profile-photos.sql` una vez en el SQL Editor del proyecto. Crea el espacio privado `profile-photos` y limita cada cuenta autenticada a su propio archivo `avatar.webp`.

En el registro y en Mi perfil se pueden elegir fotos JPG, PNG, WebP o AVIF de hasta 10 MB. Arrastra la imagen dentro del círculo, ajusta el zoom o gírala y pulsa **Aplicar recorte**. Puedes volver a **Ajustar foto** antes de guardar el perfil o completar el registro. El navegador genera una copia WebP de hasta 320 × 320 píxeles. Si el registro requiere confirmar el correo, la foto se conserva temporalmente en el navegador de registro para subirla al iniciar sesión en las siguientes 24 horas. También se admiten enlaces HTTPS.

## Administración del catálogo

Ejecuta `supabase/admin.sql` después del esquema para habilitar el panel `/admin` y las políticas de edición. Ejecuta `supabase/image-albums.sql`, `supabase/catalog-artwork.sql` y, a continuación, `supabase/imported-artwork.sql` para asociar automáticamente las imágenes y sus créditos a los álbumes internos del catálogo. El propietario del proyecto puede conceder acceso a una cuenta de Supabase Auth existente desde SQL Editor:

```sql
insert into public.catalog_admins (user_id)
select id from auth.users where lower(email) = lower('correo-del-administrador@example.com')
on conflict (user_id) do nothing;
```

La pertenencia a esta tabla solo puede modificarse desde el backend autorizado. El administrador puede añadir y editar títulos, agregar temporadas con carátulas y enlaces y registrar datos técnicos desde la web. Los cambios de títulos existentes se guardan individualmente desde sus ventanas de edición. La descripción admite Markdown, incluida una vista previa con encabezados, listas, negritas, enlaces y tablas. Las cuentas normales pueden editar su propio nombre de usuario y avatar desde el perfil.

### Importación de datos mediante un enlace de IMDb

En Agregar contenido o Editar contenido, pulsa Importar desde IMDb y pega el enlace de una serie o película. La función de Netlify comprueba los permisos del administrador y consulta el identificador en [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access/en). Si hay un extracto de Wikipedia disponible, se incluye su atribución y licencia en la descripción. No se necesita configurar una clave de Wikimedia.

Selecciona los campos que quieres importar desde la vista previa. La información técnica se añade a los datos que falten y las temporadas se preparan cuando todavía están vacías. Las carátulas disponibles en [Fanart.tv](https://api.fanart.tv/), [TVmaze](https://www.tvmaze.com/api) y los carteles reutilizables de Wikimedia Commons se pueden importar al mismo tiempo. Las imágenes se optimizan a WebP, se alojan en ImgBB y se registran en el álbum con sus créditos. Los enlaces de descarga se completan en el editor.

Para habilitar Fanart.tv, genera una [clave de proyecto](https://fanart.tv/get-an-api-key/) y configura `FANART_API_KEY` como variable privada de Netlify Functions. Vuelve a ejecutar `supabase/imported-artwork.sql` si el esquema ya estaba instalado. El importador consulta Fanart.tv por el identificador de IMDb para buscar portadas, fondos y temporadas, priorizando las imágenes en español cuando están disponibles. Las imágenes conservan los derechos de sus respectivos titulares según las [condiciones de Fanart.tv](https://fanart.tv/terms-and-conditions/).

Cuando Fanart.tv devuelve varias imágenes para una portada, un fondo o una temporada, pulsa Elegir para abrir sus miniaturas y seleccionar la que deseas guardar. Puedes elegir de forma independiente para cada temporada antes de importar.

En las ventanas Cambiar imagen de portada, Cambiar imagen de fondo y Cambiar temporadas y versiones, pulsa Buscar en Fanart.tv para buscar directamente por el título actual o por un enlace de IMDb. Si Fanart.tv no tiene la imagen, el buscador utiliza TVmaze para series y los carteles reutilizables de Wikimedia Commons. Elige la ficha correcta y la imagen deseada. En las carátulas de series puedes elegir la temporada, con su número preseleccionado cuando el nombre lo identifica. La imagen elegida se guarda en ImgBB y se incorpora al álbum. Guarda los cambios de la ventana de edición para aplicarla a la ficha.

El botón Buscar en Google Imágenes está disponible directamente en las ventanas de portada, fondo y carátula de temporada. Abre una búsqueda preparada para ese campo, incluso cuando las otras fuentes ofrecen imágenes. Puedes subir el archivo encontrado, pegar la imagen copiada o pegar su dirección directa en el campo y pulsar Importar enlace. Se optimiza a WebP y se incorpora al álbum mediante ImgBB. Los enlaces deben apuntar a imágenes públicas accesibles de hasta 3 MB. Si un sitio bloquea el acceso, descarga primero el archivo y súbelo al editor.

Si Wikidata no puede completar la consulta y Fanart.tv encuentra una coincidencia, el editor permite importar el título y las imágenes disponibles. El resto de los datos puede completarse más tarde.

### Carga de imágenes con ImgBB

En Netlify, configura `IMGBB_API_KEY` en Environment variables como un secreto disponible para Functions. Para desarrollo local con Netlify Dev, utiliza la misma variable en `.env`, excluido de Git. Nunca añadas el prefijo `VITE_` a esta clave. En otro proyecto de Supabase, configura también `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de ejecución de la función de Netlify.

1. Cada título tiene su propio álbum en Multimedia → Ver álbum. Los álbumes existentes se rellenan a partir de las carátulas, fondos y temporadas del catálogo.
2. Pulsa Subir imágenes desde el álbum para seleccionar uno o varios archivos a la vez. Cada archivo se convierte a WebP antes de enviarlo a la función de Netlify. En la edición de carátulas, fondos o temporadas puedes subir una imagen individual.
3. La función comprueba los permisos en `catalog_admins`, aloja la imagen en ImgBB y registra su enlace en el álbum del título en Supabase. Las imágenes subidas durante la creación de un título se registran junto con su ficha al guardarla.
4. Puedes reutilizar las imágenes del álbum para cualquier campo de multimedia del mismo título. Los enlaces originales a álbumes de ImgBB son opcionales y se mantienen como referencia histórica.
5. Usa el botón de papelera para eliminar una imagen del álbum. Si está en uso en la ficha, se solicita confirmación para retirar también esas referencias. El archivo sigue alojado en ImgBB.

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
| `VITE_ADSTERRA_NATIVE_KEY` | Identificador público del banner nativo, tomado de `container-…` |
| `VITE_ADSTERRA_NATIVE_SCRIPT_PATH` | Ruta del script nativo, con `{key}` en lugar del identificador |

En portada se usa el bloque nativo entre secciones. En los catálogos de series, películas y novedades aparece después de 12 carátulas cuando hay al menos 18 resultados. El bloque se carga al aproximarse a la pantalla y conserva la etiqueta «PUBLICIDAD». Para actualizar los códigos de Adsterra, compara las cinco unidades activas de **Websites → Get code** con el dominio y las rutas de `netlify.toml`. Publica de nuevo si cambian. Las estadísticas de Adsterra permiten agrupar los resultados por unidad con **Statistics → Placement**.

Las claves se obtienen del campo `key` del código iframe del proveedor. Los anuncios se cargan en iframes aislados cuando las variables están presentes. Sin credenciales se muestran espacios reservados. Comprueba el renderizado, el dominio de cada script y la aprobación de las zonas en Adsterra antes de activar la monetización.

## Despliegue

Importa este repositorio en Netlify y utiliza `npm run build` como comando de compilación y `dist` como directorio de publicación. `netlify.toml` incluye estos ajustes, la regla para acceder directamente a las rutas de React y las variables públicas de producción de Supabase y Adsterra aprobadas para `luisfseriesplus.netlify.app`. Para otro dominio, actualiza la configuración de autenticación y las zonas publicitarias correspondientes.

Las carátulas, fondos e imágenes de temporadas se sirven desde ImgBB en formato WebP. Los álbumes se gestionan en LuisFSeries Plus y sus asociaciones se almacenan en Supabase. Las copias locales optimizadas se conservan como archivos del proyecto.
