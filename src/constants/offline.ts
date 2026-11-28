/**
 * Константы и типы оффлайн-библиотеки
 */
import type TimeCode from '../shared/timecode';

export const OFFLINE_SCHEME = 'animelib-offline';

export const OFFLINE_MEDIA_HOST = 'media';

export const OFFLINE_DIR_NAME = 'offline';

export const OFFLINE_INDEX_FILE = 'index.json';

export const OFFLINE_SETTINGS_FILE = 'offline-settings.json';

export const OFFLINE_MAX_PARALLEL_DOWNLOADS = 3;

export const OFFLINE_PROGRESS_THROTTLE_MS = 500;

export const OFFLINE_QUEUE_FILE = 'downloads.json';

export const OFFLINE_DOWNLOAD_RETRIES = 3;

export const OFFLINE_RETRY_DELAY_MS = 3000;

export const OFFLINE_MIN_FREE_SPACE_BYTES = 512 * 1024 * 1024;

/**
 * Ожидаемый размер серии по качеству, байт (используется до первой загрузки)
 */
export const OFFLINE_ESTIMATED_EPISODE_BYTES: Record<string, number> = {
  '360p': 90 * 1024 * 1024,
  '480p': 140 * 1024 * 1024,
  '720p': 210 * 1024 * 1024,
  '1080p': 420 * 1024 * 1024,
  '2160p': 1200 * 1024 * 1024,
};

export const OFFLINE_ESTIMATED_EPISODE_FALLBACK_BYTES = 250 * 1024 * 1024;

export const OFFLINE_HLS_SEGMENT_RETRIES = 3;

/**
 * Сколько серий менеджер загрузок опрашивает об озвучках одновременно
 */
export const OFFLINE_PLAYERS_CONCURRENCY = 4;

/**
 * Сколько запросов качеств Kodik идёт одновременно
 */
export const OFFLINE_KODIK_CONCURRENCY = 2;

export const OFFLINE_HLS_STATE_SUFFIX = '.part.json';

export const OFFLINE_PARALLEL_CONNECTIONS = 8;

export const OFFLINE_PARALLEL_STATE_SUFFIX = '.parts.json';

export const OFFLINE_DOWNLOADABLE_PLAYER = 'Animelib';

export const OFFLINE_DOWNLOADABLE_PLAYERS = ['Animelib', 'Kodik'];

export const OFFLINE_PROGRESS_STORAGE_KEY = 'offlineWatchProgress';

export const OFFLINE_VIEWED_STORAGE_KEY = 'offlineWatchViewed';

/**
 * Сортировка библиотеки скачанного: поле и направление в одном ключе
 */
export type OfflineLibrarySortField = 'downloaded' | 'title';
export type OfflineLibrarySortDirection = 'asc' | 'desc';
export type OfflineLibrarySort =
  `${OfflineLibrarySortField}-${OfflineLibrarySortDirection}`;

export const OFFLINE_LIBRARY_SORT_FIELDS: readonly OfflineLibrarySortField[] = [
  'downloaded',
  'title',
];

export const OFFLINE_LIBRARY_SORT_DEFAULT: OfflineLibrarySort =
  'downloaded-desc';

export const OFFLINE_LIBRARY_SORT_STORAGE_KEY = 'offlineLibrarySort';

export const OFFLINE_LIBRARY_FRANCHISE_STORAGE_KEY = 'offlineLibraryFranchises';

export const CONNECTIVITY_CHECK_INTERVAL_MS = 30000;

export const CONNECTIVITY_CHECK_TIMEOUT_MS = 6000;

/**
 * Потолок ожидания пробы на путях, блокирующих интерфейс
 */
export const CONNECTIVITY_FAST_DEADLINE_MS = 3000;

/**
 * Срок годности последнего вердикта о связи
 */
export const CONNECTIVITY_STATUS_TTL_MS = 10000;

/**
 * Сколько таймаутов подряд нужно, чтобы признать связь потерянной
 */
export const CONNECTIVITY_TIMEOUT_FAILURES = 2;

export const CONNECTIVITY_PROBE_URL = 'https://animelib.org/';

/**
 * Исход пробы: ответ сайта, ошибка сети либо истёкшее ожидание
 */
export type ConnectivityReason = 'ok' | 'network' | 'timeout';

/**
 * Результат пробы связи с сайтом
 */
export interface ConnectivityProbeResult {
  ok: boolean;
  reason: ConnectivityReason;
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error'
  | 'cancelled';

/**
 * Статусы незавершённых задач очереди
 */
export const ACTIVE_DOWNLOAD_STATUSES: DownloadStatus[] = [
  'queued',
  'downloading',
  'paused',
];

/**
 * Проверяет, что задача ещё не завершена
 */
export const isActiveDownload = (status: DownloadStatus): boolean =>
  ACTIVE_DOWNLOAD_STATUSES.includes(status);

/**
 * Запрос на загрузку одной серии
 */
export interface DownloadRequest {
  animeId: string;
  animeTitle: string;
  coverUrl: string;
  animeRating: string;
  animeYear: number;
  animeTotalEpisodes: number;
  episodeId: number;
  episodeNumber: string;
  episodeName: string;
  season: string;
  episodeOrder?: number;
  playerId: number;
  playerType: string;
  teamId: number;
  teamName: string;
  teamLogoUrl: string;
  translationTypeId: number;
  translationLabel: string;
  quality: string;
  sourceType: 'progressive' | 'hls';
  videoUrl: string;
  fallbackUrls: string[];
  subtitles: Array<{ name: string; format: string; src: string }>;
  timecode: TimeCode[];
  authToken: string;
  siteOrigin: string;
}

/** Источник для проверки размера без сохранения файла. */
export type DownloadSource = Pick<
  DownloadRequest,
  | 'playerType'
  | 'sourceType'
  | 'videoUrl'
  | 'fallbackUrls'
  | 'authToken'
  | 'siteOrigin'
>;

/**
 * Элемент очереди загрузки
 */
export interface DownloadTask {
  id: string;
  animeId: string;
  animeTitle: string;
  episodeId: number;
  episodeNumber: string;
  quality: string;
  teamName: string;
  status: DownloadStatus;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  error: string;
}

/**
 * Скачанная серия в каталоге
 */
export interface OfflineEpisode {
  enhanced?: boolean;
  videoWidth?: number;
  videoHeight?: number;
  episodeId: number;
  episodeNumber: string;
  episodeName: string;
  season: string;
  episodeOrder?: number;
  playerId: number;
  playerType: string;
  teamId: number;
  teamName: string;
  teamLogoFileName: string;
  translationTypeId: number;
  translationLabel: string;
  quality: string;
  fileName: string;
  playlistFileName: string;
  fileSize: number;
  timecode: TimeCode[];
  subtitles: Array<{ name: string; format: string; fileName: string }>;
  createdAt: string;
}

/** Возвращает фактическое качество, сохраняя исходный ключ загрузки. */
export const getOfflineQuality = (episode: OfflineEpisode): string =>
  episode.videoHeight && episode.videoHeight > 0
    ? `${episode.videoHeight}p`
    : episode.quality;

/** Добавляет метку Frame Forge к качеству серии. */
export const formatOfflineQuality = (episode: OfflineEpisode): string =>
  `${getOfflineQuality(episode)}${episode.enhanced ? ' (FF)' : ''}`;

/**
 * Метаданные аниме для оверлея плеера
 */
export interface OfflineAnimeMeta {
  title: string;
  coverUrl: string;
  rating: string;
  year: number;
  totalEpisodes: number;
}

/**
 * Аниме в каталоге
 */
export interface OfflineAnime {
  animeId: string;
  title: string;
  coverUrl: string;
  coverFileName: string;
  updatedAt: string;
  rating?: string;
  year?: number;
  totalEpisodes?: number;
  episodes: OfflineEpisode[];
}

/**
 * Локальная отметка прогресса просмотра
 */
export interface OfflineProgress {
  animeId: string;
  episodeId: number;
  itemNumber: string;
  seconds: number;
  teamId: number;
  translationTypeId: number;
  playerType: string;
  updatedAt: string;
  synced: boolean;
}

/** Локальная отметка просмотра серии */
export interface OfflineViewed {
  animeId: string;
  episodeId: number;
  playerId: number;
  playerType?: string;
  teamId?: number;
  translationTypeId?: number;
  updatedAt: string;
  synced: boolean;
}

/**
 * Пункт списка «продолжить просмотр» из локального каталога
 */
export interface OfflineContinueItem {
  animeId: string;
  title: string;
  episodeId: number;
  episodeNumber: string;
  coverFileName: string;
}

/**
 * Итог смены директории загрузок
 */
export interface OfflineDirectoryResult {
  path: string;
  status: 'unchanged' | 'migrated' | 'busy' | 'no-space' | 'failed';
  moved: number;
  failed: number;
}

/**
 * Прогресс переноса библиотеки
 */
export interface OfflineMigrationProgress {
  moved: number;
  total: number;
}

/**
 * Полный снимок состояния оффлайн-библиотеки
 */
export interface OfflineSnapshot {
  anime: OfflineAnime[];
  tasks: DownloadTask[];
  downloadsPath: string;
}

/**
 * Строит ссылку на локальный файл для плеера
 */
export const buildOfflineUrl = (fileName: string): string =>
  `${OFFLINE_SCHEME}://${OFFLINE_MEDIA_HOST}/${fileName}`;

/**
 * Проверяет, ведёт ли ссылка на локальный файл библиотеки
 */
export const isOfflineUrl = (url: string): boolean =>
  url.startsWith(`${OFFLINE_SCHEME}://`);

/**
 * Извлекает имя файла из ссылки протокола
 */
export const parseOfflineFileName = (url: string): string => {
  if (!url.startsWith(`${OFFLINE_SCHEME}://`)) {
    return '';
  }

  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    return '';
  }
};

/**
 * Событие удаления файлов оффлайн-библиотеки
 */
export interface OfflineRemovalEvent {
  animeId: string;
  fileNames: string[];
}
