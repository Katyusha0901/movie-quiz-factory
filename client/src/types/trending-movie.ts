export interface TrendingMovie {
  id: number;
  title: string;
  overview: string;
  releaseDate: string;
  popularity: number;
  voteAverage: number;
  voteCount: number;
  posterUrl: string | null;
  backdropUrl: string | null;
  sourceUrl: string;
}

export interface TrendingMoviesResponse {
  source: 'TMDB';
  period: 'week';
  fetchedAt: string;
  movies: TrendingMovie[];
}
