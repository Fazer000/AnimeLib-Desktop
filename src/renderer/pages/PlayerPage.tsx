import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import {
  AnimeInfo,
  animeApi,
  Episode,
  RelatedAnime as RelatedAnimeType,
} from '../api/animeApi';
import { parseShikimoriId } from '../utils/shikimoriFranchise';
import CustomToolbar from '../components/Toolbar';
import PlayerEntrySplash from '../components/player/PlayerEntrySplash';
import VideoPlayer, { VideoPlayerRef } from '../components/player/VideoPlayer';
import ErrorBoundary from '../components/ErrorBoundary';
import EpisodeSlider from '../components/player/EpisodeSlider';
import PlayerSidebar from '../components/player/PlayerSidebar';
import CommentsSection from '../components/player/CommentsSection';
import ScrollToTopButton from '../components/player/ScrollToTopButton';
import RelatedSection from '../components/player/RelatedSection';
import AmbientLight from '../components/player/AmbientLight';
import DownloadManagerDialog from '../components/offline/DownloadManagerDialog';
import { PlayerSelectionManager, BookmarkManager } from '../services/player';
import { progressStore } from '../services/offline';
import {
  AMBIENT_CLIP_MARGIN,
  DEFAULT_VIDEO_ASPECT_RATIO,
  MIN_VIDEO_AREA_HEIGHT,
  PLAYER_BORDER_RADIUS,
  EPISODE_SLIDER_HEIGHT,
  PLAYER_CONTENT_GAP,
  PLAYER_COVER_DIM_OPACITY,
  PLAYER_SHEET_OFFSET,
  PLAYER_SHEET_RADIUS,
  PLAYER_SLIDER_BOTTOM_GAP,
  SCROLLBAR_WIDTH,
  SIDEBAR_WIDTH_CSS,
  SIDEBAR_WIDTH_PROPERTY,
  SIDEBAR_WIDTH_VAR,
  SIDEBAR_TRANSITION,
  SIDEBAR_EASING,
  TOOLBAR_HEIGHT,
} from '../../constants';
import {
  getCoverRange,
  getFittedWidth,
  getPlayerRowHeight,
} from '../utils/videoHelpers';
import { buildAnimePageUrl } from '../utils/urlHelpers';
import { usePersistedFlag } from '../hooks/usePersistedFlag';
import { useFullscreenState } from '../hooks/useFullscreenState';
import { useEpisodeCatalog } from './player/useEpisodeCatalog';
import { useEpisodePlayers } from './player/useEpisodePlayers';

import { createLogger } from '../../shared/logger';
import { BLACK_SHORT, TEXT_PRIMARY, WHITE } from '../theme/palette';

const log = createLogger('PlayerPage');

interface PlayerPageProps {
  playerUrl: string;
  animeId: string;
  onBack: () => void;
  onHome?: () => void;
  onNavigateToUrl?: (url: string) => void;
  // eslint-disable-next-line react/require-default-props
  onPlayerButtonClick?: (url: string, animeId?: string) => void;
  offlineMode?: boolean;
  initialEpisodeId?: number;
  onPlayOffline?: (animeId: string, episodeId?: number) => void;
}

interface PlayerPageContentProps extends PlayerPageProps {
  onRefreshPage: (episodeId?: number) => void;
}

/** Страница плеера: серии и выбор озвучки */
function PlayerPageContent({
  playerUrl,
  animeId,
  onBack,
  onHome,
  onNavigateToUrl,
  onPlayerButtonClick,
  offlineMode = false,
  initialEpisodeId,
  onPlayOffline,
  onRefreshPage,
}: PlayerPageContentProps) {
  const { customColors } = useTheme().palette;
  const videoPlayerRef = useRef<VideoPlayerRef>(null);
  const expandedSidebarWidth = offlineMode
    ? `calc(${SIDEBAR_WIDTH_CSS} + ${SCROLLBAR_WIDTH}px)`
    : SIDEBAR_WIDTH_CSS;

  const playerRowHeight = getPlayerRowHeight(
    DEFAULT_VIDEO_ASPECT_RATIO,
    SIDEBAR_WIDTH_VAR,
    TOOLBAR_HEIGHT + EPISODE_SLIDER_HEIGHT + PLAYER_SLIDER_BOTTOM_GAP,
    offlineMode ? 0 : SCROLLBAR_WIDTH,
  );

  const coverRange = getCoverRange(
    PLAYER_CONTENT_GAP + PLAYER_SHEET_OFFSET,
    `${playerRowHeight} + ${EPISODE_SLIDER_HEIGHT}px`,
  );

  const [currentAnimeId] = useState<string>(animeId);

  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);

  const [autoplayEnabled, handleAutoplayChange] = usePersistedFlag(
    'playerAutoplayEnabled',
    false,
  );

  const [ambientLightEnabled, handleAmbientLightChange] = usePersistedFlag(
    'playerAmbientLightEnabled',
    true,
  );

  const [relatedAnime, setRelatedAnime] = useState<RelatedAnimeType[]>([]);
  const [shikimori, setShikimori] = useState<{
    slug: string;
    id: number | null;
  } | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = usePersistedFlag(
    offlineMode ? 'playerSidebarCollapsedOffline' : 'playerSidebarCollapsed',
    offlineMode,
  );

  const [showDownloadManager, setShowDownloadManager] =
    useState<boolean>(false);
  const [chronologyExpanded, setChronologyExpanded] = useState<boolean>(false);

  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);

  const isPlayerFullscreen = useFullscreenState();

  const [playerSelectionManager] = useState(() => new PlayerSelectionManager());
  const [bookmarkManager] = useState(
    () =>
      new BookmarkManager({
        onEpisodeFound: (episodeIndex) => {
          log.debug('Bookmark manager found episode:', episodeIndex);
        },
        onTimecodeReady: (timecode) => {
          log.debug('Bookmark manager timecode ready:', timecode);
        },
      }),
  );

  const {
    episodes,
    currentEpisodeIndex,
    loading: episodesLoading,
    initialTimecode,
    setInitialTimecode,
    hasBookmark,
    setHasBookmark,
    bookmarkTime,
    setBookmarkTime,
    bookmarkChecked,
    bookmarkedEpisodeId,
    setBookmarkedEpisodeId,
    selectEpisode,
    consumeAutoplayFlag,
  } = useEpisodeCatalog({
    animeId: currentAnimeId,
    offlineMode,
    initialEpisodeId,
    bookmarkManager,
  });

  const {
    players,
    selectedPlayer,
    selectedPlayerType,
    setSelectedPlayerType,
    loading: playersLoading,
    kodikError,
    show404,
    selectPlayer,
    refreshPlayer,
    handleVideoError,
  } = useEpisodePlayers({
    animeId: currentAnimeId,
    offlineMode,
    episode: episodes[currentEpisodeIndex] ?? null,
    ready: bookmarkChecked,
    videoPlayerRef,
    playerSelectionManager,
    consumeAutoplayFlag,
    onEpisodeApplied: useCallback(
      (episode: Episode) => {
        setSelectedEpisode(episode);

        const bookmark = bookmarkManager.getCurrentBookmark();
        setHasBookmark(Boolean(bookmark && bookmark.item_id === episode.id));
      },
      [bookmarkManager, setHasBookmark],
    ),
  });

  /**
   * Запоминает id Shikimori текущего тайтла для хронологии
   */
  const handleAnimeInfoLoaded = useCallback(
    (info: AnimeInfo | null) =>
      setShikimori({
        slug: currentAnimeId,
        id: parseShikimoriId(info?.shikimori_href),
      }),
    [currentAnimeId],
  );

  /**
   * Load related anime
   */
  const loadRelatedAnime = useCallback(async (): Promise<void> => {
    if (!currentAnimeId || offlineMode) return;

    try {
      const data = await animeApi.getRelatedAnime(currentAnimeId);
      setRelatedAnime(data.data);
      log.debug('Loaded related anime:', data.data.length);
    } catch (err) {
      log.error('Error loading related anime:', err);
      setRelatedAnime([]);
    }
  }, [currentAnimeId, offlineMode]);

  /**
   * Initialize episodes on mount
   */
  useEffect(() => {
    loadRelatedAnime();
  }, [loadRelatedAnime]);

  /**
   * Check and load bookmark after episodes are loaded
   */

  /**
   * Handle episode selection (manual, without autoplay)
   */
  const handleEpisodeClick = useCallback(
    (episodeIndex: number) => selectEpisode(episodeIndex),
    [selectEpisode],
  );

  /**
   * Handle episode selection with autoplay (from navigation hints)
   */
  const handleEpisodeClickWithAutoplay = useCallback(
    (episodeIndex: number) => selectEpisode(episodeIndex, true),
    [selectEpisode],
  );

  /** Разворачивает хронологию, выводя плеер из полноэкранного режима */
  const handleToggleChronology = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch((err) => log.error('Fullscreen:', err));
      setChronologyExpanded(true);
      return;
    }
    setChronologyExpanded((value) => !value);
  }, []);

  /** Сворачивает и разворачивает боковую панель */
  const handleSidebarToggle = useCallback(() => {
    setSidebarCollapsed(!sidebarCollapsed);
  }, [sidebarCollapsed, setSidebarCollapsed]);

  /**
   * Покидает плеер: очищает видео-заголовки и переходит далее
   */
  const exitPlayer = useCallback((navigate: () => void) => {
    if (window.electron?.electronAPI?.clearVideoHeaders) {
      window.electron.electronAPI
        .clearVideoHeaders()
        .then(() => {
          log.debug('Video headers cleared');
          navigate();
          return null;
        })
        .catch((err: any) => {
          log.error('Error clearing video headers:', err);
          navigate();
          return null;
        });
    } else {
      navigate();
    }
  }, []);

  /**
   * Выходит из плеера и открывает страницу в WebView
   */
  const handleOpenPage = useCallback(
    (url: string) => {
      log.debug('Opening page from player:', url);

      if (!onNavigateToUrl) {
        log.warn('onNavigateToUrl not provided');
        return;
      }

      exitPlayer(() => onNavigateToUrl(url));
    },
    [exitPlayer, onNavigateToUrl],
  );

  /**
   * Открывает главную страницу связанного аниме в WebView
   */
  const handleRelatedAnimeClick = useCallback(
    (slugUrl: string) => handleOpenPage(buildAnimePageUrl(slugUrl)),
    [handleOpenPage],
  );

  /**
   * Открывает главную страницу текущего тайтла в WebView
   */
  const handleOpenAnimePage = useCallback(() => {
    if (!currentAnimeId) return;
    handleRelatedAnimeClick(currentAnimeId);
  }, [currentAnimeId, handleRelatedAnimeClick]);

  /**
   * Возвращает на предыдущую страницу
   */
  const handleBack = useCallback(() => {
    log.debug('Going back');
    exitPlayer(onBack);
  }, [exitPlayer, onBack]);

  const handleMinimize = useCallback(() => {
    if (window.electron?.ipcRenderer) {
      window.electron.ipcRenderer.sendMessage('window-minimize');
    }
  }, []);

  const handleMaximize = useCallback(() => {
    if (window.electron?.ipcRenderer) {
      window.electron.ipcRenderer.sendMessage('window-maximize');
    }
  }, []);

  const handleClose = useCallback(() => {
    if (window.electron?.ipcRenderer) {
      window.electron.ipcRenderer.sendMessage('window-close');
    }
  }, []);

  /**
   * Save bookmark handler
   */
  const handleSaveBookmark = useCallback(
    async (episodeId: number, currentTime: number) => {
      if (!currentAnimeId || !selectedPlayer) {
        log.warn('Cannot save bookmark: no animeId or player');
        return;
      }

      const episode = episodes.find((ep) => ep.id === episodeId);
      if (!episode) {
        log.warn('Cannot save bookmark: episode not found');
        return;
      }

      const meta = {
        team: selectedPlayer.team.id,
        translation_type: selectedPlayer.translation_type.id,
        player: selectedPlayer.player,
        item_number: episode.number,
      };

      log.debug('Saving bookmark:', {
        animeId: currentAnimeId,
        episodeId,
        currentTime,
        meta,
      });

      const success = offlineMode
        ? false
        : await bookmarkManager.saveBookmark(
            currentAnimeId,
            episodeId,
            currentTime,
            meta,
          );

      progressStore.save({
        animeId: currentAnimeId,
        episodeId,
        itemNumber: episode.number,
        seconds: currentTime,
        teamId: selectedPlayer.team.id,
        translationTypeId: selectedPlayer.translation_type?.id ?? 0,
        playerType: selectedPlayer.player,
        synced: success,
      });

      setHasBookmark(true);
      setBookmarkTime(currentTime);
      setBookmarkedEpisodeId(episodeId);

      if (success) {
        log.debug('Bookmark saved successfully');
      } else {
        log.warn('Bookmark kept locally, will sync later');
      }
    },
    [
      currentAnimeId,
      bookmarkManager,
      offlineMode,
      selectedPlayer,
      episodes,
      setHasBookmark,
      setBookmarkTime,
      setBookmarkedEpisodeId,
    ],
  );

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    return () => {
      log.debug('Component unmounting, clearing video headers');
      if (window.electron?.electronAPI?.clearVideoHeaders) {
        window.electron.electronAPI.clearVideoHeaders().catch((err: any) => {
          log.error('Error clearing video headers on unmount:', err);
        });
      }
    };
  }, []);

  // @ts-ignore
  return (
    <Box
      sx={{
        height: '100vh',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: customColors.pageColor,
        overflow: 'hidden',
      }}
    >
      <CustomToolbar
        onBack={handleBack}
        onRefresh={() =>
          onRefreshPage(
            bookmarkChecked ? episodes[currentEpisodeIndex]?.id : undefined,
          )
        }
        onHome={() => {
          log.debug('Home button clicked');
          if (onHome) {
            onHome();
          } else {
            log.warn('onHome not provided, falling back to onBack');
            onBack();
          }
        }}
        canGoBack
        height={TOOLBAR_HEIGHT}
        currentUrl={playerUrl}
        animeId={offlineMode ? undefined : currentAnimeId}
        onOpenAnimePage={handleOpenAnimePage}
        hideAnimeHandle={!controlsVisible}
        onUrlChange={handleOpenPage}
        onPlayerButtonClick={onPlayerButtonClick}
        onMinimize={handleMinimize}
        onMaximize={handleMaximize}
        onClose={handleClose}
      />

      <Box
        id="player-page-scroll-container"
        sx={{
          flex: 1,
          position: 'relative',
          marginTop: `${TOOLBAR_HEIGHT}px`,
          overflowY: offlineMode ? 'hidden' : 'auto',
          overflowX: 'hidden',
          scrollbarGutter: offlineMode ? 'auto' : 'stable',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            position: 'sticky',
            top: 0,
            zIndex: 0,
            isolation: 'isolate',
            [SIDEBAR_WIDTH_PROPERTY]: sidebarCollapsed
              ? '0px'
              : expandedSidebarWidth,
            transition: `${SIDEBAR_WIDTH_PROPERTY} ${SIDEBAR_TRANSITION}ms ${SIDEBAR_EASING}`,
          }}
        >
          {videoPlayerRef.current?.videoRef && (
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: SIDEBAR_WIDTH_VAR,
                height: playerRowHeight,
                pointerEvents: 'none',
                overflow: 'clip',
                overflowClipMargin: `${AMBIENT_CLIP_MARGIN}px`,
                zIndex: 0,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                containerType: 'size',
              }}
            >
              <Box
                sx={{
                  width: getFittedWidth(DEFAULT_VIDEO_ASPECT_RATIO),
                  height: 'auto',
                  aspectRatio: DEFAULT_VIDEO_ASPECT_RATIO.toFixed(4),
                  position: 'relative',
                }}
              >
                <AmbientLight
                  videoRef={videoPlayerRef.current.videoRef}
                  isPlaying={isVideoPlaying}
                  isFullscreen={isPlayerFullscreen}
                  enabled={ambientLightEnabled}
                />
              </Box>
            </Box>
          )}

          <Box
            sx={{
              flexShrink: 0,
              height: playerRowHeight,
              display: 'flex',
              overflow: 'hidden',
              position: 'relative',
              zIndex: 1,
              borderBottom: `1px solid ${customColors.lineColor}`,
              containerType: 'size',
            }}
          >
            <Box
              sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
                width: `calc(100% - ${SIDEBAR_WIDTH_VAR})`,
                height: '100%',
                minHeight: `${MIN_VIDEO_AREA_HEIGHT}px`,
                justifyContent: 'flex-start',
                alignItems: 'center',
                overflow: 'hidden',
                zIndex: 0,
                containerType: 'size',
              }}
            >
              <Box
                sx={{
                  width: getFittedWidth(DEFAULT_VIDEO_ASPECT_RATIO),
                  height: 'auto',
                  aspectRatio: DEFAULT_VIDEO_ASPECT_RATIO.toFixed(4),
                  position: 'relative',
                  borderRadius: PLAYER_BORDER_RADIUS,
                  overflow: 'hidden',
                  zIndex: 1,
                }}
              >
                <ErrorBoundary title="Произошла ошибка в плеере">
                  {show404 && (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: BLACK_SHORT,
                        color: WHITE,
                        textAlign: 'center',
                        zIndex: 10,
                      }}
                    >
                      <Typography
                        variant="h1"
                        sx={{
                          fontSize: '120px',
                          fontWeight: 'bold',
                          color: customColors.accentSoftColor,
                        }}
                      >
                        404
                      </Typography>
                      <Typography
                        variant="h4"
                        color={TEXT_PRIMARY}
                        sx={{
                          marginBottom: 1,
                        }}
                      >
                        Видео не найдено
                      </Typography>
                    </Box>
                  )}

                  {kodikError && (
                    <Box
                      sx={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: BLACK_SHORT,
                        color: WHITE,
                        textAlign: 'center',
                        zIndex: 10,
                        gap: 2,
                      }}
                    >
                      <Typography
                        variant="h4"
                        sx={{
                          color: customColors.accentSoftColor,
                          fontWeight: 'bold',
                        }}
                      >
                        Ошибка Kodik
                      </Typography>
                      <Typography variant="body1" color={TEXT_PRIMARY}>
                        Не удалось получить ссылку на видео. Сервис недоступен
                        или превышено время ожидания.
                      </Typography>
                      <Box
                        component="button"
                        onClick={refreshPlayer}
                        sx={{
                          mt: 1,
                          px: 3,
                          py: 1,
                          backgroundColor: customColors.secondaryColor,
                          color: customColors.onAccentColor,
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          cursor: 'pointer',
                          '&:hover': {
                            backgroundColor: customColors.accentHoverColor,
                          },
                        }}
                      >
                        Повторить
                      </Box>
                    </Box>
                  )}

                  <Box
                    sx={{
                      width: '100%',
                      height: '100%',
                      visibility: show404 || kodikError ? 'hidden' : 'visible',
                    }}
                  >
                    <VideoPlayer
                      ref={videoPlayerRef}
                      onError={handleVideoError}
                      animeId={currentAnimeId}
                      episodeName={selectedEpisode ? selectedEpisode.name : ''}
                      episodes={episodes}
                      currentEpisodeIndex={currentEpisodeIndex}
                      onEpisodeSelect={handleEpisodeClick}
                      onEpisodeSelectWithAutoplay={
                        handleEpisodeClickWithAutoplay
                      }
                      onPlayingChange={setIsVideoPlaying}
                      onControlsVisibilityChange={setControlsVisible}
                      onAnimeInfoLoaded={handleAnimeInfoLoaded}
                      initialTimecode={initialTimecode}
                      onTimecodeApplied={() => {
                        log.debug('Timecode applied successfully, clearing...');
                        setInitialTimecode(null);
                      }}
                      onSaveBookmark={handleSaveBookmark}
                      hasBookmark={
                        offlineMode
                          ? episodes[currentEpisodeIndex]?.id ===
                            bookmarkedEpisodeId
                          : hasBookmark
                      }
                      bookmarkTime={
                        episodes[currentEpisodeIndex]?.id ===
                        bookmarkedEpisodeId
                          ? bookmarkTime
                          : null
                      }
                      bookmarkedEpisodeId={bookmarkedEpisodeId}
                      autoplayEnabled={autoplayEnabled}
                      onAutoplayChange={handleAutoplayChange}
                      ambientLightEnabled={ambientLightEnabled}
                      onAmbientLightChange={handleAmbientLightChange}
                      selectedPlayer={selectedPlayer}
                      timecode={selectedPlayer?.timecode || []}
                      sidebarCollapsed={sidebarCollapsed}
                      onSidebarToggle={handleSidebarToggle}
                      onOpenDownloadManager={() => setShowDownloadManager(true)}
                      onToggleChronology={
                        relatedAnime.length > 0
                          ? handleToggleChronology
                          : undefined
                      }
                      downloadManagerOpen={showDownloadManager}
                      offlineMode={offlineMode}
                    />
                  </Box>
                </ErrorBoundary>
              </Box>
            </Box>

            <Box
              sx={{
                position: 'relative',
                zIndex: 2,
                alignSelf: 'stretch',
                height: '100%',
              }}
            >
              <PlayerSidebar
                offlineMode={offlineMode}
                players={players}
                selectedPlayer={selectedPlayer}
                selectedPlayerType={selectedPlayerType}
                loading={episodesLoading || playersLoading}
                onPlayerSelect={selectPlayer}
                onPlayerTypeSelect={setSelectedPlayerType}
                isCollapsed={sidebarCollapsed}
              />
            </Box>
          </Box>

          <Box
            sx={{
              position: 'relative',
              zIndex: 3,
              flexShrink: 0,
              mb: offlineMode ? 0 : `${PLAYER_CONTENT_GAP}px`,
            }}
          >
            <EpisodeSlider
              episodes={episodes}
              currentEpisodeIndex={currentEpisodeIndex}
              onEpisodeSelect={handleEpisodeClick}
              bookmarkedEpisodeId={bookmarkedEpisodeId}
            />
          </Box>

          {!offlineMode && (
            <Box
              aria-hidden
              sx={{
                position: 'absolute',
                inset: 0,
                zIndex: 4,
                pointerEvents: 'none',
                backgroundColor: customColors.blackColor,
                animation: 'playerCoverDim linear both',
                animationTimeline: 'scroll(nearest block)',
                animationRange: `${coverRange.start} ${coverRange.end}`,
                '@keyframes playerCoverDim': {
                  from: { opacity: 0 },
                  to: { opacity: PLAYER_COVER_DIM_OPACITY },
                },
              }}
            />
          )}
        </Box>

        {!offlineMode && (
          <Box
            sx={{
              position: 'relative',
              zIndex: 1,
              display: 'flow-root',
              minHeight: `calc(100vh - ${TOOLBAR_HEIGHT}px)`,
              marginTop: `${PLAYER_SHEET_OFFSET}px`,
              backgroundColor: customColors.pageColor,
              borderTop: `1px solid ${customColors.borderColor}`,
              borderTopLeftRadius: PLAYER_SHEET_RADIUS,
              borderTopRightRadius: PLAYER_SHEET_RADIUS,
            }}
          >
            {relatedAnime.length > 0 && (
              <RelatedSection
                key={currentAnimeId}
                currentSlug={currentAnimeId}
                shikimoriId={
                  shikimori?.slug === currentAnimeId ? shikimori.id : undefined
                }
                relatedAnime={relatedAnime}
                onAnimeClick={handleRelatedAnimeClick}
                onOpenUrl={handleOpenPage}
                expanded={chronologyExpanded}
                onExpandedChange={setChronologyExpanded}
              />
            )}

            {selectedEpisode && (
              <CommentsSection
                episodeId={selectedEpisode.id}
                animeSlug={currentAnimeId}
                scrollContainerId="player-page-scroll-container"
              />
            )}
          </Box>
        )}

        {!offlineMode && (
          <ScrollToTopButton
            threshold={400}
            scrollContainerId="player-page-scroll-container"
            hidden={chronologyExpanded}
          />
        )}
      </Box>

      <PlayerEntrySplash
        key={currentAnimeId}
        loading={
          !show404 &&
          !kodikError &&
          (!bookmarkChecked || episodesLoading || playersLoading)
        }
      />

      <DownloadManagerDialog
        open={showDownloadManager}
        onClose={() => setShowDownloadManager(false)}
        animeId={currentAnimeId}
        animeTitle={currentAnimeId}
        episodes={offlineMode ? [] : episodes}
        players={offlineMode ? [] : players}
        initialTab={offlineMode ? 2 : 0}
        onPlayOffline={onPlayOffline}
      />
    </Box>
  );
}

PlayerPageContent.defaultProps = {
  onHome: undefined,
  onNavigateToUrl: undefined,
  offlineMode: false,
  initialEpisodeId: undefined,
  onPlayOffline: undefined,
};

/** Перезагружает страницу плеера, сохраняя выбранную серию. */
function PlayerPage({ initialEpisodeId, ...props }: PlayerPageProps) {
  const [refresh, setRefresh] = useState<{
    revision: number;
    episodeId?: number;
  }>({ revision: 0 });

  return (
    <PlayerPageContent
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
      key={refresh.revision}
      initialEpisodeId={refresh.episodeId ?? initialEpisodeId}
      onRefreshPage={(episodeId) =>
        setRefresh((previous) => ({
          revision: previous.revision + 1,
          episodeId: episodeId ?? previous.episodeId,
        }))
      }
    />
  );
}

PlayerPage.defaultProps = PlayerPageContent.defaultProps;

export default PlayerPage;
