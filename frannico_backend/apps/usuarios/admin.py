from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import RegistroAuditoria, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = [
        'username',
        'email',
        'first_name',
        'last_name',
        'rol',
        'telefono',
        'debe_cambiar_password',
        'is_active',
        'is_staff',
    ]
    list_filter = ['rol', 'debe_cambiar_password', 'is_staff', 'is_active']
    fieldsets = BaseUserAdmin.fieldsets + (
        ('Datos FranNico GLP', {'fields': ('rol', 'telefono', 'debe_cambiar_password')}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ('Datos FranNico GLP', {'fields': ('rol', 'telefono')}),
    )


@admin.register(RegistroAuditoria)
class RegistroAuditoriaAdmin(admin.ModelAdmin):
    list_display = ['fecha_hora', 'accion', 'usuario', 'objetivo_username', 'detalle']
    list_filter = ['accion', 'fecha_hora']
    search_fields = ['objetivo_username', 'detalle', 'usuario__username']
    date_hierarchy = 'fecha_hora'
    readonly_fields = [
        'usuario',
        'accion',
        'objetivo',
        'objetivo_username',
        'detalle',
        'fecha_hora',
    ]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
