import type TimeCode from '../../shared/timecode';

/** Дополняет сегменты AnimeLib непересекающимися сегментами Kodik. */
export default function mergeDownloadTimecodes(
  timecodes?: TimeCode[] | null,
  kodikTimecodes: TimeCode[] = [],
): TimeCode[] {
  const segments = [...(timecodes ?? [])];
  kodikTimecodes.forEach((candidate) => {
    const conflicts = segments.some(
      (segment) =>
        segment.type === candidate.type ||
        (candidate.from < segment.to && segment.from < candidate.to),
    );
    if (!conflicts) segments.push(candidate);
  });
  return segments;
}
