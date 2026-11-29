import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Play, Upload } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { booksService } from "../services/books";
import { progressService } from "../services/progress";
import { formatDateTime, formatDuration, formatDurationHuman } from "../utils/format";
import BookCover from "../components/common/BookCover";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import { ErrorMessage, LoadingState } from "../components/common/LoadingState";

export default function ListeningHistory() {
  const { playBook } = usePlayer();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    setError("");
    try {
      const data = await progressService.getHistory();
      setItems(data || []);
    } catch (err) {
      setError(err.message || "Unable to load listening history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
    const handler = () => loadHistory();
    window.addEventListener("voxbook:progress-updated", handler);
    return () => window.removeEventListener("voxbook:progress-updated", handler);
  }, [loadHistory]);

  const handleResume = async (bookId) => {
    try {
      const detail = await booksService.get(bookId);
      await playBook(detail, detail.chapters);
    } catch (err) {
      toast.error(err.message || "Unable to resume playback.");
    }
  };

  if (loading) {
    return <LoadingState message="Loading listening history..." />;
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="pb-4 border-b border-border">
        <h2 className="font-serif text-2xl text-text-primary">Listening History</h2>
        <p className="text-sm text-text-secondary mt-1">
          Every audiobook session recorded for your account, ordered by most recent playback.
        </p>
      </div>

      <ErrorMessage message={error} onRetry={loadHistory} />

      {items.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No listening history yet"
          description="Your listening history is created automatically as you play your generated audiobooks."
          action={
            <Link to="/library">
              <Button variant="secondary" size="sm">
                <Upload className="w-4 h-4" />
                Browse My Library
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="border border-border rounded-md bg-bg-secondary divide-y divide-border/70">
          {items.map((item) => (
            <div
              key={item.book_id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-surface/40 transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <Link to={`/books/${item.book_id}`} className="w-12 shrink-0">
                  <BookCover book={{ id: item.book_id, title: item.title, cover_url: item.cover_url }} className="w-12 aspect-[9/13]" />
                </Link>
                <div className="min-w-0">
                  <Link
                    to={`/books/${item.book_id}`}
                    className="font-serif text-lg text-text-primary hover:text-accent truncate block"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-text-secondary mt-0.5 truncate">
                    {item.author || "Personal Edition"} · Last listened {formatDateTime(item.last_listened_at)}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {item.last_chapter_title ? `${item.last_chapter_title} · ` : ""}
                    Position {formatDuration(item.last_position)}
                    {item.total_duration > 0 ? ` of ${formatDurationHuman(item.total_duration)}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="w-28 space-y-1">
                  <div className="flex justify-between text-[11px] text-text-secondary">
                    <span>{item.completion_status === "completed" ? "Completed" : "Progress"}</span>
                    <span className="text-accent tabular-nums">{Math.round(item.progress_percent)}%</span>
                  </div>
                  <div className="h-1.5 bg-surface rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent rounded-full"
                      style={{ width: `${Math.min(100, item.progress_percent)}%` }}
                    />
                  </div>
                </div>

                <Button size="sm" onClick={() => handleResume(item.book_id)}>
                  <Play className="w-3.5 h-3.5" />
                  {item.completion_status === "completed" ? "Listen Again" : "Resume"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
