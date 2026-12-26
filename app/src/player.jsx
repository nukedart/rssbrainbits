// Reads an article aloud one sentence at a time with the browser's own voices.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const Ctx = createContext(null);
export const usePlayer = () => useContext(Ctx);
const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
const supported = !!synth && typeof window.SpeechSynthesisUtterance === "function";
export const SPEEDS = [1, 1.2, 1.5, 1.8, 0.8];
const savedSpeed = () => { try { return Number(localStorage.getItem("feedbox-new-speed")) || 1; } catch { return 1; } };
const EMPTY = { article: null, index: 0, playing: false, word: null };

export function PlayerProvider({ children }) {
  const [state, setState] = useState(EMPTY);
  const [speed, setSpeedState] = useState(savedSpeed);
  const run = useRef(0); // each start or stop makes older callbacks stale
  const sentences = useRef([]);
  const speedRef = useRef(speed);
  const live = useRef(state);
  live.current = state;

  const halt = useCallback(() => { run.current += 1; synth?.cancel(); }, []);
  useEffect(() => halt, [halt]);

  const speak = useCallback(i => {
    halt();
    const id = run.current, s = sentences.current[i];
    if (!s) { setState(p => ({ ...p, playing: false, word: null, index: Math.max(0, sentences.current.length - 1) })); return; }
    setState(p => ({ ...p, index: i, playing: true, word: null }));
    const u = new SpeechSynthesisUtterance(s.text);
    u.rate = speedRef.current;
    u.onboundary = e => {
      if (id !== run.current || (e.name && e.name !== "word")) return;
      const len = e.charLength || s.text.slice(e.charIndex).match(/^\S+/)?.[0].length || 0;
      if (len) setState(p => ({ ...p, word: { start: s.start + e.charIndex, end: s.start + e.charIndex + len } }));
    };
    u.onend = () => { if (id === run.current) speak(i + 1); };
    u.onerror = () => { if (id === run.current) setState(p => ({ ...p, playing: false, word: null })); };
    synth.speak(u);
  }, [halt]);

  const value = useMemo(() => ({
    ...state, speed, supported, count: sentences.current.length,
    play(article, list, i = 0) {
      if (!supported) return;
      sentences.current = list;
      setState({ article, index: i, playing: true, word: null });
      speak(i);
    },
    // Android's speech engine can't pause, so pausing stops and resuming repeats the sentence.
    pause() { halt(); setState(p => ({ ...p, playing: false, word: null })); },
    resume() { speak(live.current.index); },
    jump(i) {
      const n = Math.min(Math.max(i, 0), sentences.current.length - 1);
      if (live.current.playing) speak(n); else setState(p => ({ ...p, index: n }));
    },
    close() { halt(); sentences.current = []; setState(EMPTY); },
    cycleSpeed() {
      const next = SPEEDS[(SPEEDS.indexOf(speedRef.current) + 1) % SPEEDS.length];
      speedRef.current = next; setSpeedState(next);
      try { localStorage.setItem("feedbox-new-speed", next); } catch { /* not kept */ }
      if (live.current.playing) speak(live.current.index);
    },
  }), [state, speed, speak, halt]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
