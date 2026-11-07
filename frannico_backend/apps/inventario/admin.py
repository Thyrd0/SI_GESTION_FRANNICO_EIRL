from django.contrib import admin
from .models import MovimientoInventario, Prestamo

@admin.register(MovimientoInventario)
class MovimientoInventarioAdmin(admin.ModelAdmin):
    list_display = ['id', 'producto', 'tipo_movimiento', 'estado_balon', 'cantidad', 'usuario', 'fecha_hora', 'motivo']
    list_filter = ['tipo_movimiento', 'estado_balon', 'producto__marca']
    search_fields = ['producto__nombre', 'motivo', 'usuario__username']
    date_hierarchy = 'fecha_hora'

@admin.register(Prestamo)
class PrestamoAdmin(admin.ModelAdmin):
    list_display = ['id', 'cliente', 'producto', 'cantidad', 'repartidor', 'fecha_prestamo', 'fecha_compromiso_devolucion', 'estado', 'dias_atraso']
    list_filter = ['estado', 'producto__marca', 'fecha_prestamo']
    search_fields = ['cliente__nombre', 'cliente__documento', 'producto__nombre']
    date_hierarchy = 'fecha_prestamo'
