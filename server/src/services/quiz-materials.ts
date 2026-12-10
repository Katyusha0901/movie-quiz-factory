import type { MovieCreditPerson, MovieDetails, MovieDetailsResponse } from '../types/movie-details.ts';
import type {
  GenerationInput,
  MovieFactId,
  MovieFactValue,
  QuizFact,
  QuizFactId,
  QuizMaterials,
  QuizMedia,
} from '../types/quiz-materials.ts';

interface PortraitCandidate {
  person: MovieCreditPerson;
  relatedFactIds: Set<QuizFactId>;
}

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function knownPositiveNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function displayName(entry: MovieDetails['spokenLanguages'][number]): string {
  return hasText(entry.name) ? entry.name : entry.code;
}

function nameOrCode(code: string | null, entries: MovieDetails['spokenLanguages']): string | null {
  const entry = entries.find(entry => entry.code === code);
  return entry ? displayName(entry) : code;
}

function buildMovieFacts(movie: MovieDetails): QuizFact[] {
  const candidates: { id: MovieFactId; label: string; value: MovieFactValue | null }[] = [
    { id: 'movie_title', label: 'Movie title', value: movie.title },
    {
      id: 'movie_original_title',
      label: 'Original movie title',
      value: movie.originalTitle?.trim() === movie.title.trim() ? null : movie.originalTitle,
    },
    { id: 'movie_overview', label: 'Plot overview', value: movie.overview },
    { id: 'movie_tagline', label: 'Tagline', value: movie.tagline },
    { id: 'movie_release_date', label: 'Release date', value: movie.releaseDate },
    { id: 'movie_runtime', label: 'Runtime (minutes)', value: knownPositiveNumber(movie.runtime) },
    { id: 'movie_genres', label: 'Genres', value: movie.genres.filter(hasText) },
    { id: 'movie_budget', label: 'Production budget (USD)', value: knownPositiveNumber(movie.budget) },
    { id: 'movie_revenue', label: 'Box office revenue (USD)', value: knownPositiveNumber(movie.revenue) },
    {
      id: 'movie_original_language',
      label: 'Original language',
      value: nameOrCode(movie.originalLanguage, movie.spokenLanguages),
    },
    {
      id: 'movie_spoken_languages',
      label: 'Spoken languages',
      value: movie.spokenLanguages.map(displayName).filter(hasText),
    },
    {
      id: 'movie_production_countries',
      label: 'Production countries',
      value: movie.productionCountries.map(displayName).filter(hasText),
    },
  ];

  return candidates.flatMap(({ id, label, value }) => {
    if (value === null || value === undefined || (typeof value === 'string' && !hasText(value))) {
      return [];
    }
    if (Array.isArray(value) && value.length === 0) {
      return [];
    }
    return [{ id, category: 'movie', label, value, sourceUrl: movie.sourceUrl }];
  });
}

function collectPortrait(
  portraits: Map<number, PortraitCandidate>,
  person: MovieCreditPerson,
  factId: QuizFactId,
) {
  const candidate = portraits.get(person.id);
  if (!candidate) {
    portraits.set(person.id, { person, relatedFactIds: new Set([factId]) });
    return;
  }

  candidate.relatedFactIds.add(factId);
  if (!hasText(candidate.person.profileUrl) && hasText(person.profileUrl)) {
    candidate.person = person;
  }
}

function buildPortraits(candidates: Map<number, PortraitCandidate>): QuizMedia[] {
  const portraits: QuizMedia[] = [];
  for (const { person, relatedFactIds } of candidates.values()) {
    if (hasText(person.profileUrl)) {
      portraits.push({
        id: `portrait_${person.id}`,
        type: 'portrait',
        name: person.name,
        imageUrl: person.profileUrl,
        relatedFactIds: [...relatedFactIds],
        sourceUrl: person.sourceUrl,
      });
    }
  }
  return portraits;
}

export function buildQuizMaterials(details: MovieDetailsResponse): QuizMaterials {
  const { movie, cast, crew, companies, keywords, fetchedAt } = details;
  const facts = new Map<QuizFactId, QuizFact>(buildMovieFacts(movie).map(fact => [fact.id, fact]));
  const portraitCandidates = new Map<number, PortraitCandidate>();

  for (const actor of cast) {
    const id = `cast_${actor.id}` as const;
    const existing = facts.get(id);
    const previous = existing?.category === 'cast' ? existing.value : undefined;
    const characters = [...new Set([...(previous?.characters ?? []), ...actor.character.filter(hasText)])];
    facts.set(id, {
      id,
      category: 'cast',
      label: 'Cast member',
      value: {
        name: previous?.name ?? actor.name,
        ...(characters.length ? { characters } : {}),
      },
      sourceUrl: movie.creditsSourceUrl,
    });
    collectPortrait(portraitCandidates, actor, id);
  }

  for (const member of crew) {
    const id = `crew_${member.id}` as const;
    const existing = facts.get(id);
    const previous = existing?.category === 'crew' ? existing.value : undefined;
    const jobs = [...new Set([...(previous?.jobs ?? []), ...member.jobs])];
    facts.set(id, {
      id,
      category: 'crew',
      label: 'Crew member',
      value: { name: previous?.name ?? member.name, jobs },
      sourceUrl: movie.creditsSourceUrl,
    });
    collectPortrait(portraitCandidates, member, id);
  }

  const logos = new Map<QuizMedia['id'], QuizMedia>();
  for (const company of companies) {
    const id = `company_${company.id}` as const;
    const existing = facts.get(id);
    const previous = existing?.category === 'production' ? existing.value : undefined;
    const originCountry = previous?.originCountry ?? nameOrCode(company.originCountry, movie.productionCountries);
    facts.set(id, {
      id,
      category: 'production',
      label: 'Production company',
      value: {
        name: previous?.name ?? company.name,
        ...(hasText(originCountry) ? { originCountry } : {}),
      },
      sourceUrl: movie.sourceUrl,
    });

    const logoId = `logo_${company.id}` as const;
    if (hasText(company.logoUrl) && !logos.has(logoId)) {
      logos.set(logoId, {
        id: logoId,
        type: 'logo',
        name: previous?.name ?? company.name,
        imageUrl: company.logoUrl,
        relatedFactIds: [id],
        sourceUrl: company.sourceUrl,
      });
    }
  }

  return {
    movie: { id: movie.id, title: movie.title },
    fetchedAt,
    facts: [...facts.values()],
    media: [...buildPortraits(portraitCandidates), ...logos.values()],
    keywords: [...keywords],
  };
}

export function buildGenerationInput(materials: QuizMaterials): GenerationInput {
  return {
    movie: { id: materials.movie.id, title: materials.movie.title },
    facts: materials.facts.map(({ sourceUrl, ...fact }) => structuredClone(fact)),
    media: materials.media.map(({ id, type, name, relatedFactIds }) => ({
      id,
      type,
      name,
      relatedFactIds: [...relatedFactIds],
    })),
    keywords: [...materials.keywords],
  };
}
