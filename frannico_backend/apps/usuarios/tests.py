from django.contrib.auth.password_validation import validate_password
from django.test import TestCase
from rest_framework.test import APIClient

from .models import RegistroAuditoria, User


class UsuariosAdminAPITests(TestCase):
    """Administración de usuarios, roles, credenciales y bitácora (solo ADMIN)."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username='admin-test', password='ClaveAdmin123', rol=User.Rol.ADMIN
        )
        self.repartidor = User.objects.create_user(
            username='repartidor-test', password='ClaveRepartidor123', rol=User.Rol.REPARTIDOR
        )
        self.client_admin = self.api_client(self.admin)

    def api_client(self, usuario=None):
        client = APIClient()
        if usuario is not None:
            client.force_authenticate(user=usuario)
        return client

    def crear_usuario_api(self, **overrides):
        payload = {
            'username': 'nuevo.user',
            'first_name': 'Nuevo',
            'last_name': 'Usuario',
            'email': 'nuevo@example.com',
            'telefono': '900000000',
            'rol': User.Rol.REPARTIDOR,
            'password': 'Temporal12345',
        }
        payload.update(overrides)
        return self.client_admin.post('/api/auth/usuarios/', payload, format='json')

    def test_admin_crea_usuario_con_password_temporal_y_auditoria(self):
        response = self.crear_usuario_api()

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['debe_cambiar_password'])

        user = User.objects.get(username='nuevo.user')
        self.assertTrue(user.check_password('Temporal12345'))
        self.assertEqual(user.rol, User.Rol.REPARTIDOR)

        registro = RegistroAuditoria.objects.get(accion=RegistroAuditoria.Accion.CREAR_USUARIO)
        self.assertEqual(registro.usuario, self.admin)
        self.assertEqual(registro.objetivo, user)
        self.assertIn('contraseña temporal', registro.detalle)
        self.assertNotIn('Temporal12345', registro.detalle)

    def test_no_admin_no_puede_administrar_usuarios(self):
        client = self.api_client(self.repartidor)

        self.assertEqual(client.get('/api/auth/usuarios/').status_code, 403)
        self.assertEqual(client.get('/api/auth/permisos/').status_code, 403)
        self.assertEqual(client.get('/api/auth/auditoria/').status_code, 403)

    def test_filtros_de_usuarios(self):
        self.crear_usuario_api(username='filtro.uno', first_name='Filtro')
        User.objects.create_user(
            username='filtro.inactivo', password='Clave12345', rol=User.Rol.ALMACEN, is_active=False
        )

        response = self.client_admin.get('/api/auth/usuarios/', {'q': 'filtro'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 2)

        response = self.client_admin.get('/api/auth/usuarios/', {'rol': User.Rol.ALMACEN})
        self.assertEqual(
            [item['username'] for item in response.data['results']], ['filtro.inactivo']
        )

        response = self.client_admin.get('/api/auth/usuarios/', {'activo': 'false'})
        self.assertEqual(
            [item['username'] for item in response.data['results']], ['filtro.inactivo']
        )

        response = self.client_admin.get(
            '/api/auth/usuarios/', {'debe_cambiar_password': 'true'}
        )
        self.assertEqual(
            [item['username'] for item in response.data['results']], ['filtro.uno']
        )

    def test_cambiar_rol_registra_antes_y_despues(self):
        response = self.crear_usuario_api()
        user_id = response.data['id']

        response = self.client_admin.patch(
            f'/api/auth/usuarios/{user_id}/',
            {'rol': User.Rol.SECRETARIA, 'telefono': '999888777'},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['rol'], User.Rol.SECRETARIA)

        registro = RegistroAuditoria.objects.get(accion=RegistroAuditoria.Accion.CAMBIAR_ROL)
        self.assertIn('Repartidor', registro.detalle)
        self.assertIn('Secretaría', registro.detalle)
        self.assertEqual(registro.objetivo_username, 'nuevo.user')

    def test_username_no_se_puede_editar(self):
        response = self.crear_usuario_api()
        user_id = response.data['id']

        response = self.client_admin.patch(
            f'/api/auth/usuarios/{user_id}/', {'username': 'otro.nombre'}, format='json'
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['username'], 'nuevo.user')
        self.assertTrue(User.objects.filter(username='nuevo.user').exists())

    def test_ultimo_admin_no_puede_quitarse_el_rol(self):
        response = self.client_admin.patch(
            f'/api/auth/usuarios/{self.admin.id}/', {'rol': User.Rol.REPARTIDOR}, format='json'
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('rol', response.data)
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.rol, User.Rol.ADMIN)

    def test_no_puede_desactivar_su_propia_cuenta(self):
        response = self.client_admin.post(f'/api/auth/usuarios/{self.admin.id}/desactivar/')

        self.assertEqual(response.status_code, 400)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_active)

    def test_desactivar_y_reactivar_usuario(self):
        response = self.crear_usuario_api()
        user_id = response.data['id']

        response = self.client_admin.post(f'/api/auth/usuarios/{user_id}/desactivar/')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data['is_active'])
        self.assertTrue(
            RegistroAuditoria.objects.filter(
                accion=RegistroAuditoria.Accion.DESACTIVAR_USUARIO, objetivo_id=user_id
            ).exists()
        )

        response = self.client_admin.post(f'/api/auth/usuarios/{user_id}/activar/')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['is_active'])
        self.assertTrue(
            RegistroAuditoria.objects.filter(
                accion=RegistroAuditoria.Accion.ACTIVAR_USUARIO, objetivo_id=user_id
            ).exists()
        )

    def test_restablecer_password_genera_temporal_valida(self):
        response = self.crear_usuario_api()
        user_id = response.data['id']

        response = self.client_admin.post(
            f'/api/auth/usuarios/{user_id}/restablecer-password/'
        )

        self.assertEqual(response.status_code, 200)
        temporal = response.data['password_temporal']
        self.assertEqual(len(temporal), 14)
        validate_password(temporal)

        user = User.objects.get(pk=user_id)
        self.assertTrue(user.check_password(temporal))
        self.assertFalse(user.check_password('Temporal12345'))
        self.assertTrue(user.debe_cambiar_password)

        registro = RegistroAuditoria.objects.get(
            accion=RegistroAuditoria.Accion.RESTABLECER_PASSWORD
        )
        self.assertNotIn(temporal, registro.detalle)

    def test_usuario_cambia_su_password_y_se_limpia_el_flag(self):
        response = self.crear_usuario_api()
        user = User.objects.get(pk=response.data['id'])
        client = self.api_client(user)

        response = client.post(
            '/api/auth/cambiar-password/',
            {
                'password_actual': 'Temporal12345',
                'password_nueva': 'NuevaClave2026',
                'password_confirmacion': 'NuevaClave2026',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertFalse(user.debe_cambiar_password)
        self.assertTrue(user.check_password('NuevaClave2026'))
        self.assertTrue(
            RegistroAuditoria.objects.filter(
                accion=RegistroAuditoria.Accion.CAMBIAR_PASSWORD, objetivo=user
            ).exists()
        )

    def test_cambio_de_password_rechaza_actual_incorrecta_o_confirmacion_distinta(self):
        response = self.crear_usuario_api()
        user = User.objects.get(pk=response.data['id'])
        client = self.api_client(user)

        response = client.post(
            '/api/auth/cambiar-password/',
            {
                'password_actual': 'Incorrecta123',
                'password_nueva': 'NuevaClave2026',
                'password_confirmacion': 'NuevaClave2026',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 400)

        response = client.post(
            '/api/auth/cambiar-password/',
            {
                'password_actual': 'Temporal12345',
                'password_nueva': 'NuevaClave2026',
                'password_confirmacion': 'OtraClave2026',
            },
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('password_confirmacion', response.data)

    def test_permisos_devuelve_matriz_por_rol(self):
        response = self.client_admin.get('/api/auth/permisos/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['roles']), len(User.Rol.values))
        claves = {accion['clave'] for accion in response.data['acciones']}
        self.assertIn('administrar-usuarios', claves)

        administrar = next(
            accion
            for accion in response.data['acciones']
            if accion['clave'] == 'administrar-usuarios'
        )
        self.assertEqual(administrar['roles'], [User.Rol.ADMIN])
        self.assertTrue(all(isinstance(rol, str) for rol in administrar['roles']))

    def test_auditoria_filtra_por_accion_y_acepta_fechas_invalidas(self):
        self.crear_usuario_api()

        response = self.client_admin.get(
            '/api/auth/auditoria/', {'accion': RegistroAuditoria.Accion.CREAR_USUARIO}
        )
        self.assertEqual(response.status_code, 200)
        self.assertGreaterEqual(response.data['count'], 1)
        self.assertEqual(
            {item['accion'] for item in response.data['results']},
            {RegistroAuditoria.Accion.CREAR_USUARIO},
        )

        response = self.client_admin.get(
            '/api/auth/auditoria/', {'desde': 'no-es-fecha', 'hasta': '2026-13-99'}
        )
        self.assertEqual(response.status_code, 200)

    def test_auditoria_es_solo_lectura(self):
        self.crear_usuario_api()

        response = self.client_admin.post(
            '/api/auth/auditoria/',
            {'accion': RegistroAuditoria.Accion.CREAR_USUARIO},
            format='json',
        )
        self.assertEqual(response.status_code, 405)
