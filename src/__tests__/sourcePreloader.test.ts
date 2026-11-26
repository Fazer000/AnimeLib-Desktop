import { preloadProgressiveSource } from '../renderer/services/player/sourcePreloader';

it('при отмене сбрасывает src скрытого видео и завершает ожидание', async () => {
  const load = jest
    .spyOn(HTMLMediaElement.prototype, 'load')
    .mockImplementation(() => {});
  try {
    const request = new AbortController();
    const loading = preloadProgressiveSource(
      'https://example.com/video.mp4',
      20,
      10000,
      request.signal,
    );
    request.abort();
    await expect(loading).resolves.toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.contexts[0]).toBeInstanceOf(HTMLVideoElement);
    expect(load.mock.contexts[0].hasAttribute('src')).toBe(false);
  } finally {
    jest.restoreAllMocks();
  }
});
