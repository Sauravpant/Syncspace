import logging
import re

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from app.models import PdfRequest
from app.services.pdf_service import render_pdf

router = APIRouter(prefix="/export", tags=["export"])
logger = logging.getLogger(__name__)


@router.post("/pdf")
async def export_pdf(req: PdfRequest) -> Response:
    try:
        pdf = await run_in_threadpool(render_pdf, req)
    except OSError as exc:  # missing Pango/Cairo libraries
        logger.error("PDF rendering unavailable: %r", exc)
        raise HTTPException(503, "PDF export is not available on this server") from exc
    filename = re.sub(r"[^\w\- ]+", "", req.title).strip() or "document"
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}.pdf"'},
    )
