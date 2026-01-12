// Core timeline types

export interface Clip {
  id: string;
  start: number; // in frames or ms
  end: number;
  color?: string;
  label?: string;
}

export interface Track {
  id: string;
  clips: Clip[];
  height: number;
  label?: string;
  locked?: boolean;
  muted?: boolean;
}

export interface Timeline {
  tracks: Track[];
  duration: number; // total timeline duration
  currentTime: number; // playhead position
  zoom: number; // pixels per unit time
  scrollX: number; // horizontal scroll offset
  scrollY: number; // vertical scroll offset
}

export interface TimelineConfig {
  trackHeight: number;
  trackGap: number;
  headerWidth: number;
  rulerHeight: number;
  minZoom: number;
  maxZoom: number;
}

export const DEFAULT_CONFIG: TimelineConfig = {
  trackHeight: 48,
  trackGap: 4,
  headerWidth: 120,
  rulerHeight: 28,
  minZoom: 0.1,
  maxZoom: 10,
};
