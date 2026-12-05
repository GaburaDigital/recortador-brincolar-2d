"""Testa ferramentas isoladas no Chrome sem tela: pressão da caneta (via CDP), borracha, balde, varinha, transformar, mover."""
import sys, os
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from base import servidor

saida = sys.argv[1] if len(sys.argv) > 1 else '/tmp/saida_ferramentas'
os.makedirs(saida, exist_ok=True)
erros = []

PREP = """() => { const r = window.__rb; const p = r.estado.projeto.poses[0];
  r.cmd.novaCamada(); return p.camadas.length; }"""
CONTA = """() => { const c = window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; }"""

with servidor() as url, sync_playwright() as p:
    nav = p.chromium.launch()
    page = nav.new_page(viewport={'width': 1400, 'height': 900})
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    page.goto(url); page.wait_for_timeout(700)
    page.keyboard.press('Escape')
    page.evaluate(PREP)
    page.wait_for_timeout(200)

    def tela(x, y):
        return page.evaluate("""([x,y]) => { const v = window.__rb.ctx.visao; const r = v.canvas.getBoundingClientRect(); const t = v.docParaTela(x,y); return [r.left+t.x, r.top+t.y]; }""", [x, y])

    # --- caneta com pressão (CDP) ---
    cdp = page.context.new_cdp_session(page)
    page.keyboard.press('p')
    page.evaluate("() => { const o = window.__rb.estado.pincel; o.tamanho = 40; o.pressaoTamanho = true; o.tamanhoMinimo = 0.1; o.suavizacao = 0; }")
    def caneta(tipo, x, y, forca):
        cdp.send('Input.dispatchMouseEvent', {'type': tipo, 'x': x, 'y': y, 'button': 'left', 'buttons': 1 if tipo != 'mouseReleased' else 0,
                                              'clickCount': 1, 'pointerType': 'pen', 'force': forca})
    x0, y0 = tela(100, 200)
    caneta('mousePressed', x0, y0, 0.05)
    for k in range(1, 60):
        caneta('mouseMoved', x0 + k * 10, y0, k / 60)
    caneta('mouseReleased', x0 + 600, y0, 0.9)
    page.wait_for_timeout(300)
    alturas = page.evaluate("""() => { const c = window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas; const x = c.getContext('2d');
       const col = (cx) => { const d = x.getImageData(cx,0,1,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>128) n++; return n; };
       return [col(130), col(400), col(650)]; }""")
    print('espessura do traço (início, meio, fim):', alturas)
    assert alturas[0] < alturas[1] < alturas[2], 'a pressão deveria engrossar o traço'

    # --- borracha ---
    antes = page.evaluate(CONTA)
    page.keyboard.press('Shift+E')
    a, b = tela(300, 200), tela(500, 200)
    page.mouse.move(*a); page.mouse.down(); page.mouse.move(*b, steps=15); page.mouse.up()
    depois = page.evaluate(CONTA)
    print('borracha:', antes, '->', depois); assert depois < antes

    # --- balde dentro de um retângulo desenhado ---
    page.evaluate("""() => { const r = window.__rb; r.cmd.novaCamada(); const c = r.estado.projeto.poses[0].camadas.at(-1).canvas.getContext('2d');
       c.strokeStyle = '#000'; c.lineWidth = 4; c.strokeRect(300, 400, 200, 150); r.estado.corFrente = '#ff0000'; }""")
    page.keyboard.press('Shift+B')
    page.mouse.click(*tela(400, 470))
    cor = page.evaluate("() => Array.from(window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas.getContext('2d').getImageData(400,470,1,1).data)")
    fora = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas.getContext('2d').getImageData(250,470,1,1).data[3]")
    print('balde: dentro', cor, 'fora alfa', fora); assert cor[0] == 255 and cor[3] == 255 and fora == 0

    # --- varinha e limpar seleção ---
    page.keyboard.press('u')
    page.mouse.click(*tela(400, 470))
    sel = page.evaluate("() => !window.__rb.estado.selecao.vazia()")
    page.keyboard.press('Delete')
    apagou = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas.getContext('2d').getImageData(400,470,1,1).data[3]")
    print('varinha selecionou:', sel, '| depois de Delete alfa =', apagou); assert sel and apagou == 0
    page.keyboard.press('Shift+Control+A')

    # --- transformar: escala 50% ---
    page.keyboard.press('Shift+T')
    page.wait_for_timeout(100)
    page.evaluate("() => { const t = window.__rb.ctx.ferramentas.transformar; t.preparar(); t.definirEscala(50); t.aplicar(); }")
    lim = page.evaluate("""() => { const c = window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
       let x0=1e9,x1=-1; for (let y=0;y<c.height;y++) for (let x=0;x<c.width;x++) if (d[(y*c.width+x)*4+3]>20){x0=Math.min(x0,x);x1=Math.max(x1,x);} return x1-x0; }""")
    print('largura após 50%:', lim); assert 95 < lim < 110

    # --- mover com setas ---
    page.keyboard.press('m')
    page.keyboard.press('Shift+ArrowRight')
    page.screenshot(path=os.path.join(saida, 'ferramentas.png'))
    nav.close()

print('erros:', erros)
assert not erros
