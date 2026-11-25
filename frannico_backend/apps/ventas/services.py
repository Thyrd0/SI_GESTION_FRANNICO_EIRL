"""Servicios de ventas, pagos y cierre de caja (RN-04 a RN-07, RN-13, RN-17, RN-20)."""

import uuid
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.clientes.services import obtener_o_crear_casual
from apps.inventario.models import MovimientoInventario, Prestamo
from apps.reparto.models import CierreCaja, Pedido

from .models import DetalleVenta, Pago, Venta

FISE_VALOR = Decimal('20.00')
ZERO = Decimal('0.00')


def _es_repartidor(usuario):
    return getattr(usuario, 'rol', None) == 'REPARTIDOR'


@transaction.atomic
def registrar_entrega(
    pedido_id,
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

    Idempotencia ante doble toque: la fila del pedido se bloquea dentro de la
    transacción y el estado se valida después de bloquear. Un reintento con el
    mismo ``client_uuid`` devuelve la venta ya creada sin volver a descontar stock.

    RN-17: si no recogió vacío, el préstamo se crea con ``venta_origen`` para
    que ``Prestamo.save()`` no vuelva a descontar los llenos ya vendidos.
    """
    if client_uuid:
        existente = Venta.objects.filter(client_uuid=client_uuid).first()
        if existente:
            return existente

    pedido = Pedido.objects.select_for_update().get(pk=pedido_id)

    # Segunda comprobación: otra petición pudo crear la venta mientras esta
    # esperaba el bloqueo del pedido.
    if client_uuid:
        existente = Venta.objects.filter(client_uuid=client_uuid).first()
        if existente:
            return existente

    if pedido.estado != Pedido.Estado.PENDIENTE:
        raise ValueError('El pedido ya fue resuelto; no se puede registrar otra entrega.')
    detalles = list(pedido.detalles.select_related('producto'))
    if not detalles:
        raise ValueError('El pedido no tiene productos.')

    efectivo = Decimal(efectivo)
    yape = Decimal(yape)
    vales = int(vales)
    if efectivo < ZERO or yape < ZERO or vales < 0:
        raise ValueError('Efectivo, Yape y vales no pueden ser negativos.')

    total = sum((d.cantidad * d.precio_unitario for d in detalles), ZERO)
    cobrado = efectivo + yape + vales * FISE_VALOR
    if cobrado > total:
        raise ValueError(f'El cobro ({cobrado}) supera el total del pedido ({total}).')

    cliente = pedido.cliente
    if cliente is None:
        cliente, _ = obtener_o_crear_casual(pedido.direccion)
        pedido.cliente = cliente

    responsable = pedido.repartidor if pedido.repartidor_id else (usuario if _es_repartidor(usuario) else None)
    SALDO = total - cobrado
    hoy = timezone.now().date()
    uuid_venta = client_uuid or f'entrega-pedido-{pedido.id}-{uuid.uuid4()}'
    venta, creada = Venta.objects.get_or_create(
        client_uuid=uuid_venta,
        defaults={
            'cliente': cliente,
            'repartidor': responsable,
            'pedido': pedido,
            'total': total,
            'saldo_pendiente': SALDO,
            'estado': Venta.Estado.PAGADA if SALDO == 0 else (Venta.Estado.PARCIAL if cobrado > 0 else Venta.Estado.FIADA),
            'fecha_compromiso_pago': hoy + timedelta(days=7) if SALDO > 0 else None,
            'observaciones': observacion or None,
        },
    )
    # get_or_create ya maneja la colisión del índice único: si otra petición
    # ganó la carrera, devolvemos su venta sin duplicar detalles ni movimientos.
    if not creada:
        return venta

    for detalle in detalles:
        DetalleVenta.objects.create(
            venta=venta,
            producto=detalle.producto,
            cantidad=detalle.cantidad,
            precio_unitario=detalle.precio_unitario,
            vacios_recibidos=detalle.cantidad if vacio else 0,
        )

    if efectivo > 0:
        Pago.objects.create(venta=venta, monto=efectivo, metodo=Pago.Metodo.EFECTIVO, registrado_por=usuario)
    if yape > 0:
        Pago.objects.create(
            venta=venta,
            monto=yape,
            metodo=Pago.Metodo.YAPE,
            numero_operacion=numero_operacion or None,
            registrado_por=usuario,
        )
    for _ in range(vales):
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
def registrar_pago(
    venta_id,
    usuario,
    *,
    metodo,
    monto=None,
    vales=0,
    numero_operacion=None,
    observacion='',
    client_uuid=None,
):
    """RF-VEN-03: registra un pago posterior sobre una venta fiada o parcial.

    La fila de la venta se bloquea con ``select_for_update`` para que dos cobros
    simultáneos no puedan superar el saldo. Se recalcula el saldo y el estado
    dentro de la misma transacción (RN-05/RN-13/RN-19).

    Idempotencia ante doble toque: un reintento con el mismo ``client_uuid``
    devuelve el pago ya creado en vez de registrar otro. ``select_for_update``
    serializa las solicitudes, pero no las deduplica; el índice único de
    ``Pago.client_uuid`` y esta comprobación (después de tomar el bloqueo) sí.

    FISE se expresa como cantidad de vales de S/ 20.00 (RN-06) y nace
    PENDIENTE de conciliación; la conciliación se hace después desde la
    bandeja FISE, nunca al registrar el cobro. Cada vale se guarda como un
    ``Pago`` independiente porque la bandeja los concilia uno por uno.

    Devuelve ``(pagos, venta)``: la lista de pagos creados (uno por vale en
    FISE, o uno solo para efectivo/Yape) y la venta recalculada.
    """
    venta = Venta.objects.select_for_update().get(pk=venta_id)
    client_uuid = (client_uuid or '').strip() or None

    # Segunda solicitud del mismo modal: la primera ya confirmó y dejó el pago.
    if client_uuid:
        existente = Pago.objects.filter(client_uuid=client_uuid).first()
        if existente:
            if existente.venta_id != venta.id:
                raise ValueError('El client_uuid ya fue usado en otro cobro.')
            return [existente], venta

    if venta.estado == Venta.Estado.ANULADA:
        raise ValueError('No se puede registrar un pago sobre una venta anulada.')
    if metodo not in Pago.Metodo.values:
        raise ValueError('Método de pago inválido.')

    try:
        vales = int(vales or 0)
    except (TypeError, ValueError):
        raise ValueError('La cantidad de vales debe ser un número entero.')
    if vales < 0:
        raise ValueError('La cantidad de vales no puede ser negativa.')

    if metodo == Pago.Metodo.FISE:
        if vales < 1:
            raise ValueError('Indica al menos un vale FISE.')
        importes = [FISE_VALOR] * vales
    else:
        if vales:
            raise ValueError('Los vales solo aplican al método FISE.')
        if monto is None:
            raise ValueError('El monto del pago es obligatorio.')
        monto_pago = Decimal(monto)
        if monto_pago <= ZERO:
            raise ValueError('El monto del pago debe ser mayor a cero.')
        importes = [monto_pago]

    # Refresca total/saldo con los pagos ya existentes mientras la fila está bloqueada.
    venta.recalcular()
    total_pago = sum(importes, ZERO)
    if total_pago > venta.saldo_pendiente:
        raise ValueError(
            f'El pago ({total_pago}) supera el saldo pendiente ({venta.saldo_pendiente}).'
        )

    try:
        # El savepoint permite recuperarse de una colisión del índice único sin
        # romper la transacción externa (mismo patrón que ``registrar_entrega``).
        with transaction.atomic():
            pagos = [
                Pago.objects.create(
                    venta=venta,
                    monto=importe,
                    metodo=metodo,
                    numero_operacion=(numero_operacion or None) if metodo == Pago.Metodo.YAPE else None,
                    registrado_por=usuario,
                    observacion=observacion or None,
                    # Solo el primer pago carga la llave para detectar reintentos;
                    # el resto de vales se crea junto a él dentro de la transacción.
                    client_uuid=client_uuid if indice == 0 else None,
                )
                for indice, importe in enumerate(importes)
            ]
    except IntegrityError:
        if not client_uuid:
            raise
        pago = Pago.objects.filter(client_uuid=client_uuid).first()
        if pago is None:
            raise
        if pago.venta_id != venta.id:
            raise ValueError('El client_uuid ya fue usado en otro cobro.')
        return [pago], venta
    venta.recalcular()
    return pagos, venta


@transaction.atomic
def generar_cierre(repartidor, fecha, efectivo_entregado=None, observacion=''):
    """RN-20: resume las ventas del día; el dueño concilia después.

    Los cobros se atribuyen a quien los registró (``Pago.registrado_por``) y a
    la fecha del pago, no al repartidor de la venta ni a la fecha de la venta.
    Así, un cobro posterior de fiado hecho por el dueño o secretaría no entra
    en la caja del repartidor que hizo la venta original.
    """
    from apps.ventas.models import Venta as VentaModel

    entregado = Decimal(efectivo_entregado) if efectivo_entregado is not None else None
    if entregado is not None and entregado < ZERO:
        raise ValueError('El efectivo entregado no puede ser negativo.')

    ventas = VentaModel.objects.filter(repartidor=repartidor, fecha_hora__date=fecha).exclude(
        estado=VentaModel.Estado.ANULADA
    )
    pagos = Pago.objects.filter(
        registrado_por=repartidor,
        fecha_hora__date=fecha,
    ).exclude(venta__estado=Venta.Estado.ANULADA)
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
    if entregado is None:
        entregado = total_efectivo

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
