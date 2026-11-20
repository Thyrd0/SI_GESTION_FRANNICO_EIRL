import uuid
from datetime import datetime, timedelta

from rest_framework import mixins, viewsets, status
from rest_framework.exceptions import ValidationError
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.utils import timezone
from .carga_inicial import MOTIVO_CARGA_INICIAL, carga_inicial_registrada
from .models import MovimientoInventario, Prestamo
from .serializers import (
    MovimientoInventarioSerializer,
    PrestamoSerializer,
    StockResumenSerializer,
    CargaInicialSerializer,
)
from apps.productos.models import Producto
from apps.usuarios.models import User
from apps.ventas.models import Venta
from apps.usuarios.permissions import (
    IsAdmin,
    IsAdminOrAlmacenOrChofer,
    IsAdminOrRepartidor,
    PuedeDevolverPrestamo,
)


class MovimientoInventarioViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    """
    Movimientos de inventario de solo crear/leer.

    No se permite PUT/PATCH/DELETE: el stock se corrige con un nuevo movimiento
    de AJUSTE con motivo, nunca editando el historial (§16 del contexto).
    """
    queryset = MovimientoInventario.objects.select_related('producto', 'usuario').all().order_by('-fecha_hora')
    serializer_class = MovimientoInventarioSerializer

    def get_permissions(self):
        # RN-11: almacén y chofer registran entradas/salidas; el dueño también.
        if self.action == 'create':
            return [IsAdminOrAlmacenOrChofer()]
        return super().get_permissions()

    def get_queryset(self):
        qs = super().get_queryset()
        producto_id = self.request.query_params.get('producto')
        tipo = self.request.query_params.get('tipo')
        estado_balon = self.request.query_params.get('estado')
        if producto_id:
            qs = qs.filter(producto_id=producto_id)
        if tipo:
            qs = qs.filter(tipo_movimiento=tipo)
        if estado_balon:
            qs = qs.filter(estado_balon=estado_balon)
        return qs

    def perform_create(self, serializer):
        # Asigna el usuario autenticado automáticamente si está logueado
        usuario = self.request.user if self.request.user.is_authenticated else None
        with transaction.atomic():
            serializer.save(usuario=usuario)


class PrestamoViewSet(mixins.CreateModelMixin, viewsets.ReadOnlyModelViewSet):
    """
    Préstamos de solo crear/leer (+ acción ``devolver``).

    No se permite PUT/PATCH/DELETE: un préstamo se cierra con ``devolver`` para
    conservar el historial y generar el movimiento de vacíos correspondiente.
    """
    queryset = Prestamo.objects.select_related('cliente', 'producto', 'repartidor').all().order_by('-fecha_prestamo')
    serializer_class = PrestamoSerializer

    def get_permissions(self):
        if self.action == 'create':
            return [IsAdminOrRepartidor()]
        if self.action == 'devolver':
            return [PuedeDevolverPrestamo()]
        return super().get_permissions()

    def get_queryset(self):
        qs = super().get_queryset()
        # RF-SEG-02: el repartidor solo consulta los préstamos que le corresponden.
        if getattr(self.request.user, 'rol', None) == User.Rol.REPARTIDOR:
            qs = qs.filter(repartidor=self.request.user)
        estado = self.request.query_params.get('estado')
        cliente_id = self.request.query_params.get('cliente')
        producto_id = self.request.query_params.get('producto')
        repartidor_id = self.request.query_params.get('repartidor')
        vencidos = self.request.query_params.get('vencidos')

        if estado:
            qs = qs.filter(estado=estado.upper())
        if cliente_id:
            qs = qs.filter(cliente_id=cliente_id)
        if producto_id:
            qs = qs.filter(producto_id=producto_id)
        if repartidor_id:
            qs = qs.filter(repartidor_id=repartidor_id)
        if vencidos in ['true', '1']:
            hoy = timezone.now().date()
            qs = qs.filter(estado='ACTIVO', fecha_compromiso_devolucion__lt=hoy)
        return qs

    def perform_create(self, serializer):
        # El repartidor es siempre el propio usuario al registrar desde el celular.
        # El dueño puede designar al repartidor responsable (validado en el serializer).
        if self.request.user.rol == User.Rol.REPARTIDOR:
            repartidor = self.request.user
        else:
            repartidor = serializer.validated_data.get('repartidor')
            if repartidor is None:
                raise ValidationError(
                    {'repartidor': 'Debe indicar el repartidor responsable del préstamo.'}
                )
        # La creación ya incluye transaction.atomic() y el movimiento de descuento en Prestamo.save()
        serializer.save(repartidor=repartidor)

    @action(detail=True, methods=['post'], url_path='devolver')
    def devolver(self, request, pk=None):
        """
        POST /api/inventario/prestamos/{id}/devolver/
        Registra la devolución de los balones prestados:
        - Cambia el estado del préstamo a DEVUELTO.
        - Genera un MovimientoInventario tipo DEVOLUCION (aumenta vacíos).
        """
        prestamo = self.get_object()

        if prestamo.estado == Prestamo.EstadoPrestamo.DEVUELTO:
            return Response(
                {
                    'error': f'El préstamo #{prestamo.id} ya fue devuelto con fecha {prestamo.fecha_devolucion}.'
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        usuario = request.user if request.user.is_authenticated else None
        producto_devuelto = None
        producto_id = request.data.get('producto_devuelto')
        if producto_id:
            try:
                producto_devuelto = Producto.objects.get(pk=producto_id)
            except (Producto.DoesNotExist, TypeError, ValueError):
                return Response({'error': 'El producto devuelto no existe.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            movimiento = prestamo.registrar_devolucion(
                usuario=usuario, producto_devuelto=producto_devuelto
            )
            return Response(
                {
                    'mensaje': f'Devolución registrada exitosamente. {prestamo.cantidad} balones vacíos ingresados al almacén.',
                    'prestamo': PrestamoSerializer(prestamo).data,
                    'movimiento_id': movimiento.id,
                    'stock_actual_vacios': movimiento.producto.stock_vacios
                },
                status=status.HTTP_200_OK
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


class StockAPIView(APIView):
    """
    GET /api/inventario/stock/
    
    Devuelve un resumen consolidado del inventario de balones:
    - Agrupado por producto: Marca, Tipo, Tamaño, Precio, Llenos, Vacíos y Prestados.
    - Totales globales: Total Llenos, Total Vacíos, Total Prestados y Gran Total.
    """
    def get(self, request, *args, **kwargs):
        productos = Producto.objects.filter(activo=True).order_by('marca', 'tamano', 'tipo_balon')
        
        items = []
        total_llenos = 0
        total_vacios = 0
        total_prestados = 0

        for prod in productos:
            llenos = prod.stock_llenos
            vacios = prod.stock_vacios
            prestados = prod.stock_prestados
            total_producto = llenos + vacios + prestados

            total_llenos += llenos
            total_vacios += vacios
            total_prestados += prestados

            items.append({
                'producto_id': prod.id,
                'nombre': prod.nombre,
                'marca': prod.marca,
                'tipo_balon': prod.tipo_balon,
                'tamano': prod.tamano,
                'precio_actual': prod.precio_actual,
                'llenos': llenos,
                'vacios': vacios,
                'prestados': prestados,
                'total': total_producto,
            })

        data = {
            'totales_globales': {
                'total_llenos': total_llenos,
                'total_vacios': total_vacios,
                'total_prestados': total_prestados,
                'gran_total': total_llenos + total_vacios + total_prestados,
            },
            'productos': items,
        }

        serializer = StockResumenSerializer(data)
        return Response(serializer.data, status=status.HTTP_200_OK)


class CargaInicialAPIView(APIView):
    """
    GET  /api/inventario/carga-inicial/ → estado de la marca única (RN-09).
    POST /api/inventario/carga-inicial/ → siembra el stock de apertura, los
    préstamos vigentes y las deudas abiertas, una sola vez (B-07).
    """

    permission_classes = (IsAdmin,)

    def get(self, request, *args, **kwargs):
        registrada = carga_inicial_registrada()
        return Response(
            {
                'registrada': registrada,
                'mensaje': (
                    'La carga inicial ya fue registrada; no se puede repetir.'
                    if registrada
                    else 'La carga inicial aún no ha sido registrada.'
                ),
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request, *args, **kwargs):
        serializer = CargaInicialSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data
        usuario = request.user if request.user.is_authenticated else None

        # El guard vive dentro de la transacción: dos envíos simultáneos no
        # deben duplicar el stock de apertura.
        with transaction.atomic():
            if carga_inicial_registrada():
                return Response(
                    {
                        'error': 'La carga inicial ya fue registrada. No se puede repetir para evitar duplicar stock.',
                        'registrada': True,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            for item in datos['items']:
                producto = item['producto']
                if item['llenos']:
                    MovimientoInventario.objects.create(
                        producto=producto,
                        tipo_movimiento=MovimientoInventario.TipoMovimiento.INGRESO,
                        estado_balon=MovimientoInventario.EstadoBalon.LLENO,
                        cantidad=item['llenos'],
                        usuario=usuario,
                        motivo=f'{MOTIVO_CARGA_INICIAL} - llenos',
                    )
                if item['vacios']:
                    MovimientoInventario.objects.create(
                        producto=producto,
                        tipo_movimiento=MovimientoInventario.TipoMovimiento.INGRESO,
                        estado_balon=MovimientoInventario.EstadoBalon.VACIO,
                        cantidad=item['vacios'],
                        usuario=usuario,
                        motivo=f'{MOTIVO_CARGA_INICIAL} - vacíos',
                    )

            prestamos_a_crear = []
            for item in datos.get('prestamos', []):
                cliente = item['cliente']
                producto = item['producto']

                fecha_prestamo = item.get('fecha_prestamo')
                if fecha_prestamo:
                    fecha_prestamo = timezone.make_aware(
                        datetime.combine(fecha_prestamo, datetime.min.time())
                    )
                else:
                    fecha_prestamo = timezone.now()
                compromiso = item.get('fecha_compromiso_devolucion') or (
                    fecha_prestamo.date() + timedelta(days=7)
                )

                # bulk_create evita el save() que generaría un movimiento PRESTAMO:
                # esos balones ya están incluidos en el stock inicial.
                prestamos_a_crear.append(
                    Prestamo(
                        cliente=cliente,
                        producto=producto,
                        cantidad=item['cantidad'],
                        repartidor=usuario,
                        fecha_prestamo=fecha_prestamo,
                        fecha_compromiso_devolucion=compromiso,
                        estado=Prestamo.EstadoPrestamo.ACTIVO,
                        es_saldo_inicial=True,
                    )
                )
            if prestamos_a_crear:
                Prestamo.objects.bulk_create(prestamos_a_crear)

            deudas_a_crear = []
            for deuda in datos.get('deudas', []):
                deudas_a_crear.append(
                    Venta(
                        cliente=deuda['cliente'],
                        repartidor=usuario if getattr(usuario, 'rol', None) == User.Rol.REPARTIDOR else None,
                        total=deuda['monto'],
                        saldo_pendiente=deuda['monto'],
                        estado=Venta.Estado.FIADA,
                        fecha_compromiso_pago=deuda.get('fecha_compromiso_pago'),
                        observaciones=deuda.get('observacion') or None,
                        es_saldo_inicial=True,
                        client_uuid=f"deuda-inicial-{uuid.uuid4()}",
                    )
                )
            if deudas_a_crear:
                Venta.objects.bulk_create(deudas_a_crear)

        return Response(
            {
                'mensaje': 'Carga inicial registrada correctamente.',
                'productos': len(datos['items']),
                'prestamos': len(prestamos_a_crear),
                'deudas': len(deudas_a_crear),
            },
            status=status.HTTP_201_CREATED,
        )
