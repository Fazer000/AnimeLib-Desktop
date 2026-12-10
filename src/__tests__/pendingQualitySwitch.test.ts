import { ShakaPlayerManager } from '../renderer/services/player/ShakaPlayerManager';
import ThumbnailManager from '../renderer/services/player/ThumbnailManager';
import { VideoPlayerController } from '../renderer/services/player/VideoPlayerController';

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

it('отменяет загрузку при смене качества и сохраняет начальную позицию', async () => {
  localStorage.setItem('animeLibQualityPreference', '720p');
  let finishInitialLoad: (loaded: boolean) => void = () => {};
  const loadVideo = jest
    .spyOn(ShakaPlayerManager.prototype, 'loadVideo')
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishInitialLoad = resolve;
        }),
    )
    .mockResolvedValueOnce(true);
  jest
    .spyOn(ShakaPlayerManager.prototype, 'getIsLoading')
    .mockReturnValue(true);
  const detach = jest
    .spyOn(ShakaPlayerManager.prototype, 'detachSource')
    .mockImplementation(async () => finishInitialLoad(false));
  jest
    .spyOn(ThumbnailManager.prototype, 'loadVideo')
    .mockImplementation(() => {});

  const controller = new VideoPlayerController();
  Object.assign(controller, { isInitialized: true });
  const loading = controller.loadPlayer({
    player: {
      id: 1,
      episode_id: 1,
      player: 'Kodik',
      translation_type: { id: 1, label: 'Local' },
      team: {
        id: 1,
        name: 'Local',
        slug: '',
        slug_url: '',
        model: '',
        cover: { filename: null, thumbnail: '', default: '', md: '' },
        stats: [],
      },
      created_at: '',
      is_viewed: false,
      views: 0,
      timecode: [],
    },
    initialTimecode: 32,
    kodikLinks: {
      success: true,
      data: {
        720: [
          {
            src: 'https://example.test/720.mp4:hls:/index.m3u8',
            type: 'video/mp4',
          },
        ],
        360: [
          {
            src: 'https://example.test/360.mp4:hls:/index.m3u8',
            type: 'video/mp4',
          },
        ],
      },
    },
  });
  await expect(controller.changeQuality('360p')).resolves.toBe(true);
  await loading;

  expect(detach).toHaveBeenCalledTimes(1);
  expect(loadVideo).toHaveBeenLastCalledWith(
    expect.objectContaining({ value: '360p' }),
    32,
    false,
  );
  expect(detach.mock.invocationCallOrder[0]).toBeLessThan(
    loadVideo.mock.invocationCallOrder[1],
  );
});
