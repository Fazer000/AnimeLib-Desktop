/** Перетаскивание ожидающих загрузок. */
import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import type { MoveDownloadPayload } from '../../shared/ipc';

type DropTarget = Pick<MoveDownloadPayload, 'targetId' | 'placement'>;

/** Выбирает сторону вставки по середине строки. */
function getPlacement(event: DragEvent<HTMLElement>): DropTarget['placement'] {
  const { top, height } = event.currentTarget.getBoundingClientRect();
  return event.clientY < top + height / 2 ? 'before' : 'after';
}

/** Создаёт компактное превью с точкой захвата внутри ручки. */
function setDragPreview(event: DragEvent<HTMLElement>, label: string): void {
  const grip = event.currentTarget;
  const row = grip.closest('[data-download-row]');
  if (!row) return;

  const preview = grip.ownerDocument.createElement('div');
  const gripStyle = getComputedStyle(grip);
  preview.textContent = label;
  preview.setAttribute('aria-hidden', 'true');
  Object.assign(preview.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    zIndex: '-1',
    pointerEvents: 'none',
    boxSizing: 'border-box',
    width: '240px',
    height: '28px',
    padding: '0 10px',
    borderRadius: '6px',
    backgroundColor: getComputedStyle(row).backgroundColor,
    color: gripStyle.color,
    fontFamily: gripStyle.fontFamily,
    fontSize: gripStyle.fontSize,
    lineHeight: '28px',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
  });
  grip.ownerDocument.body.append(preview);

  const { left, top, width, height } = grip.getBoundingClientRect();
  const x = Math.round(Math.max(0, Math.min(event.clientX - left, width)));
  const y = Math.round(Math.max(0, Math.min(event.clientY - top, height)));
  try {
    event.dataTransfer.setDragImage(preview, x, y);
  } finally {
    requestAnimationFrame(() => preview.remove());
  }
}

/** Отмечает место вставки и передаёт перемещение в очередь. */
export default function useDownloadQueueDrag(
  waitingIds: string[],
  onMove: (move: MoveDownloadPayload) => void,
) {
  const source = useRef<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const dragging = draggedId !== null && waitingIds.includes(draggedId);

  /** Начинает перетаскивание с ручки строки. */
  const start = (event: DragEvent<HTMLElement>, id: string, label: string) => {
    if (!waitingIds.includes(id)) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', '');
    setDragPreview(event, label);
    source.current = id;
    setDraggedId(id);
  };

  /** Убирает состояние завершённого или отменённого жеста. */
  const end = () => {
    source.current = null;
    setDraggedId(null);
    setTarget(null);
  };

  /** Проверяет, что обе строки по-прежнему ожидают загрузки. */
  const canDrop = (id: string) =>
    source.current !== null &&
    source.current !== id &&
    waitingIds.includes(source.current) &&
    waitingIds.includes(id);

  /** Подсвечивает сторону вставки над ожидающей строкой. */
  const over = (event: DragEvent<HTMLElement>, id: string) => {
    if (!canDrop(id)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const placement = getPlacement(event);
    setTarget((previous) =>
      previous?.targetId === id && previous.placement === placement
        ? previous
        : { targetId: id, placement },
    );
  };

  /** Снимает подсветку при выходе за пределы строки. */
  const leave = (event: DragEvent<HTMLElement>, id: string) => {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return;
    setTarget((previous) => (previous?.targetId === id ? null : previous));
  };

  /** Перемещает строку в выбранную позицию. */
  const drop = (event: DragEvent<HTMLElement>, id: string) => {
    const taskId = source.current;
    if (taskId === null || !canDrop(id)) return;
    event.preventDefault();
    end();
    onMove({ taskId, targetId: id, placement: getPlacement(event) });
  };

  return {
    draggedId: dragging ? draggedId : null,
    target: dragging ? target : null,
    start,
    end,
    over,
    leave,
    drop,
  };
}
