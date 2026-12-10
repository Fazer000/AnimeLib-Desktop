import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import SpeedPage from '../renderer/components/player/settings/SpeedPage';
import SkipPage from '../renderer/components/player/settings/SkipPage';
import SubtitlesPage from '../renderer/components/player/settings/SubtitlesPage';
import { SkipManager } from '../renderer/services/player/SkipManager';
import { createAppTheme } from '../renderer/theme/appTheme';

const theme = createAppTheme('dark');
const onBack = jest.fn();

describe('Колесо над шкалами настроек плеера', () => {
  afterEach(() => localStorage.removeItem('videoSkipTime'));

  it('меняет скорость на соседнее деление и останавливает прокрутку', () => {
    const onSelect = jest.fn();
    const onWheel = jest.fn();
    render(
      <ThemeProvider theme={theme}>
        <div onWheel={onWheel}>
          <SpeedPage playbackRate={1.5} onSelect={onSelect} onBack={onBack} />
        </div>
      </ThemeProvider>,
    );

    const slider = screen.getByRole('slider', { name: 'Текущая' });
    expect(fireEvent.wheel(slider, { deltaY: -120, cancelable: true })).toBe(
      false,
    );
    expect(onSelect).toHaveBeenLastCalledWith(2);
    fireEvent.wheel(slider, { deltaY: 120 });
    expect(onSelect).toHaveBeenLastCalledWith(1.25);
    expect(onWheel).not.toHaveBeenCalled();

    fireEvent.wheel(screen.getByText('Текущая'), { deltaY: 120 });
    expect(onWheel).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('уменьшает шаг перемотки на пять секунд и останавливается на нуле', () => {
    const skipManager = new SkipManager();
    const onSkipTimeChange = jest.fn();
    skipManager.setSkipTime(5);
    const renderPage = () => (
      <ThemeProvider theme={theme}>
        <SkipPage
          skipManager={skipManager}
          onSkipTimeChange={onSkipTimeChange}
          onBack={onBack}
        />
      </ThemeProvider>
    );
    const { rerender } = render(renderPage());
    const slider = screen.getByRole('slider', { name: 'Шаг' });
    fireEvent.wheel(slider, { deltaY: 120 });
    expect(onSkipTimeChange).toHaveBeenCalledWith(0);
    rerender(renderPage());
    fireEvent.wheel(slider, { deltaY: 120 });
    expect(onSkipTimeChange).toHaveBeenCalledTimes(1);
  });

  it('меняет размер и смещение субтитров независимо', () => {
    const onSettingsChange = jest.fn();
    render(
      <ThemeProvider theme={theme}>
        <SubtitlesPage
          tracks={[]}
          settings={{
            fontScale: 1,
            offsetY: 20,
            outline: 'outline',
            trackName: null,
          }}
          onSettingsChange={onSettingsChange}
          onBack={onBack}
        />
      </ThemeProvider>,
    );

    fireEvent.wheel(screen.getByRole('slider', { name: 'Размер' }), {
      deltaY: -120,
    });
    fireEvent.wheel(screen.getByRole('slider', { name: 'Смещение вверх' }), {
      deltaY: 120,
    });
    expect(onSettingsChange.mock.calls).toEqual([
      [{ fontScale: 1.25 }],
      [{ offsetY: 0 }],
    ]);
  });
});
