import { useEffect, useState } from 'react';
import type TimeCode from '../../../../shared/timecode';
import { createLogger } from '../../../../shared/logger';

const log = createLogger('KodikTimecodes');

/** Догружает сегменты выбранного Kodik без ожидания при запуске видео. */
export default function useKodikTimecodes(
  src: string | undefined,
): TimeCode[] | undefined {
  const [result, setResult] = useState<{
    src: string;
    timecodes: TimeCode[];
  }>();

  useEffect(() => {
    const api = window.electron?.electronAPI;
    if (!src || !api?.getKodikTimecodes) return undefined;

    let active = true;
    api
      .getKodikTimecodes(src)
      .then((timecodes) => {
        if (active) setResult({ src, timecodes });
        return undefined;
      })
      .catch((error) =>
        log.debug('Не удалось загрузить сегменты Kodik', error),
      );

    return () => {
      active = false;
    };
  }, [src]);

  return result?.src === src ? result?.timecodes : undefined;
}
