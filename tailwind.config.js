/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        hueso: '#F1F3EE',
        papel: '#FBFCF8',
        tinta: '#182426',
        acero: '#5D6B67',
        linea: '#D4DAD2',
        neblina: '#E7EBE3',
        flame: '#C6382C',
        'flame-dark': '#9E2A21',
        lpg: '#155E78',
        'lpg-dark': '#0E4458',
        'lpg-soft': '#E2EEF1',
        brass: '#8C5A0F',
        'brass-soft': '#F7EBD3',
        pino: '#2C6B4F',
        'pino-soft': '#E3EFE7',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['Archivo', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'sheet-in': {
          from: { opacity: '0', transform: 'translateY(18px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'sheet-out': {
          from: { opacity: '1', transform: 'translateY(0)' },
          to: { opacity: '0', transform: 'translateY(14px)' },
        },
        'fade-out': {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
        'toast-out': {
          from: { opacity: '1', transform: 'translateY(0)' },
          to: { opacity: '0', transform: 'translateY(6px)' },
        },
      },
      animation: {
        'sheet-in': 'sheet-in 220ms cubic-bezier(.2,.8,.2,1) both',
        'sheet-out': 'sheet-out 180ms cubic-bezier(.4,0,.8,.2) both',
        'fade-in': 'fade-in 160ms ease-out both',
        'fade-out': 'fade-out 180ms ease-in both',
        'toast-in': 'toast-in 200ms cubic-bezier(.2,.8,.2,1) both',
        'toast-out': 'toast-out 180ms cubic-bezier(.4,0,.8,.2) both',
      },
    },
  },
  plugins: [],
}
