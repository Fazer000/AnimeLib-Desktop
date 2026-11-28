/** Проверяет раскрытие франшизы, поиск и запуск скачанного сезона. */
import '@testing-library/jest-dom';
import { ThemeProvider } from '@mui/material';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { OfflineAnime } from '../constants';
import LibraryFranchiseGroup from '../renderer/components/offline/LibraryFranchiseGroup';
import OfflineLibraryTab from '../renderer/components/offline/OfflineLibraryTab';
import useLibraryFranchises from '../renderer/hooks/useLibraryFranchises';
import { createAppTheme } from '../renderer/theme/appTheme';

jest.mock('../renderer/hooks/useLibraryFranchises');

const first: OfflineAnime = {
  animeId: 'steins-gate',
  title: 'Врата Штейна',
  coverUrl: '',
  coverFileName: '',
  updatedAt: '',
  year: 2011,
  episodes: [],
};
const second = {
  ...first,
  animeId: 'steins-gate-0',
  title: 'Врата Штейна 0',
  year: 2018,
};
const single = {
  ...first,
  animeId: 'link-click',
  title: 'Агент времени',
  year: 2021,
};

it('показывает группу свёрнутой и открывает найденный сезон после ручного раскрытия', () => {
  jest.mocked(useLibraryFranchises).mockReturnValue([
    {
      aliases: {},
      titles: [],
      edges: [
        {
          from: first.animeId,
          to: second.animeId,
          label: 'Продолжение',
          sequel: true,
        },
      ],
    },
  ]);
  const onPlay = jest.fn();
  const view = render(
    <ThemeProvider theme={createAppTheme('dark')}>
      <OfflineLibraryTab anime={[second, single, first]} onPlay={onPlay} />
    </ThemeProvider>,
  );

  const header = screen.getByRole('button', {
    name: /Врата Штейна.*2 элемента/,
  });
  const list = document.getElementById(header.getAttribute('aria-controls')!)!;
  expect(header).toHaveAttribute('aria-expanded', 'false');
  expect(
    within(list)
      .getAllByText(/Врата Штейна/)
      .map((node) => node.textContent),
  ).toEqual([first.title, second.title]);
  expect(within(list).queryByText(single.title)).toBeNull();
  const search = screen.getByPlaceholderText('Поиск по названию');

  fireEvent.change(search, { target: { value: second.title } });
  expect(header).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(header);
  expect(header).toHaveAttribute('aria-expanded', 'true');
  expect(within(list).queryByText(first.title)).toBeNull();
  fireEvent.click(within(list).getByRole('button', { name: 'Смотреть' }));
  expect(onPlay).toHaveBeenCalledWith(second.animeId, undefined);

  fireEvent.change(search, { target: { value: '' } });
  fireEvent.click(header);
  expect(header).toHaveAttribute('aria-expanded', 'false');
  view.rerender(
    <ThemeProvider theme={createAppTheme('dark')}>
      <OfflineLibraryTab anime={[second, single]} onPlay={onPlay} />
    </ThemeProvider>,
  );
  expect(header).not.toBeInTheDocument();
  expect(screen.getByText(second.title)).toBeInTheDocument();
});

it('удаляет все элементы франшизы после подтверждения, даже если поиск показывает один', async () => {
  jest.mocked(useLibraryFranchises).mockReturnValue([
    {
      aliases: {},
      titles: [],
      edges: [
        {
          from: first.animeId,
          to: second.animeId,
          label: 'Продолжение',
          sequel: true,
        },
      ],
    },
  ]);
  const offlineRemoveAnime = jest.fn().mockResolvedValue(true);
  const electron = Object.getOwnPropertyDescriptor(window, 'electron');
  Object.defineProperty(window, 'electron', {
    configurable: true,
    value: { electronAPI: { offlineRemoveAnime } },
  });
  try {
    render(
      <ThemeProvider theme={createAppTheme('dark')}>
        <OfflineLibraryTab anime={[second, single, first]} />
      </ThemeProvider>,
    );
    fireEvent.change(screen.getByPlaceholderText('Поиск по названию'), {
      target: { value: second.title },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Удалить всю франшизу' }),
    );
    const confirmation = screen.getByRole('dialog', {
      name: 'Подтверждение удаления',
    });
    expect(
      within(confirmation).getByText(/Удалить всю франшизу «Врата Штейна»/),
    ).toBeInTheDocument();
    expect(offlineRemoveAnime).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(
        within(confirmation).getByRole('button', { name: 'Удалить' }),
      );
    });
    expect(offlineRemoveAnime.mock.calls).toEqual([
      [first.animeId],
      [second.animeId],
    ]);
  } finally {
    if (electron) Object.defineProperty(window, 'electron', electron);
    else Reflect.deleteProperty(window, 'electron');
  }
});

it.each([
  [1, 1],
  [3, 3],
  [7, 5],
])(
  'показывает %i доступных обложек с ограничением до %i',
  (available, expected) => {
    const anime = [
      first,
      ...Array.from({ length: available }, (_, index) => ({
        ...second,
        animeId: `season-${index}`,
        coverFileName: `cover-${index}.jpg`,
      })),
    ];
    render(
      <ThemeProvider theme={createAppTheme('dark')}>
        <LibraryFranchiseGroup
          onRemove={jest.fn()}
          group={{
            kind: 'franchise',
            id: first.animeId,
            title: first.title,
            anime,
            visible: anime,
          }}
        >
          <span />
        </LibraryFranchiseGroup>
      </ThemeProvider>,
    );
    expect(
      screen
        .getByRole('button', { name: /Врата Штейна/ })
        .querySelectorAll('img'),
    ).toHaveLength(expected);
  },
);

it.each([true, false])(
  'показывает подсказку, только если название обрезано: %s',
  async (clipped) => {
    jest.useFakeTimers();
    const createRange = document.createRange.bind(document);
    const range = jest
      .spyOn(document, 'createRange')
      .mockImplementation(() =>
        Object.assign(createRange(), { getClientRects: () => [] }),
      );
    try {
      const title =
        'Длинное название франшизы, которое может не поместиться в строку';
      const anime = [first, second];
      render(
        <ThemeProvider theme={createAppTheme('dark')}>
          <LibraryFranchiseGroup
            onRemove={jest.fn()}
            group={{
              kind: 'franchise',
              id: first.animeId,
              title,
              anime,
              visible: anime,
            }}
          >
            <span />
          </LibraryFranchiseGroup>
        </ThemeProvider>,
      );
      const label = screen.getByText(title);
      Object.defineProperties(label, {
        clientWidth: { value: 240 },
        scrollWidth: { value: clipped ? 360 : 240 },
      });
      fireEvent.mouseOver(label);
      await act(async () => {
        jest.advanceTimersByTime(450);
      });
      expect(screen.queryByRole('tooltip')?.textContent).toBe(
        clipped ? title : undefined,
      );
    } finally {
      range.mockRestore();
      jest.useRealTimers();
    }
  },
);
