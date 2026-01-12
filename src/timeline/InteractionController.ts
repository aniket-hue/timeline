import { TimelineManager } from "./TimelineManager";
import type { Clip, Track, TimelineConfig } from "./types";

export type DragMode = "none" | "move" | "resize-left" | "resize-right";

export interface SelectedClip {
  trackId: string;
  clipId: string;
}

export interface DragState {
  mode: DragMode;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  originalClip: Clip;
  originalTrackId: string;
}

export interface HitTestResult {
  type:
    | "clip"
    | "clip-handle-left"
    | "clip-handle-right"
    | "track"
    | "ruler"
    | "header"
    | "empty";
  trackId?: string;
  trackIndex?: number;
  clip?: Clip;
}

type SelectionListener = (selection: SelectedClip | null) => void;

export class InteractionController {
  private manager: TimelineManager;
  private config: TimelineConfig;
  private selection: SelectedClip | null = null;
  private dragState: DragState | null = null;
  private selectionListeners: Set<SelectionListener> = new Set();

  private static HANDLE_WIDTH = 8;

  constructor(manager: TimelineManager) {
    this.manager = manager;
    this.config = manager.getConfig();
  }

  // Selection subscription
  subscribeSelection(listener: SelectionListener): () => void {
    this.selectionListeners.add(listener);
    return () => this.selectionListeners.delete(listener);
  }

  private notifySelection() {
    this.selectionListeners.forEach((listener) => listener(this.selection));
  }

  getSelection(): SelectedClip | null {
    return this.selection;
  }

  setSelection(selection: SelectedClip | null): void {
    this.selection = selection;
    this.notifySelection();
  }

  clearSelection(): void {
    this.selection = null;
    this.notifySelection();
  }

  // Hit testing
  hitTest(x: number, y: number): HitTestResult {
    const timeline = this.manager.getTimeline();
    const { headerWidth, rulerHeight, trackHeight, trackGap } = this.config;

    // Check header
    if (x < headerWidth) {
      return { type: "header" };
    }

    // Check ruler (fixed, doesn't scroll)
    if (y < rulerHeight) {
      return { type: "ruler" };
    }

    // Adjust y for vertical scroll (content is shifted by -scrollY)
    const adjustedY = y + timeline.scrollY;

    // Check tracks and clips
    let trackY = rulerHeight;
    for (let i = 0; i < timeline.tracks.length; i++) {
      const track = timeline.tracks[i];
      const h = track.height || trackHeight;

      if (adjustedY >= trackY && adjustedY < trackY + h) {
        // We're in this track, check for clips
        const clipHit = this.hitTestClipsInTrack(track, x, trackY, h);
        if (clipHit) {
          return { ...clipHit, trackId: track.id, trackIndex: i };
        }
        return { type: "track", trackId: track.id, trackIndex: i };
      }

      trackY += h + trackGap;
    }

    return { type: "empty" };
  }

  private hitTestClipsInTrack(
    track: Track,
    x: number,
    trackY: number,
    trackHeight: number,
  ): HitTestResult | null {
    const timeline = this.manager.getTimeline();
    const { headerWidth } = this.config;
    const handleWidth = InteractionController.HANDLE_WIDTH;

    for (const clip of track.clips) {
      const clipX = headerWidth + clip.start * timeline.zoom - timeline.scrollX;
      const clipWidth = (clip.end - clip.start) * timeline.zoom;

      // Check if x is within clip bounds
      if (x >= clipX && x <= clipX + clipWidth) {
        // Check left handle
        if (x <= clipX + handleWidth) {
          return { type: "clip-handle-left", clip };
        }
        // Check right handle
        if (x >= clipX + clipWidth - handleWidth) {
          return { type: "clip-handle-right", clip };
        }
        // Clip body
        return { type: "clip", clip };
      }
    }

    return null;
  }

  // Mouse event handlers
  onMouseDown(x: number, y: number): void {
    const hit = this.hitTest(x, y);

    if (hit.type === "ruler") {
      // Set playhead
      const time = this.manager.xToTime(x);
      this.manager.setCurrentTime(Math.max(0, time));
      return;
    }

    if (
      hit.type === "clip" ||
      hit.type === "clip-handle-left" ||
      hit.type === "clip-handle-right"
    ) {
      // Select clip
      this.setSelection({
        trackId: hit.trackId!,
        clipId: hit.clip!.id,
      });

      // Log clip info
      const clip = hit.clip!;
      const duration = clip.end - clip.start;
      console.log(
        `[Clip] id: ${clip.id}, duration: ${duration}, start: ${clip.start}, end: ${clip.end}`,
      );

      // Start drag
      const mode: DragMode =
        hit.type === "clip-handle-left"
          ? "resize-left"
          : hit.type === "clip-handle-right"
            ? "resize-right"
            : "move";

      this.dragState = {
        mode,
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        originalClip: { ...hit.clip! },
        originalTrackId: hit.trackId!,
      };
    } else {
      // Click on empty space, clear selection
      this.clearSelection();
    }
  }

  onMouseMove(x: number, y: number): boolean {
    if (!this.dragState || !this.selection) {
      return false;
    }

    this.dragState.currentX = x;
    this.dragState.currentY = y;

    const timeline = this.manager.getTimeline();
    const deltaX = x - this.dragState.startX;
    const deltaTime = deltaX / timeline.zoom;

    const { originalClip, mode, originalTrackId } = this.dragState;

    if (mode === "move") {
      // Move clip
      const newStart = Math.max(0, originalClip.start + deltaTime);
      const duration = originalClip.end - originalClip.start;
      const newEnd = newStart + duration;

      this.manager.updateClip(originalTrackId, originalClip.id, {
        start: newStart,
        end: newEnd,
      });

      // Check if we need to move to a different track (hit test already accounts for scrollY)
      const hit = this.hitTest(x, y);
      if (hit.trackId && hit.trackId !== this.selection.trackId) {
        this.moveClipToTrack(
          this.selection.trackId,
          hit.trackId,
          originalClip.id,
        );
        this.selection = { trackId: hit.trackId, clipId: originalClip.id };
        this.dragState.originalTrackId = hit.trackId;
        this.notifySelection();
      }
    } else if (mode === "resize-left") {
      // Resize from left edge
      const newStart = Math.max(
        0,
        Math.min(originalClip.end - 10, originalClip.start + deltaTime),
      );
      this.manager.updateClip(originalTrackId, originalClip.id, {
        start: newStart,
      });
    } else if (mode === "resize-right") {
      // Resize from right edge
      const newEnd = Math.max(
        originalClip.start + 10,
        originalClip.end + deltaTime,
      );
      this.manager.updateClip(originalTrackId, originalClip.id, {
        end: newEnd,
      });
    }

    return true;
  }

  onMouseUp(): void {
    this.dragState = null;
  }

  // Helper to move clip between tracks
  private moveClipToTrack(
    fromTrackId: string,
    toTrackId: string,
    clipId: string,
  ): void {
    const timeline = this.manager.getTimeline();
    const fromTrack = timeline.tracks.find((t) => t.id === fromTrackId);
    const toTrack = timeline.tracks.find((t) => t.id === toTrackId);

    if (!fromTrack || !toTrack || toTrack.locked) return;

    const clip = fromTrack.clips.find((c) => c.id === clipId);
    if (!clip) return;

    // Remove from source track
    this.manager.updateTrack(fromTrackId, {
      clips: fromTrack.clips.filter((c) => c.id !== clipId),
    });

    // Add to target track
    this.manager.updateTrack(toTrackId, {
      clips: [...toTrack.clips, clip],
    });
  }

  // Get cursor for current position
  getCursor(x: number, y: number): string {
    if (this.dragState) {
      if (this.dragState.mode === "move") return "grabbing";
      if (
        this.dragState.mode === "resize-left" ||
        this.dragState.mode === "resize-right"
      ) {
        return "ew-resize";
      }
    }

    const hit = this.hitTest(x, y);

    switch (hit.type) {
      case "clip":
        return "grab";
      case "clip-handle-left":
      case "clip-handle-right":
        return "ew-resize";
      case "ruler":
        return "pointer";
      default:
        return "default";
    }
  }

  // Check if currently dragging
  isDragging(): boolean {
    return this.dragState !== null;
  }

  getDragState(): DragState | null {
    return this.dragState;
  }

  // Scroll operations (direction-locked)
  scroll(deltaX: number, deltaY: number): void {
    const isVertical = Math.abs(deltaY) > Math.abs(deltaX);

    if (isVertical) {
      this.scrollY(deltaY);
    } else {
      this.scrollX(deltaX);
    }
  }

  scrollX(delta: number): void {
    const timeline = this.manager.getTimeline();
    const newScrollX = Math.max(0, timeline.scrollX + delta);
    this.manager.setScrollX(newScrollX);
  }

  scrollY(delta: number): void {
    const timeline = this.manager.getTimeline();
    const totalHeight = this.manager.getTotalHeight();
    const maxScrollY = Math.max(0, totalHeight - 200);
    const newScrollY = Math.max(
      0,
      Math.min(timeline.scrollY + delta, maxScrollY),
    );
    this.manager.setScrollY(newScrollY);
  }

  // Zoom at cursor point - keeps the time under cursor stable
  zoomAtPoint(x: number, zoomFactor: number): void {
    const timeline = this.manager.getTimeline();
    const { headerWidth, minZoom, maxZoom } = this.config;

    // Calculate time at cursor before zoom
    const timeAtCursor = (x - headerWidth + timeline.scrollX) / timeline.zoom;

    // Calculate new zoom (clamped)
    const newZoom = Math.max(
      minZoom,
      Math.min(maxZoom, timeline.zoom * zoomFactor),
    );

    // Calculate new scrollX to keep timeAtCursor at the same screen position
    const newScrollX = Math.max(0, timeAtCursor * newZoom - (x - headerWidth));

    // Apply both changes
    this.manager.setZoom(newZoom);
    this.manager.setScrollX(newScrollX);
  }
}
