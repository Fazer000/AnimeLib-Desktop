/** Проверяет порядок запуска, восстановление и гонки в очереди. */
import fs from 'fs';
import type { DownloadRequest } from '../constants';
import { DownloadManager } from '../main/offline/DownloadManager';
import { parallelDownloader } from '../main/offline/ParallelDownloader';

jest.mock('fs', () => ({
  writeFileSync: jest.fn(),
  readFileSync: jest.fn(),
  rmSync: jest.fn(),
}));
jest.mock('../main/offline/OfflineLibrary', () => ({
  offlineLibrary: {
    resolveFile: (name: string) => name,
    hasEpisode: () => false,
  },
}));
jest.mock('../main/offline/ParallelDownloader', () => ({
  parallelDownloader: { download: jest.fn() },
}));
jest.mock('../main/offline/HlsDownloader', () => ({ hlsDownloader: {} }));

/** Создаёт тестовую серию с адресом, который не запрашивается. */
function request(episodeId: number): DownloadRequest {
  return {
    animeId: 'test',
    animeTitle: 'Тайтл',
    coverUrl: '',
    animeRating: '',
    animeYear: 2025,
    animeTotalEpisodes: 6,
    episodeId,
    episodeNumber: String(episodeId),
    episodeName: '',
    season: '1',
    playerId: episodeId,
    playerType: 'Animelib',
    teamId: 1,
    teamName: 'Студия',
    teamLogoUrl: '',
    translationTypeId: 1,
    translationLabel: '',
    quality: '1080p',
    sourceType: 'progressive',
    videoUrl: `https://example.test/${episodeId}`,
    fallbackUrls: [],
    subtitles: [],
    timecode: [],
    authToken: '',
    siteOrigin: 'https://example.test',
  };
}

describe('Порядок очереди загрузок', () => {
  const complete = new Map<string, () => void>();

  beforeEach(() => {
    jest.clearAllMocks();
    complete.clear();
    jest.mocked(parallelDownloader.download).mockImplementation(
      ({ url }) =>
        new Promise((resolve) => {
          complete.set(url, () => resolve('no-space'));
        }),
    );
  });

  it('запускает ожидающую серию в новом порядке и сохраняет порядок для перезапуска', async () => {
    const manager = new DownloadManager();
    const tasks = manager.enqueue([1, 2, 3, 4, 5, 6].map(request));
    const [, , , fourth, fifth, sixth] = tasks;

    expect(
      manager.moveQueued({
        taskId: sixth.id,
        targetId: fourth.id,
        placement: 'before',
      }),
    ).toBe(true);
    expect(
      manager.moveQueued({
        taskId: fifth.id,
        targetId: sixth.id,
        placement: 'after',
      }),
    ).toBe(true);
    expect(manager.getTasks().map(({ episodeId }) => episodeId)).toEqual([
      1, 2, 3, 6, 5, 4,
    ]);
    expect(
      manager
        .getTasks()
        .slice(0, 3)
        .map(({ status }) => status),
    ).toEqual(['downloading', 'downloading', 'downloading']);
    expect(parallelDownloader.download).toHaveBeenCalledTimes(3);

    const persisted = jest.mocked(fs.writeFileSync).mock.lastCall?.[1];
    jest.mocked(fs.readFileSync).mockReturnValue(String(persisted));
    const restored = new DownloadManager();
    restored.restore();
    expect(restored.getTasks().map(({ episodeId }) => episodeId)).toEqual([
      1, 2, 3, 6, 5, 4,
    ]);
    expect(restored.getTasks().every(({ status }) => status === 'paused')).toBe(
      true,
    );

    complete.get(request(1).videoUrl)?.();
    await Promise.resolve();
    expect(parallelDownloader.download).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: request(6).videoUrl }),
    );
    expect(
      manager.moveQueued({
        taskId: sixth.id,
        targetId: fifth.id,
        placement: 'after',
      }),
    ).toBe(false);
  });

  it('пропускает отменённую строку и игнорирует перемещения к недоступной цели', () => {
    const manager = new DownloadManager();
    const [, , , fourth, fifth, sixth] = manager.enqueue(
      [1, 2, 3, 4, 5, 6].map(request),
    );
    manager.cancel(fifth.id);

    expect(
      manager.moveQueued({
        taskId: sixth.id,
        targetId: fifth.id,
        placement: 'before',
      }),
    ).toBe(false);
    expect(
      manager.moveQueued({
        taskId: sixth.id,
        targetId: fourth.id,
        placement: 'after',
      }),
    ).toBe(false);
    expect(
      manager.moveQueued({
        taskId: sixth.id,
        targetId: fourth.id,
        placement: 'before',
      }),
    ).toBe(true);
    expect(manager.getTasks().map(({ episodeId }) => episodeId)).toEqual([
      1, 2, 3, 6, 5, 4,
    ]);
  });
});
