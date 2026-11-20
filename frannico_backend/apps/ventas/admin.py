from django.contrib import admin

from .models import DetalleVenta, Pago, Venta


@admin.register(Venta)
class VentaAdmin(admin.ModelAdmin):
    list_display = ('id', 'cliente', 'repartidor', 'total', 'saldo_pendiente', 'estado', 'fecha_hora')
    list_filter = ('estado', 'es_saldo_inicial', 'repartidor')
    search_fields = ('cliente__nombre', 'cliente__documento', 'client_uuid')


@admin.register(DetalleVenta)
class DetalleVentaAdmin(admin.ModelAdmin):
    list_display = ('venta', 'producto', 'cantidad', 'precio_unitario', 'vacios_recibidos')


@admin.register(Pago)
class PagoAdmin(admin.ModelAdmin):
    list_display = ('id', 'venta', 'metodo', 'monto', 'estado_conciliacion', 'fecha_hora')
    list_filter = ('metodo', 'estado_conciliacion')
