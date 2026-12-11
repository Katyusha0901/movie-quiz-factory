import { randomInt, randomUUID } from 'node:crypto';
import { buildGroqQuizPrompt } from '../prompts/groq-quiz-generation.ts';
import type { GroqQuestion, QuestionSeedGroup } from '../types/question-seed.ts';
import type { QuizFact, QuizFactId, QuizMaterials, QuizMedia } from '../types/quiz-materials.ts';
import {
  DIFFICULTIES,
  QUIZ_GENERATION_RULES,
  type Difficulty,
  type GeneratedQuestion,
  type GeneratedQuizResponse,
  type Quiz,
  type QuizGenerationResponse,
  type QuizGenerationSettings,
  type QuizQuestion,
} from '../types/quiz.ts';
import { generateGroqStructuredContent, GroqError, type GroqStructuredResult } from './groq.ts';
import { getMovieDetails } from './movie-details.ts';
import { buildAIQuizInput, buildQuestionSeeds, QuestionSeedError } from './question-seeds.ts';
import { buildQuizMaterials } from './quiz-materials.ts';
import { validateGeneratedQuizzes, validateGroqQuestions, type QuizValidationIssue } from './quiz-validation.ts';
import { TmdbError } from './tmdb.ts';

const ERROR_MESSAGES = {
  QUIZ_INVALID_SETTINGS: 'Difficulty must be easy, medium, or hard.',
  QUIZ_NO_FACTS: 'No supporting facts are available for this movie.',
  QUIZ_NO_IMAGES: 'No portraits are available for visual questions.',
  QUIZ_VALIDATION_FAILED: 'The generated quizzes did not pass validation.',
  QUIZ_MATERIAL_REFERENCE_MISSING: 'A validated question could not be resolved to its source materials.',
  QUIZ_GENERATION_CANCELLED: 'Quiz generation was cancelled.',
  QUIZ_GENERATION_INTERNAL_ERROR: 'Quiz generation could not be completed.',
};

export type QuizGenerationErrorCode = keyof typeof ERROR_MESSAGES;
export type QuizGenerationStage =
  | 'fetch_materials'
  | 'prepare_materials'
  | 'groq'
  | 'validate_response'
  | 'build_quizzes';

export class QuizGenerationError extends Error {
  readonly code: QuizGenerationErrorCode;
  readonly stage: QuizGenerationStage;
  readonly issues?: QuizValidationIssue[];
  readonly metadata?: GroqStructuredResult['metadata'];

  constructor(
    code: QuizGenerationErrorCode,
    stage: QuizGenerationStage,
    issues?: QuizValidationIssue[],
    metadata?: GroqStructuredResult['metadata'],
  ) {
    super(ERROR_MESSAGES[code]);
    this.name = 'QuizGenerationError';
    this.code = code;
    this.stage = stage;
    this.issues = issues;
    this.metadata = metadata;
  }
}

function buildQuestion(
  question: GeneratedQuestion,
  facts: ReadonlyMap<QuizFactId, QuizFact>,
  media: ReadonlyMap<QuizMedia['id'], QuizMedia>,
): QuizQuestion {
  const supportingFacts = question.factIds.map(id => {
    const fact = facts.get(id);
    if (!fact) {
      throw new QuizGenerationError('QUIZ_MATERIAL_REFERENCE_MISSING', 'build_quizzes');
    }
    return structuredClone(fact);
  });

  let image: QuizMedia | null = null;
  if (question.type === 'image') {
    const source = question.imageId === null ? undefined : media.get(question.imageId);
    if (!source) {
      throw new QuizGenerationError('QUIZ_MATERIAL_REFERENCE_MISSING', 'build_quizzes');
    }
    image = structuredClone(source);
  }

  return { ...question, id: randomUUID(), supportingFacts, image };
}

function buildDrafts(
  response: GeneratedQuizResponse,
  materials: QuizMaterials,
  generatedAt: string,
): Quiz[] {
  const facts = new Map(materials.facts.map(fact => [fact.id, fact]));
  const media = new Map(materials.media.map(item => [item.id, item]));

  return response.quizzes.map(quiz => ({
    ...quiz,
    id: randomUUID(),
    movieId: materials.movie.id,
    movieTitle: materials.movie.title,
    status: 'draft',
    createdAt: generatedAt,
    updatedAt: generatedAt,
    questions: quiz.questions.map(question => buildQuestion(question, facts, media)),
  }));
}

function assembleGeneratedQuizzes(
  groups: readonly QuestionSeedGroup[],
  questionsById: ReadonlyMap<number, GroqQuestion>,
): GeneratedQuizResponse {
  return {
    quizzes: groups.map(({ category, description, questions }) => ({
      title: category,
      category,
      description,
      questions: questions.map(seed => {
        const generated = questionsById.get(seed.id);
        if (!generated) {
          throw new QuizGenerationError('QUIZ_MATERIAL_REFERENCE_MISSING', 'build_quizzes');
        }
        const options = [...generated.options];
        for (let index = options.length - 1; index > 0; index--) {
          const position = randomInt(index + 1);
          [options[index], options[position]] = [options[position], options[index]];
        }
        return {
          question: generated.question,
          options,
          correctAnswerIndex: options.indexOf(seed.correctAnswer),
          type: seed.type,
          difficulty: seed.difficulty,
          explanation: seed.explanation,
          factIds: seed.factIds,
          imageId: seed.imageId,
        };
      }),
    })),
  };
}

export async function generateMovieQuizzes(
  movieId: number,
  difficulty: Difficulty = 'easy',
  signal?: AbortSignal,
): Promise<QuizGenerationResponse> {
  const startedAt = performance.now();
  let stage: QuizGenerationStage = 'prepare_materials';

  try {
    signal?.throwIfAborted();
    if (!DIFFICULTIES.includes(difficulty)) {
      throw new QuizGenerationError('QUIZ_INVALID_SETTINGS', stage);
    }
    const usedSettings: QuizGenerationSettings = {
      difficultyDistribution: { easy: 0, medium: 0, hard: 0, [difficulty]: QUIZ_GENERATION_RULES.questionsPerQuiz },
    };

    stage = 'fetch_materials';
    const details = await getMovieDetails(movieId, signal);
    signal?.throwIfAborted();

    stage = 'prepare_materials';
    const materials = buildQuizMaterials(details);
    if (materials.facts.length === 0) {
      throw new QuizGenerationError('QUIZ_NO_FACTS', stage);
    }
    if (!materials.media.some(image => image.type === 'portrait')) {
      throw new QuizGenerationError('QUIZ_NO_IMAGES', stage);
    }
    const seeds = buildQuestionSeeds(details, materials, difficulty);
    const request = buildGroqQuizPrompt(buildAIQuizInput(details.movie.title, seeds));

    stage = 'groq';
    const result = await generateGroqStructuredContent(request, signal);
    signal?.throwIfAborted();

    stage = 'validate_response';
    const questions = validateGroqQuestions(result.data, seeds);
    if (!questions.valid) {
      throw new QuizGenerationError('QUIZ_VALIDATION_FAILED', stage, questions.issues, result.metadata);
    }
    const assembled = assembleGeneratedQuizzes(seeds, questions.data);
    const validation = validateGeneratedQuizzes(assembled, materials, usedSettings);
    if (!validation.valid) {
      throw new QuizGenerationError('QUIZ_VALIDATION_FAILED', stage, validation.issues, result.metadata);
    }

    stage = 'build_quizzes';
    const generatedAt = new Date().toISOString();
    const quizzes = buildDrafts(validation.data, materials, generatedAt);
    const { durationMs, ...usage } = result.metadata;

    return {
      movieId: materials.movie.id,
      movieTitle: materials.movie.title,
      generatedAt,
      settings: usedSettings,
      quizzes,
      metadata: {
        ...usage,
        provider: 'groq',
        groqDurationMs: durationMs,
        totalDurationMs: Math.round(performance.now() - startedAt),
      },
    };
  } catch (error) {
    if (signal?.aborted) {
      throw new QuizGenerationError('QUIZ_GENERATION_CANCELLED', stage);
    }
    if (error instanceof TmdbError || error instanceof GroqError || error instanceof QuizGenerationError ||
        error instanceof QuestionSeedError) {
      throw error;
    }
    throw new QuizGenerationError('QUIZ_GENERATION_INTERNAL_ERROR', stage);
  }
}
