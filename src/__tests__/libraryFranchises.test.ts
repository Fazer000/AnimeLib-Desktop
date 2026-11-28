/** Проверяет группировку, сортировку и поиск в библиотеке. */
import type { OfflineAnime } from '../constants';
import { normalizeEdge } from '../renderer/utils/franchiseGraph';
import {
  buildLibraryEntries,
  toLibraryFranchiseGraph,
} from '../renderer/utils/libraryFranchises';
import { buildShikimoriGraph } from '../renderer/utils/shikimoriFranchise';

const original: OfflineAnime = {
  animeId: 'steins-gate',
  title: 'Врата Штейна',
  year: 2011,
  updatedAt: '2026-10-01',
  coverUrl: '',
  coverFileName: '',
  episodes: [],
};
const sequel: OfflineAnime = {
  ...original,
  animeId: 'steins-gate-0',
  title: 'Врата Штейна 0',
  year: 2018,
  updatedAt: '2026-10-03',
};
const single: OfflineAnime = {
  ...original,
  animeId: 'link-click',
  title: 'Агент времени 3',
  year: 2025,
  updatedAt: '2026-10-02',
};
const library = [sequel, single, original];
const chronology = toLibraryFranchiseGraph({
  titles: new Map(),
  edges: [
    normalizeEdge(original.animeId, 'not-downloaded', 'Продолжение'),
    normalizeEdge('not-downloaded', sequel.animeId, 'Продолжение'),
    normalizeEdge(sequel.animeId, single.animeId, 'Кроссовер'),
  ],
});

describe('Группировка библиотеки', () => {
  it('объединяет только скачанные тайтлы, включая связь через несохранённый тайтл', () => {
    expect(
      buildLibraryEntries(library, [chronology], 'downloaded-desc', ''),
    ).toEqual([
      expect.objectContaining({
        kind: 'franchise',
        title: original.title,
        anime: [original, sequel],
      }),
      { kind: 'anime', anime: single },
    ]);
    expect(
      buildLibraryEntries([sequel, single], [chronology], 'title-asc', ''),
    ).toEqual([
      { kind: 'anime', anime: single },
      { kind: 'anime', anime: sequel },
    ]);
  });

  it('ищет сезон внутри группы и сохраняет её полную сводку', () => {
    expect(
      buildLibraryEntries(library, [chronology], 'title-asc', ' ШТЕЙНА 0 '),
    ).toEqual([
      expect.objectContaining({
        kind: 'franchise',
        anime: [original, sequel],
        visible: [sequel],
      }),
    ]);
    expect(
      buildLibraryEntries(library, [chronology], 'title-asc', 'Неизвестный'),
    ).toEqual([]);
  });

  it('сортирует группу по названию или по последней загрузке и сохраняет порядок сезонов', () => {
    expect(buildLibraryEntries(library, [chronology], 'title-asc', '')).toEqual(
      [
        { kind: 'anime', anime: single },
        expect.objectContaining({
          kind: 'franchise',
          anime: [original, sequel],
        }),
      ],
    );
    expect(
      buildLibraryEntries(library, [chronology], 'downloaded-asc', ''),
    ).toEqual([
      { kind: 'anime', anime: single },
      expect.objectContaining({ kind: 'franchise', anime: [original, sequel] }),
    ]);
  });

  it('совмещает подтверждённые ID из разных графов Shikimori', () => {
    const node = {
      name: 'Название',
      kind: 'TV Сериал',
      image_url: null,
      url: '',
      year: null,
      date: null,
    };
    const graph = {
      current_id: 1,
      nodes: [
        { ...node, id: 1 },
        { ...node, id: 2 },
        { ...node, id: 3 },
      ],
      links: [
        { source_id: 1, target_id: 2, relation: 'sequel' },
        { source_id: 2, target_id: 3, relation: 'crossover' },
      ],
    };
    const evidence = [
      toLibraryFranchiseGraph(
        buildShikimoriGraph(graph, { id: 1, slug: original.animeId }),
      ),
      toLibraryFranchiseGraph(
        buildShikimoriGraph(graph, { id: 2, slug: sequel.animeId }),
      ),
      toLibraryFranchiseGraph(
        buildShikimoriGraph(graph, { id: 3, slug: single.animeId }),
      ),
    ];
    expect(
      buildLibraryEntries(library, evidence, 'downloaded-desc', ''),
    ).toEqual([
      expect.objectContaining({ kind: 'franchise', anime: [original, sequel] }),
      { kind: 'anime', anime: single },
    ]);
  });
});
