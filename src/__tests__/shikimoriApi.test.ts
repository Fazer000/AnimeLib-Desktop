import axios, { AxiosError } from 'axios';
import { shikimoriApi } from '../renderer/api/shikimoriApi';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return {
    ...actual,
    create: jest.fn(() => ({ get: jest.fn() })),
  };
});

const get = jest.mocked(axios.create).mock.results[0].value.get as jest.Mock;
const mirror = { baseURL: 'https://shikimori.io/api' };

beforeEach(() => get.mockReset());

it('использует .co, пока он отвечает', async () => {
  const graph = { current_id: 5114, nodes: [], links: [] };
  get.mockResolvedValueOnce({ data: graph });

  await expect(shikimoriApi.getFranchise(5114)).resolves.toEqual(graph);
  expect(axios.create).toHaveBeenCalledWith(
    expect.objectContaining({ baseURL: 'https://shikimori.co/api' }),
  );
  expect(get.mock.calls).toEqual([['/animes/5114/franchise']]);
});

it('запрашивает хронологию на зеркале после таймаута', async () => {
  const graph = { current_id: 5114, nodes: [], links: [] };
  get
    .mockRejectedValueOnce(new AxiosError('timeout', 'ECONNABORTED'))
    .mockResolvedValueOnce({ data: graph });

  await expect(shikimoriApi.getFranchise(5114)).resolves.toEqual(graph);
  expect(get.mock.calls).toEqual([
    ['/animes/5114/franchise'],
    ['/animes/5114/franchise', mirror],
  ]);
});

it('запрашивает рейтинг на зеркале, если основной API недоступен', async () => {
  get
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 503 } })
    .mockResolvedValueOnce({
      data: { score: '9.11', rates_scores_stats: [{ value: 42 }] },
    });

  await expect(shikimoriApi.getRating(5114)).resolves.toEqual({
    score: 9.11,
    votes: 42,
  });
  expect(get.mock.calls).toEqual([['/animes/5114'], ['/animes/5114', mirror]]);
});

it('проверяет .io, если тайтл отсутствует на .co', async () => {
  const graph = { current_id: 63509, nodes: [], links: [] };
  get
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } })
    .mockResolvedValueOnce({ data: graph });

  await expect(shikimoriApi.getFranchise(63509)).resolves.toEqual(graph);
  expect(get).toHaveBeenLastCalledWith('/animes/63509/franchise', mirror);
});

it('соблюдает ограничение частоты запросов', async () => {
  const responseError = { isAxiosError: true, response: { status: 429 } };
  get.mockRejectedValueOnce(responseError);

  await expect(shikimoriApi.getRating(5114)).rejects.toBe(responseError);
  expect(get).toHaveBeenCalledTimes(1);
});

it('передаёт ошибку зеркала вызывающему коду', async () => {
  const mirrorError = { isAxiosError: true, response: { status: 404 } };
  get
    .mockRejectedValueOnce(new AxiosError('timeout', 'ECONNABORTED'))
    .mockRejectedValueOnce(mirrorError);

  await expect(shikimoriApi.getFranchise(63509)).rejects.toBe(mirrorError);
  expect(get).toHaveBeenCalledTimes(2);
});
