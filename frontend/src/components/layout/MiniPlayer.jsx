import React from "react";
import { Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PLAYBACK_SPEEDS, usePlayer } from "../../context/PlayerContext";
import { formatDuration } from "../../utils/format";
import BookCover from "../common/BookCover";

export default function MiniPlayer() {
  const {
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
    loadChapterAudio,
    togglePlayPause,
    seek,
    setSpeed,
    setVolume,
    toggleMute,
    nextChapter,
    prevChapter,
  } = usePlayer();

  if (!book || !currentChapter) {
    return null;
  }

  const chapterIndex = chapters.findIndex((c) => c.id === currentChapter.id);
  const hasPrev = chapterIndex > 0 || currentTime > 5;
  const hasNext = chapterIndex >= 0 && chapterIndex < chapters.length - 1;
  const effectiveDuration = duration || currentChapter.duration || 0;

  return (
    <>
      {/* Expanded Focused Player Drawer */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-40 bg-bg-primary/95 flex flex-col overflow-y-auto"
          role="dialog"
          aria-label="Audiobook Player"
        >
          <div className="flex items-center justify-between px-6 h-16 border-b border-border shrink-0">
            <span className="text-xs uppercase tracking-[0.2em] text-text-secondary">
              Now Listening
            </span>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label="Minimize player"
              className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary px-2 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>Minimize</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left column: Cover + Transport */}
            <div className="lg:col-span-6 flex flex-col items-center lg:items-start">
              <div className="w-52 sm:w-64 mb-6">
                <BookCover book={book} />
              </div>

              <Link
                to={`/books/${book.id}`}
                onClick={() => setIsExpanded(false)}
                className="font-serif text-2xl sm:text-3xl text-text-primary hover:text-accent transition-colors text-center lg:text-left"
              >
                {book.title}
              </Link>
              {book.author && (
                <p className="text-sm text-text-secondary mt-1">{book.author}</p>
              )}
              <p className="text-xs text-accent mt-2 font-medium">
                Chapter {currentChapter.chapter_number}: {currentChapter.title}
              </p>

              {/* Seek bar */}
              <div className="w-full mt-6 space-y-2">
                <input
                  type="range"
                  min={0}
                  max={effectiveDuration || 1}
                  step={0.5}
                  value={Math.min(currentTime, effectiveDuration || 1)}
                  onChange={(e) => seek(Number(e.target.value))}
                  aria-label="Playback position"
                  className="vox-range w-full"
                />
                <div className="flex justify-between text-xs text-text-secondary tabular-nums">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(effectiveDuration)}</span>
                </div>
              </div>

              {/* Main Controls */}
              <div className="w-full mt-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute" : "Mute"}
                    className="p-2 text-text-secondary hover:text-text-primary rounded"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Volume"
                    className="vox-range w-20 hidden sm:block"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={prevChapter}
                    disabled={!hasPrev}
                    aria-label="Previous chapter"
                    className="p-2.5 text-text-primary hover:text-accent disabled:opacity-40 rounded-full border border-border bg-surface"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? "Pause" : "Play"}
                    className="w-12 h-12 rounded-full bg-accent hover:bg-accent-hover text-bg-primary flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary"
                  >
                    {buffering ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-5 h-5" />
                    ) : (
                      <Play className="w-5 h-5 ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={nextChapter}
                    disabled={!hasNext}
                    aria-label="Next chapter"
                    className="p-2.5 text-text-primary hover:text-accent disabled:opacity-40 rounded-full border border-border bg-surface"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <select
                  aria-label="Playback speed"
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="bg-surface border border-border rounded px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  {PLAYBACK_SPEEDS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}x
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right column: Chapters */}
            <div className="lg:col-span-6 border border-border rounded-md bg-bg-secondary overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-medium text-text-primary">
                  Chapters ({chapters.length})
                </h2>
                <span className="text-xs text-text-secondary">
                  Select any chapter to jump
                </span>
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
                {chapters.map((ch) => {
                  const active = ch.id === currentChapter.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => loadChapterAudio(book, chapters, ch, 0, true)}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                        active ? "bg-surface text-text-primary" : "hover:bg-surface/50 text-text-secondary"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`text-sm truncate ${active ? "text-accent font-medium" : "text-text-primary"}`}>
                          {ch.chapter_number}. {ch.title}
                        </p>
                        <p className="text-xs text-text-secondary mt-0.5">
                          Pages {ch.start_page}–{ch.end_page}
                        </p>
                      </div>
                      <span className="text-xs tabular-nums shrink-0 text-text-secondary">
                        {formatDuration(ch.duration)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Mini-Player Bar */}
      <footer
        aria-label="Persistent audio player"
        className="h-20 border-t border-border bg-bg-secondary px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-30"
      >
        {/* Book info */}
        <div className="flex items-center gap-3 min-w-0 w-1/3 sm:w-64">
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Open full player"
            className="w-10 shrink-0 rounded overflow-hidden hover:opacity-90"
          >
            <BookCover book={book} className="w-10 aspect-[9/13]" />
          </button>
          <div className="min-w-0">
            <Link
              to={`/books/${book.id}`}
              className="block text-sm font-medium text-text-primary truncate hover:text-accent"
            >
              {book.title}
            </Link>
            <p className="text-xs text-text-secondary truncate">
              {currentChapter.chapter_number}. {currentChapter.title}
            </p>
          </div>
        </div>

        {/* Center transport & seek */}
        <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={prevChapter}
              disabled={!hasPrev}
              aria-label="Previous chapter"
              className="p-1.5 text-text-secondary hover:text-text-primary disabled:opacity-35"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="w-9 h-9 rounded-full bg-accent hover:bg-accent-hover text-bg-primary flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {buffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={nextChapter}
              disabled={!hasNext}
              aria-label="Next chapter"
              className="p-1.5 text-text-secondary hover:text-text-primary disabled:opacity-35"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 w-full">
            <span className="text-[11px] text-text-secondary tabular-nums w-10 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration || 1}
              step={0.5}
              value={Math.min(currentTime, effectiveDuration || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Seek playback"
              className="vox-range flex-1"
            />
            <span className="text-[11px] text-text-secondary tabular-nums w-10">
              {formatDuration(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center justify-end gap-2 sm:gap-3 w-auto sm:w-64">
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="bg-surface border border-border rounded px-2 py-1 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            {PLAYBACK_SPEEDS.map((sp) => (
              <option key={sp} value={sp}>
                {sp}x
              </option>
            ))}
          </select>

          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className="p-1.5 text-text-secondary hover:text-text-primary"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="vox-range w-16"
            />
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Expand player"
            className="p-1.5 text-text-secondary hover:text-text-primary rounded"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </>
  );
}
