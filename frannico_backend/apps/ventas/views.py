from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.usuarios.models import User
from apps.usuarios.permissions import IsAdmin, PuedeConciliarFise

from .models import Pago, Venta
from .serializers import PagoSerializer, VentaSerializer


def _solo_propios(qs, usuario):
    """RF-SEG-02: el repartidor solo ve sus ventas/cobros; el dueño ve todo."""
    if getattr(usuario, 'rol', None) == User.Rol.REPARTIDOR:
        return qs.filter(repartidor=usuario)
    if getattr(usuario, 'rol', None) == User.Rol.ADMIN:
        return qs
    return qs.none()


class VentaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = VentaSerializer

    def get_queryset(self):
        qs = Venta.objects.select_related('cliente', 'repartidor').prefetch_related('detalles', 'pagos')
        qs = _solo_propios(qs, self.request.user)
        estado = self.request.query_params.get('estado')
        cliente = self.request.query_params.get('cliente')
        if estado:
            qs = qs.filter(estado=estado)
        if cliente:
            qs = qs.filter(cliente_id=cliente)
        return qs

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


class PagoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PagoSerializer

    def get_queryset(self):
        qs = Pago.objects.select_related('venta', 'registrado_por')
        qs = _solo_propios(qs, self.request.user)
        metodo = self.request.query_params.get('metodo')
        conciliacion = self.request.query_params.get('conciliacion')
        if metodo:
            qs = qs.filter(metodo=metodo)
        if conciliacion:
            qs = qs.filter(estado_conciliacion=conciliacion)
        else:
            qs = qs.filter(metodo=Pago.Metodo.FISE)
        return qs.filter(Q(venta__estado__in=[Venta.Estado.PAGADA, Venta.Estado.PARCIAL, Venta.Estado.FIADA]))

    @action(detail=True, methods=['post'], url_path='conciliar', permission_classes=[PuedeConciliarFise])
    def conciliar(self, request, pk=None):
        pago = self.get_object()
        try:
            pago.conciliar(usuario=request.user)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(PagoSerializer(pago).data)
