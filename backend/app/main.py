from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    audio,
    auth,
    books,
    chapters,
    dashboard,
    jobs,
    progress,
    settings as settings_routes,
    upload,
)
from app.config import settings
from app.database.connection import init_db
from app.workers.audio_worker import recover_interrupted_jobs


logger = logging.getLogger("voxbook")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.storage_root.mkdir(parents=True, exist_ok=True)
    init_db()
    recover_interrupted_jobs()
    yield


app = FastAPI(
    title="VoxBook API",
    version="1.0.0",
    description="Personal multi-user audiobook creation and listening platform API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled server error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Please try again."},
    )


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}


app.include_router(auth.router)
app.include_router(upload.router)
app.include_router(books.router)
app.include_router(chapters.router)
app.include_router(audio.router)
app.include_router(jobs.router)
app.include_router(progress.router)
app.include_router(dashboard.router)
app.include_router(settings_routes.router)
