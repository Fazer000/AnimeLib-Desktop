import type TimeCode from '../../shared/timecode';

/** Переводит отметку M:SS или H:MM:SS в секунды. */
function parseClock(value: string): number {
  if (!/^\d+(?::[0-5]\d){1,2}$/.test(value)) return Number.NaN;
  return value
    .split(':')
    .reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

/** Читает опенинг и эндинг из настроек Kodik без исполнения скрипта. */
export default function parseKodikTimecodes(html: string): TimeCode[] {
  const match =
    /\bplayerSettings\.skipButton\s*=\s*parseSkipButton\(\s*(["'])([^"'\r\n]*)\1\s*,\s*["']anime["']/i.exec(
      html,
    );
  if (!match) return [];

  const types = ['opening', 'ending'] as const;
  return match[2]
    .split(',')
    .slice(0, types.length)
    .flatMap((part, index) => {
      const bounds = part
        .trim()
        .split('-')
        .map((value) => parseClock(value.trim()));
      const [from, to] = bounds;
      return bounds.length === 2 &&
        Number.isSafeInteger(from) &&
        Number.isSafeInteger(to) &&
        from < to
        ? [{ type: types[index], from, to }]
        : [];
    });
}
