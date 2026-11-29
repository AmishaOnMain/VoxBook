import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Upload as UploadIcon, X } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { booksService } from "../services/books";
import { formatBytes } from "../utils/format";
import Button from "../components/common/Button";
import { ErrorMessage } from "../components/common/LoadingState";

const MAX_CLIENT_MB = 50;

export default function UploadPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");

  const validateAndSelect = (file) => {
    setError("");
    if (!file) return;

    const lower = (file.name || "").toLowerCase();
    if (!lower.endsWith(".pdf") && file.type !== "application/pdf") {
      setError("Only PDF files (.pdf) are currently supported.");
      return;
    }

    if (file.size === 0) {
      setError("The selected file is empty (0 bytes).");
      return;
    }

    if (file.size > MAX_CLIENT_MB * 1024 * 1024) {
      setError(`File exceeds the ${MAX_CLIENT_MB} MB upload limit.`);
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    validateAndSelect(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    setError("");
    setUploading(true);
    setUploadProgress(0);

    let uploadedBook = null;
    try {
      uploadedBook = await booksService.upload(selectedFile, setUploadProgress);
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
      setUploading(false);
      setProcessing(true);

      await booksService.process(uploadedBook.id);
      toast.success("Document uploaded and extracted for review.");
      navigate(`/books/${uploadedBook.id}`);
    } catch (err) {
      setUploading(false);
      setProcessing(false);
      if (uploadedBook?.id) {
        // Still navigate to book details where the exact backend error & delete option are shown
        toast.error(err.message || "PDF processing failed.");
        navigate(`/books/${uploadedBook.id}`);
      } else {
        setError(err.message || "Upload failed. Please check the file.");
      }
    }
  };

  const busy = uploading || processing;

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-6 pb-10">
      <div>
        <h2 className="font-serif text-2xl text-text-primary">Add a document</h2>
        <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
          Upload a PDF book, textbook, article, or study packet. VoxBook extracts the text,
          detects sections, and lets you review everything before generating audio.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <ErrorMessage message={error} />

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={busy ? undefined : handleDrop}
          className={`border border-dashed rounded-md px-6 py-12 text-center transition-colors ${
            dragging
              ? "border-accent bg-accent/5"
              : "border-border bg-bg-secondary hover:border-text-secondary/60"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              validateAndSelect(e.target.files?.[0]);
              e.target.value = "";
            }}
            disabled={busy}
          />

          <div className="w-11 h-11 rounded-full bg-surface border border-border flex items-center justify-center mx-auto mb-4">
            <UploadIcon className="w-5 h-5 text-accent" strokeWidth={1.75} />
          </div>

          <p className="text-sm text-text-primary font-medium">
            Drag and drop a PDF document here
          </p>
          <p className="text-xs text-text-secondary mt-1.5 mb-5">
            Text-based PDFs up to {MAX_CLIENT_MB} MB
          </p>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            Browse files
          </Button>
        </div>

        {/* Selected file preview */}
        {selectedFile && (
          <div className="border border-border rounded-md bg-bg-secondary p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded bg-surface border border-border flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-accent" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-text-primary font-medium truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>

              {!busy && (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  aria-label="Remove selected file"
                  className="p-1.5 text-text-secondary hover:text-text-primary rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {uploading && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-text-secondary">
                  <span>Uploading PDF...</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 bg-surface rounded-full overflow-hidden">
                  <div
                    className="h-full bg-accent transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {processing && (
              <p className="text-xs text-accent">
                Extracting text, cleaning formatting, and detecting chapters...
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() => navigate("/library")}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={!selectedFile || busy}>
            {uploading
              ? "Uploading..."
              : processing
              ? "Extracting text..."
              : "Upload & Extract Document"}
          </Button>
        </div>
      </form>
    </div>
  );
}
