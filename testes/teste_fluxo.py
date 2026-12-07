"""Teste de ponta a ponta no Chrome sem tela.

Uso: python3 testes/teste_fluxo.py <pasta_com_as_3_poses> <prefixo> <pasta_de_saida>
Ex.: python3 testes/teste_fluxo.py ~/personagens CAPIRELLA /tmp/saida
As imagens dos personagens NÃO ficam no repositório (são da Brincolar); passe a pasta por argumento.
"""
import os, sys, json, zipfile
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from base import servidor

pasta, prefixo, saida = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(saida, exist_ok=True)
arquivos = [os.path.join(pasta, f'{prefixo}_{p}.png') for p in ('FRENTE', 'LADO', 'COSTA')]
erros = []


def foto(page, nome):
    page.screenshot(path=os.path.join(saida, nome + '.png'))


def tela(page, x, y):
    """coordenada do documento -> coordenada da página"""
    return page.evaluate("""([x, y]) => {
        const v = window.__rb.ctx.visao; const r = v.canvas.getBoundingClientRect();
        const t = v.docParaTela(x, y); return [r.left + t.x, r.top + t.y]; }""", [x, y])


with servidor() as url, sync_playwright() as p:
    nav = p.chromium.launch()
    page = nav.new_page(viewport={'width': 1500, 'height': 920}, accept_downloads=True)
    page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(url)
    page.wait_for_timeout(800)
    foto(page, '01_inicio')

    # importar as 3 poses de uma vez
    with page.expect_file_chooser() as fc:
        page.click('text=Importar poses…')
    fc.value.set_files(arquivos)
    for i in range(3):
        page.wait_for_selector('.dialogo', timeout=10000)
        page.wait_for_timeout(1500)
        if i == 0:
            foto(page, '02_dialogo_fundo')
            page.select_option('.dialogo select >> nth=1', 'magenta')
            page.wait_for_timeout(300)
            foto(page, '02b_dialogo_magenta')
        page.click('.dialogo button.principal')
        page.wait_for_timeout(800)
    page.evaluate("window.__rb.cmd && null")
    # voltar para a frente
    page.click('.aba >> text=Frente')
    page.wait_for_timeout(500)
    foto(page, '03_frente_importada')
    info = page.evaluate("""() => window.__rb.estado.projeto.poses.map(p => [p.id, p.camadas.map(c => c.nome)])""")
    print('poses:', info, 'nome:', page.evaluate('window.__rb.estado.projeto.nome'))

    # limites do desenho na frente (para escolher onde contornar)
    lim = page.evaluate("""() => { const c = window.__rb.estado.projeto.poses[0].camadas.at(-1).canvas;
        const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let x0=1e9,y0=1e9,x1=-1,y1=-1;
        for (let y=0;y<c.height;y++) for (let x=0;x<c.width;x++) if (d[(y*c.width+x)*4+3]>20){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
        return [x0,y0,x1,y1]; }""")
    print('limites frente:', lim)
    json.dump({'limites': lim}, open(os.path.join(saida, 'info.json'), 'w'))

    # ---------- assistente "Nova peça": contornar o braço (de quem olha: direito) ----------
    page.click('.abas-direita .botao-peca')
    page.wait_for_selector('.assistente')
    foto(page, '04a_assistente_passo1')
    pts = [(625, 480), (717, 500), (770, 671), (750, 770), (691, 776), (651, 697), (625, 618)]
    for i, (x, y) in enumerate(pts):
        sx, sy = tela(page, x, y)
        if i == 2:  # um nó curvo: clicar e arrastar
            page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(sx + 15, sy + 25, steps=4); page.mouse.up()
        else:
            page.mouse.click(sx, sy)
        page.wait_for_timeout(60)
    sx, sy = tela(page, *pts[0])
    page.mouse.click(sx, sy)  # fecha no primeiro nó -> passo 2
    page.wait_for_selector('.assistente-nome')
    # ainda dá para entortar o contorno no passo 2
    mx, my = tela(page, (625 + 717) / 2, (480 + 500) / 2)
    page.mouse.move(mx, my); page.mouse.down(); page.mouse.move(mx, my - 20, steps=4); page.mouse.up()
    page.wait_for_timeout(200)
    foto(page, '04_assistente_passo2')
    cam = page.evaluate("() => { const p = window.__rb.estado.projeto.poses[0]; return p.caminhos.map(c => [c.nome, c.nos.length, c.fechado]); }")
    print('caminhos:', cam)
    assert cam and cam[0][1] == 7 and cam[0][2], 'caminho deveria ter 7 nós e estar fechado'
    page.fill('.assistente-nome', 'braço dir')
    page.click('.assistente button.principal')
    page.wait_for_timeout(1200)
    foto(page, '05_peca_criada')
    camadas = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.map(c => [c.nome, c.paiId ? 'filho' : '-', c.cortes.length, !!c.regiao])")
    print('camadas após peça:', camadas)
    assert any(n == 'braço dir' and r for n, _, __, r in camadas)
    assert any(n == 'base' and k == 1 for n, _, k, __ in camadas), 'a base deveria ter 1 corte'

    # ---------- corte reversível: desligar e ligar no painel Peça ----------
    ALFA_BASE = """() => { const r = window.__rb; const p = r.estado.projeto.poses[0]; const b = p.camadas.find(c => c.nome === 'base');
        const v = r.ctx.visao; v.desenhar(); const t = document.createElement('canvas'); t.width = p.largura; t.height = p.altura;
        const x = t.getContext('2d'); x.drawImage(b.canvas, 0, 0);
        for (const id of b.cortes) { const k = p.caminhos.find(c => c.id === id); }
        return b.cortes.length; }"""
    page.evaluate("() => { const r = window.__rb; r.estado.camadaId = r.estado.projeto.poses[0].camadas.find(c => c.nome === 'braço dir').id; r.ctx.visao.pedirDesenho(); }")
    page.evaluate("() => document.querySelectorAll('.doca-aba')[1].click()")
    page.evaluate("() => document.querySelectorAll('.doca-aba')[1].click()")
    page.click('.doca-aba:has-text("Peça")')
    page.wait_for_timeout(200)
    page.locator('#corpo-baixo label.marcar', has_text='cortar de "base"').locator('input').uncheck()
    page.wait_for_timeout(200)
    cortes_off = page.evaluate(ALFA_BASE)
    foto(page, '05b_corte_desligado')
    page.locator('#corpo-baixo label.marcar', has_text='cortar de "base"').locator('input').check()
    page.wait_for_timeout(200)
    cortes_on = page.evaluate(ALFA_BASE)
    print('cortes na base: desligado', cortes_off, '| ligado', cortes_on)
    assert cortes_off == 0 and cortes_on == 1

    # ---------- borracha + pincel Restaurar na peça ----------
    CONTA_PECA = """() => { const c = window.__rb.estado.projeto.poses[0].camadas.find(c => c.nome === 'braço dir').canvas;
        const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>128) n++; return n; }"""
    n0 = page.evaluate(CONTA_PECA)
    page.keyboard.press('Shift+E')
    page.evaluate("() => { window.__rb.estado.borracha.tamanho = 60; }")
    a1, a2 = tela(page, 700, 600), tela(page, 720, 700)
    page.mouse.move(*a1); page.mouse.down(); page.mouse.move(*a2, steps=10); page.mouse.up()
    n1 = page.evaluate(CONTA_PECA)
    page.keyboard.press('y')
    page.evaluate("() => { window.__rb.estado.restaurar.tamanho = 90; }")
    page.mouse.move(*a1); page.mouse.down(); page.mouse.move(*a2, steps=10); page.mouse.up()
    n2 = page.evaluate(CONTA_PECA)
    print('pixels da peça: antes', n0, '| apagado', n1, '| restaurado', n2)
    assert n1 < n0 and n2 > n1
    foto(page, '05c_restaurar')

    # ---------- pivô e prévia do rig ----------
    page.keyboard.press('a')
    sx, sy = tela(page, 668, 505)
    page.mouse.click(sx, sy)
    page.wait_for_timeout(200)
    page.click('button:has-text("Prévia do rig")')
    page.wait_for_timeout(300)
    ax, ay = tela(page, 740, 740)
    page.mouse.move(ax, ay); page.mouse.down(); page.mouse.move(ax + 90, ay - 60, steps=8); page.mouse.up()
    page.wait_for_timeout(300)
    rot = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.find(c => c.nome === 'braço dir').rotacaoTeste")
    print('rotação de teste:', rot)
    foto(page, '06_rig')
    page.click('.doca-aba:has-text("Rig")')
    page.wait_for_timeout(200)
    foto(page, '06b_aba_rig')
    page.click('button:has-text("Prévia do rig")')
    page.wait_for_timeout(200)

    # ---------- pincel numa camada nova ----------
    page.keyboard.press('Shift+Control+N')
    page.keyboard.press('p')
    x0, y0 = tela(page, 300, 300)
    page.mouse.move(x0, y0); page.mouse.down()
    for k in range(30):
        page.mouse.move(x0 + k * 6, y0 + (k % 10) * 3)
    page.mouse.up()
    page.wait_for_timeout(300)
    pix = page.evaluate("""() => { const c = window.__rb.estado.projeto.poses[0].camadas.find(c => c.nome.startsWith('desenho')).canvas;
        const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; }""")
    print('pixels pintados:', pix)
    assert pix > 200
    n_antes = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.length")
    page.keyboard.press('Control+z')
    page.keyboard.press('Control+z')
    page.wait_for_timeout(200)
    n_depois = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.length")
    print('camadas antes/depois de 2x desfazer:', n_antes, n_depois)
    assert n_depois == n_antes - 1

    # ---------- duplicar membro para trás ----------
    page.evaluate("() => { const r = window.__rb; r.estado.camadaId = r.estado.projeto.poses[0].camadas.find(c => c.nome === 'braço dir').id; }")
    page.click('button:has-text("Membro trás…")')
    page.wait_for_selector('.arvore-membro')
    page.click('.dialogo button.principal')
    page.wait_for_timeout(600)
    copia = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.map(c => c.nome)")
    print('camadas após duplicar membro:', copia)
    assert 'braço dir trás' in copia
    foto(page, '07_membro_duplicado')
    page.click('.aba >> text=Lado')
    page.wait_for_timeout(300)

    # ---------- espelhar pose ----------
    page.click('.abas-direita button:has-text("Espelhar")')
    page.wait_for_timeout(600)
    foto(page, '08_espelhada')
    poses = page.evaluate("() => window.__rb.estado.projeto.poses.map(p => p.id)")
    print('poses:', poses)

    # ---------- salvar, exportar e reabrir ----------
    page.click('.aba >> text=Frente')
    with page.expect_download() as dl:
        page.keyboard.press('Control+s')
    caminho_b = os.path.join(saida, 'teste.brincolar'); dl.value.save_as(caminho_b)
    with page.expect_download() as dl:
        page.keyboard.press('Control+e')
    caminho_z = os.path.join(saida, 'teste.zip'); dl.value.save_as(caminho_z)
    z = zipfile.ZipFile(caminho_z)
    nomes = z.namelist()
    print('zip:', len(nomes), 'arquivos;', [n for n in nomes if n.endswith('.json') or n.endswith('.txt')])
    pecas = json.loads(z.read('pecas.json'))
    print('peças frente:', [(x['id'], x['pai'], bool(x['pivo'])) for x in pecas['poses']['frente']])
    with page.expect_file_chooser() as fc:
        page.keyboard.press('Control+o')
    fc.value.set_files(caminho_b)
    page.wait_for_timeout(1500)
    reaberto = page.evaluate("() => window.__rb.estado.projeto.poses.map(p => [p.id, p.camadas.length, p.caminhos.length, !!p.fonte, p.camadas.reduce((n, c) => n + c.cortes.length, 0)])")
    print('reaberto:', reaberto)
    foto(page, '09_reaberto')
    nav.close()

print('erros de console:', erros)
assert not erros, erros
