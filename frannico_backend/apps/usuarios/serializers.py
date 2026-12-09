from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import RegistroAuditoria, User


class UsuarioSerializer(serializers.ModelSerializer):
    """Representación pública de la sesión, sin datos sensibles."""

    nombre_completo = serializers.CharField(read_only=True)
    rol_display = serializers.CharField(source='get_rol_display', read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'first_name',
            'last_name',
            'nombre_completo',
            'email',
            'rol',
            'rol_display',
            'telefono',
            'is_active',
            'debe_cambiar_password',
            'date_joined',
            'last_login',
        ]
        read_only_fields = fields


class UsuarioAdminSerializer(serializers.ModelSerializer):
    """Edición administrativa: datos de contacto y rol, sin credenciales."""

    nombre_completo = serializers.CharField(read_only=True)
    rol_display = serializers.CharField(source='get_rol_display', read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'first_name',
            'last_name',
            'nombre_completo',
            'email',
            'rol',
            'rol_display',
            'telefono',
            'is_active',
            'debe_cambiar_password',
            'date_joined',
            'last_login',
        ]
        read_only_fields = [
            'id',
            'username',
            'nombre_completo',
            'rol_display',
            'is_active',
            'debe_cambiar_password',
            'date_joined',
            'last_login',
        ]


class UsuarioCreateSerializer(serializers.ModelSerializer):
    """Alta de usuario con contraseña temporal.

    La cuenta nace con ``debe_cambiar_password=True``: el ADMIN entrega la
    contraseña temporal y el usuario la cambia en su primer inicio de sesión.
    """

    nombre_completo = serializers.CharField(read_only=True)
    rol_display = serializers.CharField(source='get_rol_display', read_only=True)
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'first_name',
            'last_name',
            'nombre_completo',
            'email',
            'rol',
            'rol_display',
            'telefono',
            'is_active',
            'debe_cambiar_password',
            'date_joined',
            'last_login',
            'password',
        ]
        read_only_fields = [
            'id',
            'nombre_completo',
            'rol_display',
            'is_active',
            'debe_cambiar_password',
            'date_joined',
            'last_login',
        ]

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.debe_cambiar_password = True
        user.save()
        return user


class CambiarPasswordSerializer(serializers.Serializer):
    """Cambio de contraseña por el propio usuario autenticado."""

    password_actual = serializers.CharField(write_only=True)
    password_nueva = serializers.CharField(write_only=True, min_length=8)
    password_confirmacion = serializers.CharField(write_only=True)

    def validate_password_actual(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('La contraseña actual no es correcta.')
        return value

    def validate(self, attrs):
        if attrs['password_nueva'] != attrs['password_confirmacion']:
            raise serializers.ValidationError(
                {'password_confirmacion': 'Las contraseñas nuevas no coinciden.'}
            )
        if attrs['password_nueva'] == attrs['password_actual']:
            raise serializers.ValidationError(
                {'password_nueva': 'La nueva contraseña debe ser diferente de la actual.'}
            )
        validate_password(attrs['password_nueva'], self.context['request'].user)
        return attrs


class AuditoriaSerializer(serializers.ModelSerializer):
    accion_display = serializers.CharField(source='get_accion_display', read_only=True)
    usuario_nombre = serializers.SerializerMethodField()
    objetivo_nombre = serializers.SerializerMethodField()

    class Meta:
        model = RegistroAuditoria
        fields = [
            'id',
            'accion',
            'accion_display',
            'usuario',
            'usuario_nombre',
            'objetivo',
            'objetivo_nombre',
            'objetivo_username',
            'detalle',
            'fecha_hora',
        ]
        read_only_fields = fields

    def get_usuario_nombre(self, obj):
        return obj.usuario.nombre_completo if obj.usuario else 'Sistema'

    def get_objetivo_nombre(self, obj):
        if obj.objetivo:
            return obj.objetivo.nombre_completo
        return obj.objetivo_username or '—'
