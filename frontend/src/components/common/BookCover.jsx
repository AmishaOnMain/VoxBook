import React from "react";

export default function BookCover({ book, className = "w-full aspect-[9/13]" }) {
  return (
    <div
      className={`relative overflow-hidden rounded border border-border bg-surface shrink-0 ${className}`}
    >
      <img
        src={book?.cover_url || `/api/books/${book?.id}/cover`}
        alt={`Cover for ${book?.title || "Book"}`}
        className="w-full h-full object-cover block"
        loading="lazy"
      />
    </div>
  );
}
