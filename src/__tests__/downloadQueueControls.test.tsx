/** Проверяет управление порядком через кнопки и перетаскивание. */
import '@testing-library/jest-dom';
import { ThemeProvider } from '@mui/material';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { DownloadTask } from '../constants';
import DownloadsList from '../renderer/components/offline/DownloadsList';
import { offlineStore } from '../renderer/services/offline';
import { createAppTheme } from '../renderer/theme/appTheme';

/** Создаёт строку очереди без запуска загрузки. */
function task(id: number, status: DownloadTask['status']): DownloadTask {
  return {
    id: String(id),
    animeId: 'test',
    animeTitle: 'Тайтл',
    episodeId: id,
    episodeNumber: String(id),
    quality: '1080p',
    teamName: 'Студия',
    status,
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    error: '',
  };
}

/** Открывает очередь с задачами разных состояний. */
function renderQueue() {
  render(
    <ThemeProvider theme={createAppTheme('dark')}>
      <DownloadsList
        tasks={[
          task(1, 'downloading'),
          task(2, 'paused'),
          task(3, 'queued'),
          task(4, 'queued'),
          task(5, 'queued'),
          task(6, 'completed'),
        ]}
      />
    </ThemeProvider>,
  );
}

/** Возвращает строку нужной серии. */
function getRow(episode: number): HTMLElement {
  return screen
    .getByText(`Тайтл · ${episode} серия · 1080p · Студия`)
    .closest<HTMLElement>('[data-download-row]')!;
}

describe('Управление порядком загрузок', () => {
  beforeEach(() =>
    jest.spyOn(offlineStore, 'moveQueued').mockResolvedValue(undefined),
  );
  afterEach(() => jest.restoreAllMocks());

  it('показывает стрелки только ожидающим загрузкам и учитывает границы очереди', () => {
    renderQueue();
    expect(
      screen.queryByRole('button', { name: /Поднять серию [126]/ }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Поднять серию 3 в очереди' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Опустить серию 5 в очереди' }),
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Поднять серию 4 в очереди' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Опустить серию 4 в очереди' }),
    );
    expect(offlineStore.moveQueued).toHaveBeenNthCalledWith(1, {
      taskId: '4',
      targetId: '3',
      placement: 'before',
    });
    expect(offlineStore.moveQueued).toHaveBeenNthCalledWith(2, {
      taskId: '4',
      targetId: '5',
      placement: 'after',
    });
  });

  it.each([
    { clientY: 110, placement: 'before' },
    { clientY: 130, placement: 'after' },
  ])(
    'вставляет с указанной стороны только рядом с ожидающей строкой ($placement)',
    async ({ clientY, placement }) => {
      renderQueue();
      const grip = getRow(5).querySelector('[draggable="true"]')!;
      const position = within(getRow(5)).getByText('5');
      expect(grip.nextElementSibling).toBe(position);
      const target = getRow(3);
      expect(getRow(1).querySelector('[draggable="true"]')).toBeNull();
      jest.spyOn(target, 'getBoundingClientRect').mockReturnValue({
        top: 100,
        height: 40,
      } as DOMRect);
      jest.spyOn(grip, 'getBoundingClientRect').mockReturnValue({
        left: 400,
        top: 180,
        width: 28,
        height: 28,
      } as DOMRect);
      const setDragImage = jest.fn<void, [HTMLElement, number, number]>();
      const dataTransfer = { setData: jest.fn(), setDragImage };
      const start = new MouseEvent('dragstart', {
        bubbles: true,
        clientX: 414,
        clientY: 189,
      });
      Object.defineProperty(start, 'dataTransfer', { value: dataTransfer });
      fireEvent(grip, start);
      const [preview, x, y] = setDragImage.mock.calls[0];
      expect(preview).toHaveTextContent('Тайтл · 5 серия · 1080p · Студия');
      expect(preview.style.width).toBe('240px');
      expect([x, y]).toEqual([14, 9]);
      fireEvent.drop(getRow(1), { dataTransfer });
      expect(offlineStore.moveQueued).not.toHaveBeenCalled();
      const drop = new MouseEvent('drop', {
        bubbles: true,
        cancelable: true,
        clientY,
      });
      fireEvent(target, drop);
      expect(offlineStore.moveQueued).toHaveBeenCalledWith({
        taskId: '5',
        targetId: '3',
        placement,
      });
      expect(drop.defaultPrevented).toBe(true);
      await waitFor(() => expect(preview).not.toBeInTheDocument());
    },
  );
});
