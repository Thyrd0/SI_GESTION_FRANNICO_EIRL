from datetime import timedelta
from decimal import Decimal
from threading import Barrier, Thread

from django.db import close_old_connections, connections
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from apps.clientes.models import Cliente
from apps.usuarios.models import User

from .models import Pago, Venta
from .services import generar_cierre, registrar_pago


class VentasTestMixin:
    """Datos mínimos compartidos por las pruebas de cobros y cierres."""

    def crear_usuarios(self):
        self.admin = User.objects.create_user(
            username='admin-test', password='clave-de-prueba', rol=User.Rol.ADMIN
        )
        self.secretaria = User.objects.create_user(
            username='secretaria-test', password='clave-de-prueba', rol=User.Rol.SECRETARIA
        )
        self.repartidor = User.objects.create_user(
            username='repartidor-test', password='clave-de-prueba', rol=User.Rol.REPARTIDOR
        )
        self.otro_repartidor = User.objects.create_user(
            username='otro-repartidor-test', password='clave-de-prueba', rol=User.Rol.REPARTIDOR
        )
        self.almacen = User.objects.create_user(
            username='almacen-test', password='clave-de-prueba', rol=User.Rol.ALMACEN
        )
        self.chofer = User.objects.create_user(
            username='chofer-test', password='clave-de-prueba', rol=User.Rol.CHOFER
        )

    def crear_cliente(self, nombre='Cliente de prueba', documento='12345678'):
        return Cliente.objects.create(nombre=nombre, documento=documento)

    def crear_venta(self, *, cliente=None, repartidor=None, total='50.00', estado=Venta.Estado.FIADA):
        total = Decimal(total)
        return Venta.objects.create(
            cliente=cliente or self.cliente,
            repartidor=repartidor,
            total=total,
            saldo_pendiente=Decimal('0.00') if estado == Venta.Estado.PAGADA else total,
            estado=estado,
            es_saldo_inicial=True,
        )

    def api_client(self, usuario=None):
        client = APIClient()
        if usuario is not None:
            client.force_authenticate(user=usuario)
        return client


class RegistrarPagoServiceTests(VentasTestMixin, TestCase):
    """Reglas del servicio de cobros, sin pasar por HTTP."""

    def setUp(self):
        self.crear_usuarios()
        self.cliente = self.crear_cliente()
        self.venta = self.crear_venta(repartidor=self.repartidor)

    def cobrar(self, *, monto='20.00', metodo=Pago.Metodo.EFECTIVO, vales=0, client_uuid=None, usuario=None):
        return registrar_pago(
            self.venta.id,
            usuario or self.admin,
            metodo=metodo,
            monto=Decimal(monto) if metodo != Pago.Metodo.FISE else None,
            vales=vales,
            client_uuid=client_uuid,
        )

    def test_mismo_uuid_devuelve_el_pago_existente(self):
        primero, _ = self.cobrar(client_uuid='cobro-doble-toque')
        segundo, _ = self.cobrar(client_uuid='cobro-doble-toque')

        self.assertEqual(primero[0].id, segundo[0].id)
        self.assertEqual(Pago.objects.count(), 1)

        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('30.00'))
        self.assertEqual(self.venta.estado, Venta.Estado.PARCIAL)

    def test_uuid_distinto_registra_un_pago_nuevo(self):
        self.cobrar(client_uuid='cobro-uno')
        self.cobrar(client_uuid='cobro-dos')

        self.venta.refresh_from_db()
        self.assertEqual(Pago.objects.count(), 2)
        self.assertEqual(self.venta.saldo_pendiente, Decimal('10.00'))

    def test_reintento_tras_pagar_todo_no_falla_por_saldo(self):
        self.cobrar(monto='50.00', client_uuid='cobro-total')
        pagos, venta = self.cobrar(monto='50.00', client_uuid='cobro-total')

        self.assertEqual(Pago.objects.count(), 1)
        self.assertEqual(venta.saldo_pendiente, Decimal('0.00'))
        self.assertEqual(venta.estado, Venta.Estado.PAGADA)
        self.assertEqual(pagos[0].monto, Decimal('50.00'))

    def test_fise_con_dos_vales_crea_un_pago_por_vale(self):
        pagos, venta = self.cobrar(metodo=Pago.Metodo.FISE, vales=2, client_uuid='vales-dos')

        self.assertEqual(len(pagos), 2)
        self.assertEqual(
            list(Pago.objects.filter(metodo=Pago.Metodo.FISE).values_list('monto', flat=True)),
            [Decimal('20.00'), Decimal('20.00')],
        )
        self.assertEqual(venta.saldo_pendiente, Decimal('10.00'))
        self.assertTrue(
            all(pago.estado_conciliacion == Pago.Conciliacion.PENDIENTE for pago in pagos)
        )

    def test_fise_reintento_no_duplica_los_vales(self):
        self.cobrar(metodo=Pago.Metodo.FISE, vales=2, client_uuid='vales-idempotente')
        self.cobrar(metodo=Pago.Metodo.FISE, vales=2, client_uuid='vales-idempotente')

        self.assertEqual(Pago.objects.filter(metodo=Pago.Metodo.FISE).count(), 2)
        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('10.00'))

    def test_fise_no_supera_el_saldo_con_la_suma_de_vales(self):
        with self.assertRaisesMessage(ValueError, 'supera el saldo pendiente'):
            self.cobrar(metodo=Pago.Metodo.FISE, vales=3)

        self.assertEqual(Pago.objects.count(), 0)

    def test_sobrepago_no_crea_pago(self):
        with self.assertRaisesMessage(ValueError, 'supera el saldo pendiente'):
            self.cobrar(monto='50.01')

        self.assertEqual(Pago.objects.count(), 0)
        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('50.00'))

    def test_monto_negativo_o_cero_es_rechazado(self):
        for monto in ('0.00', '-1.00'):
            with self.subTest(monto=monto):
                with self.assertRaisesMessage(ValueError, 'mayor a cero'):
                    self.cobrar(monto=monto)

        self.assertEqual(Pago.objects.count(), 0)

    def test_uuid_usado_en_otra_venta_no_mezcla_cobros(self):
        otra_venta = self.crear_venta(total='30.00')
        self.cobrar(client_uuid='cobro-compartido')

        with self.assertRaisesMessage(ValueError, 'otro cobro'):
            registrar_pago(
                otra_venta.id,
                self.admin,
                metodo=Pago.Metodo.EFECTIVO,
                monto=Decimal('10.00'),
                client_uuid='cobro-compartido',
            )

    def test_venta_anulada_rechaza_pagos(self):
        self.venta.anular('Error de carga', usuario=self.admin)

        with self.assertRaisesMessage(ValueError, 'venta anulada'):
            self.cobrar(monto='10.00')

        self.assertEqual(Pago.objects.count(), 0)


class VentaAnuladaTests(VentasTestMixin, TestCase):
    """ANULADA sigue siendo un estado con uso real, no un resto muerto."""

    def setUp(self):
        self.crear_usuarios()
        self.cliente = self.crear_cliente()

    def test_anular_marca_estado_y_auditoria(self):
        venta = self.crear_venta(repartidor=self.repartidor)

        venta.anular('Pedido duplicado', usuario=self.admin)
        venta.refresh_from_db()

        self.assertEqual(venta.estado, Venta.Estado.ANULADA)
        self.assertEqual(venta.motivo_anulacion, 'Pedido duplicado')
        self.assertEqual(venta.anulada_por, self.admin)
        self.assertIsNotNone(venta.fecha_anulacion)

    def test_anular_venta_con_pagos_es_rechazado(self):
        venta = self.crear_venta(repartidor=self.repartidor)
        registrar_pago(
            venta.id, self.admin, metodo=Pago.Metodo.EFECTIVO, monto=Decimal('10.00')
        )

        with self.assertRaisesMessage(ValueError, 'pagos recibidos'):
            venta.anular('Intento inválido', usuario=self.admin)

        venta.refresh_from_db()
        self.assertNotEqual(venta.estado, Venta.Estado.ANULADA)

    def test_anular_por_http_solo_lo_hace_el_dueno(self):
        venta = self.crear_venta(repartidor=self.repartidor)
        url = f'/api/ventas/ventas/{venta.id}/anular/'

        respuesta = self.api_client(self.secretaria).post(url, {'motivo': 'Duplicado'}, format='json')
        self.assertEqual(respuesta.status_code, 403)

        respuesta = self.api_client(self.admin).post(url, {'motivo': 'Duplicado'}, format='json')
        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta.data['estado'], Venta.Estado.ANULADA)

    def test_venta_anulada_no_aparece_en_resumen_ni_estado_cuenta(self):
        activa = self.crear_venta(repartidor=self.repartidor)
        anulada = self.crear_venta(repartidor=self.repartidor, total='30.00')
        anulada.anular('Duplicado', usuario=self.admin)

        resumen = self.api_client(self.admin).get('/api/ventas/ventas/resumen-cobranza/')
        self.assertEqual(resumen.status_code, 200)
        self.assertEqual(Decimal(resumen.data['por_cobrar']), Decimal('50.00'))
        self.assertEqual(resumen.data['ventas_con_saldo'], 1)

        cuenta = self.api_client(self.admin).get(
            f'/api/ventas/ventas/estado-cuenta/?cliente={self.cliente.id}'
        )
        self.assertEqual(cuenta.status_code, 200)
        self.assertEqual([item['id'] for item in cuenta.data['ventas']], [activa.id])


class RegistrarPagoAPITests(VentasTestMixin, TestCase):
    """Contrato HTTP de ``POST /api/ventas/{id}/pagos/`` y roles."""

    def setUp(self):
        self.crear_usuarios()
        self.cliente = self.crear_cliente()
        self.venta = self.crear_venta(repartidor=self.repartidor)

    def url_alias(self, venta=None):
        return f'/api/ventas/{(venta or self.venta).id}/pagos/'

    def url_router(self, venta=None):
        return f'/api/ventas/ventas/{(venta or self.venta).id}/pagos/'

    def test_alias_y_router_registran_el_pago(self):
        for nombre, constructor in (
            ('alias', self.url_alias),
            ('router', self.url_router),
        ):
            with self.subTest(ruta=nombre):
                venta = self.crear_venta(repartidor=self.repartidor)
                respuesta = self.api_client(self.admin).post(
                    constructor(venta),
                    {'metodo': 'EFECTIVO', 'monto': '5.00'},
                    format='json',
                )

                self.assertEqual(respuesta.status_code, 201)
                self.assertEqual(Decimal(respuesta.data['pago']['monto']), Decimal('5.00'))
                self.assertEqual(len(respuesta.data['pagos']), 1)
                self.assertEqual(
                    Decimal(respuesta.data['venta']['saldo_pendiente']), Decimal('45.00')
                )

    def test_sobrepago_devuelve_400_y_no_registra_pago(self):
        respuesta = self.api_client(self.admin).post(
            self.url_router(),
            {'metodo': 'EFECTIVO', 'monto': '9999.00'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 400)
        self.assertIn('supera el saldo pendiente', respuesta.data['error'])
        self.assertEqual(Pago.objects.count(), 0)

        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('50.00'))

    def test_monto_negativo_o_cero_devuelve_400(self):
        for monto in ('0', '-1.00'):
            with self.subTest(monto=monto):
                respuesta = self.api_client(self.admin).post(
                    self.url_alias(),
                    {'metodo': 'EFECTIVO', 'monto': monto},
                    format='json',
                )
                self.assertEqual(respuesta.status_code, 400)

        self.assertEqual(Pago.objects.count(), 0)

    def test_fise_con_dos_vales_crea_dos_pagos_y_permite_conciliar(self):
        respuesta = self.api_client(self.admin).post(
            self.url_alias(),
            {'metodo': 'FISE', 'vales': 2, 'client_uuid': 'fise-dos-vales'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 201)
        self.assertEqual(len(respuesta.data['pagos']), 2)
        self.assertEqual(
            [Decimal(pago['monto']) for pago in respuesta.data['pagos']],
            [Decimal('20.00'), Decimal('20.00')],
        )
        self.assertTrue(
            all(
                pago['estado_conciliacion'] == Pago.Conciliacion.PENDIENTE
                for pago in respuesta.data['pagos']
            )
        )
        self.assertEqual(Decimal(respuesta.data['venta']['saldo_pendiente']), Decimal('10.00'))

        bandeja = self.api_client(self.admin).get('/api/ventas/pagos/')
        self.assertEqual(bandeja.status_code, 200)
        self.assertEqual(len(bandeja.data['results']), 2)
        self.assertTrue(all(pago['metodo'] == 'FISE' for pago in bandeja.data['results']))

        conciliar = self.api_client(self.admin).post(
            f"/api/ventas/pagos/{respuesta.data['pago']['id']}/conciliar/",
            {},
            format='json',
        )
        self.assertEqual(conciliar.status_code, 200)
        self.assertEqual(conciliar.data['estado_conciliacion'], Pago.Conciliacion.CONCILIADO)
        self.assertEqual(conciliar.data['conciliado_por_nombre'], 'admin-test')

    def test_doble_envio_con_el_mismo_uuid_no_duplica_el_pago(self):
        payload = {'metodo': 'EFECTIVO', 'monto': '20.00', 'client_uuid': 'doble-toque-http'}

        primero = self.api_client(self.admin).post(self.url_alias(), payload, format='json')
        segundo = self.api_client(self.admin).post(self.url_alias(), payload, format='json')

        self.assertEqual(primero.status_code, 201)
        self.assertEqual(segundo.status_code, 201)
        self.assertEqual(primero.data['pago']['id'], segundo.data['pago']['id'])
        self.assertEqual(Pago.objects.count(), 1)

        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('30.00'))

    def test_doble_envio_fise_no_duplica_los_vales(self):
        payload = {'metodo': 'FISE', 'vales': 2, 'client_uuid': 'doble-toque-fise'}

        primero = self.api_client(self.admin).post(self.url_alias(), payload, format='json')
        segundo = self.api_client(self.admin).post(self.url_alias(), payload, format='json')

        self.assertEqual(primero.status_code, 201)
        self.assertEqual(segundo.status_code, 201)
        self.assertEqual(Pago.objects.filter(metodo=Pago.Metodo.FISE).count(), 2)

        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('10.00'))

    def test_permisos_por_rol(self):
        for usuario in (self.admin, self.repartidor):
            with self.subTest(rol=usuario.rol):
                venta = self.crear_venta(repartidor=self.repartidor)
                respuesta = self.api_client(usuario).post(
                    self.url_alias(venta),
                    {'metodo': 'EFECTIVO', 'monto': '1.00'},
                    format='json',
                )
                self.assertEqual(respuesta.status_code, 201)

        for usuario in (self.secretaria, self.almacen, self.chofer):
            with self.subTest(rol=usuario.rol):
                respuesta = self.api_client(usuario).post(
                    self.url_alias(),
                    {'metodo': 'EFECTIVO', 'monto': '1.00'},
                    format='json',
                )
                self.assertEqual(respuesta.status_code, 403)

        respuesta = self.api_client().post(
            self.url_alias(),
            {'metodo': 'EFECTIVO', 'monto': '1.00'},
            format='json',
        )
        self.assertIn(respuesta.status_code, (401, 403))

    def test_repartidor_no_cobra_una_venta_ajena(self):
        venta_ajena = self.crear_venta(repartidor=self.otro_repartidor)

        respuesta = self.api_client(self.repartidor).post(
            self.url_alias(venta_ajena),
            {'metodo': 'EFECTIVO', 'monto': '10.00'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 404)
        self.assertEqual(Pago.objects.count(), 0)

    def test_repartidor_cobra_su_propia_venta(self):
        respuesta = self.api_client(self.repartidor).post(
            self.url_alias(),
            {'metodo': 'EFECTIVO', 'monto': '10.00'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 201)

    def test_conciliar_fise_solo_lo_hace_el_dueno(self):
        respuesta = self.api_client(self.admin).post(
            self.url_alias(),
            {'metodo': 'FISE', 'vales': 1},
            format='json',
        )
        pago_id = respuesta.data['pago']['id']
        url = f'/api/ventas/pagos/{pago_id}/conciliar/'

        self.assertEqual(self.api_client(self.secretaria).post(url, {}, format='json').status_code, 403)

        respuesta = self.api_client(self.admin).post(url, {}, format='json')
        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta.data['estado_conciliacion'], Pago.Conciliacion.CONCILIADO)

    def test_venta_anulada_no_se_puede_cobrar_por_http(self):
        venta = self.crear_venta(repartidor=self.repartidor)
        venta.anular('Duplicado', usuario=self.admin)

        respuesta = self.api_client(self.admin).post(
            self.url_router(venta),
            {'metodo': 'EFECTIVO', 'monto': '10.00'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 400)
        self.assertIn('venta anulada', respuesta.data['error'])

    def test_venta_inexistente_devuelve_404(self):
        respuesta = self.api_client(self.admin).post(
            '/api/ventas/999999/pagos/',
            {'metodo': 'EFECTIVO', 'monto': '10.00'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 404)

    def test_secretaria_no_puede_acceder_a_cobros(self):
        self.crear_venta(repartidor=self.repartidor)

        resumen = self.api_client(self.secretaria).get('/api/ventas/ventas/resumen-cobranza/')
        self.assertEqual(resumen.status_code, 403)

        cuenta = self.api_client(self.secretaria).get(
            f'/api/ventas/ventas/estado-cuenta/?cliente={self.cliente.id}'
        )
        self.assertEqual(cuenta.status_code, 403)

        listado = self.api_client(self.secretaria).get('/api/ventas/ventas/')
        self.assertEqual(listado.status_code, 200)
        self.assertEqual(listado.data['count'], 0)


class CierreCajaTests(VentasTestMixin, TestCase):
    """El cierre atribuye cada cobro a quien lo registró, no al vendedor."""

    def setUp(self):
        self.crear_usuarios()
        self.cliente = self.crear_cliente()
        self.hoy = timezone.localdate()
        self.venta = self.crear_venta(repartidor=self.repartidor)

    def test_cobro_hecho_por_otro_usuario_sale_de_la_caja_del_repartidor(self):
        registrar_pago(
            self.venta.id,
            self.admin,
            metodo=Pago.Metodo.EFECTIVO,
            monto=Decimal('20.00'),
        )

        cierre_repartidor = generar_cierre(
            self.repartidor, self.hoy, efectivo_entregado=Decimal('0.00')
        )
        self.assertEqual(cierre_repartidor.total_ventas, Decimal('50.00'))
        self.assertEqual(cierre_repartidor.total_fiado, Decimal('30.00'))
        self.assertEqual(cierre_repartidor.total_efectivo, Decimal('0.00'))
        self.assertEqual(cierre_repartidor.diferencia, Decimal('0.00'))

        cierre_admin = generar_cierre(self.admin, self.hoy, efectivo_entregado=Decimal('20.00'))
        self.assertEqual(cierre_admin.total_ventas, Decimal('0.00'))
        self.assertEqual(cierre_admin.total_fiado, Decimal('0.00'))
        self.assertEqual(cierre_admin.total_efectivo, Decimal('20.00'))
        self.assertEqual(cierre_admin.diferencia, Decimal('0.00'))

    def test_cierre_incluye_los_vales_fise_pendientes(self):
        pagos, _ = registrar_pago(
            self.venta.id,
            self.repartidor,
            metodo=Pago.Metodo.FISE,
            vales=2,
        )

        cierre = generar_cierre(self.repartidor, self.hoy)
        self.assertEqual(cierre.total_fise_pendiente, Decimal('40.00'))
        self.assertEqual(cierre.total_efectivo, Decimal('0.00'))

        pagos[0].conciliar(self.admin)
        cierre = generar_cierre(self.repartidor, self.hoy)
        self.assertEqual(cierre.total_fise_pendiente, Decimal('20.00'))

    def test_venta_anulada_no_entra_en_el_cierre(self):
        anulada = self.crear_venta(repartidor=self.repartidor, total='30.00')
        anulada.anular('Duplicado', usuario=self.admin)

        cierre = generar_cierre(self.repartidor, self.hoy, efectivo_entregado=Decimal('0.00'))
        self.assertEqual(cierre.total_ventas, self.venta.total)
        self.assertEqual(cierre.total_fiado, self.venta.saldo_pendiente)

    def test_dueno_filtra_cierres_por_fecha(self):
        generar_cierre(self.repartidor, self.hoy)
        generar_cierre(self.repartidor, self.hoy - timedelta(days=1))

        respuesta = self.api_client(self.admin).get(
            '/api/reparto/cierres/',
            {'fecha': self.hoy.isoformat()},
        )

        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta.data['count'], 1)
        self.assertEqual(respuesta.data['results'][0]['fecha'], self.hoy.isoformat())

    def test_usuario_de_almacen_no_puede_consultar_cierres(self):
        generar_cierre(self.repartidor, self.hoy)

        respuesta = self.api_client(self.almacen).get('/api/reparto/cierres/')

        self.assertEqual(respuesta.status_code, 403)

    def test_dueno_concilia_efectivo_y_se_calcula_diferencia(self):
        registrar_pago(
            self.venta.id,
            self.repartidor,
            metodo=Pago.Metodo.EFECTIVO,
            monto=Decimal('20.00'),
        )
        cierre = generar_cierre(
            self.repartidor,
            self.hoy,
            efectivo_entregado=Decimal('20.00'),
        )

        respuesta = self.api_client(self.admin).post(
            f'/api/reparto/cierres/{cierre.id}/conciliar/',
            {'efectivo_entregado': '15.00', 'observaciones': 'Faltan cinco soles'},
            format='json',
        )

        self.assertEqual(respuesta.status_code, 200)
        self.assertEqual(respuesta.data['estado'], 'CONCILIADO')
        self.assertEqual(Decimal(respuesta.data['efectivo_entregado']), Decimal('15.00'))
        self.assertEqual(Decimal(respuesta.data['diferencia']), Decimal('-5.00'))
        self.assertEqual(respuesta.data['observaciones'], 'Faltan cinco soles')


class RegistrarPagoConcurrenciaTests(VentasTestMixin, TransactionTestCase):
    """Dos cobros simultáneos no pueden superar el saldo.

    Se usa ``TransactionTestCase`` porque ``select_for_update`` necesita
    transacciones reales y concurrencia entre conexiones; un ``TestCase``
    envuelve la prueba en una sola transacción y no ejercita el bloqueo.
    """

    def setUp(self):
        self.crear_usuarios()
        self.cliente = self.crear_cliente()
        self.venta = self.crear_venta(repartidor=self.repartidor)

    @skipUnlessDBFeature('has_select_for_update')
    def test_dos_cobros_simultaneos_no_superan_el_saldo(self):
        barrera = Barrier(2)
        resultados = []

        def cobrar():
            close_old_connections()
            try:
                usuario = User.objects.get(pk=self.admin.pk)
                barrera.wait(timeout=10)
                pagos, _ = registrar_pago(
                    self.venta.id,
                    usuario,
                    metodo=Pago.Metodo.EFECTIVO,
                    monto=Decimal('30.00'),
                )
                resultados.append(('ok', pagos[0].id))
            except Exception as exc:  # noqa: BLE001 - se inspecciona el resultado
                resultados.append(('error', str(exc)))
            finally:
                connections.close_all()

        hilos = [Thread(target=cobrar) for _ in range(2)]
        for hilo in hilos:
            hilo.start()
        for hilo in hilos:
            hilo.join(timeout=20)

        self.assertFalse(any(hilo.is_alive() for hilo in hilos))
        self.assertEqual(len(resultados), 2)
        exitos = [resultado for resultado in resultados if resultado[0] == 'ok']
        errores = [resultado for resultado in resultados if resultado[0] == 'error']
        self.assertEqual(len(exitos), 1, resultados)
        self.assertEqual(len(errores), 1, resultados)
        self.assertIn('supera el saldo pendiente', errores[0][1])

        self.assertEqual(Pago.objects.count(), 1)
        self.venta.refresh_from_db()
        self.assertEqual(self.venta.saldo_pendiente, Decimal('20.00'))
