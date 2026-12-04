# Dependencias y entorno de desarrollo

## Instalación reproducible

Usar Node.js 24.22.3, definido en `.nvmrc`. La versión mínima de la rama 24 permitida por el proyecto es 24.15.0, compatible con el entorno de pruebas jsdom. El archivo de bloqueo fue generado con npm 11.19.1.

```bash
nvm use
npm ci
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm ci` utiliza `package-lock.json`. Los paquetes directos tienen versiones exactas; las actualizaciones deben incluir el archivo de bloqueo y verificarse antes de integrar la rama. No usar `npm audit fix --force` ni `--legacy-peer-deps` como sustituto de una migración compatible.

## Lectura y escritura de Excel

- **SheetJS 0.20.3** lee las hojas importadas. Se instala desde el paquete oficial conservado en `vendor/`; su procedencia e integridad están documentadas en `vendor/README.md`.
- **ExcelJS 4.4.0** genera los libros con formatos, estilos, filtros y hojas. Las dos bibliotecas tienen funciones distintas en el proyecto.
- No reemplazar SheetJS por `xlsx@latest` del registro npm: ese registro sigue ofreciendo 0.18.5, anterior a las correcciones de seguridad utilizadas aquí.

ExcelJS declara `uuid` 8. Se aplica un override limitado a `exceljs -> uuid 11.1.1`, una versión corregida que conserva CommonJS. ExcelJS usa `v4()` sin argumentos; esa API se mantiene compatible. El aviso [GHSA-w5hq-g745-h8pq](https://github.com/uuidjs/uuid/security/advisories/GHSA-w5hq-g745-h8pq) afecta `v3()`, `v5()` y `v6()` con buffers externos, que no son llamadas por ese código.

El override actualiza el árbol de paquetes de Node; no reescribe el bundle de navegador precompilado que distribuye ExcelJS. Dicho bundle mantiene su propia copia, utilizada para las mismas llamadas a `v4()`. Una auditoría npm del árbol no inspecciona el contenido de ese bundle. No se modifican archivos internos de ExcelJS ni se ocultan avisos del auditor.

## Actualizaciones coordinadas

| Conjunto | Versiones seleccionadas |
| --- | --- |
| React / React DOM / react-is | 19.3.1 |
| Vite / plugin React | 8.4.1 / 6.3.1 |
| Vitest / UI / cobertura V8 | 5.1.2 |
| Playwright | 1.65.2 |
| Tailwind / plugin Vite | 4.3.5 |
| PDF.js / pdfmake | 6.5.438 / 0.3.16 |
| DOCX / Recharts / Lucide | 9.16.2 / 3.11.3 / 1.87.0 |

Tailwind se integra con Vite. La configuración de tema vive en `src/index.css`; conserva los colores existentes, el borde por defecto, los placeholders, las sombras pequeñas y los alias de las clases que utilizaban los componentes. Se mantiene Preflight. Tailwind 4 requiere navegadores modernos, con soporte completo a partir de Chrome 111, Safari 16.4 y Firefox 128.

La previsualización sirve `/Continuidadv2/`, igual que GitHub Pages. Los servidores de desarrollo y previsualización escuchan en `127.0.0.1` por defecto. Los specs de Playwright están separados de la búsqueda de pruebas de Vitest.

## Verificación y publicación

El flujo de GitHub Actions utiliza Node 24, `npm ci`, una auditoría de dependencias de producción, pruebas unitarias, una compilación y pruebas de navegador sobre ese mismo resultado. El artefacto validado se publica sin una segunda compilación. Los permisos de escritura de Pages y de emisión del token de identidad se conceden únicamente al trabajo de despliegue. Las acciones están fijadas a commits de versiones oficiales.

Para revisar avisos:

```bash
npm audit
npm audit --omit=dev
npm outdated
```

Una alerta del árbol de desarrollo no implica por sí sola una vulnerabilidad explotable en la aplicación estática. Revisar la versión afectada, la API utilizada y las condiciones del aviso. Una auditoría sin alertas tampoco sustituye las pruebas de importación, exportación y persistencia de datos.

## Referencias oficiales

- [SheetJS: instalación](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/)
- [ExcelJS](https://github.com/exceljs/exceljs)
- [Migración de Vite](https://vite.dev/guide/migration)
- [Migración de Vitest](https://vitest.dev/guide/migration/)
- [Migración de React 19](https://react.dev/blog/2024/04/25/react-19-upgrade-guide)
- [Migración de Recharts 3](https://github.com/recharts/recharts/wiki/3.0-migration-guide)
- [Migración de pdfmake 0.3](https://pdfmake.github.io/docs/0.3/migration-from-0.1/)
- [Migración de Tailwind 4](https://tailwindcss.com/docs/upgrade-guide)
