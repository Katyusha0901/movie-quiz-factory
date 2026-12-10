import {
  buildImageUrl,
  fetchWeeklyTrendingMovies,
  getImageConfiguration,
  isReleaseDate,
  TmdbError,
} from "./tmdb.ts";
import type {
  TrendingMovie,
  TrendingMoviesResponse,
} from "../types/trending-movie.ts";

const sourceUrl = "https://www.themoviedb.org/movie/";

function readReleasedMovie(movie: Record<string, unknown>, today: string) {
  const { adult, release_date: releaseDate } = movie;
  if (adult === true || !isReleaseDate(releaseDate) || releaseDate > today)
    return null;

  const {
    id,
    title,
    overview,
    popularity,
    vote_average: voteAverage,
    vote_count: voteCount,
  } = movie;

  if (
    adult !== false ||
    typeof id !== "number" ||
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    typeof title !== "string" ||
    typeof overview !== "string" ||
    typeof popularity !== "number" ||
    !Number.isFinite(popularity) ||
    typeof voteAverage !== "number" ||
    !Number.isFinite(voteAverage) ||
    typeof voteCount !== "number" ||
    !Number.isSafeInteger(voteCount) ||
    voteCount < 0
  ) {
    throw new TmdbError("TMDB_INVALID_RESPONSE");
  }

  return {
    id,
    title,
    overview,
    releaseDate,
    popularity,
    voteAverage,
    voteCount,
    posterPath: movie.poster_path,
    backdropPath: movie.backdrop_path,
  };
}

export async function listTrendingMovies(): Promise<TrendingMoviesResponse> {
  const results = await fetchWeeklyTrendingMovies();
  const fetchedAt = new Date().toISOString();
  const today = fetchedAt.slice(0, 10);
  const released = results
    .map((movie) => readReleasedMovie(movie, today))
    .filter((movie) => movie !== null);
  const metadata = { source: "TMDB", period: "week", fetchedAt } as const;

  if (released.length === 0) return { ...metadata, movies: [] };

  const { baseUrl, posterSize, backdropSize } = await getImageConfiguration();
  const movies: TrendingMovie[] = released
    .sort((first, second) => second.popularity - first.popularity)
    .map(({ posterPath, backdropPath, ...movie }) => ({
      ...movie,
      posterUrl: buildImageUrl(baseUrl, posterSize, posterPath),
      backdropUrl: buildImageUrl(baseUrl, backdropSize, backdropPath),
      sourceUrl: `${sourceUrl}${movie.id}`,
    }));

  return { ...metadata, movies };
}
