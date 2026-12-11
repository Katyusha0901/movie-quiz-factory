import type {
  MovieCastMember,
  MovieCompany,
  MovieCreditPerson,
  MovieCrewMember,
  MovieDetails,
  MovieDetailsResponse,
  MovieImage,
} from '../types/movie-details.ts';
import {
  buildImageUrl,
  fetchMovieDetails,
  getImageConfiguration,
  isRecord,
  isReleaseDate,
  TmdbError,
  type ImageConfiguration,
} from './tmdb.ts';

const TMDB_SITE_URL = 'https://www.themoviedb.org';
const MAX_CAST_MEMBERS = 30;
const MAX_CREW_MEMBERS = 20;
const MAX_POSTERS = 5;
const MAX_BACKDROPS = 10;
const MIN_IMAGE_VOTES = 5;

const ALLOWED_CREW_JOBS: readonly string[] = [
  'Director',
  'Screenplay',
  'Writer',
  'Novel',
  'Book',
  'Story',
  'Original Story',
  'Producer',
  'Executive Producer',
  'Original Music Composer',
  'Director of Photography',
  'Editor',
  'Production Design',
  'Costume Design',
  'Visual Effects Supervisor',
  'Stunt Coordinator',
];

function parseNonBlankText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function parsePositiveInteger(value: unknown): number | null {
  return isNonNegativeInteger(value) && value > 0 ? value : null;
}

function parseRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function parseNames(value: unknown): string[] {
  return parseRecords(value)
    .map(record => parseNonBlankText(record.name))
    .filter(name => name !== null);
}

function parseNamedCodes(value: unknown, codeField: 'iso_639_1' | 'iso_3166_1') {
  return parseRecords(value).flatMap(record => {
    const code = parseNonBlankText(record[codeField]);
    const name = parseNonBlankText(record.english_name) ?? parseNonBlankText(record.name);
    return code ? [{ code, name }] : [];
  });
}

function parseReleasedMovie(
  tmdbMovie: Record<string, unknown>,
  id: number,
  today: string,
): Omit<MovieDetails, 'posterUrl' | 'backdropUrl'> {
  const { adult, status, release_date: releaseDate } = tmdbMovie;
  if (adult === true) {
    throw new TmdbError('MOVIE_ADULT');
  }
  if (adult !== false || !parseNonBlankText(status)) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }
  if (status !== 'Released') {
    throw new TmdbError('MOVIE_NOT_RELEASED');
  }
  if (!isReleaseDate(releaseDate)) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }
  if (releaseDate > today) {
    throw new TmdbError('MOVIE_NOT_RELEASED');
  }

  const title = parseNonBlankText(tmdbMovie.title);
  const { popularity, vote_average: voteAverage, vote_count: voteCount } = tmdbMovie;
  if (
    !title ||
    !isFiniteNumber(popularity) ||
    !isFiniteNumber(voteAverage) ||
    !isNonNegativeInteger(voteCount)
  ) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }

  const sourceUrl = `${TMDB_SITE_URL}/movie/${id}`;
  return {
    id,
    title,
    originalTitle: parseNonBlankText(tmdbMovie.original_title),
    overview: parseNonBlankText(tmdbMovie.overview),
    tagline: parseNonBlankText(tmdbMovie.tagline),
    releaseDate,
    status,
    runtime: parsePositiveInteger(tmdbMovie.runtime),
    genres: parseNames(tmdbMovie.genres),
    popularity,
    voteAverage,
    voteCount,
    budget: parsePositiveInteger(tmdbMovie.budget),
    revenue: parsePositiveInteger(tmdbMovie.revenue),
    originalLanguage: parseNonBlankText(tmdbMovie.original_language),
    spokenLanguages: parseNamedCodes(tmdbMovie.spoken_languages, 'iso_639_1'),
    productionCountries: parseNamedCodes(tmdbMovie.production_countries, 'iso_3166_1'),
    sourceUrl,
    creditsSourceUrl: `${sourceUrl}/cast`,
  };
}

function parseCreditPerson(
  credit: Record<string, unknown>,
  config: ImageConfiguration,
): MovieCreditPerson | null {
  const id = parsePositiveInteger(credit.id);
  const name = parseNonBlankText(credit.name);
  if (id === null || name === null) {
    return null;
  }

  return {
    id,
    name,
    profileUrl: buildImageUrl(config.baseUrl, config.profileSize, credit.profile_path),
    sourceUrl: `${TMDB_SITE_URL}/person/${id}`,
  };
}

function parseCast(value: unknown, config: ImageConfiguration): MovieCastMember[] {
  const cast = new Map<number, MovieCastMember>();

  for (const credit of parseRecords(value)) {
    const person = parseCreditPerson(credit, config);
    if (!person || !isNonNegativeInteger(credit.order)) {
      continue;
    }

    const character = parseNonBlankText(credit.character);
    const member = cast.get(person.id);
    if (!member) {
      cast.set(person.id, {
        ...person,
        character: character ? [character] : [],
        order: credit.order,
      });
      continue;
    }

    member.order = Math.min(member.order, credit.order);
    member.profileUrl ??= person.profileUrl;
    if (character && !member.character.includes(character)) {
      member.character.push(character);
    }
  }

  return [...cast.values()]
    .sort((first, second) => first.order - second.order)
    .slice(0, MAX_CAST_MEMBERS);
}

function compareCrewJobPriority(first: string, second: string): number {
  return ALLOWED_CREW_JOBS.indexOf(first) - ALLOWED_CREW_JOBS.indexOf(second);
}

function parseCrew(value: unknown, config: ImageConfiguration): MovieCrewMember[] {
  const crew = new Map<number, MovieCrewMember>();

  for (const credit of parseRecords(value)) {
    const { job } = credit;
    if (typeof job !== 'string' || !ALLOWED_CREW_JOBS.includes(job)) {
      continue;
    }

    const person = parseCreditPerson(credit, config);
    if (!person) {
      continue;
    }

    const member = crew.get(person.id);
    if (!member) {
      crew.set(person.id, { ...person, jobs: [job] });
      continue;
    }

    member.profileUrl ??= person.profileUrl;
    if (!member.jobs.includes(job)) {
      member.jobs.push(job);
    }
  }

  for (const member of crew.values()) {
    member.jobs.sort(compareCrewJobPriority);
  }

  return [...crew.values()]
    .sort((first, second) => compareCrewJobPriority(first.jobs[0], second.jobs[0]))
    .slice(0, MAX_CREW_MEMBERS);
}

function parseCompanies(value: unknown, config: ImageConfiguration): MovieCompany[] {
  return parseRecords(value).flatMap(company => {
    const id = parsePositiveInteger(company.id);
    const name = parseNonBlankText(company.name);
    if (id === null || name === null) {
      return [];
    }

    const logo = parseNonBlankText(company.logo_path);
    const logoSize = logo?.toLowerCase().endsWith('.svg')
      ? config.originalLogoSize
      : config.logoSize;
    return [
      {
        id,
        name,
        originCountry: parseNonBlankText(company.origin_country),
        logoUrl: buildImageUrl(config.baseUrl, logoSize, logo),
        sourceUrl: `${TMDB_SITE_URL}/company/${id}`,
      },
    ];
  });
}

function parseKeywords(value: unknown): string[] {
  const keywords = new Map<string, string>();
  for (const name of parseNames(value)) {
    const keyword = name.trim();
    const key = keyword.toLowerCase();
    if (!keywords.has(key)) {
      keywords.set(key, keyword);
    }
  }
  return [...keywords.values()];
}

function selectGallery(
  value: unknown,
  baseUrl: string,
  size: string,
  sourceUrl: string,
  limit: number,
): MovieImage[] {
  const candidates = parseRecords(value).flatMap(image => {
    const id = parseNonBlankText(image.file_path);
    const url = buildImageUrl(baseUrl, size, id);
    if (!id || !url) {
      return [];
    }

    const rating = isFiniteNumber(image.vote_average) ? image.vote_average : 0;
    const votes = isNonNegativeInteger(image.vote_count) ? image.vote_count : 0;
    return [
      {
        image: { id, url, sourceUrl },
        rating,
        votes,
        hasEnoughVotes: votes >= MIN_IMAGE_VOTES,
      },
    ];
  });

  candidates.sort((first, second) => {
    if (first.hasEnoughVotes !== second.hasEnoughVotes) {
      return first.hasEnoughVotes ? -1 : 1;
    }
    if (first.rating !== second.rating) {
      return second.rating - first.rating;
    }
    return second.votes - first.votes;
  });

  const selected = new Map<string, MovieImage>();
  for (const { image } of candidates) {
    if (!selected.has(image.id)) {
      selected.set(image.id, image);
    }
    if (selected.size === limit) {
      break;
    }
  }
  return [...selected.values()];
}

export async function getMovieDetails(id: number, signal?: AbortSignal): Promise<MovieDetailsResponse> {
  const tmdbMovie = await fetchMovieDetails(id, signal);
  signal?.throwIfAborted();
  const fetchedAt = new Date().toISOString();
  const movie = parseReleasedMovie(tmdbMovie, id, fetchedAt.slice(0, 10));
  const config = await getImageConfiguration();
  signal?.throwIfAborted();
  const { baseUrl, posterSize, backdropSize } = config;
  const credits = isRecord(tmdbMovie.credits) ? tmdbMovie.credits : {};
  const keywords = isRecord(tmdbMovie.keywords) ? tmdbMovie.keywords : {};
  const images = isRecord(tmdbMovie.images) ? tmdbMovie.images : {};
  const galleryUrl = `${movie.sourceUrl}/images`;

  return {
    source: 'TMDB',
    fetchedAt,
    movie: {
      ...movie,
      posterUrl: buildImageUrl(baseUrl, posterSize, tmdbMovie.poster_path),
      backdropUrl: buildImageUrl(baseUrl, backdropSize, tmdbMovie.backdrop_path),
    },
    cast: parseCast(credits.cast, config),
    crew: parseCrew(credits.crew, config),
    companies: parseCompanies(tmdbMovie.production_companies, config),
    keywords: parseKeywords(keywords.keywords),
    images: {
      posters: selectGallery(
        images.posters,
        baseUrl,
        posterSize,
        `${galleryUrl}/posters`,
        MAX_POSTERS,
      ),
      backdrops: selectGallery(
        images.backdrops,
        baseUrl,
        backdropSize,
        `${galleryUrl}/backdrops`,
        MAX_BACKDROPS,
      ),
    },
  };
}
