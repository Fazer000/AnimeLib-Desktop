/** Заранее подгружает MP4-источник в скрытое видео с нужной позиции */
import { createLogger } from '../../../shared/logger';

const log = createLogger('SourcePreloader');

const READY_HAVE_FUTURE_DATA = 3;

/** Ждёт, пока скрытое видео будет готово играть с позиции time */
export function preloadProgressiveSource(
  src: string,
  time: number,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';

    let timer = 0;
    let finished = false;

    const finish = (ready: boolean) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      // eslint-disable-next-line no-use-before-define
      signal?.removeEventListener('abort', onAbort);
      video.removeAttribute('src');
      video.load();
      log.debug('Preload finished:', ready);
      resolve(ready);
    };

    const onAbort = () => finish(false);

    const checkReady = () => {
      if (!video.seeking && video.readyState >= READY_HAVE_FUTURE_DATA) {
        finish(true);
      }
    };

    video.addEventListener(
      'loadedmetadata',
      () => {
        video.currentTime = Math.min(time, video.duration || time);
      },
      { once: true },
    );
    video.addEventListener('seeked', checkReady);
    video.addEventListener('canplay', checkReady);
    video.addEventListener('error', () => finish(false), { once: true });

    timer = window.setTimeout(() => finish(false), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    video.src = src;
  });
}

export default preloadProgressiveSource;
