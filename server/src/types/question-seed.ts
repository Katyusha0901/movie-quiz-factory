import type { QuizFactId, QuizMedia } from './quiz-materials.ts';
import type { Difficulty, QuestionType } from './quiz.ts';

export interface AIQuestionSeed {
  id: number;
  subject: string;
  correctAnswer: string;
  excludedAnswers?: string[];
  difficulty: Difficulty;
  type: QuestionType;
}

export interface QuestionSeed extends AIQuestionSeed {
  factIds: QuizFactId[];
  imageId: QuizMedia['id'] | null;
  explanation: string;
  templateId: string;
  checkedKeys: readonly string[];
}

export interface QuestionSeedGroup {
  category: string;
  description: string;
  questions: QuestionSeed[];
}

export interface AIQuizInput {
  movieTitle: string;
  quizzes: { category: string; questions: AIQuestionSeed[] }[];
}

export interface GroqQuestion {
  id: number;
  question: string;
  options: string[];
}
