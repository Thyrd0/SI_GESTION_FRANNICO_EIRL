from django.contrib import admin
from .models import Producto, PrecioHistorico

class PrecioHistoricoInline(admin.TabularInline):
    model = PrecioHistorico
    extra = 0
    readonly_fields = ['fecha_inicio', 'creado_el']

@admin.register(Producto)
class ProductoAdmin(admin.ModelAdmin):
    list_display = ['nombre', 'marca', 'tamano', 'tipo_balon', 'precio_actual', 'stock_llenos', 'stock_vacios', 'stock_prestados', 'activo']
    list_filter = ['marca', 'tipo_balon', 'activo']
    search_fields = ['nombre', 'marca']
    inlines = [PrecioHistoricoInline]

@admin.register(PrecioHistorico)
class PrecioHistoricoAdmin(admin.ModelAdmin):
    list_display = ['producto', 'precio', 'fecha_inicio', 'fecha_fin', 'creado_el']
    list_filter = ['producto__marca', 'fecha_inicio']
    search_fields = ['producto__nombre']
