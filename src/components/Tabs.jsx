import { useRef } from 'react'

export function Tabs({ idPrefix, items, value, onChange, label, className = '' }) {
  const refs = useRef([])

  function handleKeyDown(event, index) {
    const last = items.length - 1
    let next = null

    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last

    if (next === null) return
    event.preventDefault()
    onChange(items[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div role="tablist" aria-label={label} className={className}>
      {items.map((item, index) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            ref={(node) => {
              refs.current[index] = node
            }}
            id={`${idPrefix}-tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`relative min-h-11 shrink-0 border-b-2 px-3 text-sm font-semibold transition-colors ${
              active ? 'border-flame text-tinta' : 'border-transparent text-acero hover:text-tinta'
            }`}
          >
            {item.label}
            {item.count === undefined ? null : (
              <span
                className={`ml-1.5 inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  active ? 'bg-flame text-white' : 'bg-neblina text-acero'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
