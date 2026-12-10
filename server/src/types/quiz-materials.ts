export type MovieFactId =
  | 'movie_title'
  | 'movie_original_title'
  | 'movie_overview'
  | 'movie_tagline'
  | 'movie_release_date'
  | 'movie_runtime'
  | 'movie_genres'
  | 'movie_budget'
  | 'movie_revenue'
  | 'movie_original_language'
  | 'movie_spoken_languages'
  | 'movie_production_countries';

export type MovieFactValue = string | number | string[];

export interface CastFactValue {
  name: string;
  characters?: string[];
}

export interface CrewFactValue {
  name: string;
  jobs: string[];
}

export interface CompanyFactValue {
  name: string;
  originCountry?: string;
}

export type GenerationFact = { label: string } & (
  | { id: MovieFactId; category: 'movie'; value: MovieFactValue }
  | { id: `cast_${number}`; category: 'cast'; value: CastFactValue }
  | { id: `crew_${number}`; category: 'crew'; value: CrewFactValue }
  | { id: `company_${number}`; category: 'production'; value: CompanyFactValue }
);

export type QuizFactId = GenerationFact['id'];
export type QuizFact = GenerationFact & { sourceUrl: string };

export interface GenerationMedia {
  id: `portrait_${number}` | `logo_${number}`;
  type: 'portrait' | 'logo';
  name: string;
  relatedFactIds: QuizFactId[];
}

export interface QuizMedia extends GenerationMedia {
  imageUrl: string;
  sourceUrl: string;
}

interface QuizMovie {
  id: number;
  title: string;
}

export interface QuizMaterials {
  movie: QuizMovie;
  fetchedAt: string;
  facts: QuizFact[];
  media: QuizMedia[];
  keywords: string[];
}

export interface GenerationInput {
  movie: QuizMovie;
  facts: GenerationFact[];
  media: GenerationMedia[];
  keywords: string[];
}
