import KeyframeThumbnailSource from '../renderer/services/player/KeyframeThumbnailSource';
import ThumbnailGrabber from '../renderer/services/player/ThumbnailGrabber';
import ThumbnailManager from '../renderer/services/player/ThumbnailManager';

beforeEach(() => {
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('после подготовки индекса загружает кадр под текущей позицией курсора', async () => {
  let finishPreparation = () => {};
  let ready = false;
  const preparation = new Promise<boolean>((resolve) => {
    finishPreparation = () => {
      ready = true;
      resolve(true);
    };
  });
  jest
    .spyOn(KeyframeThumbnailSource.prototype, 'prepare')
    .mockReturnValue(preparation);
  jest
    .spyOn(KeyframeThumbnailSource.prototype, 'isReady')
    .mockImplementation(() => ready);
  const grabKeyframe = jest
    .spyOn(KeyframeThumbnailSource.prototype, 'grab')
    .mockResolvedValue('кадр');
  const seek = jest.spyOn(ThumbnailGrabber.prototype, 'grab');
  const manager = new ThumbnailManager();
  manager.loadVideo('https://example.test/video.mp4');

  const superseded = manager.getThumbnail(20);
  const current = manager.getThumbnail(60);
  expect(seek).not.toHaveBeenCalled();
  expect(grabKeyframe).not.toHaveBeenCalled();

  finishPreparation();

  await Promise.all([
    expect(superseded).rejects.toThrow('Superseded'),
    expect(current).resolves.toBe('кадр'),
  ]);
  expect(grabKeyframe).toHaveBeenCalledTimes(1);
  expect(grabKeyframe).toHaveBeenCalledWith(60, expect.any(Number));
  expect(seek).not.toHaveBeenCalled();
  manager.destroy();
});

it('использует перемотку, когда подготовить индекс невозможно', async () => {
  jest
    .spyOn(KeyframeThumbnailSource.prototype, 'prepare')
    .mockResolvedValue(false);
  const seek = jest
    .spyOn(ThumbnailGrabber.prototype, 'grab')
    .mockResolvedValue('запасной кадр');
  const manager = new ThumbnailManager();
  manager.loadVideo('https://example.test/video.mp4');

  await expect(manager.getThumbnail(60)).resolves.toBe('запасной кадр');
  expect(seek).toHaveBeenCalledWith(60);
  manager.destroy();
});
