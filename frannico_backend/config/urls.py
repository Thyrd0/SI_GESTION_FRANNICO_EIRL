from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/productos/', include('apps.productos.urls')),
    path('api/inventario/', include('apps.inventario.urls')),
]
