/** Список скачанных тайтлов и серий. */
import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { Library, Search, SearchX, X } from '../icons';
import {
  DIALOG_TITLE_RIGHT_INSET,
  OFFLINE_FONT,
  OFFLINE_ICON,
  OFFLINE_LIBRARY_SORT_DEFAULT,
  OFFLINE_LIBRARY_SORT_STORAGE_KEY,
  OfflineAnime,
} from '../../../constants';
import { usePersistedChoice } from '../../hooks/usePersistedChoice';
import { isLibrarySort } from '../../utils/librarySort';
import { buildLibraryEntries } from '../../utils/libraryFranchises';
import useLibraryFranchises from '../../hooks/useLibraryFranchises';
import LibrarySortField from './LibrarySortField';
import { offlineStore } from '../../services/offline';
import LibraryAnimeRow, { PendingRemoval } from './LibraryAnimeRow';
import LibraryFranchiseGroup from './LibraryFranchiseGroup';
import DialogCloseButton from '../DialogCloseButton';
import EmptyState from '../EmptyState';

interface OfflineLibraryTabProps {
  anime: OfflineAnime[];
  // eslint-disable-next-line react/require-default-props
  onPlay?: (animeId: string, episodeId?: number) => void;
}

const SEARCH_MIN_ITEMS = 2;

/**
 * Библиотека скачанного с поиском, запуском просмотра и удалением серий
 */
function OfflineLibraryTab({ anime, onPlay }: OfflineLibraryTabProps) {
  const { customColors } = useTheme().palette;
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  const shownRef = useRef<PendingRemoval | null>(null);
  const removalTriggerRef = useRef<HTMLButtonElement | null>(null);
  const removalDialogRef = useRef<HTMLDivElement | null>(null);
  const libraryRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState<string>('');
  const [sort, setSort] = usePersistedChoice(
    OFFLINE_LIBRARY_SORT_STORAGE_KEY,
    isLibrarySort,
    OFFLINE_LIBRARY_SORT_DEFAULT,
  );

  if (pending) {
    shownRef.current = pending;
  }

  const shown = pending || shownRef.current;

  const activeFile = offlineStore.getActiveFile();

  /** Освобождает фокус до открытия вложенного окна. */
  const openRemoval = (trigger: HTMLButtonElement, removal: PendingRemoval) => {
    removalTriggerRef.current = trigger;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPending(removal);
  };

  /** Снимает фокус внутри окна перед его скрытием. */
  const closeRemoval = () => {
    const focused = document.activeElement;
    if (
      focused instanceof HTMLElement &&
      removalDialogRef.current?.contains(focused)
    ) {
      focused.blur();
    }
    setPending(null);
  };

  /** Возвращает фокус после снятия aria-hidden с библиотеки. */
  const restoreRemovalFocus = () => {
    const trigger = removalTriggerRef.current;
    removalTriggerRef.current = null;
    (trigger?.isConnected ? trigger : libraryRef.current)?.focus({
      preventScroll: true,
    });
  };

  const graphs = useLibraryFranchises(anime);
  const entries = useMemo(
    () => buildLibraryEntries(anime, graphs, sort, query),
    [anime, graphs, sort, query],
  );

  /** Рисует строку тайтла в общем списке или во франшизе. */
  const renderAnime = (item: OfflineAnime) => (
    <LibraryAnimeRow
      key={item.animeId}
      item={item}
      activeFile={activeFile}
      isExpanded={expandedIds.includes(item.animeId)}
      onToggle={() =>
        setExpandedIds((previous) =>
          previous.includes(item.animeId)
            ? previous.filter((id) => id !== item.animeId)
            : [...previous, item.animeId],
        )
      }
      onPlay={onPlay}
      openRemoval={openRemoval}
    />
  );

  if (anime.length === 0) {
    return (
      <EmptyState
        icon={<Library />}
        text="Библиотека пока пуста. Откройте аниме в плеере и скачайте серии для оффлайн просмотра."
      />
    );
  }

  return (
    <Box
      ref={libraryRef}
      tabIndex={-1}
      sx={{ pt: anime.length >= SEARCH_MIN_ITEMS ? 0 : 2 }}
    >
      {anime.length >= SEARCH_MIN_ITEMS && (
        <Box
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 2,
            mx: -3,
            px: 3,
            pt: 2,
            pb: 2,
            backgroundColor: customColors.dialogColor,
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <TextField
            size="small"
            fullWidth
            value={query}
            placeholder="Поиск по названию"
            onChange={(event) => setQuery(event.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search
                    sx={{
                      fontSize: OFFLINE_ICON.md,
                      color: `rgba(${customColors.onSurfaceRgb}, 0.45)`,
                    }}
                  />
                </InputAdornment>
              ),
              endAdornment: query ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setQuery('')}>
                    <X sx={{ fontSize: OFFLINE_ICON.sm }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
            sx={{
              '& .MuiInputBase-root': {
                fontSize: OFFLINE_FONT.body,
                color: customColors.dialogTextColor,
                backgroundColor: customColors.dialogColor,
              },
              '& .MuiOutlinedInput-root .MuiOutlinedInput-notchedOutline': {
                borderColor: customColors.borderColor,
              },
              '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline':
                {
                  borderColor: customColors.accentSoftColor,
                },
              '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline':
                {
                  borderColor: customColors.accentSoftColor,
                  borderWidth: 1,
                },
            }}
          />
          <LibrarySortField value={sort} onChange={setSort} />
        </Box>
      )}

      {entries.length === 0 && (
        <EmptyState icon={<SearchX />} text="Ничего не найдено" />
      )}

      {entries.map((entry) =>
        entry.kind === 'franchise' ? (
          <LibraryFranchiseGroup
            key={`group:${entry.id}`}
            group={entry}
            onRemove={(event) =>
              openRemoval(event.currentTarget, {
                text: `Удалить всю франшизу «${entry.title}» из библиотеки? Будут удалены все скачанные серии франшизы.`,
                note:
                  activeFile &&
                  entry.anime.some(({ episodes }) =>
                    episodes.some(({ fileName }) => fileName === activeFile),
                  )
                    ? 'Одна из этих серий сейчас воспроизводится. При наличии сети плеер продолжит с онлайн-источника.'
                    : '',
                confirm: () =>
                  offlineStore.removeAnimeGroup(
                    entry.anime.map(({ animeId }) => animeId),
                  ),
              })
            }
          >
            {entry.visible.map(renderAnime)}
          </LibraryFranchiseGroup>
        ) : (
          renderAnime(entry.anime)
        ),
      )}

      <Dialog
        ref={removalDialogRef}
        open={Boolean(pending)}
        onClose={closeRemoval}
        disableRestoreFocus
        aria-labelledby="offline-removal-title"
        slotProps={{
          transition: { onExited: restoreRemovalFocus },
          paper: {
            sx: {
              backgroundColor: customColors.raisedColor,
              backgroundImage: 'none',
              border: `1px solid ${customColors.lineColor}`,
              color: customColors.dialogTextColor,
              position: 'relative',
            },
          },
        }}
      >
        <DialogCloseButton onClose={closeRemoval} />

        <DialogTitle
          id="offline-removal-title"
          sx={{
            fontSize: OFFLINE_FONT.section,
            fontWeight: 600,
            pr: `${DIALOG_TITLE_RIGHT_INSET}px`,
          }}
        >
          Подтверждение удаления
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: OFFLINE_FONT.body }}>
            {shown?.text}
          </Typography>
          {shown?.note && (
            <Typography
              sx={{
                fontSize: OFFLINE_FONT.caption,
                color: `rgba(${customColors.onSurfaceRgb}, 0.5)`,
                mt: 1.25,
              }}
            >
              {shown.note}
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="contained"
            onClick={() => {
              closeRemoval();
              pending?.confirm();
            }}
            sx={{
              textTransform: 'none',
              fontSize: OFFLINE_FONT.button,
              px: 2,
              backgroundColor: customColors.dangerFillColor,
              color: customColors.onAccentColor,
              '&:hover': { backgroundColor: customColors.dangerHoverColor },
            }}
          >
            Удалить
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default OfflineLibraryTab;
