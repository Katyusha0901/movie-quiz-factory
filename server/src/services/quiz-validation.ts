import type { GroqQuestion, QuestionSeedGroup } from '../types/question-seed.ts';
import type { QuizFactId, QuizMaterials, QuizMedia } from '../types/quiz-materials.ts';
import {
  DEFAULT_QUIZ_GENERATION_SETTINGS,
  DIFFICULTIES,
  DIFFICULTY_DISTRIBUTION_REQUIREMENT,
  GENERATED_QUESTION_FIELDS,
  GENERATED_QUIZ_FIELDS,
  hasValidDifficultyDistribution,
  normalizeQuizText,
  QUESTION_TYPES,
  QUIZ_GENERATION_RULES,
  type Difficulty,
  type GeneratedQuestion,
  type GeneratedQuiz,
  type GeneratedQuizResponse,
  type QuestionType,
  type QuizGenerationSettings,
} from '../types/quiz.ts';

export interface QuizValidationIssue {
  code:
    | 'INVALID_DIFFICULTY_DISTRIBUTION'
    | 'INVALID_RESPONSE'
    | 'UNEXPECTED_FIELD'
    | 'INVALID_QUIZZES'
    | 'INVALID_QUIZ_COUNT'
    | 'INVALID_QUIZ'
    | 'INVALID_TEXT'
    | 'DUPLICATE_TITLE'
    | 'DUPLICATE_CATEGORY'
    | 'INVALID_QUESTIONS'
    | 'INVALID_QUESTION_COUNT'
    | 'INVALID_QUESTION'
    | 'INVALID_QUESTION_TYPE'
    | 'INVALID_OPTIONS'
    | 'INVALID_OPTION_COUNT'
    | 'DUPLICATE_OPTION'
    | 'INVALID_CORRECT_ANSWER_INDEX'
    | 'INVALID_DIFFICULTY'
    | 'DIFFICULTY_DISTRIBUTION_MISMATCH'
    | 'MISSING_TEXT_QUESTION'
    | 'MISSING_IMAGE_QUESTION'
    | 'INVALID_FACT_IDS'
    | 'DUPLICATE_FACT_ID'
    | 'UNKNOWN_FACT_ID'
    | 'INVALID_IMAGE_ID'
    | 'UNKNOWN_IMAGE_ID'
    | 'IMAGE_FACT_MISMATCH'
    | 'INVALID_QUESTION_ID'
    | 'UNKNOWN_QUESTION_ID'
    | 'DUPLICATE_QUESTION_ID'
    | 'MISSING_QUESTION_ID'
    | 'INCORRECT_SEEDED_ANSWER'
    | 'EXCLUDED_ANSWER_OPTION';
  message: string;
  path: string;
  questionId?: number;
}

export type QuizValidationResult =
  | { valid: true; data: GeneratedQuizResponse }
  | { valid: false; issues: QuizValidationIssue[] };

type ReportIssue = (code: QuizValidationIssue['code'], path: string, message: string) => void;

interface ValidationContext {
  report: ReportIssue;
  settings: QuizGenerationSettings;
  factIds: ReadonlyMap<string, QuizFactId>;
  media: ReadonlyMap<string, QuizMedia>;
  titles: Set<string>;
  categories: Set<string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isQuestionType(value: unknown): value is QuestionType {
  return QUESTION_TYPES.some(type => type === value);
}

function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.some(difficulty => difficulty === value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function readText(value: unknown, path: string, report: ReportIssue): string | undefined {
  if (!isNonEmptyText(value)) {
    report('INVALID_TEXT', path, 'Expected a nonempty string.');
    return undefined;
  }
  return value;
}

function seenText(value: string, seen: Set<string>): boolean {
  const normalized = normalizeQuizText(value);
  if (seen.has(normalized)) {
    return true;
  }
  seen.add(normalized);
  return false;
}

function checkFields(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  report: ReportIssue,
) {
  if (Object.keys(value).some(key => !allowed.includes(key))) {
    report('UNEXPECTED_FIELD', path || '$', 'This object contains a field outside the generated quiz response contract.');
  }
}

function readOptions(value: unknown, path: string, report: ReportIssue): string[] | undefined {
  if (!isUnknownArray(value)) {
    report('INVALID_OPTIONS', path, 'Expected an array of answer options.');
    return undefined;
  }
  const { optionsPerQuestion } = QUIZ_GENERATION_RULES;
  if (value.length !== optionsPerQuestion) {
    report('INVALID_OPTION_COUNT', path, `Expected exactly ${optionsPerQuestion} answer options.`);
  }

  const options: string[] = [];
  const seen = new Set<string>();
  for (const [index, option] of value.entries()) {
    const optionPath = `${path}[${index}]`;
    const text = readText(option, optionPath, report);
    if (text === undefined) {
      continue;
    }
    if (seenText(text, seen)) {
      report('DUPLICATE_OPTION', optionPath, 'Answer options must be distinct.');
    }
    options.push(text);
  }
  return options.length === value.length ? options : undefined;
}

function readFactIds(value: unknown, path: string, context: ValidationContext): QuizFactId[] | undefined {
  if (!isUnknownArray(value) || value.length === 0) {
    context.report('INVALID_FACT_IDS', path, 'Expected a nonempty array of supporting fact IDs.');
    return undefined;
  }

  const result: QuizFactId[] = [];
  const seen = new Set<string>();
  for (const [index, factId] of value.entries()) {
    const factPath = `${path}[${index}]`;
    if (!isNonEmptyText(factId)) {
      context.report('INVALID_FACT_IDS', factPath, 'Expected a nonempty fact ID.');
      continue;
    }
    if (seen.has(factId)) {
      context.report('DUPLICATE_FACT_ID', factPath, 'A fact ID may appear only once in a question.');
    }
    seen.add(factId);

    const knownId = context.factIds.get(factId);
    if (knownId === undefined) {
      context.report('UNKNOWN_FACT_ID', factPath, 'This fact ID is missing from the movie materials.');
      continue;
    }
    result.push(knownId);
  }
  return result.length === value.length ? result : undefined;
}

function readImageId(
  value: unknown,
  type: QuestionType | undefined,
  factIds: QuizFactId[] | undefined,
  path: string,
  context: ValidationContext,
): GeneratedQuestion['imageId'] | undefined {
  if (type === 'text') {
    if (value !== null) {
      context.report('INVALID_IMAGE_ID', path, 'A text question must have a null imageId.');
      return undefined;
    }
    return null;
  }

  if (type !== 'image') {
    return undefined;
  }
  if (!isNonEmptyText(value)) {
    context.report('INVALID_IMAGE_ID', path, 'An image question must have a nonempty image ID.');
    return undefined;
  }
  const image = context.media.get(value);
  if (!image) {
    context.report('UNKNOWN_IMAGE_ID', path, 'This image ID is missing from the movie materials.');
    return undefined;
  }
  if (factIds && !factIds.some(id => image.relatedFactIds.includes(id))) {
    context.report('IMAGE_FACT_MISMATCH', path, 'The image must reference at least one of the question’s supporting facts.');
  }
  return image.id;
}

function readQuestion(value: unknown, path: string, context: ValidationContext): GeneratedQuestion | undefined {
  const { report } = context;
  if (!isRecord(value)) {
    report('INVALID_QUESTION', path, 'Expected a question object.');
    return undefined;
  }
  checkFields(value, GENERATED_QUESTION_FIELDS, path, report);

  const question = readText(value.question, `${path}.question`, report);
  const options = readOptions(value.options, `${path}.options`, report);
  const maxIndex = QUIZ_GENERATION_RULES.optionsPerQuestion - 1;
  const index = value.correctAnswerIndex;
  const correctAnswerIndex = typeof index === 'number' && Number.isInteger(index) && index >= 0 && index <= maxIndex
    ? index
    : undefined;
  if (correctAnswerIndex === undefined) {
    report('INVALID_CORRECT_ANSWER_INDEX', `${path}.correctAnswerIndex`, `Expected an integer from 0 to ${maxIndex}.`);
  }

  const explanation = readText(value.explanation, `${path}.explanation`, report);
  const type = isQuestionType(value.type) ? value.type : undefined;
  if (!type) {
    report('INVALID_QUESTION_TYPE', `${path}.type`, `Expected one of: ${QUESTION_TYPES.join(', ')}.`);
  }
  const difficulty = isDifficulty(value.difficulty) ? value.difficulty : undefined;
  if (!difficulty) {
    report('INVALID_DIFFICULTY', `${path}.difficulty`, `Expected one of: ${DIFFICULTIES.join(', ')}.`);
  }

  const factIds = readFactIds(value.factIds, `${path}.factIds`, context);
  const imageId = readImageId(value.imageId, type, factIds, `${path}.imageId`, context);
  if (
    question === undefined || options === undefined || correctAnswerIndex === undefined ||
    explanation === undefined || type === undefined || difficulty === undefined ||
    factIds === undefined || imageId === undefined
  ) {
    return undefined;
  }
  return { type, question, options, correctAnswerIndex, explanation, difficulty, factIds, imageId };
}

function checkQuestionMix(questions: unknown[], path: string, context: ValidationContext) {
  const types: Record<QuestionType, number> = { text: 0, image: 0 };
  const difficulties: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (const question of questions) {
    if (!isRecord(question)) {
      continue;
    }
    if (isQuestionType(question.type)) {
      types[question.type]++;
    }
    if (isDifficulty(question.difficulty)) {
      difficulties[question.difficulty]++;
    }
  }

  const { minimumTextQuestions, minimumImageQuestions } = QUIZ_GENERATION_RULES;
  const { report } = context;
  if (types.text + types.image === questions.length) {
    if (types.text < minimumTextQuestions) {
      report('MISSING_TEXT_QUESTION', path, `Expected at least ${minimumTextQuestions} text question.`);
    }
    if (types.image < minimumImageQuestions) {
      report('MISSING_IMAGE_QUESTION', path, `Expected at least ${minimumImageQuestions} image question.`);
    }
  }

  if (DIFFICULTIES.reduce((total, level) => total + difficulties[level], 0) === questions.length) {
    const expected = context.settings.difficultyDistribution;
    if (DIFFICULTIES.some(level => difficulties[level] !== expected[level])) {
      const counts = DIFFICULTIES.map(level => `${expected[level]} ${level}`).join(', ');
      report('DIFFICULTY_DISTRIBUTION_MISMATCH', path, `Expected ${counts} per quiz.`);
    }
  }
}

function readQuiz(value: unknown, path: string, context: ValidationContext): GeneratedQuiz | undefined {
  const { report } = context;
  if (!isRecord(value)) {
    report('INVALID_QUIZ', path, 'Expected a quiz object.');
    return undefined;
  }
  checkFields(value, GENERATED_QUIZ_FIELDS, path, report);

  const title = readText(value.title, `${path}.title`, report);
  if (title && seenText(title, context.titles)) {
    report('DUPLICATE_TITLE', `${path}.title`, 'Quiz titles must be distinct.');
  }
  const description = readText(value.description, `${path}.description`, report);
  const category = readText(value.category, `${path}.category`, report);
  if (category && seenText(category, context.categories)) {
    report('DUPLICATE_CATEGORY', `${path}.category`, 'Quiz categories must be distinct.');
  }

  const questionsPath = `${path}.questions`;
  if (!isUnknownArray(value.questions)) {
    report('INVALID_QUESTIONS', questionsPath, 'Expected an array of questions.');
    return undefined;
  }

  const { questionsPerQuiz } = QUIZ_GENERATION_RULES;
  if (value.questions.length !== questionsPerQuiz) {
    report('INVALID_QUESTION_COUNT', questionsPath, `Expected exactly ${questionsPerQuiz} questions.`);
  }

  const questions: GeneratedQuestion[] = [];
  for (const [index, rawQuestion] of value.questions.entries()) {
    const question = readQuestion(rawQuestion, `${questionsPath}[${index}]`, context);
    if (question) {
      questions.push(question);
    }
  }
  if (value.questions.length === questionsPerQuiz) {
    checkQuestionMix(value.questions, questionsPath, context);
  }
  if (!title || !description || !category || questions.length !== value.questions.length) {
    return undefined;
  }
  return { title, description, category, questions };
}

export function validateGeneratedQuizzes(
  response: unknown,
  materials: QuizMaterials,
  settings: QuizGenerationSettings = DEFAULT_QUIZ_GENERATION_SETTINGS,
): QuizValidationResult {
  const issues: QuizValidationIssue[] = [];
  const report: ReportIssue = (code, path, message) => { issues.push({ code, path, message }); };
  if (!hasValidDifficultyDistribution(settings)) {
    report('INVALID_DIFFICULTY_DISTRIBUTION', 'settings.difficultyDistribution', DIFFICULTY_DISTRIBUTION_REQUIREMENT);
    return { valid: false, issues };
  }
  if (!isRecord(response)) {
    report('INVALID_RESPONSE', '$', 'Expected an object containing quizzes.');
    return { valid: false, issues };
  }
  checkFields(response, ['quizzes'], '', report);
  if (!isUnknownArray(response.quizzes)) {
    report('INVALID_QUIZZES', 'quizzes', 'Expected an array of quizzes.');
    return { valid: false, issues };
  }

  const { quizCount } = QUIZ_GENERATION_RULES;
  if (response.quizzes.length !== quizCount) {
    report('INVALID_QUIZ_COUNT', 'quizzes', `Expected exactly ${quizCount} quizzes.`);
  }
  const context: ValidationContext = {
    report,
    settings,
    factIds: new Map(materials.facts.map(fact => [fact.id, fact.id])),
    media: new Map(materials.media.map(image => [image.id, image])),
    titles: new Set(),
    categories: new Set(),
  };
  const quizzes: GeneratedQuiz[] = [];
  for (const [index, rawQuiz] of response.quizzes.entries()) {
    const quiz = readQuiz(rawQuiz, `quizzes[${index}]`, context);
    if (quiz) {
      quizzes.push(quiz);
    }
  }

  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, data: { quizzes } };
}

export function validateGroqQuestions(
  response: unknown,
  groups: readonly QuestionSeedGroup[],
): { valid: true; data: ReadonlyMap<number, GroqQuestion> } | { valid: false; issues: QuizValidationIssue[] } {
  const issues: QuizValidationIssue[] = [];
  const report: ReportIssue = (code, path, message) => { issues.push({ code, path, message }); };
  if (!isRecord(response) || !isUnknownArray(response.questions)) {
    report('INVALID_RESPONSE', '$', 'Expected an object containing a questions array.');
    return { valid: false, issues };
  }
  checkFields(response, ['questions'], '', report);
  const seeds = new Map(groups.flatMap(group => group.questions.map(seed => [seed.id, seed] as const)));
  const { quizCount, questionsPerQuiz } = QUIZ_GENERATION_RULES;
  const expectedCount = quizCount * questionsPerQuiz;
  if (response.questions.length !== expectedCount || seeds.size !== expectedCount) {
    report('INVALID_QUESTION_COUNT', 'questions', `Expected exactly ${expectedCount} questions and matching seeds.`);
  }

  const result = new Map<number, GroqQuestion>();
  const received = new Set<number>();
  for (const [index, entry] of response.questions.entries()) {
    const path = `questions[${index}]`;
    if (!isRecord(entry)) {
      report('INVALID_QUESTION', path, 'Expected a question object.');
      continue;
    }
    const id = entry.id;
    if (typeof id !== 'number' || !Number.isSafeInteger(id)) {
      report('INVALID_QUESTION_ID', path + '.id', 'Expected an integer question ID.');
      continue;
    }
    const reportQuestion: ReportIssue = (code, field, message) => {
      issues.push({ code, path: field, message, questionId: id });
    };
    checkFields(entry, ['id', 'question', 'options'], path, reportQuestion);
    if (received.has(id)) {
      reportQuestion('DUPLICATE_QUESTION_ID', path + '.id', 'Question ID was repeated.');
    }
    received.add(id);
    const seed = seeds.get(id);
    if (!seed) {
      reportQuestion('UNKNOWN_QUESTION_ID', path + '.id', 'Question ID is not in the supplied seeds.');
      continue;
    }

    const question = readText(entry.question, path + '.question', reportQuestion);
    const options = readOptions(entry.options, path + '.options', reportQuestion);
    if (!options || !question) {
      continue;
    }
    if (options.filter(option => option === seed.correctAnswer).length !== 1) {
      reportQuestion('INCORRECT_SEEDED_ANSWER', path + '.options', 'The exact seeded correct answer must appear once.');
    }
    const excluded = new Set(seed.excludedAnswers?.map(normalizeQuizText));
    for (const [optionIndex, option] of options.entries()) {
      if (option !== seed.correctAnswer && excluded.has(normalizeQuizText(option))) {
        reportQuestion('EXCLUDED_ANSWER_OPTION', `${path}.options[${optionIndex}]`, 'An excluded answer was used as an option.');
      }
    }
    result.set(id, { id, question, options });
  }

  for (const id of seeds.keys()) {
    if (!received.has(id)) {
      issues.push({
        code: 'MISSING_QUESTION_ID', path: 'questions', message: 'A supplied question ID is missing.', questionId: id,
      });
    }
  }
  return issues.length ? { valid: false, issues } : { valid: true, data: result };
}
