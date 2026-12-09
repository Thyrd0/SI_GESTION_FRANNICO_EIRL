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
    - SECRETARIA: Recepciona pedidos por llamada/WhatsApp (respuesta Q4).
    """
    class Rol(models.TextChoices):
        ADMIN = 'ADMIN', 'Administrador'
        REPARTIDOR = 'REPARTIDOR', 'Repartidor'
        ALMACEN = 'ALMACEN', 'Encargado de Almacén'
        CHOFER = 'CHOFER', 'Chofer de camión'
        SECRETARIA = 'SECRETARIA', 'Secretaría'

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
    debe_cambiar_password = models.BooleanField(
        default=False,
        verbose_name='Debe cambiar contraseña'
    )

    class Meta:
        verbose_name = 'Usuario'
        verbose_name_plural = 'Usuarios'

    @property
    def nombre_completo(self):
        full = f"{self.first_name} {self.last_name}".strip()
        return full or self.username

    def __str__(self):
        return self.nombre_completo


class RegistroAuditoria(models.Model):
    """Bitácora de las acciones administrativas sobre usuarios y roles (RF-SEG-03).

    Solo registra metadatos: nunca guarda contraseñas ni tokens. El usuario
    afectado se conserva por referencia y por ``username`` para que la
    trazabilidad sobreviva aunque la cuenta se elimine en el admin de Django.
    """

    class Accion(models.TextChoices):
        CREAR_USUARIO = 'CREAR_USUARIO', 'Usuario creado'
        EDITAR_USUARIO = 'EDITAR_USUARIO', 'Datos actualizados'
        CAMBIAR_ROL = 'CAMBIAR_ROL', 'Rol asignado'
        ACTIVAR_USUARIO = 'ACTIVAR_USUARIO', 'Usuario activado'
        DESACTIVAR_USUARIO = 'DESACTIVAR_USUARIO', 'Usuario desactivado'
        RESTABLECER_PASSWORD = 'RESTABLECER_PASSWORD', 'Credenciales restablecidas'
        CAMBIAR_PASSWORD = 'CAMBIAR_PASSWORD', 'Contraseña propia actualizada'

    usuario = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='auditorias_realizadas',
        verbose_name='Responsable',
    )
    accion = models.CharField(max_length=30, choices=Accion.choices, verbose_name='Acción')
    objetivo = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='auditorias_recibidas',
        verbose_name='Usuario afectado',
    )
    objetivo_username = models.CharField(
        max_length=150,
        blank=True,
        verbose_name='Usuario afectado (referencia)',
    )
    detalle = models.TextField(blank=True, verbose_name='Detalle')
    fecha_hora = models.DateTimeField(auto_now_add=True, verbose_name='Fecha y hora')

    class Meta:
        ordering = ['-fecha_hora']
        verbose_name = 'Registro de auditoría'
        verbose_name_plural = 'Registros de auditoría'

    def __str__(self):
        return f"{self.get_accion_display()} · {self.objetivo_username or 'sin usuario'}"
