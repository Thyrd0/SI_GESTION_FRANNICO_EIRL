from functools import reduce
from operator import or_

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q

from apps.clientes.models import Cliente
from apps.inventario.carga_inicial import filtro_carga_inicial
from apps.inventario.models import MovimientoInventario, Prestamo
from apps.productos.models import PrecioHistorico, Producto
from apps.usuarios.models import User


# Claves que identifican los registros creados por seed_inventario.
DEMO_USERNAMES = ('admin', 'luis.chavez', 'marco.ruiz')

DEMO_DOCUMENTOS = (
    '45678912', '10456789123', '20987654321', '41785236', '73852146',
    '20481236547', '80214753', '47129583', '43968217', '20556677889',
)

DEMO_PRODUCTOS = (
    ('Solgas', 'mg', '10 kg'),
    ('Solgas', 'pg', '45 kg'),
    ('Solgas', 'sg', '10 kg'),
    ('Masgas', 'mg', '10 kg'),
    ('Masgas', 'sg', '10 kg'),
    ('Masgas', 'pg', '45 kg'),
)

# Motivos de los movimientos generados automáticamente por los préstamos.
# La carga inicial se identifica con el mismo filtro único que usa la API.
FILTRO_MOVIMIENTOS_DEMO = (
    Q(motivo__startswith='Préstamo #')
    | Q(motivo__startswith='Devolución de préstamo #')
    | filtro_carga_inicial()
)


class Command(BaseCommand):
    help = 'Elimina solo los datos de demostración, conservando datos reales y el historial de migraciones'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Muestra cuántos registros se eliminarían sin borrar nada',
        )
        parser.add_argument(
            '--noinput',
            '--no-input',
            action='store_false',
            dest='interactive',
            help='No pide confirmación',
        )

    def handle(self, *args, **options):
        clientes = Cliente.objects.filter(documento__in=DEMO_DOCUMENTOS)
        productos = Producto.objects.filter(
            reduce(or_, (Q(marca=m, tipo_balon=t, tamano=s) for m, t, s in DEMO_PRODUCTOS))
        )
        usuarios = User.objects.filter(username__in=DEMO_USERNAMES)

        prestamos = Prestamo.objects.filter(Q(cliente__in=clientes) | Q(producto__in=productos))
        movimientos = MovimientoInventario.objects.filter(
            producto__in=productos,
        ).filter(FILTRO_MOVIMIENTOS_DEMO)
        historicos = PrecioHistorico.objects.filter(producto__in=productos)

        # Movimientos reales sobre productos demo impedirían el borrado por PROTECT.
        movimientos_reales = MovimientoInventario.objects.filter(
            producto__in=productos
        ).exclude(pk__in=movimientos.values('pk'))
        if movimientos_reales.exists():
            raise CommandError(
                f'Hay {movimientos_reales.count()} movimiento(s) que no son de demostración '
                'asociados a productos demo. Revísalos antes de ejecutar este comando.'
            )

        consecuencias = (
            ('préstamos', prestamos),
            ('movimientos de inventario', movimientos),
            ('históricos de precio', historicos),
            ('productos', productos),
            ('clientes', clientes),
            ('usuarios', usuarios),
        )

        self.stdout.write('Registros de demostración encontrados:')
        for nombre, queryset in consecuencias:
            self.stdout.write(f'  {nombre}: {queryset.count()}')

        if options['dry_run']:
            self.stdout.write(self.style.WARNING('Modo --dry-run: no se borró nada.'))
            return

        if not any(queryset.exists() for _, queryset in consecuencias):
            self.stdout.write('No hay datos de demostración para borrar.')
            return

        if options['interactive']:
            confirmacion = input(
                '¿Eliminar los registros de demostración anteriores? '
                "Escribe 'yes' para continuar, o 'no' para cancelar: "
            )
            if confirmacion.strip().lower() != 'yes':
                self.stdout.write('Operación cancelada.')
                return

        with transaction.atomic():
            # Orden FK-safe: hijos primero, padres después.
            prestamos.delete()
            movimientos.delete()
            historicos.delete()
            productos.delete()
            clientes.delete()
            usuarios.delete()

        self.stdout.write(self.style.SUCCESS('Datos de demostración eliminados.'))

        if not usuarios.exists():
            self.stdout.write(
                'Recuerda que seed_inventario vuelve a crear los usuarios de prueba '
                'con las contraseñas documentadas en el README.'
            )
