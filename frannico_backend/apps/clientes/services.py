"""Servicios de clientes (RN-12/RN-15, respuesta Q3)."""

from .models import Cliente

NOMBRE_CASUAL = 'Cliente ocasional'


def obtener_o_crear_casual(direccion, nombre=NOMBRE_CASUAL):
    """Devuelve el cliente casual de una dirección, creándolo si no existe.

    El contexto de negocio identifica al cliente casual por su dirección.
    Reutilizarlo evita que la deuda (y los préstamos) de una misma casa queden
    repartidos entre varios registros de cliente.
    """
    direccion = ' '.join((direccion or '').split())
    if not direccion:
        raise ValueError('El cliente casual se identifica por su dirección.')

    cliente = Cliente.objects.filter(
        tipo=Cliente.TipoCliente.CASUAL,
        direccion_referencia__iexact=direccion,
    ).order_by('id').first()
    if cliente is not None:
        return cliente, False

    return Cliente.objects.get_or_create(
        tipo=Cliente.TipoCliente.CASUAL,
        direccion_referencia=direccion,
        defaults={'nombre': nombre, 'documento': None, 'activo': True},
    )
