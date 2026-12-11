const apiBaseUrl = 'https://api.themoviedb.org/3';
const requestTimeoutMs = 8000;

export type TmdbErrorCode =
  | 'MOVIE_NOT_FOUND'
  | 'MOVIE_NOT_RELEASED'
  | 'MOVIE_ADULT'
  | 'TMDB_NOT_CONFIGURED'
  | 'TMDB_AUTH_ERROR'
  | 'TMDB_RATE_LIMITED'
  | 'TMDB_UNAVAILABLE'
  | 'TMDB_TIMEOUT'
  | 'TMDB_INVALID_RESPONSE';

export class TmdbError extends Error {
  readonly code: TmdbErrorCode;

  constructor(code: TmdbErrorCode) {
    super(code);
    this.name = 'TmdbError';
    this.code = code;
  }
}

export interface ImageConfiguration {
  baseUrl: string;
  posterSize: string;
  backdropSize: string;
  profileSize: string | null;
  logoSize: string | null;
  originalLogoSize: string | null;
}

let imageConfiguration: Promise<ImageConfiguration> | undefined;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isReleaseDate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 10) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;

  return date.getUTCFullYear() > 0 && date.toISOString().slice(0, 10) === value;
}

export function buildImageUrl(baseUrl: string, size: string | null, path: unknown): string | null {
  if (!size || typeof path !== 'string' || !path.startsWith('/') || path.length <= 1) {
    return null;
  }

  return `${baseUrl}${size}${path}`;
}

function getHttpErrorCode(status: number, notFoundCode: TmdbErrorCode): TmdbErrorCode {
  if (status === 404) return notFoundCode;
  if (status === 401 || status === 403) return 'TMDB_AUTH_ERROR';
  if (status === 429) return 'TMDB_RATE_LIMITED';
  if (status >= 500) return 'TMDB_UNAVAILABLE';
  return 'TMDB_INVALID_RESPONSE';
}

async function requestTmdb(
  path: string,
  notFoundCode: TmdbErrorCode = 'TMDB_INVALID_RESPONSE',
  signal?: AbortSignal,
): Promise<unknown> {
  const token = process.env.TMDB_ACCESS_TOKEN?.trim();
  if (!token) throw new TmdbError('TMDB_NOT_CONFIGURED');

  const timeout = AbortSignal.timeout(requestTimeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

  try {
    requestSignal.throwIfAborted();
    const response = await fetch(`${apiBaseUrl}${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: requestSignal,
    });

    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new TmdbError(getHttpErrorCode(response.status, notFoundCode));
    }

    const data: unknown = await response.json();
    requestSignal.throwIfAborted();
    return data;
  } catch (error) {
    if (signal?.aborted && requestSignal.reason === signal.reason) {
      signal.throwIfAborted();
    }
    if (error instanceof TmdbError) throw error;
    if (timeout.aborted) throw new TmdbError('TMDB_TIMEOUT');
    if (error instanceof SyntaxError) throw new TmdbError('TMDB_INVALID_RESPONSE');
    throw new TmdbError('TMDB_UNAVAILABLE');
  }
}

export async function fetchWeeklyTrendingMovies(): Promise<Record<string, unknown>[]> {
  const data = await requestTmdb('/trending/movie/week?language=en-US&page=1');

  if (!isRecord(data) || !Array.isArray(data.results) || !data.results.every(isRecord)) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }

  return data.results;
}

export async function fetchMovieDetails(id: number, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const data = await requestTmdb(
    `/movie/${id}?language=en-US&append_to_response=credits,images,keywords&include_image_language=en,null`,
    'MOVIE_NOT_FOUND',
    signal,
  );

  if (!isRecord(data) || data.id !== id) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }

  return data;
}

function selectImageSize(sizes: unknown, preferred: string): string | undefined {
  if (!Array.isArray(sizes)) return undefined;

  const supportedSizes = sizes.filter(
    (size): size is string => typeof size === 'string' && /^(?:[wh][1-9]\d*|original)$/.test(size),
  );
  return supportedSizes.find(size => size === preferred) ?? supportedSizes[0];
}

async function fetchImageConfiguration(): Promise<ImageConfiguration> {
  const data = await requestTmdb('/configuration');
  if (!isRecord(data) || !isRecord(data.images)) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }

  const { secure_base_url, poster_sizes, backdrop_sizes, profile_sizes, logo_sizes } = data.images;
  const baseUrl = typeof secure_base_url === 'string' ? URL.parse(secure_base_url) : null;
  const posterSize = selectImageSize(poster_sizes, 'w500');
  const backdropSize = selectImageSize(backdrop_sizes, 'w780');

  if (!baseUrl || baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password
    || baseUrl.search || baseUrl.hash || !posterSize || !backdropSize) {
    throw new TmdbError('TMDB_INVALID_RESPONSE');
  }

  return {
    baseUrl: `${baseUrl.href.replace(/\/+$/, '')}/`,
    posterSize,
    backdropSize,
    profileSize: selectImageSize(profile_sizes, 'w185') ?? null,
    logoSize: selectImageSize(logo_sizes, 'w185') ?? null,
    originalLogoSize: Array.isArray(logo_sizes) && logo_sizes.includes('original') ? 'original' : null,
  };
}

export function getImageConfiguration(): Promise<ImageConfiguration> {
  imageConfiguration ??= fetchImageConfiguration().catch((error: unknown) => {
    imageConfiguration = undefined;
    throw error;
  });

  return imageConfiguration;
}
