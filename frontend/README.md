# EventSphere registration demo

Use Node.js 24 and npm on your computer. The browser editor alone cannot run the SQLite server.

## Run locally

1. Open a terminal in the repository root and run `cd frontend`, then `npm ci`.
2. Run `npm run api` and leave it running on 127.0.0.1 port 3001.
3. In a second terminal in `frontend`, run `npm run dev`. Open the local URL Vite prints.
4. Choose View Event, then Register for Event. Use a test email. Return to the event and check that one seat was taken. Registering the same email again for that event should leave the count unchanged.

## Verify changes

Run `npm run test:api` for isolated SQLite tests and `npm run build` to check the React build. The tests use an in-memory database and never modify saved registrations.

## Storage and availability

The API creates `frontend/registrations.sqlite` locally. Keep it out of Git. It contains participant names and emails. Use demo data only. This setup is for local development.

Vite proxies `/api` to the Node server. Seat counts refresh after submission, on navigation and every 15 seconds. If counts cannot load, the event cards show total capacity. The server checks capacity and duplicate emails before saving each registration.

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
