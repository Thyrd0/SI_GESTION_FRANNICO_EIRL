from datetime import timedelta
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.clientes.models import Cliente
from apps.inventario.models import Prestamo
from apps.inventario.serializers import PrestamoSerializer
from apps.usuarios.models import User
from apps.usuarios.permissions import (
    IsAdmin,
    PuedeConciliarFise,
    PuedeRegistrarPago,
    PuedeVerEstadoCuenta,
)

from .models import Pago, Venta
from .serializers import (
    ClienteResumenSerializer,
    PagoSerializer,
    RegistrarPagoSerializer,
    VentaSerializer,
)
from .services import registrar_pago

ZERO = Decimal('0.00')


class CobranzaPagination(PageNumberPagination):
    """Permite que la pantalla de cobros pida más de los 20 registros por defecto."""

    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 500


def _solo_propios(qs, usuario):
    """RF-SEG-02: el repartidor solo ve sus ventas/cobros.

    El dueño ve todo. Almacén, chofer y secretaría no participan del flujo
    de ventas/cobros, por lo que no reciben resultados.
    """
    rol = getattr(usuario, 'rol', None)
    if rol == User.Rol.REPARTIDOR:
        return qs.filter(repartidor=usuario)
    if rol == User.Rol.ADMIN:
        return qs
    return qs.none()


def _pagos_propios(qs, usuario):
    """Aislamiento de pagos: el repartidor ve los de sus ventas o los que cobró."""
    rol = getattr(usuario, 'rol', None)
    if rol == User.Rol.REPARTIDOR:
        return qs.filter(Q(venta__repartidor=usuario) | Q(registrado_por=usuario))
    if rol == User.Rol.ADMIN:
        return qs
    return qs.none()


def _registrar_pago_response(request, venta_id):
    """Valida y ejecuta un cobro posterior; compartido por las dos rutas.

    La venta se busca con el filtro de visibilidad del usuario, no directo por
    PK: así un repartidor no puede cobrar una venta ajena adivinando su id.
    """
    serializer = RegistrarPagoSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        venta_visible = _solo_propios(Venta.objects.all(), request.user).get(pk=venta_id)
    except (Venta.DoesNotExist, TypeError, ValueError):
        return Response({'error': 'La venta no existe.'}, status=status.HTTP_404_NOT_FOUND)

    try:
        pagos, venta = registrar_pago(
            venta_id=venta_visible.id,
            usuario=request.user,
            **serializer.validated_data,
        )
    except (Venta.DoesNotExist, TypeError, ValueError) as exc:
        # ValueError también puede venir de un pago inválido; se distingue por
        # el mensaje del servicio, pero ambos son errores de la solicitud.
        if isinstance(exc, Venta.DoesNotExist):
            return Response({'error': 'La venta no existe.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    return Response(
        {
            'pago': PagoSerializer(pagos[0]).data,
            'pagos': PagoSerializer(pagos, many=True).data,
            'venta': VentaSerializer(venta).data,
        },
        status=status.HTTP_201_CREATED,
    )


class VentaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = VentaSerializer
    pagination_class = CobranzaPagination

    def get_queryset(self):
        qs = Venta.objects.select_related('cliente', 'repartidor').prefetch_related(
            'detalles__producto', 'pagos__registrado_por', 'pagos__conciliado_por'
        )
        qs = _solo_propios(qs, self.request.user)

        params = self.request.query_params
        q = (params.get('q') or '').strip()
        cliente = params.get('cliente')
        fecha = params.get('fecha')
        fecha_desde = params.get('fecha_desde')
        fecha_hasta = params.get('fecha_hasta')
        repartidor = params.get('repartidor')
        estado = params.get('estado')
        con_saldo = params.get('con_saldo')
        vencidas = params.get('vencidas')
        ordering = params.get('ordering')

        if q:
            qs = qs.filter(
                Q(cliente__nombre__icontains=q)
                | Q(cliente__documento__icontains=q)
                | Q(cliente__telefono__icontains=q)
            )
        if cliente:
            qs = qs.filter(cliente_id=cliente)
        if fecha:
            qs = qs.filter(fecha_hora__date=fecha)
        if fecha_desde:
            qs = qs.filter(fecha_hora__date__gte=fecha_desde)
        if fecha_hasta:
            qs = qs.filter(fecha_hora__date__lte=fecha_hasta)
        if repartidor:
            qs = qs.filter(repartidor_id=repartidor)
        if estado:
            qs = qs.filter(estado=estado.upper())
        if con_saldo in ('true', '1'):
            qs = qs.filter(saldo_pendiente__gt=ZERO).exclude(estado=Venta.Estado.ANULADA)
        if vencidas in ('true', '1'):
            # RF-VEN-11: sin fecha de compromiso, el plazo es la venta + 7 días.
            hoy = timezone.localdate()
            qs = (
                qs.filter(saldo_pendiente__gt=ZERO)
                .exclude(estado=Venta.Estado.ANULADA)
                .filter(
                    Q(fecha_compromiso_pago__lt=hoy)
                    | Q(
                        fecha_compromiso_pago__isnull=True,
                        fecha_hora__date__lt=hoy - timedelta(days=7),
                    )
                )
            )

        if ordering == 'deuda':
            return qs.order_by('-saldo_pendiente', '-fecha_hora')
        if ordering == 'atraso':
            return qs.order_by('fecha_compromiso_pago', '-saldo_pendiente', '-fecha_hora')
        return qs.order_by('-fecha_hora')

    @action(detail=True, methods=['post'], url_path='anular', permission_classes=[IsAdmin])
    def anular(self, request, pk=None):
        venta = self.get_object()
        motivo = (request.data.get('motivo') or '').strip()
        if not motivo:
            return Response({'error': 'El motivo de anulación es obligatorio.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            venta.anular(motivo, usuario=request.user)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(VentaSerializer(venta).data)

    @action(detail=True, methods=['post'], url_path='pagos', permission_classes=[PuedeRegistrarPago])
    def pagos(self, request, pk=None):
        """POST /api/ventas/ventas/{id}/pagos/ (RF-VEN-03)."""
        return _registrar_pago_response(request, pk)

    @action(detail=False, methods=['get'], url_path='resumen-cobranza', permission_classes=[PuedeVerEstadoCuenta])
    def resumen_cobranza(self, request):
        """Totales para la alerta de fiados vencidos y el encabezado de cobros."""
        qs = Venta.objects.exclude(estado=Venta.Estado.ANULADA)
        qs = _solo_propios(qs, request.user)
        ventas = list(qs)
        con_saldo = [venta for venta in ventas if venta.saldo_pendiente > ZERO]
        vencidas = [venta for venta in con_saldo if venta.esta_vencida]
        return Response(
            {
                'por_cobrar': sum((venta.saldo_pendiente for venta in con_saldo), ZERO),
                'ventas_con_saldo': len(con_saldo),
                'fiados_vencidos': len(vencidas),
                'monto_vencido': sum((venta.saldo_pendiente for venta in vencidas), ZERO),
                'dias_atraso_max': max((venta.dias_atraso for venta in vencidas), default=0),
            }
        )

    @action(detail=False, methods=['get'], url_path='estado-cuenta', permission_classes=[PuedeVerEstadoCuenta])
    def estado_cuenta(self, request):
        """GET /api/ventas/ventas/estado-cuenta/?cliente=<id> (RF-VEN-07/HU-15).

        El repartidor puede consultar la cuenta completa del cliente (Q9),
        aunque el listado general siga limitado a sus propias ventas.
        """
        cliente_id = request.query_params.get('cliente')
        if not cliente_id:
            return Response(
                {'error': 'Indica el cliente para consultar su estado de cuenta.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            cliente = Cliente.objects.get(pk=cliente_id)
        except (Cliente.DoesNotExist, TypeError, ValueError):
            return Response(
                {'error': 'El cliente no existe.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        ventas = list(
            Venta.objects.filter(cliente=cliente)
            .exclude(estado=Venta.Estado.ANULADA)
            .select_related('repartidor')
            .prefetch_related(
                'detalles__producto', 'pagos__registrado_por', 'pagos__conciliado_por'
            )
            .order_by('-fecha_hora')
        )
        prestamos = list(
            Prestamo.objects.filter(cliente=cliente, estado=Prestamo.EstadoPrestamo.ACTIVO)
            .select_related('producto', 'repartidor')
            .order_by('fecha_compromiso_devolucion', '-fecha_prestamo')
        )
        pagos = [pago for venta in ventas for pago in venta.pagos.all()]
        pagos.sort(key=lambda pago: pago.fecha_hora, reverse=True)

        con_saldo = [venta for venta in ventas if venta.saldo_pendiente > ZERO]
        vencidas = [venta for venta in con_saldo if venta.esta_vencida]

        return Response(
            {
                'cliente': ClienteResumenSerializer(cliente).data,
                'resumen': {
                    'total_ventas': sum((venta.total for venta in ventas), ZERO),
                    'total_pagado': sum((venta.total_pagado for venta in ventas), ZERO),
                    'saldo_total': sum((venta.saldo_pendiente for venta in ventas), ZERO),
                    'ventas_con_saldo': len(con_saldo),
                    'fiados_vencidos': len(vencidas),
                    'monto_vencido': sum((venta.saldo_pendiente for venta in vencidas), ZERO),
                    'dias_atraso_max': max((venta.dias_atraso for venta in vencidas), default=0),
                    'prestamos_activos': len(prestamos),
                    'balones_prestados': sum((prestamo.cantidad for prestamo in prestamos), 0),
                    'dias_atraso_prestamos_max': max(
                        (prestamo.dias_atraso for prestamo in prestamos), default=0
                    ),
                },
                'ventas': VentaSerializer(ventas, many=True).data,
                'pagos': PagoSerializer(pagos, many=True).data,
                'prestamos': PrestamoSerializer(prestamos, many=True).data,
            }
        )


class RegistrarPagoAPIView(APIView):
    """Alias exacto ``POST /api/ventas/{id}/pagos/`` solicitado por la interfaz."""

    permission_classes = (PuedeRegistrarPago,)

    def post(self, request, pk):
        return _registrar_pago_response(request, pk)


class PagoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PagoSerializer
    pagination_class = CobranzaPagination

    def get_queryset(self):
        qs = Pago.objects.select_related(
            'venta', 'venta__cliente', 'registrado_por', 'conciliado_por'
        )
        qs = _pagos_propios(qs, self.request.user)
        metodo = self.request.query_params.get('metodo')
        conciliacion = self.request.query_params.get('conciliacion')
        # La bandeja FISE lee por defecto solo pagos con método FISE; si se pide
        # otro método explícitamente, se respeta ese filtro.
        qs = qs.filter(metodo=metodo or Pago.Metodo.FISE)
        if conciliacion:
            qs = qs.filter(estado_conciliacion=conciliacion)
        return qs.filter(
            Q(venta__estado__in=[Venta.Estado.PAGADA, Venta.Estado.PARCIAL, Venta.Estado.FIADA])
        )

    @action(detail=True, methods=['post'], url_path='conciliar', permission_classes=[PuedeConciliarFise])
    def conciliar(self, request, pk=None):
        pago = self.get_object()
        try:
            pago.conciliar(usuario=request.user)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(PagoSerializer(pago).data)
