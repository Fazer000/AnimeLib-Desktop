import shaka from 'shaka-player/dist/shaka-player.ui';
import { ShakaPlayerManager } from '../renderer/services/player/ShakaPlayerManager';

const option = {
  src: 'https://example.com/old',
  fallbackSrc: 'https://example.com/fallback',
  label: '720p',
  value: '720p',
};

it('сбрасывает незавершённый MP4 до выгрузки Shaka', async () => {
  const video = document.createElement('video');
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  let rejectLoad: (error: Error) => void = () => {};
  const pendingLoad = new Promise<void>((_resolve, reject) => {
    rejectLoad = reject;
  });
  const reset = jest.spyOn(video, 'load').mockImplementation(() => {
    rejectLoad(new Error('Прервано'));
  });
  const onError = jest.fn();
  const manager = new ShakaPlayerManager({ onError });
  const player = {
    unload: jest.fn().mockResolvedValue(undefined),
    load: jest.fn().mockReturnValue(pendingLoad),
    getNetworkingEngine: jest.fn(),
    getLoadMode: jest.fn().mockReturnValue(shaka.Player.LoadMode.SRC_EQUALS),
    destroyAllPreloads: jest.fn(),
  };
  Object.assign(manager, { player, videoElement: video });
  video.src = option.src;
  const loading = manager.loadVideo({ ...option, type: 'progressive' });

  await Promise.resolve();
  expect(player.load).toHaveBeenCalledTimes(1);
  await manager.detachSource();
  await expect(loading).resolves.toBe(false);
  expect(player.unload).toHaveBeenLastCalledWith(false);
  expect(reset.mock.invocationCallOrder[0]).toBeLessThan(
    player.unload.mock.invocationCallOrder[1],
  );
  expect(player.load).toHaveBeenCalledTimes(1);
  expect(video.hasAttribute('src')).toBe(false);
  expect(onError).not.toHaveBeenCalled();
});

it('отменяет зависшую подготовку HLS и не передаёт старый поток Shaka', async () => {
  const video = document.createElement('video');
  jest.spyOn(video, 'pause').mockImplementation(() => {});
  jest.spyOn(video, 'load').mockImplementation(() => {});
  const manager = new ShakaPlayerManager();
  const preload = {
    waitForFinish: jest.fn(() => new Promise(() => {})),
    destroy: jest.fn(),
  };
  const player = {
    unload: jest.fn().mockResolvedValue(undefined),
    preload: jest.fn().mockResolvedValue(preload),
    load: jest.fn(),
    getNetworkingEngine: jest.fn(),
    getLoadMode: jest.fn().mockReturnValue(shaka.Player.LoadMode.NOT_LOADED),
    destroyAllPreloads: jest.fn(),
  };
  Object.assign(manager, { player, videoElement: video });
  const loading = manager.loadVideo({ ...option, type: 'hls' });

  await Promise.resolve();
  await Promise.resolve();
  expect(preload.waitForFinish).toHaveBeenCalledTimes(1);
  await manager.detachSource();
  await expect(loading).resolves.toBe(false);
  expect(preload.destroy).toHaveBeenCalledTimes(1);
  expect(player.load).not.toHaveBeenCalled();
});
