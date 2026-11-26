import { createLogger } from '../../shared/logger';
import type TimeCode from '../../shared/timecode';
import parseKodikTimecodes from './timecodes';

const log = createLogger('KodikTimecodes');
const embedHosts = new Set(['kodikplayer.com', 'kodik.info', 'kodik.biz']);

/** Загружает таймкоды со страницы выбранной серии Kodik. */
export default async function loadKodikTimecodes(
  src: string,
): Promise<TimeCode[]> {
  try {
    const url = new URL(src, 'https://kodikplayer.com');
    if (
      url.protocol !== 'https:' ||
      !embedHosts.has(url.hostname) ||
      url.port ||
      url.username ||
      url.password ||
      !/^\/(?:seria|video)\//.test(url.pathname)
    ) {
      return [];
    }
    const response = await fetch(url, {
      headers: { Referer: 'https://animelib.org/' },
      signal: AbortSignal.timeout(4000),
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      return [];
    }
    return parseKodikTimecodes(await response.text());
  } catch (error) {
    log.debug('Не удалось получить сегменты Kodik', error);
    return [];
  }
}
