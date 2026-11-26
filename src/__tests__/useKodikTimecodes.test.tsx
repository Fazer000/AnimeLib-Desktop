import { act, renderHook, waitFor } from '@testing-library/react';
import type TimeCode from '../shared/timecode';
import useKodikTimecodes from '../renderer/components/player/hooks/useKodikTimecodes';

it('сразу возвращает управление и игнорирует запоздалый ответ прежнего источника', async () => {
  const opening: TimeCode = { type: 'opening', from: 58, to: 149 };
  let finishPrevious: (value: TimeCode[]) => void = () => {};
  const previous = new Promise<TimeCode[]>((resolve) => {
    finishPrevious = resolve;
  });
  const getKodikTimecodes = jest
    .fn()
    .mockReturnValueOnce(previous)
    .mockResolvedValueOnce([opening]);
  const original = window.electron;
  Object.defineProperty(window, 'electron', {
    configurable: true,
    writable: true,
    value: { electronAPI: { getKodikTimecodes } },
  });
  try {
    const { result, rerender } = renderHook<
      TimeCode[] | undefined,
      { src?: string }
    >(({ src }: { src?: string }) => useKodikTimecodes(src), {
      initialProps: { src: 'previous' },
    });
    expect(result.current).toBeUndefined();
    rerender({ src: 'current' });
    await waitFor(() => expect(result.current).toEqual([opening]));
    await act(async () =>
      finishPrevious([{ type: 'ending', from: 900, to: 1000 }]),
    );
    expect(result.current).toEqual([opening]);
    rerender({});
    expect(result.current).toBeUndefined();
    expect(getKodikTimecodes).toHaveBeenCalledTimes(2);
  } finally {
    window.electron = original;
  }
});
