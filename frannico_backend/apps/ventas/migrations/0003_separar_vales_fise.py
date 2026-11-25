from decimal import Decimal

from django.db import migrations

FISE_VALOR = Decimal('20.00')


def separar_vales_fise(apps, schema_editor):
    """Divide los pagos FISE combinados para que cada vale se concilie solo.

    Antes, un cobro de 2 vales creaba un único ``Pago`` de S/ 40.00. La bandeja
    FISE concilia por fila, así que ese pago se dividía en dos de S/ 20.00.
    """
    Pago = apps.get_model('ventas', 'Pago')
    combinados = Pago.objects.filter(metodo='FISE', monto__gt=FISE_VALOR)
    for pago in combinados:
        if pago.monto % FISE_VALOR != 0:
            continue
        cantidad = int(pago.monto / FISE_VALOR)
        pago.monto = FISE_VALOR
        pago.save(update_fields=['monto'])
        for _ in range(cantidad - 1):
            Pago.objects.create(
                venta_id=pago.venta_id,
                monto=FISE_VALOR,
                metodo=pago.metodo,
                fecha_hora=pago.fecha_hora,
                numero_operacion=pago.numero_operacion,
                estado_conciliacion=pago.estado_conciliacion,
                registrado_por_id=pago.registrado_por_id,
                fecha_conciliacion=pago.fecha_conciliacion,
                conciliado_por_id=pago.conciliado_por_id,
                observacion=pago.observacion,
            )


class Migration(migrations.Migration):

    dependencies = [
        ('ventas', '0002_pago_client_uuid'),
    ]

    operations = [
        migrations.RunPython(separar_vales_fise, migrations.RunPython.noop),
    ]
