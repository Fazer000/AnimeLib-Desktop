/** Раскрываемая группа скачанных тайтлов. */
import React, { useId, useState } from 'react';
import { Box, ButtonBase, Collapse, Typography, useTheme } from '@mui/material';
import { OFFLINE_COVER, OFFLINE_FONT, OFFLINE_ICON } from '../../../constants';
import { offlineCatalog } from '../../services/offline';
import { formatSize, sumSize } from '../../utils/offlineFormat';
import { pluralRu } from '../../utils/plural';
import type { LibraryEntry } from '../../utils/libraryFranchises';
import { ChevronDown, Library } from '../icons';
import OverflowText from '../OverflowText';
import LibraryRemoveButton from './LibraryRemoveButton';

interface LibraryFranchiseGroupProps {
  group: Extract<LibraryEntry, { kind: 'franchise' }>;
  children: React.ReactNode;
  onRemove: React.MouseEventHandler<HTMLButtonElement>;
}

const MAX_FRANCHISE_COVERS = 5;

/** Показывает состав франшизы и сводку по скачанным сериям. */
function LibraryFranchiseGroup({
  group,
  children,
  onRemove,
}: LibraryFranchiseGroupProps) {
  const { customColors } = useTheme().palette;
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const covers = group.anime
    .map((item) => ({
      id: item.animeId,
      url: offlineCatalog.getCoverUrl(item),
    }))
    .filter(({ url }) => Boolean(url))
    .slice(0, MAX_FRANCHISE_COVERS);
  const stacked = covers.length > 1;
  const episodeCount = group.anime.reduce(
    (count, item) =>
      count + new Set(item.episodes.map((episode) => episode.episodeId)).size,
    0,
  );
  const size = sumSize(
    group.anime.flatMap(({ episodes }) =>
      episodes.map(({ fileSize }) => fileSize),
    ),
  );

  return (
    <Box
      sx={{
        mb: 2,
        pb: 2,
        borderBottom: `1px solid rgba(${customColors.onSurfaceRgb}, 0.06)`,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
        <ButtonBase
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded((previous) => !previous)}
          sx={{
            flex: 1,
            minWidth: 0,
            justifyContent: 'flex-start',
            gap: 2,
            p: 1,
            borderRadius: 1.5,
            textAlign: 'left',
            color: customColors.dialogTextColor,
            transition: 'background-color 0.15s',
            '&:hover, &.Mui-focusVisible': {
              backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.07)`,
              '& .library-chevron': { color: customColors.dialogTextColor },
            },
          }}
        >
          <Box
            component="span"
            aria-hidden
            sx={{
              position: 'relative',
              isolation: 'isolate',
              display: 'grid',
              placeItems: 'center',
              width: OFFLINE_COVER.width,
              height: OFFLINE_COVER.height,
              flexShrink: 0,
            }}
          >
            {covers.length === 0 && (
              <Library sx={{ color: customColors.accentSoftColor }} />
            )}
            {covers.map(({ id: coverId, url }, index) => (
              <Box
                key={coverId}
                component="img"
                src={url}
                alt=""
                sx={{
                  position: 'absolute',
                  top: stacked
                    ? `calc(12% + ${(index - (covers.length - 1) / 2) * 6}px)`
                    : 0,
                  left: stacked ? `${(index * 24) / (covers.length - 1)}%` : 0,
                  zIndex: covers.length - index,
                  width: stacked ? '76%' : '100%',
                  height: stacked ? '76%' : '100%',
                  objectFit: 'cover',
                  borderRadius: 1,
                  border: stacked
                    ? `1px solid ${customColors.raisedColor}`
                    : undefined,
                  boxSizing: 'border-box',
                }}
              />
            ))}
          </Box>
          <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
            <OverflowText
              component="span"
              noWrap
              sx={{
                display: 'block',
                fontSize: OFFLINE_FONT.title,
                fontWeight: 600,
              }}
            >
              {group.title}
            </OverflowText>
            <Typography
              component="span"
              sx={{
                display: 'block',
                fontSize: OFFLINE_FONT.caption,
                color: `rgba(${customColors.onSurfaceRgb}, 0.5)`,
                mt: 0.25,
              }}
            >
              {[
                `${group.anime.length} ${pluralRu(group.anime.length, ['элемент', 'элемента', 'элементов'])}`,
                `${episodeCount} ${pluralRu(episodeCount, ['серия', 'серии', 'серий'])}`,
                formatSize(size),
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
              transform: expanded ? 'rotate(180deg)' : 'none',
            }}
          />
        </ButtonBase>
        <LibraryRemoveButton label="Удалить всю франшизу" onClick={onRemove} />
      </Box>
      <Collapse id={id} in={expanded}>
        <Box
          sx={{
            mt: 0.5,
            ml: 3,
            pl: 1.5,
            borderLeft: `1px solid ${customColors.borderColor}`,
          }}
        >
          {children}
        </Box>
      </Collapse>
    </Box>
  );
}

export default LibraryFranchiseGroup;
