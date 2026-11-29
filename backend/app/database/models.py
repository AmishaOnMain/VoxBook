from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database.connection import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)

    books = relationship("Book", back_populates="user", cascade="all, delete-orphan")
    settings = relationship("UserSettings", back_populates="user", uselist=False, cascade="all, delete-orphan")
    listening_progress = relationship("ListeningProgress", back_populates="user", cascade="all, delete-orphan")
    generation_jobs = relationship("GenerationJob", back_populates="user", cascade="all, delete-orphan")


class Book(Base):
    __tablename__ = "books"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(300), nullable=False)
    author = Column(String(200), nullable=True)
    original_filename = Column(String(300), nullable=False)
    file_path = Column(String(500), nullable=False)
    cover_path = Column(String(500), nullable=True)
    file_size = Column(Integer, default=0, nullable=False)
    upload_date = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    # Status values: uploaded, extracting, ready_to_review, generating_audio, ready_to_listen, failed
    status = Column(String(40), default="uploaded", nullable=False, index=True)
    status_message = Column(Text, nullable=True)
    total_pages = Column(Integer, default=0, nullable=False)
    total_chapters = Column(Integer, default=0, nullable=False)
    total_duration = Column(Float, default=0.0, nullable=False)
    narration_mode = Column(String(30), default="faithful", nullable=False)
    selected_voice = Column(String(100), default="en-US-AriaNeural", nullable=False)
    playback_speed = Column(Float, default=1.0, nullable=False)
    last_position = Column(Float, default=0.0, nullable=False)
    last_chapter_id = Column(Integer, nullable=True)
    last_listened_at = Column(DateTime(timezone=True), nullable=True)
    # completion_status: not_started, in_progress, completed
    completion_status = Column(String(30), default="not_started", nullable=False)

    user = relationship("User", back_populates="books")
    chapters = relationship(
        "Chapter",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="Chapter.chapter_number",
    )
    listening_progress = relationship("ListeningProgress", back_populates="book", cascade="all, delete-orphan")
    generation_jobs = relationship(
        "GenerationJob",
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="GenerationJob.created_at.desc()",
    )

    __table_args__ = (
        Index("ix_books_user_upload", "user_id", "upload_date"),
        Index("ix_books_user_listened", "user_id", "last_listened_at"),
    )


class Chapter(Base):
    __tablename__ = "chapters"

    id = Column(Integer, primary_key=True, index=True)
    book_id = Column(Integer, ForeignKey("books.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(300), nullable=False)
    chapter_number = Column(Integer, nullable=False)
    start_page = Column(Integer, nullable=False)
    end_page = Column(Integer, nullable=False)
    extracted_text = Column(Text, nullable=False)
    narration_text = Column(Text, nullable=True)
    audio_path = Column(String(500), nullable=True)
    duration = Column(Float, default=0.0, nullable=False)
    # generation_status: pending, generating, completed, failed
    generation_status = Column(String(30), default="pending", nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)

    book = relationship("Book", back_populates="chapters")
    listening_progress = relationship("ListeningProgress", back_populates="chapter", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint("book_id", "chapter_number", name="uq_book_chapter_number"),
    )


class ListeningProgress(Base):
    __tablename__ = "listening_progress"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    book_id = Column(Integer, ForeignKey("books.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_id = Column(Integer, ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False, index=True)
    playback_position = Column(Float, default=0.0, nullable=False)
    total_listened_seconds = Column(Float, default=0.0, nullable=False)
    last_updated = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="listening_progress")
    book = relationship("Book", back_populates="listening_progress")
    chapter = relationship("Chapter", back_populates="listening_progress")

    __table_args__ = (
        UniqueConstraint("user_id", "book_id", "chapter_id", name="uq_user_book_chapter_progress"),
    )


class UserSettings(Base):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    default_narration_mode = Column(String(30), default="faithful", nullable=False)
    default_voice = Column(String(100), default="en-US-AriaNeural", nullable=False)
    default_playback_speed = Column(Float, default=1.0, nullable=False)
    preferred_language = Column(String(30), default="en-US", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="settings")


class GenerationJob(Base):
    __tablename__ = "generation_jobs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    book_id = Column(Integer, ForeignKey("books.id", ondelete="CASCADE"), nullable=False, index=True)
    job_type = Column(String(50), default="audio_generation", nullable=False)
    # status: queued, running, completed, failed
    status = Column(String(30), default="queued", nullable=False, index=True)
    current_step = Column(String(255), nullable=True)
    total_steps = Column(Integer, default=0, nullable=False)
    completed_steps = Column(Integer, default=0, nullable=False)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="generation_jobs")
    book = relationship("Book", back_populates="generation_jobs")
