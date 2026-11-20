"""Marca única de la carga inicial (RN-09).

Antes el endpoint buscaba ``motivo='Carga inicial RN-09'`` mientras que
``seed_inventario`` escribía otros motivos, así que la API permitía repetir la
carga y duplicar el stock. Todas las escrituras y la consulta usan este módulo.
"""

from django.db.models import Q

# Motivo canónico: se escribe como "<MOTIVO> - llenos" / "<MOTIVO> - vacíos".
MOTIVO_CARGA_INICIAL = 'Carga inicial RN-09'

# Motivos de versiones anteriores del seed. Se conservan para que una base ya
# poblada no acepte una segunda carga después de actualizar el sistema.
MOTIVOS_LEGADOS = (
    'Carga de stock inicial de balones llenos (RN-09)',
    'Carga de stock inicial de envases vacíos (RN-09)',
)


def filtro_carga_inicial():
    """Devuelve un ``Q`` con todos los motivos que identifican la carga inicial."""
    filtro = Q(motivo__startswith=MOTIVO_CARGA_INICIAL)
    for motivo in MOTIVOS_LEGADOS:
        filtro |= Q(motivo__startswith=motivo)
    return filtro


def carga_inicial_registrada():
    """True si ya existe cualquier movimiento de la carga inicial."""
    from django.apps import apps

    from .models import MovimientoInventario

    if MovimientoInventario.objects.filter(filtro_carga_inicial()).exists():
        return True
    # Una carga con solo deudas no generaría movimientos; la deuda inicial
    # también es marca de carga única (B-07).
    Venta = apps.get_model('ventas', 'Venta')
    return Venta.objects.filter(es_saldo_inicial=True).exists()
