import { act, renderHook } from '@testing-library/react';
import { animeApi, Player } from '../renderer/api/animeApi';
import { useEpisodePlayers } from '../renderer/pages/player/useEpisodePlayers';
import { PlayerSelectionManager } from '../renderer/services/player';

const source = (id: number, player: string) =>
  ({
    id,
    player,
    src: player === 'Kodik' ? `/seria/${id}` : undefined,
    team: { name: String(id) },
  }) as Player;

afterEach(() => jest.restoreAllMocks());

it.each(['Animelib', 'Kodik'])(
  'отменяет прежний источник до запуска варианта %s',
  async (provider) => {
    let finishPrevious: (
      value: Awaited<ReturnType<typeof animeApi.getKodikVideoLinks>>,
    ) => void = () => {};
    const previous = new Promise<
      Awaited<ReturnType<typeof animeApi.getKodikVideoLinks>>
    >((resolve) => {
      finishPrevious = resolve;
    });
    const links = { success: true, data: {} };
    jest
      .spyOn(animeApi, 'getKodikVideoLinks')
      .mockReturnValueOnce(previous)
      .mockResolvedValue(links);
    const cancelSourceLoad = jest.fn().mockResolvedValue(undefined);
    const loadPlayer = jest.fn();
    const manager = new PlayerSelectionManager();
    jest.spyOn(manager, 'savePreference').mockImplementation(() => {});
    const { result } = renderHook(() =>
      useEpisodePlayers({
        animeId: 'test',
        offlineMode: false,
        episode: null,
        ready: false,
        videoPlayerRef: {
          current: {
            cancelSourceLoad,
            loadPlayer,
            clearPlayer: jest.fn(),
            destroyPlayer: jest.fn(),
            seekTo: jest.fn(),
            videoRef: { current: null },
          },
        },
        playerSelectionManager: manager,
        consumeAutoplayFlag: () => false,
        onEpisodeApplied: () => {},
      }),
    );

    const first = source(1, 'Kodik');
    const next = source(2, provider);
    act(() => {
      result.current.selectPlayer(first);
    });
    expect(cancelSourceLoad).toHaveBeenCalledTimes(1);
    await act(async () => result.current.selectPlayer(next));
    expect(cancelSourceLoad).toHaveBeenCalledTimes(2);
    expect(cancelSourceLoad.mock.invocationCallOrder[1]).toBeLessThan(
      loadPlayer.mock.invocationCallOrder[0],
    );
    expect(loadPlayer).toHaveBeenCalledWith(
      next,
      provider === 'Kodik' ? links : null,
      false,
    );

    await act(async () => finishPrevious(links));
    expect(loadPlayer).toHaveBeenCalledTimes(1);
    expect(result.current.loading).toBe(false);
  },
);
