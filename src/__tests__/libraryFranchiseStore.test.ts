/** Проверяет сохранение связей и фоновое обновление на подставных ответах. */
import {
  FRANCHISE_ANIMELIB_CACHE_STORAGE_KEY,
  FRANCHISE_CACHE_STORAGE_KEY,
  FRANCHISE_CACHE_TTL_MS,
} from '../constants';
import { animeApi } from '../renderer/api/animeApi';
import { shikimoriApi } from '../renderer/api/shikimoriApi';
import { checkConnection } from '../renderer/services/connectivity';
import { loadAnimelibFranchiseGraph } from '../renderer/services/franchise/franchiseLoader';
import {
  readLibraryFranchiseGraphs,
  refreshLibraryFranchises,
} from '../renderer/services/offline/libraryFranchiseStore';

jest.mock('../renderer/api/animeApi', () => ({
  animeApi: { findAnime: jest.fn() },
}));
jest.mock('../renderer/api/shikimoriApi', () => ({
  shikimoriApi: { getFranchise: jest.fn() },
}));
jest.mock('../renderer/services/connectivity', () => ({
  checkConnection: jest.fn(),
}));
jest.mock('../renderer/services/franchise/franchiseLoader', () => ({
  loadAnimelibFranchiseGraph: jest.fn(),
}));

const node = {
  name: 'Название',
  kind: 'TV Сериал',
  image_url: null,
  url: '',
  year: null,
  date: null,
};
const franchise = {
  current_id: 1,
  nodes: [
    { ...node, id: 1 },
    { ...node, id: 2 },
  ],
  links: [{ source_id: 1, target_id: 2, relation: 'sequel' }],
};

describe('Связи франшиз библиотеки', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(() => jest.restoreAllMocks());

  it('читает сохранённую хронологию AnimeLib без подключения', () => {
    const graph = {
      titles: [],
      edges: [
        { from: 'first', to: 'second', label: 'Продолжение', sequel: true },
      ],
    };
    localStorage.setItem(
      FRANCHISE_ANIMELIB_CACHE_STORAGE_KEY,
      JSON.stringify([
        { ...graph, savedAt: Date.now() - FRANCHISE_CACHE_TTL_MS },
      ]),
    );
    expect(readLibraryFranchiseGraphs()).toEqual([{ ...graph, aliases: {} }]);
    expect(animeApi.findAnime).not.toHaveBeenCalled();
  });

  it('загружает граф один раз и сохраняет связь отдельно от недельного кэша', async () => {
    jest.mocked(checkConnection).mockResolvedValue(true);
    jest.mocked(animeApi.findAnime).mockImplementation(
      async (slug) =>
        ({
          shikimori_href: `/animes/${slug === 'first' ? 1 : 2}`,
        }) as Awaited<ReturnType<typeof animeApi.findAnime>>,
    );
    jest.mocked(shikimoriApi.getFranchise).mockResolvedValue(franchise);
    const listener = jest.fn();
    const { signal } = new AbortController();

    await refreshLibraryFranchises(['first', 'second'], signal, listener);
    expect(animeApi.findAnime).toHaveBeenCalledTimes(2);
    expect(shikimoriApi.getFranchise).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(2);
    localStorage.removeItem(FRANCHISE_CACHE_STORAGE_KEY);
    expect(readLibraryFranchiseGraphs()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          aliases: { 'shikimori:1': 'first', 'shikimori:2': 'second' },
        }),
      ]),
    );
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.now() + FRANCHISE_CACHE_TTL_MS * 2);
    await refreshLibraryFranchises(['first', 'second'], signal, listener);
    expect(animeApi.findAnime).toHaveBeenCalledTimes(2);
    expect(checkConnection).toHaveBeenCalledTimes(1);
  });

  it('при добавлении тайтлов проверяет их общую франшизу один раз даже со свежим кэшем', async () => {
    const slugs = ['first', 'second', 'third', 'fourth'];
    jest.mocked(checkConnection).mockResolvedValue(true);
    jest
      .mocked(animeApi.findAnime)
      .mockImplementation(
        async (slug) =>
          ({ shikimori_href: `/animes/${slugs.indexOf(slug) + 1}` }) as Awaited<
            ReturnType<typeof animeApi.findAnime>
          >,
      );
    const known = {
      ...franchise,
      nodes: [...franchise.nodes, { ...node, id: 3 }, { ...node, id: 4 }],
      links: [
        ...franchise.links,
        { source_id: 2, target_id: 3, relation: 'sequel' },
        { source_id: 3, target_id: 4, relation: 'sequel' },
      ],
    };
    jest
      .mocked(shikimoriApi.getFranchise)
      .mockResolvedValueOnce(known)
      .mockResolvedValueOnce({
        ...known,
        links: known.links.slice(1),
      });
    const { signal } = new AbortController();
    await refreshLibraryFranchises(slugs.slice(0, 2), signal, jest.fn());
    expect(shikimoriApi.getFranchise).toHaveBeenCalledTimes(1);
    await refreshLibraryFranchises(slugs, signal, jest.fn());
    expect(animeApi.findAnime).toHaveBeenCalledTimes(4);
    expect(shikimoriApi.getFranchise).toHaveBeenCalledTimes(2);
    expect(shikimoriApi.getFranchise).toHaveBeenLastCalledWith(3);
    expect(
      readLibraryFranchiseGraphs().flatMap(({ edges }) => edges),
    ).not.toContainEqual(
      expect.objectContaining({ from: 'shikimori:1', to: 'shikimori:2' }),
    );
  });

  it('обновляет связи AnimeLib при добавлении родственного тайтла', async () => {
    jest.mocked(checkConnection).mockResolvedValue(true);
    jest
      .mocked(animeApi.findAnime)
      .mockResolvedValue({} as Awaited<ReturnType<typeof animeApi.findAnime>>);
    const titles = ['first', 'second', 'third'].map((slugUrl) => ({
      slugUrl,
      name: slugUrl,
      type: '',
      releaseDate: null,
      cover: null,
    }));
    const graph = {
      titles: new Map(titles.map((title) => [title.slugUrl, title])),
      edges: [
        { from: 'first', to: 'second', label: 'Продолжение', sequel: true },
        { from: 'second', to: 'third', label: 'Продолжение', sequel: true },
      ],
    };
    localStorage.setItem(
      FRANCHISE_ANIMELIB_CACHE_STORAGE_KEY,
      JSON.stringify([{ ...graph, titles, savedAt: Date.now() }]),
    );
    jest.mocked(loadAnimelibFranchiseGraph).mockResolvedValue({
      graph,
      complete: true,
    });
    const { signal } = new AbortController();
    await refreshLibraryFranchises(['first', 'second'], signal, jest.fn());
    expect(loadAnimelibFranchiseGraph).not.toHaveBeenCalled();
    await refreshLibraryFranchises(
      ['first', 'second', 'third'],
      signal,
      jest.fn(),
    );
    expect(loadAnimelibFranchiseGraph).toHaveBeenCalledTimes(1);
    expect(loadAnimelibFranchiseGraph).toHaveBeenCalledWith('third');
  });

  it('не запрашивает тайтлы без связи и для библиотеки из одной позиции', async () => {
    const { signal } = new AbortController();
    await refreshLibraryFranchises(['first'], signal, jest.fn());
    expect(checkConnection).not.toHaveBeenCalled();

    jest.mocked(checkConnection).mockResolvedValue(false);
    await refreshLibraryFranchises(['first', 'second'], signal, jest.fn());
    expect(animeApi.findAnime).not.toHaveBeenCalled();
    expect(shikimoriApi.getFranchise).not.toHaveBeenCalled();
  });
});
