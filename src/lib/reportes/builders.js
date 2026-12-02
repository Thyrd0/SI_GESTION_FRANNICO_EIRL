import { money, number } from '../format'
import { daysBetween, parseISODate, startOfToday } from '../dates'
import {
  BUCKETS_ANTIGUEDAD,
  STOCK_MINIMO,
  agrupar,
  bucketAntiguedad,
  columna as col,
  datePart,
  diasAtrasoPrestamo,
  diasAtrasoVenta,
  etiquetaPeriodo,
  clavePeriodo,
  num,
  ordenar,
  pagosDeVenta,
  pagosEnPeriodo,
  seccion,
  suma,
} from './data'

const kpi = (label, value, note = '') => ({ label, value, note })
const nombreVenta = (venta) => `V-${venta.id}`
const nombreCliente = (cliente) => cliente || 'Cliente ocasional'

function toros(ventas) {
  return suma(ventas, (venta) => venta.total)
}

function cobrado(ventas) {
  return suma(ventas, (venta) => venta.pagado)
}

function saldo(ventas) {
  return suma(ventas, (venta) => venta.saldo)
}

function ticket(ventas) {
  return ventas.length ? toros(ventas) / ventas.length : 0
}

function construir(id, titulo, descripcion, kpis, sections, notes = []) {
  return { id, title: titulo, description: descripcion, kpis, sections, notes }
}

function buildResumen(data) {
  const { ventas, ventasHasta, valesHasta, prestamos, movimientos, pedidos, products } = data
  const activos = prestamos.filter((prestamo) => prestamo.estado === 'ACTIVO')
  const vencidos = activos.filter((prestamo) => diasAtrasoPrestamo(prestamo) > 0)
  const balonesVencidos = suma(vencidos, (prestamo) => prestamo.cantidad)
  const pendientesFise = valesHasta.filter((vale) => vale.estado === 'pendiente')
  const stockBajo = products.filter(
    (producto) => producto.activo && num(producto.stockLlenos) <= STOCK_MINIMO,
  )
  const deudas = ventasHasta.filter((venta) => num(venta.saldo) > 0)
  const fiadosVencidos = deudas.filter((venta) => diasAtrasoVenta(venta) > 0)
  const pagos = pagosEnPeriodo(ventasHasta, data.filtros.desde, data.filtros.hasta)

  const indicadores = [
    { concepto: 'Ventas del periodo', valor: money(toros(ventas)), detalle: `${number(ventas.length)} ventas registradas` },
    { concepto: 'Cobros del periodo', valor: money(suma(pagos, (pago) => pago.monto)), detalle: `${number(pagos.length)} pagos registrados` },
    { concepto: 'Saldo por cobrar', valor: money(saldo(deudas)), detalle: `${number(deudas.length)} ventas con deuda hasta la fecha de corte` },
    { concepto: 'Préstamos vencidos', valor: `${number(vencidos.length)} préstamos`, detalle: `${number(balonesVencidos)} balones por recuperar` },
    { concepto: 'Vales FISE pendientes', valor: money(suma(pendientesFise, (vale) => vale.monto)), detalle: `${number(pendientesFise.length)} vales por conciliar` },
    { concepto: 'Stock bajo', valor: `${number(stockBajo.length)} productos`, detalle: `${STOCK_MINIMO} llenos o menos (RN-21)` },
    { concepto: 'Pedidos no entregados', valor: `${number(pedidos.filter((p) => p.estado === 'no-entregado').length)} pedidos`, detalle: 'Requieren gestión de reparto' },
    { concepto: 'Movimientos de balones', valor: `${number(movimientos.length)} registros`, detalle: 'Entradas, salidas, ventas y devoluciones del periodo' },
  ]

  const alertas = []
  vencidos.forEach((prestamo) => {
    alertas.push({
      prioridad: 'Alta',
      tipo: 'Préstamo vencido',
      origen: nombreCliente(prestamo.cliente),
      detalle: `${prestamo.productoNombre} · ${prestamo.repartidor || 'Sin repartidor'}`,
      magnitud: `${number(prestamo.cantidad)} balón(es)`,
      dias: diasAtrasoPrestamo(prestamo),
    })
  })
  fiadosVencidos.forEach((venta) => {
    alertas.push({
      prioridad: 'Alta',
      tipo: 'Fiado vencido',
      origen: nombreCliente(venta.cliente),
      detalle: `${nombreVenta(venta)} · ${venta.repartidor || 'Sin repartidor'}`,
      magnitud: money(venta.saldo),
      dias: diasAtrasoVenta(venta),
    })
  })
  pendientesFise.forEach((vale) => {
    const dias = Math.max(0, daysBetween(parseISODate(vale.fecha), startOfToday()))
    alertas.push({
      prioridad: 'Media',
      tipo: 'Vale por conciliar',
      origen: nombreCliente(vale.cliente),
      detalle: `${vale.numero} · ${vale.venta}`,
      magnitud: money(vale.monto),
      dias,
    })
  })
  stockBajo.forEach((producto) => {
    alertas.push({
      prioridad: 'Media',
      tipo: 'Stock bajo',
      origen: `${producto.marca} ${producto.nombre}`,
      detalle: `${producto.tamano || '—'} · ${num(producto.stockLlenos)} llenos`,
      magnitud: `${num(producto.stockLlenos)} llenos`,
      dias: '',
    })
  })

  const porBucket = BUCKETS_ANTIGUEDAD.map((bucket) => {
    const items = deudas.filter((venta) => bucketAntiguedad(diasAtrasoVenta(venta)) === bucket)
    return { bucket, ventas: items.length, monto: saldo(items), clientes: new Set(items.map((v) => v.cliente || v.id)).size }
  })

  return construir(
    'resumen',
    'Resumen ejecutivo',
    'Los saldos y préstamos se calculan hasta la fecha de corte; las ventas y cobros respetan el rango elegido.',
    [
      kpi('Ventas del periodo', money(toros(ventas)), `${number(ventas.length)} ventas`),
      kpi('Por cobrar', money(saldo(deudas)), `${number(deudas.length)} ventas con saldo`),
      kpi('Préstamos vencidos', number(vencidos.length), `${number(balonesVencidos)} balones`),
      kpi('FISE pendiente', money(suma(pendientesFise, (v) => v.monto)), `${number(pendientesFise.length)} vales`),
    ],
    [
      seccion('Indicadores del periodo', [col('concepto', 'Indicador'), col('valor', 'Valor'), col('detalle', 'Detalle')], indicadores),
      seccion(
        'Alertas prioritarias',
        [
          col('prioridad', 'Prioridad'),
          col('tipo', 'Tipo'),
          col('origen', 'Cliente / producto', 'text'),
          col('detalle', 'Detalle', 'text'),
          col('magnitud', 'Monto / balones', 'text'),
          col('dias', 'Días atraso', 'int'),
        ],
        ordenar(alertas, (alerta) => alerta.dias || 0),
        'Ordenado por días de atraso. Las alertas sin atraso corresponden a reposición de stock.',
      ),
      seccion('Antigüedad de la deuda', [col('bucket', 'Antigüedad'), col('clientes', 'Clientes', 'int'), col('ventas', 'Ventas', 'int'), col('monto', 'Saldo', 'money')], porBucket),
    ],
    ['Un préstamo sin fecha compromiso se considera vencido a los 7 días (RN-03).'],
  )
}

function buildVentas(data) {
  const { ventas } = data
  const agrupacion = data.filtros.agrupacion || 'dia'
  const detalle = ordenar(ventas, (venta) => venta.fecha, 'desc').map((venta) => ({
    fecha: datePart(venta.fecha),
    numero: nombreVenta(venta),
    cliente: nombreCliente(venta.cliente),
    repartidor: venta.repartidor || 'Sin asignar',
    zona: data.zonaDe(venta.id),
    estado: venta.estadoLabel || venta.estado,
    total: num(venta.total),
    pagado: num(venta.pagado),
    saldo: num(venta.saldo),
  }))

  const resumenGrupos = [...agrupar(detalle, (fila) => clavePeriodo(fila.fecha, agrupacion))]
    .map(([clave, filas]) => {
      const total = suma(filas, (f) => f.total)
      return {
        periodo: etiquetaPeriodo(clave, agrupacion),
        ventas: filas.length,
        total,
        pagado: suma(filas, (f) => f.pagado),
        saldo: suma(filas, (f) => f.saldo),
        ticket: filas.length ? total / filas.length : 0,
      }
    })
    .sort((a, b) => a.periodo.localeCompare(b.periodo, 'es'))

  const porRepartidor = [...agrupar(detalle, (fila) => fila.repartidor)]
    .map(([repartidor, filas]) => ({
      repartidor,
      ventas: filas.length,
      total: suma(filas, (f) => f.total),
      pagado: suma(filas, (f) => f.pagado),
      saldo: suma(filas, (f) => f.saldo),
      ticket: filas.length ? suma(filas, (f) => f.total) / filas.length : 0,
    }))
  ordenar(porRepartidor, (fila) => fila.total)

  const porZona = [...agrupar(detalle, (fila) => fila.zona)]
    .map(([zona, filas]) => ({
      zona,
      ventas: filas.length,
      total: suma(filas, (f) => f.total),
      pagado: suma(filas, (f) => f.pagado),
      saldo: suma(filas, (f) => f.saldo),
    }))
  ordenar(porZona, (fila) => fila.total)

  return construir(
    'ventas',
    'Ventas por periodo',
    `Agrupación: ${agrupacion === 'dia' ? 'día' : agrupacion === 'semana' ? 'semana (lunes a domingo)' : 'mes'}. Las ventas anuladas quedan excluidas.`,
    [
      kpi('Total vendido', money(toros(ventas)), `${number(ventas.length)} ventas`),
      kpi('Cobrado', money(cobrado(ventas)), 'Atribuido a la fecha de venta'),
      kpi('Saldo', money(saldo(ventas)), 'Deuda de las ventas del periodo'),
      kpi('Ticket promedio', money(ticket(ventas)), 'Por venta registrada'),
    ],
    [
      seccion('Ventas por periodo', [col('periodo', 'Periodo'), col('ventas', 'Ventas', 'int'), col('total', 'Total', 'money'), col('pagado', 'Cobrado', 'money'), col('saldo', 'Saldo', 'money'), col('ticket', 'Ticket prom.', 'money')], resumenGrupos),
      seccion('Ventas por repartidor', [col('repartidor', 'Repartidor'), col('ventas', 'Ventas', 'int'), col('total', 'Total', 'money'), col('pagado', 'Cobrado', 'money'), col('saldo', 'Saldo', 'money'), col('ticket', 'Ticket prom.', 'money')], porRepartidor),
      seccion('Ventas por zona', [col('zona', 'Zona'), col('ventas', 'Ventas', 'int'), col('total', 'Total', 'money'), col('pagado', 'Cobrado', 'money'), col('saldo', 'Saldo', 'money')], porZona),
      seccion('Detalle de ventas', [col('fecha', 'Fecha', 'date'), col('numero', 'Venta'), col('cliente', 'Cliente'), col('repartidor', 'Repartidor'), col('zona', 'Zona'), col('estado', 'Estado'), col('total', 'Total', 'money'), col('pagado', 'Cobrado', 'money'), col('saldo', 'Saldo', 'money')], detalle),
    ],
    ['La zona se toma del pedido vinculado; las ventas sin pedido aparecen como "Sin zona".'],
  )
}

function buildCobros(data) {
  const deudas = data.ventasHasta.filter((venta) => num(venta.saldo) > 0)
  const porCliente = [...agrupar(deudas, (venta) => nombreCliente(venta.cliente))]
    .map(([cliente, ventas]) => ({
      cliente,
      ventas: ventas.length,
      total: toros(ventas),
      pagado: cobrado(ventas),
      saldo: saldo(ventas),
      dias: Math.max(0, ...ventas.map((venta) => diasAtrasoVenta(venta))),
      antiguedad: bucketAntiguedad(Math.max(0, ...ventas.map((venta) => diasAtrasoVenta(venta)))),
    }))
  ordenar(porCliente, (fila) => fila.saldo)

  const porAntiguedad = BUCKETS_ANTIGUEDAD.map((bucket) => {
    const items = deudas.filter((venta) => bucketAntiguedad(diasAtrasoVenta(venta)) === bucket)
    return { bucket, ventas: items.length, monto: saldo(items), clientes: new Set(items.map((v) => v.cliente || v.id)).size }
  })

  const detalle = ordenar(
    deudas.map((venta) => ({
      fecha: datePart(venta.fecha),
      numero: nombreVenta(venta),
      cliente: nombreCliente(venta.cliente),
      repartidor: venta.repartidor || 'Sin asignar',
      vencimiento: venta.fechaLimite || venta.compromiso || '',
      dias: diasAtrasoVenta(venta),
      total: num(venta.total),
      pagado: num(venta.pagado),
      saldo: num(venta.saldo),
      estado: venta.estadoLabel || venta.estado,
    })),
    (fila) => fila.dias,
  )

  const vencido = suma(deudas.filter((venta) => diasAtrasoVenta(venta) > 0), (venta) => venta.saldo)

  return construir(
    'cobros',
    'Saldos por cobrar',
    'Se consideran todas las ventas con deuda hasta la fecha de corte, incluso si se registraron antes del rango.',
    [
      kpi('Por cobrar', money(saldo(deudas)), `${number(deudas.length)} ventas`),
      kpi('Clientes con deuda', number(porCliente.length), 'Agrupados por nombre'),
      kpi('Monto vencido', money(vencido), 'Pasó su fecha compromiso o los 7 días'),
      kpi('Deuda más antigua', `${number(Math.max(0, ...deudas.map(diasAtrasoVenta)))} días`, 'Antigüedad máxima'),
    ],
    [
      seccion('Saldos por cliente', [col('cliente', 'Cliente'), col('ventas', 'Ventas', 'int'), col('total', 'Total vendido', 'money'), col('pagado', 'Pagado', 'money'), col('saldo', 'Saldo', 'money'), col('dias', 'Máx. atraso', 'int'), col('antiguedad', 'Antigüedad')], porCliente),
      seccion('Antigüedad de saldos', [col('bucket', 'Antigüedad'), col('clientes', 'Clientes', 'int'), col('ventas', 'Ventas', 'int'), col('monto', 'Saldo', 'money')], porAntiguedad),
      seccion('Detalle por venta', [col('fecha', 'Fecha', 'date'), col('numero', 'Venta'), col('cliente', 'Cliente'), col('repartidor', 'Repartidor'), col('vencimiento', 'Vencimiento', 'date'), col('dias', 'Días atraso', 'int'), col('total', 'Total', 'money'), col('pagado', 'Pagado', 'money'), col('saldo', 'Saldo', 'money'), col('estado', 'Estado')], detalle),
    ],
    ['No se incluyen ventas anuladas (RN-14).'],
  )
}

function buildPrestamos(data) {
  const activos = data.prestamos.filter((prestamo) => prestamo.estado === 'ACTIVO')
  const conAtraso = activos
    .map((prestamo) => ({ ...prestamo, atraso: diasAtrasoPrestamo(prestamo) }))
    .filter((prestamo) => prestamo.atraso > 0)
  ordenar(conAtraso, (prestamo) => prestamo.atraso)
  const alDia = activos
    .map((prestamo) => ({ ...prestamo, atraso: diasAtrasoPrestamo(prestamo) }))
    .filter((prestamo) => prestamo.atraso <= 0)
  ordenar(alDia, (prestamo) => prestamo.compromiso || prestamo.fechaPrestamo, 'asc')

  const columnasPrestamo = [
    col('cliente', 'Cliente'),
    col('documento', 'Documento'),
    col('producto', 'Producto'),
    col('cantidad', 'Balones', 'int'),
    col('repartidor', 'Repartidor'),
    col('fecha', 'Fecha préstamo', 'date'),
    col('compromiso', 'Compromiso', 'date'),
    col('atraso', 'Días atraso', 'int'),
  ]
  const aFila = (prestamo) => ({
    cliente: nombreCliente(prestamo.cliente),
    documento: prestamo.documento || '—',
    producto: [prestamo.marca, prestamo.productoNombre].filter(Boolean).join(' '),
    cantidad: num(prestamo.cantidad),
    repartidor: prestamo.repartidor || 'Sin asignar',
    fecha: prestamo.fechaPrestamo,
    compromiso: prestamo.compromiso,
    atraso: prestamo.atraso,
  })

  const porRepartidor = [...agrupar(activos, (prestamo) => prestamo.repartidor || 'Sin asignar')]
    .map(([repartidor, lista]) => {
      const vencidos = lista.filter((prestamo) => diasAtrasoPrestamo(prestamo) > 0)
      return {
        repartidor,
        activos: lista.length,
        vencidos: vencidos.length,
        balones: suma(lista, (p) => p.cantidad),
        balonesVencidos: suma(vencidos, (p) => p.cantidad),
      }
    })
  ordenar(porRepartidor, (fila) => fila.vencidos)

  const devueltos = data.prestamosPeriodo.filter((prestamo) => prestamo.estado === 'DEVUELTO' && datePart(prestamo.fechaDevolucion))
  const detalleDevueltos = ordenar(
    devueltos.map((prestamo) => ({
      cliente: nombreCliente(prestamo.cliente),
      producto: [prestamo.marca, prestamo.productoNombre].filter(Boolean).join(' '),
      cantidad: num(prestamo.cantidad),
      repartidor: prestamo.repartidor || 'Sin asignar',
      fecha: prestamo.fechaPrestamo,
      devolucion: datePart(prestamo.fechaDevolucion),
      productoDevuelto: prestamo.productoDevuelto || 'Mismo producto',
    })),
    (fila) => fila.devolucion,
  )

  return construir(
    'prestamos',
    'Préstamos pendientes y vencidos',
    'Los préstamos activos se listan sin importar su fecha de registro; las devoluciones sí respetan el rango.',
    [
      kpi('Préstamos activos', number(activos.length), `${number(suma(activos, (p) => p.cantidad))} balones`),
      kpi('Vencidos', number(conAtraso.length), `${number(suma(conAtraso, (p) => p.cantidad))} balones`),
      kpi('Al día', number(alDia.length), 'Dentro del plazo'),
      kpi('Devueltos en el periodo', number(devueltos.length), `${number(suma(devueltos, (p) => p.cantidad))} balones`),
    ],
    [
      seccion('Vencidos', columnasPrestamo, conAtraso.map(aFila), 'Ordenado por mayor cantidad de días de atraso.'),
      seccion('Activos al día', columnasPrestamo, alDia.map(aFila)),
      seccion('Por repartidor', [col('repartidor', 'Repartidor'), col('activos', 'Activos', 'int'), col('vencidos', 'Vencidos', 'int'), col('balones', 'Balones', 'int'), col('balonesVencidos', 'Balones vencidos', 'int')], porRepartidor),
      seccion('Devoluciones del periodo', [col('cliente', 'Cliente'), col('producto', 'Producto'), col('cantidad', 'Balones', 'int'), col('repartidor', 'Repartidor'), col('fecha', 'Préstamo', 'date'), col('devolucion', 'Devolución', 'date'), col('productoDevuelto', 'Producto devuelto')], detalleDevueltos),
    ],
    ['La devolución acepta vacíos de otra marca mientras el tamaño sea el mismo (RN-16).'],
  )
}

const ENTRADAS_LLENAS = new Set(['INGRESO', 'CARGA_INICIAL', 'AJUSTE'])
const SALIDAS_LLENAS = new Set(['VENTA', 'PRESTAMO', 'SALIDA'])
const ENTRADAS_VACIAS = new Set(['RECEPCION_VACIO', 'DEVOLUCION', 'INGRESO', 'AJUSTE'])
const SALIDAS_VACIAS = new Set(['SALIDA_PLANTA', 'SALIDA'])

function buildStock(data) {
  const movimientos = data.movimientos
  const porProducto = new Map()
  data.inventory.forEach((item) => porProducto.set(String(item.productoId), item))
  data.products.forEach((producto) => {
    if (!porProducto.has(String(producto.id))) {
      porProducto.set(String(producto.id), {
        productoId: producto.id,
        llenos: producto.stockLlenos,
        vacios: producto.stockVacios,
        prestados: producto.stockPrestados,
      })
    }
  })
  movimientos.forEach((movimiento) => {
    if (!porProducto.has(String(movimiento.productoId))) {
      porProducto.set(String(movimiento.productoId), { productoId: movimiento.productoId, llenos: 0, vacios: 0, prestados: 0 })
    }
  })

  const productoPorId = new Map(data.products.map((producto) => [String(producto.id), producto]))
  const rotacion = [...porProducto.values()].map((item) => {
    const producto = productoPorId.get(String(item.productoId)) || {}
    const lista = movimientos.filter((movimiento) => String(movimiento.productoId) === String(item.productoId))
    const lleno = (tipos) => suma(lista.filter((m) => m.estadoBalon === 'lleno' && tipos.has(m.tipo)), (m) => m.cantidad)
    const vacio = (tipos) => suma(lista.filter((m) => m.estadoBalon === 'vacio' && tipos.has(m.tipo)), (m) => m.cantidad)
    const entradasLlenas = lleno(ENTRADAS_LLENAS)
    const salidasLlenas = lleno(SALIDAS_LLENAS)
    const entradasVacias = vacio(ENTRADAS_VACIAS)
    const salidasVacias = vacio(SALIDAS_VACIAS)
    const stockLlenos = num(item.llenos)
    const consumosDiarios = salidasLlenas / data.diasPeriodo
    return {
      producto: [producto.marca, producto.nombre].filter(Boolean).join(' ') || `Producto ${item.productoId}`,
      marca: producto.marca || '—',
      tamano: producto.tamano || '—',
      entradasLlenas,
      salidasLlenas,
      entradasVacias,
      salidasVacias,
      stockLlenos,
      rotacion: stockLlenos > 0 ? salidasLlenas / stockLlenos : null,
      cobertura: consumosDiarios > 0 && stockLlenos > 0 ? stockLlenos / consumosDiarios : null,
      alerta: stockLlenos <= STOCK_MINIMO ? 'Reponer' : 'Normal',
    }
  })
  ordenar(rotacion, (fila) => fila.salidasLlenas)

  const detalle = ordenar(
    movimientos.map((movimiento) => ({
      fecha: datePart(movimiento.fecha),
      tipo: movimiento.tipoDisplay || movimiento.tipo,
      producto: movimiento.productoNombre || `Producto ${movimiento.productoId}`,
      estado: movimiento.estadoBalon === 'vacio' ? 'Vacío' : 'Lleno',
      cantidad: num(movimiento.cantidad),
      usuario: movimiento.usuario || '—',
      motivo: movimiento.motivo || '—',
    })),
    (fila) => fila.fecha,
  )

  const stockActual = ordenar(
    [...porProducto.values()].map((item) => {
      const producto = productoPorId.get(String(item.productoId)) || {}
      return {
        producto: [producto.marca, producto.nombre].filter(Boolean).join(' ') || `Producto ${item.productoId}`,
        marca: producto.marca || '—',
        tamano: producto.tamano || '—',
        llenos: num(item.llenos),
        vacios: num(item.vacios),
        prestados: num(item.prestados),
        total: num(item.llenos) + num(item.vacios) + num(item.prestados),
        alerta: num(item.llenos) <= STOCK_MINIMO ? 'Reponer' : 'Normal',
      }
    }),
    (fila) => fila.llenos,
    'asc',
  )

  const salidas = suma(rotacion, (fila) => fila.salidasLlenas)
  const entradas = suma(rotacion, (fila) => fila.entradasLlenas)

  return construir(
    'stock',
    'Rotación de stock',
    `Rotación = salidas de llenos en el periodo ÷ stock actual de llenos. Cobertura = stock actual ÷ consumo diario (${data.diasPeriodo} días analizados).`,
    [
      kpi('Salidas de llenos', number(salidas), 'Ventas y préstamos del periodo'),
      kpi('Entradas de llenos', number(entradas), 'Ingresos, carga inicial y ajustes'),
      kpi('Salidas de vacíos', number(suma(rotacion, (f) => f.salidasVacias)), 'Envíos a planta y salidas'),
      kpi('Productos a reponer', number(stockActual.filter((f) => f.alerta === 'Reponer').length), `${STOCK_MINIMO} llenos o menos`),
    ],
    [
      seccion('Rotación por producto', [col('producto', 'Producto'), col('marca', 'Marca'), col('tamano', 'Tamaño'), col('entradasLlenas', 'Ent. llenos', 'int'), col('salidasLlenas', 'Sal. llenos', 'int'), col('entradasVacias', 'Ent. vacíos', 'int'), col('salidasVacias', 'Sal. vacíos', 'int'), col('stockLlenos', 'Stock llenos', 'int'), col('rotacion', 'Rotación', 'decimal'), col('cobertura', 'Días cobertura', 'decimal'), col('alerta', 'Alerta')], rotacion),
      seccion('Movimientos del periodo', [col('fecha', 'Fecha', 'date'), col('tipo', 'Tipo'), col('producto', 'Producto'), col('estado', 'Estado'), col('cantidad', 'Cantidad', 'int'), col('usuario', 'Usuario'), col('motivo', 'Motivo')], detalle),
      seccion('Stock actual', [col('producto', 'Producto'), col('marca', 'Marca'), col('tamano', 'Tamaño'), col('llenos', 'Llenos', 'int'), col('vacios', 'Vacíos', 'int'), col('prestados', 'Prestados', 'int'), col('total', 'Total', 'int'), col('alerta', 'Alerta')], stockActual),
    ],
    ['El stock es un snapshot actual: no existe histórico de existencias promedio en la base de datos.'],
  )
}

function buildFise(data) {
  const registrados = data.vales
  const pendientes = data.valesHasta.filter((vale) => vale.estado === 'pendiente')
  const conciliados = registrados.filter((vale) => vale.estado === 'conciliado')
  const hoy = startOfToday()

  const filaVale = (vale) => {
    const pendiente = vale.estado === 'pendiente'
    const fin = pendiente ? hoy : parseISODate(vale.fechaConciliacion) || hoy
    return {
      numero: vale.numero,
      fecha: datePart(vale.fecha),
      cliente: nombreCliente(vale.cliente),
      venta: vale.venta,
      monto: num(vale.monto),
      estado: pendiente ? 'Pendiente' : 'Conciliado',
      dias: Math.max(0, daysBetween(parseISODate(vale.fecha), fin)),
      conciliadoPor: vale.conciliadoPor || '—',
    }
  }
  const detalle = ordenar(registrados.map(filaVale), (fila) => fila.fecha)

  const porEstado = ['pendiente', 'conciliado'].map((estado) => {
    const lista = registrados.filter((vale) => vale.estado === estado)
    return {
      estado: estado === 'pendiente' ? 'Pendiente de conciliar' : 'Conciliado',
      vales: lista.length,
      monto: suma(lista, (vale) => vale.monto),
      diasPromedio: lista.length ? suma(lista.map(filaVale), (fila) => fila.dias) / lista.length : 0,
    }
  })

  const porCliente = [...agrupar(registrados, (vale) => nombreCliente(vale.cliente))]
    .map(([cliente, lista]) => ({
      cliente,
      vales: lista.length,
      monto: suma(lista, (vale) => vale.monto),
      pendientes: lista.filter((vale) => vale.estado === 'pendiente').length,
      montoPendiente: suma(lista.filter((vale) => vale.estado === 'pendiente'), (vale) => vale.monto),
    }))
  ordenar(porCliente, (fila) => fila.montoPendiente)

  return construir(
    'fise',
    'Vales FISE',
    'El resumen "Pendiente" considera todos los vales hasta la fecha de corte; el detalle respeta el rango seleccionado.',
    [
      kpi('Vales registrados', money(suma(registrados, (v) => v.monto)), `${number(registrados.length)} vales en el periodo`),
      kpi('Pendientes', money(suma(pendientes, (v) => v.monto)), `${number(pendientes.length)} por conciliar`),
      kpi('Conciliados', money(suma(conciliados, (v) => v.monto)), `${number(conciliados.length)} canjeados`),
      kpi('Mayor antigüedad', `${number(Math.max(0, ...pendientes.map(filaVale).map((f) => f.dias)))} días`, 'Vale pendiente más antiguo'),
    ],
    [
      seccion('Registrados vs conciliados', [col('estado', 'Estado'), col('vales', 'Vales', 'int'), col('monto', 'Monto', 'money'), col('diasPromedio', 'Días promedio', 'decimal')], porEstado),
      seccion('Detalle de vales', [col('numero', 'Vale'), col('fecha', 'Fecha', 'date'), col('cliente', 'Cliente'), col('venta', 'Venta'), col('monto', 'Monto', 'money'), col('estado', 'Estado'), col('dias', 'Días', 'int'), col('conciliadoPor', 'Conciliado por')], detalle),
      seccion('Por cliente', [col('cliente', 'Cliente'), col('vales', 'Vales', 'int'), col('monto', 'Monto', 'money'), col('pendientes', 'Pendientes', 'int'), col('montoPendiente', 'Monto pendiente', 'money')], porCliente),
    ],
    ['Los vales FISE se registran pendientes y el dueño los concilia tras validar el SMS (RN-06).'],
  )
}

function buildCaja(data) {
  const { desde, hasta } = data.filtros
  const cierres = data.cierres
  const pagos = pagosEnPeriodo(data.ventasHasta, desde, hasta)
  const fechas = new Set([...cierres.map((cierre) => cierre.fecha), ...pagos.map((pago) => datePart(pago.fecha_hora))])

  const porDia = [...fechas]
    .filter(Boolean)
    .sort()
    .map((fecha) => {
      const lista = cierres.filter((cierre) => cierre.fecha === fecha)
      const cobros = pagos.filter((pago) => datePart(pago.fecha_hora) === fecha)
      const efectivoCierre = suma(lista, (cierre) => cierre.totalEfectivo)
      const efectivoCobrado = suma(cobros.filter((pago) => pago.metodo === 'EFECTIVO'), (pago) => pago.monto)
      const diferencia = efectivoCobrado - efectivoCierre
      return {
        fecha,
        cierres: lista.length,
        totalVentas: suma(lista, (cierre) => cierre.totalVentas),
        efectivoCierre,
        entregado: suma(lista, (cierre) => cierre.efectivoEntregado),
        diferenciaDeclarada: suma(lista, (cierre) => cierre.diferencia),
        efectivoCobrado,
        yape: suma(cobros.filter((pago) => pago.metodo === 'YAPE'), (pago) => pago.monto),
        fise: suma(cobros.filter((pago) => pago.metodo === 'FISE'), (pago) => pago.monto),
        diferencia,
        cuadre: Math.abs(diferencia) < 0.01 ? 'Cuadra' : 'Revisar',
      }
    })

  const porRepartidor = [...agrupar(cierres, (cierre) => cierre.repartidor || 'Sin asignar')]
    .map(([repartidor, lista]) => ({
      repartidor,
      cierres: lista.length,
      totalVentas: suma(lista, (cierre) => cierre.totalVentas),
      efectivo: suma(lista, (cierre) => cierre.totalEfectivo),
      entregado: suma(lista, (cierre) => cierre.efectivoEntregado),
      diferencia: suma(lista, (cierre) => cierre.diferencia),
      pendientes: lista.filter((cierre) => cierre.estado === 'PENDIENTE').length,
    }))
  ordenar(porRepartidor, (fila) => fila.diferencia)

  const porMetodo = ['EFECTIVO', 'YAPE', 'FISE'].map((metodo) => {
    const lista = pagos.filter((pago) => pago.metodo === metodo)
    return { metodo, pagos: lista.length, monto: suma(lista, (pago) => pago.monto) }
  })

  const cierresPendientes = cierres.filter((cierre) => cierre.estado === 'PENDIENTE')

  return construir(
    'caja',
    'Cierres de caja vs cobros',
    'El efectivo cobrado se obtiene de los pagos registrados; el efectivo del cierre es lo declarado por el repartidor (RN-20).',
    [
      kpi('Cierres registrados', number(cierres.length), `${number(porRepartidor.length)} repartidores`),
      kpi('Efectivo cobrado', money(suma(porMetodo.filter((m) => m.metodo === 'EFECTIVO'), (m) => m.monto)), 'Según pagos del sistema'),
      kpi('Diferencia neta', money(suma(porDia, (fila) => fila.diferencia)), 'Cobrado menos efectivo declarado'),
      kpi('Cierres pendientes', number(cierresPendientes.length), 'Sin conciliar por el dueño'),
    ],
    [
      seccion('Comparación por día', [col('fecha', 'Fecha', 'date'), col('cierres', 'Cierres', 'int'), col('totalVentas', 'Ventas (cierre)', 'money'), col('efectivoCierre', 'Efectivo cierre', 'money'), col('efectivoCobrado', 'Efectivo cobrado', 'money'), col('diferencia', 'Diferencia', 'money'), col('entregado', 'Entregado', 'money'), col('cuadre', 'Cuadre')], porDia),
      seccion('Por repartidor', [col('repartidor', 'Repartidor'), col('cierres', 'Cierres', 'int'), col('totalVentas', 'Ventas', 'money'), col('efectivo', 'Efectivo', 'money'), col('entregado', 'Entregado', 'money'), col('diferencia', 'Diferencia', 'money'), col('pendientes', 'Pendientes', 'int')], porRepartidor),
      seccion('Cobros por método', [col('metodo', 'Método'), col('pagos', 'Pagos', 'int'), col('monto', 'Monto', 'money')], porMetodo),
    ],
    ['Yape y FISE son informativos en el cierre: no forman parte del efectivo a rendir.'],
  )
}

function buildInventario(data) {
  const movimientos = data.movimientos
  const porTipo = [...agrupar(movimientos, (movimiento) => movimiento.tipoDisplay || movimiento.tipo)]
    .map(([tipo, lista]) => ({
      tipo,
      registros: lista.length,
      llenos: suma(lista.filter((m) => m.estadoBalon === 'lleno'), (m) => m.cantidad),
      vacios: suma(lista.filter((m) => m.estadoBalon === 'vacio'), (m) => m.cantidad),
      total: suma(lista, (m) => m.cantidad),
    }))
  ordenar(porTipo, (fila) => fila.total)

  const porProductoEstado = [...agrupar(movimientos, (movimiento) => `${movimiento.productoNombre || movimiento.productoId}|${movimiento.estadoBalon}`)]
    .map(([clave, lista]) => {
      const [producto, estado] = clave.split('|')
      const entradas = suma(lista.filter((m) => ENTRADAS_LLENAS.has(m.tipo) || ENTRADAS_VACIAS.has(m.tipo)), (m) => m.cantidad)
      const salidas = suma(lista.filter((m) => SALIDAS_LLENAS.has(m.tipo) || SALIDAS_VACIAS.has(m.tipo)), (m) => m.cantidad)
      return { producto, estado: estado === 'vacio' ? 'Vacío' : 'Lleno', registros: lista.length, entradas, salidas, neto: entradas - salidas }
    })
  ordenar(porProductoEstado, (fila) => fila.neto)

  const detalle = ordenar(
    movimientos.map((movimiento) => ({
      fecha: datePart(movimiento.fecha),
      tipo: movimiento.tipoDisplay || movimiento.tipo,
      producto: movimiento.productoNombre || `Producto ${movimiento.productoId}`,
      estado: movimiento.estadoBalon === 'vacio' ? 'Vacío' : 'Lleno',
      cantidad: num(movimiento.cantidad),
      usuario: movimiento.usuario || '—',
      motivo: movimiento.motivo || '—',
    })),
    (fila) => fila.fecha,
  )

  const entradas = suma(porTipo.filter((f) => ['INGRESO', 'CARGA_INICIAL', 'RECEPCION_VACIO', 'DEVOLUCION'].includes(f.tipo)), (f) => f.total)

  return construir(
    'inventario',
    'Inventario detallado',
    'Los movimientos son la única fuente del stock; las existencias nunca se editan a mano (RN-01).',
    [
      kpi('Movimientos', number(movimientos.length), 'En el periodo seleccionado'),
      kpi('Registros de entrada', number(porTipo.filter((f) => ['INGRESO', 'CARGA_INICIAL', 'RECEPCION_VACIO', 'DEVOLUCION'].includes(f.tipo)).length), `${number(entradas)} balones`),
      kpi('Tipos de movimiento', number(porTipo.length), 'Ingresos, ventas, ajustes y otros'),
      kpi('Productos con movimiento', number(new Set(movimientos.map((m) => m.productoId)).size), 'Según los registros'),
    ],
    [
      seccion('Movimientos por tipo', [col('tipo', 'Tipo'), col('registros', 'Registros', 'int'), col('llenos', 'Llenos', 'int'), col('vacios', 'Vacíos', 'int'), col('total', 'Total balones', 'int')], porTipo),
      seccion('Por producto y estado', [col('producto', 'Producto'), col('estado', 'Estado'), col('registros', 'Registros', 'int'), col('entradas', 'Entradas', 'int'), col('salidas', 'Salidas', 'int'), col('neto', 'Neto', 'int')], porProductoEstado),
      seccion('Detalle de movimientos', [col('fecha', 'Fecha', 'date'), col('tipo', 'Tipo'), col('producto', 'Producto'), col('estado', 'Estado'), col('cantidad', 'Cantidad', 'int'), col('usuario', 'Usuario'), col('motivo', 'Motivo')], detalle),
    ],
  )
}

function buildRankings(data) {
  const { ventas, ventasHasta, prestamos } = data
  const porRepartidor = [...agrupar(ventas, (venta) => venta.repartidor || 'Sin asignar')]
    .map(([repartidor, lista]) => ({
      repartidor,
      ventas: lista.length,
      total: toros(lista),
      cobrado: cobrado(lista),
      saldo: saldo(lista),
      ticket: ticket(lista),
    }))
  ordenar(porRepartidor, (fila) => fila.total)

  const productosMap = new Map()
  ventas.forEach((venta) => {
    const detalles = Array.isArray(venta.detalles) ? venta.detalles : []
    detalles.forEach((detalle) => {
      const llave = String(detalle.producto ?? detalle.producto_nombre ?? 'desconocido')
      const actual = productosMap.get(llave) || {
        producto: detalle.producto_nombre || `Producto ${detalle.producto}`,
        unidades: 0,
        importe: 0,
        ventas: 0,
      }
      actual.unidades += num(detalle.cantidad)
      actual.importe += num(detalle.subtotal) || num(detalle.cantidad) * num(detalle.precio_unitario)
      actual.ventas += 1
      productosMap.set(llave, actual)
    })
  })
  if (productosMap.size === 0) {
    // Respaldo: las ventas normalizadas sin detalle se estiman desde movimientos VENTA.
    data.movimientos
      .filter((movimiento) => movimiento.tipo === 'VENTA')
      .forEach((movimiento) => {
        const llave = String(movimiento.productoId)
        const actual = productosMap.get(llave) || { producto: movimiento.productoNombre || `Producto ${llave}`, unidades: 0, importe: 0, ventas: 0 }
        actual.unidades += num(movimiento.cantidad)
        productosMap.set(llave, actual)
      })
  }
  const porProducto = [...productosMap.values()]
  ordenar(porProducto, (fila) => fila.unidades)

  const activosPorCliente = agrupar(
    prestamos.filter((prestamo) => prestamo.estado === 'ACTIVO'),
    (prestamo) => nombreCliente(prestamo.cliente),
  )
  const ventasPorCliente = agrupar(ventasHasta, (venta) => nombreCliente(venta.cliente))
  const clientesDeuda = [...ventasPorCliente]
    .map(([cliente, lista]) => ({
      cliente,
      ventas: lista.length,
      saldo: saldo(lista),
      dias: Math.max(0, ...lista.map((v) => diasAtrasoVenta(v))),
      balonesPrestados: suma(activosPorCliente.get(cliente) || [], (p) => p.cantidad),
    }))
    .filter((fila) => fila.saldo > 0)
  ordenar(clientesDeuda, (fila) => fila.saldo)

  const clientesPrestamos = [...activosPorCliente]
    .map(([cliente, lista]) => ({
      cliente,
      prestamos: lista.length,
      balones: suma(lista, (p) => p.cantidad),
      vencidos: lista.filter((p) => diasAtrasoPrestamo(p) > 0).length,
      dias: Math.max(0, ...lista.map((p) => diasAtrasoPrestamo(p))),
      saldo: saldo(ventasPorCliente.get(cliente) || []),
    }))
  ordenar(clientesPrestamos, (fila) => fila.balones)

  return construir(
    'rankings',
    'Rankings y clientes',
    'Los rankings de ventas usan el rango elegido; la deuda y los préstamos consideran el histórico hasta la fecha de corte.',
    [
      kpi('Producto más vendido', porProducto[0]?.producto || '—', `${number(porProducto[0]?.unidades || 0)} unidades`),
      kpi('Repartidor líder', porRepartidor[0]?.repartidor || '—', money(porRepartidor[0]?.total || 0)),
      kpi('Mayor deuda', clientesDeuda[0]?.cliente || '—', money(clientesDeuda[0]?.saldo || 0)),
      kpi('Más balones prestados', `${number(clientesPrestamos[0]?.balones || 0)}`, clientesPrestamos[0]?.cliente || 'Sin préstamos'),
    ],
    [
      seccion('Repartidores por venta', [col('repartidor', 'Repartidor'), col('ventas', 'Ventas', 'int'), col('total', 'Total', 'money'), col('cobrado', 'Cobrado', 'money'), col('saldo', 'Saldo', 'money'), col('ticket', 'Ticket prom.', 'money')], porRepartidor),
      seccion('Productos más vendidos', [col('producto', 'Producto'), col('unidades', 'Unidades', 'int'), col('importe', 'Importe', 'money'), col('ventas', 'Detalles', 'int')], porProducto),
      seccion('Clientes con mayor deuda', [col('cliente', 'Cliente'), col('ventas', 'Ventas', 'int'), col('saldo', 'Saldo', 'money'), col('dias', 'Máx. atraso', 'int'), col('balonesPrestados', 'Balones prestados', 'int')], clientesDeuda),
      seccion('Clientes con más préstamos', [col('cliente', 'Cliente'), col('prestamos', 'Préstamos', 'int'), col('balones', 'Balones', 'int'), col('vencidos', 'Vencidos', 'int'), col('dias', 'Máx. atraso', 'int'), col('saldo', 'Saldo', 'money')], clientesPrestamos),
    ],
    ['Si las ventas no traen detalle de producto, las unidades se estiman con movimientos de tipo VENTA.'],
  )
}

const CONSTRUCTORES = {
  resumen: buildResumen,
  ventas: buildVentas,
  cobros: buildCobros,
  prestamos: buildPrestamos,
  stock: buildStock,
  fise: buildFise,
  caja: buildCaja,
  inventario: buildInventario,
  rankings: buildRankings,
}

export function buildReport(id, data) {
  const constructor = CONSTRUCTORES[id] || buildResumen
  return constructor(data)
}
