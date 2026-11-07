from django.contrib import admin
from .models import Cliente

@admin.register(Cliente)
class ClienteAdmin(admin.ModelAdmin):
    list_display = ['nombre', 'documento', 'telefono', 'activo', 'creado_el']
    search_fields = ['nombre', 'documento', 'telefono']
    list_filter = ['activo']
