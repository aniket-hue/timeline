import { useRef, useEffect, useState, useCallback } from "react";
import { TimelineManager } from "./TimelineManager";
import { ClipRenderer } from "./ClipRenderer";
import {
  InteractionController,
  type SelectedClip,
} from "./InteractionController";
import type { Timeline as TimelineType } from "./types";

interface TimelineProps {
  manager: TimelineManager;
  width?: number;
  height?: number;
}

export function Timeline({
  manager,
  width = 800,
  height = 300,
}: TimelineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<ClipRenderer | null>(null);
  const controllerRef = useRef<InteractionController | null>(null);
  const [timeline, setTimeline] = useState<TimelineType>(manager.getTimeline());
  const [selection, setSelection] = useState<SelectedClip | null>(null);
  const [cursor, setCursor] = useState("default");

  // Initialize renderer and controller
  useEffect(() => {
    rendererRef.current = new ClipRenderer(manager.getConfig());
    controllerRef.current = new InteractionController(manager);

    const unsubscribe = controllerRef.current.subscribeSelection((sel) => {
      setSelection(sel);
    });

    return unsubscribe;
  }, [manager]);

  // Subscribe to timeline changes
  useEffect(() => {
    const unsubscribe = manager.subscribe((newTimeline) => {
      setTimeline(newTimeline);
    });
    return unsubscribe;
  }, [manager]);

  // Render canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    renderer.render({ ctx, width, height, dpr }, timeline, selection);
  }, [timeline, width, height, selection]);

  // Mouse handlers
  const getMousePos = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }, []);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const controller = controllerRef.current;
      if (!controller) return;

      const { x, y } = getMousePos(e);
      controller.onMouseDown(x, y);
      setCursor(controller.getCursor(x, y));
    },
    [getMousePos],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const controller = controllerRef.current;
      if (!controller) return;

      const { x, y } = getMousePos(e);

      if (e.buttons === 1) {
        // Dragging
        controller.onMouseMove(x, y);
      }

      setCursor(controller.getCursor(x, y));
    },
    [getMousePos],
  );

  const handleMouseUp = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;

    controller.onMouseUp();
    setCursor("default");
  }, []);

  const handleMouseLeave = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;

    controller.onMouseUp();
    setCursor("default");
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();

      const controller = controllerRef.current;
      if (!controller) return;

      const { x } = getMousePos(e);

      if (e.ctrlKey || e.metaKey) {
        // Zoom at cursor point
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        controller.zoomAtPoint(x, zoomFactor);
      } else {
        // Direction-locked scrolling
        controller.scroll(e.deltaX, e.deltaY);
      }
    },
    [getMousePos],
  );

  return (
    <div className="timeline-container" style={{ position: "relative" }}>
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
        style={{
          display: "block",
          borderRadius: "8px",
          cursor: cursor,
        }}
      />
    </div>
  );
}
