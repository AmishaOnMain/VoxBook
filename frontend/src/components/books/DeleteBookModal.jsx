import React from "react";
import Button from "../common/Button";
import Modal from "../common/Modal";

export default function DeleteBookModal({ book, open, loading, onClose, onConfirm }) {
  if (!book) return null;

  return (
    <Modal open={open} onClose={onClose} title="Delete Audiobook">
      <div className="space-y-4">
        <p className="text-sm text-text-secondary leading-relaxed">
          Are you sure you want to remove{" "}
          <span className="text-text-primary font-medium">"{book.title}"</span> from
          your library? This will permanently delete the uploaded PDF, extracted chapters,
          listening progress, and generated audio files.
        </p>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={loading}>
            {loading ? "Deleting..." : "Delete Book"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
