import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Headphones, Play, Plus, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { booksService } from "../services/books";
import { progressService } from "../services/progress";
import { formatDuration, formatDurationHuman } from "../utils/format";
import BookCover from "../components/common/BookCover";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import { ErrorMessage, LoadingState } from "../components/common/LoadingState";
import StatusBadge from "../components/common/StatusBadge";

export default function Dashboard() {
  const { user } = useAuth();
  const { playBook } = usePlayer();
  const toast = useToast();

  const [stats, setStats] = useState(null);
  const [continueList, setContinueList] = useState([]);
  const [recentList, setRecentList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setError("");
    try {
      const [s, c, r] = await Promise.all([
        progressService.getDashboardStats(),
        progressService.getContinueListening(),
        progressService.getRecentlyAdded(),
      ]);
      setStats(s);
      setContinueList(c);
      setRecentList(r);
    } catch (err) {
      setError(err.message || "Unable to load your library overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const handler = () => loadDashboard();
    window.addEventListener("voxbook:progress-updated", handler);
    window.addEventListener("voxbook:library-updated", handler);
    return () => {
      window.removeEventListener("voxbook:progress-updated", handler);
      window.removeEventListener("voxbook:library-updated", handler);
    };
  }, [loadDashboard]);

  const handleResume = async (book) => {
    try {
      const detail = await booksService.get(book.id);
      await playBook(detail, detail.chapters);
    } catch (err) {
      toast.error(err.message || "Could not start playback.");
    }
  };

  if (loading) {
    return <LoadingState message="Loading your reading room..." />;
  }

  const firstName = user?.full_name?.split(" ")[0] || "Reader";

  return (
    <div className="space-y-10 pb-8">
      {/* Welcome & Quick Action */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-border">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1.5">
            Personal Library
          </p>
          <h2 className="font-serif text-3xl text-text-primary">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-text-secondary mt-1.5 max-w-xl">
            Your private collection of documents, study notes, and spoken-word editions.
          </p>
        </div>

        <Link to="/upload" className="shrink-0">
          <Button size="md">
            <Plus className="w-4 h-4" />
            Add a book
          </Button>
        </Link>
      </section>

      <ErrorMessage message={error} onRetry={loadDashboard} />

      {/* Listening Overview (genuine calculated stats) */}
      <section aria-label="Listening Overview">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="border border-border rounded-md bg-bg-secondary px-5 py-4">
            <p className="text-xs text-text-secondary">Books in library</p>
            <p className="font-serif text-2xl text-text-primary mt-1 tabular-nums">
              {stats?.total_books ?? 0}
            </p>
          </div>
          <div className="border border-border rounded-md bg-bg-secondary px-5 py-4">
            <p className="text-xs text-text-secondary">Total listening time</p>
            <p className="font-serif text-2xl text-text-primary mt-1 tabular-nums">
              {formatDurationHuman(stats?.total_listening_seconds ?? 0)}
            </p>
          </div>
          <div className="border border-border rounded-md bg-bg-secondary px-5 py-4">
            <p className="text-xs text-text-secondary">Currently listening</p>
            <p className="font-serif text-2xl text-text-primary mt-1 tabular-nums">
              {stats?.books_in_progress ?? 0}
            </p>
          </div>
          <div className="border border-border rounded-md bg-bg-secondary px-5 py-4">
            <p className="text-xs text-text-secondary">Completed</p>
            <p className="font-serif text-2xl text-text-primary mt-1 tabular-nums">
              {stats?.books_completed ?? 0}
            </p>
          </div>
        </div>
      </section>

      {/* Continue Listening */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl text-text-primary">Continue Listening</h3>
          {continueList.length > 0 && (
            <Link to="/history" className="text-xs text-accent hover:text-accent-hover">
              View history
            </Link>
          )}
        </div>

        {continueList.length === 0 ? (
          <EmptyState
            icon={Headphones}
            title="No active listening sessions"
            description="Once you begin listening to a generated audiobook, your saved position will appear here so you can resume right where you left off."
            action={
              <Link to="/upload">
                <Button variant="secondary" size="sm">
                  <Upload className="w-4 h-4" />
                  Upload a PDF
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {continueList.map((book) => (
              <div
                key={book.id}
                className="flex items-center gap-4 p-4 border border-border rounded-md bg-bg-secondary hover:border-border/90 transition-colors"
              >
                <Link to={`/books/${book.id}`} className="w-16 shrink-0">
                  <BookCover book={book} className="w-16 aspect-[9/13]" />
                </Link>
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/books/${book.id}`}
                    className="font-serif text-lg text-text-primary hover:text-accent truncate block"
                  >
                    {book.title}
                  </Link>
                  <p className="text-xs text-text-secondary truncate mt-0.5">
                    {book.last_chapter_title || "Chapter 1"} · {formatDuration(book.last_position)}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent rounded-full"
                        style={{ width: `${Math.min(100, book.progress_percent || 0)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-text-secondary tabular-nums">
                      {Math.round(book.progress_percent || 0)}%
                    </span>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleResume(book)}
                  aria-label={`Resume ${book.title}`}
                  className="shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recently Added */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl text-text-primary">Recently Added</h3>
          {recentList.length > 0 && (
            <Link to="/library" className="text-xs text-accent hover:text-accent-hover">
              View all books
            </Link>
          )}
        </div>

        {recentList.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Your library is empty"
            description="Upload a PDF textbook, paper, notes, or book to extract its chapters and prepare a personal spoken edition."
            action={
              <Link to="/upload">
                <Button size="md">
                  <Plus className="w-4 h-4" />
                  Add your first book
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="border border-border rounded-md bg-bg-secondary divide-y divide-border/70">
            {recentList.map((book) => (
              <Link
                key={book.id}
                to={`/books/${book.id}`}
                className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-surface/40 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-10 shrink-0">
                    <BookCover book={book} className="w-10 aspect-[9/13]" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-base text-text-primary truncate">
                      {book.title}
                    </p>
                    <p className="text-xs text-text-secondary truncate mt-0.5">
                      {book.author || "Personal Edition"}
                      {book.total_chapters > 0
                        ? ` · ${book.total_chapters} ${book.total_chapters === 1 ? "chapter" : "chapters"}`
                        : ""}
                      {book.total_duration > 0
                        ? ` · ${formatDurationHuman(book.total_duration)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <StatusBadge status={book.status} />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
