/** Группировка скачанных тайтлов по графам хронологии. */
import type { OfflineAnime, OfflineLibrarySort } from '../../constants';
import {
  FranchiseEdge,
  FranchiseGraph,
  FranchiseTitle,
  findMainLine,
  franchiseRoot,
  isFranchiseLink,
  mergeEdges,
  toYearFraction,
} from './franchiseGraph';
import { getDownloadedAt, sortLibraryEntries } from './librarySort';
import { shikimoriKey } from './shikimoriFranchise';

export interface LibraryFranchiseGraph {
  titles: FranchiseTitle[];
  edges: FranchiseEdge[];
  aliases: Record<string, string>;
}

export type LibraryEntry =
  | { kind: 'anime'; anime: OfflineAnime }
  | {
      kind: 'franchise';
      id: string;
      title: string;
      anime: OfflineAnime[];
      visible: OfflineAnime[];
    };

/** Сохраняет проверенный slug и связи через ещё не сопоставленные тайтлы. */
export function toLibraryFranchiseGraph(
  graph: FranchiseGraph,
): LibraryFranchiseGraph {
  const keyOf = (id: string) => {
    const shikimoriId = graph.titles.get(id)?.shikimoriId;
    return shikimoriId === undefined ? id : shikimoriKey(shikimoriId);
  };

  return {
    titles: [...graph.titles.values()].map((item) => ({
      slugUrl: keyOf(item.slugUrl),
      name: item.name,
      releaseDate: item.releaseDate,
      type: item.type,
      cover: null,
    })),
    edges: graph.edges
      .filter(({ label }) => isFranchiseLink(label))
      .map((edge) => ({ ...edge, from: keyOf(edge.from), to: keyOf(edge.to) })),
    aliases: Object.fromEntries(
      [...graph.titles.values()].flatMap((item) =>
        item.link ? [[keyOf(item.slugUrl), item.link]] : [],
      ),
    ),
  };
}

/** Объединяет связанные тайтлы и оставляет совпадения поиска в их группах. */
export function buildLibraryEntries(
  anime: OfflineAnime[],
  graphs: LibraryFranchiseGraph[],
  sort: OfflineLibrarySort,
  query: string,
): LibraryEntry[] {
  const titles = new Map<string, FranchiseTitle>();
  const aliases = new Map(
    graphs.flatMap((graph) => Object.entries(graph.aliases)),
  );
  const keyOf = (id: string) => aliases.get(id) ?? id;
  graphs.forEach((graph) => {
    graph.titles.forEach((title) => {
      const id = keyOf(title.slugUrl);
      const known = titles.get(id);
      if (!known?.releaseDate || title.releaseDate) {
        titles.set(id, { ...title, slugUrl: id });
      }
    });
  });
  const edges = mergeEdges(
    graphs
      .flatMap((graph) =>
        graph.edges.map((edge) => ({
          ...edge,
          from: keyOf(edge.from),
          to: keyOf(edge.to),
        })),
      )
      .filter((edge) => edge.from !== edge.to),
  );
  const neighbours = new Map<string, Set<string>>();
  edges.forEach(({ from, to }) => {
    if (!neighbours.has(from)) neighbours.set(from, new Set());
    if (!neighbours.has(to)) neighbours.set(to, new Set());
    neighbours.get(from)?.add(to);
    neighbours.get(to)?.add(from);
  });

  const byId = new Map(anime.map((item) => [item.animeId, item]));
  const needle = query.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(needle);
  const visited = new Set<string>();
  const entries: Array<{ value: LibraryEntry; title: string; date: number }> =
    [];

  anime.forEach((item) => {
    if (visited.has(item.animeId)) return;
    const component = new Set([item.animeId]);
    component.forEach((id) => {
      visited.add(id);
      neighbours.get(id)?.forEach((next) => component.add(next));
    });
    const members = [...component].flatMap((id) => {
      const local = byId.get(id);
      return local ? [local] : [];
    });
    if (members.length === 1) {
      if (matches(item.title)) {
        entries.push({
          value: { kind: 'anime', anime: item },
          title: item.title,
          date: getDownloadedAt(item),
        });
      }
      return;
    }

    const yearOf = (local: OfflineAnime) =>
      toYearFraction(titles.get(local.animeId)?.releaseDate ?? null) ??
      (local.year || Infinity);
    members.sort(
      (a, b) =>
        yearOf(a) - yearOf(b) ||
        a.title.localeCompare(b.title, 'ru', { numeric: true }),
    );
    const [first] = members;
    const graph: FranchiseGraph = {
      titles: new Map([...titles].filter(([id]) => component.has(id))),
      edges: edges.filter(
        ({ from, to }) => component.has(from) && component.has(to),
      ),
    };
    const root = franchiseRoot(graph, findMainLine(graph, first.animeId));
    const title = [...graph.titles.values()].find(
      (node) => node.name === root && byId.has(node.slugUrl),
    );
    const name =
      (title && byId.get(title.slugUrl)?.title) || root || first.title;
    const visible = matches(name)
      ? members
      : members.filter((local) => matches(local.title));
    if (!visible.length) return;

    entries.push({
      value: {
        kind: 'franchise',
        id: [...component].sort()[0],
        title: name,
        anime: members,
        visible,
      },
      title: name,
      date: Math.max(...members.map(getDownloadedAt)),
    });
  });

  return sortLibraryEntries(entries, sort, ({ date }) => date).map(
    ({ value }) => value,
  );
}
