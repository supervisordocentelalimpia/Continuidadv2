# Dependencia SheetJS

`xlsx-0.20.3.tgz` es la distribución oficial de SheetJS Community Edition 0.20.3, bajo licencia Apache-2.0, incluida dentro del paquete.

- Origen: https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
- Documentación de instalación: https://docs.sheetjs.com/docs/getting-started/installation/nodejs/
- Descargado mediante `npm pack` desde ese URL. No es un fork ni una modificación de la biblioteca.
- SHA-256: `8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`
- Integridad SHA-512: `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`

El archivo se conserva en el repositorio para que `npm ci` no dependa de la disponibilidad del CDN. `package-lock.json` verifica su integridad. El paquete público `xlsx` en npm permanece en 0.18.5; no sustituir esta dependencia por `xlsx@latest` de ese registro.

Las versiones corregidas para CVE-2023-30533 y CVE-2024-22363 son, respectivamente, 0.19.3 y 0.20.2. Esta aplicación usa 0.20.3 para importación. ExcelJS se utiliza para exportaciones con estilos.

Fuentes del fabricante:

- https://cdn.sheetjs.com/advisories/CVE-2023-30533
- https://cdn.sheetjs.com/advisories/CVE-2024-22363
