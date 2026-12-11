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

### Movie details

Select **Explore movie** on Discover or open `/movies/:id` in the client. The movie page loads the source materials once and provides Overview, Cast, Crew, Production, Gallery, and Keywords tabs. The gallery opens larger previews and the page links directly to the relevant TMDB sources.

Use a positive 32-bit TMDB movie ID to request the source materials for a released film.

```sh
curl http://127.0.0.1:3000/api/movies/1368337
```

`GET /api/movies/:id` returns `source`, `fetchedAt` (UTC ISO 8601), `movie`, `cast`, `crew`, `companies`, `keywords`, and `images`. The film must have status `Released` and a valid release date through the current UTC day. `movie.creditsSourceUrl` links to the full TMDB credits for verifying roles and jobs.

- Cast is ordered by credit order and limited to 30 unique people. Each `character` array preserves distinct character credits.
- Crew is limited to 20 unique people after grouping all allowed jobs by person and sorting by job priority.
- The gallery returns up to five posters and ten backdrops. It prioritizes images with at least five votes, then ranks by rating and vote count. Each image ID is its TMDB file path, and its `sourceUrl` links to the corresponding TMDB gallery.
- Missing collections use empty arrays. Missing text or individual images and unknown runtime, budget, or revenue use `null`.

The route also returns the TMDB errors above.

| HTTP status | Error code |
| --- | --- |
| 400 | `INVALID_MOVIE_ID` |
| 403 | `MOVIE_ADULT` |
| 404 | `MOVIE_NOT_FOUND` |
| 422 | `MOVIE_NOT_RELEASED` |

### Quiz material preparation

`buildQuizMaterials` in `server/src/services/quiz-materials.ts` takes a `MovieDetailsResponse` and builds the backend registry of facts and media. It keeps the original source links, the fetch timestamp, stable fact and media IDs, and the links from each image to its supporting facts. One portrait can reference both cast and crew credits for the same person. The media registry contains available portraits and company logos. Keywords remain a separate list for thematic context.

`buildGenerationInput` projects the registry into the original Gemini input. The Groq workflow uses a separate projection of the question seeds. Both functions operate on data already available in memory.

## Gemini

Set `GEMINI_API_KEY` in `server/.env` for structured generation. `GEMINI_MODEL` accepts a bare model ID and defaults to `gemini-3.5-flash-lite`. The key is read when the Gemini service is called.

`generateStructuredContent` in `server/src/services/gemini.ts` accepts a text prompt and a JSON schema, with an optional system instruction, output token limit, and abort signal. It posts one text request to Gemini's REST `generateContent` method using Node.js `fetch`, with the API key in the `x-goog-api-key` header. The service passes the schema through and uses a 120-second timeout.

The result contains parsed JSON as `unknown` and metadata for the model, token counts when provided, and request duration. Callers validate the application-specific shape. Failures throw a `GeminiError` with a stable code and, when available, an HTTP status or recognized completion reason.

### Original Gemini prompt and validation

`server/src/types/quiz.ts` separates the generated response from the application’s quiz and question models. The application models have identifiers, timestamps, draft or ready status, and snapshots of supporting facts and image data for later review.

`buildQuizGenerationPrompt` in `server/src/prompts/quiz-generation.ts` returns the prompt, system instruction, and JSON schema for one batch of five English quizzes. Each quiz has six questions with four options, one correct answer, and at least one text and one visual question. The default mix is two easy, two medium, and two hard questions per quiz. Both the prompt builder and validator accept a different mix of nonnegative integers that total six.

`validateGeneratedQuizzes` in `server/src/services/quiz-validation.ts` accepts an unknown response and the full movie materials. It checks the shape, counts, difficulty mix, distinct quiz titles, categories and answer options, and exact fact and image references. An image question must cite at least one fact linked to its image. Success contains a typed response. Failure contains English messages with stable codes and paths to the affected fields.

The prompt addresses factual correctness, semantic uniqueness, thematic fit, distractor quality, and whether answering a visual question requires its image. These checks belong to the editor’s review.

## Generate movie quiz drafts with Groq

Set `GROQ_API_KEY` in `server/.env` and restart the backend. `GROQ_MODEL` defaults to `openai/gpt-oss-120b`. The quiz generation endpoint uses Groq with strict Structured Outputs and low reasoning effort. Provider credentials stay on the server.

Send a POST with the movie ID in the path. The backend obtains the movie details and prepares the quiz materials once. All 30 questions default to `easy`.

```sh
curl -X POST http://127.0.0.1:3000/api/movies/1368337/quizzes
```

The five templates in `server/src/templates/quiz-templates.ts` select facts, exact answers, exclusions, and linked portraits. They use fallback topics when data is missing and reject movies with too little material. The server sends the title, categories, and compact seeds in one Groq request. Groq returns only question IDs, wording, and options.

The server checks the response shape, question IDs, nonempty question text, four unique nonempty options, the exact seeded answer, and excluded options. It preserves the generated text and shuffles the option order. Before returning the drafts, it creates explanations from the seeded facts, restores sources and images, and checks the batch counts, question types, difficulty levels, answer indices, and fact and image links. The editor reviews the wording, factual accuracy, and quality of the options before marking a quiz ready.

HTTP 200 contains `movieId`, `movieTitle`, `generatedAt`, `settings`, and five `quizzes` with status `draft`. The response includes supporting fact and image snapshots. The `metadata` object includes the provider, model, available token counts and rate-limit headers, `requestBytes`, `groqDurationMs`, and `totalDurationMs`. Drafts are returned in the response.

Generation errors include `error.code`, `error.message`, and `error.stage` when available. Missing materials use HTTP 422. Invalid generated content uses HTTP 502 and can include `error.issues` with validation codes, messages, paths, and question IDs. Provider unavailability and rate limits use HTTP 503. A rate-limit response passes along a valid Groq `Retry-After` header when available. Timeouts use HTTP 504. A client disconnect cancels pending upstream work where possible.

## Checks and builds

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check TypeScript in both workspaces. |
| `npm run build` | Build the client to `client/dist` and compile the server to `server/dist`. |
| `npm run start --workspace server` | Run the compiled backend. |
