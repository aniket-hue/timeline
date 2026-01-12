import { useMemo } from "react";
import { Timeline, TimelineManager } from "./timeline";
import "./App.css";

function App() {
  const manager = useMemo(() => {
    const mgr = new TimelineManager({
      duration: 3000,
      zoom: 1.5,
    });

    const tracks: Track[] = [];
    const colors = [
      "#6366f1",
      "#8b5cf6",
      "#a855f7",
      "#22c55e",
      "#10b981",
      "#f59e0b",
      "#eab308",
    ];

    for (let i = 0; i < 10; i++) {
      const track = mgr.addTrack({
        label: `Track ${i}`,
        clips: [],
        height: 44,
      });
      const randColor = colors[Math.floor(Math.random() * colors.length)];

      const randStart = Math.floor(Math.random() * 50);
      const randEnd = randStart + Math.floor(Math.random() * 500);

      mgr.addClip(track.id, {
        start: randStart,
        end: randEnd,
        label: `Clip ${i}`,
        color: randColor,
      });
      tracks.push(track);
    }
    return mgr;
  }, []);

  return (
    <div className="app">
      <h1>Timeline Editor</h1>
      <Timeline manager={manager} width={900} height={240} />
      <div className="controls">
        <p>
          Scroll up/down for vertical • Scroll left/right for horizontal •
          Ctrl+Scroll to zoom • Click ruler to seek
        </p>
      </div>
    </div>
  );
}

export default App;
