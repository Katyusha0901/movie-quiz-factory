export interface NamedCode {
  code: string;
  name: string | null;
}

export interface MovieDetails {
  id: number;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  tagline: string | null;
  releaseDate: string;
  status: 'Released';
  runtime: number | null;
  genres: string[];
  popularity: number;
  voteAverage: number;
  voteCount: number;
  budget: number | null;
  revenue: number | null;
  originalLanguage: string | null;
  spokenLanguages: NamedCode[];
  productionCountries: NamedCode[];
  posterUrl: string | null;
  backdropUrl: string | null;
  sourceUrl: string;
  creditsSourceUrl: string;
}

export interface MovieCreditPerson {
  id: number;
  name: string;
  profileUrl: string | null;
  sourceUrl: string;
}

export interface MovieCastMember extends MovieCreditPerson {
  character: string[];
  order: number;
}

export interface MovieCrewMember extends MovieCreditPerson {
  jobs: string[];
}

export interface MovieCompany {
  id: number;
  name: string;
  originCountry: string | null;
  logoUrl: string | null;
  sourceUrl: string;
}

export interface MovieImage {
  id: string;
  url: string;
  sourceUrl: string;
}

export interface MovieDetailsResponse {
  source: 'TMDB';
  fetchedAt: string;
  movie: MovieDetails;
  cast: MovieCastMember[];
  crew: MovieCrewMember[];
  companies: MovieCompany[];
  keywords: string[];
  images: {
    posters: MovieImage[];
    backdrops: MovieImage[];
  };
}
