# AGENTS.md

## Commands
- Requires Node 18+ (Vite 5). Install with `npm install`.
- Dev server: `npm run dev` (Vite defaults to 5173; use `npm run dev -- --port 4173` if needed).
- Build: `npm run build`. Preview production build: `npm run preview` (serves `dist`, usually 4173).
- There are no frontend test, lint, or typecheck scripts; `npm run build` is the repo-level frontend verification. Backend Django tests exist in `apps/ventas/tests.py` and `apps/usuarios/tests.py`; run them from `frannico_backend` with `.\.venv\Scripts\python.exe manage.py test`. If the PostgreSQL role lacks `CREATEDB`, prefix the command with `$env:DATABASE_URL='sqlite:///C:/Users/ANGEL/AppData/Local/Temp/opencode/frannico_test.sqlite3'`.
- No secrets are needed by the frontend. `VITE_API_URL` is optional: by default the client uses the same host and port `8000`, so the Django backend must be running.

## Architecture
- Entry flow: `index.html` -> `src/main.jsx` -> `src/App.jsx`.
- `App.jsx` owns all state (`view`, orders, inventory, loans, FISE vales, movements, loan draft, toasts) and every mutation handler.
- Navigation is in-memory, not URL-based routing. `AppShell` renders the desktop sidebar and mobile bottom nav; reloading resets everything to `src/data/mock.js`.
- Pages are in `src/pages`, shared UI in `src/components`, helpers in `src/lib`. Theme tokens live in `tailwind.config.js`; shared classes in `src/index.css`.
- `Contexto_Proyecto_FranNico.md` is the business/data-model source of truth and contains the Django integration plan. Keep domain changes consistent with it.
- This is a mock/prototype: no persistence, authentication, role enforcement, or FISE audit history yet.

## Stock invariants (avoid double-discounting)
- Inventory rows are keyed by `productoId` and contain `llenos`, `vacios`, `prestados`; `updateStock` clamps values at 0.
- Delivery with empty returned: `llenos -= n`, `vacios += n`.
- Delivery without empty: `llenos -= n`; its separate loan must only do `prestados += n`.
- Manual loan: `llenos -= n`, `prestados += n`.
- Loan return: `prestados -= n`, `vacios += n`.
- Delivery-linked loans use `origen: 'entrega-sin-vacio'` and `entregaId`; saving one marks the order `prestamoRegistrado` and must not subtract `llenos` again.
- Sales include FISE vales at S/20 each. New vales start pending and are conciliated later via the owner's SMS. Do not add invoice/receipt issuance (RN-08).

## Conventions
- UI copy is Peruvian Spanish. Use `money()`/`parseMoney()` from `src/lib/format.js` and date helpers from `src/lib/dates.js`; avoid inline formatting and `new Date('YYYY-MM-DD')` (timezone drift).
- Mock/record fields use `productoId`; form-local state may use `productId`, but map at save boundaries.
- Preserve the flat industrial route-sheet visual system: 3px radii, Tailwind palette/font tokens, no gradients, soft shadows, or generic SaaS cards.
- Route and loan screens are mobile-first; inventory and FISE use desktop tables with mobile fallbacks. Verify layouts from 320 to 1440 px.
- Preserve accessibility: 44px touch targets, visible focus, labeled controls, accessible `Modal`/`Tabs`, and scroll wrappers around wide tables.
- `dist/`, `node_modules/`, and `dev-*.log` are generated/local; do not edit or commit them.
