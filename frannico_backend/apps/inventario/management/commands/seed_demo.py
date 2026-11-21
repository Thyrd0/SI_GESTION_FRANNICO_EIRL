"""Datos ficticios de demostración para ruta, ventas, pagos FISE y cierre de caja.

Solo para desarrollo. Se puede ejecutar varias veces: los pedidos y ventas
generados llevan referencias/UUID estables y no se duplican.
"""

from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.clientes.models import Cliente
from apps.productos.models import Producto
from apps.reparto.models import Pedido, PedidoDetalle, Zona
from apps.usuarios.models import User
from apps.ventas.services import generar_cierre, registrar_entrega


ZONAS = [
    ('Centro', 'Av. 28 de Julio y Jr. Bolívar'),
    ('San Isidro', 'Mz. F lote 8, San Isidro'),
    ('Tarapacá', 'Jr. Tarapacá y mercado central'),
]

CLIENTES = [
    ('DEMO-001', 'Rosa Gutiérrez', '948 221 004', 'Av. 28 de Julio 412'),
    ('DEMO-002', 'Bodega Doña Mary', '951 330 882', 'Jr. Bolívar 245'),
    ('DEMO-003', 'Pollería El Buen Sabor', '962 771 200', 'Av. 28 de Julio 418'),
    ('DEMO-004', 'Carlos Tejada', '935 440 118', 'Mz. F lote 8, San Isidro'),
    ('DEMO-005', 'Lucía Ramos', '919 208 774', 'Jr. Tarapacá 210'),
]


class Command(BaseCommand):
    help = 'Carga datos ficticios de ruta, ventas, vales FISE y cierre de caja (desarrollo).'

    def handle(self, *args, **options):
        hoy = timezone.localdate()
        admin = User.objects.get(username='admin')
        repartidor = User.objects.get(username='luis.chavez')

        secretaria, _ = User.objects.get_or_create(
            username='secretaria.demo',
            defaults={
                'first_name': 'María',
                'last_name': 'Soto',
                'rol': User.Rol.SECRETARIADO,
                'telefono': '900 000 003',
            },
        )
        secretaria.set_password('secretaria123')
        secretaria.save()

        chofer, _ = User.objects.get_or_create(
            username='chofer.demo',
            defaults={
                'first_name': 'Pedro',
                'last_name': 'López',
                'rol': User.Rol.CHOFER,
                'telefono': '900 000 004',
            },
        )
        chofer.set_password('chofer123')
        chofer.save()

        zonas = {}
        for nombre, direccion in ZONAS:
            zona, _ = Zona.objects.get_or_create(
                nombre=nombre, defaults={'direccion_referencia': direccion}
            )
            zonas[nombre] = zona

        clientes = {}
        for documento, nombre, telefono, direccion in CLIENTES:
            cliente, _ = Cliente.objects.get_or_create(
                documento=documento,
                defaults={
                    'nombre': nombre,
                    'tipo': Cliente.TipoCliente.IDENTIFICADO,
                    'telefono': telefono,
                    'direccion_referencia': direccion,
                },
            )
            clientes[documento] = cliente

        casual, _ = Cliente.objects.get_or_create(
            nombre='Cliente ocasional',
            tipo=Cliente.TipoCliente.CASUAL,
            direccion_referencia='Prolongación Grau 380 (sin número)',
            defaults={'telefono': None, 'documento': None},
        )

        productos = list(Producto.objects.filter(activo=True).order_by('id')[:4])
        if len(productos) < 4:
            self.stdout.write(self.style.WARNING('Se necesitan al menos 4 productos activos para el demo.'))
            return

        # (referencia, cliente, zona, dirección, producto, cantidad, resolución, pago)
        planes = [
            ('DEMO-RUTA-1', clientes['DEMO-001'], 'Centro', 'Av. 28 de Julio 412', productos[0], 1, 'entregado', {'efectivo': productos[0].precio_actual}),
            ('DEMO-RUTA-2', clientes['DEMO-002'], 'Centro', 'Jr. Bolívar 245', productos[1], 2, 'entregado', {'efectivo': Decimal('40.00'), 'yape': Decimal('40.00'), 'vales': 1}),
            ('DEMO-RUTA-3', clientes['DEMO-003'], 'Centro', 'Av. 28 de Julio 418', productos[0], 3, 'entregado', {'efectivo': Decimal('0.00'), 'yape': Decimal('0.00'), 'vales': 0}),
            ('DEMO-RUTA-4', casual, 'Tarapacá', 'Prolongación Grau 380 (sin número)', productos[2], 1, 'pendiente', None),
            ('DEMO-RUTA-5', clientes['DEMO-004'], 'San Isidro', 'Mz. F lote 8, San Isidro', productos[3], 1, 'no-entregado', None),
            ('DEMO-RUTA-6', clientes['DEMO-005'], 'Tarapacá', 'Jr. Tarapacá 210', productos[0], 1, 'pendiente', None),
        ]

        for index, (referencia, cliente, zona, direccion, producto, cantidad, resolucion, pago) in enumerate(planes, start=1):
            pedido = Pedido.objects.filter(referencia=referencia, fecha__date=hoy).first()
            if not pedido:
                pedido = Pedido.objects.create(
                    cliente=cliente,
                    zona=zonas[zona],
                    direccion=direccion,
                    referencia=referencia,
                    repartidor=repartidor,
                    registrado_por=secretaria,
                    fecha=timezone.now(),
                )
                PedidoDetalle.objects.create(
                    pedido=pedido,
                    producto=producto,
                    cantidad=cantidad,
                    precio_unitario=producto.precio_actual,
                )

            if resolucion == 'entregado' and not pedido.venta_id:
                registrar_entrega(
                    pedido_id=pedido.id,
                    usuario=repartidor,
                    vacio=index != 3,  # el tercer pedido deja préstamo heredado (RN-17)
                    efectivo=pago.get('efectivo', Decimal('0.00')),
                    yape=pago.get('yape', Decimal('0.00')),
                    vales=pago.get('vales', 0),
                    observacion=f'Entrega de demostración {referencia}',
                    client_uuid=f'demo-entrega-{hoy.isoformat()}-{referencia}',
                )
            elif resolucion == 'no-entregado' and pedido.estado == Pedido.Estado.PENDIENTE:
                pedido.estado = Pedido.Estado.NO_ENTREGADO
                pedido.motivo_no_entrega = 'Cliente ausente'
                pedido.save(update_fields=['estado', 'motivo_no_entrega'])

        cierre = generar_cierre(
            repartidor,
            hoy,
            efectivo_entregado=None,
            observacion='Cierre de demostración; el dueño debe conciliarlo.',
        )

        self.stdout.write(self.style.SUCCESS(
            f'Demo listo: {len(planes)} pedidos, cierre #{cierre.id}, '
            f'{secretaria.username}/{chofer.username} creados.'
        ))
