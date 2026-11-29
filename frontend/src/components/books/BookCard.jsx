import React from "react";
import { Link } from "react-router-dom";
import { Play, Trash2 } from "lucide-react";
import { formatDate, formatDurationHuman } from "../../utils/format";
import BookCover from "../common/BookCover";
import StatusBadge from "../common/StatusBadge";

export default function BookCard({ book, view = "grid", onPlay, onDelete }) {
  const canPlay = book.status === "ready_to_listen";

  if (view === "list") {
    return (
      <div className="flex items-center gap-4 px-4 py-3 border-b border-border/70 hover:bg-surface/40 transition-colors">
        <Link to={`/books/${book.id}`} className="w-11 shrink-0">
          <BookCover book={book} className="w-11 aspect-[9/13]" />
        </Link>

        <div className="flex-1 min-w-0">
          <Link
            to={`/books/${book.id}`}
            className="font-serif text-base text-text-primary hover:text-accent transition-colors truncate block"
          >
            {book.title}
          </Link>
          <p className="text-xs text-text-secondary truncate mt-0.5">
            {book.author || "Personal Edition"} · Uploaded {formatDate(book.upload_date)}
          </p>
        </div>

        <div className="hidden md:flex items-center gap-6 text-xs text-text-secondary shrink-0">
          <span>
            {book.total_chapters} {book.total_chapters === 1 ? "chapter" : "chapters"}
          </span>
          <span className="w-16 text-right tabular-nums">
            {book.total_duration > 0 ? formatDurationHuman(book.total_duration) : "—"}
          </span>
          <div className="w-28 flex justify-end">
            <StatusBadge status={book.status} />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canPlay && (
            <button
              type="button"
              onClick={() => onPlay(book)}
              aria-label={`Play ${book.title}`}
              className="p-2 rounded bg-accent/15 text-accent hover:bg-accent hover:text-bg-primary transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(book)}
            aria-label={`Delete ${book.title}`}
            className="p-2 rounded text-text-secondary hover:text-error hover:bg-error/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <article className="group flex flex-col border border-border rounded-md bg-bg-secondary hover:border-border/90 transition-colors overflow-hidden">
      <Link to={`/books/${book.id}`} className="relative block p-4 pb-3 bg-surface/35">
        <div className="max-w-[160px] mx-auto">
          <BookCover book={book} />
        </div>
      </Link>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <StatusBadge status={book.status} />
            {book.progress_percent > 0 && (
              <span className="text-[11px] text-accent tabular-nums">
                {Math.round(book.progress_percent)}%
              </span>
            )}
          </div>

          <Link
            to={`/books/${book.id}`}
            className="font-serif text-lg leading-snug text-text-primary hover:text-accent transition-colors line-clamp-2 block"
          >
            {book.title}
          </Link>
          <p className="text-xs text-text-secondary mt-1 truncate">
            {book.author || "Personal Edition"}
          </p>
        </div>

        <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-text-secondary">
          <span className="truncate">
            {book.total_chapters > 0
              ? `${book.total_chapters} ch · ${
                  book.total_duration > 0 ? formatDurationHuman(book.total_duration) : formatDate(book.upload_date)
                }`
              : formatDate(book.upload_date)}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {canPlay && (
              <button
                type="button"
                onClick={() => onPlay(book)}
                aria-label={`Play ${book.title}`}
                className="p-1.5 rounded bg-accent/15 text-accent hover:bg-accent hover:text-bg-primary transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(book)}
              aria-label={`Delete ${book.title}`}
              className="p-1.5 rounded text-text-secondary hover:text-error hover:bg-error/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
