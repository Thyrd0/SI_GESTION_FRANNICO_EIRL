from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
from apps.usuarios.models import User
from apps.clientes.models import Cliente
from apps.productos.models import Producto, PrecioHistorico
from apps.inventario.carga_inicial import MOTIVO_CARGA_INICIAL
from apps.inventario.models import MovimientoInventario, Prestamo

class Command(BaseCommand):
    help = 'Puebla la base de datos con los productos, clientes, stock inicial y préstamos de FranNico GLP'

    def handle(self, *args, **options):
        self.stdout.write("Poblando datos de FranNico GLP...")

        # 1. Usuarios de prueba
        admin, _ = User.objects.get_or_create(
            username='admin',
            defaults={
                'first_name': 'Administrador',
                'last_name': 'FranNico',
                'rol': User.Rol.ADMIN,
                'is_staff': True,
                'is_superuser': True,
            }
        )
        admin.set_password('admin123')
        admin.save()

        repartidor, _ = User.objects.get_or_create(
            username='luis.chavez',
            defaults={
                'first_name': 'Luis',
                'last_name': 'Chávez',
                'rol': User.Rol.REPARTIDOR,
                'telefono': '949 112 334',
            }
        )
        repartidor.set_password('repartidor123')
        repartidor.save()

        almacenero, _ = User.objects.get_or_create(
            username='marco.ruiz',
            defaults={
                'first_name': 'Marco',
                'last_name': 'Ruiz',
                'rol': User.Rol.ALMACEN,
                'telefono': '944 556 778',
            }
        )
        almacenero.set_password('almacen123')
        almacenero.save()

        # 2. Catálogo de Productos
        catalogo = [
            {'nombre': 'Solgas 10 kg', 'marca': 'Solgas', 'tipo_balon': 'mg', 'tamano': '10 kg', 'precio': Decimal('55.00')},
            {'nombre': 'Solgas 45 kg', 'marca': 'Solgas', 'tipo_balon': 'pg', 'tamano': '45 kg', 'precio': Decimal('210.00')},
            {'nombre': 'Solgas 10 kg', 'marca': 'Solgas', 'tipo_balon': 'sg', 'tamano': '10 kg', 'precio': Decimal('58.00')},
            {'nombre': 'Masgas 10 kg', 'marca': 'Masgas', 'tipo_balon': 'mg', 'tamano': '10 kg', 'precio': Decimal('50.00')},
            {'nombre': 'Masgas 10 kg', 'marca': 'Masgas', 'tipo_balon': 'sg', 'tamano': '10 kg', 'precio': Decimal('52.00')},
            {'nombre': 'Masgas 45 kg', 'marca': 'Masgas', 'tipo_balon': 'pg', 'tamano': '45 kg', 'precio': Decimal('195.00')},
        ]

        productos_map = {}
        for item in catalogo:
            prod, created = Producto.objects.get_or_create(
                marca=item['marca'],
                tipo_balon=item['tipo_balon'],
                tamano=item['tamano'],
                defaults={
                    'nombre': item['nombre'],
                    'precio_actual': item['precio'],
                    'activo': True,
                }
            )
            key = f"{item['marca'].lower()}-{item['tipo_balon']}-{item['tamano'].replace(' ', '')}"
            productos_map[key] = prod
            
            # Registrar precio histórico inicial si fue creado
            if created:
                PrecioHistorico.objects.create(
                    producto=prod,
                    precio=item['precio'],
                    fecha_inicio=timezone.now().date() - timedelta(days=60),
                )

        # 3. Clientes
        clientes_data = [
            {'nombre': 'Rosa Gutiérrez', 'documento': '45678912', 'telefono': '948 221 004', 'direccion_referencia': 'Av. 28 de Julio 412'},
            {'nombre': 'Bodega Doña Mary', 'documento': '10456789123', 'telefono': '951 330 882', 'direccion_referencia': 'Jr. Bolívar 245'},
            {'nombre': 'Pollería El Buen Sabor', 'documento': '20987654321', 'telefono': '962 771 200', 'direccion_referencia': 'Av. 28 de Julio 412'},
            {'nombre': 'Carlos Tejada', 'documento': '41785236', 'telefono': '935 440 118', 'direccion_referencia': 'Mz. F lote 8, San Isidro'},
            {'nombre': 'Lucía Ramos', 'documento': '73852146', 'telefono': '919 208 774', 'direccion_referencia': 'Jr. Tarapacá 210'},
            {'nombre': 'Restaurante La Casona', 'documento': '20481236547', 'telefono': '944 612 903', 'direccion_referencia': 'Calle Unión 145'},
            {'nombre': 'Miguel Sánchez', 'documento': '80214753', 'telefono': '957 604 221', 'direccion_referencia': 'Av. María Parado de Bellido 620'},
            {'nombre': 'Elena Díaz', 'documento': '47129583', 'telefono': '926 815 440', 'direccion_referencia': 'Prolongación Grau 380'},
            {'nombre': 'Juanita Flores', 'documento': '43968217', 'telefono': '931 057 812', 'direccion_referencia': 'Calle Tumbes 118'},
            {'nombre': 'Comedor Central', 'documento': '20556677889', 'telefono': '958 112 340', 'direccion_referencia': 'Jr. Junín 306'},
        ]

        clientes_map = {}
        for cdata in clientes_data:
            c, _ = Cliente.objects.get_or_create(documento=cdata['documento'], defaults=cdata)
            clientes_map[c.nombre] = c

        # 4. Carga inicial de Stock vía Movimientos de Inventario (RN-09)
        # Respetando que el stock se calcula dinámicamente:
        # { productoId: 'solgas-mg-10', llenos: 50, vacios: 31 } -> 8 prestados descuentan a 42 llenos
        stock_seeds = [
            ('solgas-mg-10kg', 50, 31),
            ('solgas-pg-45kg', 14, 9),
            ('solgas-sg-10kg', 21, 12),
            ('masgas-mg-10kg', 27, 19),
            ('masgas-sg-10kg', 16, 7),
            ('masgas-pg-45kg', 16, 6),
        ]

        if not MovimientoInventario.objects.exists():
            for key, llenos, vacios in stock_seeds:
                prod = productos_map.get(key)
                if prod:
                    # Ingreso inicial de llenos
                    MovimientoInventario.objects.create(
                        producto=prod,
                        tipo_movimiento=MovimientoInventario.TipoMovimiento.INGRESO,
                        estado_balon=MovimientoInventario.EstadoBalon.LLENO,
                        cantidad=llenos,
                        usuario=almacenero,
                        motivo=f'{MOTIVO_CARGA_INICIAL} - llenos'
                    )
                    # Ingreso inicial de vacíos
                    MovimientoInventario.objects.create(
                        producto=prod,
                        tipo_movimiento=MovimientoInventario.TipoMovimiento.INGRESO,
                        estado_balon=MovimientoInventario.EstadoBalon.VACIO,
                        cantidad=vacios,
                        usuario=almacenero,
                        motivo=f'{MOTIVO_CARGA_INICIAL} - vacíos'
                    )

        # 5. Préstamos activos (al guardarse se crea automáticamente el Movimiento de descuento de llenos)
        hoy = timezone.now().date()
        prestamos_data = [
            {
                'cliente': clientes_map['Carlos Tejada'],
                'producto': productos_map['solgas-mg-10kg'],
                'cantidad': 1,
                'fecha_prestamo': timezone.now() - timedelta(days=7),
                'fecha_compromiso_devolucion': hoy - timedelta(days=3), # Vencido hace 3 días
            },
            {
                'cliente': clientes_map['Lucía Ramos'],
                'producto': productos_map['masgas-mg-10kg'],
                'cantidad': 1,
                'fecha_prestamo': timezone.now() - timedelta(days=1),
                'fecha_compromiso_devolucion': hoy + timedelta(days=6), # En plazo
            },
            {
                'cliente': clientes_map['Restaurante La Casona'],
                'producto': productos_map['solgas-pg-45kg'],
                'cantidad': 1,
                'fecha_prestamo': timezone.now() - timedelta(days=4),
                'fecha_compromiso_devolucion': hoy + timedelta(days=3), # En plazo
            },
            {
                'cliente': clientes_map['Juanita Flores'],
                'producto': productos_map['masgas-sg-10kg'],
                'cantidad': 2,
                'fecha_prestamo': timezone.now() - timedelta(days=2),
                'fecha_compromiso_devolucion': hoy + timedelta(days=12), # En plazo
            },
        ]

        if not Prestamo.objects.exists():
            for pdata in prestamos_data:
                Prestamo.objects.create(
                    cliente=pdata['cliente'],
                    producto=pdata['producto'],
                    cantidad=pdata['cantidad'],
                    repartidor=repartidor,
                    fecha_prestamo=pdata['fecha_prestamo'],
                    fecha_compromiso_devolucion=pdata['fecha_compromiso_devolucion'],
                    estado=Prestamo.EstadoPrestamo.ACTIVO,
                )

        self.stdout.write(self.style.SUCCESS("Datos iniciales de inventario y préstamos cargados exitosamente."))
