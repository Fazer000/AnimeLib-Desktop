import {
  getCanvasPixelSize,
  getContainRect,
  shouldBypassUpscale,
} from '../renderer/utils/upscaleGeometry';
import FrameTimeMeter from '../renderer/utils/FrameTimeMeter';

describe('getContainRect', () => {
  it('4:3 в 16:9 — поля по бокам', () => {
    expect(getContainRect(1600, 900, 1440, 1080)).toEqual({
      x: 200,
      y: 0,
      width: 1200,
      height: 900,
    });
  });

  it('21:9 в 16:9 — поля сверху и снизу', () => {
    const rect = getContainRect(1600, 900, 2560, 1080);

    expect(rect.x).toBe(0);
    expect(rect.width).toBe(1600);
    expect(rect.height).toBeCloseTo(675);
    expect(rect.y).toBeCloseTo(112.5);
  });

  it('без размеров — пустая область', () => {
    expect(getContainRect(1600, 900, 0, 0)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
  });
});

describe('getCanvasPixelSize', () => {
  it('учитывает масштаб экрана и округляет', () => {
    expect(getCanvasPixelSize({ width: 1200.4, height: 900 }, 1.5)).toEqual({
      width: 1801,
      height: 1350,
    });
  });

  it('не бывает меньше пикселя и не ломается на нулевом масштабе', () => {
    expect(getCanvasPixelSize({ width: 0, height: 0 }, 0)).toEqual({
      width: 1,
      height: 1,
    });
  });
});

describe('shouldBypassUpscale', () => {
  const fullHd = { width: 1920, height: 1080 };
  const windowSize = { width: 1600, height: 900 };

  it('при совпадении разрешений обработка по умолчанию пропускается', () => {
    expect(shouldBypassUpscale(fullHd, fullHd)).toBe(true);
  });

  it('с включённой настройкой обрабатывает видео в разрешении экрана', () => {
    expect(shouldBypassUpscale(fullHd, fullHd, fullHd)).toBe(false);
    expect(shouldBypassUpscale(fullHd, windowSize, fullHd)).toBe(false);
  });

  it('учитывает округление физического размера экрана при дробном масштабе', () => {
    const display = getCanvasPixelSize({ width: 1707, height: 960 }, 1.5);

    expect(
      shouldBypassUpscale({ width: 2560, height: 1440 }, windowSize, display),
    ).toBe(false);
  });

  it('сохраняет ограничение для других разрешений видео', () => {
    expect(
      shouldBypassUpscale({ width: 3840, height: 2160 }, windowSize, fullHd),
    ).toBe(true);
    expect(
      shouldBypassUpscale(
        { width: 1920, height: 800 },
        { width: 1600, height: 667 },
        fullHd,
      ),
    ).toBe(true);
  });

  it('4K на 1440p — обработка не нужна', () => {
    expect(
      shouldBypassUpscale(
        { width: 3840, height: 2160 },
        { width: 2560, height: 1440 },
      ),
    ).toBe(true);
  });

  it('1080p на 1440p — обрабатывается', () => {
    expect(
      shouldBypassUpscale(
        { width: 1920, height: 1080 },
        { width: 2560, height: 1440 },
      ),
    ).toBe(false);
  });

  it('вывод больше исходника хотя бы по одной стороне — обрабатывается', () => {
    expect(
      shouldBypassUpscale(
        { width: 1920, height: 1080 },
        { width: 2231, height: 1000 },
      ),
    ).toBe(false);
  });
});

describe('FrameTimeMeter', () => {
  it('считает скользящее среднее по окну', () => {
    const meter = new FrameTimeMeter(3);

    [2, 4, 6, 8].forEach((ms) => meter.push(ms));

    expect(meter.average()).toBe(6);
  });

  it('доля кадров сверх бюджета', () => {
    const meter = new FrameTimeMeter(4);

    [5, 12, 20, 8].forEach((ms) => meter.push(ms));

    expect(meter.overBudgetShare(10)).toBe(0.5);
  });

  it('без замеров — нули, сброс очищает окно', () => {
    const meter = new FrameTimeMeter(4);

    expect(meter.average()).toBe(0);
    meter.push(10);
    meter.reset();
    expect(meter.overBudgetShare(5)).toBe(0);
  });
});
