# Movie quiz factory

A React and Express starter for a movie quiz app.

## Local development

Use Node.js 24.12 or newer with npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [Movie quiz factory](http://127.0.0.1:5173) to see the backend connection status. Express listens on `127.0.0.1:3000`, and Vite forwards requests under `/api` to Express. `GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

The backend loads `server/.env` if the file exists. Use `server/.env.example` as the template and keep real keys in `server/.env`. The health check works with the API keys left empty.

## Checks and builds

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript in both workspaces. |
| `npm run build` | Build the client to `client/dist` and compile the server to `server/dist`. |
| `npm run start --workspace server` | Run the compiled backend. |
