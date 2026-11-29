import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
} from "lucide-react";
import { PLAYBACK_SPEEDS, usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { audioService } from "../services/audio";
import { booksService } from "../services/books";
import { formatDate, formatDuration, formatDurationHuman } from "../utils/format";
import DeleteBookModal from "../components/books/DeleteBookModal";
import BookCover from "../components/common/BookCover";
import Button from "../components/common/Button";
import { ErrorMessage, LoadingState } from "../components/common/LoadingState";
import StatusBadge from "../components/common/StatusBadge";

export default function BookDetailsPage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { playBook, currentChapter, isPlaying, book: playingBook } = usePlayer();

  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Metadata editing
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaAuthor, setMetaAuthor] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  // Narration & Audio preferences
  const [narrationMode, setNarrationMode] = useState("faithful");
  const [selectedVoice, setSelectedVoice] = useState("en-US-AriaNeural");
  const [selectedLanguage, setSelectedLanguage] = useState("en");
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [voices, setVoices] = useState([]);
  const [voicesError, setVoicesError] = useState("");
  const [preparingNarration, setPreparingNarration] = useState(false);
  const [startingAudio, setStartingAudio] = useState(false);

  // Generation job polling
  const [job, setJob] = useState(null);
  const pollTimerRef = useRef(null);

  // Chapter text inspection / editing
  const [selectedChapterDetail, setSelectedChapterDetail] = useState(null);
  const [loadingChapter, setLoadingChapter] = useState(false);
  const [textViewTab, setTextViewTab] = useState("narration"); // "extracted" | "narration"
  const [editableChapterTitle, setEditableChapterTitle] = useState("");
  const [editableNarrationText, setEditableNarrationText] = useState("");
  const [savingChapter, setSavingChapter] = useState(false);

  // Process / Delete
  const [processingPdf, setProcessingPdf] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadBook = useCallback(async () => {
    try {
      const data = await booksService.get(bookId);
      setBook(data);
      setMetaTitle(data.title || "");
      setMetaAuthor(data.author || "");
      setNarrationMode(data.narration_mode || "faithful");
      setSelectedVoice(data.selected_voice || "en-US-AriaNeural");
      setPlaybackSpeed(data.playback_speed || 1);
      if (data.selected_voice && data.selected_voice.includes("-")) {
        setSelectedLanguage(data.selected_voice.split("-")[0]);
      }

      if (data.latest_job_id) {
        try {
          const latest = await audioService.getJob(data.latest_job_id);
          setJob(latest);
        } catch {
          setJob(null);
        }
      } else {
        setJob(null);
      }
      setError("");
    } catch (err) {
      setError(err.message || "Could not load book details.");
    } finally {
      setLoading(false);
    }
  }, [bookId]);

  useEffect(() => {
    loadBook();
  }, [loadBook]);

  useEffect(() => {
    let active = true;
    audioService
      .listVoices()
      .then((list) => {
        if (active) {
          setVoices(list || []);
          setVoicesError("");
        }
      })
      .catch((err) => {
        if (active) {
          setVoicesError(err.message || "Unable to load available voices.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll active generation job
  useEffect(() => {
    if (!job || !["queued", "running"].includes(job.status)) {
      return undefined;
    }

    pollTimerRef.current = setInterval(async () => {
      try {
        const updated = await audioService.getJob(job.id);
        setJob(updated);
        if (!["queued", "running"].includes(updated.status)) {
          clearInterval(pollTimerRef.current);
          await loadBook();
          window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
          if (updated.status === "completed") {
            toast.success("Audiobook generation completed.");
          } else if (updated.status === "failed") {
            toast.error(updated.error_message || "Audio generation failed.");
          }
        }
      } catch {
        // Ignore transient poll error
      }
    }, 1200);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [job, loadBook, toast]);

  const languageCodes = useMemo(() => {
    const codes = new Set();
    voices.forEach((v) => {
      const lang = (v.locale || "").split("-")[0];
      if (lang) codes.add(lang);
    });
    return Array.from(codes).sort();
  }, [voices]);

  const filteredVoices = useMemo(() => {
    if (!voices.length) return [];
    const matches = voices.filter((v) =>
      selectedLanguage ? v.locale.toLowerCase().startsWith(selectedLanguage.toLowerCase()) : true
    );
    return matches.length ? matches : voices;
  }, [voices, selectedLanguage]);

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!metaTitle.trim()) {
      toast.error("Book title cannot be empty.");
      return;
    }
    setSavingMeta(true);
    try {
      const updated = await booksService.update(book.id, {
        title: metaTitle.trim(),
        author: metaAuthor.trim(),
      });
      setBook(updated);
      setEditingMeta(false);
      toast.success("Book details updated.");
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
    } catch (err) {
      toast.error(err.message || "Failed to update details.");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleProcessPdf = async () => {
    setProcessingPdf(true);
    try {
      const updated = await booksService.process(book.id);
      setBook(updated);
      toast.success("Document text extracted and organized.");
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
    } catch (err) {
      toast.error(err.message || "Document extraction failed.");
      await loadBook();
    } finally {
      setProcessingPdf(false);
    }
  };

  const handlePrepareNarration = async (modeOverride = null) => {
    const modeToUse = modeOverride || narrationMode;
    setPreparingNarration(true);
    try {
      await booksService.prepareNarration(book.id, {
        mode: modeToUse,
        use_optional_enhancer: false,
      });
      await loadBook();
      if (selectedChapterDetail) {
        const refreshed = await booksService.getChapter(book.id, selectedChapterDetail.id);
        setSelectedChapterDetail(refreshed);
        setEditableNarrationText(refreshed.narration_text || "");
      }
      toast.success(`Prepared ${modeToUse} narration text.`);
    } catch (err) {
      toast.error(err.message || "Could not prepare narration text.");
    } finally {
      setPreparingNarration(false);
    }
  };

  const handleGenerateAudio = async () => {
    setStartingAudio(true);
    try {
      const newJob = await audioService.generateAudio(book.id, {
        narration_mode: narrationMode,
        voice: selectedVoice,
        speed: playbackSpeed,
      });
      setJob(newJob);
      setBook((prev) => (prev ? { ...prev, status: "generating_audio", status_message: null } : prev));
      toast.info("Audio generation started.");
    } catch (err) {
      toast.error(err.message || "Failed to start audio generation.");
    } finally {
      setStartingAudio(false);
    }
  };

  const handleRetryJob = async () => {
    if (!job?.id) return;
    try {
      const retried = await audioService.retryJob(job.id);
      setJob(retried);
      setBook((prev) => (prev ? { ...prev, status: "generating_audio", status_message: null } : prev));
      toast.info("Retrying audio generation...");
    } catch (err) {
      toast.error(err.message || "Could not retry job.");
    }
  };

  const handleInspectChapter = async (chapter) => {
    setLoadingChapter(true);
    try {
      // Ensure narration preview exists if not prepared yet
      if (!chapter.has_narration_text) {
        await booksService.getNarrationPreview(book.id);
      }
      const detail = await booksService.getChapter(book.id, chapter.id);
      setSelectedChapterDetail(detail);
      setEditableChapterTitle(detail.title);
      setEditableNarrationText(detail.narration_text || detail.extracted_text);
      setTextViewTab(detail.narration_text ? "narration" : "extracted");
    } catch (err) {
      toast.error(err.message || "Failed to load chapter text.");
    } finally {
      setLoadingChapter(false);
    }
  };

  const handleSaveChapterEdits = async () => {
    if (!selectedChapterDetail) return;
    setSavingChapter(true);
    try {
      const updated = await booksService.updateChapter(book.id, selectedChapterDetail.id, {
        title: editableChapterTitle.trim() || selectedChapterDetail.title,
        narration_text: editableNarrationText,
      });
      setSelectedChapterDetail(updated);
      await loadBook();
      toast.success("Chapter updates saved.");
    } catch (err) {
      toast.error(err.message || "Failed to save chapter.");
    } finally {
      setSavingChapter(false);
    }
  };

  const handleDeleteBook = async () => {
    setDeleting(true);
    try {
      await booksService.remove(book.id);
      toast.success(`Deleted "${book.title}".`);
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
      navigate("/library", { replace: true });
    } catch (err) {
      toast.error(err.message || "Failed to delete book.");
      setDeleting(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading book edition..." />;
  }

  if (error && !book) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate("/library")}>
          <ArrowLeft className="w-4 h-4" /> Back to Library
        </Button>
        <ErrorMessage message={error} onRetry={loadBook} />
      </div>
    );
  }

  if (!book) return null;

  const isGenerating =
    book.status === "generating_audio" || (job && ["queued", "running"].includes(job.status));
  const canPlay = book.status === "ready_to_listen" && book.chapters.some((c) => c.has_audio);
  const hasChapters = book.chapters && book.chapters.length > 0;

  return (
    <div className="space-y-8 pb-12">
      <div>
        <button
          type="button"
          onClick={() => navigate("/library")}
          className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Library
        </button>
      </div>

      {/* Book Header */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-6 pb-8 border-b border-border items-start">
        <div className="md:col-span-3 max-w-[200px]">
          <BookCover book={book} />
        </div>

        <div className="md:col-span-9 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={book.status} />
            <span className="text-xs text-text-secondary">
              Uploaded {formatDate(book.upload_date)}
            </span>
            {book.total_pages > 0 && (
              <span className="text-xs text-text-secondary">
                · {book.total_pages} {book.total_pages === 1 ? "page" : "pages"}
              </span>
            )}
            {book.total_chapters > 0 && (
              <span className="text-xs text-text-secondary">
                · {book.total_chapters} {book.total_chapters === 1 ? "chapter" : "chapters"}
              </span>
            )}
            {book.total_duration > 0 && (
              <span className="text-xs text-text-secondary">
                · {formatDurationHuman(book.total_duration)}
              </span>
            )}
          </div>

          {editingMeta ? (
            <form onSubmit={handleSaveMeta} className="space-y-3 max-w-lg">
              <div>
                <label className="block text-xs text-text-secondary mb-1">Title</label>
                <input
                  type="text"
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                  required
                />
              </div>
              <div>
                <label className="block text-xs text-text-secondary mb-1">Author</label>
                <input
                  type="text"
                  value={metaAuthor}
                  onChange={(e) => setMetaAuthor(e.target.value)}
                  placeholder="Optional author name"
                  className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div className="flex items-center gap-2">
                <Button type="submit" size="sm" disabled={savingMeta}>
                  <Save className="w-3.5 h-3.5" />
                  {savingMeta ? "Saving..." : "Save"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditingMeta(false);
                    setMetaTitle(book.title);
                    setMetaAuthor(book.author || "");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div>
              <div className="flex items-start gap-3">
                <h2 className="font-serif text-3xl text-text-primary leading-tight">
                  {book.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingMeta(true)}
                  aria-label="Edit book title and author"
                  className="mt-1.5 p-1.5 text-text-secondary hover:text-text-primary rounded hover:bg-surface"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-text-secondary mt-1">
                {book.author || "Personal Edition"}
              </p>
            </div>
          )}

          {book.progress_percent > 0 && (
            <div className="max-w-md space-y-1.5 pt-1">
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Listening progress</span>
                <span className="text-accent tabular-nums">
                  {Math.round(book.progress_percent)}%
                </span>
              </div>
              <div className="h-1.5 bg-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{ width: `${Math.min(100, book.progress_percent)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {canPlay && (
              <Button onClick={() => playBook(book, book.chapters)}>
                <Play className="w-4 h-4" />
                {book.last_chapter_id && book.last_position > 0
                  ? "Resume Listening"
                  : "Listen Now"}
              </Button>
            )}

            {(book.status === "uploaded" || (book.status === "failed" && !hasChapters)) && (
              <Button onClick={handleProcessPdf} disabled={processingPdf}>
                {processingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Extracting Document...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Extract Text & Chapters
                  </>
                )}
              </Button>
            )}

            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="w-4 h-4" />
              Delete Book
            </Button>
          </div>
        </div>
      </section>

      {/* Failure / Status Message */}
      {book.status === "failed" && book.status_message && (
        <div className="space-y-3">
          <ErrorMessage message={book.status_message} />
          {job && job.status === "failed" && hasChapters && (
            <Button variant="secondary" size="sm" onClick={handleRetryJob}>
              <RotateCcw className="w-4 h-4" />
              Retry Failed Audio Generation
            </Button>
          )}
        </div>
      )}

      {/* Real-time Generation Progress */}
      {isGenerating && job && (
        <section className="border border-accent/40 rounded-md bg-bg-secondary p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-accent" />
              <h3 className="text-sm font-medium text-text-primary">
                Generating Spoken Audio
              </h3>
            </div>
            <span className="text-xs font-medium text-accent tabular-nums">
              {job.percentage.toFixed(0)}% ({job.completed_steps} / {job.total_steps} parts)
            </span>
          </div>

          <div className="h-2 bg-surface rounded-full overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${Math.min(100, job.percentage || 0)}%` }}
            />
          </div>

          <p className="text-xs text-text-secondary">
            {job.current_step || "Preparing chunks..."}
          </p>
        </section>
      )}

      {/* Narration Preparation & Audio Generation Studio */}
      {hasChapters && (
        <section className="border border-border rounded-md bg-bg-secondary p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
            <div>
              <h3 className="font-serif text-xl text-text-primary">
                Narration & Audio Settings
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Choose how the document is normalized for speech and select your preferred narrator voice.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handlePrepareNarration()}
              disabled={preparingNarration || isGenerating}
            >
              {preparingNarration ? "Preparing..." : "Refresh Prepared Text"}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Narration Mode */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-text-secondary">
                Narration Mode
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    id: "faithful",
                    name: "Faithful",
                    desc: "Preserves source wording with speech normalization.",
                  },
                  {
                    id: "study",
                    name: "Study",
                    desc: "Adds clear section transitions, pauses, and symbol clarity.",
                  },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setNarrationMode(m.id)}
                    className={`text-left p-3 rounded border transition-colors ${
                      narrationMode === m.id
                        ? "border-accent bg-surface-elevated"
                        : "border-border bg-surface/40 hover:border-text-secondary/50"
                    }`}
                  >
                    <p className="text-sm font-medium text-text-primary">{m.name}</p>
                    <p className="text-[11px] text-text-secondary mt-1 leading-snug">
                      {m.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Voice & Speed */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="book-lang-select"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Language
                  </label>
                  <select
                    id="book-lang-select"
                    value={selectedLanguage}
                    disabled={isGenerating || voices.length === 0}
                    onChange={(e) => {
                      const lang = e.target.value;
                      setSelectedLanguage(lang);
                      const firstMatch = voices.find((v) =>
                        v.locale.toLowerCase().startsWith(lang.toLowerCase())
                      );
                      if (firstMatch) setSelectedVoice(firstMatch.short_name);
                    }}
                    className="w-full bg-surface border border-border rounded px-2.5 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {languageCodes.length === 0 ? (
                      <option value="en">en</option>
                    ) : (
                      languageCodes.map((code) => (
                        <option key={code} value={code}>
                          {code.toUpperCase()}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="book-voice-select"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Narrator Voice
                  </label>
                  <select
                    id="book-voice-select"
                    value={selectedVoice}
                    disabled={isGenerating || filteredVoices.length === 0}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="w-full bg-surface border border-border rounded px-2.5 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {filteredVoices.length === 0 ? (
                      <option value={selectedVoice}>{selectedVoice}</option>
                    ) : (
                      filteredVoices.map((v) => (
                        <option key={v.short_name} value={v.short_name}>
                          {v.short_name} ({v.locale} · {v.gender})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {voicesError && (
                <p className="text-xs text-error">{voicesError}</p>
              )}

              <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div>
                  <label
                    htmlFor="book-speed-select"
                    className="block text-xs font-medium text-text-secondary mb-1.5"
                  >
                    Playback Speed
                  </label>
                  <select
                    id="book-speed-select"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="bg-surface border border-border rounded px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {PLAYBACK_SPEEDS.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}x
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  onClick={handleGenerateAudio}
                  disabled={startingAudio || isGenerating}
                >
                  <Volume2 className="w-4 h-4" />
                  {isGenerating
                    ? "Generating..."
                    : canPlay
                    ? "Regenerate Audiobook"
                    : "Generate Audiobook"}
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Chapters & Text Review */}
      {hasChapters && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chapter List */}
          <div
            className={`${
              selectedChapterDetail ? "lg:col-span-5" : "lg:col-span-12"
            } border border-border rounded-md bg-bg-secondary overflow-hidden`}
          >
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h3 className="font-serif text-lg text-text-primary">
                Chapters ({book.chapters.length})
              </h3>
              <span className="text-xs text-text-secondary">
                Inspect text or play individually
              </span>
            </div>

            <div className="divide-y divide-border/70">
              {book.chapters.map((ch) => {
                const isActive =
                  playingBook?.id === book.id && currentChapter?.id === ch.id;
                const isSelected = selectedChapterDetail?.id === ch.id;

                return (
                  <div
                    key={ch.id}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                      isSelected ? "bg-surface/80" : "hover:bg-surface/40"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-medium truncate ${
                            isActive ? "text-accent" : "text-text-primary"
                          }`}
                        >
                          {ch.chapter_number}. {ch.title}
                        </span>
                        {ch.is_completed && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-success shrink-0"
                            title="Completed"
                          />
                        )}
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5">
                        Pages {ch.start_page}–{ch.end_page} · {ch.word_count.toLocaleString()} words
                        {ch.duration > 0 ? ` · ${formatDuration(ch.duration)}` : ""}
                        {ch.generation_status === "failed" && (
                          <span className="text-error ml-2">Generation failed</span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleInspectChapter(ch)}
                        title="Review extracted and narration text"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Review</span>
                      </Button>

                      {ch.has_audio && (
                        <Button
                          variant={isActive && isPlaying ? "primary" : "secondary"}
                          size="sm"
                          onClick={() => playBook(book, book.chapters, ch.id, 0)}
                          aria-label={`Play ${ch.title}`}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">
                            {isActive && isPlaying ? "Playing" : "Play"}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chapter Text Reviewer / Editor */}
          {selectedChapterDetail && (
            <div className="lg:col-span-7 border border-border rounded-md bg-bg-secondary p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-border">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-wider text-accent">
                    Chapter {selectedChapterDetail.chapter_number} Review
                  </p>
                  <input
                    type="text"
                    value={editableChapterTitle}
                    onChange={(e) => setEditableChapterTitle(e.target.value)}
                    aria-label="Chapter title"
                    className="mt-1 w-full bg-surface border border-border rounded px-2.5 py-1.5 text-sm font-medium text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedChapterDetail(null)}
                  className="text-xs text-text-secondary hover:text-text-primary px-2 py-1"
                >
                  Close
                </button>
              </div>

              {/* Switch between Original Extracted vs Prepared Narration */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded border border-border bg-surface p-0.5">
                  <button
                    type="button"
                    onClick={() => setTextViewTab("narration")}
                    className={`px-3 py-1.5 text-xs rounded transition-colors ${
                      textViewTab === "narration"
                        ? "bg-surface-elevated text-accent font-medium"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Prepared Narration Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextViewTab("extracted")}
                    className={`px-3 py-1.5 text-xs rounded transition-colors ${
                      textViewTab === "extracted"
                        ? "bg-surface-elevated text-accent font-medium"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Original Extracted Text
                  </button>
                </div>

                {textViewTab === "narration" && (
                  <Button
                    size="sm"
                    onClick={handleSaveChapterEdits}
                    disabled={savingChapter}
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingChapter ? "Saving..." : "Save Edits"}
                  </Button>
                )}
              </div>

              {loadingChapter ? (
                <LoadingState message="Loading chapter text..." />
              ) : textViewTab === "extracted" ? (
                <div className="bg-surface/60 border border-border rounded p-4 max-h-96 overflow-y-auto text-sm text-text-secondary whitespace-pre-wrap leading-relaxed">
                  {selectedChapterDetail.extracted_text}
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={editableNarrationText}
                    onChange={(e) => setEditableNarrationText(e.target.value)}
                    rows={14}
                    aria-label="Prepared narration text"
                    className="w-full bg-surface border border-border rounded p-3.5 text-sm text-text-primary leading-relaxed focus:outline-none focus:border-accent"
                  />
                  <p className="text-[11px] text-text-secondary">
                    You can refine phrasing or pronunciation before generating audio. Changes save directly to this chapter.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <DeleteBookModal
        book={book}
        open={deleteOpen}
        loading={deleting}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteBook}
      />
    </div>
  );
}
