# FranNico GLP

Prototipo de una aplicación de gestión de operaciones para Inversiones Ventas y Servicios Generales FranNico E.I.R.L., empresa distribuidora de balones de GLP en Chepén, La Libertad.

El proyecto tiene un backend Django conectado para autenticación, maestros, carga inicial y los flujos operativos de pedidos, ruta, ventas, préstamos, inventario y vales FISE. No requiere backend adicional ni credenciales escritas en el frontend.

## Funcionalidades conectadas al backend

- **Acceso por roles:** login con cookies httpOnly, renovación automática y cierre de sesión. Roles: `ADMIN` (dueño), `REPARTIDOR`, `ALMACEN`, `CHOFER` (RN-11) y `SECRETARIA` (pedidos).
- **Usuarios y roles (`/usuarios`):** exclusivo de `ADMIN`. Alta y edición de cuentas, asignación de rol, activación/desactivación sin borrar historial, restablecimiento de credenciales con contraseña temporal que se muestra una sola vez y cambio obligatorio en el siguiente inicio de sesión. Incluye matriz de permisos por rol y bitácora filtrable de altas, cambios de rol, bajas y credenciales.
- **Dashboard del dueño (`/dashboard`):** pantalla exclusiva de `ADMIN` y página de entrada del rol. Reúne préstamos y fiados vencidos, pedidos no entregados, stock bajo (RN-21) y accesos a las conciliaciones FISE y de caja pendientes. Incluye gráficos interactivos de cobranza, estados de pedido y existencias por producto; permiten filtrar las alertas y respetan `prefers-reduced-motion`.
- **Reportes (`/reportes`):** exclusivo de `ADMIN`. Nueve reportes (resumen ejecutivo, ventas por periodo, saldos por cobrar, préstamos vencidos, rotación de stock, vales FISE, cierres vs cobros, inventario detallado y rankings) con filtros de fecha, repartidor, zona y agrupación. Cada reporte se descarga en PDF (jsPDF + jspdf-autotable) y Excel (SheetJS); las librerías se cargan solo al exportar.
- **Pedidos y asignación:** alta de pedidos con cliente rápido, zona o dirección libre, productos y asignación de repartidor (`/pedidos`).
- **Ruta de hoy:** pedidos asignados al repartidor, entrega con vacío, pago mixto (efectivo, Yape, vales FISE), no entrega con motivo y cierre de caja del repartidor.
- **Ventas y cobros:** la entrega genera `Venta`, `DetalleVenta` y `Pagos` de forma atómica; saldo, estado e inventario se recalculan en el backend. Préstamo sin vacío se crea junto con la venta sin descontar llenos dos veces (RN-17). Los cobros posteriores usan `Pago.client_uuid` para que un doble toque no registre el pago dos veces.
- **FISE:** cada vale de S/ 20 se registra como un `Pago` independiente, pendiente de conciliación, y el dueño los concilia uno por uno desde la bandeja.
- **Préstamos:** alta manual, préstamo heredado de una entrega, devolución con otra marca del mismo tamaño (RN-16) y alerta de vencimiento.
- **Inventario:** llenos, vacíos y prestados calculados por movimientos; entradas/salidas, ajustes e histórico de precios.
- **Carga inicial:** registro único de stock, préstamos vigentes y deudas heredadas como ventas fiadas de saldo inicial (solo `ADMIN`). El guard se consulta al entrar a la pantalla.
- **Movimientos y préstamos:** solo crear/leer; los préstamos se cierran con `POST .../devolver/`. No existen PUT/PATCH/DELETE sobre estos recursos.

`src/data/mock.js` se conserva como referencia histórica, pero ninguna pantalla lo importa: al recargar se vuelve a consultar el backend.

## Requisitos

- Node.js 18 o posterior
- npm
- Python 3.10 o posterior y pip
- PostgreSQL 17 en local (servicio `postgresql-x64-17`) y `psql` en el PATH

## Iniciar el proyecto completo

El frontend y el backend se ejecutan por separado, cada uno en su propia terminal.

### 1. Preparar e iniciar el backend

```powershell
cd frannico_backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

# Crear la BD y el usuario frannico (pide la clave del superusuario postgres)
& 'D:\Program Files\PostgreSQL\17\bin\psql.exe' -U postgres -f scripts/postgres_setup.sql

copy .env.example .env
python manage.py migrate
python manage.py seed_inventario
python manage.py seed_demo
python manage.py runserver 8000
```

El backend quedará disponible en `http://127.0.0.1:8000/`. La conexión se controla con `DATABASE_URL` en `frannico_backend/.env` (por defecto apunta a `postgresql://frannico:frannico_local_2026@127.0.0.1:5432/frannico`).

Configuración sensible, siempre desde `frannico_backend/.env` (nunca versionada): `DEBUG`, `ALLOWED_HOSTS` y `DJANGO_SECRET_KEY`. `DEBUG` usa `false` por omisión; `ALLOWED_HOSTS` admite hosts separados por coma; `DJANGO_SECRET_KEY` es obligatoria cuando `DEBUG=false`. En desarrollo, si no hay clave, Django genera una efímera al arrancar (las sesiones se invalidan al reiniciar). El archivo `.env.example` indica cómo generar una clave propia.

Para traer los datos del SQLite anterior en vez de usar el seed:

```powershell
# 1) Volcar desde SQLite (la variable de entorno gana sobre el .env)
$env:DATABASE_URL = 'sqlite:///db.sqlite3'
python manage.py dumpdata usuarios clientes productos inventario --indent 2 -o frannico_sqlite.json

# 2) Cargar en PostgreSQL (quita la variable o reinicia la terminal para usar el .env)
Remove-Item Env:DATABASE_URL
python manage.py migrate
python manage.py loaddata frannico_sqlite.json
```

`seed_inventario` y `loaddata` son alternativas: usa una u otra, no ambas sobre la misma BD.

### Limpiar solo los datos de demostración

Cuando existan datos reales en la misma BD, `flush` borraría todo. Para eliminar únicamente lo creado por `seed_inventario`:

```powershell
python manage.py reset_demo_data --dry-run   # ver cuántos registros se borrarían
python manage.py reset_demo_data             # pide confirmación
python manage.py reset_demo_data --noinput   # sin confirmación
```

El comando elimina préstamos, movimientos e históricos asociados, productos, clientes y usuarios de prueba, en ese orden y dentro de una transacción. No toca `django_migrations`, ni sesiones/tokens, ni registros que no correspondan a la demo. Si hay movimientos reales asociados a productos demo, se detiene con un error en vez de borrar parcialmente.

Usuarios de prueba creados por `seed_inventario`:

| Usuario | Contraseña | Rol |
| --- | --- | --- |
| `admin` | `admin123` | Administrador |
| `luis.chavez` | `repartidor123` | Repartidor |
| `marco.ruiz` | `almacen123` | Encargado de almacén |
| `secretaria.demo` | `secretaria123` | Secretaría (creado por `seed_demo`) |
| `chofer.demo` | `chofer123` | Chofer (creado por `seed_demo`) |

`seed_demo` requiere que `seed_inventario` ya haya creado `admin` y `luis.chavez`. Carga zonas, clientes, pedidos, ventas, pagos FISE, préstamos y un cierre ficticios; es idempotente por día y no debe ejecutarse sobre datos reales.

### Permisos por rol

Las rutas del frontend y los endpoints coinciden con esta matriz. Las acciones no listadas se rechazan en el backend (401/403; 405 si el método no existe).

| Acción | ADMIN | REPARTIDOR | ALMACEN | CHOFER | SECRETARIA |
| --- | --- | --- | --- | --- | --- |
| Ver stock, productos, clientes, histórico de precios | ✓ | ✓ | ✓ | ✓ | ✓ |
| Crear/editar productos y clientes | ✓ | — | ✓ | — | — |
| Ver carga inicial y registrarla (incluye deudas) | ✓ | — | — | — | — |
| Leer movimientos | ✓ | ✓ | ✓ | ✓ | ✓ |
| Crear movimientos | ✓ | — | ✓ | ✓ (RN-11) | — |
| Leer préstamos | ✓ | solo los suyos | ✓ | ✓ | ✓ |
| Crear préstamos | ✓ | ✓ | — | — | — |
| Devolver préstamos | ✓ | ✓ | ✓ | ✓\* | — |
| Registrar pedidos | ✓ | ✓ | — | — | ✓ |
| Asignar pedidos | ✓ | — | — | — | ✓ |
| Entregar / no entregar / reabrir pedidos | ✓ | ✓ | — | — | — |
| Registrar cobros posteriores (fiado/FISE) | ✓ | ✓ | — | — | — |
| Registrar cierre de caja | — | ✓ | — | — | — |
| Conciliar cierre | ✓ | — | — | — | — |
| Conciliar vales FISE | ✓ | — | — | — | — |
| Administrar usuarios, roles y credenciales | ✓ | — | — | — | — |
| Cambiar la contraseña propia | ✓ | ✓ | ✓ | ✓ | ✓ |

\* La participación del chofer en devoluciones está confirmada: RN-11 lo habilita para entradas/salidas de balones y la devolución suma vacíos al almacén.

Endpoints disponibles:

- `/health` (diagnóstico)
- `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/logout/`, `/api/auth/me/`, `/api/auth/cambiar-password/`, `/api/auth/repartidores/`
- `/api/auth/usuarios/` (`GET`, `POST`, `PATCH`; sin `DELETE`), `/api/auth/usuarios/<id>/activar|desactivar|restablecer-password/` (`POST`, solo `ADMIN`)
- `/api/auth/permisos/` (matriz de permisos por rol) y `/api/auth/auditoria/` (bitácora; solo `ADMIN`)
- `/api/productos/catalogo/`, `/api/productos/catalogo/<id>/actualizar-precio/`, `/api/productos/catalogo/actualizar-precios/`, `/api/productos/precios-historicos/`
- `/api/clientes/`
- `/api/inventario/stock/`, `/api/inventario/carga-inicial/` (`GET` de estado y `POST` único con `items`, `prestamos`, `deudas`)
- `/api/inventario/movimientos/` (`GET`, `POST`)
- `/api/inventario/prestamos/` (`GET`, `POST`), `/api/inventario/prestamos/<id>/devolver/` (`POST`, opcionalmente con `producto_devuelto`)
- `/api/ventas/ventas/` (`GET`), `/api/ventas/ventas/<id>/anular/` (`POST`, solo dueño)
- `/api/ventas/pagos/` (`GET`, por defecto solo FISE), `/api/ventas/pagos/<id>/conciliar/` (`POST`, solo dueño)
- `/api/reparto/zonas/`, `/api/reparto/pedidos/`, `/api/reparto/pedidos/<id>/asignar|entregar|no-entregar|reabrir/`
- `/api/reparto/cierres/`, `/api/reparto/cierres/<id>/conciliar/`

Si PowerShell impide activar el entorno virtual:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### 2. Iniciar el frontend

```bash
npm install
copy .env.example .env
npm run dev
```

Abre la dirección que indique Vite, normalmente `http://localhost:5173`. Si no defines `VITE_API_URL`, el cliente usa el mismo host de la página y el puerto `8000` (por ejemplo, `http://localhost:8000/api` cuando abres `http://localhost:5173`). Esto es importante: la cookie de sesión es `SameSite=Lax`, así que frontend y backend deben compartir host (`localhost` con `localhost`, o `127.0.0.1` con `127.0.0.1`); si mezclas ambos, el navegador no enviará la cookie y verás un `401` al pedir `/api/auth/me/`.

Puedes fijar la URL manualmente en `.env` (el cliente agrega `/api` si falta).

> Para producción, configura `CORS_ALLOWED_ORIGINS` y `AUTH_COOKIE_SECURE=true` en el entorno del backend.

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run build` | Genera la versión de producción en `dist/`. |
| `npm run preview` | Sirve localmente la compilación existente en `dist/`. Ejecuta primero `npm run build`. |
| `python manage.py check` | Valida la configuración de Django. |
| `python manage.py test` | Ejecuta las suites de Django (ventas/cierres y usuarios/roles). |
| `python manage.py migrate` | Aplica las migraciones en PostgreSQL. |
| `python manage.py seed_inventario` | Carga los datos base de demostración (maestros y stock). |
| `python manage.py seed_demo` | Carga datos ficticios de ruta, ventas, FISE, préstamos y cierre (requiere `seed_inventario`). |
| `python manage.py reset_demo_data [--dry-run] [--noinput]` | Elimina solo los datos de demostración. |
| `python manage.py runserver 8000` | Inicia el backend Django (desde `frannico_backend/` y con el entorno virtual activo). |

### Pruebas del backend

```powershell
cd frannico_backend
.\.venv\Scripts\python.exe manage.py test
```

Las pruebas crean una base de datos temporal, así que el usuario de PostgreSQL necesita permiso `CREATEDB`. Si tu rol local no lo tiene, ejecuta la suite sobre SQLite en memoria sin tocar la base de desarrollo:

```powershell
$env:DATABASE_URL = 'sqlite:///C:/Users/<usuario>/AppData/Local/Temp/frannico_test.sqlite3'
.\.venv\Scripts\python.exe manage.py test
Remove-Item Env:DATABASE_URL
```

La suite de usuarios verifica que solo `ADMIN` administre cuentas, que no se pueda degradar o desactivar al último administrador, que la contraseña temporal sea válida y no quede en la bitácora, y que los filtros/auditoría respondan correctamente.

## Tecnologías

- React 18, React Router y Axios
- Vite 5
- Tailwind CSS 3
- Lucide React
- jsPDF, jspdf-autotable y SheetJS (build oficial 0.20.3) para exportar reportes
- Django 5, Django REST Framework y Simple JWT
- PostgreSQL local; `DATABASE_URL` permite cambiar la instancia

## Diagramas

### Arquitectura

```mermaid
flowchart LR
    browser["Navegador<br/>React 18 (SPA)"] -->|"HTTPS · JSON / API REST"| api["Django 5<br/>Django REST Framework"]

    subgraph cloud["Nube"]
        api -->|"ORM / SQL"| db[("PostgreSQL")]
    end
```

### Diagrama ER

El diagrama muestra las entidades de negocio implementadas; se omiten las tablas internas de autenticación y permisos de Django.

```mermaid
erDiagram
    USUARIO {
        int id PK
        string username UK
        string rol
        string telefono
        boolean is_active
    }
    REGISTRO_AUDITORIA {
        int id PK
        int usuario_id FK
        int objetivo_id FK
        string objetivo_username
        string accion
        datetime fecha_hora
    }
    CLIENTE {
        int id PK
        string nombre
        string tipo
        string documento UK
        string telefono
        boolean activo
    }
    PRODUCTO {
        int id PK
        string nombre
        string marca
        string tamano
        decimal precio_actual
        boolean activo
    }
    PRECIO_HISTORICO {
        int id PK
        int producto_id FK
        decimal precio
        date fecha_inicio
        date fecha_fin
    }
    ZONA {
        int id PK
        string nombre UK
        string direccion_referencia
    }
    PEDIDO {
        int id PK
        int cliente_id FK
        int zona_id FK
        int repartidor_id FK
        int registrado_por_id FK
        int venta_id FK
        string direccion
        string estado
        datetime fecha
    }
    PEDIDO_DETALLE {
        int id PK
        int pedido_id FK
        int producto_id FK
        int cantidad
        decimal precio_unitario
    }
    VENTA {
        int id PK
        int cliente_id FK
        int repartidor_id FK
        int pedido_id FK
        int anulada_por_id FK
        decimal total
        decimal saldo_pendiente
        string estado
    }
    DETALLE_VENTA {
        int id PK
        int venta_id FK
        int producto_id FK
        int cantidad
        decimal precio_unitario
        int vacios_recibidos
    }
    PAGO {
        int id PK
        int venta_id FK
        int registrado_por_id FK
        int conciliado_por_id FK
        decimal monto
        string metodo
        string estado_conciliacion
        datetime fecha_hora
    }
    PRESTAMO {
        int id PK
        int cliente_id FK
        int producto_id FK
        int repartidor_id FK
        int venta_origen_id FK
        int pedido_id FK
        int producto_devuelto_id FK
        int cantidad
        string estado
    }
    MOVIMIENTO_INVENTARIO {
        int id PK
        int producto_id FK
        int usuario_id FK
        int venta_id FK
        int prestamo_id FK
        string tipo_movimiento
        string estado_balon
        int cantidad
        datetime fecha_hora
    }
    CIERRE_CAJA {
        int id PK
        int repartidor_id FK
        int conciliado_por_id FK
        date fecha
        decimal total_ventas
        decimal efectivo_entregado
        decimal diferencia
        string estado
    }

    USUARIO o|--o{ REGISTRO_AUDITORIA : responsable
    USUARIO o|--o{ REGISTRO_AUDITORIA : afectado
    CLIENTE ||--o{ PEDIDO : solicita
    ZONA o|--o{ PEDIDO : clasifica
    USUARIO o|--o{ PEDIDO : asignado
    USUARIO o|--o{ PEDIDO : registra
    VENTA o|--o{ PEDIDO : vincula
    PEDIDO ||--|{ PEDIDO_DETALLE : contiene
    PRODUCTO ||--o{ PEDIDO_DETALLE : solicitado
    CLIENTE ||--o{ VENTA : realiza
    USUARIO o|--o{ VENTA : atiende
    PEDIDO o|--o{ VENTA : origina
    USUARIO o|--o{ VENTA : anula
    VENTA ||--o{ DETALLE_VENTA : incluye
    PRODUCTO ||--o{ DETALLE_VENTA : vendido
    VENTA ||--o{ PAGO : recibe
    USUARIO o|--o{ PAGO : registra
    USUARIO o|--o{ PAGO : concilia
    CLIENTE ||--o{ PRESTAMO : recibe
    PRODUCTO ||--o{ PRESTAMO : prestado
    PRODUCTO o|--o{ PRESTAMO : devuelto
    USUARIO o|--o{ PRESTAMO : registra
    VENTA o|--o{ PRESTAMO : origina
    PEDIDO o|--o{ PRESTAMO : vincula
    PRODUCTO ||--o{ PRECIO_HISTORICO : registra
    PRODUCTO ||--o{ MOVIMIENTO_INVENTARIO : afecta
    USUARIO o|--o{ MOVIMIENTO_INVENTARIO : registra
    VENTA o|--o{ MOVIMIENTO_INVENTARIO : referencia
    PRESTAMO o|--o{ MOVIMIENTO_INVENTARIO : referencia
    USUARIO ||--o{ CIERRE_CAJA : presenta
    USUARIO o|--o{ CIERRE_CAJA : concilia
```

Fuentes Mermaid: [arquitectura](./docs/arquitectura.md) y [diagrama ER](./docs/diagrama-er.md).

## Estructura principal

```text
src/
├── api/                    # Cliente Axios y llamadas por dominio
├── components/             # Componentes compartidos y guardas de ruta
├── context/                # AuthContext con la sesión del usuario
├── data/mock.js            # Referencia histórica (sin imports en pantallas)
├── pages/                  # Login, maestros, reportes, carga inicial y flujos operativos
├── App.jsx                 # Rutas protegidas, carga API y handlers
├── main.jsx                # BrowserRouter + AuthProvider
├── index.css
├── lib/                    # Utilidades de fechas, formato, roles y reportes
│   └── reportes/           # Cálculos, filtros y exportación PDF/Excel
└── tailwind.config.js

frannico_backend/
├── apps/usuarios/          # Auth JWT por cookie, roles, permisos y auditoría
├── apps/clientes/
├── apps/productos/
├── apps/inventario/
├── apps/ventas/            # Venta, DetalleVenta, Pago y servicios
├── apps/reparto/           # Zona, Pedido, PedidoDetalle, CierreCaja
└── config/

Contexto_Proyecto_FranNico.md # Reglas de negocio y diseño del sistema
```

## Estado y alcance

Sprints 0 a 2 de la integración están implementados: frontend y backend comparten autenticación, maestros, carga inicial, operación diaria y administración de usuarios. La sesión viaja en cookies `frannico_access` y `frannico_refresh` con `httpOnly`; JavaScript no lee los tokens. Las deudas iniciales se registran como ventas fiadas de saldo inicial y los cierres quedan pendientes hasta que el dueño los concilia.

El módulo `/usuarios` permite crear cuentas con contraseña temporal, cambiar el rol, desactivar sin borrar historial y restablecer credenciales; el usuario afectado debe cambiar la contraseña al ingresar. Cada una de esas acciones queda en `RegistroAuditoria` con responsable, usuario afectado, fecha y detalle, y las sesiones renovables se invalidan al desactivar una cuenta o restablecer su contraseña. La bitácora todavía no cubre anulaciones de venta, ajustes de inventario ni condonaciones.

Los reportes se calculan en el frontend con los datos ya cargados por la sesión; no consultan paginación adicional ni crean endpoints. Todavía no hay condonación de deudas (B-04 marcada como ⚠️ en el contexto), auditoría FISE completa, PWA/offline ni emisión de boletas o facturas (RN-08). Para conocer las reglas de negocio y el plan de integración, consulta [Contexto_Proyecto_FranNico.md](./Contexto_Proyecto_FranNico.md).
