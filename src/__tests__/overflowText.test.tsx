import { act, fireEvent, render, screen } from '@testing-library/react';
import OverflowText from '../renderer/components/OverflowText';

const title = 'Длинное название тайтла';

describe('Подсказка обрезанного текста', () => {
  const textRects = jest.fn();
  const originalRect = Object.getOwnPropertyDescriptor(window, 'DOMRect');

  beforeEach(() => {
    jest.useFakeTimers();
    textRects.mockReturnValue([]);
    const createRange = document.createRange.bind(document);
    jest
      .spyOn(document, 'createRange')
      .mockImplementation(() =>
        Object.assign(createRange(), { getClientRects: textRects }),
      );
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalRect) Object.defineProperty(window, 'DOMRect', originalRect);
    else Reflect.deleteProperty(window, 'DOMRect');
    jest.useRealTimers();
  });

  it('центрирует подсказку по видимым строкам заголовка', () => {
    Object.defineProperty(window, 'DOMRect', {
      configurable: true,
      value: jest.fn((x: number, y: number, width: number, height: number) => ({
        x,
        y,
        width,
        height,
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
      })),
    });
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1024);
    jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(768);
    render(<OverflowText tooltipPlacement="bottom">{title}</OverflowText>);
    const label = screen.getByText(title);
    jest
      .spyOn(label, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, 100, 400, 48));
    Object.defineProperties(label, {
      clientWidth: { value: 400 },
      clientHeight: { value: 48 },
      scrollWidth: { value: 400 },
      scrollHeight: { value: 72 },
    });
    textRects.mockReturnValue([
      new DOMRect(100, 100, 200, 24),
      new DOMRect(100, 124, 160, 24),
      new DOMRect(100, 146, 400, 24),
    ]);

    fireEvent.mouseOver(label);
    act(() => jest.advanceTimersByTime(450));

    expect(screen.getByRole('tooltip').style.transform).toMatch(/\(200px,/);
  });

  it.each([
    { width: 321, height: 40, clipped: true },
    { width: 300, height: 60, clipped: true },
    { width: 300, height: 40, clipped: false },
    { width: 301, height: 41, clipped: false },
  ])(
    'учитывает размеры текста $width × $height',
    ({ width, height, clipped }) => {
      render(<OverflowText>{title}</OverflowText>);
      const label = screen.getByText(title);
      Object.defineProperties(label, {
        clientWidth: { value: 300 },
        clientHeight: { value: 40 },
        scrollWidth: { value: width },
        scrollHeight: { value: height },
      });

      fireEvent.mouseOver(label);
      act(() => jest.advanceTimersByTime(450));

      const tooltip = screen.queryByRole('tooltip');
      expect(tooltip?.textContent).toBe(clipped ? title : undefined);
      const placement = tooltip?.getAttribute('data-popper-placement');
      expect(/^(top|bottom)$/.test(placement ?? '')).toBe(clipped);
    },
  );

  it.each([
    { scrollHeight: 51, expected: undefined },
    { scrollHeight: 72, expected: title },
  ])(
    'отличает обрезанную строку от метрик шрифта при высоте $scrollHeight px',
    ({ scrollHeight, expected }) => {
      render(
        <OverflowText style={{ lineHeight: '24px' }}>{title}</OverflowText>,
      );
      const label = screen.getByText(title);
      Object.defineProperties(label, {
        clientWidth: { value: 300 },
        clientHeight: { value: 48 },
        scrollWidth: { value: 300 },
        scrollHeight: { value: scrollHeight },
      });

      const readStyle = window.getComputedStyle.bind(window);
      const styles = readStyle(label);
      Object.defineProperty(styles, 'webkitLineClamp', { value: '2' });
      const computedStyle = jest
        .spyOn(window, 'getComputedStyle')
        .mockImplementation((element) =>
          element === label ? styles : readStyle(element),
        );

      try {
        fireEvent.mouseOver(label);
        act(() => jest.advanceTimersByTime(450));

        expect(screen.queryByRole('tooltip')?.textContent).toBe(expected);
      } finally {
        computedStyle.mockRestore();
      }
    },
  );
});
