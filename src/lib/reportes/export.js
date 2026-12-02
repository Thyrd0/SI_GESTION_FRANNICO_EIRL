import autoTable from 'jspdf-autotable'
import { jsPDF } from 'jspdf'
import * as XLSX from 'xlsx'
import { isoDate } from '../dates'
import { money, number } from '../format'

const AZUL = [21, 94, 120]
const TINTA = [24, 36, 38]
const ACERO = [93, 107, 103]
const FLAME = [198, 56, 44]
const HUESO = [241, 243, 238]

const decimal = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function textoCelda(valor, columna) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'number') {
    if (columna.type === 'money') return money(valor)
    if (columna.type === 'decimal') return decimal.format(valor)
    if (columna.type === 'int' || columna.type === 'number') return number(valor)
  }
  return String(valor)
}

function nombreArchivo(report, extension) {
  return `frannico_reporte_${report.id}_${isoDate(new Date())}.${extension}`
}

function nombreHoja(titulo, indice, usados) {
  const limpio = String(titulo)
    .replace(/[\\/?*[\]:]/g, '')
    .slice(0, 28)
  let nombre = limpio || `Seccion ${indice + 1}`
  let sufijo = 2
  while (usados.has(nombre)) {
    nombre = `${limpio.slice(0, 26)}-${sufijo}`
    sufijo += 1
  }
  usados.add(nombre)
  return nombre
}

// Separado de la descarga para poder validar el libro sin depender del navegador.
export function generarLibroExcel(report, contexto) {
  const libro = XLSX.utils.book_new()
  const usados = new Set(['Resumen'])

  const resumen = [
    ['FranNico GLP — Reporte de gestión'],
    [report.title],
    [contexto],
    [`Generado: ${new Date().toLocaleString('es-PE')}`],
    [],
    ['Indicador', 'Valor', 'Detalle'],
    ...report.kpis.map((kpi) => [kpi.label, kpi.value, kpi.note]),
    [],
  ]
  if (report.notes.length) {
    resumen.push(['Notas del reporte'])
    report.notes.forEach((nota) => resumen.push([nota]))
  }
  const hojaResumen = XLSX.utils.aoa_to_sheet(resumen)
  hojaResumen['!cols'] = [{ wch: 30 }, { wch: 28 }, { wch: 58 }]
  XLSX.utils.book_append_sheet(libro, hojaResumen, 'Resumen')

  report.sections.forEach((seccion, indice) => {
    const encabezados = seccion.columns.map((columna) => columna.label)
    const filas = seccion.rows.map((fila) => seccion.columns.map((columna) => fila[columna.key] ?? ''))
    const hoja = XLSX.utils.aoa_to_sheet([encabezados, ...filas])

    hoja['!cols'] = seccion.columns.map((columna) => ({
      wch:
        columna.type === 'money'
          ? 16
          : columna.type === 'date'
            ? 13
            : Math.max(12, Math.min(42, columna.label.length + 4)),
    }))
    if (filas.length) {
      hoja['!autofilter'] = {
        ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: filas.length, c: encabezados.length - 1 } }),
      }
    }
    filas.forEach((fila, filaIndex) => {
      seccion.columns.forEach((columna, columnaIndex) => {
        const valor = fila[columnaIndex]
        if (typeof valor !== 'number') return
        const celda = hoja[XLSX.utils.encode_cell({ r: filaIndex + 1, c: columnaIndex })]
        if (!celda) return
        if (columna.type === 'money') celda.z = '"S/ " #,##0.00'
        else if (columna.type === 'decimal') celda.z = '#,##0.0'
        else if (columna.type === 'int' || columna.type === 'number') celda.z = '#,##0'
      })
    })

    XLSX.utils.book_append_sheet(libro, hoja, nombreHoja(seccion.title, indice, usados))
  })

  return libro
}

export function exportarExcel(report, contexto) {
  XLSX.writeFile(generarLibroExcel(report, contexto), nombreArchivo(report, 'xlsx'))
}

function dibujarPie(doc) {
  const total = doc.getNumberOfPages()
  const alto = doc.internal.pageSize.getHeight()
  const ancho = doc.internal.pageSize.getWidth()
  for (let pagina = 1; pagina <= total; pagina += 1) {
    doc.setPage(pagina)
    doc.setDrawColor(...HUESO)
    doc.line(12, alto - 12, ancho - 12, alto - 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...ACERO)
    doc.text('Uso interno · Inversiones Ventas y Servicios Generales FranNico E.I.R.L.', 12, alto - 8)
    doc.text(`Página ${pagina} de ${total}`, ancho - 12, alto - 8, { align: 'right' })
  }
}

export function exportarPDF(report, contexto) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const ancho = doc.internal.pageSize.getWidth()
  const altoPagina = doc.internal.pageSize.getHeight()
  const margen = 12

  doc.setFillColor(...FLAME)
  doc.rect(0, 0, ancho, 21, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text('FRANNICO GLP · REPORTES', margen, 10)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(report.title, margen, 16)

  doc.setTextColor(...TINTA)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(doc.splitTextToSize(contexto, ancho - margen * 2 - 52), margen, 28)
  doc.setTextColor(...ACERO)
  doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, ancho - margen, 28, { align: 'right' })

  const pares = []
  for (let i = 0; i < report.kpis.length; i += 2) {
    const primero = report.kpis[i]
    const segundo = report.kpis[i + 1]
    pares.push([primero.label, primero.value, segundo?.label || '', segundo?.value || ''])
  }
  autoTable(doc, {
    startY: 33,
    head: [['Indicador', 'Valor', 'Indicador', 'Valor']],
    body: pares,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: TINTA, lineColor: HUESO },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 1: { fontStyle: 'bold' }, 3: { fontStyle: 'bold' } },
    margin: { left: margen, right: margen },
  })
  let y = (doc.lastAutoTable?.finalY || 33) + 9

  report.sections.forEach((seccion) => {
    // Evita dibujar un título o una nota fuera de la página cuando la tabla anterior terminó abajo.
    if (y > altoPagina - 38) {
      doc.addPage()
      y = 16
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...TINTA)
    doc.text(seccion.title, margen, y)
    y += 4

    if (seccion.note) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...ACERO)
      const lineas = doc.splitTextToSize(seccion.note, ancho - margen * 2)
      doc.text(lineas, margen, y)
      y += lineas.length * 3.6 + 1
    }

    if (!seccion.rows.length) {
      doc.setFontSize(8.5)
      doc.text('Sin datos para los filtros seleccionados.', margen, y + 2)
      y += 9
      return
    }

    const columnasNumericas = {}
    seccion.columns.forEach((columna, index) => {
      if (['money', 'number', 'int', 'decimal'].includes(columna.type)) {
        columnasNumericas[index] = { halign: 'right' }
      }
    })

    autoTable(doc, {
      startY: y,
      head: [seccion.columns.map((columna) => columna.label)],
      body: seccion.rows.map((fila) => seccion.columns.map((columna) => textoCelda(fila[columna.key], columna))),
      styles: {
        font: 'helvetica',
        fontSize: 7.2,
        cellPadding: 1.5,
        overflow: 'linebreak',
        textColor: TINTA,
        lineColor: HUESO,
      },
      headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold', fontSize: 7.4 },
      alternateRowStyles: { fillColor: HUESO },
      columnStyles: columnasNumericas,
      margin: { left: margen, right: margen, bottom: 16 },
    })
    y = (doc.lastAutoTable?.finalY || y) + 8
  })

  if (report.notes.length) {
    if (y > altoPagina - 30) {
      doc.addPage()
      y = 16
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(...TINTA)
    doc.text('Notas', margen, y)
    y += 4
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...ACERO)
    report.notes.forEach((nota) => {
      doc.text(doc.splitTextToSize(`• ${nota}`, ancho - margen * 2), margen, y)
      y += 4
    })
  }

  dibujarPie(doc)
  doc.save(nombreArchivo(report, 'pdf'))
}
