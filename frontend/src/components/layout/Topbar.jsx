import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, Plus, Search } from "lucide-react";
import Button from "../common/Button";

const TITLES = [
  { match: (p) => p === "/", title: "Home" },
  { match: (p) => p.startsWith("/library"), title: "My Library" },
  { match: (p) => p.startsWith("/upload"), title: "Upload Document" },
  { match: (p) => p.startsWith("/history"), title: "Listening History" },
  { match: (p) => p.startsWith("/settings"), title: "Settings" },
  { match: (p) => p.startsWith("/books/"), title: "Book Edition" },
];

export default function Topbar({ onOpenMenu }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const current = TITLES.find((t) => t.match(location.pathname)) || { title: "VoxBook" };
  const showSearch = location.pathname === "/" || location.pathname.startsWith("/library");

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/library?q=${encodeURIComponent(trimmed)}` : "/library");
  };

  return (
    <header className="h-16 border-b border-border bg-bg-primary/95 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 text-text-secondary hover:text-text-primary rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="font-serif text-xl sm:text-2xl text-text-primary truncate">
          {current.title}
        </h1>
      </div>

      <div className="flex items-center gap-3">
        {showSearch && (
          <form onSubmit={handleSearchSubmit} className="hidden sm:block relative w-56 md:w-72">
            <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search books, authors, chapters..."
              aria-label="Search library"
              className="w-full bg-bg-secondary border border-border rounded-md pl-9 pr-3 py-1.5 text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:border-accent"
            />
          </form>
        )}

        {location.pathname !== "/upload" && (
          <Link to="/upload">
            <Button size="sm">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add Book</span>
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
