"""Base dos testes: liga o `vite preview` só durante o teste e desliga sempre no fim (regra Gabura 21/10)."""
import os, signal, subprocess, time, urllib.request
from contextlib import contextmanager

PASTA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORTA = 4180
URL = f'http://localhost:{PORTA}/recortador-brincolar-2d/'


@contextmanager
def servidor():
    p = subprocess.Popen(['npx', 'vite', 'preview', '--port', str(PORTA), '--strictPort'], cwd=PASTA,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    try:
        for _ in range(80):
            try:
                urllib.request.urlopen(URL)
                break
            except Exception:
                time.sleep(0.25)
        yield URL
    finally:
        os.killpg(p.pid, signal.SIGTERM)  # desliga sempre, mesmo se o teste falhar
        p.wait(timeout=10)
