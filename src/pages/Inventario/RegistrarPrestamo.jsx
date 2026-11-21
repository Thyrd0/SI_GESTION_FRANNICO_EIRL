import { useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Minus,
  Package,
  Plus,
  Search,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react'
import { Badge } from '../../components/Badge'
import { CylinderGlyph } from '../../components/CylinderGlyph'
import { addDays, isoDate, shortDate, startOfToday } from '../../lib/dates'
import { money } from '../../lib/format'

export function RegistrarPrestamo({
  clients: propClients,
  products: propProducts,
  repartidores = [],
  currentRepartidor,
  submitting = false,
  onSaveLoan,
  onCancel,
  onCreateClient,
}) {
  const allClients = propClients || []
  const allProducts = (propProducts || []).filter((product) => product.activo !== false)

  // Form State
  const [searchClient, setSearchClient] = useState('')
  const [selectedClient, setSelectedClient] = useState(null)
  const [selectedProductId, setSelectedProductId] = useState('')
  const [repartidorId, setRepartidorId] = useState(currentRepartidor?.id || '')
  const [cantidad, setCantidad] = useState(1)
  const [compromisoPreset, setCompromisoPreset] = useState('7d') // '7d' | '3d' | '15d' | 'manual'
  const [manualDate, setManualDate] = useState('')

  // Estado para crear cliente rápido desde campo
  const [showNewClientForm, setShowNewClientForm] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientDoc, setNewClientDoc] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')
  const [newClientAddress, setNewClientAddress] = useState('')

  const today = startOfToday()

  useEffect(() => {
    if (!selectedClient && allClients.length > 0) setSelectedClient(allClients[0])
  }, [allClients, selectedClient])

  useEffect(() => {
    if (!selectedProductId && allProducts.length > 0) setSelectedProductId(allProducts[0].id)
  }, [allProducts, selectedProductId])

  useEffect(() => {
    if (!repartidorId && !currentRepartidor && repartidores.length > 0) {
      setRepartidorId(repartidores[0].id)
    }
  }, [repartidorId, currentRepartidor, repartidores])

  // Calcular fecha de compromiso resultante
  const targetDate = useMemo(() => {
    if (compromisoPreset === '3d') return isoDate(addDays(today, 3))
    if (compromisoPreset === '7d') return isoDate(addDays(today, 7))
    if (compromisoPreset === '15d') return isoDate(addDays(today, 15))
    if (compromisoPreset === 'manual' && manualDate) return manualDate
    return isoDate(addDays(today, 7)) // Default 7 días
  }, [compromisoPreset, manualDate, today])

  const selectedProduct = allProducts.find((p) => p.id === selectedProductId) || allProducts[0]

  // Clientes filtrados por búsqueda rápida
  const filteredClients = useMemo(() => {
    const q = searchClient.trim().toLowerCase()
    if (!q) return allClients.slice(0, 5) // Top 5 más frecuentes
    return allClients
      .filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          (c.documento || '').toLowerCase().includes(q) ||
          (c.direccion || '').toLowerCase().includes(q),
      )
      .slice(0, 8)
  }, [allClients, searchClient])

  // Crear cliente rápido en campo (RN-15 / respuesta Q3)
  async function handleCreateQuickClient(e) {
    e.preventDefault()
    const nombre = newClientName.trim()
    const documento = newClientDoc.trim()
    const telefono = newClientPhone.trim()
    const direccion = newClientAddress.trim()
    if (!nombre) return
    if (!documento && !telefono && !direccion) return

    const data = await onCreateClient?.({
      nombre,
      tipo: documento || telefono ? 'IDENTIFICADO' : 'CASUAL',
      documento: documento || null,
      telefono: telefono || null,
      direccion_referencia: direccion || null,
    })
    if (!data) return

    setSelectedClient({
      id: data.id,
      nombre: data.nombre,
      documento: data.documento || '',
      telefono: data.telefono || '',
      direccion: data.direccion_referencia || '',
      tipo: data.tipo,
    })
    setShowNewClientForm(false)
    setSearchClient('')
    setNewClientName('')
    setNewClientDoc('')
    setNewClientPhone('')
    setNewClientAddress('')
  }

  // Guardar Préstamo
  function handleSubmit(e) {
    e.preventDefault()
    if (!selectedClient || !selectedProduct || cantidad <= 0) return

    onSaveLoan?.({
      clienteId: selectedClient.id,
      cliente: selectedClient.nombre,
      productoId: selectedProduct.id,
      cantidad: Number(cantidad),
      compromiso: targetDate,
      repartidor: currentRepartidor?.id || repartidorId || null,
    })
  }

  return (
    <div className="mx-auto max-w-lg pb-24">
      {/* Header Mobile-First */}
      <div className="flex items-center justify-between border-b border-linea bg-papel px-4 py-3 sticky top-0 z-10">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-acero">
            Reparto en Ruta / Móvil
          </span>
          <h1 className="font-display text-xl font-bold text-tinta">
            Registrar Préstamo de Balón
          </h1>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-[3px] p-2 text-acero hover:bg-neblina"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-5">
        {/* ================================================================= */}
        {/* PASO 1: SELECCIONAR O BUSCAR CLIENTE                              */}
        {/* ================================================================= */}
        <div className="rounded-[3px] border border-linea bg-papel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-acero">
              1. Cliente que recibe el préstamo
            </label>
            {selectedClient && (
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="text-xs font-semibold text-lpg hover:underline"
              >
                Cambiar
              </button>
            )}
          </div>

          {selectedClient ? (
            /* Cliente Seleccionado */
            <div className="flex items-center justify-between rounded-[3px] bg-lpg-soft/60 border border-lpg/20 p-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lpg text-white font-bold text-sm">
                  {selectedClient.nombre.charAt(0)}
                </div>
                <div>
                  <p className="font-semibold text-tinta text-sm">{selectedClient.nombre}</p>
                  <p className="text-xs text-acero">
                    {selectedClient.documento ? `DNI/RUC: ${selectedClient.documento}` : selectedClient.direccion || 'Cliente casual'}
                  </p>
                </div>
              </div>
              <Check className="h-5 w-5 text-lpg shrink-0" />
            </div>
          ) : showNewClientForm ? (
            /* Formulario rápido para cliente nuevo en campo */
            <div className="space-y-2 rounded-[3px] border border-linea p-3 bg-neblina/20">
              <div className="flex justify-between items-center text-xs font-bold text-tinta mb-1">
                <span>Registrar Cliente Nuevo en Ruta</span>
                <button
                  type="button"
                  onClick={() => setShowNewClientForm(false)}
                  className="text-acero hover:text-tinta"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                type="text"
                placeholder="Nombre completo o Bodega *"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                className="field-control !h-11 text-sm"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="DNI / RUC"
                  value={newClientDoc}
                  onChange={(e) => setNewClientDoc(e.target.value)}
                  className="field-control !h-11 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Teléfono móvil"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  className="field-control !h-11 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="Dirección / referencia (para cliente casual)"
                value={newClientAddress}
                onChange={(e) => setNewClientAddress(e.target.value)}
                className="field-control !h-11 text-sm"
              />
              <p className="text-[11px] leading-snug text-acero">
                Sin DNI ni teléfono, el cliente se identifica por su dirección (RN-15).
              </p>
              <button
                type="button"
                onClick={handleCreateQuickClient}
                className="btn-primary w-full !min-h-11 text-xs mt-1"
              >
                Aceptar Cliente
              </button>
            </div>
          ) : (
            /* Buscador con autocompletado táctil */
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-acero" />
                <input
                  type="text"
                  value={searchClient}
                  onChange={(e) => setSearchClient(e.target.value)}
                  placeholder="Escribe nombre o DNI..."
                  className="field-control !h-12 pl-9 pr-3 text-sm"
                  autoFocus
                />
              </div>

              {/* Sugerencias en chips grandes táctiles */}
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-acero">Clientes frecuentes:</p>
                <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                  {filteredClients.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => {
                        setSelectedClient(client)
                        setSearchClient('')
                      }}
                      className="flex items-center justify-between text-left p-2.5 rounded-[3px] border border-linea hover:bg-lpg-soft/40 active:bg-lpg-soft transition-colors"
                    >
                      <div>
                        <span className="font-semibold text-tinta text-xs block">{client.nombre}</span>
                        <span className="text-[11px] text-acero">
                          {client.documento || client.direccion || 'Cliente casual'}
                        </span>
                      </div>
                      <span className="text-xs text-lpg font-medium">Elegir</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowNewClientForm(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-lpg hover:underline pt-1"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  + Registrar cliente nuevo
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* PASO 2: SELECCIONAR PRODUCTO (TARJETAS GRANDES TÁCTILES)          */}
        {/* ================================================================= */}
        <div className="rounded-[3px] border border-linea bg-papel p-4 space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider text-acero block">
            2. Balón de Gas a prestar
          </label>

          <div className="grid grid-cols-2 gap-2">
            {allProducts.map((product) => {
              const active = selectedProductId === product.id
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setSelectedProductId(product.id)}
                  className={`flex flex-col items-start p-3 rounded-[3px] border text-left transition-all min-h-[76px] ${
                    active
                      ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/20'
                      : 'border-linea bg-papel text-tinta hover:border-acero/40'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-bold uppercase tracking-wide">
                      {product.marca}
                    </span>
                    <Badge tone={product.tipo === 'PG' ? 'dark' : product.tipo === 'SG' ? 'blue' : 'neutral'}>
                      {product.tipo}
                    </Badge>
                  </div>
                  <span className="text-sm font-semibold text-tinta mt-1">
                    {product.tamano}
                  </span>
                  <span className="text-xs text-acero mt-0.5">
                    Valor: {money(product.precio)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* PASO 3: CANTIDAD (CONTROLES GRANDES ERGONÓMICOS)                  */}
        {/* ================================================================= */}
        <div className="rounded-[3px] border border-linea bg-papel p-4">
          <label className="text-xs font-bold uppercase tracking-wider text-acero block mb-2">
            3. Cantidad de Balones
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCantidad((c) => Math.max(1, Number(c) - 1))}
              disabled={cantidad <= 1}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[3px] border border-linea bg-neblina/40 text-2xl font-bold text-tinta active:bg-neblina disabled:opacity-40"
              aria-label="Restar un balón"
            >
              <Minus className="h-6 w-6" />
            </button>

            <div className="flex-1 flex flex-col items-center justify-center h-14 rounded-[3px] border border-linea bg-white">
              <span className="font-display text-2xl font-bold text-tinta tabular-nums">
                {cantidad}
              </span>
              <span className="text-[10px] text-acero font-medium uppercase -mt-0.5">
                {cantidad === 1 ? 'Balón prestado' : 'Balones prestados'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setCantidad((c) => Number(c) + 1)}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[3px] border border-linea bg-neblina/40 text-2xl font-bold text-tinta active:bg-neblina"
              aria-label="Sumar un balón"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* PASO 4: FECHA COMPROMISO (RN-03: ALERTA 7 DÍAS POR DEFECTO)      */}
        {/* ================================================================= */}
        <div className="rounded-[3px] border border-linea bg-papel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-acero">
              4. Fecha Compromiso de Devolución
            </label>
            <span className="text-[11px] text-acero">(Opcional)</span>
          </div>

          {/* Botones de Presets Rápidos */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: '7d', label: 'En 7 días', sub: 'Por defecto RN-03' },
              { id: '3d', label: 'En 3 días', sub: 'Plazo corto' },
              { id: '15d', label: 'En 15 días', sub: 'Quincenal' },
            ].map((p) => {
              const active = compromisoPreset === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCompromisoPreset(p.id)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-[3px] border text-center transition-colors min-h-[50px] ${
                    active
                      ? 'border-lpg bg-lpg-soft text-lpg-dark font-bold ring-2 ring-lpg/20'
                      : 'border-linea bg-papel text-acero font-medium'
                  }`}
                >
                  <span className="text-xs">{p.label}</span>
                  <span className="text-[9px] opacity-80">{p.sub}</span>
                </button>
              )
            })}
          </div>

          <div className="rounded-[3px] bg-neblina/50 p-2.5 border border-linea flex items-center justify-between text-xs">
            <span className="text-acero">Fecha límite calculada:</span>
            <span className="font-bold text-tinta">{shortDate(targetDate, true)}</span>
          </div>

          {/* Opcional: selector manual */}
          <details className="text-xs text-acero">
            <summary className="cursor-pointer font-semibold text-lpg hover:underline">
              Elegir fecha específica en calendario
            </summary>
            <div className="pt-2">
              <input
                type="date"
                min={isoDate(today)}
                value={manualDate || targetDate}
                onChange={(e) => {
                  setCompromisoPreset('manual')
                  setManualDate(e.target.value)
                }}
                className="field-control !h-11 text-xs"
              />
            </div>
          </details>
        </div>

        {/* Repartidor responsable (el repartidor en sesión no puede cambiarlo) */}
        {!currentRepartidor ? (
          <div>
            <label htmlFor="prestamo-repartidor" className="field-label text-xs">
              Repartidor responsable
            </label>
            <select
              id="prestamo-repartidor"
              value={repartidorId}
              onChange={(e) => setRepartidorId(e.target.value)}
              className="field-control !h-11 text-xs"
            >
              {repartidores.length === 0 ? <option value="">Sin repartidores activos</option> : null}
              {repartidores.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre_completo || item.username}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {/* ================================================================= */}
        {/* BOTÓN STICKY INFERIOR: GUARDAR PRÉSTAMO                           */}
        {/* ================================================================= */}
        <div className="fixed bottom-0 left-0 right-0 p-3 bg-papel border-t border-linea shadow-lg z-20">
          <div className="mx-auto max-w-lg">
            <button
              type="submit"
              disabled={!selectedClient || submitting}
              className="w-full flex items-center justify-between px-5 h-14 rounded-[3px] bg-lpg hover:bg-lpg-dark text-white font-bold text-base transition-colors shadow active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none"
            >
              <div className="text-left">
                <span className="block leading-none">GUARDAR PRÉSTAMO</span>
                <span className="text-xs font-normal text-white/80 mt-1 block">
                  {cantidad}x {selectedProduct?.nombre} a {selectedClient ? selectedClient.nombre : 'Selecciona cliente'}
                </span>
              </div>
              <Check className="h-6 w-6 shrink-0" />
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
