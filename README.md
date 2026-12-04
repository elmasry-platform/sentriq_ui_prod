# sentriq_ui_prod

The real SENTRIQ web app. No mock data path.

- Public home, `/portal/login`, `/portal/accept`, and the role screens under `/portal` (employee, forms, admin, owner, subowner, superadmin).
- `/portal/forms` has a builder: edit sections and questions, saved through the server (`PUT /v1/forms/{id}`).
- No `/app` or `/demo` screens, no mock services, no browser-stored data. The only thing kept in the browser is the language choice.
- The old demo front end stays in `elmasry-platform/sentriq_ui` (Vercel demo) and is not changed.

## Commands

- `pnpm test` unit tests. `pnpm typecheck`. `pnpm build` (needs `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_BACKEND_URL`).
- `pnpm test:e2e` real journey on staging: sign in, build a form with two sections and two questions, save, reload, read it back from `GET /v1/forms/{id}`. Needs `E2E_BASE_URL`, `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_BACKEND_URL`. `scripts/serve-out.mjs out 4310` serves the build.
- The backend answers CORS only for its listed UI origins. From any other origin (localhost, CI) the journey relays the browser's backend calls through Node, so the backend and database are still real. Set `E2E_NO_RELAY=1` when serving from a listed origin.

## Toolchain notes

- TypeScript stays on 5.7.x on purpose. `lib/portal/errors.test.ts` loads `i18n.tsx` with `ts.transpileModule`, and the 7.x preview (typescript-go) ships no JS compiler API, so typecheck and the test run fail on it. `.github/dependabot.yml` ignores `typescript >= 6`; drop that ignore when the API returns.
