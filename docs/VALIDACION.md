# Verificación de la actualización

Fecha: 4 de diciembre de 2026. Base comparada: `7d103c2d17151ee3f5a2af589fb2f24e0a07a5f5`.

## Revisión visual posterior: American Spaces

Sobre la versión publicada `3099c0a`, se aplicaron los colores de la columna «HEX de la guía» suministrada por el usuario: azul `#273591`, azul claro `#557DBF`, rojo `#CB1334` y acento rojo `#D11947`. Los fondos claros y el extremo azul `#4C6FB6` son tonos derivados para la jerarquía visual y el contraste. No se modificaron las fórmulas ni las reglas de continuidad.

Se revisó de solo lectura el Excel ajustado por el usuario para reproducir los anchos de todas sus columnas, márgenes y posición de los encabezados. Indicadores usa B:D y fila 10; la lista y los detalles usan fila 2. La lista conserva alturas base de 37,5 puntos y el detalle general de 27,75; el texto extenso puede ampliar la fila. Los números grandes del resumen disponen de 37,5 puntos para evitar recortes. Se mantuvieron los siete estados CRM, el catálogo oculto y su validación desde la primera hasta la última fila exportada.

En la página se cambiaron únicamente las barras de «Volumen de Deserción por Nivel» a rojo y el degradado del encabezado de la tabla a los azules elegidos. La salida de Calidad de datos deja vacía la columna Nº cuando no hay advertencias y conserva el mensaje explicativo completo.

Las pruebas existentes se adaptaron a las coordenadas del formato compacto y conservaron sus comprobaciones de datos, exportación e importación. La validación local de esta revisión aprobó 77 pruebas unitarias, compilación y 7 pruebas de navegador con datos ficticios. El despliegue vuelve a ejecutar esas validaciones antes de publicar el mismo artefacto.

Las secciones siguientes documentan la actualización funcional anterior.

## Resultado local

`npm run check` terminó correctamente con Node 24.22.3: **77 pruebas unitarias, compilación de producción y 7 pruebas de navegador**. La instalación limpia con `npm ci` también se verificó en una copia temporal.

Las pruebas de navegador se ejecutaron con Chromium 158.0.8127.0. En este entorno, la descarga automática del navegador de Playwright no estaba disponible; se utilizó un Chromium instalado por separado y señalado mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. CI instala el navegador correspondiente a su versión fijada de Playwright.

| Comprobación | Resultado observado |
| --- | --- |
| Reglas de continuidad y paletas existentes | Pruebas originales conservadas y aprobadas |
| PDFs de texto reales con registros ficticios | Análisis de 5 estudiantes anteriores y 4 actuales: 1 graduando, 4 elegibles, 2 reinscritos, 2 pérdidas y 2 ingresos externos |
| Listas de ingresos L01, externos L02+ y graduandos | Coinciden con los indicadores y muestran los registros esperados |
| Excel combinado, sólo indicadores y sólo lista | Hojas correctas, números y porcentajes nativos, formato institucional, filtros e inmovilización |
| Edición y reimportación de CRM | Recupera la hoja y encabezados del libro exportado; conserva el seguimiento tras recargar y cargar el mismo análisis |
| Compatibilidad del CRM anterior | Nombres antiguos de columnas y encabezado en la quinta fila; migración de Motivo y Notas a Observaciones, conservación de estados desconocidos y borrado explícito comprobados |
| Catálogo CRM compartido | Siete opciones de rescate en página y Excel; «Ya se va a inscribir» expresa intención y «Ya se inscribió» registra matrícula. Las etiquetas retiradas se conservan para revisión sin contarlas como gestión |
| Edición durante importación | Controles CRM deshabilitados mientras se lee un archivo, evitando sobrescribir cambios concurrentes |
| Formato solicitado | Diez columnas en el mismo orden en web y Excel; Indicadores sin Área; título con fecha/frecuencia; rojos en las fugas y pérdidas |
| Menú del XLSX | Catálogo oculto y rango ESTADOS_CRM conservados al guardar y reabrir el libro |
| Importación de fórmulas, estados inválidos y duplicados | Rechazo o contabilización según el caso, sin ejecutar fórmulas |
| Falta de espacio de almacenamiento del navegador | Informa el fallo y conserva los datos de la sesión para exportarlos |
| Word, PDF general, HTML y PDF por frecuencia | Archivos descargados desde los botones de la aplicación compilada |
| PDF por frecuencia | Archivo válido de 11 páginas A4 en el escenario de prueba; portada y gráfico revisados visualmente |
| PDF sin texto | Mensaje controlado y posibilidad de reintentar |
| Plan de acción de 80 párrafos | Activa la impresión de respaldo y conserva el último párrafo |
| Pantalla móvil y planes | Sin desbordamiento en la pantalla de carga; el plan guardado reaparece tras recargar |
| Solicitudes externas durante análisis y Excel | No se observaron destinos externos para los archivos o sus datos |

Se compararon la interfaz original y la nueva con las mismas entradas ficticias en escritorio y móvil. Se conservaron fuentes, colores y controles. Los tooltips y el clic en los gráficos siguieron mostrando y filtrando los mismos datos.

## Carga inicial

El archivo JavaScript inicial del build pasó de **6.102.636 bytes** a **787.263 bytes**, una reducción aproximada del **87 %**, sin compresión. Las bibliotecas de PDF, Word y Excel y los recursos de reportes se descargan al abrir esas funciones.

Esta medición compara el tamaño de los archivos generados; no representa una medición de segundos de carga en la conexión del usuario. Los recursos de reportes siguen siendo grandes y se cargan al necesitarlos.

## Dependencias

La auditoría local final de npm reportó **0 vulnerabilidades** en el árbol registrado, tanto completo como de producción. La procedencia de SheetJS y el alcance del override de UUID se explican en [DEPENDENCIAS.md](DEPENDENCIAS.md). El resultado de npm no inspecciona todo el código precompilado que contienen las bibliotecas ni sustituye las pruebas funcionales.

## Alcance y límites

- Se usaron exclusivamente datos ficticios. Falta la revisión institucional con PDFs habituales del usuario, especialmente formatos inusuales o archivos escaneados sin texto.
- La verificación de navegador cubre Chromium de escritorio y una ventana móvil. No equivale a certificar todos los navegadores o dispositivos.
- El PDF conserva el diseño mediante imágenes de página; el fallback de impresión se utiliza cuando un contenido largo supera A4.
- La conversión nativa del XLSX a Google Sheets no se ejecutó. La validación del desplegable cubre el archivo Excel; debe revisarse su conservación tras la conversión.
- El CRM y los planes mantienen su almacenamiento local y sus claves existentes. No se añadió sincronización con Google ni un servidor para almacenar estudiantes.
- Los cambios se entregan en una rama de revisión. La publicación se realiza al integrar en `main`, después de las validaciones del flujo de GitHub Actions.
