from django.db import migrations, models


def secretariado_a_secretaria(apps, schema_editor):
    """Conserva el acceso de los usuarios creados con el valor anterior."""
    User = apps.get_model('usuarios', 'User')
    User.objects.filter(rol='SECRETARIADO').update(rol='SECRETARIA')


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0003_alter_user_rol'),
    ]

    operations = [
        migrations.RunPython(secretariado_a_secretaria, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='user',
            name='rol',
            field=models.CharField(choices=[('ADMIN', 'Administrador'), ('REPARTIDOR', 'Repartidor'), ('ALMACEN', 'Encargado de Almacén'), ('CHOFER', 'Chofer de camión'), ('SECRETARIA', 'Secretaría')], default='REPARTIDOR', max_length=20, verbose_name='Rol en el sistema'),
        ),
    ]
