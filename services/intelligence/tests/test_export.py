import pytest

from app.models import PdfOptions, PdfRequest
from app.services.pdf_service import render_html, safe_url_fetcher


def test_render_html_escapes_title_and_adds_toc():
    req = PdfRequest(
        html="<h1>Intro</h1><p>Hi</p><h2>Next</h2>",
        title="<script>x</script>",
        author="Saurav",
        options=PdfOptions(include_toc=True),
    )
    html = render_html(req)
    assert "<script>x</script>" not in html
    assert "&lt;script&gt;" in html
    assert 'href="#intro"' in html and 'id="intro"' in html
    assert "counter(pages)" in html


@pytest.mark.parametrize(
    "url",
    ["file:///etc/passwd", "http://127.0.0.1:3001/api", "http://localhost/x", "http://10.0.0.5/a"],
)
def test_url_fetcher_blocks_internal_urls(url: str):
    with pytest.raises(ValueError):
        safe_url_fetcher(url)


def test_pdf_render():
    weasyprint = pytest.importorskip("weasyprint", exc_type=OSError)
    assert weasyprint
    from app.services.pdf_service import render_pdf

    pdf = render_pdf(PdfRequest(html="<h1>Hello</h1><p>World</p>", title="Test"))
    assert pdf.startswith(b"%PDF")
