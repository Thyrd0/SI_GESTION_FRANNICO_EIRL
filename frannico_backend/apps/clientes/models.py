from django.db import models

class Cliente(models.Model):
    """
    Tabla Cliente según modelo de datos de FranNico GLP:
    - nombre: Nombre o Razón Social
    - documento: DNI / RUC (único)
    - telefono: Número de contacto móvil
    - direccion_referencia: Dirección física o punto de referencia en Chepén
    """
    nombre = models.CharField(max_length=200, verbose_name='Nombre completo o Razón Social')
    documento = models.CharField(max_length=20, unique=True, verbose_name='DNI o RUC')
    telefono = models.CharField(max_length=30, blank=True, null=True, verbose_name='Teléfono')
    direccion_referencia = models.TextField(blank=True, null=True, verbose_name='Dirección / Referencia')
    activo = models.BooleanField(default=True, verbose_name='Activo')
    creado_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Cliente'
        verbose_name_plural = 'Clientes'
        ordering = ['nombre']

    def __str__(self):
        return f"{self.nombre} ({self.documento})"
