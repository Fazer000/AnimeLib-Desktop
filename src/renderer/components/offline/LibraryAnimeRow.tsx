/** Тайтл из библиотеки и список его скачанных серий. */
import React from 'react';
import {
  Box,
  Button,
  Collapse,
  IconButton,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import {
  OFFLINE_COVER,
  OFFLINE_FONT,
  OFFLINE_ICON,
  OFFLINE_LIBRARY_ACTION_WIDTH,
  OfflineAnime,
  OfflineEpisode,
  formatOfflineQuality,
} from '../../../constants';
import {
  offlineCatalog,
  offlineStore,
  progressStore,
} from '../../services/offline';
import { formatSize, sumSize } from '../../utils/offlineFormat';
import { ChevronDown, Play, Trash2, X } from '../icons';
import OverflowText from '../OverflowText';

export interface PendingRemoval {
  text: string;
  note: string;
  confirm: () => void;
}

interface LibraryAnimeRowProps {
  item: OfflineAnime;
  activeFile: string;
  isExpanded: boolean;
  onToggle: () => void;
  onPlay: ((animeId: string, episodeId?: number) => void) | undefined;
  openRemoval: (trigger: HTMLButtonElement, removal: PendingRemoval) => void;
}

/**
 * Форматирует позицию просмотра
 */
const formatTime = (seconds: number): string => {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;

  return `${minutes}:${String(rest).padStart(2, '0')}`;
};

/**
 * Сортирует скачанные серии по номеру
 */
const sortEpisodes = (episodes: OfflineEpisode[]): OfflineEpisode[] =>
  [...episodes].sort(
    (a, b) => parseFloat(a.episodeNumber) - parseFloat(b.episodeNumber),
  );

/**
 * Считает уникальные скачанные серии
 */
const countEpisodes = (episodes: OfflineEpisode[]): number =>
  new Set(episodes.map((item) => item.episodeId)).size;

/**
 * Собирает подпись серии вида «4 серия · 720p · AniDUB · 200 МБ»
 */
const buildEpisodeLabel = (episode: OfflineEpisode): string =>
  [
    `${episode.episodeNumber} серия`,
    formatOfflineQuality(episode),
    episode.teamName,
    formatSize(episode.fileSize),
  ]
    .filter(Boolean)
    .join(' · ');

/** Даёт открыть тайтл, посмотреть его серии или удалить файлы. */
function LibraryAnimeRow({
  item,
  activeFile,
  isExpanded,
  onToggle,
  onPlay,
  openRemoval,
}: LibraryAnimeRowProps) {
  const { customColors } = useTheme().palette;
  const episodes = sortEpisodes(item.episodes);
  const progress = progressStore.getLatestForAnime(item.animeId);
  const coverUrl = offlineCatalog.getCoverUrl(item);
  const totalSize = sumSize(item.episodes.map((one) => one.fileSize));
  const count = countEpisodes(item.episodes);
  const isPlayingHere =
    Boolean(activeFile) &&
    item.episodes.some((episode) => episode.fileName === activeFile);
  return (
    <Box
      sx={{
        mb: 2,
        pb: 2,
        borderBottom: `1px solid rgba(${customColors.onSurfaceRgb}, 0.06)`,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <Box
          onClick={onToggle}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flex: 1,
            minWidth: 0,
            p: 1,
            borderRadius: 1.5,
            cursor: 'pointer',
            transition: 'background-color 0.15s',
            '&:hover': {
              backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.07)`,
              '& .library-chevron': {
                color: customColors.dialogTextColor,
              },
            },
          }}
        >
          <Box
            sx={{
              width: OFFLINE_COVER.width,
              height: OFFLINE_COVER.height,
              flexShrink: 0,
              borderRadius: 1,
              overflow: 'hidden',
              backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.08)`,
            }}
          >
            {coverUrl && (
              <Box
                component="img"
                src={coverUrl}
                alt=""
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}
          </Box>

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <OverflowText
              sx={{ fontSize: OFFLINE_FONT.title, fontWeight: 600 }}
              noWrap
            >
              {item.title}
            </OverflowText>
            <Typography
              sx={{
                fontSize: OFFLINE_FONT.caption,
                color: `rgba(${customColors.onSurfaceRgb}, 0.5)`,
                mt: 0.25,
              }}
            >
              {[
                `${count} серий`,
                formatSize(totalSize),
                progress
                  ? `остановились на ${progress.itemNumber} серии (${formatTime(progress.seconds)})`
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>

          <ChevronDown
            className="library-chevron"
            sx={{
              fontSize: OFFLINE_ICON.lg,
              flexShrink: 0,
              color: `rgba(${customColors.onSurfaceRgb}, 0.4)`,
              transition: 'transform 0.2s, color 0.15s',
              transform: isExpanded ? 'rotate(180deg)' : 'none',
            }}
          />
        </Box>

        {onPlay && (
          <Button
            size="small"
            variant="contained"
            startIcon={<Play sx={{ fontSize: OFFLINE_ICON.md }} />}
            onClick={() => onPlay(item.animeId, progress?.episodeId)}
            sx={{
              textTransform: 'none',
              fontSize: OFFLINE_FONT.button,
              px: 2,
              py: 0.75,
              flexShrink: 0,
              minWidth: OFFLINE_LIBRARY_ACTION_WIDTH,
              whiteSpace: 'nowrap',
              backgroundColor: customColors.secondaryColor,
              color: customColors.onAccentColor,
              '&:hover': {
                backgroundColor: customColors.accentHoverColor,
              },
            }}
          >
            {progress ? 'Продолжить' : 'Смотреть'}
          </Button>
        )}

        <Tooltip title="Удалить всё скачанное" arrow>
          <IconButton
            sx={{
              flexShrink: 0,
              width: 36,
              height: 36,
              borderRadius: 1.5,
              color: customColors.accentTextColor,
              backgroundColor: customColors.mutedColor,
              transition: 'background-color 0.15s, color 0.15s',
              '&:hover': {
                color: customColors.dangerColor,
                backgroundColor: `rgba(${customColors.dangerRgb}, 0.14)`,
              },
            }}
            onClick={(event) =>
              openRemoval(event.currentTarget, {
                text: `Удалить «${item.title}» целиком?`,
                note: isPlayingHere
                  ? 'Серия из этого аниме сейчас воспроизводится. При наличии сети плеер продолжит с онлайн-источника.'
                  : '',
                confirm: () => offlineStore.removeAnime(item.animeId),
              })
            }
          >
            <Trash2 sx={{ fontSize: OFFLINE_ICON.lg }} />
          </IconButton>
        </Tooltip>
      </Box>

      <Collapse in={isExpanded}>
        <Box sx={{ pl: 12, pr: 0.5, pt: 0.75 }}>
          {episodes.map((episode) => (
            <Box
              key={`${episode.episodeId}-${episode.playerId}-${episode.quality}`}
              onClick={() => onPlay?.(item.animeId, episode.episodeId)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.25,
                pl: 1.25,
                pr: 0.5,
                py: 0.5,
                borderRadius: 1,
                cursor: onPlay ? 'pointer' : 'default',
                transition: 'background-color 0.12s',
                '&:hover': {
                  backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.07)`,
                  '& .episode-remove': {
                    opacity: 1,
                    color: customColors.dangerColor,
                  },
                },
              }}
            >
              <OverflowText
                sx={{
                  fontSize: OFFLINE_FONT.episode,
                  flex: 1,
                  minWidth: 0,
                  color:
                    episode.fileName === activeFile ||
                    progress?.episodeId === episode.episodeId
                      ? customColors.accentSoftColor
                      : `rgba(${customColors.onSurfaceRgb}, 0.75)`,
                }}
                noWrap
              >
                {buildEpisodeLabel(episode)}
              </OverflowText>

              <IconButton
                size="small"
                className="episode-remove"
                sx={{
                  flexShrink: 0,
                  opacity: 0.35,
                  color: `rgba(${customColors.onSurfaceRgb}, 0.75)`,
                  transition: 'opacity 0.12s, color 0.12s',
                  '&:hover': {
                    backgroundColor: `rgba(${customColors.dangerRgb}, 0.14)`,
                  },
                }}
                onClick={(event) => {
                  event.stopPropagation();

                  const remove = () =>
                    offlineStore.removeEpisode(
                      item.animeId,
                      episode.episodeId,
                      episode.playerId,
                      episode.quality,
                    );

                  if (episode.fileName === activeFile) {
                    openRemoval(event.currentTarget, {
                      text: `Серия ${episode.episodeNumber} сейчас воспроизводится. Удалить файл?`,
                      note: 'При наличии сети плеер продолжит с онлайн-источника.',
                      confirm: remove,
                    });
                    return;
                  }

                  remove();
                }}
              >
                <X sx={{ fontSize: OFFLINE_ICON.sm }} />
              </IconButton>
            </Box>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
}

export default LibraryAnimeRow;
