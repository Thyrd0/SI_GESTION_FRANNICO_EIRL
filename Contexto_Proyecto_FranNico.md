# CONTEXTO DEL PROYECTO: Sistema de Gestión FranNico GLP

**Entidad:** Inversiones Ventas y Servicios Generales FranNico E.I.R.L. (Chepén, La Libertad).
**Proyecto:** Sistema de información para la gestión de ventas, inventario y reparto de balones de gas GLP.
**Metodología:** Scrum (entregas incrementales).
**Stack:** Django + Django REST Framework, PostgreSQL (Backend) / React + Tailwind CSS (Frontend).
**Rol del desarrollador:** Único desarrollador (practicante de Ingeniería de Sistemas).

---

## 1. REGLAS DE NEGOCIO (Confirmadas)

✅ = Validado con la empresa.

- **RN-01 (Inventario):** El inventario se controla por **marca** (Solgas, Masgas, etc.), **tamaño/tipo** (10kg, 45kg, mg, pg, sg) y **estado** (lleno, vacío, prestado) y por **cantidades**. No se rastrea balón por balón (no hay número de serie).
- **RN-02 (Precios):** El precio depende de la marca y el tamaño. Puede variar estacionalmente. Debe existir un maestro de productos con historial de precios.
- **RN-03 (Préstamo):** El cliente retira un balón lleno sin dejar el vacío. Se registra cliente, repartidor, fecha y fecha compromiso (opcional). Si no se ingresa fecha, el sistema alerta a los **7 días**.
- **RN-04 (Venta vs Préstamo):** Si un cliente se lleva un balón sin dejar vacío Y ADEMÁS queda fiado, son **DOS operaciones separadas** en el sistema (1 préstamo, 1 venta fiada).
- **RN-05 (Pagos):** Una venta acepta pagos parciales en efectivo, Yape o vale FISE en distintos momentos. El saldo es la diferencia.
- **RN-06 (Vale FISE):** Valor común S/ 20.00. Flujo: se registra como pago → queda "Pendiente de conciliar" → el dueño lo afilia por SMS y lo canjea horas después → pasa a "Conciliado". Normalmente cubre solo una parte del balón.
- **RN-07 (Rol Repartidor):** El repartidor registra la venta y los balones en campo desde su celular. El efectivo se lo entrega al dueño al final del día.
- **RN-08 (Comprobantes):** El sistema NO emite boletas/facturas (SUNAT). Es solo registro interno.
- **RN-09 (Carga Inicial):** El sistema arranca con stock inicial (llenos/vacíos) y saldos pendientes (deudas y préstamos) del día anterior.
- **RN-10 (Zonas):** Las zonas de reparto se asignan diariamente según los pedidos. No hay zonas fijas.
- **RN-11 (Almacén):** El chofer de camión y el encargado de almacén registran entradas y salidas de balones.

---

## 2. REQUERIMIENTOS FUNCIONALES (RF)

### M0 — Maestro de Productos

- **RF-PRO-01:** Crear/editar/desactivar marcas y tamaños de balón (ej. Solgas 10kg).
- **RF-PRO-02:** Registrar y actualizar el precio vigente. Guardar histórico de precios (las ventas pasadas no cambian si sube el precio).

### M1 — Inventario de Balones

- **RF-INV-01:** Registrar ingreso de balones (por marca/tamaño/estado).
- **RF-INV-05:** Registrar préstamo (con fecha opcional, alerta a los 7 días).
- **RF-INV-06:** Registrar devolución de préstamo (suma al stock de vacíos).
- **RF-INV-11:** Carga inicial de stock y saldos abiertos.

### M2 — Ventas y Pagos

- **RF-VEN-01:** Registrar venta (marca, tamaño, cantidad, precio, cliente, repartidor).
- **RF-VEN-03:** Registrar pagos parciales (efectivo, Yape, FISE).
- **RF-VEN-06:** Registrar vale FISE y su estado: _Pendiente de conciliar_ / _Conciliado_.
- **RF-VEN-11:** Alerta de fiado: si no se fija fecha de pago, alertar a los 7 días.

### M3 — Reparto

- **RF-REP-01:** Asignar pedidos diarios a repartidores (zonas variables).
- **RF-REP-07:** Cierre de caja diario (el dueño recibe el efectivo y cuadra contra el sistema).

---

## 3. REQUERIMIENTOS NO FUNCIONALES (RNF)

- **RNF-01 (UI/UX):** Usar jerga del negocio (mg, pg, sg, lleno, vacío, fise, yape). Mobile-first para repartidores (botones grandes, 3 clics máximo), Desktop-first para dueño/almacén.
- **RNF-04 (Conectividad):** Operará con WiFi en local y datos móviles en campo.
- **RNF-09 (Mantenimiento):** La actualización de precios debe ser simple (ej. +1 sol a todos los productos de 10kg).

---

## 4. ARQUITECTURA DE SOFTWARE

**Patrón:** Cliente-Servidor (API REST).

- **Frontend:** React (SPA). Consume la API mediante JWT.
- **Backend:** Django + DRF (Lógica de negocio y validaciones).
- **Base de Datos:** PostgreSQL.
- **Servidor Web:** Nginx (Proxy inverso + archivos estáticos).

**Roles del sistema:** Administrador (Dueño), Repartidor, Almacén.

---

## 5. MODELO DE DATOS (PostgreSQL / Django Models)

_Nota para la IA: Utilizar estos nombres de tablas y campos para generar el código._

### 1. Tabla `User` (Usuarios)

- `username` (String, único)
- `password` (String, encriptado)
- `first_name`, `last_name` (String)
- `rol` (Enum: 'ADMIN', 'REPARTIDOR', 'ALMACEN')
- `telefono` (String, opcional)

### 2. Tabla `Cliente`

- `nombre` (String)
- `documento` (String, DNI/RUC, único)
- `telefono` (String, opcional)
- `direccion_referencia` (String, opcional)

### 3. Tabla `Producto` (Maestro de Balones)

- `nombre` (String) - _Ej: "Solgas 10kg", "Masgas 45kg"_
- `tipo_balon` (String) - _Ej: "pg", "mg", "sg"_
- `marca` (String) - _Ej: "Solgas", "Masgas"_
- `precio_actual` (Decimal)
- `activo` (Boolean)

### 4. Tabla `PrecioHistorico`

- `producto` (FK -> Producto)
- `precio` (Decimal)
- `fecha_inicio` (Date)
- `fecha_fin` (Date, opcional)

### 5. Tabla `Venta`

- `cliente` (FK -> Cliente)
- `repartidor` (FK -> User)
- `fecha_hora` (DateTime)
- `total` (Decimal)
- `saldo_pendiente` (Decimal)
- `estado` (Enum: 'PAGADA', 'PARCIAL', 'FIADA')
- `fecha_compromiso_pago` (Date, opcional)
- `observaciones` (Text, opcional)

### 6. Tabla `DetalleVenta`

- `venta` (FK -> Venta)
- `producto` (FK -> Producto)
- `cantidad` (Integer)
- `precio_unitario` (Decimal)

### 7. Tabla `Pago`

- `venta` (FK -> Venta)
- `monto` (Decimal)
- `metodo` (Enum: 'EFECTIVO', 'YAPE', 'FISE')
- `fecha_hora` (DateTime)
- `numero_operacion` (String, opcional)
- `estado_conciliacion` (Enum: 'NO_APLICA', 'PENDIENTE', 'CONCILIADO') - _Solo para FISE._

### 8. Tabla `Prestamo`

- `cliente` (FK -> Cliente)
- `producto` (FK -> Producto)
- `cantidad` (Integer)
- `repartidor` (FK -> User)
- `fecha_prestamo` (DateTime)
- `fecha_compromiso_devolucion` (Date, opcional)
- `estado` (Enum: 'ACTIVO', 'DEVUELTO')
- `fecha_devolucion` (DateTime, opcional)

### 9. Tabla `MovimientoInventario`

- `producto` (FK -> Producto)
- `tipo_movimiento` (Enum: 'INGRESO', 'SALIDA', 'PRESTAMO', 'DEVOLUCION', 'AJUSTE')
- `cantidad` (Integer)
- `usuario` (FK -> User)
- `fecha_hora` (DateTime)
- `motivo` (Text, opcional)

---

## 6. ESTRUCTURA DEL PROYECTO

**Backend (Django):**

````text
frannico_backend/
├── config/                  # settings.py, urls.py
├── apps/
│   ├── usuarios/            # User, roles, auth
│   ├── clientes/            # Cliente
│   ├── productos/           # Producto, PrecioHistorico
│   ├── inventario/          # MovimientoInventario, Prestamo
│   ├── ventas/              # Venta, DetalleVenta, Pago
│   └── reportes/

**Frontend (React):**
```text
frannico_frontend/
├── src/
│   ├── api/                 # Axios
│   ├── components/          # UI reutilizable
│   ├── pages/               # Login, Ventas, Inventario, Reparto (Mobile), Reportes
│   ├── context/             # Auth y estado global
│   └── App.jsx
````

---

## 7. PROTOTIPO FRONTEND IMPLEMENTADO (Mock data)

**Estado:** prototipo funcional navegable, sin backend. Los datos viven en memoria y se reinician al recargar la página.

**Stack:** React 18, Vite, Tailwind CSS 3, Lucide React.

**Ejecutar:**

```bash
npm install
npm run dev
npm run build
```

### 7.1 Pantallas incluidas

1. **Mi ruta de hoy** (`src/pages/RouteToday.jsx`)
   - Progreso de ruta por parada, pedidos pendientes/completados/no entregados.
   - Modal de entrega: vacío recogido, efectivo, Yape, contador de vales FISE y saldo automático.
   - Estado de venta calculado: Pagada, Pago parcial o Fiado.
   - Si no se recoge el vacío, ofrece guardar la venta y abrir el préstamo como operación separada. Ese préstamo hereda cliente, producto, cantidad y pedido de origen; no vuelve a descontar llenos, solo suma los balones a prestados porque ya salieron del stock en la entrega. Si el préstamo se omite al entregar, la tarjeta completada permite registrarlo después sin duplicarlo.
   - Cierre de caja lateral para escritorio: efectivo a rendir, Yape, vales y fiado. En móvil, "Cobrado" separa efectivo/Yape del FISE pendiente de conciliar y del fiado.
   - Una entrega descuenta llenos; si vuelve el vacío, lo suma a vacíos. Los vales creados aparecen en la bandeja FISE.

2. **Registrar préstamo** (`src/pages/RegisterLoan.jsx`)
   - Búsqueda de cliente por nombre o DNI, opción de cliente nuevo y productos frecuentes.
   - Cantidad ajustable de 1 a 10 balones, repartidor visible y fecha de devolución opcional: si queda vacía, se calcula a 7 días.
   - Panel de préstamos abiertos con vencimiento, devolución y actualización de inventario.
   - En un préstamo manual se descuenta un lleno y se suma un prestado hasta que se registra la devolución. En un préstamo heredado de una entrega sin vacío, el stock ya se descontó al vender y solo se suma a prestados.

3. **Panel de inventario** (`src/pages/InventoryPanel.jsx`)
   - Resumen de llenos, vacíos y prestados, con barra proporcional.
   - Tabla por marca, tipo, tamaño y cantidades; filtros y búsqueda.
   - Vista de tarjetas en móvil.
   - Registro de ingreso/salida con producto, estado del balón, cantidad y motivo.
   - Movimientos recientes y alerta de reposición (10 llenos o menos).

4. **Bandeja de vales FISE** (`src/pages/FiseInbox.jsx`)
   - Contador y monto pendiente de conciliar.
   - Pestañas Pendientes / Conciliados / Todos y búsqueda.
   - Acción "Marcar como conciliado" por vale.
   - Vista de tabla en escritorio y tarjetas en móvil.

### 7.2 Archivos principales

```text
src/
├── App.jsx                  # Estado global mock y navegación entre vistas
├── components/
│   ├── AppShell.jsx         # Riel lateral, header móvil y navegación inferior
│   ├── Badge.jsx
│   ├── Brand.jsx
│   ├── CylinderGlyph.jsx    # Motivo gráfico del balón
│   ├── DeliveryModal.jsx    # Venta + vacío + pago mixto
│   ├── Modal.jsx            # Dialog accesible (Esc, foco, scroll bloqueado)
│   ├── MovementModal.jsx    # Ingreso/salida de almacén
│   └── Toast.jsx
├── data/mock.js             # Productos, clientes, ruta, préstamos, vales e inventario
├── lib/dates.js             # Fechas, plazos y vencimientos
├── lib/format.js            # Soles, números, iniciales y estado de venta
└── pages/                   # Las 4 vistas
```

### 7.3 Sistema visual

- **Colores:** hueso `#F1F3EE`, papel `#FBFCF8`, tinta `#182426`, acero `#5D6B67`, rojo de seguridad `#C6382C`, azul GLP `#155E78`, ámbar FISE `#8C5A0F`.
- **Tipografía:** Bricolage Grotesque para títulos y marca; Archivo para interfaz, tablas y cifras tabulares.
- **Dirección:** planilla de ruta industrial. Numeración solo donde hay secuencia real (paradas). Sin gradientes, sombras suaves ni tarjetas idénticas.
- **Accesibilidad:** foco visible, modales con Escape y trampa de foco, pestañas navegables con flechas/Home/End, botones de mínimo 44–48 px, contraste WCAG AA y movimiento reducido respetado.

### 7.4 Pendientes para integrar con Django

- Reemplazar `src/data/mock.js` por servicios Axios y JWT.
- Persistir ventas, pagos, préstamos, movimientos y vales en PostgreSQL.
- Implementar autenticación y permisos por rol (`ADMIN`, `REPARTIDOR`, `ALMACEN`).
- Sincronizar la creación de vales FISE con el pago de la venta y su conciliación.
- Definir cierre de caja diario y bloqueo de ruta al finalizar.
- Evaluar React Router para URLs por pantalla y PWA/offline para campo.
