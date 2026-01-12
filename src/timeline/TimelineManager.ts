import { DEFAULT_CONFIG } from "./types";
import type { Clip, Timeline, TimelineConfig, Track } from "./types";

type Listener = (timeline: Timeline) => void;

export class TimelineManager {
  private timeline: Timeline;
  private config: TimelineConfig;
  private listeners: Set<Listener> = new Set();

  constructor(
    initialTimeline?: Partial<Timeline>,
    config?: Partial<TimelineConfig>,
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.timeline = {
      tracks: [],
      duration: 3000,
      currentTime: 0,
      zoom: 1,
      scrollX: 0,
      scrollY: 0,
      ...initialTimeline,
    };
  }

  // Subscribe to timeline changes
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((listener) => listener(this.timeline));
  }

  // Getters
  getTimeline(): Timeline {
    return this.timeline;
  }

  getConfig(): TimelineConfig {
    return this.config;
  }

  // Track operations
  addTrack(track: Omit<Track, "id"> & { id?: string }): Track {
    const newTrack: Track = {
      id: track.id || crypto.randomUUID(),
      clips: track.clips || [],
      height: track.height || this.config.trackHeight,
      label: track.label,
      locked: track.locked ?? false,
      muted: track.muted ?? false,
    };
    this.timeline = {
      ...this.timeline,
      tracks: [...this.timeline.tracks, newTrack],
    };
    this.notify();
    return newTrack;
  }

  removeTrack(trackId: string): void {
    this.timeline = {
      ...this.timeline,
      tracks: this.timeline.tracks.filter((t) => t.id !== trackId),
    };
    this.notify();
  }

  updateTrack(trackId: string, updates: Partial<Track>): void {
    this.timeline = {
      ...this.timeline,
      tracks: this.timeline.tracks.map((t) =>
        t.id === trackId ? { ...t, ...updates } : t,
      ),
    };
    this.notify();
  }

  // Clip operations
  addClip(
    trackId: string,
    clip: Omit<Clip, "id"> & { id?: string },
  ): Clip | null {
    const track = this.timeline.tracks.find((t) => t.id === trackId);
    if (!track) return null;

    const newClip: Clip = {
      id: clip.id || crypto.randomUUID(),
      start: clip.start,
      end: clip.end,
      color: clip.color,
      label: clip.label,
    };

    this.updateTrack(trackId, {
      clips: [...track.clips, newClip],
    });

    return newClip;
  }

  removeClip(trackId: string, clipId: string): void {
    const track = this.timeline.tracks.find((t) => t.id === trackId);
    if (!track) return;

    this.updateTrack(trackId, {
      clips: track.clips.filter((c) => c.id !== clipId),
    });
  }

  updateClip(trackId: string, clipId: string, updates: Partial<Clip>): void {
    const track = this.timeline.tracks.find((t) => t.id === trackId);
    if (!track) return;

    this.updateTrack(trackId, {
      clips: track.clips.map((c) =>
        c.id === clipId ? { ...c, ...updates } : c,
      ),
    });
  }

  moveClip(trackId: string, clipId: string, deltaTime: number): void {
    const track = this.timeline.tracks.find((t) => t.id === trackId);
    if (!track) return;

    const clip = track.clips.find((c) => c.id === clipId);
    if (!clip) return;

    const newStart = Math.max(0, clip.start + deltaTime);
    const duration = clip.end - clip.start;
    const newEnd = newStart + duration;

    this.updateClip(trackId, clipId, { start: newStart, end: newEnd });
  }

  // Playhead operations
  setCurrentTime(time: number): void {
    this.timeline = {
      ...this.timeline,
      currentTime: Math.max(0, Math.min(time, this.timeline.duration)),
    };
    this.notify();
  }

  // Zoom operations
  setZoom(zoom: number): void {
    this.timeline = {
      ...this.timeline,
      zoom: Math.max(this.config.minZoom, Math.min(zoom, this.config.maxZoom)),
    };
    this.notify();
  }

  // Scroll operations (simple setters - logic is in InteractionController)
  setScrollX(scrollX: number): void {
    this.timeline = {
      ...this.timeline,
      scrollX,
    };
    this.notify();
  }

  setScrollY(scrollY: number): void {
    this.timeline = {
      ...this.timeline,
      scrollY,
    };
    this.notify();
  }

  // Duration
  setDuration(duration: number): void {
    this.timeline = {
      ...this.timeline,
      duration: Math.max(0, duration),
    };
    this.notify();
  }

  // Utility: calculate total height of all tracks
  getTotalHeight(): number {
    return this.timeline.tracks.reduce((acc, track) => {
      return (
        acc + (track.height || this.config.trackHeight) + this.config.trackGap
      );
    }, this.config.rulerHeight);
  }

  // Utility: get track at Y position (accounts for scrollY)
  getTrackAtY(y: number): Track | null {
    const adjustedY = y + this.timeline.scrollY;
    let currentY = this.config.rulerHeight;
    for (const track of this.timeline.tracks) {
      const trackHeight = track.height || this.config.trackHeight;
      if (adjustedY >= currentY && adjustedY < currentY + trackHeight) {
        return track;
      }
      currentY += trackHeight + this.config.trackGap;
    }
    return null;
  }

  // Utility: time to X position
  timeToX(time: number): number {
    return (
      this.config.headerWidth +
      time * this.timeline.zoom -
      this.timeline.scrollX
    );
  }

  // Utility: X position to time
  xToTime(x: number): number {
    return (
      (x - this.config.headerWidth + this.timeline.scrollX) / this.timeline.zoom
    );
  }
}
