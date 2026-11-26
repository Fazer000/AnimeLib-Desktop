import { useMemo, useState } from 'react';
import { Tooltip, Typography } from '@mui/material';
import type { TypographyProps } from '@mui/material';

interface OverflowTextProps extends Omit<TypographyProps, 'children'> {
  children: string;
  tooltipPlacement?: 'top' | 'bottom';
  tooltipEnabled?: boolean;
}

/** Отличает скрытые строки от выступающих за строку частей букв. */
function isTextClipped(element: HTMLElement): boolean {
  if (element.scrollWidth > element.clientWidth + 1) return true;

  const overflow = element.scrollHeight - element.clientHeight;
  if (overflow <= 1) return false;

  const { lineHeight, webkitLineClamp } = getComputedStyle(element);
  const lineHeightPx = parseFloat(lineHeight);
  return Number(webkitLineClamp) > 0 && Number.isFinite(lineHeightPx)
    ? overflow > lineHeightPx / 2
    : true;
}

/** Измеряет ширину видимых строк, сохраняя высоту блока заголовка. */
function getVisibleTextRect(element: HTMLElement): DOMRect {
  const bounds = element.getBoundingClientRect();
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);

  let left = bounds.right;
  let right = bounds.left;
  Array.from(range.getClientRects()).forEach((rect) => {
    const center = (rect.top + rect.bottom) / 2;
    if (center < bounds.top || center >= bounds.bottom) return;
    left = Math.min(left, Math.max(bounds.left, rect.left));
    right = Math.max(right, Math.min(bounds.right, rect.right));
  });

  return left < right
    ? new DOMRect(left, bounds.top, right - left, bounds.height)
    : bounds;
}

/** Показывает полный текст, если он обрезан по ширине или высоте. */
function OverflowText({
  children,
  tooltipPlacement = 'top',
  tooltipEnabled = true,
  onMouseOver,
  onFocus,
  ...typographyProps
}: OverflowTextProps) {
  const [clippedElement, setClippedElement] = useState<HTMLElement | null>(
    null,
  );
  const anchor = useMemo(
    () =>
      clippedElement && {
        contextElement: clippedElement,
        getBoundingClientRect: () => getVisibleTextRect(clippedElement),
      },
    [clippedElement],
  );

  return (
    <Tooltip
      title={tooltipEnabled && clippedElement ? children : ''}
      placement={tooltipPlacement}
      arrow
      disableInteractive
      slotProps={{
        popper: {
          anchorEl: anchor,
          container: () => document.fullscreenElement ?? document.body,
        },
        tooltip: { sx: { overflowWrap: 'anywhere' } },
      }}
    >
      <Typography
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...typographyProps}
        onMouseOver={(event) => {
          const element = event.currentTarget;
          setClippedElement(isTextClipped(element) ? element : null);
          onMouseOver?.(event);
        }}
        onFocus={(event) => {
          const element = event.currentTarget;
          setClippedElement(isTextClipped(element) ? element : null);
          onFocus?.(event);
        }}
      >
        {children}
      </Typography>
    </Tooltip>
  );
}

OverflowText.defaultProps = {
  tooltipPlacement: 'top',
  tooltipEnabled: true,
};

export default OverflowText;
