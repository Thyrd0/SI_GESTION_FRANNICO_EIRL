export function CylinderGlyph({ className = '', title }) {
  return (
    <svg
      viewBox="0 0 40 64"
      className={className}
      fill="none"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <rect x="14" y="1.5" width="12" height="5" rx="1.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.6" />
      <path d="M17 7v5M23 7v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M10.8 17.5c0-3.4 4.1-5.5 9.2-5.5s9.2 2.1 9.2 5.5V53c0 5.1-4 8-9.2 8s-9.2-2.9-9.2-8V17.5Z"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeWidth="2.2"
      />
      <path d="M10.8 27.5h18.4" stroke="currentColor" strokeWidth="2" />
      <path d="M16.2 40h7.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M16.2 46h7.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
