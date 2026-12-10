/// <reference types="@webgpu/types" />
/* eslint-disable no-undef, no-bitwise */
/**
 * Апскейл кадров видео шейдерами Anime4K на WebGPU
 */
import {
  UPSCALE_FRAME_BUDGET_MS,
  UPSCALE_FRAME_WINDOW,
  UPSCALE_WARMUP_FRAMES,
  UpscalePreset,
} from '../../../constants';
import FrameTimeMeter from '../../utils/FrameTimeMeter';
import {
  getCanvasPixelSize,
  PixelSize,
  shouldBypassUpscale,
} from '../../utils/upscaleGeometry';
import { createLogger } from '../../../shared/logger';
import {
  getFrameBudgetMs,
  getFramesPerSecond,
  isFrameInterval,
  isStatsWindowDue,
  isWarmupDone,
} from '../../utils/upscaleStats';
import { isHardwareAdapter } from '../../utils/upscaleMode';
import {
  Anime4KPipelineList,
  createAnime4KChain,
  loadAnime4K,
} from './anime4kChains';

const log = createLogger('UpscaleRenderer');

const READY_HAVE_CURRENT_DATA = 2;

const PRESENT_SHADER = `
struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vert_main(@builtin(vertex_index) index: u32) -> VertexOutput {
  var corners = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  let corner = corners[index];
  var output: VertexOutput;
  output.position = vec4f(corner, 0.0, 1.0);
  output.uv = vec2f((corner.x + 1.0) * 0.5, (1.0 - corner.y) * 0.5);
  return output;
}

@group(0) @binding(0) var frameSampler: sampler;
@group(0) @binding(1) var processed: texture_2d<f32>;

@fragment
fn frag_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  return vec4f(textureSample(processed, frameSampler, uv).rgb, 1.0);
}
`;

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback: (callback: (now: number) => void) => number;
  cancelVideoFrameCallback: (handle: number) => void;
};

export interface UpscaleStats {
  preset: UpscalePreset;
  bypassed: boolean;
  framesPerSecond: number;
  frameTimeMs: number;
  /** Бюджет кадра по частоте видео, мс */
  budgetMs: number;
  overBudgetShare: number;
  sourceSize: PixelSize;
  targetSize: PixelSize;
}

export interface UpscaleRendererOptions {
  onStats?: (stats: UpscaleStats) => void;
  onError?: (error: unknown) => void;
  onFrameVisibilityChange?: (visible: boolean) => void;
}

export default class UpscaleRenderer {
  private device: GPUDevice | null = null;

  private context: GPUCanvasContext | null = null;

  private canvas: HTMLCanvasElement | null = null;

  private video: FrameCallbackVideo | null = null;

  private presentPipeline: GPURenderPipeline | null = null;

  private sampler: GPUSampler | null = null;

  private inputTexture: GPUTexture | null = null;

  private pipelines: Anime4KPipelineList = [];

  private bindGroup: GPUBindGroup | null = null;

  private pipelineKey: string = '';

  private building: Promise<void> | null = null;

  private targetSize: PixelSize = { width: 0, height: 0 };

  private preset: UpscalePreset = 'balanced';

  private allowNativeResolution = false;

  private warmupLeft: number = 0;

  private warmupStartedAt: number = 0;

  private frameHandle: number | null = null;

  private pending: boolean = false;

  private redrawQueued: boolean = false;

  private disposed: boolean = false;

  private framesSinceStats: number = 0;

  private statsWindowStartedAt: number = 0;

  private readonly meter = new FrameTimeMeter(UPSCALE_FRAME_WINDOW);

  /** Промежутки между кадрами видео: из них берётся бюджет кадра */
  private readonly intervals = new FrameTimeMeter(UPSCALE_FRAME_WINDOW);

  private lastVideoFrameAt: number = 0;

  private readonly onStats?: (stats: UpscaleStats) => void;

  private readonly onError?: (error: unknown) => void;

  private readonly onFrameVisibilityChange?: (visible: boolean) => void;

  private frameVisible: boolean = false;

  private sourceGeneration: number = 0;

  private bypassKey: string = '';

  constructor({
    onStats,
    onError,
    onFrameVisibilityChange,
  }: UpscaleRendererOptions = {}) {
    this.onStats = onStats;
    this.onError = onError;
    this.onFrameVisibilityChange = onFrameVisibilityChange;
  }

  private static supportProbe: Promise<boolean> | null = null;

  /**
   * Есть ли в окружении WebGPU (без проверки видеокарты)
   */
  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'gpu' in navigator;
  }

  /**
   * Есть ли аппаратный адаптер WebGPU; запрашивается один раз за сессию
   */
  public static probeSupport(): Promise<boolean> {
    if (!UpscaleRenderer.supportProbe) {
      UpscaleRenderer.supportProbe = UpscaleRenderer.isSupported()
        ? navigator.gpu
            .requestAdapter({ powerPreference: 'high-performance' })
            .then(isHardwareAdapter)
            .catch(() => false)
        : Promise.resolve(false);
    }
    return UpscaleRenderer.supportProbe;
  }

  /**
   * Поднимает устройство WebGPU и начинает обрабатывать кадры видео
   */
  public async start(
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
  ): Promise<void> {
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: 'high-performance',
    });
    if (!adapter || !isHardwareAdapter(adapter)) {
      throw new Error('WebGPU hardware adapter is unavailable');
    }

    const device = await adapter.requestDevice();
    if (this.disposed) {
      device.destroy();
      return;
    }

    this.watchDeviceLoss(device);

    const context = canvas.getContext('webgpu');
    if (!context) throw new Error('WebGPU canvas context is unavailable');

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'opaque' });

    const module = device.createShaderModule({ code: PRESENT_SHADER });
    this.presentPipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'vert_main' },
      fragment: { module, entryPoint: 'frag_main', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });

    this.sampler = device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    this.device = device;
    this.context = context;
    this.canvas = canvas;
    this.video = video as FrameCallbackVideo;
    this.applyCanvasSize();

    this.video.addEventListener('seeked', this.requestRedraw);
    this.video.addEventListener('emptied', this.handleSourceReset);
    this.video.addEventListener('loadstart', this.handleSourceReset);
    this.scheduleFrame();
    this.requestRedraw();
    log.debug('Started, format:', format);
  }

  /**
   * Задаёт размер холста в физических пикселях; цепочка перестраивается
   */
  public resize(size: PixelSize): void {
    if (
      size.width === this.targetSize.width &&
      size.height === this.targetSize.height
    ) {
      return;
    }

    this.targetSize = size;
    this.applyCanvasSize();
    this.requestRedraw();
  }

  /**
   * Меняет уровень улучшения; цепочка перестраивается на следующем кадре
   */
  public setPreset(preset: UpscalePreset): void {
    if (preset === this.preset) return;

    this.preset = preset;
    this.requestRedraw();
  }

  /** Перерисовывает кадр с учётом обработки при совпадении с экраном. */
  public setAllowNativeResolution(enabled: boolean): void {
    if (enabled === this.allowNativeResolution) return;

    this.allowNativeResolution = enabled;
    this.requestRedraw();
  }

  /**
   * Останавливает обработку и освобождает видеопамять
   */
  public dispose(): void {
    this.disposed = true;

    if (this.video && this.frameHandle !== null) {
      this.video.cancelVideoFrameCallback(this.frameHandle);
    }
    this.video?.removeEventListener('seeked', this.requestRedraw);
    this.video?.removeEventListener('emptied', this.handleSourceReset);
    this.video?.removeEventListener('loadstart', this.handleSourceReset);

    this.inputTexture?.destroy();
    this.context?.unconfigure();
    this.device?.destroy();

    this.video = null;
    this.canvas = null;
    this.context = null;
    this.device = null;
    this.pipelines = [];
  }

  /** Новый источник видео: прежний обработанный кадр скрывается до первого кадра нового видео */
  private handleSourceReset = (): void => {
    this.sourceGeneration += 1;
    this.intervals.reset();
    this.lastVideoFrameAt = 0;
    this.setFrameVisible(false);
  };

  private setFrameVisible(visible: boolean): void {
    if (visible === this.frameVisible) return;

    this.frameVisible = visible;
    this.onFrameVisibilityChange?.(visible);
  }

  private applyCanvasSize(): void {
    if (!this.canvas || !this.targetSize.width) return;

    this.canvas.width = this.targetSize.width;
    this.canvas.height = this.targetSize.height;
  }

  private async watchDeviceLoss(device: GPUDevice): Promise<void> {
    const info = await device.lost;
    if (!this.disposed) log.warn('GPU device lost:', info.message);
  }

  private scheduleFrame(): void {
    if (this.disposed || !this.video) return;

    this.frameHandle = this.video.requestVideoFrameCallback(this.handleFrame);
  }

  private handleFrame = (now: number): void => {
    const interval = now - this.lastVideoFrameAt;
    if (this.lastVideoFrameAt && isFrameInterval(interval)) {
      this.intervals.push(interval);
    }
    this.lastVideoFrameAt = now;

    this.frameHandle = null;
    this.scheduleFrame();
    this.requestRedraw();
  };

  /**
   * Перерисовывает кадр; запрос во время отрисовки выполняется следом
   */
  private requestRedraw = (): void => {
    if (this.pending) {
      this.redrawQueued = true;
      return;
    }

    this.drawThenDrainQueue();
  };

  private async drawThenDrainQueue(): Promise<void> {
    await this.renderFrame();
    if (this.redrawQueued && !this.disposed) {
      this.redrawQueued = false;
      this.requestRedraw();
    }
  }

  /**
   * Пересобирает цепочку Anime4K под размер кадра и холста
   */
  private async ensurePipelines(): Promise<boolean> {
    const { video } = this;
    if (!video) return false;

    const key = `${this.preset}:${video.videoWidth}x${video.videoHeight}>${this.targetSize.width}x${this.targetSize.height}`;
    if (key === this.pipelineKey) return true;
    if (this.building) return false;

    this.building = this.buildPipelines(key);
    try {
      await this.building;
    } finally {
      this.building = null;
    }

    return key === this.pipelineKey;
  }

  private async buildPipelines(key: string): Promise<void> {
    const { device, video, presentPipeline, sampler } = this;
    if (!device || !video || !presentPipeline || !sampler) {
      return;
    }

    const lib = await loadAnime4K();
    if (this.disposed) return;

    const nativeDimensions = {
      width: video.videoWidth,
      height: video.videoHeight,
    };
    const input = device.createTexture({
      size: [nativeDimensions.width, nativeDimensions.height, 1],
      format: 'rgba16float',
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const chain = createAnime4KChain(lib, this.preset, {
      device,
      inputTexture: input,
      nativeDimensions,
      targetDimensions: { ...this.targetSize },
    });

    this.inputTexture?.destroy();
    this.inputTexture = input;
    this.pipelines = [chain];
    this.bindGroup = device.createBindGroup({
      layout: presentPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: sampler },
        { binding: 1, resource: chain.getOutputTexture().createView() },
      ],
    });
    this.pipelineKey = key;
    this.meter.reset();
    this.framesSinceStats = 0;
    this.warmupLeft = UPSCALE_WARMUP_FRAMES;
    this.warmupStartedAt = performance.now();
    log.debug('Pipeline built:', key);
  }

  /**
   * Копирует текущий кадр, прогоняет цепочку и выводит результат на холст
   */
  private async renderFrame(): Promise<void> {
    const { device, context, video, presentPipeline } = this;
    if (
      !device ||
      !context ||
      !video ||
      !presentPipeline ||
      video.readyState < READY_HAVE_CURRENT_DATA ||
      !video.videoWidth ||
      !this.targetSize.width
    ) {
      return;
    }

    const sourceSize = { width: video.videoWidth, height: video.videoHeight };
    const display = this.allowNativeResolution
      ? getCanvasPixelSize(window.screen, window.devicePixelRatio)
      : undefined;
    if (shouldBypassUpscale(sourceSize, this.targetSize, display)) {
      this.reportBypass(sourceSize);
      return;
    }
    this.bypassKey = '';

    this.pending = true;
    try {
      if (!(await this.ensurePipelines()) || this.disposed) return;

      const generation = this.sourceGeneration;
      const startedAt = performance.now();
      device.queue.copyExternalImageToTexture(
        { source: video },
        { texture: this.inputTexture as GPUTexture },
        [video.videoWidth, video.videoHeight],
      );

      const { recordPipelineList } = await loadAnime4K();
      const encoder = device.createCommandEncoder();
      await recordPipelineList(encoder, this.pipelines);

      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setPipeline(presentPipeline);
      pass.setBindGroup(0, this.bindGroup);
      pass.draw(3);
      pass.end();

      device.queue.submit([encoder.finish()]);
      await device.queue.onSubmittedWorkDone();
      this.recordFrameTime(performance.now() - startedAt);
      if (generation === this.sourceGeneration) this.setFrameVisible(true);
    } catch (error) {
      if (!this.disposed) {
        log.error('Upscale frame failed:', error);
        if (error instanceof DOMException && error.name === 'SecurityError') {
          this.onError?.(error);
        }
      }
    } finally {
      this.pending = false;
    }
  }

  /** Показывает обычное видео и сообщает, что обработка пропущена. */
  private reportBypass(sourceSize: PixelSize): void {
    this.setFrameVisible(false);

    const key = `${this.preset}:${sourceSize.width}x${sourceSize.height}>${this.targetSize.width}x${this.targetSize.height}`;
    if (key === this.bypassKey) return;

    this.bypassKey = key;
    this.onStats?.({
      preset: this.preset,
      bypassed: true,
      framesPerSecond: 0,
      frameTimeMs: 0,
      budgetMs: UPSCALE_FRAME_BUDGET_MS,
      overBudgetShare: 0,
      sourceSize,
      targetSize: { ...this.targetSize },
    });
  }

  /** Копит время кадров и сообщает статистику по окнам */
  private recordFrameTime(ms: number): void {
    const now = performance.now();

    if (this.warmupLeft > 0) {
      this.warmupLeft -= 1;
      if (!isWarmupDone(this.warmupLeft, now - this.warmupStartedAt)) return;

      this.warmupLeft = 0;
      this.framesSinceStats = 0;
      this.statsWindowStartedAt = now;
      return;
    }

    this.meter.push(ms);
    this.framesSinceStats += 1;
    const elapsed = now - this.statsWindowStartedAt;
    if (!isStatsWindowDue(this.framesSinceStats, elapsed) || !this.video) {
      return;
    }

    const framesPerSecond = getFramesPerSecond(this.framesSinceStats, elapsed);
    this.framesSinceStats = 0;
    this.statsWindowStartedAt = now;
    const budgetMs = getFrameBudgetMs(this.intervals.average());
    this.onStats?.({
      preset: this.preset,
      bypassed: false,
      framesPerSecond,
      frameTimeMs: this.meter.average(),
      budgetMs,
      overBudgetShare: this.meter.overBudgetShare(budgetMs),
      sourceSize: {
        width: this.video.videoWidth,
        height: this.video.videoHeight,
      },
      targetSize: { ...this.targetSize },
    });
  }
}
