from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    """
    Modelo de Usuario extendido para el Sistema FranNico GLP.
    Roles definidos en la sección 5 del modelo de datos:
    - ADMIN: Dueño / Administrador del negocio.
    - REPARTIDOR: Repartidor que opera en ruta móvil.
    - ALMACEN: Encargado de almacén / patio de balones.
    - CHOFER: Chofer de camión; registra traslados hacia/desde planta (RN-11).
    - SECRETARIADO: Recepciona pedidos por llamada/WhatsApp (respuesta Q4).
    """
    class Rol(models.TextChoices):
        ADMIN = 'ADMIN', 'Administrador'
        REPARTIDOR = 'REPARTIDOR', 'Repartidor'
        ALMACEN = 'ALMACEN', 'Encargado de Almacén'
        CHOFER = 'CHOFER', 'Chofer de camión'
        SECRETARIADO = 'SECRETARIADO', 'Secretariado'

    rol = models.CharField(
        max_length=20,
        choices=Rol.choices,
        default=Rol.REPARTIDOR,
        verbose_name='Rol en el sistema'
    )
    telefono = models.CharField(
        max_length=20,
        blank=True,
        null=True,
        verbose_name='Teléfono de contacto'
    )

    class Meta:
        verbose_name = 'Usuario'
        verbose_name_plural = 'Usuarios'

    def __str__(self):
        full = f"{self.first_name} {self.last_name}".strip()
        return full if full else self.username
