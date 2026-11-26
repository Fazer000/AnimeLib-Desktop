import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { animeApi, type Episode } from '../renderer/api/animeApi';
import PlayerPage from '../renderer/pages/PlayerPage';
import { createAppTheme } from '../renderer/theme/appTheme';

jest.mock('../renderer/api/animeApi', () => ({
  animeApi: {
    getEpisodes: jest.fn(),
    getRelatedAnime: jest.fn(),
    getAnimeBookmark: jest.fn(),
    getEpisodePlayers: jest.fn(),
  },
}));

jest.mock('../renderer/components/Toolbar', () => {
  function Toolbar({ onRefresh }: { onRefresh: () => void }) {
    return (
      <button type="button" onClick={onRefresh}>
        Обновить страницу
      </button>
    );
  }
  return Toolbar;
});

jest.mock('../renderer/components/player/VideoPlayer', () => {
  const { forwardRef } = jest.requireActual('react');
  return forwardRef(function VideoPlayer() {
    return null;
  });
});

jest.mock('../renderer/components/player/PlayerEntrySplash', () => () => null);

jest.mock('../renderer/components/player/EpisodeSlider', () => {
  function EpisodeSlider({
    episodes,
    onEpisodeSelect,
  }: {
    episodes: Episode[];
    onEpisodeSelect: (index: number) => void;
  }) {
    return episodes.map((episode, index) => (
      <button
        key={episode.id}
        type="button"
        onClick={() => onEpisodeSelect(index)}
      >
        {episode.name}
      </button>
    ));
  }
  return EpisodeSlider;
});

jest.mock('../renderer/components/player/CommentsSection', () => {
  function CommentsSection({ episodeId }: { episodeId: number }) {
    return <div>Комментарии к серии {episodeId}</div>;
  }
  return CommentsSection;
});

jest.mock(
  '../renderer/components/offline/DownloadManagerDialog',
  () => () => null,
);

it('заново загружает страницу и оставляет выбранную серию', async () => {
  const episodes = [1, 2].map(
    (id) => ({ id, number: String(id), name: `Серия ${id}` }) as Episode,
  );
  const api = jest.mocked(animeApi);
  api.getEpisodes.mockResolvedValue({ data: episodes });
  api.getRelatedAnime.mockResolvedValue({ data: [] });
  api.getAnimeBookmark.mockResolvedValue({ data: null });
  api.getEpisodePlayers.mockImplementation(async (id) => ({
    type: 'episode',
    data: { ...episodes[id - 1], players: [] },
  }));

  render(
    <ThemeProvider theme={createAppTheme('dark')}>
      <PlayerPage animeId="test" playerUrl="" onBack={jest.fn()} />
    </ThemeProvider>,
  );

  await screen.findByText('Комментарии к серии 1');
  fireEvent.click(screen.getByRole('button', { name: 'Серия 2' }));
  const comments = await screen.findByText('Комментарии к серии 2');

  fireEvent.click(screen.getByRole('button', { name: 'Обновить страницу' }));

  await waitFor(() => expect(api.getEpisodePlayers).toHaveBeenCalledTimes(3));
  expect(api.getEpisodes).toHaveBeenCalledTimes(2);
  expect(api.getRelatedAnime).toHaveBeenCalledTimes(2);
  expect(api.getAnimeBookmark).toHaveBeenCalledTimes(2);
  expect(api.getEpisodePlayers).toHaveBeenLastCalledWith(2);
  expect(screen.getByText('Комментарии к серии 2')).not.toBe(comments);
});
