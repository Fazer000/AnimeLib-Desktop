/** Локальные связи скачанных тайтлов и их фоновое обновление. */
import {
  FRANCHISE_CACHE_TTL_MS,
  FRANCHISE_REQUEST_GAP_MS,
  OFFLINE_LIBRARY_FRANCHISE_STORAGE_KEY,
} from '../../../constants';
import { createLogger } from '../../../shared/logger';
import { animeApi } from '../../api/animeApi';
import { shikimoriApi } from '../../api/shikimoriApi';
import type { CachedMatch } from '../../utils/franchiseCache';
import PriorityTaskQueue from '../../utils/PriorityTaskQueue';
import {
  LibraryFranchiseGraph,
  toLibraryFranchiseGraph,
} from '../../utils/libraryFranchises';
import {
  buildShikimoriGraph,
  parseShikimoriId,
  shikimoriKey,
} from '../../utils/shikimoriFranchise';
import {
  loadCachedAnimelibGraph,
  loadCachedFranchise,
  loadLibraryChronologyGraphs,
  saveCachedFranchise,
} from '../franchise/franchiseStore';
import { loadAnimelibFranchiseGraph } from '../franchise/franchiseLoader';
import { checkConnection } from '../connectivity';

interface StoredGraph extends LibraryFranchiseGraph {
  checkedAt: number;
}

type GraphsBySlug = Record<string, StoredGraph>;

interface LibraryLookup {
  knownKeys: Set<string>;
  aliases: Map<string, string>;
  refreshedKeys: Set<string>;
}

const log = createLogger('libraryFranchiseStore');
const queue = new PriorityTaskQueue(1, FRANCHISE_REQUEST_GAP_MS);

/** Читает ранее найденные связи библиотеки. */
function readGraphs(): GraphsBySlug {
  try {
    const value = JSON.parse(
      localStorage.getItem(OFFLINE_LIBRARY_FRANCHISE_STORAGE_KEY) ?? '{}',
    );
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : {};
  } catch (error) {
    log.warn('Не удалось прочитать связи библиотеки', error);
    return {};
  }
}

/** Заменяет подтверждённые связи с теми же тайтлами у одного источника. */
function saveGraph(slug: string, graph: StoredGraph): void {
  try {
    const stored = readGraphs();
    if (graph.checkedAt) {
      const shikimori = Object.keys(graph.aliases).length > 0;
      const covered = shikimori
        ? Object.values(graph.aliases)
        : graph.titles.map((title) => title.slugUrl);
      covered.forEach((id) => {
        const previous = stored[id];
        if (
          previous?.checkedAt &&
          shikimori === Object.keys(previous.aliases).length > 0
        ) {
          stored[id] = graph;
        }
      });
    }
    stored[slug] = graph;
    localStorage.setItem(
      OFFLINE_LIBRARY_FRANCHISE_STORAGE_KEY,
      JSON.stringify(stored),
    );
  } catch (error) {
    log.warn('Не удалось сохранить связи библиотеки', error);
  }
}

/** Возвращает связи библиотеки и уже известные данные хронологии. */
export function readLibraryFranchiseGraphs(): LibraryFranchiseGraph[] {
  return [
    ...loadLibraryChronologyGraphs().map(toLibraryFranchiseGraph),
    ...Object.values(readGraphs()),
  ];
}

/** Получает граф Shikimori без поиска несохранённых тайтлов по каталогу. */
async function resolveShikimoriGraph(
  slug: string,
  id: number,
  lookup: LibraryLookup,
): Promise<StoredGraph | null> {
  const cached = loadCachedFranchise(id);
  const key = shikimoriKey(id);
  const refresh = lookup.knownKeys.has(key) && !lookup.refreshedKeys.has(key);
  const fresh =
    cached && !refresh && Date.now() - cached.savedAt < FRANCHISE_CACHE_TTL_MS;
  const franchise = fresh
    ? cached.franchise
    : await shikimoriApi.getFranchise(id);
  if (!franchise.nodes.some((node) => node.id === id)) return null;
  if (!fresh) {
    franchise.nodes.forEach((node) =>
      lookup.refreshedKeys.add(shikimoriKey(node.id)),
    );
  }

  const savedAt = fresh ? cached.savedAt : Date.now();
  const latest = loadCachedFranchise(id);
  const knownMatches = franchise.nodes.flatMap<readonly [number, CachedMatch]>(
    ({ id: nodeId }) => {
      const cachedMatch = latest?.matches[nodeId];
      const knownSlug = lookup.aliases.get(shikimoriKey(nodeId));
      if (knownSlug && !cachedMatch?.slug) {
        return [
          [nodeId, { slug: knownSlug, cover: null, checkedAt: 0 }] as const,
        ];
      }
      return cachedMatch ? [[nodeId, cachedMatch] as const] : [];
    },
  );
  const matches: Record<number, CachedMatch> = {
    ...Object.fromEntries(knownMatches),
    [id]: {
      slug,
      cover: latest?.matches[id]?.cover ?? null,
      checkedAt: Date.now(),
    },
  };
  saveCachedFranchise({ franchise, savedAt, matches });
  const graph = buildShikimoriGraph(
    franchise,
    { id, slug },
    new Map(
      Object.entries(matches).map(([nodeId, match]) => [Number(nodeId), match]),
    ),
  );
  return { ...toLibraryFranchiseGraph(graph), checkedAt: savedAt };
}

/** Переиспользует источники хронологии для связей скачанного тайтла. */
async function resolveGraph(
  slug: string,
  lookup: LibraryLookup,
): Promise<StoredGraph> {
  const cached = loadCachedAnimelibGraph(slug);
  const refresh = lookup.knownKeys.has(slug) && !lookup.refreshedKeys.has(slug);
  if (cached && !refresh)
    return { ...toLibraryFranchiseGraph(cached), checkedAt: Date.now() };

  const info = await animeApi.findAnime(slug);
  if (!info)
    return { titles: [], edges: [], aliases: {}, checkedAt: Date.now() };
  const id = parseShikimoriId(info.shikimori_href);
  if (id !== null) {
    if (refresh) lookup.knownKeys.add(shikimoriKey(id));
    try {
      const shikimori = await resolveShikimoriGraph(slug, id, lookup);
      if (shikimori?.edges.length) return shikimori;
    } catch (error) {
      log.warn('Не удалось прочитать франшизу Shikimori', slug, error);
    }
  }

  const { graph, complete } = await loadAnimelibFranchiseGraph(slug);
  if (complete) graph.titles.forEach((_, key) => lookup.refreshedKeys.add(key));
  return {
    ...toLibraryFranchiseGraph(graph),
    checkedAt: complete ? Date.now() : 0,
  };
}

/** Дозагружает связи по одному тайтлу, пока библиотека открыта. */
export async function refreshLibraryFranchises(
  slugs: string[],
  signal: AbortSignal,
  onUpdate: (graphs: LibraryFranchiseGraph[]) => void,
): Promise<void> {
  const stored = readGraphs();
  const pending = slugs.filter((slug) => !stored[slug]?.checkedAt);
  if (
    signal.aborted ||
    slugs.length < 2 ||
    !pending.length ||
    !(await checkConnection())
  )
    return;

  const known = Object.values(stored).filter((graph) => graph.checkedAt);
  const lookup: LibraryLookup = {
    knownKeys: new Set(
      known.flatMap((graph) => graph.titles.map(({ slugUrl }) => slugUrl)),
    ),
    aliases: new Map(known.flatMap((graph) => Object.entries(graph.aliases))),
    refreshedKeys: new Set(),
  };

  for (let index = 0; index < pending.length; index += 1) {
    const slug = pending[index];
    if (signal.aborted) return;
    try {
      // eslint-disable-next-line no-await-in-loop
      await queue.run(async () => {
        if (signal.aborted || readGraphs()[slug]?.checkedAt) return;
        const graph = await resolveGraph(slug, lookup);
        if (graph.checkedAt || !readGraphs()[slug]) saveGraph(slug, graph);
        if (!signal.aborted) onUpdate(readLibraryFranchiseGraphs());
      }, 'low');
    } catch (error) {
      log.warn('Не удалось обновить связи тайтла', slug, error);
    }
  }
}
