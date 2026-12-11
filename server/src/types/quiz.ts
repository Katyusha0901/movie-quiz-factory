import type { GenerationMedia, QuizFact, QuizFactId, QuizMedia } from './quiz-materials.ts';

export const QUESTION_TYPES = ['text', 'image'] as const;
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export type QuestionType = typeof QUESTION_TYPES[number];
export type Difficulty = typeof DIFFICULTIES[number];
export type QuizStatus = 'draft' | 'ready';

export const QUIZ_GENERATION_RULES = {
  quizCount: 5,
  questionsPerQuiz: 6,
  optionsPerQuestion: 4,
  correctAnswersPerQuestion: 1,
  minimumTextQuestions: 1,
  minimumImageQuestions: 1,
  language: 'English',
} as const;

export interface QuizGenerationSettings {
  readonly difficultyDistribution: Readonly<Record<Difficulty, number>>;
}

export const DEFAULT_QUIZ_GENERATION_SETTINGS: QuizGenerationSettings = {
  difficultyDistribution: { easy: 2, medium: 2, hard: 2 },
};

export const DIFFICULTY_DISTRIBUTION_REQUIREMENT =
  `Difficulty counts must be non-negative integers totaling ${QUIZ_GENERATION_RULES.questionsPerQuiz} per quiz.`;

export function hasValidDifficultyDistribution(settings: QuizGenerationSettings): boolean {
  const distribution = settings?.difficultyDistribution;
  if (
    !distribution ||
    typeof distribution !== 'object' ||
    Array.isArray(distribution) ||
    Object.keys(distribution).length !== DIFFICULTIES.length
  ) {
    return false;
  }

  const counts = DIFFICULTIES.map(difficulty => distribution[difficulty]);
  return DIFFICULTIES.every(difficulty => Object.hasOwn(distribution, difficulty)) &&
    counts.every(count => Number.isInteger(count) && count >= 0) &&
    counts.reduce((total, count) => total + count, 0) === QUIZ_GENERATION_RULES.questionsPerQuiz;
}

export interface GeneratedQuestion {
  type: QuestionType;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  difficulty: Difficulty;
  factIds: QuizFactId[];
  imageId: GenerationMedia['id'] | null;
}

export interface GeneratedQuiz {
  title: string;
  description: string;
  category: string;
  questions: GeneratedQuestion[];
}

export interface GeneratedQuizResponse {
  quizzes: GeneratedQuiz[];
}

export const GENERATED_QUIZ_FIELDS = ['title', 'description', 'category', 'questions'] as const;
export const GENERATED_QUESTION_FIELDS = [
  'type', 'question', 'options', 'correctAnswerIndex',
  'explanation', 'difficulty', 'factIds', 'imageId',
] as const;

export interface QuizQuestion extends GeneratedQuestion {
  id: string;
  supportingFacts: QuizFact[];
  image: QuizMedia | null;
}

export interface Quiz extends Omit<GeneratedQuiz, 'questions'> {
  id: string;
  movieId: number;
  movieTitle: string;
  status: QuizStatus;
  createdAt: string;
  updatedAt: string;
  questions: QuizQuestion[];
}
