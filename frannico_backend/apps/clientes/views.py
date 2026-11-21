from rest_framework import viewsets
from apps.usuarios.permissions import IsAdminOrAlmacen
from .models import Cliente
from .serializers import ClienteSerializer


class ClienteViewSet(viewsets.ModelViewSet):
    """ABM de clientes con búsqueda por nombre o documento."""

    queryset = Cliente.objects.all().order_by('nombre')
    serializer_class = ClienteSerializer

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [IsAdminOrAlmacen()]
        return super().get_permissions()

    def get_queryset(self):
        queryset = super().get_queryset()
        query = self.request.query_params.get('q')
        if query:
            queryset = queryset.filter(nombre__icontains=query) | queryset.filter(documento__icontains=query)
        activo = self.request.query_params.get('activo')
        if activo is not None:
            queryset = queryset.filter(activo=activo.lower() in ('true', '1'))
        tipo = self.request.query_params.get('tipo')
        if tipo:
            queryset = queryset.filter(tipo=tipo)
        return queryset.distinct()
