# Diagrama ER

Entidades de negocio implementadas; se omiten las tablas internas de autenticación y permisos de Django.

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
