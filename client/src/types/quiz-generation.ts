export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type QuizQuestionType = 'text' | 'image';

type MovieFactId =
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

type QuizFactData =
  | { id: MovieFactId; category: 'movie'; value: string | number | string[] }
  | { id: `cast_${number}`; category: 'cast'; value: { name: string; characters?: string[] } }
  | { id: `crew_${number}`; category: 'crew'; value: { name: string; jobs: string[] } }
  | { id: `company_${number}`; category: 'production'; value: { name: string; originCountry?: string } };

export type QuizFact = QuizFactData & { label: string; sourceUrl: string };

export interface QuizMedia {
  id: `portrait_${number}` | `logo_${number}`;
  type: 'portrait' | 'logo';
  name: string;
  relatedFactIds: QuizFact['id'][];
  imageUrl: string;
  sourceUrl: string;
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  difficulty: QuizDifficulty;
  factIds: QuizFact['id'][];
  imageId: QuizMedia['id'] | null;
  supportingFacts: QuizFact[];
  image: QuizMedia | null;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  category: string;
  movieId: number;
  movieTitle: string;
  status: 'draft' | 'ready';
  createdAt: string;
  updatedAt: string;
  questions: QuizQuestion[];
}

export interface QuizGenerationSettings {
  readonly difficultyDistribution: Readonly<Record<QuizDifficulty, number>>;
}

export interface QuizGenerationMetadata {
  provider: 'groq';
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  groqDurationMs: number;
  totalDurationMs: number;
  requestBytes: number;
  httpStatus: number;
  rateLimits: Partial<Record<string, string>>;
}

export interface QuizGenerationResponse {
  movieId: number;
  movieTitle: string;
  generatedAt: string;
  settings: QuizGenerationSettings;
  quizzes: Quiz[];
  metadata: QuizGenerationMetadata;
}

const difficultyLabels: Record<QuizDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export function getQuizDifficultyLabel(questions: QuizQuestion[]): string {
  return [...new Set(questions.map(question => difficultyLabels[question.difficulty]))].join(' / ');
}
