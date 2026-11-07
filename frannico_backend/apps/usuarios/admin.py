from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User

@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ['username', 'email', 'first_name', 'last_name', 'rol', 'telefono', 'is_staff']
    list_filter = ['rol', 'is_staff', 'is_active']
    fieldsets = BaseUserAdmin.fieldsets + (
        ('Datos FranNico GLP', {'fields': ('rol', 'telefono')}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ('Datos FranNico GLP', {'fields': ('rol', 'telefono')}),
    )
