import { CylinderGlyph } from './CylinderGlyph'

export function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[3px] bg-flame text-white">
        <CylinderGlyph className="h-6 w-4" />
      </span>
      <span className="min-w-0">
        <span className={`block font-display font-bold leading-none tracking-[-0.03em] ${compact ? 'text-lg' : 'text-[22px]'}`}>
          FranNico
        </span>
        <span className="mt-1 block truncate text-[11px] leading-none text-acero">
          {compact ? 'GLP Chepén' : 'Ventas de GLP en Chepén'}
        </span>
      </span>
    </div>
  )
}
