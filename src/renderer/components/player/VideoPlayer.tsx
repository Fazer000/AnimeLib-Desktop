import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
  useMemo,
} from 'react';
import 'shaka-player/dist/controls.css';
import {
  Alert,
  Box,
  CircularProgress,
  Snackbar,
  Typography,
  useTheme,
} from '@mui/material';
import { Pause, PictureInPicture2, Play } from '../icons';
import {
  Player,
  KodikVideoLinks,
  AnimeInfo,
  animeApi,
} from '../../api/animeApi';
import VideoControls from './VideoControls';
import ControlsEpisodeSlider from './ControlsEpisodeSlider';
import SubtitlesOverlay from './SubtitlesOverlay';
import AnimeInfoComponent from './AnimeInfo';
import EpisodeNavigationHint from './EpisodeNavigationHint';
import NextEpisodeNotification from './NextEpisodeNotification';
import LetterboxGlow from './LetterboxGlow';
import UpscaleLayer from './UpscaleLayer';
import type { UpscaleControls } from './settings/types';
import { useUpscaleSettings } from '../../hooks/useUpscaleSettings';
import useUpscaleSupport from '../../hooks/useUpscaleSupport';
import {
  SkipManager,
  VideoPlayerController,
  VideoState,
  QualityOption,
  QualityModeState,
  UIStateManager,
  UIState,
  PlaybackTimeStore,
  AutoplayManager,
  SegmentManager,
  TimeCodeSegment,
  SubtitleTrack,
  SubtitlesSettings,
  AmbientLightManager,
} from '../../services/player';
import {
  PLAYER_BORDER_RADIUS,
  PLAYER_FULLSCREEN_RADIUS,
  PLAYER_CENTER_ICON_FONT_SIZE,
  PLAYER_CENTER_ICON_SIZE,
  PLAYER_PLAY_GLYPH_OFFSET,
  PLAYER_EPISODES_VISIBLE_BY_DEFAULT,
  PLAYER_FULLSCREEN_EASING,
  PLAYER_FULLSCREEN_TRANSITION,
  SUBTITLES_DEFAULT_SETTINGS,
  SUBTITLES_Z_INDEX,
  PLAYER_PIP_ICON_SIZE,
  PLAYER_TYPE_KODIK,
  UPSCALE_COVERED_VIDEO_OPACITY,
  QUALITY_SWITCH_FRAME_TIMEOUT_MS,
  QUALITY_SWITCH_SPINNER_DELAY_MS,
} from '../../../constants';
import { getSiteOrigin } from '../../utils/urlHelpers';
import { useMediaSession } from './hooks/useMediaSession';
import useImageWithReferer from '../../hooks/useImageWithReferer';
import { buildMediaMetadata } from '../../utils/mediaMetadata';
import { useWheelVolume } from './hooks/useWheelVolume';
import { useFullscreenPhase } from './hooks/useFullscreenPhase';
import { usePlayerSegments } from './hooks/usePlayerSegments';
import useKodikTimecodes from './hooks/useKodikTimecodes';
import mergeDownloadTimecodes from '../../utils/downloadTimecodes';
import { useThumbnailPrecache } from './hooks/useThumbnailPrecache';
import { useNextEpisodeFlow } from './hooks/useNextEpisodeFlow';
import { offlineCatalog } from '../../services/offline';
import {
  SubtitleCue,
  SubtitleStyleSettings,
} from '../../utils/subtitleHelpers';

import { createLogger } from '../../../shared/logger';
import { captureVideoFrame, waitForVideoFrame } from '../../utils/videoFrame';
import { BLACK_SHORT } from '../../theme/palette';

const log = createLogger('VideoPlayer');

interface TimeCode {
  type: 'opening' | 'ending' | 'compilation' | 'splashScreen';
  from: number;
  to: number;
}

const EMPTY_TIMECODE: TimeCode[] = [];
const PLAYER_STATUS_LAYER_Z_INDEX = 799;

interface VideoPlayerProps {
  onError: (error: string) => void;
  animeId: string;
  episodeName: string;
  episodes: Array<{ id: number; number: string; name: string }>;
  currentEpisodeIndex: number;
  onEpisodeSelect: (index: number) => void;
  // eslint-disable-next-line react/require-default-props
  onEpisodeSelectWithAutoplay?: (index: number) => void;
  // eslint-disable-next-line react/require-default-props
  initialTimecode?: number | null;
  // eslint-disable-next-line react/require-default-props
  onTimecodeApplied?: () => void;
  // eslint-disable-next-line react/require-default-props
  onSaveBookmark?: (episodeId: number, currentTime: number) => void;
  // eslint-disable-next-line react/require-default-props
  hasBookmark?: boolean;
  // eslint-disable-next-line react/require-default-props
  bookmarkTime?: number | null;
  // eslint-disable-next-line react/require-default-props
  bookmarkedEpisodeId?: number | null;
  // eslint-disable-next-line react/require-default-props
  autoplayEnabled?: boolean;
  // eslint-disable-next-line react/require-default-props
  onAutoplayChange?: (enabled: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  selectedPlayer?: {
    id: number;
    player: string;
    team: {
      name: string;
    };
  } | null;
  // eslint-disable-next-line react/require-default-props
  timecode?: TimeCode[];
  // eslint-disable-next-line react/require-default-props
  sidebarCollapsed?: boolean;
  // eslint-disable-next-line react/require-default-props
  onSidebarToggle?: () => void;
  // eslint-disable-next-line react/require-default-props
  onOpenDownloadManager?: () => void;
  // eslint-disable-next-line react/require-default-props
  onToggleChronology?: () => void;
  // eslint-disable-next-line react/require-default-props
  downloadManagerOpen?: boolean;
  // eslint-disable-next-line react/require-default-props
  // eslint-disable-next-line react/require-default-props
  ambientLightEnabled?: boolean;
  // eslint-disable-next-line react/require-default-props
  onAmbientLightChange?: (enabled: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  offlineMode?: boolean;
  // eslint-disable-next-line react/require-default-props
  onPlayingChange?: (isPlaying: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  onControlsVisibilityChange?: (visible: boolean) => void;
  // eslint-disable-next-line react/require-default-props
  onAnimeInfoLoaded?: (info: AnimeInfo | null) => void;
}

interface VideoPlayerRef {
  cancelSourceLoad: () => Promise<void>;
  loadPlayer: (
    player: Player,
    kodikLinks?: KodikVideoLinks | null,
    isFromHint?: boolean,
  ) => void;
  clearPlayer: () => void;
  destroyPlayer: () => void;
  seekTo: (time: number) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

/** Видеоплеер */
const VideoPlayer = forwardRef<VideoPlayerRef, VideoPlayerProps>(
  (
    {
      onError,
      animeId,
      episodeName,
      episodes,
      currentEpisodeIndex,
      onEpisodeSelect,
      onEpisodeSelectWithAutoplay,
      initialTimecode = null,
      onTimecodeApplied,
      onSaveBookmark,
      hasBookmark = false,
      bookmarkTime = null,
      bookmarkedEpisodeId = null,
      autoplayEnabled = false,
      onAutoplayChange,
      selectedPlayer = null,
      timecode = EMPTY_TIMECODE,
      sidebarCollapsed = false,
      onSidebarToggle,
      onOpenDownloadManager,
      onToggleChronology,
      downloadManagerOpen = false,
      ambientLightEnabled = true,
      onAmbientLightChange,
      offlineMode = false,
      onPlayingChange,
      onControlsVisibilityChange,
      onAnimeInfoLoaded,
    },
    ref,
  ) => {
    const { customColors } = useTheme().palette;
    const videoRef = useRef<HTMLVideoElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const controllerRef = useRef<VideoPlayerController | null>(null);
    const sourceLoadRef = useRef(0);
    const pendingLoadRef = useRef<{
      player: Player;
      kodikLinks?: KodikVideoLinks | null;
      isFromHint?: boolean;
    } | null>(null);
    const isPlayingRef = useRef<boolean>(false);
    const toggleChronologyRef = useRef(onToggleChronology);
    toggleChronologyRef.current = onToggleChronology;

    const [isControllerReady, setIsControllerReady] = useState<boolean>(false);
    const [currentPlayerData, setCurrentPlayerData] = useState<Player | null>(
      null,
    );
    const [animeInfo, setAnimeInfo] = useState<AnimeInfo | null>(null);

    const [videoState, setVideoState] = useState<VideoState>({
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      buffered: 0,
      volume: 1,
      isMuted: false,
      playbackRate: 1,
      isBuffering: false,
      isPictureInPicture: false,
    });

    const [timeStore] = useState(() => new PlaybackTimeStore());

    const thumbnailManager = isControllerReady
      ? (controllerRef.current?.getThumbnailManager() ?? null)
      : null;

    const [hasStartedPlayback, setHasStartedPlayback] =
      useState<boolean>(false);

    const upscale = useUpscaleSettings();
    const upscaleSupported = useUpscaleSupport();
    const [upscaleCovering, setUpscaleCovering] = useState<boolean>(false);
    const [letterboxActive, setLetterboxActive] = useState<boolean>(false);
    const frozenFrameRef = useRef<HTMLCanvasElement | null>(null);
    const [frameFrozen, setFrameFrozen] = useState<boolean>(false);
    const [slowSwitch, setSlowSwitch] = useState<boolean>(false);

    useEffect(() => {
      if (!frameFrozen) {
        setSlowSwitch(false);
        return undefined;
      }

      const timer = window.setTimeout(
        () => setSlowSwitch(true),
        QUALITY_SWITCH_SPINNER_DELAY_MS,
      );
      return () => window.clearTimeout(timer);
    }, [frameFrozen]);
    const upscaleControls = useMemo<UpscaleControls>(
      () => ({
        supported: upscaleSupported,
        mode: upscale.mode,
        activePreset: upscale.activePreset,
        failed: upscale.failed,
        showStats: upscale.showStats,
        allowNativeResolution: upscale.allowNativeResolution,
        onModeChange: upscale.setMode,
        onShowStatsChange: upscale.setShowStats,
        onAllowNativeResolutionChange: upscale.setAllowNativeResolution,
      }),
      [
        upscaleSupported,
        upscale.mode,
        upscale.activePreset,
        upscale.failed,
        upscale.showStats,
        upscale.allowNativeResolution,
        upscale.setMode,
        upscale.setShowStats,
        upscale.setAllowNativeResolution,
      ],
    );

    const [qualityOptions, setQualityOptions] = useState<QualityOption[]>([]);
    const [selectedQuality, setSelectedQuality] = useState<string>('');
    const [qualityMode, setQualityMode] = useState<QualityModeState>({
      auto: true,
      available: true,
      reason: null,
    });
    const autoQualitySwitchRef = useRef<(quality: string) => void>(() => {});
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const isVideoPending =
      Boolean(currentPlayerData) && (isLoading || videoState.isBuffering);

    const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
    const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
    const [subtitleSettings, setSubtitleSettings] = useState<SubtitlesSettings>(
      SUBTITLES_DEFAULT_SETTINGS,
    );

    const [uiState, setUIState] = useState<UIState>({
      showControls: true,
      isFullscreen: false,
      showCenterIcon: false,
      hoverTime: null,
      isMenuOpen: false,
      showEpisodesList: PLAYER_EPISODES_VISIBLE_BY_DEFAULT,
    });
    const [uiStateManager] = useState(
      () =>
        new UIStateManager({
          onStateChange: (state) => setUIState(state),
        }),
    );
    const controlsVisible = uiState.showControls || isVideoPending;

    const [autoplayManager] = useState(
      () =>
        new AutoplayManager({
          enabled: autoplayEnabled,
          onEpisodeChange: onEpisodeSelect,
        }),
    );

    const [currentSegment, setCurrentSegment] = useState<TimeCode | null>(null);
    const [segmentManager] = useState(
      () =>
        new SegmentManager({
          onSegmentChange: (segment) => setCurrentSegment(segment),
          onSkipSegment: (time) => controllerRef.current?.seekTo(time),
        }),
    );

    const timecodeAppliedRef = useRef<boolean>(false);

    const [skipManager] = useState(() => new SkipManager());
    const [skipTime, setSkipTime] = useState(skipManager.getSkipTime());

    const [sourceNotice, setSourceNotice] = useState<{
      text: string;
      severity: 'info' | 'warning';
    } | null>(null);

    useEffect(() => {
      const initController = async () => {
        if (!videoRef.current || !containerRef.current) {
          log.error('Video or container ref not ready');
          return;
        }

        log.debug('Initializing controller...');

        const initialSkipTime = skipManager.getSkipTime();
        log.debug('Initial skip time from storage:', initialSkipTime);

        const controller = new VideoPlayerController({
          onError: (error) => {
            if (offlineMode) {
              setSourceNotice({
                text: 'Не удалось открыть скачанную серию. Проверьте, доступен ли файл на диске.',
                severity: 'warning',
              });
            } else {
              onError?.(error);
            }
          },
          onLoadingChange: setIsLoading,
          onStateChange: (updates) => {
            setVideoState((prev) => ({ ...prev, ...updates }));
          },
          onTimeUpdate: (currentTime, buffered) =>
            timeStore.set(currentTime, buffered),
          onQualityOptionsChange: setQualityOptions,
          onSelectedQualityChange: setSelectedQuality,
          onQualityModeChange: setQualityMode,
          onAutoQualitySwitch: (quality) =>
            autoQualitySwitchRef.current(quality),
          onSubtitleTracksChange: setSubtitleTracks,
          onSubtitleCuesChange: setSubtitleCues,
          onSubtitleSettingsChange: setSubtitleSettings,
          onKeyPress: () => {
            uiStateManager.showPlayerControls();
            uiStateManager.startAutoHide(isPlayingRef.current);
          },
          onPlayPause: () => {
            uiStateManager.showPlayPauseIcon();
          },
          onSkipForward: (seconds: number) => {
            controllerRef.current?.getStateManager().skip(seconds);
          },
          skipTime: initialSkipTime,
          onToggleEpisodes: () => {
            uiStateManager.toggleEpisodesList();
          },
          onToggleChronology: () => toggleChronologyRef.current?.(),
          onOfflineSourceLost: (recovered: boolean) =>
            setSourceNotice(
              recovered
                ? {
                    text: 'Скачанный файл удалён — воспроизведение продолжено с онлайн-источника',
                    severity: 'info',
                  }
                : {
                    text: 'Скачанный файл недоступен — воспроизведение остановлено',
                    severity: 'warning',
                  },
            ),
          autoplayManager,
        });

        const success = await controller.initialize(
          videoRef.current,
          containerRef.current,
        );

        if (success) {
          controllerRef.current = controller;
          setSubtitleSettings(controller.getSubtitlesManager().getSettings());
          setIsControllerReady(true);
          log.debug('Controller initialized successfully');
        } else {
          log.error('Controller initialization failed');
          setIsControllerReady(false);
        }
      };

      initController();

      return () => {
        uiStateManager.destroy();
        autoplayManager.destroy();
        segmentManager.destroy();

        if (controllerRef.current) {
          controllerRef.current.destroy();
          controllerRef.current = null;
        }
        setIsControllerReady(false);
      };
    }, [
      onError,
      offlineMode,
      skipManager,
      uiStateManager,
      autoplayManager,
      segmentManager,
      timeStore,
    ]);

    useEffect(() => {
      if (controllerRef.current) {
        const keyboardManager = controllerRef.current.getKeyboardManager();
        if (keyboardManager) {
          keyboardManager.updateConfig({ skipTime });
        }
      }
    }, [skipTime]);

    useEffect(() => {
      if (
        isControllerReady &&
        pendingLoadRef.current &&
        controllerRef.current
      ) {
        const { player, kodikLinks, isFromHint } = pendingLoadRef.current;
        pendingLoadRef.current = null;

        log.debug('Processing pending load:', player.team.name, player.player);

        setCurrentPlayerData(player);

        controllerRef.current
          .loadPlayer({
            player,
            kodikLinks: kodikLinks || null,
            initialTimecode: initialTimecode || undefined,
            isFromHint: isFromHint || false,
            episodeId: episodes[currentEpisodeIndex]?.id,
            animeId: animeInfo?.id,
            offlineAnimeId: offlineMode ? animeId : undefined,
          })
          .catch((error) => {
            log.error('Error in pending load:', error);
          });
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isControllerReady]);

    useEffect(() => {
      if (!animeId) {
        return;
      }

      if (offlineMode) {
        setAnimeInfo(offlineCatalog.getAnimeInfo(animeId));
        return;
      }

      const loadAnimeInfo = async () => {
        try {
          const response = await animeApi.getAnimeInfo(animeId);
          setAnimeInfo(response.data);
          onAnimeInfoLoaded?.(response.data);
        } catch (error) {
          log.error('Failed to load anime info:', error);
          onAnimeInfoLoaded?.(null);
        }
      };

      loadAnimeInfo();
    }, [animeId, offlineMode, onAnimeInfoLoaded]);

    useEffect(() => {
      timecodeAppliedRef.current = false;
    }, [currentPlayerData]);

    const {
      showNotification: showNextEpisodeNotification,
      cancel: handleNextEpisodeCancel,
      playNow: handleNextEpisodePlayNow,
    } = useNextEpisodeFlow({
      videoRef,
      autoplayManager,
      autoplayEnabled,
      currentEpisodeIndex,
      episodeCount: episodes.length,
      currentPlayerData,
      initialTimecode,
      timecodeAppliedRef,
      onEpisodeSelect,
      onEpisodeSelectWithAutoplay,
    });

    const fullscreenAnimation = useFullscreenPhase(
      uiStateManager,
      uiState.isFullscreen,
      isPlayingRef,
    );

    const sourceTimecode =
      qualityOptions.find((option) => option.value === selectedQuality)
        ?.timecode ?? timecode;
    const kodikTimecode = useKodikTimecodes(
      !offlineMode && currentPlayerData?.player === PLAYER_TYPE_KODIK
        ? currentPlayerData.src
        : undefined,
    );
    const playbackTimecode = useMemo(
      () =>
        kodikTimecode?.length
          ? mergeDownloadTimecodes(sourceTimecode, kodikTimecode)
          : sourceTimecode,
      [sourceTimecode, kodikTimecode],
    );

    usePlayerSegments(
      segmentManager,
      playbackTimecode as TimeCodeSegment[],
      videoState.duration,
      timeStore,
    );

    useThumbnailPrecache(thumbnailManager, videoState.duration);

    useEffect(() => {
      isPlayingRef.current = videoState.isPlaying;
      onPlayingChange?.(videoState.isPlaying);
      uiStateManager.startAutoHide(videoState.isPlaying);

      return () => {
        uiStateManager.stopAutoHide();
      };
    }, [videoState.isPlaying, uiStateManager, onPlayingChange]);

    useEffect(() => {
      onControlsVisibilityChange?.(controlsVisible);
    }, [controlsVisible, onControlsVisibilityChange]);

    useEffect(() => {
      if (videoState.isPlaying) {
        setHasStartedPlayback(true);
      }
    }, [videoState.isPlaying]);

    useEffect(() => {
      setHasStartedPlayback(false);
    }, [currentEpisodeIndex, currentPlayerData]);

    useImperativeHandle(
      ref,
      () => ({
        cancelSourceLoad: async () => {
          sourceLoadRef.current += 1;
          pendingLoadRef.current = null;
          setCurrentPlayerData(null);
          await controllerRef.current?.cancelSourceLoad();
        },
        loadPlayer: async (
          player: Player,
          kodikLinks?: KodikVideoLinks | null,
          isFromHint?: boolean,
        ) => {
          sourceLoadRef.current += 1;
          const token = sourceLoadRef.current;
          if (!controllerRef.current || !isControllerReady) {
            log.debug(
              'Controller not ready yet, queueing load:',
              player.team.name,
            );
            pendingLoadRef.current = { player, kodikLinks, isFromHint };
            return;
          }

          log.debug(
            'Loading player:',
            player.team.name,
            player.player,
            'isFromHint:',
            isFromHint || false,
          );

          const siteUrl = getSiteOrigin();
          const bearerToken = localStorage.getItem('animeLibAuthToken');

          let authToken: string | undefined;
          if (bearerToken) {
            try {
              const tokenData = JSON.parse(bearerToken);
              if (tokenData.access_token) {
                authToken = tokenData.access_token;
              }
            } catch (error) {
              log.error('Error parsing auth token:', error);
            }
          }

          if (window.electron?.electronAPI?.setupVideoHeaders) {
            try {
              await window.electron.electronAPI.setupVideoHeaders(
                siteUrl,
                authToken,
              );
              log.debug('Video headers setup complete');
            } catch (error) {
              log.error('Error setting up video headers:', error);
            }
          }

          if (token !== sourceLoadRef.current || !controllerRef.current) return;
          setCurrentPlayerData(player);

          const currentEpisode = episodes[currentEpisodeIndex];
          const episodeId = currentEpisode?.id;

          await controllerRef.current.loadPlayer({
            player,
            kodikLinks: kodikLinks || null,
            initialTimecode: initialTimecode || undefined,
            isFromHint: isFromHint || false,
            episodeId,
            animeId: animeInfo?.id,
            offlineAnimeId: offlineMode ? animeId : undefined,
          });

          if (token === sourceLoadRef.current && initialTimecode !== null) {
            timecodeAppliedRef.current = true;
            log.debug(
              `Timecode ${initialTimecode}s will be applied by controller`,
            );
            if (onTimecodeApplied) {
              onTimecodeApplied();
            }
          }
        },

        clearPlayer: () => {
          sourceLoadRef.current += 1;
          log.debug('Clearing player');
          controllerRef.current?.clearPlayer();
          setCurrentPlayerData(null);
          pendingLoadRef.current = null;
        },

        destroyPlayer: async () => {
          sourceLoadRef.current += 1;
          log.debug('Destroying player (but keeping controller)');
          controllerRef.current?.clearPlayer();
          setCurrentPlayerData(null);
          pendingLoadRef.current = null;
        },

        seekTo: (time: number) => {
          log.debug('Seeking to time:', time);
          controllerRef.current?.seekTo(time);
        },

        videoRef,
      }),
      [
        isControllerReady,
        episodes,
        currentEpisodeIndex,
        initialTimecode,
        animeInfo?.id,
        offlineMode,
        animeId,
        onTimecodeApplied,
      ],
    );

    const handleTogglePlay = useCallback(() => {
      controllerRef.current?.getStateManager().togglePlay();
    }, []);

    const handleVolumeChange = useCallback((vol: number) => {
      controllerRef.current?.getStateManager().setVolume(vol);
    }, []);

    useWheelVolume({
      containerRef,
      enabled: uiState.isFullscreen,
      volume: videoState.volume,
      isMuted: videoState.isMuted,
      onVolumeChange: handleVolumeChange,
      onActivity: () => {
        uiStateManager.showPlayerControls();
        uiStateManager.startAutoHide(isPlayingRef.current);
      },
    });

    const handleToggleMute = useCallback(() => {
      controllerRef.current?.getStateManager().toggleMute();
    }, []);

    const handleToggleFullscreen = useCallback(async () => {
      await controllerRef.current?.toggleFullscreen();
    }, []);

    const handleTogglePictureInPicture = useCallback(async () => {
      await controllerRef.current?.togglePictureInPicture();
    }, []);

    const handlePlaybackRateChange = useCallback((rate: number) => {
      controllerRef.current?.getStateManager().setPlaybackRate(rate);
    }, []);

    /** Смена качества под застывшим кадром */
    const switchUnderFrozenFrame = useCallback(
      async (
        run: (beforeSwitch: () => void) => Promise<boolean> | undefined,
      ) => {
        const video = videoRef.current;
        const canvas = frozenFrameRef.current;
        let frozen = false;
        let switchTime = 0;
        let wasPlaying = false;

        const switched = await run(() => {
          switchTime = video?.currentTime ?? 0;
          wasPlaying = Boolean(video && !video.paused);
          frozen = Boolean(video && canvas && captureVideoFrame(video, canvas));
          if (frozen && canvas) canvas.style.visibility = 'visible';
          if (frozen && video) AmbientLightManager.hold(video, true);
          if (!frozen) log.warn('Quality switch: frame capture failed');
          setFrameFrozen(frozen);
        });

        if (frozen && switched && video) {
          await waitForVideoFrame(
            video,
            switchTime,
            wasPlaying,
            QUALITY_SWITCH_FRAME_TIMEOUT_MS,
          );
        }
        if (canvas) canvas.style.visibility = '';
        if (video) AmbientLightManager.hold(video, false);
        setFrameFrozen(false);
      },
      [],
    );

    const handleQualityChange = useCallback(
      (quality: string) => {
        log.debug('Quality chosen:', quality);
        return switchUnderFrozenFrame((beforeSwitch) =>
          controllerRef.current?.changeQuality(quality, beforeSwitch),
        );
      },
      [switchUnderFrozenFrame],
    );

    autoQualitySwitchRef.current = (quality: string) => {
      switchUnderFrozenFrame((beforeSwitch) =>
        controllerRef.current?.applyAutoQuality(quality, beforeSwitch),
      );
    };

    const handleSkipForward = useCallback((seconds: number) => {
      controllerRef.current?.getStateManager().skip(seconds);
    }, []);

    const handleSubtitleTrackChange = useCallback(
      (trackName: string | null) => {
        controllerRef.current?.getSubtitlesManager().selectTrack(trackName);
      },
      [],
    );

    const handleSubtitleSettingsChange = useCallback(
      (patch: Partial<SubtitleStyleSettings>) => {
        controllerRef.current?.getSubtitlesManager().updateSettings(patch);
      },
      [],
    );

    const handleProgressMouseMove = useCallback(
      (event: React.MouseEvent<HTMLDivElement>) => {
        if (videoState.duration > 0) {
          const rect = event.currentTarget.getBoundingClientRect();
          const percent = (event.clientX - rect.left) / rect.width;
          const time = percent * videoState.duration;
          uiStateManager.setHoverTime(time);
        }
      },
      [videoState.duration, uiStateManager],
    );

    const handleProgressMouseLeave = useCallback(() => {
      uiStateManager.setHoverTime(null);
    }, [uiStateManager]);

    const handleSeek = useCallback((time: number) => {
      controllerRef.current?.seekTo(time);
    }, []);

    const handleSaveBookmark = useCallback(() => {
      if (!onSaveBookmark || episodes.length === 0) {
        return;
      }

      const currentEpisode = episodes[currentEpisodeIndex];
      if (!currentEpisode) {
        log.warn('Cannot save bookmark: no current episode');
        return;
      }

      const currentTime = timeStore.getCurrentTime();

      log.debug('Saving bookmark:', {
        episodeId: currentEpisode.id,
        episodeName: currentEpisode.name,
        currentTime,
      });

      onSaveBookmark(currentEpisode.id, currentTime);
    }, [onSaveBookmark, episodes, currentEpisodeIndex, timeStore]);

    const handlePlayerClick = useCallback(
      (event: React.MouseEvent<HTMLDivElement | HTMLVideoElement>) => {
        const target = event.target as HTMLElement;
        if (
          target.closest('.player-controls') ||
          target.closest('.video-controls')
        ) {
          return;
        }

        const clickTimeout = uiStateManager.getClickTimeout();
        if (clickTimeout) {
          clearTimeout(clickTimeout);
        }

        const newTimeout = setTimeout(() => {
          uiStateManager.showPlayPauseIcon();

          handleTogglePlay();
          uiStateManager.setClickTimeout(null);
        }, 200);

        uiStateManager.setClickTimeout(newTimeout);
      },
      [handleTogglePlay, uiStateManager],
    );

    const handlePlayerDoubleClick = useCallback(
      async (event: React.MouseEvent<HTMLDivElement | HTMLVideoElement>) => {
        const target = event.target as HTMLElement;
        if (
          target.closest('.player-controls') ||
          target.closest('.video-controls')
        ) {
          return;
        }

        uiStateManager.clearClickTimeout();

        await handleToggleFullscreen();
      },
      [handleToggleFullscreen, uiStateManager],
    );

    const handleSkipSegment = useCallback(() => {
      segmentManager.skipCurrentSegment();
    }, [segmentManager]);

    const [autoSkipSettings, setAutoSkipSettings] = useState(() =>
      segmentManager.getSettings(),
    );

    const handleAutoSkipChange = useCallback(
      (settings: {
        skipOpenings: boolean;
        skipEndings: boolean;
        skipCompilations: boolean;
        skipSplashScreens: boolean;
      }) => {
        segmentManager.updateSettings(settings);
        setAutoSkipSettings(segmentManager.getSettings());
      },
      [segmentManager],
    );

    const handleMenuOpenChange = useCallback(
      (isOpen: boolean) => uiStateManager.setMenuOpen(isOpen),
      [uiStateManager],
    );

    const handleShowEpisodesChange = useCallback(
      (show: boolean) => uiStateManager.setShowEpisodesList(show),
      [uiStateManager],
    );

    const handleControlsMouseMove = useCallback(() => {
      uiStateManager.showPlayerControls();
      uiStateManager.startAutoHide(isPlayingRef.current);
    }, [uiStateManager]);

    const handleControlsMouseLeave = useCallback(() => {}, []);

    const coverUrl = useImageWithReferer(animeInfo?.cover?.default);

    const mediaMetadata = useMemo(
      () =>
        animeInfo
          ? buildMediaMetadata({
              title: animeInfo.rus_name || animeInfo.name,
              episodeNumber: episodes[currentEpisodeIndex]?.number ?? '',
              episodeName,
              teamName: selectedPlayer?.team.name ?? '',
              artworkUrl: coverUrl,
            })
          : null,
      [
        animeInfo,
        episodes,
        currentEpisodeIndex,
        episodeName,
        selectedPlayer,
        coverUrl,
      ],
    );

    const handleMediaTogglePlay = useCallback(() => {
      uiStateManager.showPlayPauseIcon();
      handleTogglePlay();
    }, [uiStateManager, handleTogglePlay]);

    useMediaSession({
      isPlaying: videoState.isPlaying,
      currentEpisodeIndex,
      episodeCount: episodes.length,
      onTogglePlay: handleMediaTogglePlay,
      onEpisodeSelect,
      onEpisodeSelectWithAutoplay,
      metadata: mediaMetadata,
    });

    const showInitialPlayButton =
      !!currentPlayerData &&
      !hasStartedPlayback &&
      !videoState.isPlaying &&
      !isLoading &&
      !videoState.isBuffering;
    const showCenterIcon =
      uiState.showCenterIcon && !showInitialPlayButton && !isVideoPending;

    // @ts-ignore
    return (
      <Box
        ref={containerRef}
        sx={{
          position: 'relative',
          width: '100%',
          height: '100%',
          containerType: 'size',
          backgroundColor: uiState.isFullscreen
            ? BLACK_SHORT
            : customColors.primaryColor,
          overflow: 'hidden',
          isolation: letterboxActive ? 'isolate' : 'auto',
          borderRadius: uiState.isFullscreen
            ? PLAYER_FULLSCREEN_RADIUS
            : PLAYER_BORDER_RADIUS,
          cursor: controlsVisible ? 'default' : 'none',
          transition: `border-radius ${PLAYER_FULLSCREEN_TRANSITION}ms ${PLAYER_FULLSCREEN_EASING}`,
          animation: fullscreenAnimation,
          '@keyframes playerFullscreenEnter': {
            from: { opacity: 0.4, transform: 'scale(0.97)' },
            to: { opacity: 1, transform: 'scale(1)' },
          },
          '@keyframes playerFullscreenExit': {
            from: { opacity: 0.4, transform: 'scale(1.03)' },
            to: { opacity: 1, transform: 'scale(1)' },
          },
          '&:hover': {
            '& .player-controls': {
              opacity: 1,
            },
          },
          '& .JASSUB': {
            position: 'relative',
            zIndex: SUBTITLES_Z_INDEX,
          },
        }}
        onMouseMove={() => {
          if (!uiState.showControls) {
            uiStateManager.showPlayerControls();
          }
          uiStateManager.startAutoHide(videoState.isPlaying);
        }}
        onClick={handlePlayerClick}
        onDoubleClick={handlePlayerDoubleClick}
      >
        <AnimeInfoComponent
          animeInfo={animeInfo}
          show={controlsVisible}
          episodeName={episodeName || ''}
          episodeNumber={
            episodes[currentEpisodeIndex]
              ? parseInt(episodes[currentEpisodeIndex].number, 10)
              : 0
          }
          selectedPlayer={selectedPlayer || null}
        />

        {ambientLightEnabled && (
          <LetterboxGlow
            videoRef={videoRef}
            isPlaying={videoState.isPlaying}
            onActiveChange={setLetterboxActive}
          />
        )}

        <video
          ref={videoRef}
          preload="metadata"
          crossOrigin="anonymous"
          playsInline
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            visibility: 'visible',
            backgroundColor: letterboxActive ? 'transparent' : BLACK_SHORT,
            opacity: upscaleCovering ? UPSCALE_COVERED_VIDEO_OPACITY : 1,
            cursor: 'inherit',
            objectFit: 'contain',
          }}
        >
          <track kind="captions" />
        </video>

        <UpscaleLayer
          videoRef={videoRef}
          preset={
            upscale.failed || videoState.isPictureInPicture
              ? null
              : upscale.activePreset
          }
          showStats={upscale.showStats}
          allowNativeResolution={upscale.allowNativeResolution}
          onStats={upscale.reportStats}
          onFailure={upscale.reportFailure}
          onFrameVisibilityChange={setUpscaleCovering}
        />

        <Box
          component="canvas"
          ref={frozenFrameRef}
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            visibility: 'hidden',
          }}
        />

        {videoState.isPictureInPicture && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: BLACK_SHORT,
              pointerEvents: 'none',
            }}
          >
            <PictureInPicture2
              sx={{
                fontSize: PLAYER_PIP_ICON_SIZE,
                color: `rgba(${customColors.onVideoRgb}, 0.35)`,
              }}
            />
          </Box>
        )}

        <SubtitlesOverlay
          cues={subtitleCues}
          timeStore={timeStore}
          settings={subtitleSettings}
        />

        {!currentPlayerData && (
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: customColors.pageColor,
              zIndex: PLAYER_STATUS_LAYER_Z_INDEX,
              pointerEvents: 'none',
            }}
          >
            <Typography
              variant="h6"
              color={customColors.mutedTextColor}
              sx={{ fontFamily: 'Open Sans, sans-serif' }}
            >
              Выберите озвучку для воспроизведения
            </Typography>
          </Box>
        )}

        {isVideoPending && (!frameFrozen || slowSwitch) && (
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `rgba(${customColors.onVideoSurfaceRgb}, 0.7)`,
              zIndex: PLAYER_STATUS_LAYER_Z_INDEX,
              backdropFilter: 'blur(2px)',
              pointerEvents: 'none',
            }}
          >
            <CircularProgress
              aria-label="Загрузка видео"
              size={50}
              sx={{ color: customColors.onVideoColor }}
            />
          </Box>
        )}

        {showInitialPlayButton && (
          <Box
            sx={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 1001,
              width: PLAYER_CENTER_ICON_FONT_SIZE,
              height: PLAYER_CENTER_ICON_FONT_SIZE,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '50%',
              cursor: 'pointer',
              backgroundColor: `rgba(${customColors.onVideoSurfaceRgb}, 0.45)`,
              backdropFilter: 'blur(4px)',
              transition:
                'transform 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease',
              '&:hover': {
                transform: 'translate(-50%, -50%) scale(1.08)',
                backgroundColor: `rgba(${customColors.accentRgb}, 0.35)`,
                boxShadow: `0 0 32px 8px rgba(${customColors.accentRgb}, 0.45)`,
              },
            }}
          >
            <Play
              sx={{
                fontSize: PLAYER_CENTER_ICON_FONT_SIZE,
                color: 'white',
                marginLeft: PLAYER_PLAY_GLYPH_OFFSET,
                filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))',
              }}
            />
          </Box>
        )}

        {showCenterIcon && (
          <Box
            sx={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 1001,
              cursor: 'inherit',
              animation: 'centerIconAnimation 1.2s ease-out',
              '@keyframes centerIconAnimation': {
                '0%': {
                  opacity: 0,
                  transform: 'translate(-50%, -50%) scale(0.3)',
                },
                '15%': {
                  opacity: 1,
                  transform: 'translate(-50%, -50%) scale(1.15)',
                },
                '30%': {
                  transform: 'translate(-50%, -50%) scale(1)',
                },
                '85%': {
                  opacity: 1,
                  transform: 'translate(-50%, -50%) scale(1)',
                },
                '100%': {
                  opacity: 0,
                  transform: 'translate(-50%, -50%) scale(0.8)',
                },
              },
            }}
          >
            <Box
              sx={{
                width: PLAYER_CENTER_ICON_SIZE,
                height: PLAYER_CENTER_ICON_SIZE,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {!videoState.isPlaying ? (
                <Pause
                  sx={{
                    fontSize: PLAYER_CENTER_ICON_FONT_SIZE,
                    color: 'white',
                    filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))',
                  }}
                />
              ) : (
                <Play
                  sx={{
                    fontSize: PLAYER_CENTER_ICON_FONT_SIZE,
                    color: 'white',
                    marginLeft: PLAYER_PLAY_GLYPH_OFFSET,
                    filter: 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3))',
                  }}
                />
              )}
            </Box>
          </Box>
        )}

        <EpisodeNavigationHint
          currentEpisodeIndex={currentEpisodeIndex}
          totalEpisodes={episodes.length}
          onEpisodeSelect={onEpisodeSelectWithAutoplay || onEpisodeSelect}
          showControls={controlsVisible}
          episodes={episodes}
        />

        {showNextEpisodeNotification &&
          currentEpisodeIndex < episodes.length - 1 && (
            <NextEpisodeNotification
              nextEpisodeNumber={episodes[currentEpisodeIndex + 1].number}
              nextEpisodeName={episodes[currentEpisodeIndex + 1].name}
              countdownSeconds={6}
              onCancel={handleNextEpisodeCancel}
              onPlayNow={handleNextEpisodePlayNow}
            />
          )}

        {controlsVisible && (
          <VideoControls
            isPlaying={videoState.isPlaying}
            timeStore={timeStore}
            duration={videoState.duration}
            volume={videoState.volume}
            isMuted={videoState.isMuted}
            isFullscreen={uiState.isFullscreen}
            showControls={controlsVisible}
            onMenuOpenChange={handleMenuOpenChange}
            onSaveBookmark={handleSaveBookmark}
            hasBookmark={hasBookmark}
            bookmarkTime={bookmarkTime}
            qualityOptions={qualityOptions}
            selectedQuality={selectedQuality}
            qualityMode={qualityMode}
            playbackRate={videoState.playbackRate}
            onTogglePlay={handleTogglePlay}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onToggleFullscreen={handleToggleFullscreen}
            onTogglePictureInPicture={handleTogglePictureInPicture}
            onQualityChange={handleQualityChange}
            onPlaybackRateChange={handlePlaybackRateChange}
            onSkipForward={handleSkipForward}
            onSkipTimeChange={setSkipTime}
            subtitleTracks={subtitleTracks}
            subtitleSettings={subtitleSettings}
            onSubtitleTrackChange={handleSubtitleTrackChange}
            onSubtitleSettingsChange={handleSubtitleSettingsChange}
            hasEpisodes={episodes.length > 0}
            autoplayEnabled={autoplayEnabled}
            ambientLightEnabled={ambientLightEnabled}
            onAmbientLightChange={onAmbientLightChange}
            upscaleControls={upscaleControls}
            onAutoplayChange={onAutoplayChange}
            timecode={playbackTimecode}
            currentSegment={currentSegment}
            onSkipSegment={handleSkipSegment}
            showEpisodes={uiState.showEpisodesList}
            onShowEpisodesChange={handleShowEpisodesChange}
            autoSkipSettings={autoSkipSettings}
            onAutoSkipChange={handleAutoSkipChange}
            onMouseMove={handleControlsMouseMove}
            onMouseLeave={handleControlsMouseLeave}
            onProgressMouseMove={handleProgressMouseMove}
            onProgressMouseLeave={handleProgressMouseLeave}
            onSeek={handleSeek}
            hoverTime={uiState.hoverTime}
            thumbnailManager={thumbnailManager}
            sidebarCollapsed={sidebarCollapsed}
            onSidebarToggle={onSidebarToggle}
            onOpenDownloadManager={onOpenDownloadManager}
            downloadManagerOpen={downloadManagerOpen}
          />
        )}

        {uiState.isFullscreen && (
          <ControlsEpisodeSlider
            episodes={episodes}
            currentEpisodeIndex={currentEpisodeIndex}
            showEpisodes={controlsVisible && uiState.showEpisodesList}
            onEpisodeSelect={onEpisodeSelect}
            bookmarkedEpisodeId={bookmarkedEpisodeId}
          />
        )}

        <Snackbar
          open={Boolean(sourceNotice)}
          autoHideDuration={7000}
          onClose={() => setSourceNotice(null)}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        >
          <Alert
            severity={sourceNotice?.severity || 'info'}
            variant="filled"
            onClose={() => setSourceNotice(null)}
            sx={{ fontSize: '0.82rem' }}
          >
            {sourceNotice?.text}
          </Alert>
        </Snackbar>
      </Box>
    );
  },
);

VideoPlayer.displayName = 'VideoPlayer';

export default React.memo(VideoPlayer);
export type { VideoPlayerRef };
