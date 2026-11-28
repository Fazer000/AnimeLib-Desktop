/**
 * IPC обработчики оффлайн-библиотеки
 */
import https from 'https';
import type { ClientRequest } from 'http';
import { BrowserWindow, dialog, shell } from 'electron';
import {
  CONNECTIVITY_CHECK_TIMEOUT_MS,
  ConnectivityProbeResult,
  DownloadRequest,
  OfflineDirectoryResult,
  OfflineRemovalEvent,
  OfflineSnapshot,
} from '../../constants';
import { offlineLibrary } from './OfflineLibrary';
import { DownloadManager, downloadManager } from './DownloadManager';

import { createLogger } from '../../shared/logger';
import { probeTarget, probeVerdict } from '../../shared/siteStatus';
import { handleIpc, onIpc } from '../ipc';

const log = createLogger('Offline');

export {
  registerOfflineProtocol,
  registerOfflineSchemes,
} from './offlineProtocol';

/** Опрашивает страницу сайта и различает сбой и истёкшее ожидание */
const probeConnection = (url: string): Promise<ConnectivityProbeResult> =>
  new Promise((resolve) => {
    let settled = false;
    let request: ClientRequest | null = null;
    let deadline: ReturnType<typeof setTimeout> | null = null;

    const finish = (result: ConnectivityProbeResult): void => {
      if (settled) {
        return;
      }

      settled = true;

      if (deadline) {
        clearTimeout(deadline);
      }

      request?.destroy();
      log.debug('Probe result:', result.reason, result.ok);
      resolve(result);
    };

    deadline = setTimeout(
      () => finish({ ok: false, reason: 'timeout' }),
      CONNECTIVITY_CHECK_TIMEOUT_MS,
    );

    request = https.get(url, (response) => {
      response.resume();
      finish(probeVerdict(response.statusCode || 0));
    });

    request.on('error', () => finish({ ok: false, reason: 'network' }));
    request.end();
  });

/**
 * Собирает снимок состояния для renderer
 */
const buildSnapshot = (): OfflineSnapshot => ({
  anime: offlineLibrary.getAnime(),
  tasks: downloadManager.getTasks(),
  downloadsPath: offlineLibrary.getDownloadsPath(),
});

/**
 * Рассылает renderer сведения об удалённых файлах
 */
const notifyRemoval = (
  window: BrowserWindow | null,
  animeId: string,
  fileNames: string[],
): void => {
  const payload: OfflineRemovalEvent = { animeId, fileNames };

  window?.webContents.send('offline-files-removed', payload);
  window?.webContents.send('offline-library-changed');
};

/**
 * Регистрирует обработчики оффлайн-режима
 */
export const registerOfflineHandlers = (
  getWindow: () => BrowserWindow | null,
): void => {
  offlineLibrary.init();
  downloadManager.attach(getWindow);
  downloadManager.restore();
  offlineLibrary.verify();
  offlineLibrary.cleanupOrphans(downloadManager.getReservedFiles());

  handleIpc('offline-get-snapshot', async () => buildSnapshot());

  handleIpc('offline-probe-size', async (_event, source) =>
    DownloadManager.probeSize(source),
  );

  handleIpc('offline-free-space', async () => offlineLibrary.getFreeSpace());

  handleIpc('offline-verify', async () => {
    const removed = offlineLibrary.verify();
    offlineLibrary.cleanupOrphans(downloadManager.getReservedFiles());

    if (removed > 0) {
      getWindow()?.webContents.send('offline-library-changed');
    }

    return removed;
  });

  handleIpc('offline-enqueue', async (event, requests: DownloadRequest[]) => {
    log.debug('Enqueue:', requests.length);
    return downloadManager.enqueue(requests);
  });

  handleIpc(
    'offline-resume',
    async (event, payload: { authToken: string; taskId?: string }) =>
      downloadManager.resume(payload.authToken, payload.taskId),
  );

  handleIpc('offline-move-task', async (_event, payload) =>
    downloadManager.moveQueued(payload),
  );

  handleIpc('offline-cancel-task', async (event, taskId: string) => {
    downloadManager.cancel(taskId);
    return true;
  });

  handleIpc('offline-cancel-all', async () => downloadManager.cancelAll());

  handleIpc('offline-clear-finished', async () => {
    downloadManager.clearFinished();
    return true;
  });

  handleIpc(
    'offline-remove-episode',
    async (
      event,
      payload: {
        animeId: string;
        episodeId: number;
        playerId: number;
        quality: string;
      },
    ) => {
      const fileNames = offlineLibrary.removeEpisode(
        payload.animeId,
        payload.episodeId,
        payload.playerId,
        payload.quality,
      );
      notifyRemoval(getWindow(), payload.animeId, fileNames);
      return true;
    },
  );

  handleIpc('offline-remove-anime', async (event, animeId: string) => {
    const fileNames = offlineLibrary.removeAnime(animeId);
    notifyRemoval(getWindow(), animeId, fileNames);
    return true;
  });

  handleIpc(
    'offline-choose-directory',
    async (): Promise<OfflineDirectoryResult> => {
      const window = getWindow();
      const current = offlineLibrary.getDownloadsPath();

      const result = window
        ? await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
        : await dialog.showOpenDialog({ properties: ['openDirectory'] });

      const target = result.filePaths[0];

      if (result.canceled || !target || target === current) {
        return { path: current, status: 'unchanged', moved: 0, failed: 0 };
      }

      if (downloadManager.getReservedFiles().length > 0) {
        log.warn('Path change blocked: active downloads');
        return { path: current, status: 'busy', moved: 0, failed: 0 };
      }

      const outcome = await offlineLibrary.migrateTo(target, (moved, total) =>
        getWindow()?.webContents.send('offline-migration-progress', {
          moved,
          total,
        }),
      );

      getWindow()?.webContents.send('offline-library-changed');

      if (!outcome.fits) {
        return { path: current, status: 'no-space', moved: 0, failed: 0 };
      }

      return {
        path: offlineLibrary.getDownloadsPath(),
        status: outcome.failed > 0 ? 'failed' : 'migrated',
        moved: outcome.moved,
        failed: outcome.failed,
      };
    },
  );

  onIpc('offline-open-directory', () => {
    shell.openPath(offlineLibrary.getDownloadsPath());
  });

  handleIpc('offline-check-connection', async (_event, url) =>
    probeConnection(probeTarget(url)),
  );

  log.debug('Handlers registered');
};
