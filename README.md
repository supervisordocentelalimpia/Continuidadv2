# Dashboard de Continuidad CEVAZ

Aplicación React para comparar listas SGA de dos períodos, revisar continuidad estudiantil y exportar indicadores, listas y reportes. Los PDFs se leen en el navegador; el análisis, el CRM y la generación de archivos no requieren un servidor de datos ni una cuenta de Google.

## Desarrollo y verificación

Requiere Node.js 24.22.3, definido en `.nvmrc`.

```bash
nvm use
npm ci
npm run dev
```

Para verificar la aplicación y las descargas:

```bash
npx playwright install chromium
npm run check
```

`check` ejecuta las pruebas unitarias, compila y prueba el resultado con Playwright en `/Continuidadv2/`, la misma ruta de GitHub Pages. Los datos de los tests son ficticios. Si ya hay un Chromium compatible instalado, se puede indicar su ruta mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

Para revisar sólo el build:

```bash
npm run build
npm run preview
```

## Uso del Excel

La descarga respeta la selección **Indicadores + lista de estudiantes**, **Solo indicadores** o **Solo lista actual**. Los indicadores describen el análisis completo; la lista respeta los filtros de la pantalla.

El libro incluye, según la selección:

- **Indicadores:** resumen de estudiantes inscritos en ambos períodos, reinscritos y perdidos; tabla de Indicador, Valor y Detalle, sin columna Área. Usa la paleta American Spaces suministrada para el proyecto, con azules, rojos y fondos claros derivados.
- **Fuga por nivel, horario y frecuencia:** desglose con valores numéricos y porcentajes editables; énfasis rojo en las pérdidas y tasas de fuga.
- **Calidad de datos:** advertencias del análisis.
- **Lista actual:** estudiantes de la vista seleccionada y, cuando corresponde, campos del CRM.

El nombre del archivo incluye la fecha de Caracas y su frecuencia. Si contiene varias, indica `Varias_frecuencias`; el contexto de Indicadores detalla cuáles. La lista conserva sus filtros y los indicadores abarcan todo el análisis.

La distribución y los anchos siguen el Excel de referencia: Indicadores en B:D, con encabezado en la fila 10; las tablas de detalle y la lista tienen el encabezado en la fila 2. La lista usa filas de al menos 37,5 puntos y amplía su altura cuando el texto lo requiere. Los encabezados usan tonos progresivos en rellenos sólidos para facilitar su lectura en distintos editores de hojas de cálculo. El contexto de filtros de la lista también queda disponible en su encabezado de impresión.

Los encabezados incluyen filtros y quedan inmovilizados. Las cédulas y teléfonos se guardan como texto para conservar ceros iniciales y prefijos. Los porcentajes se guardan como valores numéricos con formato de porcentaje.

### Editar y volver a importar el seguimiento

1. Seleccionar **Estudiantes por contactar y dar seguimiento** y descargar el Excel con la lista.
2. Editar el desplegable **Estado CRM** y la columna **Observaciones** de **Lista actual**.
3. Guardar el `.xlsx` y usar **Importar CRM** en el mismo análisis.

El importador encuentra la tabla aunque haya otras hojas o títulos antes del encabezado. También acepta los nombres de columnas del formato anterior. Las celdas vacías conservan el seguimiento existente; para borrar un campo, hacerlo desde el editor CRM de la aplicación. El catálogo de estados es único para la página, el Excel y la importación. La pantalla informa filas modificadas, sin cambios, omitidas, inválidas y duplicadas.

La lista de contacto tiene este orden: Nombre completo, Cédula, Categoría, Nivel, Frecuencia, Horario, Email, Teléfono, Estado CRM y Observaciones. El estado se puede cambiar directamente en la tabla de la página. El editor de Observaciones reúne los antiguos Motivo y Notas sin descartar su texto. Las etiquetas antiguas reconocidas se migran; las desconocidas permanecen visibles para revisión y no se cuentan como gestiones resueltas.

El catálogo está orientado al rescate y la continuidad de estudiantes: **Pendiente de contacto**, **No contestó**, **En seguimiento**, **Ya se va a inscribir**, **Ya se inscribió**, **No se va a inscribir** y **No está interesado**. La importación reconoce variantes anteriores de los mismos estados.

El CRM registra el seguimiento. Cambiar una respuesta o una intención de inscripción no altera los indicadores académicos calculados desde los PDF. **Ya se va a inscribir** expresa intención; sólo **Ya se inscribió** cuenta como reinscripción registrada en CRM. Los estados de captación o contexto retirados del menú se conservan para revisión si ya estaban almacenados, sin incluirlos en los conteos de gestión.

Las fórmulas en columnas CRM se rechazan; si un valor proviene de una fórmula, pegarlo como valor antes de importar. El programa no ejecuta fórmulas del archivo.

### Trabajar en Google Sheets

El `.xlsx` puede subirse a Drive y convertirse con **Archivo → Guardar como Hojas de cálculo de Google**. El desplegable utiliza una validación de lista con un rango llamado `ESTADOS_CRM`, respaldado por la hoja oculta **Opciones CRM**. No requiere conectar la aplicación con una cuenta de Google. Al descargar de nuevo como Excel, el seguimiento puede reimportarse en la aplicación.

La escritura y reapertura de la validación se verifican en las pruebas del XLSX. La conversión nativa en Google Sheets debe comprobarse en el archivo convertido; no se promete una reproducción idéntica de todo el formato. Las referencias de Google describen [la conversión de Excel](https://support.google.com/docs/answer/9331167) y [los desplegables basados en rangos](https://support.google.com/docs/answer/186103).

## Reportes y almacenamiento

Los reportes por frecuencia mantienen sus salidas HTML y PDF. La captura PDF comprueba que cada página quepa en A4; si el contenido es demasiado largo, usa la impresión del navegador para conservarlo completo. Si las ventanas emergentes están bloqueadas, abrir **Ver reporte** y usar la impresión del navegador.

El CRM y los planes se guardan en `localStorage` del navegador. Los datos no se sincronizan entre equipos; borrar el almacenamiento del sitio elimina esa copia. La aplicación informa si el navegador no puede guardar un cambio del CRM. Descargar el Excel permite conservar el seguimiento fuera del navegador.

Las bibliotecas de PDF, Word y Excel se cargan cuando se usan. El procesamiento sigue siendo local; la aplicación necesita tener disponibles sus archivos de código para abrir cada función.

## Actualización y publicación

Las versiones y su archivo de bloqueo están fijados. Los cambios se revisan en una rama; GitHub Actions ejecuta las pruebas antes de publicar `main`. El despliegue usa el mismo `dist` que pasó las pruebas, sin recompilarlo.

Consultar [dependencias y compatibilidad](docs/DEPENDENCIAS.md) y [procedencia de SheetJS](vendor/README.md). Para revertir una actualización publicada, revertir su commit en `main` y dejar que el flujo vuelva a validar y publicar. El cambio no altera las claves existentes del CRM ni de los planes.
