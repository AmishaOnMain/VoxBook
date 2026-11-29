import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { audioService } from "../services/audio";
import { progressService } from "../services/progress";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const PlayerContext = createContext(null);

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function PlayerProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const audioRef = useRef(null);
  if (!audioRef.current) {
    audioRef.current = new Audio();
    audioRef.current.preload = "metadata";
  }

  const [book, setBook] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [currentChapter, setCurrentChapter] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeedState] = useState(1);
  const [volume, setVolumeState] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [buffering, setBuffering] = useState(false);

  const pendingSeekRef = useRef(0);
  const lastSavedAtRef = useRef(0);
  const lastPlayTickRef = useRef(0);
  const accumulatedDeltaRef = useRef(0);
  const stateRef = useRef({ book: null, currentChapter: null, speed: 1 });

  useEffect(() => {
    stateRef.current = { book, currentChapter, speed };
  }, [book, currentChapter, speed]);

  const flushProgress = useCallback(
    async ({ chapterCompleted = null, bookCompleted = null, overridePos = null } = {}) => {
      const { book: b, currentChapter: ch, speed: sp } = stateRef.current;
      const audio = audioRef.current;
      if (!b || !ch || !audio) return;

      const pos = overridePos !== null ? overridePos : audio.currentTime || 0;
      const delta = accumulatedDeltaRef.current;
      accumulatedDeltaRef.current = 0;

      try {
        await progressService.updateBookProgress(b.id, {
          chapter_id: ch.id,
          playback_position: pos,
          elapsed_delta: Math.min(delta, 119),
          chapter_completed: chapterCompleted,
          book_completed: bookCompleted,
          playback_speed: sp,
        });
        window.dispatchEvent(
          new CustomEvent("voxbook:progress-updated", { detail: { bookId: b.id } })
        );
      } catch {
        // Non-fatal background sync failure
      }
    },
    []
  );

  const loadChapterAudio = useCallback(
    async (targetBook, allChapters, targetChapter, resumePos = 0, autoPlay = true) => {
      const audio = audioRef.current;
      if (!audio || !targetBook || !targetChapter) return;

      const audioChapters = (allChapters || []).filter((c) => c.has_audio || c.generation_status === "completed");
      if (!audioChapters.length) {
        toast.error("No generated audio chapters are available for this book.");
        return;
      }

      // Flush progress of previously playing chapter before switching
      if (stateRef.current.book && stateRef.current.currentChapter) {
        await flushProgress();
      }

      const nextSpeed = targetBook.playback_speed || speed || 1;
      setBook(targetBook);
      setChapters(audioChapters);
      setCurrentChapter(targetChapter);
      setSpeedState(nextSpeed);
      setDuration(targetChapter.duration || 0);
      setCurrentTime(resumePos || 0);
      pendingSeekRef.current = resumePos || 0;
      accumulatedDeltaRef.current = 0;
      lastPlayTickRef.current = Date.now();
      setBuffering(true);

      audio.src = audioService.getChapterAudioUrl(targetBook.id, targetChapter.id);
      audio.playbackRate = nextSpeed;
      audio.volume = muted ? 0 : volume;
      audio.load();

      if (autoPlay) {
        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }
    },
    [flushProgress, muted, speed, toast, volume]
  );

  const playBook = useCallback(
    async (targetBook, allChapters, startChapterId = null, startPosition = null) => {
      const audioChapters = (allChapters || []).filter((c) => c.has_audio || c.generation_status === "completed");
      if (!audioChapters.length) {
        toast.error("Generate audio for this book before playing.");
        return;
      }

      let chosen = null;
      let pos = 0;

      if (startChapterId) {
        chosen = audioChapters.find((c) => c.id === startChapterId) || audioChapters[0];
        pos = startPosition !== null ? startPosition : 0;
      } else if (targetBook.last_chapter_id) {
        chosen = audioChapters.find((c) => c.id === targetBook.last_chapter_id) || audioChapters[0];
        pos = startPosition !== null ? startPosition : targetBook.last_position || 0;
      } else {
        chosen = audioChapters[0];
        pos = 0;
      }

      // If resuming very near the end of a completed chapter, start from 0 of that chapter
      if (chosen.duration > 0 && pos >= chosen.duration - 1.5) {
        pos = 0;
      }

      await loadChapterAudio(targetBook, audioChapters, chosen, pos, true);
    },
    [loadChapterAudio, toast]
  );

  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentChapter) return;
    if (audio.paused) {
      lastPlayTickRef.current = Date.now();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        toast.error("Unable to start playback.");
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      flushProgress();
    }
  }, [currentChapter, flushProgress, toast]);

  const seek = useCallback((seconds) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(seconds, audio.duration || duration || seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    flushProgress({ overridePos: clamped });
  }, [duration, flushProgress]);

  const setSpeed = useCallback(
    (newSpeed) => {
      const audio = audioRef.current;
      setSpeedState(newSpeed);
      if (audio) audio.playbackRate = newSpeed;
      if (stateRef.current.book) {
        setBook((prev) => (prev ? { ...prev, playback_speed: newSpeed } : prev));
        flushProgress();
      }
    },
    [flushProgress]
  );

  const setVolume = useCallback((newVol) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolumeState(clamped);
    setMuted(clamped === 0);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.volume = next ? 0 : volume || 0.8;
      }
      return next;
    });
  }, [volume]);

  const nextChapter = useCallback(async () => {
    if (!book || !currentChapter || !chapters.length) return;
    const idx = chapters.findIndex((c) => c.id === currentChapter.id);
    if (idx >= 0 && idx + 1 < chapters.length) {
      await loadChapterAudio(book, chapters, chapters[idx + 1], 0, true);
    }
  }, [book, chapters, currentChapter, loadChapterAudio]);

  const prevChapter = useCallback(async () => {
    if (!book || !currentChapter || !chapters.length) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 5) {
      seek(0);
      return;
    }
    const idx = chapters.findIndex((c) => c.id === currentChapter.id);
    if (idx > 0) {
      await loadChapterAudio(book, chapters, chapters[idx - 1], 0, true);
    } else {
      seek(0);
    }
  }, [book, chapters, currentChapter, loadChapterAudio, seek]);

  const resetPlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setBook(null);
    setChapters([]);
    setCurrentChapter(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setIsExpanded(false);
  }, []);

  // Reset player on logout
  useEffect(() => {
    if (!isAuthenticated) {
      resetPlayer();
    }
  }, [isAuthenticated, resetPlayer]);

  // Attach HTMLAudioElement listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoadedMetadata = () => {
      setBuffering(false);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      if (pendingSeekRef.current > 0) {
        const target = Math.min(pendingSeekRef.current, audio.duration || pendingSeekRef.current);
        audio.currentTime = target;
        setCurrentTime(target);
        pendingSeekRef.current = 0;
      }
      audio.playbackRate = stateRef.current.speed || 1;
    };

    const onCanPlay = () => setBuffering(false);

    const onPlay = () => {
      setIsPlaying(true);
      lastPlayTickRef.current = Date.now();
    };

    const onPause = () => {
      setIsPlaying(false);
    };

    const onTimeUpdate = () => {
      const now = Date.now();
      if (!audio.paused && lastPlayTickRef.current > 0) {
        const dt = (now - lastPlayTickRef.current) / 1000;
        if (dt > 0 && dt < 10) {
          accumulatedDeltaRef.current += dt;
        }
      }
      lastPlayTickRef.current = now;
      setCurrentTime(audio.currentTime || 0);

      if (now - lastSavedAtRef.current >= 5000) {
        lastSavedAtRef.current = now;
        flushProgress();
      }
    };

    const onEnded = async () => {
      setIsPlaying(false);
      const { book: b, currentChapter: ch } = stateRef.current;
      if (!b || !ch) return;

      const idx = chapters.findIndex((c) => c.id === ch.id);
      const isLast = idx === chapters.length - 1;

      await flushProgress({
        chapterCompleted: true,
        bookCompleted: isLast ? true : null,
        overridePos: audio.duration || ch.duration || 0,
      });

      if (!isLast && idx >= 0) {
        await loadChapterAudio(b, chapters, chapters[idx + 1], 0, true);
      } else {
        toast.success(`Finished listening to "${b.title}".`);
      }
    };

    const onError = () => {
      setBuffering(false);
      setIsPlaying(false);
      toast.error("Failed to load chapter audio stream.");
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [chapters, flushProgress, loadChapterAudio, toast]);

  return (
    <PlayerContext.Provider
      value={{
        book,
        chapters,
        currentChapter,
        isPlaying,
        currentTime,
        duration,
        speed,
        volume,
        muted,
        buffering,
        isExpanded,
        setIsExpanded,
        playBook,
        loadChapterAudio,
        togglePlayPause,
        seek,
        setSpeed,
        setVolume,
        toggleMute,
        nextChapter,
        prevChapter,
        resetPlayer,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
