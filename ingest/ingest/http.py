"""Cliente HTTP partilhado pelos conectores: identificado, lento e com poucas tentativas.

Regras:
  * User-Agent com o nome do projeto e um contacto (CONTACT_EMAIL).
  * Pausa entre pedidos (--delay, por omissão 1 s) para não sobrecarregar as plataformas.
  * Só GET a páginas e ficheiros públicos; nada de chaves de API embutidas nos sites.
"""
from __future__ import annotations

import gzip
import json
import os
import time
import zlib

import httpx


def _decoders():
    try:
        import brotli  # pip install brotli
        yield brotli.decompress
    except ImportError:
        pass
    yield gzip.decompress
    yield lambda b: zlib.decompress(b, -zlib.MAX_WBITS)
    yield zlib.decompress

USER_AGENT = (
    "ChipRun/0.1 (chiprun - agregador de resultados de corrida; contacto: "
    + os.environ.get("CONTACT_EMAIL", "definir CONTACT_EMAIL")
    + ")"
)


class PoliteClient:
    def __init__(self, delay: float = 1.0, timeout: float = 30.0, retries: int = 2):
        self.delay = delay
        self.retries = retries
        self._last = 0.0
        self.requests = 0
        self._c = httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=timeout, follow_redirects=True)

    def get(self, url: str, **kw) -> httpx.Response:
        for attempt in range(self.retries + 1):
            wait = self.delay - (time.monotonic() - self._last)
            if wait > 0 and self.requests:
                time.sleep(wait)
            self._last = time.monotonic()
            self.requests += 1
            try:
                r = self._c.get(url, **kw)
                if r.status_code in (429, 502, 503, 504) and attempt < self.retries:
                    time.sleep(5 * (attempt + 1))
                    continue
                r.raise_for_status()
                return r
            except httpx.TransportError:
                if attempt >= self.retries:
                    raise
                time.sleep(5 * (attempt + 1))
        raise RuntimeError("inalcançável")

    def get_json(self, url: str, **kw):
        """GET + JSON. Alguns ficheiros (ex.: Timingsense em S3) vêm comprimidos em Brotli/gzip;
        se o httpx não os descomprimir, tentamos à mão."""
        r = self.get(url, **kw)
        try:
            return r.json()
        except (UnicodeDecodeError, ValueError):
            pass
        raw = r.content
        for decode in _decoders():
            try:
                return json.loads(decode(raw).decode("utf-8-sig"))
            except Exception:
                continue
        raise ValueError(f"Resposta não é JSON legível: {url} "
                         f"(Content-Encoding={r.headers.get('content-encoding')!r}, início={raw[:8]!r})")

    def close(self):
        self._c.close()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()
