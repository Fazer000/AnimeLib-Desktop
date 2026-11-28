/** Контракт IPC: для каждого канала объявлены полезная нагрузка и ответ */
import type {
  ConnectivityProbeResult,
  DownloadRequest,
  DownloadSource,
  DownloadTask,
  OfflineDirectoryResult,
  OfflineMigrationProgress,
  OfflineRemovalEvent,
  OfflineSnapshot,
} from '../constants/offline';
import type {
  UpdateInfo,
  UpdateInstallStage,
  UpdateResult,
} from '../constants/update';
import type { HoverZoneRect } from './hoverZone';
import type { ReportPayload } from '../constants/report';
import type TimeCode from './timecode';

/** Картинка, загруженная главным процессом с нужным Referer. */
export interface FetchImageResult {
  success: boolean;
  data?: string;
  contentType?: string;
  error?: string;
}

/** Текст файла субтитров либо причина отказа. */
export interface FetchSubtitlesResult {
  success: boolean;
  data?: string;
  error?: string;
}

/** Ссылки на видео Kodik, сгруппированные по качеству, либо причина отказа. */
export interface KodikLinksResult {
  success: boolean;
  data?: Record<string, Array<{ src: string; type: string }>>;
  timecode?: TimeCode[];
  error?: string;
}

export interface RendererErrorReport {
  message: string;
  stack?: string;
  componentStack?: string;
}

export interface RemoveEpisodePayload {
  animeId: string;
  episodeId: number;
  playerId: number;
  quality: string;
}

export interface ResumeDownloadsPayload {
  authToken: string;
  taskId?: string;
}

/** Перемещает ожидающую загрузку относительно другой. */
export interface MoveDownloadPayload {
  taskId: string;
  targetId: string;
  placement: 'before' | 'after';
}

export interface VideoHeadersPayload {
  siteUrl: string;
  authToken?: string;
}

/** Скрипт для текущего документа webview по id его webContents */
export interface PageScriptPayload {
  webContentsId: number;
  code: string;
}

/** Итог скрипта: ok — выполнен, value — его результат */
export interface PageScriptResult {
  ok: boolean;
  value?: unknown;
}

/** Ответ зеркала: код HTTP (0 — сеть не ответила) и время, мс */
export interface MirrorCheckResult {
  status: number;
  ms: number;
}

export interface FetchImagePayload {
  url: string;
  referer: string;
}

/** Каналы «запрос — ответ», вызываются через invoke. */
export interface IpcInvokeMap {
  'get-maximize-state': { request: void; response: boolean };
  'fetch-image': { request: FetchImagePayload; response: FetchImageResult };
  'fetch-subtitles': { request: string[]; response: FetchSubtitlesResult };
  'check-mirror': { request: string; response: MirrorCheckResult };
  'execute-in-page': {
    request: PageScriptPayload;
    response: PageScriptResult;
  };
  'get-kodik-links': {
    request: { src: string; includeTimecodes: boolean };
    response: KodikLinksResult;
  };
  'get-kodik-timecodes': { request: string; response: TimeCode[] };
  'setup-video-headers': {
    request: VideoHeadersPayload;
    response: { success: boolean };
  };
  'clear-video-headers': { request: void; response: { success: boolean } };
  'check-for-update': { request: void; response: UpdateInfo };
  'download-update': { request: void; response: UpdateResult };
  'offline-get-snapshot': { request: void; response: OfflineSnapshot };
  'offline-enqueue': { request: DownloadRequest[]; response: DownloadTask[] };
  'offline-move-task': { request: MoveDownloadPayload; response: boolean };
  'offline-cancel-task': { request: string; response: boolean };
  'offline-cancel-all': { request: void; response: number };
  'offline-clear-finished': { request: void; response: boolean };
  'offline-remove-episode': {
    request: RemoveEpisodePayload;
    response: boolean;
  };
  'offline-remove-anime': { request: string; response: boolean };
  'offline-choose-directory': {
    request: void;
    response: OfflineDirectoryResult;
  };
  'offline-check-connection': {
    request: string;
    response: ConnectivityProbeResult;
  };
  'offline-verify': { request: void; response: number };
  'offline-resume': { request: ResumeDownloadsPayload; response: number };
  'offline-probe-size': { request: DownloadSource; response: number };
  'offline-free-space': { request: void; response: number };
}

/** Каналы без ответа, из renderer в main. */
export interface IpcSendMap {
  'window-minimize': void;
  'window-maximize': void;
  'window-close': void;
  'window-fullscreen': boolean;
  'player-button-clicked': string;
  'webview-log': string;
  'open-release-page': void;
  'open-issue-page': ReportPayload;
  'offline-open-directory': void;
  'report-renderer-error': RendererErrorReport;
  'debug-crash-main': void;
  'debug-crash-renderer': void;
  'hover-zone-set': HoverZoneRect | null;
}

/** Каналы уведомлений из main в renderer. */
export interface IpcEventMap {
  'open-player-page': [url: string];
  'bookmarks-changed': [];
  'update-download-progress': [percent: number];
  'update-install-stage': [stage: UpdateInstallStage];
  'offline-tasks-changed': [];
  'offline-library-changed': [];
  'offline-files-removed': [event: OfflineRemovalEvent];
  'offline-file-missing': [fileName: string];
  'offline-migration-progress': [progress: OfflineMigrationProgress];
  'hover-zone-changed': [inside: boolean];
}

export type IpcInvokeChannel = keyof IpcInvokeMap;
export type IpcSendChannel = keyof IpcSendMap;
export type IpcEventChannel = keyof IpcEventMap;

export type IpcRequest<C extends IpcInvokeChannel> = IpcInvokeMap[C]['request'];
export type IpcResponse<C extends IpcInvokeChannel> =
  IpcInvokeMap[C]['response'];
