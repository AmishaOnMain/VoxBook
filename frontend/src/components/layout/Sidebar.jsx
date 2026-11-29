import React, { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Clock,
  Home,
  Library,
  LogOut,
  Settings,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { progressService } from "../../services/progress";
import { formatBytes } from "../../utils/format";

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/library", label: "My Library", icon: Library },
  { to: "/upload", label: "Upload", icon: Upload },
  { to: "/history", label: "Listening History", icon: Clock },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [librarySummary, setLibrarySummary] = useState({ books: 0, bytes: 0 });

  useEffect(() => {
    let active = true;
    const loadInfo = async () => {
      try {
        const [stats, storage] = await Promise.all([
          progressService.getDashboardStats(),
          progressService.getStorageInfo(),
        ]);
        if (active) {
          setLibrarySummary({
            books: stats.total_books || 0,
            bytes: storage.total_bytes || 0,
          });
        }
      } catch {
        // Ignore transient sidebar summary error
      }
    };
    loadInfo();
    const handler = () => loadInfo();
    window.addEventListener("voxbook:library-updated", handler);
    return () => {
      active = false;
      window.removeEventListener("voxbook:library-updated", handler);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const navContent = (
    <div className="flex flex-col h-full bg-bg-secondary border-r border-border w-64">
      <div className="flex items-center justify-between px-6 h-16 border-b border-border">
        <NavLink
          to="/"
          onClick={onClose}
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
        >
          <BookOpen className="w-5 h-5 text-accent" strokeWidth={1.75} />
          <span className="font-serif text-xl tracking-tight text-text-primary">
            VoxBook
          </span>
        </NavLink>
        {mobileOpen && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="lg:hidden p-1 text-text-secondary hover:text-text-primary"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-r-md transition-colors border-l-2 ${
                isActive
                  ? "bg-surface text-text-primary border-accent font-medium"
                  : "text-text-secondary border-transparent hover:text-text-primary hover:bg-surface/50"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? "text-accent" : "text-text-secondary"}`}
                  strokeWidth={1.75}
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-border space-y-3">
        <div className="px-2 py-2 rounded bg-surface/60 border border-border/70">
          <p className="text-[11px] uppercase tracking-wider text-text-secondary mb-0.5">
            Personal Archive
          </p>
          <p className="text-xs text-text-primary">
            {librarySummary.books} {librarySummary.books === 1 ? "book" : "books"} ·{" "}
            {formatBytes(librarySummary.bytes)}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-primary truncate">
              {user?.full_name}
            </p>
            <p className="text-[11px] text-text-secondary truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 text-text-secondary hover:text-text-primary hover:bg-surface rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-50 flex">{navContent}</div>
        </div>
      )}
    </>
  );
}
