import axios from 'axios';
import {
  SHIKIMORI_API_URL,
  SHIKIMORI_MIRROR_API_URL,
  SHIKIMORI_TIMEOUT_MS,
} from '../../constants';
import type { ShikimoriFranchise } from '../utils/shikimoriFranchise';
import { ShikimoriRating, toShikimoriRating } from '../utils/shikimoriRating';

const shikimoriClient = axios.create({
  baseURL: SHIKIMORI_API_URL,
  timeout: SHIKIMORI_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
  responseType: 'json',
  transitional: { silentJSONParsing: false },
});

/** Проверяет зеркало при сбое основного API или отсутствии тайтла. */
async function getFromShikimori<T>(path: string): Promise<T> {
  try {
    const response = await shikimoriClient.get<T>(path);
    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error) || axios.isCancel(error)) throw error;

    const status = error.response?.status;
    if (status && ![403, 404, 408].includes(status) && status < 500)
      throw error;

    const response = await shikimoriClient.get<T>(path, {
      baseURL: SHIKIMORI_MIRROR_API_URL,
    });
    return response.data;
  }
}

export const shikimoriApi = {
  /**
   * Вся франшиза тайтла: тайтлы с датами и связи между ними
   */
  getFranchise: async (shikimoriId: number): Promise<ShikimoriFranchise> => {
    return getFromShikimori<ShikimoriFranchise>(
      `/animes/${shikimoriId}/franchise`,
    );
  },

  /**
   * Оценка тайтла и число проголосовавших; без оценки — null
   */
  getRating: async (shikimoriId: number): Promise<ShikimoriRating | null> => {
    const data = await getFromShikimori<unknown>(`/animes/${shikimoriId}`);
    return toShikimoriRating(data);
  },
};

export default shikimoriApi;
