from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include


def health(request):
    """Endpoint simple para saber que el backend está vivo."""
    return JsonResponse({'status': 'ok'})


urlpatterns = [
    path('health', health),
    path('health/', health),
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.usuarios.urls')),
    path('api/clientes/', include('apps.clientes.urls')),
    path('api/productos/', include('apps.productos.urls')),
    path('api/inventario/', include('apps.inventario.urls')),
    path('api/ventas/', include('apps.ventas.urls')),
    path('api/reparto/', include('apps.reparto.urls')),
]
