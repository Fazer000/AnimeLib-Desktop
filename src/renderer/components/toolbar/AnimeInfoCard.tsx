import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Typography, CircularProgress, useTheme } from '@mui/material';
import { animeApi, AnimeInfo } from '../../api/animeApi';
import useImageWithReferer from '../../hooks/useImageWithReferer';
import OverflowText from '../OverflowText';
import AnimeCardActions from './AnimeCardActions';
import AnimeRatingButton from './AnimeRatingButton';
import ShikimoriRatingLabel from './ShikimoriRatingLabel';
import { CardPopupProvider } from './cardPopup';
import { isPointInRect, PointLike } from '../../utils/pointInRect';
import {
  ANIME_CARD_COVER_HEIGHT,
  ANIME_CARD_PANEL_HEIGHT,
  ANIME_INFO_CARD_Z_INDEX,
  ANIME_CARD_COVER_WIDTH,
  ANIME_CARD_MAX_WIDTH,
  ANIME_CARD_MIN_WIDTH,
  ANIME_CARD_TITLE_FONT,
} from '../../../constants';

import { createLogger } from '../../../shared/logger';

const log = createLogger('AnimeInfoCard');

interface AnimeInfoCardProps {
  animeId: string;
  topOffset: number;
  isVisible: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  // eslint-disable-next-line react/require-default-props
  onClick?: () => void;
}

/**
 * Карточка аниме, выезжающая из-под шапки приложения
 */
function AnimeInfoCard({
  animeId,
  topOffset,
  isVisible,
  onMouseEnter,
  onMouseLeave,
  onClick,
}: AnimeInfoCardProps) {
  const { customColors } = useTheme().palette;
  const [animeInfo, setAnimeInfo] = useState<AnimeInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<PointLike | null>(null);
  const hideAfterActionRef = useRef(false);

  const coverUrl = useImageWithReferer(animeInfo?.cover?.default);

  useEffect(() => {
    if (!isVisible) {
      hideAfterActionRef.current = false;
      pointerRef.current = null;
      return undefined;
    }

    const remember = (event: PointerEvent) => {
      const { clientX: x, clientY: y } = event;
      const previous = pointerRef.current;
      pointerRef.current = { x, y };

      if (
        hideAfterActionRef.current &&
        event.type === 'pointermove' &&
        (previous?.x !== x || previous?.y !== y) &&
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      ) {
        hideAfterActionRef.current = false;
        onMouseEnter();
      }
    };

    document.addEventListener('pointermove', remember, true);
    document.addEventListener('pointerdown', remember, true);

    return () => {
      document.removeEventListener('pointermove', remember, true);
      document.removeEventListener('pointerdown', remember, true);
    };
  }, [isVisible, onMouseEnter]);

  const handlePopupClose = useCallback(
    (hideCard = false) => {
      if (hideCard) {
        hideAfterActionRef.current = true;
        onMouseLeave();
        return;
      }

      requestAnimationFrame(() => {
        const panel = panelRef.current;
        if (
          panel &&
          !isPointInRect(pointerRef.current, panel.getBoundingClientRect())
        ) {
          onMouseLeave();
        }
      });
    },
    [onMouseLeave],
  );

  /** Данные грузятся сразу при открытии тайтла, а не при первом наведении */
  useEffect(() => {
    setAnimeInfo(null);
    if (!animeId) return undefined;

    let cancelled = false;
    const loadAnimeInfo = async () => {
      setLoading(true);
      try {
        const response = await animeApi.getAnimeInfo(animeId);
        if (!cancelled) setAnimeInfo(response.data);
      } catch (error) {
        log.error('Error loading anime info:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAnimeInfo();
    return () => {
      cancelled = true;
    };
  }, [animeId]);

  const panelSx = {
    position: 'fixed' as const,
    top: topOffset,
    left: 0,
    right: 0,
    zIndex: ANIME_INFO_CARD_Z_INDEX,
    minHeight: ANIME_CARD_PANEL_HEIGHT,
    backgroundColor: customColors.headerColor,
    borderBottom: `1px solid ${customColors.lineColor}`,
    transform: isVisible ? 'translateY(0)' : 'translateY(-100%)',
    transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
    pointerEvents: isVisible ? ('auto' as const) : ('none' as const),
  };

  if (!animeInfo) {
    return (
      <Box
        sx={{
          ...panelSx,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        {loading && (
          <CircularProgress
            size={30}
            sx={{ color: customColors.accentSoftColor }}
          />
        )}
      </Box>
    );
  }

  return (
    <CardPopupProvider value={handlePopupClose}>
      <Box
        ref={panelRef}
        onMouseEnter={() => {
          if (!hideAfterActionRef.current) onMouseEnter();
        }}
        onMouseLeave={onMouseLeave}
        sx={{
          ...panelSx,
          display: 'flex',
          justifyContent: 'center',
          padding: 1.5,
        }}
      >
        <Box
          onClick={onClick}
          sx={{
            display: 'flex',
            gap: 'clamp(12px, 1.25vw, 24px)',
            alignItems: 'center',
            minWidth: `min(100%, ${ANIME_CARD_MIN_WIDTH})`,
            maxWidth: ANIME_CARD_MAX_WIDTH,
            padding: 1,
            borderRadius: 2,
            border: '1px solid transparent',
            cursor: onClick ? 'pointer' : 'default',
            transition: 'background-color 0.2s ease, border-color 0.2s ease',
            '&:hover:not(:has([data-card-actions]:hover))': onClick
              ? {
                  backgroundColor: `rgba(${customColors.accentRgb}, 0.14)`,
                  borderColor: `rgba(${customColors.accentRgb}, 0.5)`,
                }
              : undefined,
          }}
        >
          <Box
            sx={{
              width: ANIME_CARD_COVER_WIDTH,
              height: ANIME_CARD_COVER_HEIGHT,
              borderRadius: 2,
              overflow: 'hidden',
              flexShrink: 0,
              border: `1px solid ${customColors.lineColor}`,
            }}
          >
            <img
              src={coverUrl || animeInfo.cover.default}
              alt={animeInfo.rus_name || animeInfo.name}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          </Box>

          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
              minWidth: 0,
              justifyContent: 'center',
            }}
          >
            <OverflowText
              variant="h5"
              tooltipPlacement="bottom"
              tooltipEnabled={isVisible}
              sx={{
                color: customColors.dialogTextColor,
                fontWeight: 600,
                fontSize: ANIME_CARD_TITLE_FONT,
                lineHeight: 1.2,
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden',
                overflowWrap: 'anywhere',
              }}
            >
              {animeInfo.rus_name || animeInfo.name}
            </OverflowText>

            <Box
              sx={{
                display: 'flex',
                columnGap: 'clamp(8px, 0.84vw, 16px)',
                rowGap: 0.5,
                flexWrap: 'wrap',
                alignItems: 'center',
                fontSize: 'clamp(0.75rem, 0.9vw, 0.875rem)',
              }}
            >
              <Typography
                sx={{
                  color: `rgba(${customColors.onSurfaceRgb}, 0.6)`,
                  fontSize: 'inherit',
                }}
              >
                {animeInfo.type.label}
              </Typography>

              <Box
                sx={{
                  width: 4,
                  height: 4,
                  borderRadius: '50%',
                  backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.3)`,
                }}
              />

              <Typography
                sx={{
                  color:
                    animeInfo.status.id === 2
                      ? customColors.successColor
                      : customColors.warningColor,
                  fontSize: 'inherit',
                  fontWeight: 500,
                }}
              >
                {animeInfo.status.label}
              </Typography>

              <Box
                sx={{
                  width: 4,
                  height: 4,
                  borderRadius: '50%',
                  backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.3)`,
                }}
              />

              <Typography
                sx={{
                  color: `rgba(${customColors.onSurfaceRgb}, 0.6)`,
                  fontSize: 'inherit',
                }}
              >
                {animeInfo.releaseDateString}
              </Typography>
              {animeInfo.ageRestriction && (
                <>
                  <Box
                    sx={{
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      backgroundColor: `rgba(${customColors.onSurfaceRgb}, 0.3)`,
                    }}
                  />
                  <Box
                    sx={{
                      padding: '2px 8px',
                      backgroundColor: `rgba(${customColors.dangerRgb}, 0.2)`,
                      border: `1px solid rgba(${customColors.dangerRgb}, 0.4)`,
                      borderRadius: 1,
                    }}
                  >
                    <Typography
                      sx={{
                        color: customColors.dangerColor,
                        fontSize: '0.75rem',
                        fontWeight: 600,
                      }}
                    >
                      {animeInfo.ageRestriction.label}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>

            <AnimeCardActions
              animeInfo={animeInfo}
              active={isVisible}
              trailing={
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 1.5,
                    maxWidth: '100%',
                  }}
                >
                  <AnimeRatingButton
                    animeId={animeInfo.id}
                    rating={animeInfo.rating}
                    onRated={(rating) =>
                      setAnimeInfo((current) =>
                        current ? { ...current, rating } : current,
                      )
                    }
                  />
                  <ShikimoriRatingLabel
                    shikimoriHref={animeInfo.shikimori_href}
                  />
                </Box>
              }
            />
          </Box>
        </Box>
      </Box>
    </CardPopupProvider>
  );
}

export default AnimeInfoCard;
