# CK Miami Shop: ventas y stock

App web para llevar las ventas, el stock, las deudas y el saldo de la tienda. Se publica con GitHub Pages y guarda los datos y las fotos en Supabase. Este repositorio no contiene datos de la tienda.

## Conectar la base de datos

1. En Supabase, crea un proyecto.
2. En **Authentication > Users**, crea un usuario por cada persona, con la opción de confirmar el correo automáticamente.
3. En **Authentication > Sign In / Providers**, desactiva los registros nuevos.
4. En **SQL Editor**, ejecuta [`supabase/setup.sql`](supabase/setup.sql). El resultado debe mostrar solo los correos de esas personas.
5. Copia la URL del proyecto y la clave `sb_publishable_...` en `config.js`. No uses la clave secreta.

## Publicar

En **Settings > Pages**, elige la rama `main` y la carpeta raíz.

## Límites del plan gratis de Supabase

- El proyecto se pausa tras una semana sin uso. Se reactiva desde el panel de Supabase.
- No incluye copias de seguridad automáticas. Usa **Descargar copia** al pie de la app. La copia incluye los registros, pero no las fotos.
