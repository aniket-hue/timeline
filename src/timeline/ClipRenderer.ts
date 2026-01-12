import { DEFAULT_CONFIG } from "./types";
import type { Timeline, Clip, TimelineConfig } from "./types";
import type { SelectedClip } from "./InteractionController";

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
}

const COLORS = {
  background: "#1a1a1a",
  trackBg: "#252525",
  trackBgAlt: "#2a2a2a",
  clipDefault: "#5a8dee",
  clipSelected: "#7aa6f5",
  clipBorder: "#3a6dce",
  playhead: "#ff4757",
  ruler: "#333333",
  rulerText: "#888888",
  headerBg: "#202020",
  headerBorder: "#333333",
  text: "#cccccc",
  textMuted: "#666666",
};

export class ClipRenderer {
  private config: TimelineConfig;

  constructor(config?: Partial<TimelineConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  updateConfig(config: Partial<TimelineConfig>): void {
    this.config = { ...this.config, ...config };
  }

  render(
    renderCtx: RenderContext,
    timeline: Timeline,
    selection?: SelectedClip | null,
  ): void {
    const { ctx, width, height, dpr } = renderCtx;

    // Clear canvas
    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);

    // Render scrollable content (tracks & clips) with vertical transform
    ctx.save();
    ctx.translate(0, -timeline.scrollY);
    this.renderTracks(ctx, timeline, width, height);
    this.renderClips(ctx, timeline, width, height, selection);
    this.renderPlayhead(ctx, timeline, height + timeline.scrollY);
    ctx.restore();

    // Render fixed elements (ruler & header) on top
    this.renderRuler(ctx, timeline, width);
    this.renderHeader(ctx, timeline, height);

    ctx.restore();
  }

  private renderRuler(
    ctx: CanvasRenderingContext2D,
    timeline: Timeline,
    width: number,
  ): void {
    const { rulerHeight, headerWidth } = this.config;

    // Ruler background
    ctx.fillStyle = COLORS.ruler;
    ctx.fillRect(headerWidth, 0, width - headerWidth, rulerHeight);

    // Time markers
    ctx.fillStyle = COLORS.rulerText;
    ctx.font = "10px monospace";
    ctx.textAlign = "center";

    const step = this.getTimeStep(timeline.zoom);

    const startTime =
      Math.floor(timeline.scrollX / timeline.zoom / step) * step;
    const endTime = (timeline.scrollX + (width - headerWidth)) / timeline.zoom;

    for (let time = startTime; time <= endTime; time += step) {
      const x = headerWidth + time * timeline.zoom - timeline.scrollX;
      if (x < headerWidth) continue;

      // Major tick
      ctx.fillStyle = COLORS.textMuted;
      ctx.fillRect(x, rulerHeight - 8, 1, 8);

      // Time label
      ctx.fillStyle = COLORS.rulerText;
      ctx.fillText(this.formatTime(time), x, rulerHeight - 12);

      // Minor ticks
      const minorStep = step / 4;
      for (let minor = 1; minor < 4; minor++) {
        const minorX = x + minor * minorStep * timeline.zoom;
        if (minorX > width) break;
        ctx.fillStyle = COLORS.textMuted;
        ctx.fillRect(minorX, rulerHeight - 4, 1, 4);
      }
    }
  }

  private renderHeader(
    ctx: CanvasRenderingContext2D,
    _timeline: Timeline,
    height: number,
  ): void {
    const { headerWidth } = this.config;

    // Header background
    ctx.fillStyle = COLORS.headerBg;
    ctx.fillRect(0, 0, headerWidth, height);

    // Header border
    ctx.strokeStyle = COLORS.headerBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(headerWidth, 0);
    ctx.lineTo(headerWidth, height);
    ctx.stroke();

    // Track labels
    ctx.fillStyle = COLORS.text;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "left";
  }

  private renderTracks(
    ctx: CanvasRenderingContext2D,
    timeline: Timeline,
    width: number,
    canvasHeight: number,
  ): void {
    const { headerWidth, rulerHeight, trackHeight, trackGap } = this.config;

    let y = rulerHeight;
    timeline.tracks.forEach((track, index) => {
      const h = track.height || trackHeight;

      // Viewport culling: skip tracks outside visible area
      const visibleTop = timeline.scrollY;
      const visibleBottom = timeline.scrollY + canvasHeight;
      if (y + h >= visibleTop && y <= visibleBottom) {
        // Track background (alternating)
        ctx.fillStyle = index % 2 === 0 ? COLORS.trackBg : COLORS.trackBgAlt;
        ctx.fillRect(headerWidth, y, width - headerWidth, h);
      }

      y += h + trackGap;
    });
  }

  private renderClips(
    ctx: CanvasRenderingContext2D,
    timeline: Timeline,
    canvasWidth: number,
    canvasHeight: number,
    selection?: SelectedClip | null,
  ): void {
    const { rulerHeight, trackHeight, trackGap } = this.config;

    let y = rulerHeight;
    timeline.tracks.forEach((track) => {
      const h = track.height || trackHeight;

      // Viewport culling: skip tracks outside visible area
      const visibleTop = timeline.scrollY;
      const visibleBottom = timeline.scrollY + canvasHeight;
      if (y + h >= visibleTop && y <= visibleBottom) {
        track.clips.forEach((clip) => {
          const isSelected =
            selection?.trackId === track.id && selection?.clipId === clip.id;
          this.renderClip(ctx, clip, timeline, y, h, canvasWidth, isSelected);
        });
      }

      y += h + trackGap;
    });
  }

  private renderClip(
    ctx: CanvasRenderingContext2D,
    clip: Clip,
    timeline: Timeline,
    trackY: number,
    trackHeight: number,
    canvasWidth: number,
    isSelected: boolean = false,
  ): void {
    const { headerWidth } = this.config;

    const x = headerWidth + clip.start * timeline.zoom - timeline.scrollX;
    const width = (clip.end - clip.start) * timeline.zoom;
    const padding = 2;
    const y = trackY + padding;
    const height = trackHeight - padding * 2;
    const radius = 4;

    // Viewport culling: skip clips outside visible area
    if (x + width < headerWidth || x > canvasWidth) return;

    // Selection glow
    if (isSelected) {
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }

    // Clip body
    ctx.fillStyle = isSelected
      ? COLORS.clipSelected
      : clip.color || COLORS.clipDefault;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();

    // Reset shadow
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;

    // Clip border
    ctx.strokeStyle = isSelected ? "#ffffff" : COLORS.clipBorder;
    ctx.lineWidth = isSelected ? 2 : 1;
    ctx.stroke();

    // Clip label
    if (clip.label && width > 40) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "10px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.clip();
      ctx.fillText(clip.label, x + 6, y + height / 2 + 3);
      ctx.restore();
    }

    // Resize handles (more visible when selected)
    const handleWidth = isSelected ? 6 : 4;
    ctx.fillStyle = isSelected
      ? "rgba(255, 255, 255, 0.6)"
      : "rgba(255, 255, 255, 0.3)";
    ctx.fillRect(x, y, handleWidth, height);
    ctx.fillRect(x + width - handleWidth, y, handleWidth, height);
  }

  private renderPlayhead(
    ctx: CanvasRenderingContext2D,
    timeline: Timeline,
    height: number,
  ): void {
    const { headerWidth, rulerHeight } = this.config;

    const x =
      headerWidth + timeline.currentTime * timeline.zoom - timeline.scrollX;

    if (x < headerWidth) return;

    // Playhead line
    ctx.strokeStyle = COLORS.playhead;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, rulerHeight);
    ctx.lineTo(x, height);
    ctx.stroke();

    // Playhead head
    ctx.fillStyle = COLORS.playhead;
    ctx.beginPath();
    ctx.moveTo(x - 6, 0);
    ctx.lineTo(x + 6, 0);
    ctx.lineTo(x + 6, rulerHeight - 6);
    ctx.lineTo(x, rulerHeight);
    ctx.lineTo(x - 6, rulerHeight - 6);
    ctx.closePath();
    ctx.fill();
  }

  private getTimeStep(zoom: number): number {
    // Determine appropriate time step based on zoom level
    const steps = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
    const targetPixels = 80;
    for (const step of steps) {
      if (step * zoom >= targetPixels) return step;
    }
    return 1000;
  }

  private formatTime(time: number): string {
    // Format time as mm:ss:ff (frames)
    const totalSeconds = Math.floor(time / 30); // assuming 30fps
    const frames = Math.floor(time % 30);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}:${frames.toString().padStart(2, "0")}`;
  }
}
