import { QUIZ_TEMPLATES } from '../templates/quiz-templates.ts';
import type { MovieDetailsResponse } from '../types/movie-details.ts';
import type { AIQuizInput, QuestionSeedGroup } from '../types/question-seed.ts';
import type { QuizMaterials } from '../types/quiz-materials.ts';
import { normalizeQuizText, QUIZ_GENERATION_RULES, type Difficulty } from '../types/quiz.ts';

export class QuestionSeedError extends Error {
  readonly category: string;
  readonly slot: number;

  constructor(category: string, slot: number) {
    super('The movie does not have enough distinct, verifiable material for all five quizzes.');
    this.name = 'QuestionSeedError';
    this.category = category;
    this.slot = slot;
  }
}

export function buildQuestionSeeds(
  details: MovieDetailsResponse,
  materials: QuizMaterials,
  difficulty: Difficulty = 'easy',
): QuestionSeedGroup[] {
  const facts = new Set(materials.facts.map(fact => fact.id));
  const media = new Map(materials.media.map(image => [image.id, image]));
  const questionsPerQuiz = QUIZ_GENERATION_RULES.questionsPerQuiz;
  const groups: QuestionSeedGroup[] = QUIZ_TEMPLATES.map(({ category, description }) => ({
    category, description, questions: [],
  }));
  const usedKeys = new Set<string>();
  const usedSubjects = new Set<string>();
  const usedImages = new Set<string>();
  const usedActors = groups.map(() => new Set<number>());

  // Reserve a visual question for every group before filling the text slots.
  for (const type of ['image', 'text'] as const) {
    for (const [groupIndex, template] of QUIZ_TEMPLATES.entries()) {
      for (const [slotIndex, slot] of template.questions.entries()) {
        if (slot.type !== type) {
          continue;
        }
        const candidates = slot.candidates(details).filter(candidate => {
          if (candidate.type !== type || usedSubjects.has(normalizeQuizText(candidate.subject)) ||
              candidate.checkedKeys.some(key => usedKeys.has(key)) ||
              !candidate.factIds.length || candidate.factIds.some(id => !facts.has(id))) {
            return false;
          }
          if (type === 'text') {
            return candidate.imageId === null;
          }
          const image = candidate.imageId && media.get(candidate.imageId);
          return image && image.relatedFactIds.some(id => candidate.factIds.includes(id));
        });
        const actors = usedActors[groupIndex];
        const differentImage = candidates.filter(candidate => !candidate.imageId || !usedImages.has(candidate.imageId));
        const pool = differentImage.length ? differentImage : candidates;
        const selected = pool.find(candidate => candidate.actorId === undefined || !actors.has(candidate.actorId)) ?? pool[0];
        if (!selected) {
          throw new QuestionSeedError(template.category, slotIndex + 1);
        }
        const { actorId, ...question } = selected;
        question.checkedKeys.forEach(key => usedKeys.add(key));
        usedSubjects.add(normalizeQuizText(question.subject));
        if (actorId !== undefined) {
          actors.add(actorId);
        }
        if (question.imageId) {
          usedImages.add(question.imageId);
        }
        groups[groupIndex].questions[slotIndex] = {
          ...question,
          factIds: [...new Set(question.factIds)],
          id: groupIndex * questionsPerQuiz + slotIndex + 1,
          difficulty,
        };
      }
    }
  }
  return groups;
}

export function buildAIQuizInput(movieTitle: string, groups: readonly QuestionSeedGroup[]): AIQuizInput {
  return {
    movieTitle,
    quizzes: groups.map(({ category, questions }) => ({
      category,
      questions: questions.map(({ id, subject, correctAnswer, excludedAnswers, difficulty, type }) => ({
        id, subject, correctAnswer, ...(excludedAnswers?.length ? { excludedAnswers } : {}), difficulty, type,
      })),
    })),
  };
}
