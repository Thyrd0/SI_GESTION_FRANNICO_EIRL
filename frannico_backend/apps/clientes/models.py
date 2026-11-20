from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q


class Cliente(models.Model):
    """
    Tabla Cliente según modelo de datos de FranNico GLP (RN-15 y respuesta Q3):
    - identificados: nombre y DNI/RUC (único cuando existe).
    - casuales: sin documento; se identifican por la dirección del pedido.
    """
    class TipoCliente(models.TextChoices):
        IDENTIFICADO = 'IDENTIFICADO', 'Identificado'
        CASUAL = 'CASUAL', 'Casual (sin documento)'

    nombre = models.CharField(max_length=200, verbose_name='Nombre completo o Razón Social')
    tipo = models.CharField(
        max_length=20,
        choices=TipoCliente.choices,
        default=TipoCliente.IDENTIFICADO,
        verbose_name='Tipo de cliente'
    )
    documento = models.CharField(
        max_length=20,
        null=True,
        blank=True,
        verbose_name='DNI o RUC (opcional)'
    )
    telefono = models.CharField(max_length=30, blank=True, null=True, verbose_name='Teléfono')
    direccion_referencia = models.TextField(blank=True, null=True, verbose_name='Dirección / Referencia')
    activo = models.BooleanField(default=True, verbose_name='Activo')
    creado_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Cliente'
        verbose_name_plural = 'Clientes'
        ordering = ['nombre']
        constraints = [
            models.UniqueConstraint(
                fields=['documento'],
                condition=Q(documento__isnull=False) & ~Q(documento=''),
                name='cliente_documento_unico_cuando_existe',
            )
        ]

    def clean(self):
        super().clean()
        if self.tipo == self.TipoCliente.CASUAL:
            if not (self.direccion_referencia or '').strip():
                raise ValidationError({'direccion_referencia': 'El cliente casual se identifica por su dirección.'})
            self.documento = None

    def __str__(self):
        if self.documento:
            return f"{self.nombre} ({self.documento})"
        return f"{self.nombre} — {self.direccion_referencia or 'sin dirección'}"
