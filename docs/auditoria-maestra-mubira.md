# Auditoría maestra MUBIRA
**Versión:** 0.2 · **Fecha de corte:** 29 de noviembre de 2026  
**Estado:** EN CURSO — diagnóstico estático y revisión de configuración; faltan pruebas funcionales controladas.  
**Repositorio:** `delgadoniko83-ship-it/-mubira-marketplace`  
**Rama auditada:** `feat/visual-builder-multipantallas`  
**Commit auditado:** `4639c01a149cc777bbaee94418e8608a71e7ad53`  
**PR:** [#2 — Constructor Visual](https://github.com/delgadoniko83-ship-it/-mubira-marketplace/pull/2)

> Este documento es el registro persistente del diagnóstico. Cada siguiente bloque de auditoría debe actualizar esta misma bitácora con evidencia, fecha, estado, decisiones y pendientes. No se debe sustituir por un resumen de chat.

## 1. Objetivo y límites

Auditar MUBIRA como un solo sistema: tienda pública, administrador comercial, administrador técnico, autenticación, Supabase/PostgreSQL/Storage, GitHub, Render, seguridad, experiencia móvil, multimedia, operaciones, pruebas y costos. Hacer ingeniería inversa de la arquitectura actual para definir una evolución más potente sin perder trabajo ni datos.

### Restricciones obligatorias del proyecto
- Mantener el prototipo en costo cero: no añadir servicios pagos, suscripciones, tarjetas ni facturación. Verificar límites vigentes de los planes gratuitos antes de cualquier decisión de infraestructura.
- No usar fotografías ni catálogos reales de otras empresas. Los productos actuales son de demostración hasta recibir material autorizado del cliente.
- Pagos en línea se dejan para la última etapa. El flujo actual de prueba es contra entrega.
- La presentación pública del producto debe ser fotografía + video normal de máximo 10 segundos. El 360° no debe aparecer como función pública; si se conserva, será herramienta interna.
- No modificar políticas, funciones, tablas, buckets ni datos de Supabase durante la auditoría. Los cambios de seguridad se propondrán primero y se implementarán en una fase autorizada.
- No fusionar el PR ni desplegar en Render sin autorización explícita.
- No borrar pedidos ni datos existentes por considerarlos pruebas sin confirmación y una protección real en base de datos.

## 2. Resumen ejecutivo

**Conclusión provisional:** MUBIRA ya tiene una base funcional considerable, pero aún no está listo para producción. La mayor debilidad no es visual: está en la autoridad del servidor sobre pedidos, precios e inventario, en la seguridad de operaciones destructivas y en la reproducibilidad de la base de datos desde GitHub.

### Hallazgos prioritarios

| Prioridad | Hallazgo | Estado |
|---|---|---|
| P0 — crítico | El navegador envía líneas, precios, subtotal, descuentos y total del pedido; la política RLS solo valida la aritmética entre esos campos, no los coteja con el catálogo real. | Confirmado por código y política SQL |
| P0 — crítico | `delete_commercial_history_year(p_year)` elimina todos los registros del año; no filtra `is_test`. La protección añadida en la interfaz puede evitar clics accidentales, pero no protege una llamada RPC directa. | Confirmado por definición SQL |
| P1 — alto | El inventario se administra en productos, pero la tienda no consulta `stock_quantity`, no limita cantidades y el flujo de pedido no descuenta/reserva unidades. | Confirmado por código |
| P1 — alto | No existe cálculo real de transporte: el cálculo público inicializa `shipping=0`; la opción de envío gratis solo muestra el beneficio, no descuenta una tarifa real. | Confirmado por código |
| P1 — alto | Cuatro funciones `SECURITY DEFINER` expuestas a `authenticated` son advertidas por Security Advisor. Sus cuerpos revisan roles, pero deben revisarse privilegios y necesidad de exposición. | Confirmado por Advisor |
| P1 — alto | `protect_mubira_original_theme` no fija `search_path`. | Confirmado por Advisor |
| P1 — alto | La política UPDATE de `site_themes` permite al administrador técnico actualizar el JSON completo, incluida la versión publicada. El bloqueo de publicación solo en el botón no es una barrera de seguridad. | Confirmado por RLS y código |
| P1 — alto | La base de datos registra 27 migraciones, pero la rama contiene 2 archivos SQL cuyos números de versión no coinciden con el historial remoto. La base no es reproducible desde el repositorio. | Confirmado por listado remoto y carpeta GitHub |\n| P1 — alto | Las políticas de Storage se solapan: la regla comercial no excluye `site-themes/`, por lo que un administrador comercial podría escribir en rutas técnicas. | Confirmado por expresiones `pg_policies` |\n| P1 — alto | El bucket público permite lectura anónima de todos los objetos de `mubira-products`, sin separar medios publicados de borradores/rutas técnicas. | Confirmado por configuración del bucket y policy SELECT |
| P1 — alto | El Estudio 360° tiene HTML y JS en el repositorio, pero `index.html` no carga `studio360.js`; el README afirma que hay un botón público que no aparece en el HTML revisado. El bloque 360 sigue incrustado en la tienda, contrario a la decisión de dejarlo interno. | Confirmado por inspección estática |
| P2 — medio | README describe un carrito demostrativo y una etapa sin backend; está desactualizado frente a Supabase, pedidos y paneles reales. | Confirmado |
| P2 — medio | No se encontró `package.json`, suite de pruebas ni configuración de lint/build en el árbol auditado. | Confirmado por árbol del repositorio |
| P2 — medio | El guardado de ficha de producto y la subida multimedia son operaciones separadas; si falla el archivo después de guardar la ficha, queda una actualización parcial. | Confirmado por secuencia del código |
| P2 — medio | El reemplazo de medios puede dejar archivos huérfanos si falla la limpieza posterior; hace falta reconciliación y manejo transaccional/compensatorio. | Riesgo derivado del flujo actual |

## 3. Mapa de arquitectura encontrado (ingeniería inversa)

### 3.1 Tienda pública
- `index.html`: estructura visual, checkout, autenticación/consentimiento y markup del modal 360 antiguo.
- `app.js`: cliente Supabase público, catálogo, carrito, modal de producto, cálculo local de beneficios y creación directa de pedidos.
- `site-content.js`: carga de secciones editables, tarjetas de Espacios y refresco periódico del contenido publicado.
- `styles.css`: estilos principales.
- El sitio se sirve como Static Site; no hay backend propio de Render para validar reglas comerciales.
- El catálogo muestra productos de demostración cuando no hay catálogo publicado; el checkout se bloquea cuando `catalogIsLive` es falso. Esta protección de experiencia no reemplaza validación del servidor.

### 3.2 Administrador comercial
- `admin.html` concentra autenticación, panel, productos, pedidos, historial, promociones y campañas en un archivo grande con CSS y JavaScript embebidos.
- Productos: CRUD básico, categorías, precio COP, costo privado, inventario, foto y video.
- Medios: compresión en navegador, subida a Storage y registro en `product_media`.
- Pedidos: lectura, cambio de estado, marcado/eliminación de pruebas y archivo de pedidos reales.
- Historial: lectura y borrado anual mediante RPC.
- Campañas: se guardan borradores; no se encontró entrega Web Push operativa.
- Pagos: solo contra entrega, según el alcance actual.

### 3.3 Administrador técnico
- `tech-admin.html`: módulos de accesos, constructor visual, tarjetas de Espacios y ambientes/marca.
- `technical-admin-control.js`: invitaciones y revocación de accesos técnicos.
- `site-editor-admin.js`: textos y portada de secciones.
- `site-items-editor-admin.js`: tarjetas de Espacios.
- `theme-studio-admin.js`: biblioteca y activación de ambientes.
- `visual-builder-admin.js`: constructor multipantalla con capas, elementos, fondos, borrador y publicación.
- Hay dos caminos de personalización coexistiendo: contenido estructurado en `site_sections/site_section_items` y el constructor JSON en `site_themes.settings`. Debe definirse cuál manda en cada propiedad para evitar ediciones duplicadas o contradictorias.

### 3.4 Backend y datos
- Supabase: proyecto `mubira-marketplace`, PostgreSQL 17.12, región `sa-east-1`, estado `ACTIVE_HEALTHY`.
- Tablas principales: perfiles y accesos administrativos, categorías, productos, medios, costos, pedidos, historial, promociones, consentimientos, suscripciones push, secciones, tarjetas, ambientes, invitaciones y bitácora de cambios.
- Las tablas públicas revisadas tienen RLS habilitado.
- Bucket `mubira-products`: público, límite de archivo 36,700,160 bytes (35 MiB), MIME permitidos JPEG/PNG/WebP/MP4/WebM.
- No hay Edge Functions desplegadas en el proyecto.
- El sitio web usa una clave publishable en el navegador; no se encontró una clave service-role en los archivos revisados.

### 3.5 Infraestructura / publicación
- Render Static Site `mubira-prototipo`: conectado al repositorio y a la rama `main`.
- Auto deploy por commit habilitado.
- PR previews deshabilitadas.
- Último deploy live comprobado: 25-nov-2026, commit `5c8168d4162ff17b808f4f4a91226edd07f6375e`.
- El PR #2 está abierto, en borrador y no fusionado. Su rama no se publica en el sitio principal.
- `render.yaml` define un sitio estático sin build step, con rewrite a `index.html`.

## 4. Evidencia del estado de datos (consulta de solo lectura)

Conteos observados al 29-nov-2026:
- `products`: 2
- `categories`: 10
- `product_media`: 2
- `orders`: 1
- `order_history`: 0
- `product_360_frames`: 0
- `site_sections`: 4
- `site_section_items`: 4
- `site_themes`: 2
- `technical_admin_invites`: 2
- `admin_change_log`: 31
- `product_costs`: 0
- `push_subscriptions`: 0
- `marketing_consents`: 2 (conteo previo de la revisión anterior; confirmar en siguiente fase)

**Protección de datos:** existe un pedido con `is_test=false` y estado `cancelled` según la revisión previa. No eliminarlo ni asumir que es basura de pruebas. El conteo de pedidos actual es 1.

## 5. Seguridad y reglas de negocio

### 5.1 Pedidos y precios — P0
El checkout calcula en JavaScript:
- `items` con `product_id`, nombre, categoría, cantidad, `unit_price` y `line_total`.
- `subtotal`, `discount_amount`, `shipping_amount`, `benefits` y `total`.
Después inserta directamente en `orders` con la clave publishable.

La política `Public can create orders` comprueba estado nuevo, contra entrega, cantidad de elementos, subtotal positivo, límites de descuento/transporte y la ecuación `total = subtotal - descuento + transporte`. No verifica que cada producto exista y esté publicado, que el precio unitario corresponda al precio real, que la suma de líneas sea el subtotal, que haya inventario, ni que el descuento/transporte sea legítimo.

**Diseño objetivo:** un procedimiento/endpoint transaccional confiable que reciba solo producto, cantidad y datos de entrega; lea precios y stock desde tablas; calcule promociones y transporte en servidor; valide cantidades y estado; cree pedido y reserve/descuente inventario atómicamente; devuelva número y total verificados. No implementar hasta terminar el diseño y revisar la migración.

### 5.2 Borrado del historial — P0
La función `delete_commercial_history_year` valida rol y año, pero borra todas las filas de `order_history` que correspondan al año. No incluye `is_test=true`. La nueva verificación en `admin.html` es una protección de interfaz, no una protección contra invocación directa de RPC.

**Diseño objetivo:** por defecto no ofrecer borrado anual. Si se mantiene limpieza de pruebas, restringirla en la función SQL a `is_test=true`, validar permisos, registrar auditoría y exigir confirmación. Los pedidos reales deben conservarse.

### 5.3 Funciones privilegiadas
Security Advisor reporta:
- `archive_commercial_order`
- `delete_commercial_history_year`
- `delete_site_theme`
- `delete_test_commercial_order`
como funciones `SECURITY DEFINER` ejecutables por `authenticated`. Sus cuerpos incluyen verificaciones de sesión/rol en la inspección actual; aun así, revisar grants explícitos, exposición RPC, propietario de función y necesidad de cada bypass de RLS.
- `protect_mubira_original_theme`: `search_path` mutable; fijar uno seguro y revisar nombres cualificados.
- Protección de contraseñas filtradas desactivada en Auth; habilitar cuando se revise la configuración de autenticación.

### 5.4 Publicación técnica
El constructor muestra el botón de publicar solo al propietario, pero RLS de `site_themes` autoriza UPDATE a propietario y `technical_admin`. El propietario de publicación debe imponerse en base de datos o en un endpoint de servidor, no solo ocultando el botón.

### 5.5 Storage
El bucket es público y sirve medios de producto y de sitio. Las políticas intentan separar rutas comerciales de rutas técnicas, pero la inspección SQL encontró una superposición: las reglas comerciales de INSERT/UPDATE/DELETE excluyen `site-sections/%` y `site-space-cards/%`, pero no `site-themes/%`. La regla técnica sí incluye `site-themes/%`. Como las políticas permisivas se combinan mediante OR, el permiso comercial puede abarcar también los archivos del constructor. Además, el bucket tiene `public=true` y la policy `Public can view MUBIRA product media` permite SELECT a `anon` y `authenticated` para cualquier objeto del bucket. Por tanto, los medios de borrador/técnicos no tienen privacidad por ruta en lectura. No implica que cualquier visitante pueda escribir; el riesgo identificado es lectura pública y separación de escritura incompleta.\n\nConfirmar en pruebas que:
- los roles comerciales no puedan escribir bajo `site-themes/`, `site-sections/` ni `site-space-cards/`;
- los técnicos no puedan alterar rutas comerciales;
- los borradores y medios no publicados no queden expuestos de manera no deseada;
- los reemplazos y eliminaciones no dejen objetos huérfanos.
No cambiar el bucket a privado sin rediseñar las URLs públicas.

## 6. Multimedia, inventario y operación comercial

- La tienda muestra foto y un video en el modal de producto; el video se reproduce en loop, muted y playsinline.
- La tienda no consulta `stock_quantity`; la cantidad del carrito aumenta sin límite y no valida stock.
- No se descuenta ni reserva inventario al registrar pedido.
- La regla de 10 segundos se aplica en JavaScript al preparar el archivo. Con compresión desactivada, la condición de recorte usa tolerancia de 10.05 segundos; la base de datos/Storage no impone duración. Se requiere validación estricta y metadatos fiables.
- La subida tiene un límite de 35 MiB alineado con Storage. El input permite seleccionar originales de hasta 200 MB para procesarlos localmente.
- La ficha de producto se guarda antes de procesar/subir medios; un fallo de medios puede dejar ficha guardada parcialmente.
- La sustitución de medios elimina registros/archivos anteriores en pasos separados; diseñar recuperación y limpieza.
- No se ve en el editor una vista completa de los medios existentes al editar producto; mejorar la experiencia de edición.
- El cálculo actual deja transporte en cero; no hay tarifa por ciudad/zona, transportadora, dimensiones ni reglas de entrega.
- Definir estados y transiciones permitidas de pedido, cancelaciones, motivos, trazabilidad y notificaciones.
- La confirmación ofrece enlace WhatsApp manual; no es un sistema automático de notificación al comercio.

## 7. Estudio 360° — decisión pendiente de reubicación
- El archivo `studio360.js` implementa captura de hasta 24 imágenes en IndexedDB local.
- El HTML de `index.html` contiene el modal y visor 360, pero el HTML no importa `studio360.js`; no se encontró el botón público descrito en el README.
- La tabla `product_360_frames` tiene 0 filas.
- Esto no es un flujo 360° conectado a productos ni almacenamiento en la nube.
- Decisión del proyecto: 360° debe ser herramienta interna si se retoma; no debe exponerse en tienda. El producto público usa fotografía + video normal de hasta 10 segundos.
- No borrar aún el código/markup: primero decidir su ubicación y reutilización dentro del administrador.

## 8. Calidad, mantenibilidad y pruebas

- Archivos grandes con múltiples responsabilidades: `admin.html` (cerca de 69 KB), `tech-admin.html` (cerca de 52 KB) y `styles.css` (cerca de 72 KB).
- CSS/JS embebido en los HTML y lógica de cliente mezclada con vistas y persistencia.
- Sin `package.json`, pruebas automatizadas, lint, build ni pipeline de validación identificado en el árbol auditado.
- README no describe el estado real ni los flujos conectados.
- No hay Edge Functions desplegadas.
- Añadir pruebas de reglas críticas (precios, descuentos, stock, permisos, publicación, archivado, borrado de pruebas), pruebas de integración y checklist móvil.
- Definir contratos de datos y tipos para productos, medios, páginas, pedidos, permisos y estados.
- Separar progresivamente módulos sin hacer una reescritura total ni perder el prototipo.

## 9. Roadmap de auditoría — seis etapas

| Etapa | Alcance | Estado |
|---|---|---|
| 1 | Inventario del repositorio, arquitectura, dependencias, GitHub y Render | **Completada en revisión estática inicial** |
| 2 | Supabase: esquema, migraciones, RLS, Storage, Auth, funciones y seguridad | **Parcial; inventario de solo lectura ampliado. Pendientes pruebas de permisos y recuperación/conciliación de migraciones** |
| 3 | Tienda pública: navegación, catálogo, buscador, producto, carrito, checkout, móvil y accesibilidad | Pendiente de pruebas funcionales |
| 4 | Administrador comercial: CRUD, medios, costos, stock, pedidos, historial, campañas y errores parciales | Parcial por lectura de código; falta recorrido funcional |
| 5 | Administrador técnico: accesos, constructor, temas, secciones, borradores/publicación, medios y permisos | Parcial por lectura de código; falta recorrido funcional |
| 6 | Rendimiento, capacidad, límites gratuitos, privacidad, recuperación, pruebas integrales, arquitectura objetivo y plan de entrega | Pendiente |

**Estimación de continuidad:** aproximadamente cinco entregas de auditoría después de la primera revisión, sujetas a los hallazgos y a la disponibilidad de una sesión autorizada para pruebas. No es una promesa de que todo pueda probarse sin acceso a dispositivos/sesiones.

## 10. Arquitectura objetivo propuesta (no aprobada ni implementada)

1. **Experiencia cliente:** tienda rápida, navegación de pantallas, catálogo real autorizado, ficha multimedia, carrito, pedido contra entrega y estados claros.
2. **Centro comercial:** productos, precios, inventario, medios, categorías, pedidos, clientes/entregas, promociones y reportes.
3. **Centro técnico:** constructor visual de pantallas, componentes reutilizables, fondos, capas, vista móvil/escritorio, borrador, vista previa, publicación protegida y registro de cambios.
4. **Capa de reglas confiables:** validación transaccional de pedidos, precios, promociones, stock y permisos en PostgreSQL/RPC segura o Edge Function gratuita si el plan lo permite.
5. **Datos y medios:** contratos consistentes, migraciones versionadas, límites de archivos, limpieza segura, separación de borradores/publicados.
6. **Calidad:** pruebas automáticas de lógica y seguridad, pruebas de interfaz móvil, registro de errores y checklist de publicación.

No se recomienda reescribir todo de una vez. Primero cerrar P0, recuperar migraciones faltantes y definir contratos; después modernizar por módulos manteniendo la tienda funcionando.

## 11. Registro de cambios durante la auditoría

### Cambios ya hechos en la rama antes de esta auditoría
- Separación de borrador/publicado del constructor visual.
- Refresco de versión publicada en la tienda.
- Prefijo Storage del constructor alineado a `site-themes/visual-builder/`.
- Validación de precio/inventario/costo del formulario comercial.
- Protección de interfaz para que el borrado anual solo se ofrezca cuando los registros son pruebas.

### Cambios de infraestructura/datos durante esta auditoría
**Ninguno.** Consultas de Supabase realizadas en modo lectura. No se modificaron tablas, políticas, funciones, buckets, registros ni servicios. No se fusionó ni desplegó.

## 12. Próximas acciones auditables

1. Terminar inventario de políticas, grants, funciones, triggers y migraciones; recuperar y versionar las migraciones históricas faltantes sin ejecutarlas.
2. Revisar el checkout y definir una regla transaccional del servidor antes de recibir pedidos reales.
3. Probar el flujo de catálogo y multimedia con cuenta autorizada y archivos de prueba claramente identificados.
4. Probar cada módulo de los dos administradores y verificar que el resultado aparece en la tienda correcta.
5. Revisar límites del plan gratuito, tamaño/compresión de medios, cache, carga y respaldo/recuperación.
6. Completar la matriz de pruebas y el diseño final antes de comenzar la fase de implementación.

---
**Regla de mantenimiento:** cada actualización debe añadir fecha, hallazgos nuevos, evidencia, severidad, resolución, commit y pruebas. No marcar un hallazgo como resuelto solo porque se cambió el código; debe existir una verificación funcional o de base de datos.


## 13. Ampliación de auditoría Supabase — 29-nov-2026 (solo lectura)

### 13.1 Historial de migraciones: conciliación pendiente P1
- supabase_migrations.schema_migrations registra **27 migraciones**, desde 20261123122403 hasta 20261125135433.
- La base registra estas versiones:
  - 20261123122403 — initial_mubira_catalog_and_admin_security
  - 20261123122413 — tighten_catalog_policy_and_function_security
  - 20261124121016 — promotion_consent_and_push_foundation
  - 20261124121045 — tighten_promotion_rls_and_indexes
  - 20261124122559 — owner_read_marketing_consent_stats
  - 20261124134539 — create_mubira_product_media_storage
  - 20261124154355 — add_editable_storefront_sections
  - 20261124155235 — editable_space_cards
  - 20261124161119 — separate_commercial_and_technical_admins
  - 20261124161244 — refine_admin_role_policies
  - 20261124161304 — consolidate_marketing_consent_policies
  - 20261124161715 — technical_access_invites_and_audit_log
  - 20261124161744 — safe_revoke_technical_admin_access
  - 20261124161754 — audit_technical_access_changes
  - 20261124161825 — audit_categories_and_product_media
  - 20261124222740 — create_commercial_orders
  - 20261125011348 — commercial_order_history_and_test_mode
  - 20261125011520 — capture_product_cost_for_order_profit
  - 20261125011556 — avoid_unverified_profit_estimates
  - 20261125011616 — protect_product_costs_from_public_catalog
  - 20261125020242 — create_visual_theme_studio
  - 20261125020523 — allow_technical_theme_media_uploads
  - 20261125065432 — protect_mubira_original_visual_theme
  - 20261125112115 — secure_delete_visual_theme_for_admins
  - 20261125112618 — atomic_delete_visual_theme
  - 20261125112657 — remove_old_navidad_environment_cards
  - 20261125135433 — add_independent_cover_layout_settings
- La rama feat/visual-builder-multipantallas solo presenta dos archivos en supabase/migrations: 20261125000100_apply_site_theme_atomically.sql y 20261125000200_theme_delete_and_unique_names.sql. Sus versiones no aparecen en las 27 entradas del historial remoto consultado.
- No ejecutar db reset, migration repair, apply_migration ni scripts históricos para intentar “emparejar” los estados. Próximo paso: recuperar los SQL originales desde el historial Git/commits o respaldos fiables, mapear cada versión contra el estado actual y documentar divergencias. Si no se recupera el contenido original, crear un baseline/reconstrucción explícitamente documentado y revisado; nunca inventar migraciones pasadas.

### 13.2 Funciones privilegiadas y grants
Consulta de pg_proc, propietarios, proconfig y has_function_privilege:
- Las cuatro funciones públicas señaladas por Security Advisor son ejecutables por authenticated, pero no por anon ni por PUBLIC según las comprobaciones de privilegios:
  - archive_commercial_order(uuid,text)
  - delete_commercial_history_year(integer)
  - delete_site_theme(uuid)
  - delete_test_commercial_order(uuid)
- Las cuatro son SECURITY DEFINER, propiedad de postgres. Sus cuerpos incluyen validaciones de sesión/rol. Esto reduce el acceso anónimo, pero sigue exponiendo operaciones privilegiadas vía RPC a usuarios autenticados; cada función debe conservar el mínimo permiso necesario y validación interna.
- delete_commercial_history_year confirma el hallazgo P0: elimina cualquier fila del año elegido, sin filtrar is_test.
- delete_test_commercial_order sí restringe el borrado a filas is_test=true.
- archive_commercial_order valida rol comercial/owner, evita pedidos de prueba y solo archiva estados delivered o cancelled.
- delete_site_theme valida owner/technical_admin y protege mubira-base; usa search_path configurado como public, pg_temp, que debe endurecerse.
- private.claim_technical_admin_invite() se ejecuta por authenticated dentro del esquema private; no aparece en el esquema API público. Revisar exposición de private y grants al hacer pruebas funcionales.
- protect_mubira_original_theme() es trigger function sin search_path fijo; Security Advisor confirma 1 warning. No se modificó.

### 13.3 Matriz de Storage
- Bucket mubira-products: public=true, límite 36,700,160 bytes (35 MiB), MIME image/jpeg, image/png, image/webp, video/mp4, video/webm.
- Policy SELECT Public can view MUBIRA product media: TO anon, authenticated, condición únicamente bucket_id='mubira-products'. La lectura pública cubre todos los objetos del bucket, no solo productos publicados.
- Policies comerciales de INSERT/UPDATE/DELETE: excluyen nombres site-sections/% y site-space-cards/%, pero no excluyen site-themes/%. La policy técnica de escritura sí cubre site-themes/%. Al ser políticas permisivas, el permiso efectivo es la unión de las condiciones: un commercial_admin podría escribir también bajo site-themes/ si satisface la policy comercial.
- Policies técnicas incluyen rutas site-sections/%, site-space-cards/%, site-themes/%, autorizando owner o technical_admin.
- Impacto: separación de permisos de escritura incompleta y lectura de borradores/medios internos potencialmente pública si se conoce la ruta. No se intentó explotar ni modificar nada.
- Recomendación: definir matriz de acceso por carpeta y estado de publicación. Excluir expresamente site-themes/% de las reglas comerciales; separar medios públicos de borradores privados o usar URLs firmadas si el plan/arquitectura lo permite. Validar compatibilidad antes de cambiar el bucket público.

### 13.4 RLS, performance y configuración observada
- pg_policies devuelve políticas para tablas principales de catálogo, pedidos, historial, productos, medios, promociones, admins, constructor y storage.objects. Las tablas revisadas en el inventario conservan RLS habilitado.
- orders permite INSERT a anon y authenticated, que coincide con el checkout público actual; esto refuerza la necesidad de trasladar validación de precio y stock al servidor.
- Security Advisor, observado a las 11:59 UTC del 29-nov-2026: 1 warning de search_path mutable, 4 warnings de funciones SECURITY DEFINER ejecutables por autenticados y 1 warning de protección de contraseñas filtradas desactivada.
- Performance Advisor informa 4 claves foráneas sin índice de cobertura: dos en site_themes (created_by, updated_by) y dos en technical_admin_invites (claimed_by, created_by). También informa 11 índices no usados en la carga actual; no eliminarlos durante la etapa de auditoría, porque el prototipo tiene pocos registros y poca actividad.
- Consultas de pg_settings confirman row_security=on, password_encryption=scram-sha-256 y statement_timeout=120000. Esto no sustituye la revisión de ajustes específicos de Supabase Auth; el estado de protección de contraseñas filtradas proviene del Security Advisor.
- No se hicieron pruebas activas de suplantación de roles, carga/eliminación de archivos ni llamadas RPC destructivas. Las conclusiones anteriores son de inspección estática de políticas y privilegios.

### 13.5 Estado de la etapa 2
**Avance:** inventario estático ampliado de migraciones, políticas, funciones privilegiadas, Storage y Advisors completado en esta entrega. **Etapa 2 todavía no se cierra**: faltan recuperación/conciliación del historial SQL y pruebas controladas de permisos con cuentas owner, commercial_admin, technical_admin y visitante anónimo. No cambiar Supabase hasta que el usuario autorice el plan de corrección.

