# Intranet TOGOMA-CO

Suite de módulos de la empresa sobre **Google Sheets + Apps Script**: una página de inicio que da acceso a los módulos, y un solo Google Sheet donde todos guardan sus datos.

| Módulo | Para qué sirve |
|---|---|
| **Inicio** | Página de entrada con acceso a los módulos y cifras del mes (compras, ventas, existencias bajas). |
| **Calculadora** | Cotiza impresión 3D y carpintería: costos, mano de obra y extras repartidos por horas, margen, PDF para el cliente. [Documentación](docs/calculadora.md). |
| **Compras** | Proveedores, **artículos de compra** (proveedor, artículo, presentación, variante, costo…) y el registro de cada compra. |
| **Ventas** | Registro de ventas con los productos dados de alta, el cliente (catálogo compartido con la Calculadora), IVA y estado de cobro. |
| **Inventario** | **Catálogo único de productos de toda la intranet** y sus existencias: entradas, salidas, ajustes y alertas de mínimo. |

## Cómo se conectan

```
Compras ──(compra recibida: entrada)──▶ Inventario ◀──(venta: salida)── Ventas
                                          ▲  │
                          catálogo único  │  └──▶ Calculadora (productos con ficha de impresión)
Clientes (Calculadora y Ventas comparten el mismo catálogo)
```

- **Inventario** es el único lugar donde se da de alta un producto. Ventas, Compras y la Calculadora lo usan. Un producto que se da de alta desde la ventana emergente de la Calculadora también queda en Inventario.
- La **existencia** de un producto es la suma de sus movimientos. Las **compras recibidas** generan entradas (de los artículos ligados a un producto), las **ventas** no canceladas generan salidas, y en Inventario se registran producción, mermas y ajustes. Los servicios no llevan existencias.
- Al guardar una compra se actualiza el **último costo** del artículo.
- Los precios de venta se capturan **sin IVA**; el IVA se suma al total.

## Archivos

Todo lo que se pega en Apps Script está en `apps-script/`:

| Archivo | Qué es |
|---|---|
| `Code.gs` | Entrada de la aplicación: reparte las páginas (`?m=compras`…), menú del Sheet, cifras de Inicio. |
| `Comun.gs` | Utilidades y el motor que lee/guarda las hojas de todos los módulos. |
| `Calculadora.gs` | Cotizaciones, tarifas, materiales y clientes. |
| `Inventario.gs` | Productos, existencias y movimientos. |
| `Compras.gs` | Proveedores, artículos de compra y compras. |
| `Ventas.gs` | Ventas. |
| `Inicio.html`, `Calculadora.html`, `Compras.html`, `Ventas.html`, `Inventario.html` | Las páginas de cada módulo. |

En `fuentes/` están las piezas con las que se construyen las páginas de Inicio, Compras, Ventas e Inventario (estilos y utilidades compartidos, logotipos). Solo hace falta si se quiere modificar el código: `python3 fuentes/construir.py` regenera los HTML de `apps-script/`. La Calculadora se mantiene a mano.

## Instalación

1. Crea un Google Sheet nuevo (por ejemplo «Intranet TOGOMA-CO») y abre **Extensiones → Apps Script**. *Si ya instalaste la calculadora, usa ese mismo proyecto y consulta «Si ya tenías la calculadora» más abajo.*
2. Crea los archivos del proyecto (los de script con **+ → Secuencia de comandos**, los HTML con **+ → HTML**) y pega el contenido de cada archivo de `apps-script/`. Los nombres van **sin extensión**: `Comun`, `Calculadora`, `Inventario`, `Compras`, `Ventas`, `Inicio`… El archivo `Código.gs` que ya trae el proyecto se usa para `Code.gs`.
3. Guarda, recarga el Sheet y corre **🏢 Intranet TOGOMA-CO → Preparar hojas** (autoriza el script la primera vez). Crea las hojas de todos los módulos.
4. **Implementar → Nueva implementación → Aplicación web**:
   - *Ejecutar como*: **Usuario que accede a la aplicación web**.
   - *Quién tiene acceso*: **Cualquier usuario con cuenta de Google** (o solo tu dominio, si usas Workspace).
5. Comparte el Sheet (permiso de **Editor**) con quien vaya a usar la intranet y pásales el link de la aplicación web: abre en **Inicio**, y desde ahí o desde la barra superior se entra a cada módulo.

Quien no tenga acceso al Sheet no ve ni guarda nada: los datos quedan protegidos por los permisos del Sheet.

### Si ya tenías la calculadora

Tu proyecto ya tiene `Código.gs` (con la calculadora completa) y `Calculadora.html`. Haz esto en este orden y no dejes funciones repetidas (Apps Script no permite dos `doGet` ni dos funciones con el mismo nombre):

1. **Reemplaza** el contenido de `Código.gs` por el de `Code.gs` nuevo (ya no contiene las funciones de la calculadora).
2. **Crea** `Calculadora.gs` (con las funciones de la calculadora, ahora separadas), `Comun.gs`, `Inventario.gs`, `Compras.gs` y `Ventas.gs`.
3. **Reemplaza** `Calculadora.html` por el nuevo y **crea** `Inicio.html`, `Compras.html`, `Ventas.html` e `Inventario.html`.
4. Corre **Preparar hojas** y publica una **versión nueva** de la implementación (Implementar → Administrar implementaciones → lápiz → Versión nueva). La URL de siempre abre ahora en la página de inicio; la calculadora queda en `?m=calculadora`.

Tus datos no se tocan: la hoja `Productos` conserva sus columnas y solo se le agregan las nuevas al final (código, categoría, tipo, unidad, costo, existencia mínima, activo, descripción). Los productos que ya tenías reciben su código la primera vez que abres Inventario.

## Hojas del Sheet

| Hoja | Contenido |
|---|---|
| `Productos` | Catálogo único de productos (Inventario) con la ficha de impresión de la Calculadora. |
| `Movimientos` | Cada entrada, salida o ajuste de inventario. La existencia sale de aquí. |
| `Proveedores`, `ArticulosCompra` | Catálogos de Compras. |
| `Compras` y `ComprasDet` | Una fila por compra / una fila por artículo comprado (para filtrar y hacer tablas dinámicas). |
| `Ventas` y `VentasDet` | Una fila por venta / una fila por producto vendido. |
| `Clientes` | Catálogo de clientes (Ventas y Calculadora). |
| `Cotizaciones`, `Materiales`, `Config` | De la Calculadora (cotizaciones, materiales con costo, tarifas y contadores de folios). |

Las columnas técnicas (ID, datos en JSON) van ocultas: no las borres. Los catálogos (`Productos`, `Proveedores`, `ArticulosCompra`, `Clientes`, `Materiales`) se pueden escribir también directo en el Sheet: la intranet asigna sola el identificador a las filas nuevas. Las hojas `ComprasDet` y `VentasDet` se regeneran desde los documentos: no las edites a mano.

## Notas y límites

- **Folios**: `COM-0001` (compras), `VTA-0001` (ventas), `PRD-0001` (productos) y `COT-AAAAMMDD-001` (cotizaciones). Los asigna el servidor, así que no se repiten aunque dos personas guarden a la vez.
- **Unidades**: al ligar un artículo de compra con un producto de Inventario, la existencia del producto se lleva en su unidad y cada compra suma *cantidad × contenido de la presentación* (por ejemplo, 2 bobinas de 1000 g suman 2000 g al producto en gramos). La pantalla avisa si las unidades no coinciden.
- **Existencia negativa**: Ventas avisa y pide confirmación cuando no hay existencia suficiente, pero permite vender de todos modos.
- **Eliminar**: un producto, artículo o proveedor que ya tiene movimientos, compras o ventas no se elimina (se desactiva), para no romper el historial.
- **Tamaño**: una compra o venta guarda sus líneas en una sola celda (límite de ~45,000 caracteres, cientos de líneas). Los movimientos se leen completos en cada consulta: con decenas de miles de movimientos conviene archivar el Sheet por año.
- Los materiales de la Calculadora (hoja `Materiales`) y los artículos de Compras son catálogos separados; hoy el costo de la Calculadora no se actualiza solo con las compras.
