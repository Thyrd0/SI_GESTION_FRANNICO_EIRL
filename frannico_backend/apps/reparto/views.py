from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.usuarios.models import User
from apps.usuarios.permissions import (
    PuedeAsignarPedido,
    PuedeGestionarCierre,
    PuedeConciliarCierre,
    PuedeConsultarCierre,
    PuedeRegistrarPedido,
    PuedeRegistrarVenta,
)
from apps.ventas.services import generar_cierre, registrar_entrega

from .models import CierreCaja, Pedido, Zona
from .serializers import (
    CierreCajaSerializer,
    CierreCajaFiltrosSerializer,
    ConciliarCierreSerializer,
    PedidoSerializer,
    RegistrarCierreSerializer,
    RegistrarEntregaSerializer,
    ZonaSerializer,
)


class ZonaViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    queryset = Zona.objects.all()
    serializer_class = ZonaSerializer

    def get_permissions(self):
        if self.action == 'create':
            return [PuedeAsignarPedido()]
        return super().get_permissions()


class PedidoViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = PedidoSerializer

    def get_permissions(self):
        if self.action == 'create':
            return [PuedeRegistrarPedido()]
        if self.action == 'asignar':
            return [PuedeAsignarPedido()]
        if self.action in ('entregar', 'no_entregar', 'reabrir'):
            return [PuedeRegistrarVenta()]
        return super().get_permissions()

    def get_queryset(self):
        qs = Pedido.objects.select_related('cliente', 'zona', 'repartidor').prefetch_related('detalles')
        if getattr(self.request.user, 'rol', None) == User.Rol.REPARTIDOR:
            qs = qs.filter(repartidor=self.request.user)
        estado = self.request.query_params.get('estado')
        fecha = self.request.query_params.get('fecha')
        if estado:
            qs = qs.filter(estado=estado)
        if fecha:
            qs = qs.filter(fecha__date=fecha)
        return qs

    @action(detail=True, methods=['post'], url_path='asignar')
    def asignar(self, request, pk=None):
        pedido = self.get_object()
        repartidor_id = request.data.get('repartidor')
        try:
            repartidor = User.objects.get(pk=repartidor_id, rol=User.Rol.REPARTIDOR)
        except (User.DoesNotExist, TypeError, ValueError):
            return Response(
                {'error': 'Selecciona un usuario con rol REPARTIDOR.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        pedido.repartidor = repartidor
        pedido.save(update_fields=['repartidor'])
        return Response(PedidoSerializer(pedido).data)

    @action(detail=True, methods=['post'], url_path='entregar')
    def entregar(self, request, pk=None):
        pedido = self.get_object()
        serializer = RegistrarEntregaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data
        try:
            venta = registrar_entrega(
                pedido_id=pk,
                usuario=request.user,
                vacio=datos['vacio'],
                efectivo=datos['efectivo'],
                yape=datos['yape'],
                vales=datos['vales'],
                numero_operacion=datos.get('numero_operacion'),
                observacion=datos.get('observacion', ''),
                client_uuid=datos.get('client_uuid'),
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        pedido.refresh_from_db()
        return Response(
            {'venta': venta.id, 'pedido': PedidoSerializer(pedido).data},
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], url_path='no-entregar')
    def no_entregar(self, request, pk=None):
        pedido = self.get_object()
        motivo = (request.data.get('motivo') or '').strip()
        if not motivo:
            return Response({'error': 'El motivo de no entrega es obligatorio.'}, status=status.HTTP_400_BAD_REQUEST)
        if pedido.estado != Pedido.Estado.PENDIENTE:
            return Response({'error': 'El pedido ya fue resuelto.'}, status=status.HTTP_400_BAD_REQUEST)
        pedido.estado = Pedido.Estado.NO_ENTREGADO
        pedido.motivo_no_entrega = motivo
        pedido.save(update_fields=['estado', 'motivo_no_entrega'])
        return Response(PedidoSerializer(pedido).data)

    @action(detail=True, methods=['post'], url_path='reabrir')
    def reabrir(self, request, pk=None):
        pedido = self.get_object()
        pedido.estado = Pedido.Estado.PENDIENTE
        pedido.motivo_no_entrega = None
        pedido.save(update_fields=['estado', 'motivo_no_entrega'])
        return Response(PedidoSerializer(pedido).data)


class CierreCajaViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = CierreCajaSerializer

    def get_permissions(self):
        if self.action == 'create':
            return [PuedeGestionarCierre()]
        if self.action == 'conciliar':
            return [PuedeConciliarCierre()]
        if self.action in ('list', 'retrieve'):
            return [PuedeConsultarCierre()]
        return super().get_permissions()

    def get_queryset(self):
        qs = CierreCaja.objects.select_related('repartidor')
        if getattr(self.request.user, 'rol', None) == User.Rol.REPARTIDOR:
            qs = qs.filter(repartidor=self.request.user)
        filtros = CierreCajaFiltrosSerializer(data=self.request.query_params)
        filtros.is_valid(raise_exception=True)
        if filtros.validated_data.get('fecha'):
            qs = qs.filter(fecha=filtros.validated_data['fecha'])
        if filtros.validated_data.get('repartidor'):
            qs = qs.filter(repartidor=filtros.validated_data['repartidor'])
        return qs

    def create(self, request, *args, **kwargs):
        # RN-20: el cierre lo registra el repartidor al terminar la ruta.
        # El ADMIN solo concilia; no puede crear cierres en su lugar.
        serializer = RegistrarCierreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            cierre = generar_cierre(
                request.user,
                datos.get('fecha') or timezone.localdate(),
                efectivo_entregado=datos.get('efectivo_entregado'),
                observacion=datos.get('observaciones', ''),
            )
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(CierreCajaSerializer(cierre).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='conciliar')
    def conciliar(self, request, pk=None):
        cierre = self.get_object()
        serializer = ConciliarCierreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            cierre.conciliar(usuario=request.user, **serializer.validated_data)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(CierreCajaSerializer(cierre).data)
