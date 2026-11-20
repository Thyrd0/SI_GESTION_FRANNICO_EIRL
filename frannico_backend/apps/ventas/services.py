"""Servicios de ventas, pagos y cierre de caja (RN-04 a RN-07, RN-13, RN-17, RN-20)."""

import uuid
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.clientes.models import Cliente
from apps.inventario.models import MovimientoInventario, Prestamo
from apps.reparto.models import CierreCaja

from .models import DetalleVenta, Pago, Venta

FISE_VALOR = Decimal('20.00')
ZERO = Decimal('0.00')


def _es_repartidor(usuario):
    return getattr(usuario, 'rol', None) == 'REPARTIDOR'


@transaction.atomic
def registrar_entrega(
    pedido,
    usuario,
    *,
    vacio,
    efectivo=ZERO,
    yape=ZERO,
    vales=0,
    numero_operacion=None,
    observacion='',
    client_uuid=None,
):
    """Convierte un pedido entregado en venta + pagos + movimientos (+ préstamo).

    RN-17: si no recogió vacío, el préstamo se crea con ``venta_origen`` para
    que ``Prestamo.save()`` no vuelva a descontar los llenos ya vendidos.
    """
    if client_uuid:
        existente = Venta.objects.filter(client_uuid=client_uuid).first()
        if existente:
            return existente

    if pedido.estado != 'PENDIENTE':
        raise ValueError('El pedido ya fue resuelto; no se puede registrar otra entrega.')
    detalles = list(pedido.detalles.select_related('producto'))
    if not detalles:
        raise ValueError('El pedido no tiene productos.')

    total = sum((d.cantidad * d.precio_unitario for d in detalles), ZERO)
    cobrado = Decimal(efectivo) + Decimal(yape) + int(vales) * FISE_VALOR
    if cobrado > total:
        raise ValueError(f'El cobro ({cobrado}) supera el total del pedido ({total}).')

    cliente = pedido.cliente
    if cliente is None:
        cliente = Cliente.objects.create(
            nombre='Cliente ocasional',
            tipo=Cliente.TipoCliente.CASUAL,
            direccion_referencia=pedido.direccion,
        )
        pedido.cliente = cliente

    responsable = pedido.repartidor if pedido.repartidor_id else (usuario if _es_repartidor(usuario) else None)
    SALDO = total - cobrado
    hoy = timezone.now().date()
    venta = Venta.objects.create(
        cliente=cliente,
        repartidor=responsable,
        pedido=pedido,
        total=total,
        saldo_pendiente=SALDO,
        estado=Venta.Estado.PAGADA if SALDO == 0 else (Venta.Estado.PARCIAL if cobrado > 0 else Venta.Estado.FIADA),
        fecha_compromiso_pago=hoy + timedelta(days=7) if SALDO > 0 else None,
        observaciones=observacion or None,
        client_uuid=client_uuid or f'entrega-pedido-{pedido.id}-{uuid.uuid4()}',
    )

    for detalle in detalles:
        DetalleVenta.objects.create(
            venta=venta,
            producto=detalle.producto,
            cantidad=detalle.cantidad,
            precio_unitario=detalle.precio_unitario,
            vacios_recibidos=detalle.cantidad if vacio else 0,
        )

    if Decimal(efectivo) > 0:
        Pago.objects.create(venta=venta, monto=Decimal(efectivo), metodo=Pago.Metodo.EFECTIVO, registrado_por=usuario)
    if Decimal(yape) > 0:
        Pago.objects.create(
            venta=venta,
            monto=Decimal(yape),
            metodo=Pago.Metodo.YAPE,
            numero_operacion=numero_operacion or None,
            registrado_por=usuario,
        )
    for _ in range(int(vales)):
        Pago.objects.create(venta=venta, monto=FISE_VALOR, metodo=Pago.Metodo.FISE, registrado_por=usuario)

    venta.recalcular()

    for detalle in detalles:
        MovimientoInventario.objects.create(
            producto=detalle.producto,
            tipo_movimiento=MovimientoInventario.TipoMovimiento.VENTA,
            estado_balon=MovimientoInventario.EstadoBalon.LLENO,
            cantidad=detalle.cantidad,
            usuario=usuario,
            venta=venta,
            motivo=f"Venta #{venta.id} - Pedido #{pedido.id}",
        )
        if vacio:
            MovimientoInventario.objects.create(
                producto=detalle.producto,
                tipo_movimiento=MovimientoInventario.TipoMovimiento.RECEPCION_VACIO,
                estado_balon=MovimientoInventario.EstadoBalon.VACIO,
                cantidad=detalle.cantidad,
                usuario=usuario,
                venta=venta,
                motivo=f"Vacío recogido en venta #{venta.id}",
            )
        else:
            Prestamo.objects.create(
                cliente=cliente,
                producto=detalle.producto,
                cantidad=detalle.cantidad,
                repartidor=responsable if _es_repartidor(responsable) else None,
                fecha_prestamo=timezone.now(),
                fecha_compromiso_devolucion=hoy + timedelta(days=7),
                estado=Prestamo.EstadoPrestamo.ACTIVO,
                venta_origen=venta,
                pedido=pedido,
            )

    pedido.estado = 'ENTREGADO'
    pedido.entregado_el = timezone.now()
    pedido.venta = venta
    pedido.save(update_fields=['estado', 'entregado_el', 'venta', 'cliente'])
    return venta


@transaction.atomic
def generar_cierre(repartidor, fecha, efectivo_entregado=None, observacion=''):
    """RN-20: resume las ventas del día; el dueño concilia después."""
    from apps.ventas.models import Venta as VentaModel

    ventas = VentaModel.objects.filter(repartidor=repartidor, fecha_hora__date=fecha).exclude(
        estado=VentaModel.Estado.ANULADA
    )
    pagos = Pago.objects.filter(venta__in=ventas)
    total_efectivo = sum(
        (p.monto for p in pagos.filter(metodo=Pago.Metodo.EFECTIVO)), ZERO
    )
    total_yape = sum((p.monto for p in pagos.filter(metodo=Pago.Metodo.YAPE)), ZERO)
    total_fise = sum(
        (
            p.monto
            for p in pagos.filter(metodo=Pago.Metodo.FISE, estado_conciliacion=Pago.Conciliacion.PENDIENTE)
        ),
        ZERO,
    )
    total_fiado = sum((v.saldo_pendiente for v in ventas), ZERO)
    total_ventas = sum((v.total for v in ventas), ZERO)
    entregado = Decimal(efectivo_entregado) if efectivo_entregado is not None else total_efectivo

    cierre, _ = CierreCaja.objects.update_or_create(
        repartidor=repartidor,
        fecha=fecha,
        defaults={
            'total_ventas': total_ventas,
            'total_efectivo': total_efectivo,
            'total_yape': total_yape,
            'total_fise_pendiente': total_fise,
            'total_fiado': total_fiado,
            'efectivo_entregado': entregado,
            'diferencia': entregado - total_efectivo,
            'observaciones': observacion or None,
        },
    )
    return cierre
