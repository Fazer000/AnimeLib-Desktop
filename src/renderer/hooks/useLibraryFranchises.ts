/** Связи франшиз для открытой библиотеки. */
import { useEffect, useState } from 'react';
import type { OfflineAnime } from '../../constants';
import {
  readLibraryFranchiseGraphs,
  refreshLibraryFranchises,
} from '../services/offline/libraryFranchiseStore';

/** Показывает сохранённые связи и обновляет их при наличии сети. */
export default function useLibraryFranchises(anime: OfflineAnime[]) {
  const slugs = anime
    .map(({ animeId }) => animeId)
    .sort()
    .join('\n');
  const [graphs, setGraphs] = useState(readLibraryFranchiseGraphs);

  useEffect(() => {
    if (!slugs) return undefined;
    const controller = new AbortController();
    const refresh = () => {
      refreshLibraryFranchises(slugs.split('\n'), controller.signal, setGraphs);
    };
    refresh();
    window.addEventListener('online', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('online', refresh);
    };
  }, [slugs]);

  return graphs;
}
