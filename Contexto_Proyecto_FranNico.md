# FranNico GLP — Contexto del proyecto para el agente de IA


## 0. Instrucciones para el agente (leer primero)

1. Responde y escribe en **español** (interfaz, comentarios, commits, documentación).
2. **No inventes reglas de negocio.** Si una regla no está en este archivo o está marcada ⚠️, pregunta al usuario o márcala como "supuesto por confirmar".
3. Leyenda de estados:
   - ✅ confirmada por el dueño / el usuario
   - ⚠️ supuesto por confirmar (no darlo por hecho)
   - 🔶 ajuste propuesto, **pendiente de aprobación del usuario** (puedes diseñar asumiéndolo si lo avisas)
   - 🧪 regla implementada en el **prototipo** pero aún **no validada** con el dueño
   - ⛔ obsoleto (reemplazado por una versión posterior)
   - 🟢 ya existe en el código · 🟡 existe parcialmente · 🔴 no existe
4. Jerarquía de verdad: §4–§8 (lo documentado) > §10.1 y §11 (lo que existe en el código) > §10.2 y §12 (🔶 propuestas).
5. Es **un solo desarrollador** y un negocio pequeño. Evita sobreingeniería: nada de microservicios, colas ni infraestructura compleja. 
6. Sin datos reales ni credenciales en el código, fixtures o ejemplos. Usa datos ficticios.
7. Todo dinero en `DecimalField` (nunca float). Toda operación que toque stock, ventas o pagos va dentro de `transaction.atomic`.

---

## 1. El proyecto

- **Empresa:** Inversiones Ventas y Servicios Generales FranNico E.I.R.L. — Chepén, La Libertad, Perú. Venta y reparto a domicilio de balones de gas licuado (GLP) en el Valle Jequetepeque.
- **Personal:** ~10 empleados: 5 repartidores, encargado de almacén, chofer de camión, secretariado, dueño/gerente. Hardware: una laptop y los celulares del personal.
- **Desarrollador:** Cojal Huangal, Angel David — practicante de Ingeniería de Sistemas (UNT).
- **Nombre del proyecto:** Sistema de información para la gestión de ventas, inventario y reparto de balones de gas (FranNico GLP).
- **Metodología:** Scrum con entregas incrementales por módulo.

### Situación actual (antes del sistema)
- El control de balones (entradas, salidas, préstamos) se lleva en un **cuaderno físico**.
- Ventas y préstamos se reportan en un **grupo de WhatsApp** de repartidores.
- No hay base de datos de clientes ni reportes.
- Un intento previo con Excel fracasó: no podía representar pagos parciales y fiado.

### Problema central
Descontrol de los **balones prestados** y de los **pagos parciales / fiado / vales FISE** (sin seguimiento de saldos ni de devoluciones).

### Alcance v1
**Corto plazo:** inventario por estado del balón (lleno / vacío / prestado); ventas con pagos parciales, fiado y vales FISE; coordinación de reparto con vista móvil; reportes de ventas, saldos por cobrar y préstamos pendientes; usuarios con roles.

**Mediano plazo** facturación electrónica SUNAT / comprobantes; contabilidad, planillas, tesorería; app móvil nativa (se usa web responsive); GPS de repartidores; gestión de compras a planta más allá del registro de ingreso de balones; funcionamiento offline completo.


---

## 2. Fases y cronograma 

| Fase | Contenido | Sem. plan | Estado real |
|---|---|---|---|
| F1 | Levantamiento y diagnóstico | 1–2 | ✅ hecha |
| F2 | Requerimientos | 2–4 | ✅ v1.0 (con brechas, §11.6) |
| F3 | Arquitectura y modelo de datos | 4–6 | ✅ v1.0 (ajustes 🔶 en §12) |
| F4 | Interfaces / prototipos | 5–6 | 🟢 13 pantallas conectadas a la API (incluye dashboard del dueño, ventas/cobros, estado de cuenta, reportes y administración de usuarios y roles) |
| F5 | Productos + inventario | 6–8 | 🟢 backend y frontend conectados: stock, movimientos, préstamos y carga inicial |
| F6 | Ventas, pagos parciales, fiado, FISE | 8–10 | 🟢 implementado en entrega: venta, pagos mixtos, saldo y conciliación FISE. Faltan pagos posteriores y estado de cuenta |
| F7 | Reparto (zonas diarias, ruta, cierre de caja) | 10–12 | 🟢 pedidos, asignación, ruta, no entrega y cierre implementados; falta mostrar préstamos a recuperar en la ruta |
| F8 | Reportes | 12–13 | 🟢 módulo `ADMIN` implementado en frontend: 9 reportes con filtros y exportación PDF/Excel desde datos ya cargados; sin endpoints nuevos |
| F9 | Pruebas y validación | 13–15 | 🟡 suites Django para ventas/cierres y administración de usuarios (45 pruebas, 1 omitida por motor); faltan pruebas de frontend y CI |
| F10 | Implementación, capacitación, informe final | 15–16 | 🔴 despliegue productivo pendiente: Nginx/Gunicorn, HTTPS y backups no configurados. PostgreSQL está activo en desarrollo local; esto no acredita una instancia productiva |

---

## 3. Actores y roles

| Actor | Rol en el sistema | Qué hace |
|---|---|---|
| Gerente / dueño | `ADMIN` | Ve todo; autoriza anulaciones y condonaciones; reportes; asigna reparto; concilia vales FISE; recibe el efectivo y cuadra caja; administra usuarios, roles y credenciales desde `/usuarios` |
| Encargado de almacén | `ALMACEN` | Entradas/salidas de balones, ajustes, stock, maestros (clientes y productos) |
| Chofer de camión | `CHOFER` 🟢 | Traslados hacia/desde planta y entradas/salidas de balones (RN-11). |
| Repartidor (5) | `REPARTIDOR` | Ve su ruta, registra entregas, préstamos y cobros desde el celular; solo ve lo suyo |
| Secretaría | `SECRETARIA`  | Registra los pedidos y puede ver su estado |
| Cliente | **no es usuario** | Entidad: titular de deuda y de préstamo |

Roles actuales en código: `ADMIN`, `REPARTIDOR` (default), `ALMACEN`, `CHOFER`, `SECRETARIA`. Usuarios semilla de **desarrollo** (no usar en producción): `admin`, `luis.chavez`, `marco.ruiz`, más `secretaria.demo` y `chofer.demo` creados por `seed_demo`.

---

## 4. Reglas de negocio (consolidadas)


| ID | Regla | Estado |
|---|---|---|
| RN-01 | El inventario se controla por **marca** (Solgas, Masgas, etc.), **tamaño** (10 kg, 45 kg, etc.), **estado** (lleno/vacío/prestado) y **cantidad**. No se rastrea balón por balón (sin número de serie) | ✅ |
| RN-02 | El precio depende de **marca y tamaño** y **varía estacionalmente** (sube/baja S/ 1 o S/ 2). Debe existir un maestro de productos y guardarse el histórico de precios. | ✅ |
| RN-03 | **Préstamo:** el cliente retira un balón lleno sin dejar vacío. Se registra cliente, repartidor, fecha y **fecha compromiso (opcional)**. Si no hay fecha, el sistema **alerta por defecto a los 7 días** | ✅ |
| RN-04 | **Fiado** es una operación **separada** del préstamo. Si el cliente se lleva un lleno sin dejar vacío **y** queda fiado, se registran **DOS operaciones**: 1) préstamo del balón, 2) venta fiada. Deuda de dinero y balón prestado son obligaciones independientes | ✅ |
| RN-05 | Una venta acepta **pagos parciales** (efectivo, Yape, vale FISE) en momentos distintos. Saldo = total − suma de pagos | ✅ |
| RN-06 | **Vale FISE:** valor más común **S/ 20.00**. Flujo: se registra el vale → *Pendiente* → el dueño lo afilia por SMS y lo canjea horas después → *Conciliado* | ✅ |
| RN-07 | El repartidor registra en campo la venta y los balones vendidos. El **efectivo se lo entrega al dueño al final del día** | ✅ |
| RN-08 | El sistema **no emite comprobantes** (boletas/facturas). Solo registro interno | ✅ |
| RN-09 | El sistema **arranca con carga inicial**: stock (llenos/vacíos por marca/tamaño) y saldos pendientes (deudas y préstamos) del día anterior | ✅ |
| RN-10 | Las **zonas de reparto se asignan diariamente** según los pedidos. Se pueden asignar zonas fijas por repartidor | ✅ |
| RN-11 | El **chofer de camión** y el **encargado de almacén** registran entradas y salidas de balones | ✅ |
| RN-12 | Toda venta tiene cliente y repartidor responsable *(v0.1 RN-07)*. Puede chocar con ventas de mostrador y con la velocidad en campo | ⚠️ |
| RN-13 | No se acepta un pago mayor al saldo pendiente *(v0.1 RN-09)* | ✅ |
| RN-14 | Anular una venta: solo el dueño, motivo obligatorio, **no se borran registros**. | ✅ |
| RN-15 | Un cliente se identifica por DNI **o** por nombre + teléfono (no es obligatorio) | ✅ |
| RN-16 | Devolución de préstamo: Se acepta balones vacios, de otra marca y el tamaño debe ser el mismo del que se empresto  | ✅ |
| RN-17 | **Préstamo heredado de una entrega:** si en la entrega el cliente no deja vacío, se guarda la venta y se ofrece abrir el préstamo como operación separada. El préstamo hereda cliente, producto, cantidad y pedido de origen. **No vuelve a descontar llenos** (ya salieron en la venta); solo cuenta como *prestado*. Si se omite al entregar, se puede registrar después **sin duplicar** el descuento | 🧪 prototipo |
| RN-18 | **Préstamo manual** (sin venta): descuenta 1 lleno y suma a prestados hasta la devolución. Cantidad 1–10; plazos rápidos 3/7/15 días o fecha manual; sin fecha → 7 días | ✅ |
| RN-19 | **Estado de venta calculado:** `PAGADA` (saldo 0), `PARCIAL` (algún pago y saldo > 0), `FIADA` (sin pagos). Una entrega descuenta llenos; si vuelve el vacío, suma vacíos | ✅ |
| RN-20 | **Cierre de caja por repartidor:** efectivo a rendir al dueño; Yape y vales FISE se muestran como informativos (FISE pendiente de conciliar, fiado aparte) | ✅ |
| RN-21 | **Alerta de reposición:** avisar cuando los llenos de un producto sean ≤ 10 | ✅ |

---

## 5. Glosario del negocio

- **Balón:** cilindro de GLP. Se identifica por marca + tamaño; no tiene número de serie en el sistema.
- **Lleno / Vacío / Prestado:** estados del inventario. *Prestado* = balón lleno que salió con un cliente que aún no entregó su vacío.
- **Intercambio:** venta en la que el cliente entrega su balón vacío al recibir el lleno (RF-VEN-01 "¿entrega vacío?"; RF-REP-04 "recogida de vacío").
- **Préstamo:** ver RN-03. **Fiado:** venta sin pago total (RN-04). **Pago parcial:** RN-05.
- **Fecha compromiso:** fecha acordada entre el dueño y el cliente para devolver o pagar. Opcional; por defecto la alerta salta a los 7 días.
- **Vale FISE:** vale de descuento que el cliente usa como parte del pago; vale S/ 20 (el más común). Requiere conciliación (canje).
- **Yape:** pago digital; se registra con N.º de operación.
- **Conciliación:** confirmar que el vale FISE fue canjeado (*Pendiente → Conciliado*).
- **Cierre de caja:** el dueño recibe el efectivo del repartidor y lo cuadra contra lo que registró el sistema.
- **Carga inicial:** registro de stock y saldos abiertos al arrancar.
- **mg / pg / sg:** ⚠️ jerga del negocio. 
- **Significado por confirmar con el dueño.** F3 los modela como `tipo_balon`, mientras que F2 RN-01 habla de marca y tamaño. No asumir.

---

## 6. Requerimientos funcionales (42, consolidados F2 v0.1 + v1.0)

Fase de construcción entre paréntesis.

### M0 — Maestro de productos (F5, nuevo en v1.0)
- **RF-PRO-01** Crear/editar/desactivar marcas y tamaños de balón (ej. Solgas 10 kg).
- **RF-PRO-02** Registrar y actualizar el precio vigente por producto, con histórico (las ventas pasadas no cambian si el precio sube).

### M1 — Inventario (F5)
- **RF-INV-01** Registrar ingreso de balones llenos (recarga/compra): marca/tamaño/estado, cantidad, proveedor, fecha, usuario.
- **RF-INV-02** Descontar llenos automáticamente al registrar una venta con entrega.
- **RF-INV-03** Registrar ingreso de vacíos (devolución de cliente o retorno de repartidor).
- **RF-INV-04** Registrar salida de vacíos (envío a planta para recarga).
- **RF-INV-05** Registrar préstamo (cliente, repartidor, fecha, fecha compromiso **opcional**; alerta a los 7 días).
- **RF-INV-06** Registrar devolución/saldo del préstamo (suma al stock de vacíos).
- **RF-INV-07** Consultar stock en tiempo real por estado, marca y tamaño.
- **RF-INV-08** Listar préstamos activos y vencidos, filtrable por repartidor y cliente.
- **RF-INV-09** Historial de movimientos con usuario y fecha.
- **RF-INV-10** Ajuste de inventario con motivo obligatorio (merma, pérdida, corrección).
- **RF-INV-11** **Carga inicial** de stock y de saldos abiertos (deudas y préstamos).

### M2 — Ventas, pagos parciales, fiado y FISE (F6)
- **RF-VEN-01** Registrar venta: marca, tamaño, cantidad, precio, cliente, repartidor, ¿entrega vacío?
- **RF-VEN-02** Registrar pago inicial (efectivo / Yape / FISE) o marcar la venta como fiada.
- **RF-VEN-03** Registrar pagos posteriores parciales: medio, monto, fecha, N.º de operación (Yape).
- **RF-VEN-04** Calcular y mostrar saldo pendiente por venta y por cliente.
- **RF-VEN-05** Registrar fecha compromiso de pago y alertar fiados vencidos.
- **RF-VEN-06** Registrar vales FISE aplicados y su estado: *Pendiente de conciliar / Conciliado*.
- **RF-VEN-07** Emitir estado de cuenta del cliente: ventas, pagos, saldo, préstamos.
- **RF-VEN-08** Anular venta con motivo (solo dueño), conservando historial.
- **RF-VEN-09** Buscar ventas por cliente, fecha, repartidor y estado de pago.
- **RF-VEN-10** Vincular en un mismo flujo la venta, el préstamo y el pago (si aplica). *Interpretación: una sola pantalla que crea dos registros independientes (RN-04).*
- **RF-VEN-11** **Alerta de fiado:** si no se fija fecha de pago, alertar a los 7 días.

### M3 — Reparto (F7)
- **RF-REP-01** Registrar pedido pendiente de entrega con dirección y zona. *(v1.0: asignación diaria con zonas variables)*
- **RF-REP-02** Asignar pedidos (diariamente) a un repartidor.
- **RF-REP-03** Vista móvil "mi ruta de hoy" con los pedidos asignados.
- **RF-REP-04** Registrar resultado de la entrega: entregado / no entregado (con motivo); recogida de vacío.
- **RF-REP-05** Registrar cobro en campo (efectivo / Yape) y su imputación a la venta.
- **RF-REP-06** Registrar observaciones/novedades del reparto.
- **RF-REP-07** Cierre de caja diario por repartidor: efectivo cobrado vs ventas del día; Yape y FISE como informativos; el dueño recibe el efectivo y cuadra contra el sistema.
- **RF-REP-08** Mostrar en la ruta los préstamos a recuperar ese día.

### M4 — Reportes (F8) 🟢
- **RF-RPT-01** 🟢 Ventas por periodo (día/semana/mes), por repartidor y zona.
- **RF-RPT-02** 🟢 Saldos por cobrar por cliente, con antigüedad.
- **RF-RPT-03** 🟢 Balones prestados pendientes y vencidos, por cliente y repartidor.
- **RF-RPT-04** 🟢 Rotación de stock (llenos/vacíos) por periodo; es una aproximación sobre el stock actual porque no hay histórico de existencias.
- **RF-RPT-05** 🟢 Vales FISE registrados vs conciliados.
- **RF-RPT-06** 🟢 Exportación a PDF y Excel en el navegador (jsPDF + autotable y SheetJS).
- **Complementarios** 🟢 resumen ejecutivo, cierres vs cobros, inventario detallado y rankings de productos/repartidores/clientes. `/reportes` es exclusivo de `ADMIN`.

### Transversal — Seguridad (desde F5)
- **RF-SEG-01** 🟢 Inicio de sesión con roles.
- **RF-SEG-02** 🟢 Permisos por rol (el repartidor solo ve su ruta, sus ventas y sus cobros). La matriz vigente se consulta en `/usuarios` → «Permisos por rol».
- **RF-SEG-03** 🟡 Auditoría de operaciones críticas (anulaciones, ajustes, condonaciones). Implementado para **usuarios, roles y credenciales** en `RegistroAuditoria`; la auditoría de anulaciones, ajustes y condonaciones sigue pendiente.
- **RF-SEG-04** 🟢 Búsqueda rápida de cliente por nombre/DNI/teléfono/direccion de venta.
- **Administración de usuarios (sin RF formal):** 🟢 módulo `/usuarios` solo para `ADMIN`: alta de cuentas, edición de datos y rol, activar/desactivar, restablecer credenciales con contraseña temporal de un solo uso y bitácora de cambios. Las cuentas no se eliminan para no romper la trazabilidad de ventas, movimientos y cierres.

> 🔶 **Falta un RF de maestro de clientes** (crear/editar/consultar). F2 v1.0 menciona "maestro de clientes" solo en el backlog de F6, y F3 define la tabla `Cliente`.

---

## 7. Historias de usuario (prioridad MoSCoW)

Solo **17 de las 33 HU** están definidas en el documento. Las demás aparecen en la tabla de trazabilidad (HU-01…09, 10…19, 20…26, 27…31, 32…33) pero **no tienen contenido**: **no inventes su contenido; derívalo de los RF.** IDs sin definir: HU-02, 03, 08, 09, 10, 13, 16, 17, 18, 19, 20, 21, 24, 26, 30, 31.

### M1 — Inventario
- **HU-01 Registrar ingreso de balones llenos** (Must · F5). Al registrar tipo, cantidad, proveedor y documento, el stock de llenos sube exactamente esa cantidad y queda un movimiento con usuario y fecha. No se permite cantidad ≤ 0.
- **HU-04 Consultar stock** (Must · F5). El panel muestra tres cifras por producto: llenos, vacíos, prestados. Las cifras cuadran con la suma de movimientos; **no se editan a mano**.
- **HU-05 Registrar préstamo** (Must · F5, regla crítica). Con cliente y repartidor seleccionados: el stock de llenos baja 1, el balón pasa a "prestado" asociado al cliente y el préstamo aparece en pendientes con su fecha compromiso. **Vigente (F2 v1.0):** la fecha compromiso es opcional; si falta, alerta a los 7 días. 
- **HU-06 Registrar devolución** (Must · F5). El préstamo pasa a saldado, el stock de vacíos sube 1 y desaparece de pendientes. Un préstamo ya saldado no se puede saldar de nuevo.
- **HU-07 Ver préstamos vencidos** (Must · F5). Lista ordenada por días de atraso con cliente, repartidor y fecha compromiso; resaltado visual de los vencidos.

### M2 — Ventas
- **HU-11 Registrar pago parcial y saldo** (Must · F6). Venta de S/ X; pago de X/2 en efectivo → saldo X/2, venta "pago parcial"; pago del resto por Yape → saldo 0, venta "pagada". Un pago mayor al saldo se rechaza y se muestra el saldo real.
- **HU-12 Venta fiada** (Must · F6). Aparece en "saldos por cobrar" y alerta al vencer. **vigente:** opcional con alerta a los 7 días (RF-VEN-11).
- **HU-14 Pago con vale FISE** (Must · F6). Venta con saldo S/ 50; pago con vale de S/ 20 → saldo S/ 30; el vale queda "registrado, pendiente de conciliar". Si hay 2 o más vales por venta, el modelo lo permite (varios `Pago` FISE).
- **HU-15 Estado de cuenta del cliente** (Must · F6). Una sola pantalla: ventas, pagos, saldo total, préstamos activos y días de atraso. Reemplaza la consulta al cuaderno y a WhatsApp.

### M3 — Reparto
- **HU-22 Mi ruta de hoy (móvil)** (Must · F7). El repartidor ve **solo** sus pedidos asignados, con dirección, cliente, monto a cobrar y si debe recoger vacío. Se usa con una mano; **cada pedido se resuelve en máximo 3 toques**.
- **HU-23 Registrar entrega en campo** (Must · F7). *Entregado:* indica si recogió vacío y registra el cobro → la venta queda pagada por ese monto, el pedido sale de su ruta y el movimiento entra al cierre de caja. *No entregado:* elige un motivo → el pedido queda con ese estado y el dueño lo ve en el panel.
- **HU-25 Cierre de caja del repartidor** (Should · F7). Al final del día ve total cobrado en efectivo, Yape, FISE y ventas fiadas; el sistema compara contra lo registrado y marca diferencias.

### M4 y Seguridad
- **HU-27 / HU-28 / HU-29** (Must · F8). Ventas por periodo; saldos por cobrar con antigüedad; préstamos pendientes y vencidos. Cada uno exportable a PDF/Excel y filtrable por rango de fechas y repartidor.
- **HU-32 / HU-33** (Must). Login con rol; el repartidor no puede ver ni modificar ventas de otros, ni anular, ni condonar.

---

## 8. Requerimientos no funcionales

- **RNF-01** Interfaz **mobile-first**, usable en Android de gama baja/media, con datos móviles, en campo y a plena luz.
- **RNF-02** Operación típica (venta/pago/entrega) con respuesta en **menos de 3 s**.
- **RNF-03** Contraseñas hasheadas, HTTPS obligatorio, sin datos sensibles en logs; sin credenciales ni datos reales en el repositorio.
- **RNF-04** **Sin offline obligatorio en v1.** WiFi en el local y datos móviles en campo. Si se cae la conexión, avisar y no perder lo ya guardado; no prometer sincronización offline.
- **RNF-05** Respaldo diario de la base de datos.
- **RNF-06** Interfaz en español con el vocabulario del negocio: balón, repartidor, fiado, vale, préstamo; **Jerga aun no se implementara** la jerga mg, pg, sg, lleno, vacío, fise, yape.
- **RNF-07** ~10 (mas/menos) usuarios concurrentes sin degradación perceptible.
- **RNF-08** Toda operación crítica con usuario y timestamp.
- **RNF-09** Maestro de precios con actualización simple (ej. +S/ 1 a todos los productos de 10 kg).


---

## 9. Arquitectura

- **Patrón:** cliente-servidor, API REST; monolito desacoplado.
- **Frontend (real):** React 18 + Vite 5 + Tailwind 3 + React Router 7 + Axios + Lucide. SPA en la **raíz del repo (`src/`)**, no en `frannico_frontend/`.
- **Backend (real):** Django 5.0 + DRF 3.17 + simplejwt + django-cors-headers + dj-database-url + python-dotenv + psycopg2-binary, en `frannico_backend/`.
- **BD:** PostgreSQL local (**activa y conectada en desarrollo**) con algunas tablas ya implementadas; no se ha verificado una instancia productiva.
- **Sesión:** JWT en cookies `httpOnly` (`frannico_access` 30 min, `frannico_refresh` 7 días con rotación y blacklist). Frontend y backend deben compartir host (SameSite=Lax). El interceptor de Axios reintenta una vez tras `/api/auth/refresh/`.
- **Servidor (F10, no configurado):** Nginx (estáticos + proxy) → Gunicorn → Django → PostgreSQL, con HTTPS. ⚠️ D-01: los repartidores usan datos móviles; el servidor debe ser accesible por internet (nube o túnel seguro), no solo una laptop local.

```
Arquitectura objetivo de despliegue (F10; aún no implementada):

[Móvil repartidor] [Escritorio dueño/almacén]
        └──────── HTTPS / JSON (cookies httpOnly) ────────┘
                       │
                 [Nginx]  (F10)
          ┌────────────┴────────────┐
   (build estático React)     (proxy → Gunicorn + Django/DRF)
                                      │
                                [PostgreSQL]
```

### Estructura real del repositorio
```
(raíz)                              frannico_backend/
├── package.json, vite.config.js    ├── manage.py, requirements.txt, .env.example
├── tailwind.config.js, .env.example├── config/            (settings, urls, wsgi)
├── README.md, AGENTS.md            └── apps/
└── src/                                ├── usuarios/    🟢 User, auth por cookie, permisos, auditoría
    ├── api/        (Axios client)      ├── clientes/    🟢 Cliente
    ├── context/    (AuthContext)       ├── productos/   🟢 Producto, PrecioHistorico
    ├── components/ (AppShell, Modal,   ├── inventario/  🟢 Movimiento, Prestamo, carga inicial
    │   Tabs, Toast, Badge, Brand,      ├── ventas/      🟢 Venta, DetalleVenta, Pago, servicios
    │   CylinderGlyph, DeliveryModal,   ├── reparto/     🟢 Pedido, Zona, CierreCaja
    │   MovementModal, ProtectedRoute)  └── (sin app de reportes)
    ├── pages/      (Reportes.jsx incluido; todas con API)
    ├── data/mock.js  ← referencia histórica, sin imports en pantallas
    └── lib/        (dates.js, format.js, roles.js, constantes.js,
                     reportes/{data,builders,export}.js)
```

---

## 10. Modelo de datos

### 10.1 Modelo **implementado** en el código (🟢)

| Modelo | Campos / comportamiento |
|---|---|
| `usuarios.User` | `AbstractUser` + `rol` (`ADMIN`/`REPARTIDOR`/`ALMACEN`/`CHOFER`/`SECRETARIA`, default `REPARTIDOR`) + `telefono` + `debe_cambiar_password` (obliga a reemplazar la contraseña temporal) |
| `usuarios.RegistroAuditoria` | Bitácora de administración: `usuario` responsable, `accion` (crear/editar/rol/activar/desactivar/restablecer/contraseña propia), `objetivo` + `objetivo_username` (sobrevive a la baja de la cuenta), `detalle` y `fecha_hora`. Nunca guarda contraseñas ni tokens |
| `clientes.Cliente` | `nombre`, `tipo` (`IDENTIFICADO`/`CASUAL`), `documento` (opcional según RN-15; se mantiene `unique` cuando se informa), `telefono`, `direccion_referencia`, `activo`, `creado_el`. El cliente casual se identifica por dirección |
| `productos.Producto` | `nombre`, `marca`, `tipo_balon` (`mg`/`sg`/`pg`), `tamano`, `precio_actual`, `activo`, timestamps. **Stock calculado** (no columnas): `stock_llenos`, `stock_vacios`, `stock_prestados`, `stock_total`. `actualizar_precio()` atómico (cierra histórico vigente y crea uno nuevo) |
| `productos.PrecioHistorico` | `producto` FK, `precio`, `fecha_inicio`, `fecha_fin` (opc.). Solo lectura por API |
| `inventario.MovimientoInventario` | `tipo_movimiento` (`INGRESO`/`SALIDA`/`PRESTAMO`/`DEVOLUCION`/`AJUSTE`/`VENTA`/`RECEPCION_VACIO`/`CARGA_INICIAL`), `estado_balon` (`LLENO`/`VACIO`), `cantidad` (> 0), `producto` FK, `usuario` FK, `venta` FK (opc.), `prestamo` FK (opc.), `fecha_hora`, `motivo`. Fuente del stock |
| `inventario.Prestamo` | `cliente`, `producto`, `cantidad`, `repartidor`, `fecha_prestamo`, `fecha_compromiso_devolucion` (si falta → +7 días), `estado` (`ACTIVO`/`DEVUELTO`), `fecha_devolucion`, `venta_origen` FK (opc.), `pedido` FK (opc.), `producto_devuelto` FK (opc., RN-16), `es_saldo_inicial`. Expone `dias_atraso`/`esta_vencido`. El préstamo manual genera `PRESTAMO/LLENO`; el heredado de una venta **no** genera movimiento; `registrar_devolucion()` genera `DEVOLUCION/VACIO` (atómico) |
| `ventas.Venta` | `cliente`, `repartidor`, `pedido` (opc.), `fecha_hora`, `total`, `total_pagado`, `saldo_pendiente`, `estado` (`PAGADA`/`PARCIAL`/`FIADA`/`ANULADA`), `fecha_compromiso_pago`, `observaciones`, `es_saldo_inicial`, datos de anulación, `client_uuid` único |
| `ventas.DetalleVenta` | `venta`, `producto`, `cantidad`, `precio_unitario` histórico, `vacios_recibidos`, `subtotal` calculado |
| `ventas.Pago` | `venta`, `monto`, `metodo` (`EFECTIVO`/`YAPE`/`FISE`), `fecha_hora`, `numero_operacion`, `estado_conciliacion`, `registrado_por`, `fecha_conciliacion`, `conciliado_por`, `observacion`, `client_uuid` único (idempotencia del cobro) |
| `reparto.Zona` | `nombre`, `direccion_referencia`, `activo` |
| `reparto.Pedido` / `PedidoDetalle` | `cliente` (opcional), `zona` (opc.), `direccion`, `referencia`, `repartidor` (opc.), `fecha`, `estado`, `motivo_no_entrega`, `venta`, `total` calculado; detalles con `producto`, `cantidad`, `precio_unitario` |
| `reparto.CierreCaja` | `repartidor`, `fecha`, totales de efectivo/Yape/FISE pendiente/fiado, `efectivo_entregado`, `diferencia`, `estado` (`PENDIENTE`/`CONCILIADO`), `conciliado_por`, `fecha_conciliacion` |

**Aún no implementado (🔴):** auditoría de operaciones críticas (anulaciones, ajustes y condonaciones) y condonación de deudas (B-04 ⚠️). La bitácora de usuarios, roles y credenciales ya existe (B-10 parcial). Los reportes son de solo lectura en el frontend; no crean modelos ni endpoints nuevos.

**Datos actuales de desarrollo (PostgreSQL):** maestros cargados por `seed_inventario` y datos ficticios de operación cargados por `seed_demo` (pedidos, ventas, pagos FISE, préstamos y un cierre del día). `seed_demo` es idempotente por día y solo debe usarse en desarrollo.

### 10.2 Modelo para F6/F7 (🟢 implementado)

Construido **sobre lo que ya existía**, sin rehacerlo. La tabla se conserva como contrato de campos:

| Tabla | Campos contratados |
|---|---|
| **Venta** | `cliente` FK, `repartidor` FK→User, `pedido` FK (opc.), `fecha_hora`, `total`, `saldo_pendiente` (calculado en servicio), `estado` (`PAGADA`/`PARCIAL`/`FIADA`/`ANULADA`), `fecha_compromiso_pago` (opc.; sin fecha → alerta a 7 días), `observaciones`, `es_saldo_inicial` (bool), `anulada_por`/`fecha_anulacion`/`motivo_anulacion`, `client_uuid` (único; idempotencia ante doble envío) |
| **DetalleVenta** | `venta` FK, `producto` FK, `cantidad`, `precio_unitario` (histórico), `vacios_recibidos` (intercambio) |
| **Pago** | `venta` FK, `monto`, `metodo` (`EFECTIVO`/`YAPE`/`FISE`), `fecha_hora`, `numero_operacion` (opc.), `estado_conciliacion` (`NO_APLICA`/`PENDIENTE`/`CONCILIADO`), `registrado_por` FK→User, `fecha_conciliacion`, `conciliado_por`, `observacion`, `client_uuid` (único; idempotencia del cobro ante doble toque) |
| **Prestamo** (ajuste) | + `venta_origen` FK (opc.), `es_saldo_inicial`, `cantidad_devuelta` (o restringir a 1 por registro) |
| **MovimientoInventario** (ajuste) | + `venta` FK (opc.), `prestamo` FK (opc.), `proveedor`, `documento_ref`, tipos `VENTA`, `RECEPCION_VACIO`, `SALIDA_PLANTA`, `CARGA_INICIAL` (ver B-02) |
| **Zona**, **Pedido**, **PedidoDetalle**, **CierreCaja** | ver B-03 |

**Reglas de implementación:**
- `Pago.monto` ≤ `saldo_pendiente` (RN-13). `Venta.total/saldo/estado` se recalculan en servicio dentro de `transaction.atomic`.
- Una venta con entrega crea `MovimientoInventario(VENTA, LLENO, −n)`; si hay vacío recibido, `RECEPCION_VACIO, VACIO, +n`.
- **RN-17:** un `Prestamo` con `venta_origen` **no genera** movimiento `PRESTAMO` (los llenos ya bajaron por la venta). Implementado en `Prestamo.save()`: solo el préstamo manual descuenta llenos y suma a prestados.
- Anular: movimientos compensatorios, no se borra nada; el dinero cobrado se conserva hasta definir política (pregunta 6). La condonación de saldo sigue pendiente (B-04 ⚠️).

---

## 11. Estado actual del código 

### 11.1 Pantallas (13) — rutas protegidas por sesión salvo `/login`

| Ruta | Archivo | Roles | Estado |
|---|---|---|---|
| `/dashboard` | `Dashboard.jsx` | ADMIN | 🟢 alertas de préstamos/fiados vencidos, pedidos no entregados, stock bajo (RN-21), conciliaciones y gráficos interactivos de cobranza/pedidos/stock; deriva los datos ya cargados por `App.jsx` |
| `/login` | `Login.jsx` | público | 🟢 API; sin credenciales de prueba en pantalla |
| `/clientes` | `Clientes.jsx` | ADMIN, ALMACEN | 🟢 API: búsqueda (debounce), alta, edición, activar/desactivar |
| `/productos` | `Productos.jsx` | ADMIN, ALMACEN | 🟢 API: alta/edición, cambio de precio con historial, actualización masiva (RNF-09), stock calculado |
| `/carga-inicial` | `CargaInicial.jsx` | ADMIN | 🟢 API: stock, préstamos vigentes y deudas iniciales; consulta `GET .../carga-inicial/` al entrar y guard de marca única |
| `/ruta` | `RouteToday.jsx` | ADMIN, REPARTIDOR | 🟢 pedidos asignados del día, entrega con/sin vacío, pago mixto, no entrega con motivo y cierre; el dueño solo concilia |
| `/pedidos` | `Pedidos.jsx` | ADMIN, SECRETARIA | 🟢 alta de pedidos con cliente rápido, zona o dirección libre y asignación de repartidor |
| `/prestamos` | `Inventario/RegistrarPrestamo.jsx` | ADMIN, REPARTIDOR | 🟢 API: alta manual con cliente, producto, repartidor y fecha compromiso opcional |
| `/prestamos/gestion` | `Inventario/GestionPrestamos.jsx` | ADMIN, REPARTIDOR | 🟢 API: filtros, vencimientos y devolución con producto de otra marca del mismo tamaño (RN-16) |
| `/inventario` | `Inventario/PanelInventario.jsx` | ADMIN, ALMACEN, CHOFER | 🟢 API: stock calculado, movimientos, ajustes e histórico de precios; chofer sin edición de precios |
| `/fise` | `FiseInbox.jsx` | ADMIN | 🟢 API: bandeja de vales pendientes/conciliados y conciliación por el dueño |
| `/reportes` | `Reportes.jsx` | ADMIN | 🟢 nueve reportes con filtros y exportación PDF/Excel en el navegador, calculados desde los datos ya cargados |
| `/usuarios` | `Usuarios.jsx` | ADMIN | 🟢 API: alta/edición de usuarios, rol, activar/desactivar, restablecimiento de credenciales con contraseña temporal de un solo uso, matriz de permisos y bitácora con filtros; el usuario afectado cambia su contraseña al ingresar |

**Acceso y redirección por rol:** `HOME_BY_ROLE` (en `src/lib/roles.js`) deriva ADMIN → `/dashboard`, REPARTIDOR → `/ruta`, ALMACEN/CHOFER → `/inventario` y SECRETARIA → `/pedidos`, tanto al entrar a `/` como al intentar una ruta no autorizada. `/ruta`, `/pedidos` y el resto usan `ProtectedRoute` con listas explícitas de roles. `App.jsx` carga y normaliza todas las entidades desde la API; **ninguna pantalla importa `src/data/mock.js`**, que se conserva solo como referencia histórica. Matiz: `/ruta` la ve el dueño, pero el botón de registrar cierre solo aparece para `REPARTIDOR` (RN-20).

### 11.2 API disponible

| Prefijo | Endpoints |
|---|---|
| `/health` | `GET` (público) |
| `/api/auth/` | `POST login/`, `POST refresh/`, `POST logout/`, `GET me/`, `POST cambiar-password/`, `GET repartidores/`, `GET/POST usuarios/`, `PATCH usuarios/{pk}/`, `POST usuarios/{pk}/activar|desactivar|restablecer-password/`, `GET permisos/`, `GET auditoria/` (solo `ADMIN`) |
| `/api/clientes/` | CRUD; filtros `q`, `activo` |
| `/api/productos/` | `catalogo/` (CRUD, filtros `marca`/`tipo`/`activo`), `catalogo/{pk}/actualizar-precio/`, `catalogo/actualizar-precios/` (masivo), `precios-historicos/` (solo lectura) |
| `/api/inventario/` | `GET stock/`, `GET/POST carga-inicial/` (`items`, `prestamos`, `deudas`), `GET/POST movimientos/`, `GET/POST prestamos/`, `POST prestamos/{pk}/devolver/` |
| `/api/ventas/` | `GET ventas/` (filtros `estado`, `cliente`), `POST ventas/{pk}/anular/` (solo dueño), `GET pagos/` (por defecto solo FISE), `POST pagos/{pk}/conciliar/` (solo dueño) |
| `/api/reparto/` | `GET/POST zonas/`, `GET/POST pedidos/` (filtros `estado`, `fecha`), `POST pedidos/{pk}/asignar|entregar|no-entregar|reabrir/`, `GET/POST cierres/`, `POST cierres/{pk}/conciliar/` |

Permisos actuales (matriz completa en README): `me`, `stock`, `precios-historicos` → cualquier autenticado; lectura de movimientos/préstamos/ventas/pagos → cualquier autenticado, con aislamiento de repartidor a lo suyo; crear movimientos → `ADMIN`/`ALMACEN`/`CHOFER` (RN-11); crear préstamos y entregar pedidos → `ADMIN`/`REPARTIDOR`; `devolver` → `ADMIN`/`REPARTIDOR`/`ALMACEN`/`CHOFER` (chofer confirmado por RN-11); registrar pedidos → `ADMIN`/`SECRETARIA`/`REPARTIDOR`; asignar → `ADMIN`/`SECRETARIA`; conciliar FISE y cierres → solo `ADMIN`; registrar cierre → solo `REPARTIDOR` (RN-20); administrar usuarios, roles, credenciales, matriz de permisos y bitácora → solo `ADMIN`; cambiar la contraseña propia → cualquier autenticado. No se permite `DELETE` de usuarios: se desactivan. Altas/ediciones de clientes y productos → `ADMIN`/`ALMACEN`; carga inicial → `ADMIN`. Sin PUT/PATCH/DELETE en movimientos ni préstamos. Paginación de 20 (el frontend usa `rows()` en `src/api/client.js`); usuarios y auditoría paginan de 50 en 50 con `page_size` hasta 200.

### 11.3 Riesgos y deuda técnica (estado actual)

1. ~~**Doble carga inicial.**~~ 🟢 **Corregido:** motivo único en `apps/inventario/carga_inicial.py` compartido por API y `seed_inventario`, con motivos legacy en el guard; `GET .../carga-inicial/` consultado al entrar a la pantalla. El guard se revalúa dentro de `transaction.atomic` y ahora incluye stock, préstamos y **deudas** (B-07).
2. ~~**Stock mutable por API.**~~ 🟢 **Corregido:** `movimientos` y `prestamos` son solo crear/leer (+ `devolver`); el router ya no expone `PUT/PATCH/DELETE`. Correcciones por `AJUSTE` con motivo. La entrega usa servicios atómicos con movimientos `VENTA`/`RECEPCION_VACIO`.
3. ~~**Permisos incompletos.**~~ 🟢 **Corregido:** permisos por rol en API y frontend, incluidos `SECRETARIA` (pedidos) y `CHOFER` (movimientos); el repartidor solo ve lo suyo. `/ruta` exige ADMIN/REPARTIDOR y `/` deriva según `HOME_BY_ROLE`.
4. Borrar un `Producto` con movimientos/préstamos (`PROTECT`) devuelve 500 → capturar y responder 409 / desactivar.
5. `AJUSTE` negativo: código muerto (`cantidad` positiva). Resolver con `cantidad` con signo o campo `sentido` (B-02).
6. ~~Login muestra contraseñas de prueba.~~ 🟢 **Corregido:** se quitaron del formulario de login.
7. ~~`DEBUG=True`, `ALLOWED_HOSTS=['*']`, `SECRET_KEY` por defecto~~ 🟢 **Corregido:** `DEBUG`/`ALLOWED_HOSTS`/`DJANGO_SECRET_KEY` se leen de `.env` (clave efímera solo en desarrollo; obligatoria con `DEBUG=false`). `AUTH_COOKIE_SECURE` ya dependía del entorno y en producción debe ser `true`.
8. 🟡 Suite automatizada parcial: `apps/ventas/tests.py` cubre cobros, cierres, anulaciones y FISE; `apps/usuarios/tests.py` cubre alta/edición de usuarios, roles, credenciales, matriz y bitácora (45 pruebas, 1 omitida por motor). Faltan pruebas de frontend, lint y CI. Verificación actual: `npm run build`, `manage.py check`, `makemigrations --check --dry-run` y `manage.py test`, más smoke manual de endpoints. Los cambios de esta integración siguen **sin commit en Git**.
9. ~~README desactualizado.~~ 🟢 **Corregido:** incluye roles, endpoints, deudas, cierres y `seed_demo`.
10. Pendiente: pagos posteriores a la entrega (RF-VEN-03), estado de cuenta (RF-VEN-07), préstamos a recuperar en la ruta (RF-REP-08), auditoría FISE, condonación (B-04 ⚠️) y despliegue productivo (D-01). F8 quedó cubierta con reportes calculados en el frontend.
11. **Restablecimiento de credenciales:** no hay correo saliente; el `ADMIN` genera una contraseña temporal y la muestra una sola vez. El cambio obligatorio se aplica en el frontend y el backend expone `debe_cambiar_password`, pero la API aún no bloquea el resto de endpoints mientras el flag siga activo. Las sesiones renovables del usuario se invalidan al desactivar la cuenta o restablecer la contraseña.

### 11.4 Cobertura de reglas

| Regla | Estado | Dónde |
|---|---|---|
| RN-01 | 🟢 | `Producto`, `MovimientoInventario`, `PanelInventario.jsx` (stock por estado, marca y tamaño) |
| RN-02 | 🟢 | `actualizar_precio()`, `PrecioHistorico`, `Productos.jsx` |
| RN-03 | 🟢 | `Prestamo`, `RegistrarPrestamo.jsx`, `GestionPrestamos.jsx` |
| RN-04/05/06/07 | 🟢 en la entrega | `registrar_entrega()`, `Pago`, `DeliveryModal.jsx`, `FiseInbox.jsx`, `RouteToday.jsx`. Falta pago posterior y estado de cuenta |
| RN-08 | 🟢 respetada | sin módulo de facturación |
| RN-09 | 🟢 | `CargaInicialAPIView` con `items`, `prestamos` y `deudas`; `CargaInicial.jsx` |
| RN-10 | 🟢 | `Pedido` con zona o dirección libre; `Pedidos.jsx`, `RouteToday.jsx` |
| RN-11 | 🟢 | `MovimientoInventario`, `MovementModal.jsx`, permisos de `ALMACEN`/`CHOFER` |
| RN-12/RN-15 | 🟢 | `Cliente.tipo CASUAL`, cliente rápido en `Pedidos.jsx` y documento opcional |
| RN-13 | 🟢 en la entrega | `registrar_entrega()` rechaza cobro mayor al total |
| RN-16 | 🟢 | `Prestamo.registrar_devolucion(producto_devuelto=...)` valida mismo tamaño |
| RN-17 | 🟢 | `Prestamo.save()` no crea movimiento cuando tiene `venta_origen` |
| RN-18 | 🟢 | `PrestamoSerializer`, alta manual con 3/7/15 días o fecha libre |
| RN-19 | 🟢 | `Venta.recalcular()` en `registrar_entrega()`; movimientos `VENTA`/`RECEPCION_VACIO` |
| RN-20 | 🟢 | `generar_cierre()` deja cierre `PENDIENTE`; solo `REPARTIDOR` lo registra y solo `ADMIN` lo concilia |

### 11.5 Brechas de documentación F2/F3 (resumen)
- F2 v1.0 es un delta: reutiliza números de v0.1 (consolidado en §4 y §8). HU-05 y HU-12 se actualizaron (fecha opcional + 7 días). **16 de 33 HU sin definir** (HU-02, 03, 08, 09, 10, 13, 16, 17, 18, 19, 20, 21, 24, 26, 30, 31): derivarlas de los RF, no inventarlas.
- Falta un RF de **maestro de clientes** (ya implementado en código) y de **administración de usuarios** (implementado en `/usuarios` como módulo propio; falta formalizar el RF y retirar la dependencia del Django admin para esta tarea).
- ~~No está claro quién registra los pedidos.~~ 🟢 Resuelto en Q4: dueño, secretaría y repartidor; se delega principalmente en secretaría (`/pedidos`).
- D-01 de despliegue (§9): desarrollo local con PostgreSQL y nube para producción; aún sin configurar.

---

## 12. Ajustes propuestos al modelo — F3 v1.1 (estado)

| ID | Ajuste | Estado |
|---|---|---|
| B-01 | `Producto.tamano` | 🟢 **hecho** (`tamano`) |
| B-02 | `MovimientoInventario`: `estado_balon` | 🟢 hecho. FKs `venta`/`prestamo`, `documento_ref` y tipos `VENTA`/`RECEPCION_VACIO`/`SALIDA_PLANTA`/`CARGA_INICIAL` implementados. 🔴 faltan `proveedor` y cantidad con signo/sentido para `AJUSTE` |
| B-03 | App `reparto`: `Zona`, `Pedido`, `PedidoDetalle`, `CierreCaja` | 🟢 hecho (F7) |
| B-04 | `Venta.estado += ANULADA` + datos de anulación (+ condonación ⚠️) | 🟢 anulación implementada; ⚠️ **sin condonación de deudas** (confirmado) |
| B-05 | `Pago.registrado_por`, `fecha_conciliacion`, `conciliado_por` | 🟢 hecho |
| B-06 | `Cliente.documento` opcional (RN-15), exigir nombre + teléfono | 🟢 hecho; además `Cliente.tipo` (`IDENTIFICADO`/`CASUAL`) |
| B-07 | Saldos iniciales: `Venta.es_saldo_inicial`, `Prestamo.es_saldo_inicial`; la carga inicial debe incluir **deudas** | 🟢 hecho: deudas como ventas fiadas de saldo inicial |
| B-08 | `Prestamo`: `venta_origen`, devolución parcial; "vencido" calculado | 🟢 hecho excepto devolución parcial |
| B-09 | Rol `CHOFER` | 🟢 hecho (migración `usuarios/0003_alter_user_rol.py`); permisos de RN-11 aplicados a movimientos |
| B-10 | Auditoría (`RegistroAuditoria` o `django-simple-history`) | 🟢 parcial: `RegistroAuditoria` cubre usuarios, roles y credenciales. 🔴 faltan anulaciones, ajustes y condonaciones |
| B-11 | Una sola fuente de precio (`precio_actual` derivado/sincronizado con `PrecioHistorico`) | 🟢 `actualizar_precio()` atómico lo cumple |
| B-12 | Campos derivados de `Venta` en capa de servicio con `atomic` | 🟢 `registrar_entrega()` y `generar_cierre()` en `apps/ventas/services.py` |
| B-13 | **Nuevo:** `Prestamo` con `venta_origen` no genera movimiento `PRESTAMO` (RN-17) | 🟢 hecho y verificado |
| B-14 | **Nuevo:** `Venta.client_uuid` y `Pago.client_uuid` únicos para idempotencia (doble toque con datos móviles); un reintento devuelve el registro existente | 🟢 hecho en `registrar_entrega()` y `registrar_pago()` |

Tipos de `MovimientoInventario` implementados (B-02): `INGRESO` (llenos/vacíos +), `VENTA` (llenos −), `RECEPCION_VACIO` (vacíos +), `SALIDA_PLANTA` (vacíos −), `PRESTAMO` (llenos −, solo préstamo manual), `DEVOLUCION` (vacíos +), `AJUSTE` (hoy solo positivo, con estado y motivo obligatorios), `CARGA_INICIAL`. *Prestados* = suma de préstamos activos (no es estado de stock).

---

## 13. Diseño visual y guía de interfaz (F4)

### Restricciones de diseño
- Mobile-first para repartidor (una mano, botones grandes, alto contraste); **máximo 3 toques por pedido** (HU-22). Desktop-first para dueño/almacén.
- Vocabulario del negocio: balón, lleno, vacío, prestado, fiado, vale FISE, Yape, mg/pg/sg (⚠️ significado por confirmar), sin comprobantes.
- Estados con color/etiqueta consistentes: venta (pagada/parcial/fiada/vencida), balón (lleno/vacío/prestado), vale (pendiente/conciliado).
- Pago mayor al saldo → mostrar saldo real. Anular/ajustar → motivo obligatorio. El stock nunca se edita a mano.
- Sin conexión: avisar y no perder lo guardado (RNF-04). Sin offline completo en v1.
- Venta sin vacío → una pantalla crea venta **y** préstamo como dos registros (RN-04, RN-17).

### Pantallas conectadas y pendientes
- **Conectadas a la API:** Dashboard del dueño, Mi ruta, Pedidos y asignación, Registrar préstamo, Gestión de préstamos, Panel de inventario, Ventas y cobros (incluye estado de cuenta, HU-15), Bandeja FISE, Reportes, Carga inicial, Administración de usuarios y roles y Cierre de caja (`/cierres-caja`). El dashboard reúne alertas de préstamos/fiados vencidos, pedidos no entregados y stock bajo (RN-21) a partir de los datos ya cargados por `App.jsx`, con gráficos interactivos de cobranza, estados de pedido y existencias que enlazan con esos filtros. El dueño concilia efectivo desde `/cierres-caja` y vales desde `/fise`; el repartidor registra el cierre desde `/ruta`.
- **Reportes (`/reportes`):** exclusivo de `ADMIN`. Reutiliza los datos de la sesión para nueve reportes filtrables por fecha, repartidor, zona y agrupación, con descarga PDF/Excel en el navegador.
- **Usuarios (`/usuarios`):** exclusivo de `ADMIN`. Pestañas de usuarios, matriz de permisos por rol y bitácora; reemplaza la gestión manual por Django admin.


---

## 14. Preguntas abiertas

1. ¿Qué significan exactamente **mg / pg / sg**? (Hoy: `tipo_balon`, con `tamano` aparte; los productos semilla son Solgas/Masgas × MG/SG/PG.) **RESPUESTA: AUN ESTA POR CONFIRMAR, POR AHORA NO PONER EN LA INTERFAZ**
2. **Devolución de préstamo:** ¿se acepta lleno u otra marca/tamaño, o solo vacío del mismo producto? (RN-16) **RESPUESTA: Se aceptan vacios, de otra marca y el tamaño debe ser igual al que se empresto**
3. **Mostrador:** ¿hay cliente ocasional o se exige siempre cliente identificado (RN-12)? Afecta los "3 toques". **RESPUESTA: No se exige que el cliente se identifique necesariamente podrian ser casuales o identifcados por la direccion de pedido**
4. ¿Quién registra los **pedidos** (dueño, secretariado, repartidor)? ¿El secretariado usará el sistema? **RESPUESTA: Los puede registrar los 3, pero creo que se le puede delegar a la secretaria exclusivamente ya que ella recepciona llamadas/mensaje de whatsapp junto al dueño**
5. **FISE:** ¿puede un vale ser rechazado? Si pasa, ¿el saldo de la venta se reabre? **RESPUESTA: No puede ser rechazado**
6. **Anulación:** ¿qué pasa con pagos ya recibidos? ¿Existe condonación? **RESPUESTA: Los pagos se reciben una vez que el repartidor deja e instala el balon de gas, por lo que no puede ser anulado luego (En caso de los pagos fiados se manejan como se explica anteriormente)**
7. ¿Se controla el stock cargado en cada unidad de reparto o solo el global? **RESPUESTA: En el global**
8. **Zonas:** ¿catálogo fijo o texto libre? **RESPUESTA: Se podria tener un catalogo con las direcciones de clientes mas frecuentes y apartado de texto libre para direcciones nuevas o no tan frecuentes**
9. ¿Puede el repartidor ver el estado de cuenta del cliente al cobrar? **RESPUESTA: Si lo puede ver**
10. **Despliegue:** nube o laptop local (D-01). **RESPUESTA: Desarrollo de manera, nube para produccion**
11. **Devoluciones y chofer:** ¿debe `CHOFER` poder registrar devoluciones de préstamos? **RESPUESTA: Sí, se mantiene por RN-11 (entradas/salidas de balones).**
12. **B-04:** ¿la anulación de ventas incluye condonación de deudas? **RESPUESTA: No; solo anulación con trazabilidad. La condonación sigue fuera de alcance (⚠️).**

---

## 16. Convenciones de desarrollo

- Lógica de negocio en una **capa de servicios**; stock, ventas y pagos dentro de `transaction.atomic`.
- No borrar registros: desactivar (`activo`) o anular con trazabilidad. Correcciones de stock solo por `AJUSTE` con motivo.
- Operaciones críticas con `usuario` y `fecha_hora` (RNF-08). Dinero en `DecimalField`.
- Precios nunca hardcodeados; las ventas guardan `precio_unitario` histórico.
- Operaciones de escritura desde móvil con **idempotencia** (`client_uuid`) para evitar duplicados por doble toque.
- JWT en cookies `httpOnly` (ya implementado); en producción `AUTH_COOKIE_SECURE=true` y HTTPS.
- `.env` fuera de Git; datos de prueba ficticios; usuarios semilla solo en desarrollo.
- Al conectar una pantalla mock, **eliminar su uso de `src/data/mock.js`** y verificar con `npm run build`.
- Interfaz y errores en español con el vocabulario del negocio.
- **Casos de prueba obligatorios (automatizar):** pago parcial seguido de otro parcial; pago mayor al saldo; préstamo sin devolución y vencimiento a los 7 días; devolución duplicada; vale FISE que no cubre el total; venta fiada + préstamo en una misma operación (sin doble descuento de llenos, RN-17); venta anulada (inventario y saldo); carga inicial una sola vez (incluida tras `seed_inventario`); doble envío de la misma venta.
- Cómo ejecutar: backend `python -m venv .venv` → `pip install -r requirements.txt` → `migrate` → `seed_inventario` → `seed_demo` (opcional, datos ficticios de operación) → `runserver 8000`; frontend `npm install` → copiar `.env.example` → `npm run dev` (usar el mismo host `localhost` o `127.0.0.1` en ambos para la cookie).