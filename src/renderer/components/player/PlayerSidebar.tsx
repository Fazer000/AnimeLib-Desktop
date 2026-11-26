/** Боковая панель плееров и озвучек. */
import React, { useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  Typography,
  useTheme,
  Tabs,
  Tab,
  TextField,
  InputAdornment,
} from '@mui/material';
import { Keyboard, Search, X } from '../icons';
import { Player } from '../../api/animeApi';
import { PlayerSelectionManager } from '../../services/player/PlayerSelectionManager';
import {
  SIDEBAR_WIDTH_VAR,
  SIDEBAR_TRANSITION,
  SIDEBAR_EASING,
  PLAYER_TYPE_KODIK,
  SIDEBAR_SEARCH_HEIGHT,
  SIDEBAR_SEARCH_ICON_SIZE,
  getOfflineQuality,
} from '../../../constants';
import { getQualityTagColor } from '../../utils/videoHelpers';
import TeamAvatar from './TeamAvatar';
import ControlTooltip from './ControlTooltip';
import OverflowText from '../OverflowText';
import HotkeysDialog from './HotkeysDialog';
import useOfflineLibrary from '../../hooks/useOfflineLibrary';
import { findOfflineCopies } from '../../utils/playerIdentity';

interface PlayerSidebarProps {
  players: Player[];
  selectedPlayer: Player | null;
  selectedPlayerType: string;
  loading: boolean;
  offlineMode: boolean;
  onPlayerSelect: (player: Player) => void;
  onPlayerTypeSelect: (type: string) => void;
  isCollapsed?: boolean;
}

/**
 * Сайдбар выбора озвучки и плеера
 */
function PlayerSidebarRefactored({
  players,
  selectedPlayer,
  selectedPlayerType,
  loading,
  offlineMode,
  onPlayerSelect,
  onPlayerTypeSelect,
  isCollapsed = false,
}: PlayerSidebarProps) {
  const theme = useTheme();
  const offlineSnapshot = useOfflineLibrary();
  const [hotkeysOpen, setHotkeysOpen] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');

  const groupedPlayers = PlayerSelectionManager.groupPlayersByType(players);
  const sortedPlayerTypes =
    PlayerSelectionManager.getSortedPlayerTypes(groupedPlayers);

  const visiblePlayers = PlayerSelectionManager.filterPlayersByQuery(
    groupedPlayers[selectedPlayerType] || [],
    query,
  );

  const currentTabIndex = sortedPlayerTypes.indexOf(selectedPlayerType);
  const tabValue = currentTabIndex >= 0 ? currentTabIndex : 0;

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    const newPlayerType = sortedPlayerTypes[newValue];
    if (newPlayerType) {
      onPlayerTypeSelect(newPlayerType);
    }
  };

  return (
    <Box
      sx={{
        position: 'relative',
        width: SIDEBAR_WIDTH_VAR,
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: theme.palette.customColors.primaryColor,
        borderLeft: isCollapsed
          ? 'none'
          : `1px solid ${theme.palette.customColors.lineColor}`,
        transition: `border-color ${SIDEBAR_TRANSITION}ms ${SIDEBAR_EASING}`,
      }}
    >
      <Box
        sx={{
          borderBottom: `1px solid ${theme.palette.customColors.lineColor}`,
          opacity: isCollapsed ? 0 : 1,
          visibility: isCollapsed ? 'hidden' : 'visible',
          transition: 'opacity 0.2s ease, visibility 0.2s ease',
        }}
      >
        <Box
          sx={{
            p: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography
            variant="subtitle1"
            sx={{
              color: theme.palette.customColors.primaryTextColor,
              fontWeight: 600,
            }}
          >
            Источник
          </Typography>

          <ControlTooltip title="Горячие клавиши" placement="left">
            <IconButton
              size="small"
              aria-label="Горячие клавиши"
              onClick={() => setHotkeysOpen(true)}
              sx={{
                p: 0.5,
                color: theme.palette.customColors.primaryTextColor,
                opacity: 0.65,
                '&:hover': { opacity: 1 },
              }}
            >
              <Keyboard sx={{ fontSize: 20 }} />
            </IconButton>
          </ControlTooltip>
        </Box>

        <Box
          sx={{
            height: '40px',
          }}
        >
          <Tabs
            value={tabValue}
            onChange={handleTabChange}
            variant="fullWidth"
            TabIndicatorProps={{
              style: {
                display: 'flex',
                justifyContent: 'center',
                backgroundColor: 'transparent',
                bottom: 3,
              },
              children: (
                <Box
                  sx={{
                    width: '70%',
                    height: 3,
                    backgroundColor: theme.palette.customColors.accentSoftColor,
                    borderRadius: '8px',
                  }}
                />
              ),
            }}
            sx={{
              minHeight: 11,
              '& .MuiTabs-flexContainer': {
                gap: 0,
              },
            }}
          >
            {sortedPlayerTypes.map((playerType, index) => (
              <Tab
                key={playerType}
                disableRipple={false}
                TouchRippleProps={{
                  style: {
                    color: theme.palette.customColors.secondaryColor,
                  },
                }}
                label={
                  <Box
                    sx={{
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 0.5,
                    }}
                  >
                    <Typography
                      variant="body2"
                      className="tab-text"
                      sx={{
                        fontSize: '0.8125rem',
                        fontWeight: tabValue === index ? 600 : 500,
                        textTransform: 'none',
                        position: 'relative',
                        zIndex: 1,
                      }}
                    >
                      {playerType}
                    </Typography>
                  </Box>
                }
                sx={{
                  minHeight: 40,
                  padding: '8px 12px',
                  color: theme.palette.customColors.primaryTextColor,
                  borderRadius: '8px',
                  margin: '0 4px',
                  position: 'relative',
                  overflow: 'hidden',
                  transition:
                    'background-color 0.2s ease, color 0.2s ease, transform 0.1s ease',
                  '&.Mui-selected': {
                    color: theme.palette.customColors.accentSoftColor,
                    '&::before': {
                      opacity: 1,
                      transform: 'scale(1)',
                    },
                  },
                  '&:hover': {
                    backgroundColor: `rgba(${theme.palette.customColors.onSurfaceRgb}, 0.06)`,
                    '&::before': {
                      opacity: 1,
                    },
                  },
                  '&:active': {
                    transform: 'scale(0.96)',
                  },
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: `linear-gradient(135deg, rgba(${theme.palette.customColors.accentRgb}, 0.13), rgba(${theme.palette.customColors.accentRgb}, 0.02))`,
                    borderRadius: '8px',
                    opacity: 0,
                    transition: 'opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    zIndex: -1,
                  },
                }}
              />
            ))}
          </Tabs>
        </Box>

        <Box sx={{ px: 1, pt: 1, pb: 1 }}>
          <TextField
            size="small"
            fullWidth
            value={query}
            placeholder="Поиск озвучки"
            onChange={(event) => setQuery(event.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search
                    sx={{
                      fontSize: SIDEBAR_SEARCH_ICON_SIZE,
                      color: `rgba(${theme.palette.customColors.onSurfaceRgb}, 0.45)`,
                    }}
                  />
                </InputAdornment>
              ),
              endAdornment: query ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Очистить поиск"
                    onClick={() => setQuery('')}
                    sx={{ p: 0.25 }}
                  >
                    <X sx={{ fontSize: SIDEBAR_SEARCH_ICON_SIZE }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
            sx={{
              '& .MuiInputBase-root': {
                height: SIDEBAR_SEARCH_HEIGHT,
                fontSize: '0.8125rem',
                borderRadius: '6px',
                color: theme.palette.customColors.primaryTextColor,
              },
              '& .MuiOutlinedInput-root .MuiOutlinedInput-notchedOutline': {
                borderColor: theme.palette.customColors.borderColor,
              },
              '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline':
                {
                  borderColor: theme.palette.customColors.accentSoftColor,
                },
              '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline':
                {
                  borderColor: theme.palette.customColors.accentSoftColor,
                  borderWidth: 1,
                },
            }}
          />
        </Box>
      </Box>
      <Box
        sx={{
          flex: 1,
          overflow: 'auto',
          position: 'relative',
          opacity: isCollapsed ? 0 : 1,
          visibility: isCollapsed ? 'hidden' : 'visible',
          transition: 'opacity 0.2s ease, visibility 0.2s ease',
          '&::-webkit-scrollbar': {
            width: '8px',
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: theme.palette.customColors.alphaBorderColor,
            borderRadius: '4px',
            '&:hover': {
              background: theme.palette.customColors.borderColor,
            },
          },
        }}
      >
        {loading && (
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: `rgba(${theme.palette.customColors.overlayRgb}, 0.8)`,
              pointerEvents: 'none',
              zIndex: 10,
            }}
          >
            <CircularProgress
              size={24}
              sx={{
                color: theme.palette.customColors.secondaryColor,
              }}
            />
          </Box>
        )}

        {selectedPlayerType && visiblePlayers.length > 0 && (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
              px: 1,
              mt: 0.25,
            }}
          >
            {visiblePlayers.map((player) => {
              const candidates = offlineSnapshot.anime
                .flatMap((anime) => anime.episodes)
                .filter((episode) => episode.episodeId === player.episode_id);
              const copies = candidates.length
                ? findOfflineCopies(candidates, player)
                : [];
              const maxQuality = PlayerSelectionManager.getMaxQuality(
                player,
                copies
                  .map((episode) => parseInt(getOfflineQuality(episode), 10))
                  .filter(Boolean),
              );
              const qualityTag =
                PlayerSelectionManager.getQualityTag(maxQuality) ||
                (player.player === PLAYER_TYPE_KODIK ? 'HD' : '');
              const isSubtitlesOnly =
                PlayerSelectionManager.isSubtitlesOnly(player);
              const isSelected = selectedPlayer?.id === player.id;

              return (
                <Button
                  key={player.id}
                  onClick={() => onPlayerSelect(player)}
                  disableRipple={false}
                  TouchRippleProps={{
                    style: {
                      color: theme.palette.customColors.secondaryColor,
                    },
                  }}
                  sx={{
                    width: '100%',
                    minHeight: '44px',
                    gap: 1,
                    px: 1,
                    justifyContent: 'flex-start',
                    alignItems: 'center',
                    textTransform: 'none',
                    borderRadius: '4px',
                    border: `1px solid ${
                      isSelected
                        ? theme.palette.customColors.lineColor
                        : 'transparent'
                    }`,
                    backgroundColor: isSelected
                      ? theme.palette.customColors.raisedColor
                      : 'transparent',
                    '&:hover': {
                      backgroundColor: isSelected
                        ? theme.palette.customColors.raisedColor
                        : `rgba(${theme.palette.customColors.onSurfaceRgb}, 0.06)`,
                    },
                    transition:
                      'background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease',
                    '&:active': {
                      transform: 'scale(0.96)',
                    },
                  }}
                >
                  <TeamAvatar
                    name={player.team.name}
                    coverUrl={player.team.cover?.thumbnail}
                  />

                  <OverflowText
                    variant="body2"
                    sx={{
                      flex: 1,
                      textAlign: 'left',
                      fontWeight: 500,
                      color: isSelected
                        ? theme.palette.customColors.accentSoftColor
                        : theme.palette.customColors.primaryTextColor,
                      fontSize: '0.8125rem',
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {player.team.name}
                  </OverflowText>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                      flexShrink: 0,
                    }}
                  >
                    {isSubtitlesOnly && (
                      <Box
                        sx={{
                          color: theme.palette.customColors.primaryTextColor,
                          backgroundColor: `rgba(${theme.palette.customColors.neutralRgb}, 0.24)`,
                          padding: '2px 8px',
                          borderRadius: '3px',
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          letterSpacing: '0.03em',
                        }}
                      >
                        SUB
                      </Box>
                    )}

                    {qualityTag && (
                      <Box
                        sx={{
                          color: getQualityTagColor(qualityTag),
                          padding: '2px 8px',
                          borderRadius: '3px',
                          fontSize: '0.625rem',
                          fontWeight: 700,
                          border: `1px solid ${getQualityTagColor(qualityTag)}59`,
                        }}
                      >
                        {qualityTag}
                      </Box>
                    )}
                  </Box>
                </Button>
              );
            })}
          </Box>
        )}

        {players.length > 0 && visiblePlayers.length === 0 && !loading && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              p: 3,
            }}
          >
            <Typography
              variant="body2"
              sx={{
                color: theme.palette.customColors.accentTextColor,
                textAlign: 'center',
              }}
            >
              Ничего не найдено
            </Typography>
          </Box>
        )}

        {players.length === 0 && !loading && (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              p: 3,
            }}
          >
            <Typography
              variant="body2"
              sx={{
                color: theme.palette.customColors.accentTextColor,
                textAlign: 'center',
              }}
            >
              Нет доступных озвучек
            </Typography>
          </Box>
        )}
      </Box>

      <HotkeysDialog
        open={hotkeysOpen}
        offlineMode={offlineMode}
        onClose={() => setHotkeysOpen(false)}
      />
    </Box>
  );
}

PlayerSidebarRefactored.defaultProps = {
  isCollapsed: false,
};

export default React.memo(PlayerSidebarRefactored);
