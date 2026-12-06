import html as html_lib
import ipaddress
import socket
from typing import Any
from urllib.parse import urlparse

from bs4 import BeautifulSoup

from app.models import PdfRequest
from app.services.analysis_service import build_toc

BASE_CSS = """
@page {{
  size: {page_size};
  margin: {margin};
  {header}
  {footer}
}}
body {{ font-family: "Inter", "Helvetica Neue", Arial, sans-serif; font-size: 11pt;
       line-height: 1.55; color: #0f172a; }}
h1, h2, h3, h4 {{ line-height: 1.25; margin: 1.2em 0 0.4em; }}
h1 {{ font-size: 22pt; }} h2 {{ font-size: 16pt; }} h3 {{ font-size: 13pt; }}
p {{ margin: 0 0 0.7em; }}
a {{ color: #0369a1; }}
blockquote {{ margin: 0.8em 0; padding-left: 1em; border-left: 3px solid #cbd5e1; color: #475569; }}
pre {{ background: #f1f5f9; padding: 0.8em; border-radius: 4px; white-space: pre-wrap;
       font-size: 9.5pt; }}
code {{ font-family: "JetBrains Mono", Consolas, monospace; background: #f1f5f9;
        padding: 0 0.2em; border-radius: 3px; }}
pre code {{ background: none; padding: 0; }}
table {{ border-collapse: collapse; width: 100%; margin: 0.8em 0; }}
th, td {{ border: 1px solid #cbd5e1; padding: 0.3em 0.5em; text-align: left; vertical-align: top; }}
th {{ background: #f8fafc; }}
img {{ max-width: 100%; }}
ul.task-list {{ list-style: none; padding-left: 0.2em; }}
hr {{ border: none; border-top: 1px solid #cbd5e1; margin: 1.5em 0; }}
.doc-title {{ font-size: 26pt; margin: 0 0 0.2em; }}
.doc-author {{ color: #64748b; margin-bottom: 2em; }}
nav.toc {{ page-break-after: always; }}
nav.toc ol {{ list-style: none; padding-left: 0; }}
nav.toc li {{ margin: 0.25em 0; }}
nav.toc a {{ color: inherit; text-decoration: none; }}
nav.toc a::after {{ content: leader('.') target-counter(attr(href), page); }}
"""


def _is_public_host(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False
    return True


def safe_url_fetcher(url: str, timeout: int = 10, ssl_context: Any = None) -> dict[str, Any]:
    """Only fetch data: URLs and public http(s) hosts (blocks SSRF to internal services)."""
    parsed = urlparse(url)
    allowed = parsed.scheme == "data" or (
        parsed.scheme in {"http", "https"}
        and parsed.hostname is not None
        and _is_public_host(parsed.hostname)
    )
    if not allowed:
        raise ValueError(f"Blocked resource URL: {url}")

    from weasyprint import default_url_fetcher

    return default_url_fetcher(url, timeout=timeout, ssl_context=ssl_context)


def _with_heading_ids(body_html: str) -> tuple[str, list[dict[str, Any]]]:
    toc = build_toc(body_html)["toc"]
    soup = BeautifulSoup(body_html, "html.parser")
    tags = ["h1", "h2", "h3", "h4", "h5", "h6"]
    headings = [h for h in soup.find_all(tags) if h.get_text(strip=True)]
    for heading, entry in zip(headings, toc, strict=False):
        heading["id"] = entry["id"]
    return str(soup), toc


def render_html(req: PdfRequest) -> str:
    opts = req.options
    title = html_lib.escape(req.title)
    css = BASE_CSS.format(
        page_size=opts.page_size,
        margin=opts.margin,
        header=(
            f'@top-center {{ content: "{title.replace(chr(34), "")}"; '
            "color: #94a3b8; font-size: 9pt; }"
            if opts.header
            else ""
        ),
        footer=(
            '@bottom-center { content: counter(page) " / " counter(pages); '
            "color: #94a3b8; font-size: 9pt; }"
            if opts.footer_page_numbers
            else ""
        ),
    )
    body, toc = _with_heading_ids(req.html)
    toc_html = ""
    if opts.include_toc and toc:
        items = "".join(
            f'<li style="margin-left:{(e["level"] - 1) * 1.2}em">'
            f'<a href="#{e["id"]}">{html_lib.escape(e["text"])}</a></li>'
            for e in toc
        )
        toc_html = f'<nav class="toc"><h2>Contents</h2><ol>{items}</ol></nav>'

    author = f'<p class="doc-author">{html_lib.escape(req.author)}</p>' if req.author else ""
    return (
        f'<!DOCTYPE html><html><head><meta charset="utf-8"><title>{title}</title>'
        f"<style>{css}</style></head><body>"
        f'<h1 class="doc-title">{title}</h1>{author}{toc_html}{body}</body></html>'
    )


def render_pdf(req: PdfRequest) -> bytes:
    from weasyprint import HTML

    pdf = HTML(string=render_html(req), url_fetcher=safe_url_fetcher).write_pdf()
    assert pdf is not None
    return pdf
