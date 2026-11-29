import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LayoutGrid, List, Library as LibraryIcon, Plus, Search } from "lucide-react";
import { usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { booksService } from "../services/books";
import BookCard from "../components/books/BookCard";
import DeleteBookModal from "../components/books/DeleteBookModal";
import Button from "../components/common/Button";
import EmptyState from "../components/common/EmptyState";
import { ErrorMessage, LoadingState } from "../components/common/LoadingState";

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "uploaded", label: "Uploaded" },
  { value: "extracting", label: "Extracting" },
  { value: "ready_to_review", label: "Ready to review" },
  { value: "generating_audio", label: "Generating audio" },
  { value: "ready_to_listen", label: "Ready to listen" },
  { value: "failed", label: "Failed" },
];

export default function Library() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { playBook } = usePlayer();
  const toast = useToast();

  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("grid");
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q") || "";
    setSearch(q);
  }, [searchParams]);

  const fetchBooks = useCallback(async () => {
    setError("");
    try {
      const data = await booksService.list({
        search,
        status: statusFilter,
        sort,
      });
      setBooks(data.items || []);
    } catch (err) {
      setError(err.message || "Failed to load library.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBooks();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchBooks]);

  const handlePlay = async (book) => {
    try {
      const detail = await booksService.get(book.id);
      await playBook(detail, detail.chapters);
    } catch (err) {
      toast.error(err.message || "Unable to play book.");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await booksService.remove(deleteTarget.id);
      toast.success(`Removed "${deleteTarget.title}" from your library.`);
      setBooks((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      setDeleteTarget(null);
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
    } catch (err) {
      toast.error(err.message || "Failed to delete book.");
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all";

  return (
    <div className="space-y-6 pb-8">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              if (val) {
                setSearchParams({ q: val }, { replace: true });
              } else {
                setSearchParams({}, { replace: true });
              }
            }}
            placeholder="Search by book title, author, or chapter..."
            aria-label="Filter books"
            className="w-full bg-bg-secondary border border-border rounded-md pl-9 pr-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-bg-secondary border border-border rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort books"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="bg-bg-secondary border border-border rounded-md px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
          >
            <option value="recent">Recently added</option>
            <option value="oldest">Oldest first</option>
            <option value="title_asc">Title (A–Z)</option>
            <option value="title_desc">Title (Z–A)</option>
          </select>

          <div className="flex items-center border border-border rounded-md bg-bg-secondary p-0.5">
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-label="Grid view"
              aria-pressed={view === "grid"}
              className={`p-1.5 rounded ${
                view === "grid"
                  ? "bg-surface-elevated text-accent"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="List view"
              aria-pressed={view === "list"}
              className={`p-1.5 rounded ${
                view === "list"
                  ? "bg-surface-elevated text-accent"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <ErrorMessage message={error} onRetry={fetchBooks} />

      {loading ? (
        <LoadingState message="Loading your library..." />
      ) : books.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon={Search}
            title="No matching books found"
            description="Try adjusting your search keywords or status filter."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setSearchParams({}, { replace: true });
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={LibraryIcon}
            title="Your personal library is empty"
            description="Upload a PDF document to extract chapters, prepare narration, and build your personal audiobook shelf."
            action={
              <Link to="/upload">
                <Button>
                  <Plus className="w-4 h-4" />
                  Upload a PDF
                </Button>
              </Link>
            }
          />
        )
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {books.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              view="grid"
              onPlay={handlePlay}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      ) : (
        <div className="border border-border rounded-md bg-bg-secondary overflow-hidden">
          {books.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              view="list"
              onPlay={handlePlay}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      <DeleteBookModal
        book={deleteTarget}
        open={Boolean(deleteTarget)}
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
