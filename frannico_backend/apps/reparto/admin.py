from django.contrib import admin

from .models import CierreCaja, Pedido, PedidoDetalle, Zona


class PedidoDetalleInline(admin.TabularInline):
    model = PedidoDetalle
    extra = 1


@admin.register(Pedido)
class PedidoAdmin(admin.ModelAdmin):
    list_display = ('id', 'cliente', 'direccion', 'repartidor', 'estado', 'fecha')
    list_filter = ('estado', 'zona', 'repartidor')
    search_fields = ('direccion', 'cliente__nombre')
    inlines = [PedidoDetalleInline]


@admin.register(Zona)
class ZonaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'activo')
    search_fields = ('nombre',)


@admin.register(CierreCaja)
class CierreCajaAdmin(admin.ModelAdmin):
    list_display = ('repartidor', 'fecha', 'total_efectivo', 'diferencia', 'estado')
    list_filter = ('estado', 'repartidor')
