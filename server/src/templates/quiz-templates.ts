import type { MovieCastMember, MovieCreditPerson, MovieDetailsResponse } from '../types/movie-details.ts';
import type { QuestionSeed } from '../types/question-seed.ts';
import type { MovieFactId, QuizFactId } from '../types/quiz-materials.ts';
import { normalizeQuizText, type QuestionType } from '../types/quiz.ts';

export interface QuestionCandidate extends Omit<QuestionSeed, 'id' | 'difficulty'> {
  actorId?: number;
}

type Choices = (details: MovieDetailsResponse) => QuestionCandidate[];

interface QuizTemplate {
  category: string;
  description: string;
  questions: { type: QuestionType; candidates: Choices }[];
}

const CREW_FALLBACKS = ['Production Design', 'Visual Effects Supervisor', 'Stunt Coordinator', 'Executive Producer'];
const JOB_SUBJECTS: Readonly<Record<string, string>> = {
  Writer: 'credited writer',
  Screenplay: 'credited screenwriter',
  'Original Music Composer': 'original music composer',
  'Director of Photography': 'director of photography',
  Editor: 'film editor',
  'Costume Design': 'costume designer',
  'Production Design': 'production designer',
  'Original Story': 'credited author of the original story',
  Novel: 'credited author of the source novel',
  Book: 'credited author of the source book',
};
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const RELEASE_DATE = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const LANGUAGES = new Intl.DisplayNames('en', { type: 'language', fallback: 'none' });
const REGIONS = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const CURRENCY = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const COUNTRY_ALIASES: Readonly<Record<string, string[]>> = {
  US: ['USA', 'US', 'U.S.', 'U.S.A.', 'United States of America', 'America'],
  GB: ['UK', 'GB', 'U.K.', 'Great Britain'],
};

function distinct(values: readonly string[]): string[] {
  const seen = new Set<string>();
  return values.map(value => value.trim()).filter(value => {
    const key = normalizeQuizText(value);
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function candidate(
  templateId: string,
  subject: string,
  answers: readonly string[],
  factIds: QuizFactId[],
  explain: (answer: string) => string,
  checkedKeys: readonly string[] = [templateId],
): QuestionCandidate[] {
  const [correctAnswer, ...excludedAnswers] = distinct(answers);
  if (!correctAnswer) {
    return [];
  }
  const explanation = explain(correctAnswer);
  return [{
    templateId, subject, correctAnswer, factIds, checkedKeys,
    ...(excludedAnswers.length ? { excludedAnswers } : {}),
    explanation: /[.!?]$/.test(explanation) ? explanation : explanation + '.',
    type: 'text',
    imageId: null,
  }];
}

function pictured(person: MovieCreditPerson, candidates: QuestionCandidate[]): QuestionCandidate[] {
  if (!person.profileUrl?.trim()) {
    return [];
  }
  return candidates.map(question => ({ ...question, type: 'image', imageId: `portrait_${person.id}` }));
}

function movieFact(
  templateId: string,
  factId: MovieFactId,
  subject: string,
  value: string | readonly string[] | null,
  lead: string,
): QuestionCandidate[] {
  if (value === null) {
    return [];
  }
  return candidate(templateId, subject, typeof value === 'string' ? [value] : value, [factId], answer => lead + answer);
}

function languageName(code: string): string {
  return /^[a-z]{2,3}$/i.test(code) ? LANGUAGES.of(code.toLowerCase()) ?? code : code;
}

function countryName(code: string): string {
  return /^[a-z]{2}$/i.test(code) ? REGIONS.of(code.toUpperCase()) ?? code : code;
}

function movieFallbacks({ movie }: MovieDetailsResponse): QuestionCandidate[] {
  const language = movie.originalLanguage;
  const originalTitle = movie.originalTitle && normalizeQuizText(movie.originalTitle) !== normalizeQuizText(movie.title)
    ? movie.originalTitle : null;
  return [
    ...movieFact('original-language', 'movie_original_language', 'original language',
      language && languageName(language), 'The original language is '),
    ...movieFact('spoken-language', 'movie_spoken_languages', 'one of the spoken languages of the movie',
      movie.spokenLanguages.map(({ name, code }) => name ?? languageName(code)), 'One of the spoken languages is '),
    ...movieFact('original-title', 'movie_original_title', 'original-language title of the film',
      originalTitle, 'The original title is '),
    ...movieFact('release-date', 'movie_release_date', 'full release date',
      RELEASE_DATE.format(new Date(movie.releaseDate)), 'The release date is '),
  ];
}

function movieText(primary: Choices) {
  return { type: 'text' as const, candidates: (details: MovieDetailsResponse) => [...primary(details), ...movieFallbacks(details)] };
}

function crewLink(id: number, job: string): string {
  return `crew:${id}:${job}`;
}

function crewJob({ crew }: MovieDetailsResponse, jobs: readonly string[]): QuestionCandidate[] {
  return [...new Set(jobs)].flatMap(job => {
    const people = crew.filter(person => person.jobs.includes(job));
    const subject = people.length > 1
      ? `one person with the ${job} credit`
      : JOB_SUBJECTS[job] ?? job.toLowerCase();
    return candidate(
      'credit:' + job, subject, people.map(person => person.name), people.map(person => `crew_${person.id}` as const),
      answer => `${answer} has the ${job} credit for the film`, people.map(person => crewLink(person.id, job)),
    );
  });
}

function picturedCredit(details: MovieDetailsResponse, jobs: readonly string[]): QuestionCandidate[] {
  return jobs.flatMap(job => {
    const people = details.crew.filter(person => person.jobs.includes(job));
    const role = JOB_SUBJECTS[job] ?? job.toLowerCase();
    return people.flatMap(person => pictured(person, candidate(
      'portrait-credit:' + job, 'identify the pictured ' + role,
      [person.name, ...people.filter(other => other.id !== person.id).map(other => other.name)],
      [`crew_${person.id}`], answer => `The pictured ${role} is ${answer}`, [crewLink(person.id, job)],
    )));
  });
}

function picturedJob({ crew }: MovieDetailsResponse): QuestionCandidate[] {
  const preferred = crew.filter(person => person.jobs[0] === 'Production Design');
  return [...preferred, ...crew.filter(person => !preferred.includes(person))].flatMap(person => {
    const [job] = person.jobs;
    if (!job) {
      return [];
    }
    return pictured(person, candidate(
      'pictured-crew-job', 'job of the pictured crew member', person.jobs, [`crew_${person.id}`],
      answer => `The pictured crew member has the ${answer} credit`, [crewLink(person.id, job)],
    ));
  });
}

function castLink(actor: MovieCastMember, character: string): string {
  return `cast:${actor.id}:${normalizeQuizText(character)}`;
}

function castCharacters(actor: MovieCastMember): string[] {
  return distinct(actor.character);
}

function charactersByActor(cast: MovieCastMember[], image = false): QuestionCandidate[] {
  return cast.flatMap(actor => {
    const characters = castCharacters(actor);
    const subject = image
      ? 'character played by the pictured actor'
      : `${characters.length > 1 ? 'one character' : 'character'} played by ${actor.name}`;
    const questions = candidate(
      image ? 'character-by-portrait' : 'character-by-actor', subject, characters, [`cast_${actor.id}`],
      answer => `${actor.name} plays ${answer}`,
      characters.flatMap(character => [castLink(actor, character), 'character:' + normalizeQuizText(character)]),
    ).map(question => ({ ...question, actorId: actor.id }));
    return image ? pictured(actor, questions) : questions;
  });
}

function actorsByCharacter(cast: MovieCastMember[], candidates = cast): QuestionCandidate[] {
  return distinct(candidates.flatMap(castCharacters)).flatMap(character => {
    const key = normalizeQuizText(character);
    const people = cast.filter(actor => castCharacters(actor).some(role => normalizeQuizText(role) === key));
    return candidate(
      'actor-by-character', `${people.length > 1 ? 'one actor' : 'actor'} who played ${character}`,
      people.map(actor => actor.name), people.map(actor => `cast_${actor.id}` as const),
      answer => `${answer} plays ${character}`, ['character:' + key, ...people.map(actor => castLink(actor, character))],
    ).map(question => ({ ...question, actorId: people[0]?.id }));
  });
}

function picturedActors({ cast }: MovieDetailsResponse): QuestionCandidate[] {
  return supportingCast(cast).flatMap(actor => pictured(actor, candidate(
    'pictured-actor', 'identify the pictured actor', [actor.name], [`cast_${actor.id}`],
    answer => `The pictured actor is ${answer}`, [`portrait-identity:${actor.id}`],
  )).map(question => ({ ...question, actorId: actor.id })));
}

function supportingCast(cast: MovieCastMember[]): MovieCastMember[] {
  return [...cast.slice(2), ...cast.slice(0, 2)];
}

function companiesForFilm({ companies }: MovieDetailsResponse): QuestionCandidate[] {
  return candidate(
    'production-company', 'one of the production companies', companies.map(company => company.name),
    companies.map(company => `company_${company.id}` as const), answer => `${answer} is a production company for the film`,
  );
}

function otherCompany({ companies }: MovieDetailsResponse): QuestionCandidate[] {
  const [first, ...others] = companies;
  if (!first) {
    return [];
  }
  return candidate(
    'other-production-company',
    `${others.length > 1 ? 'one other production company' : 'the other production company'} besides ${first.name}`,
    others.map(company => company.name), companies.map(company => `company_${company.id}` as const),
    answer => `${answer} also has a production company credit`,
  ).map(question => ({
    ...question,
    excludedAnswers: distinct([...(question.excludedAnswers ?? []), first.name])
      .filter(answer => normalizeQuizText(answer) !== normalizeQuizText(question.correctAnswer)),
  }));
}

function productionCountries({ movie }: MovieDetailsResponse): QuestionCandidate[] {
  const countries = movie.productionCountries;
  const names = countries.map(({ code, name }) => name ?? countryName(code));
  const aliases = countries.flatMap(({ code }) => COUNTRY_ALIASES[code.toUpperCase()] ?? []);
  return movieFact('production-country', 'movie_production_countries', 'one of the production countries',
    [...names, ...aliases], 'One of the production countries is ');
}

function companyOrigin({ companies }: MovieDetailsResponse): QuestionCandidate[] {
  return companies.flatMap(({ id, name, originCountry }) => {
    if (!originCountry?.trim()) {
      return [];
    }
    return candidate(
      'company-origin', 'country of origin of the production company ' + name,
      [countryName(originCountry), ...(COUNTRY_ALIASES[originCountry.toUpperCase()] ?? [])],
      [`company_${id}`], answer => `${name}'s recorded country of origin is ${answer}`, [`company-origin:${id}`],
    );
  });
}

function money(amount: number | null, kind: 'budget' | 'revenue'): QuestionCandidate[] {
  if (amount === null || !Number.isFinite(amount) || amount <= 0) {
    return [];
  }
  const scale = amount >= 1_000_000_000 ? 1_000_000_000 : amount >= 1_000_000 ? 1_000_000 : 1;
  const rounded = Math.round(amount / scale * 10) / 10;
  const value = scale === 1 ? CURRENCY.format(amount) : `$${rounded} ${scale === 1_000_000 ? 'million' : 'billion'}`;
  const approximate = kind === 'revenue' || rounded * scale !== amount;
  const label = kind === 'budget' ? 'production budget' : 'box office revenue';
  return movieFact(
    kind, kind === 'budget' ? 'movie_budget' : 'movie_revenue',
    `${approximate ? 'approximate ' : ''}${label} in USD`, value,
    `The reported ${label} is ${approximate ? 'about ' : ''}`,
  );
}

function productionFallbacks(details: MovieDetailsResponse): QuestionCandidate[] {
  return [...crewJob(details, ['Executive Producer', 'Producer']), ...otherCompany(details), ...companyOrigin(details)];
}

export const QUIZ_TEMPLATES: readonly QuizTemplate[] = [
  {
    category: 'Movie Facts',
    description: 'Test your knowledge of the film and its release.',
    questions: [
      movieText(({ movie }) => movieFact('release-year', 'movie_release_date', 'release year', movie.releaseDate.slice(0, 4), 'The film was released in ')),
      { type: 'image', candidates: details => picturedCredit(details, ['Director', 'Director of Photography', 'Editor', 'Costume Design', ...CREW_FALLBACKS]) },
      movieText(({ movie }) => movieFact('runtime', 'movie_runtime', 'runtime in minutes', movie.runtime ? movie.runtime + ' minutes' : null, 'The runtime is ')),
      movieText(({ movie }) => movieFact('genre', 'movie_genres', 'one of the movie genres', movie.genres, 'One of the film genres is ')),
      movieText(({ movie }) => movieFact('tagline', 'movie_tagline', 'movie tagline', movie.tagline, 'The film tagline is ')),
      movieText(({ movie }) => movieFact('release-month', 'movie_release_date', 'release month', MONTH.format(new Date(movie.releaseDate)), 'The film was released in ')),
    ],
  },
  {
    category: 'Cast & Characters',
    description: 'Match the cast to the characters they portray.',
    questions: [
      { type: 'text', candidates: ({ cast }) => actorsByCharacter(cast) },
      { type: 'text', candidates: ({ cast }) => charactersByActor(cast) },
      { type: 'text', candidates: ({ cast }) => actorsByCharacter(cast) },
      { type: 'text', candidates: ({ cast }) => charactersByActor(cast) },
      { type: 'text', candidates: ({ cast }) => charactersByActor(supportingCast(cast)) },
      { type: 'image', candidates: picturedActors },
    ],
  },
  {
    category: 'Behind the Scenes',
    description: 'Find out who wrote, shot, and shaped the film.',
    questions: [
      ...[
        ['Writer', 'Screenplay'], ['Original Music Composer'], ['Director of Photography'], ['Editor'], ['Costume Design'],
      ].map(jobs => ({
        type: 'text' as const,
        candidates: (details: MovieDetailsResponse) => crewJob(details, [...jobs, ...CREW_FALLBACKS, ...details.crew.flatMap(person => person.jobs)]),
      })),
      { type: 'image', candidates: picturedJob },
    ],
  },
  {
    category: 'Production & Box Office',
    description: 'Explore the people, companies, and numbers behind the production.',
    questions: [
      { type: 'text', candidates: details => [...companiesForFilm(details), ...productionFallbacks(details)] },
      { type: 'text', candidates: details => [...productionCountries(details), ...productionFallbacks(details)] },
      { type: 'text', candidates: details => [...money(details.movie.budget, 'budget'), ...productionFallbacks(details)] },
      { type: 'image', candidates: details => picturedCredit(details, ['Producer', 'Executive Producer']) },
      { type: 'text', candidates: details => [...money(details.movie.revenue, 'revenue'), ...productionFallbacks(details)] },
      { type: 'text', candidates: details => [...companyOrigin(details), ...productionFallbacks(details)] },
    ],
  },
  {
    category: 'Story & Character Details',
    description: 'Explore additional characters and any credited source material.',
    questions: [
      { type: 'image', candidates: ({ cast }) => charactersByActor(cast, true) },
      { type: 'text', candidates: ({ cast }) => charactersByActor(cast) },
      { type: 'text', candidates: ({ cast }) => charactersByActor(supportingCast(cast)) },
      { type: 'text', candidates: ({ cast }) => actorsByCharacter(cast, supportingCast(cast)) },
      { type: 'text', candidates: details => [
        ...crewJob(details, ['Original Story', 'Novel', 'Book']),
        ...charactersByActor(supportingCast(details.cast)),
      ] },
      { type: 'text', candidates: ({ cast }) => charactersByActor(supportingCast(cast)) },
    ],
  },
];
