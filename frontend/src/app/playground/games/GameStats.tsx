"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type GameId = "snake";

type Scores = Partial<Record<GameId, number>>;

const STORAGE_KEY = "playground.gameStats.v1";

const GAME_LABELS: Record<GameId, string> = {
  snake: "Snake",
};

interface GameStatsContextValue {
  bestScores: Scores;
  submitScore: (game: GameId, score: number) => boolean;
  label: (game: GameId) => string;
}

const GameStatsContext = createContext<GameStatsContextValue | null>(null);

function loadScores(): Scores {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Scores) : {};
  } catch {
    return {};
  }
}

export function GameStatsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [bestScores, setBestScores] = useState<Scores>({});
  const bestRef = useRef<Scores>({});

  useEffect(() => {
    const loaded = loadScores();
    bestRef.current = loaded;
    setBestScores(loaded);
  }, []);

  const submitScore = useCallback((game: GameId, score: number) => {
    const best = bestRef.current[game] ?? 0;
    if (score <= best) return false;
    const next: Scores = { ...bestRef.current, [game]: score };
    bestRef.current = next;
    setBestScores(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // localStorage disabled — silent, the in-memory value still updates.
    }
    return true;
  }, []);

  const value = useMemo<GameStatsContextValue>(
    () => ({
      bestScores,
      submitScore,
      label: (game) => GAME_LABELS[game],
    }),
    [bestScores, submitScore],
  );

  return (
    <GameStatsContext.Provider value={value}>
      {children}
    </GameStatsContext.Provider>
  );
}

export function useGameStats() {
  const ctx = useContext(GameStatsContext);
  if (!ctx) {
    throw new Error("useGameStats must be used inside GameStatsProvider");
  }
  return ctx;
}
