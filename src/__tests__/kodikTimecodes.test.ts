import parseKodikTimecodes from '../main/kodik/timecodes';
import mergeDownloadTimecodes from '../renderer/utils/downloadTimecodes';

const embed =
  '<script>playerSettings.skipButton = parseSkipButton("2:49-4:19,22:28-23:22", "anime");</script>';

it('переносит таймкоды со страницы Kodik в метаданные загрузки', () => {
  expect(mergeDownloadTimecodes([], parseKodikTimecodes(embed))).toEqual([
    { type: 'opening', from: 169, to: 259 },
    { type: 'ending', from: 1348, to: 1402 },
  ]);
});

it('сохраняет позицию эндинга при отсутствии корректного опенинга', () => {
  const html =
    "playerSettings.skipButton = parseSkipButton('4:19-2:49,1:02:03-1:03:02', 'anime');";
  expect(parseKodikTimecodes(html)).toEqual([
    { type: 'ending', from: 3723, to: 3782 },
  ]);
  expect(parseKodikTimecodes('')).toEqual([]);
});

it('сохраняет сегменты из API и дополняет их без повторов и пересечений', () => {
  const kodik = parseKodikTimecodes(embed);
  expect(
    mergeDownloadTimecodes([{ type: 'opening', from: 170, to: 260 }], kodik),
  ).toEqual([{ type: 'opening', from: 170, to: 260 }, kodik[1]]);
  expect(
    mergeDownloadTimecodes(
      [{ type: 'splashScreen', from: 160, to: 172 }],
      kodik,
    ),
  ).toEqual([{ type: 'splashScreen', from: 160, to: 172 }, kodik[1]]);
});
