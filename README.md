# Movie quiz factory

A React and Express starter for a movie quiz app.

## Local development

Use Node.js 24.12 or newer with npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [Movie quiz factory](http://127.0.0.1:5173) to browse the weekly trending movies in Discover. Express listens on `127.0.0.1:3000`, and Vite forwards requests under `/api` to Express. `GET /api/health` returns HTTP 200 with `{"status":"ok"}`.

The backend loads `server/.env` if the file exists. Use `server/.env.example` as the template and keep real keys in `server/.env`. The health check works with the API keys left empty.

## TMDB

Set `TMDB_ACCESS_TOKEN` in `server/.env` to your [TMDB API Read Access Token](https://developer.themoviedb.org/docs/authentication-application), then restart the backend. Express uses the token for Bearer authentication with TMDB.

Request the weekly trending list after starting the backend.

```sh
curl http://127.0.0.1:3000/api/movies/trending
```

The endpoint fetches the first English-language page and returns `source`, `period`, `fetchedAt` (UTC ISO 8601), and `movies`. It includes movies released by the current UTC date, excludes adult movies, and orders the list by descending `popularity`. The backend caches the TMDB image configuration in memory until restart. Missing images have `null` URLs. An empty result returns HTTP 200 with `movies: []`.

Error responses contain `error.code` and `error.message`.

| HTTP status | Error code |
| --- | --- |
| 503 | `TMDB_NOT_CONFIGURED`, `TMDB_RATE_LIMITED`, `TMDB_UNAVAILABLE` |
| 502 | `TMDB_AUTH_ERROR`, `TMDB_INVALID_RESPONSE` |
| 504 | `TMDB_TIMEOUT` |

## Checks and builds

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript in both workspaces. |
| `npm run build` | Build the client to `client/dist` and compile the server to `server/dist`. |
| `npm run start --workspace server` | Run the compiled backend. |
