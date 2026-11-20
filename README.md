# FranNico GLP

Prototipo de una aplicación de gestión de operaciones para Inversiones Ventas y Servicios Generales FranNico E.I.R.L., empresa distribuidora de balones de GLP en Chepén, La Libertad.

El proyecto tiene un backend Django conectado para autenticación, maestro de productos, clientes y carga inicial de inventario. Los flujos operativos de ruta, préstamos, inventario y vales FISE siguen funcionando con datos de ejemplo en memoria mientras se migran en sprints posteriores.

## Funcionalidades conectadas al backend

- **Acceso por roles:** login con cookies httpOnly, renovación automática y cierre de sesión. Roles: `ADMIN`, `REPARTIDOR` y `ALMACEN`.
- **Productos:** alta, edición, activación/desactivación, cambio de precio con histórico y actualización masiva por marca o tamaño (RNF-09).
- **Clientes:** alta, edición, búsqueda y activación/desactivación.
- **Carga inicial:** registro único de stock de apertura y préstamos vigentes (solo `ADMIN`).

## Funcionalidades aún en prototipo

- **Ruta de hoy:** revisar pedidos, registrar entregas y pagos en efectivo, Yape o vales FISE, y marcar pedidos no entregados.
- **Préstamos:** registrar préstamos manuales o vinculados a una entrega sin devolución de balón vacío, y registrar devoluciones.
- **Inventario:** consultar llenos, vacíos y prestados; registrar ingresos y salidas.
- **Vales FISE:** consultar vales pendientes o conciliados y marcar su conciliación.

Estos últimos cambios se conservan solo mientras la aplicación está abierta. Al recargar la página vuelven a los datos iniciales de `src/data/mock.js`.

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
python manage.py runserver 8000
```

El backend quedará disponible en `http://127.0.0.1:8000/`. La conexión se controla con `DATABASE_URL` en `frannico_backend/.env` (por defecto apunta a `postgresql://frannico:frannico_local_2026@127.0.0.1:5432/frannico`).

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

Endpoints disponibles en este incremento:

- `/health` (diagnóstico)
- `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/logout/`, `/api/auth/me/`
- `/api/productos/catalogo/`, `/api/productos/catalogo/<id>/actualizar-precio/`, `/api/productos/catalogo/actualizar-precios/`, `/api/productos/precios-historicos/`
- `/api/clientes/`
- `/api/inventario/stock/`, `/api/inventario/carga-inicial/`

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
| `python manage.py migrate` | Aplica las migraciones en PostgreSQL. |
| `python manage.py seed_inventario` | Carga los datos de demostración. |
| `python manage.py reset_demo_data [--dry-run] [--noinput]` | Elimina solo los datos de demostración. |
| `python manage.py runserver 8000` | Inicia el backend Django (desde `frannico_backend/` y con el entorno virtual activo). |

## Tecnologías

- React 18, React Router y Axios
- Vite 5
- Tailwind CSS 3
- Lucide React
- Django 5, Django REST Framework y Simple JWT
- PostgreSQL local; `DATABASE_URL` permite cambiar la instancia

## Estructura principal

```text
src/
├── api/                    # Cliente Axios y llamadas por dominio
├── components/             # Componentes compartidos y guardas de ruta
├── context/                # AuthContext con la sesión del usuario
├── data/mock.js            # Datos iniciales de los flujos aún no migrados
├── pages/                  # Login, productos, clientes, carga inicial y operación mock
├── App.jsx                 # Rutas protegidas y estado operativo temporal
├── main.jsx                # BrowserRouter + AuthProvider
├── index.css
├── lib/                    # Utilidades de fechas y formato
└── tailwind.config.js

frannico_backend/
├── apps/usuarios/          # Auth JWT por cookie, roles y permisos
├── apps/clientes/
├── apps/productos/
├── apps/inventario/
└── config/

Contexto_Proyecto_FranNico.md # Reglas de negocio y diseño del sistema
```

## Estado y alcance

Sprint 0 y 1 de la integración están implementados: frontend y backend comparten autenticación y maestros. La sesión viaja en cookies `frannico_access` y `frannico_refresh` con `httpOnly`; JavaScript no lee los tokens.

Todavía no hay persistencia para ruta, préstamos, inventario operativo ni FISE; tampoco hay PWA/offline, auditoría FISE completa ni emisión de boletas o facturas. Para conocer las reglas de negocio y el plan de integración, consulta [Contexto_Proyecto_FranNico.md](./Contexto_Proyecto_FranNico.md).
