from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.database.models import (
    Book,
    Chapter,
    GenerationJob,
    ListeningProgress,
    User,
    UserSettings,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Repository:
    # --- Users ---
    @staticmethod
    def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
        return db.query(User).filter(User.id == user_id).first()

    @staticmethod
    def get_user_by_email(db: Session, email: str) -> Optional[User]:
        return db.query(User).filter(User.email == email.lower().strip()).first()

    @staticmethod
    def create_user(db: Session, full_name: str, email: str, password_hash: str) -> User:
        user = User(
            full_name=full_name,
            email=email.lower().strip(),
            password_hash=password_hash,
            is_active=True,
        )
        db.add(user)
        db.flush()
        settings_row = UserSettings(user_id=user.id)
        db.add(settings_row)
        db.commit()
        db.refresh(user)
        return user

    # --- Settings ---
    @staticmethod
    def get_or_create_user_settings(db: Session, user_id: int) -> UserSettings:
        row = db.query(UserSettings).filter(UserSettings.user_id == user_id).first()
        if not row:
            row = UserSettings(user_id=user_id)
            db.add(row)
            db.commit()
            db.refresh(row)
        return row

    # --- Books (strictly scoped by user_id) ---
    @staticmethod
    def get_user_book(db: Session, user_id: int, book_id: int) -> Optional[Book]:
        return (
            db.query(Book)
            .filter(Book.id == book_id, Book.user_id == user_id)
            .first()
        )

    @staticmethod
    def list_user_books(
        db: Session,
        user_id: int,
        search: Optional[str] = None,
        status_filter: Optional[str] = None,
        sort: str = "recent",
    ) -> List[Book]:
        query = db.query(Book).filter(Book.user_id == user_id)

        if status_filter and status_filter != "all":
            query = query.filter(Book.status == status_filter)

        if search and search.strip():
            term = f"%{search.strip()}%"
            chapter_book_ids = (
                db.query(Chapter.book_id)
                .join(Book, Book.id == Chapter.book_id)
                .filter(Book.user_id == user_id, Chapter.title.ilike(term))
            )
            query = query.filter(
                or_(
                    Book.title.ilike(term),
                    Book.author.ilike(term),
                    Book.id.in_(chapter_book_ids),
                )
            )

        if sort == "title_asc":
            query = query.order_by(func.lower(Book.title).asc(), Book.upload_date.desc())
        elif sort == "title_desc":
            query = query.order_by(func.lower(Book.title).desc(), Book.upload_date.desc())
        elif sort == "oldest":
            query = query.order_by(Book.upload_date.asc())
        else:
            query = query.order_by(Book.upload_date.desc())

        return query.all()

    # --- Chapters (ownership verified via parent book) ---
    @staticmethod
    def get_user_chapter(db: Session, user_id: int, book_id: int, chapter_id: int) -> Optional[Chapter]:
        return (
            db.query(Chapter)
            .join(Book, Book.id == Chapter.book_id)
            .filter(
                Chapter.id == chapter_id,
                Chapter.book_id == book_id,
                Book.user_id == user_id,
            )
            .first()
        )

    @staticmethod
    def list_book_chapters(db: Session, user_id: int, book_id: int) -> List[Chapter]:
        return (
            db.query(Chapter)
            .join(Book, Book.id == Chapter.book_id)
            .filter(Chapter.book_id == book_id, Book.user_id == user_id)
            .order_by(Chapter.chapter_number.asc())
            .all()
        )

    # --- Generation Jobs ---
    @staticmethod
    def get_user_job(db: Session, user_id: int, job_id: int) -> Optional[GenerationJob]:
        return (
            db.query(GenerationJob)
            .filter(GenerationJob.id == job_id, GenerationJob.user_id == user_id)
            .first()
        )

    @staticmethod
    def get_latest_book_job(db: Session, user_id: int, book_id: int) -> Optional[GenerationJob]:
        return (
            db.query(GenerationJob)
            .filter(GenerationJob.book_id == book_id, GenerationJob.user_id == user_id)
            .order_by(GenerationJob.created_at.desc(), GenerationJob.id.desc())
            .first()
        )

    # --- Listening Progress ---
    @staticmethod
    def get_chapter_progress(
        db: Session, user_id: int, book_id: int, chapter_id: int
    ) -> Optional[ListeningProgress]:
        return (
            db.query(ListeningProgress)
            .filter(
                ListeningProgress.user_id == user_id,
                ListeningProgress.book_id == book_id,
                ListeningProgress.chapter_id == chapter_id,
            )
            .first()
        )

    @staticmethod
    def list_book_chapter_progress(db: Session, user_id: int, book_id: int) -> List[ListeningProgress]:
        return (
            db.query(ListeningProgress)
            .filter(
                ListeningProgress.user_id == user_id,
                ListeningProgress.book_id == book_id,
            )
            .all()
        )
