"""Fase 3/4: olhos e boca, testes de piscada/fala, membro, alfinete, animações e exportação para animação.
Uso: python3 testes/teste_rosto.py <pasta_com_poses> <PREFIXO> <pasta_saida>"""
import os, sys, json, zipfile
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(__file__))
from base import servidor

pasta, prefixo, saida = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(saida, exist_ok=True)
arquivos = [os.path.join(pasta, f'{prefixo}_{p}.png') for p in ('FRENTE', 'LADO', 'COSTA')]
erros = []

def foto(page, nome): page.screenshot(path=os.path.join(saida, nome + '.png'))
def tela(page, x, y):
    return page.evaluate("""([x, y]) => { const v = window.__rb.ctx.visao; const r = v.canvas.getBoundingClientRect();
        const t = v.docParaTela(x, y); return [r.left + t.x, r.top + t.y]; }""", [x, y])

def contornar(page, pts):
    for (x, y) in pts:
        page.mouse.click(*tela(page, x, y)); page.wait_for_timeout(40)
    page.mouse.click(*tela(page, *pts[0]))
    page.wait_for_selector('.assistente-nome')

def elipse(cx, cy, rx, ry, n=8):
    import math
    return [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]

with servidor() as url, sync_playwright() as p:
    nav = p.chromium.launch()
    page = nav.new_page(viewport={'width': 1500, 'height': 940}, accept_downloads=True)
    page.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: erros.append(str(e)))
    page.goto(url); page.wait_for_timeout(800)
    with page.expect_file_chooser() as fc:
        page.click('text=Importar poses…')
    fc.value.set_files(arquivos)
    for i in range(3):
        page.wait_for_selector('.dialogo'); page.wait_for_timeout(1200)
        page.click('.dialogo button.principal'); page.wait_for_timeout(600)
    page.click('.aba >> text=Frente'); page.wait_for_timeout(400)

    # posição dos olhos: manchas escuras na metade de cima do rosto
    olhos = page.evaluate("""() => { const p = window.__rb.estado.projeto.poses[0]; const c = p.fonte; const x = c.getContext('2d');
        const d = x.getImageData(0,0,c.width,c.height).data; const L = c.width;
        const res = []; for (const [xa, xb] of [[300, 500], [520, 720]]) { let sx=0, sy=0, n=0;
          for (let y=280; y<420; y++) for (let xx=xa; xx<xb; xx++) { const i=(y*L+xx)*4; if (d[i+3]>200 && d[i]<60 && d[i+1]<60 && d[i+2]<60) { sx+=xx; sy+=y; n++; } }
          res.push(n ? [Math.round(sx/n), Math.round(sy/n), n] : null); } return res; }""")
    # caixa de cada olho: pixels escuros perto do centro
    olhos = page.evaluate("""(centros) => { const c = window.__rb.estado.projeto.poses[0].fonte; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; const L = c.width;
        return centros.map(([cx, cy]) => { let x0=1e9,y0=1e9,x1=-1,y1=-1;
          for (let y=cy-70; y<cy+70; y++) for (let x=cx-70; x<cx+70; x++) { const i=(y*L+x)*4; if (d[i+3]>200 && d[i]<50 && d[i+1]<50 && d[i+2]<50) { x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); } }
          return [Math.round((x0+x1)/2), Math.round((y0+y1)/2), Math.round((x1-x0)/2) + 12, Math.round((y1-y0)/2) + 12]; }); }""", [o[:2] for o in olhos])
    print('olhos (centro e raios):', olhos)

    # ---------- marcar olhos e boca pela aba Rosto ----------
    page.click('.doca-aba:has-text("Rosto")'); page.wait_for_timeout(200)
    foto(page, 'r01_aba_rosto')
    for slot, (cx, cy, rx, ry) in (('olho esq', olhos[0]), ('olho dir', olhos[1])):
        page.click(f'button:has-text("Contornar {slot}")')
        page.wait_for_selector('.assistente')
        contornar(page, elipse(cx, cy, min(rx, 45), min(ry, 55)))
        page.click('.assistente button.principal'); page.wait_for_timeout(900)
    by = max(olhos[0][1], olhos[1][1]) + 70
    bx = (olhos[0][0] + olhos[1][0]) // 2
    page.click('button:has-text("Contornar boca")')
    page.wait_for_selector('.assistente')
    contornar(page, elipse(bx, by, 42, 26))
    page.click('.assistente button.principal'); page.wait_for_timeout(900)
    page.click('.assistente button:has-text("Concluir")')
    info = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.filter(c => c.expressao).map(c => [c.nome, c.expressao.slot, Object.keys(c.expressao.versoes).length])")
    print('expressões:', info)
    assert len(info) == 3

    # desenhar a versão "feliz" do olho esquerdo: limpar e pintar um arco
    page.locator('.grupo', has_text='Olho esquerdo').locator('.versao', has_text='Feliz').click()
    page.locator('.grupo', has_text='Olho esquerdo').locator('button:has-text("Limpar")').click()
    page.keyboard.press('p')
    page.evaluate("() => { const o = window.__rb.estado.pincel; o.tamanho = 7; o.suavizacao = 0; window.__rb.estado.corFrente = '#222222'; }")
    cx, cy = olhos[0][:2]
    import math
    pts = [tela(page, cx - 18 + 36 * t / 12, cy + 4 - 16 * math.sin(math.pi * t / 12)) for t in range(13)]
    page.mouse.move(*pts[0]); page.mouse.down()
    for q in pts[1:]: page.mouse.move(*q, steps=2)
    page.mouse.up(); page.wait_for_timeout(600)
    foto(page, 'r02_olho_feliz')
    sinc = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.filter(c => c.expressao && c.expressao.slot !== 'boca').map(c => c.expressao.ativa)")
    print('versões ativas dos olhos:', sinc)

    # ---------- testes: piscada e fala ----------
    page.locator('.painel-rosto button:has-text("Normal")').first.click()
    page.click('button:has-text("👁 Piscar")')
    page.wait_for_timeout(90)
    durante = page.evaluate("() => window.__rb.estado.previa.size")
    foto(page, 'r03_piscando')
    page.wait_for_timeout(400)
    depois = page.evaluate("() => window.__rb.estado.previa.size")
    print('prévia durante/depois da piscada:', durante, depois)
    assert durante >= 2 and depois == 0
    page.click('button:has-text("▶ Testar fala")')
    vistas = set()
    for _ in range(25):
        page.wait_for_timeout(60)
        vistas.add(page.evaluate("""() => { const b = window.__rb.estado.projeto.poses[0].camadas.find(c => c.expressao && c.expressao.slot === 'boca');
            return Object.entries(b.expressao.versoes).find(([k, v]) => v === b.canvas)[0]; }"""))
    foto(page, 'r04_falando')
    page.click('button:has-text("■ Parar")')
    print('versões da boca durante a fala simulada:', sorted(vistas))
    assert {'falando1', 'falando2'} <= vistas

    # ---------- duplicar membro (braço com filho) ----------
    page.evaluate("""() => { const r = window.__rb, p = r.estado.projeto.poses[0];
        const base = p.camadas.find(c => c.nome === 'base');
        const mk = (nome, pai, x, y) => { const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#c84'; g.fillRect(x, y, 60, 120);
          const cam = { id: 'cam_' + nome, nome, canvas: c, visivel: true, opacidade: 1, travarAlfa: false, tipo: 'peca', paiId: pai, pivo: { x: x + 30, y }, comentario: '', rotacaoTeste: 0, cortes: [], regiao: null, expressao: null };
          p.camadas.push(cam); return cam; };
        const b = mk('braço dir', base.id, 650, 480); mk('antebraço dir', b.id, 650, 600); r.estado.camadaId = b.id; }""")
    page.click('button:has-text("Membro trás…")')
    page.wait_for_selector('.arvore-membro')
    foto(page, 'r05_dialogo_membro')
    page.click('.dialogo button.principal'); page.wait_for_timeout(500)
    copias = page.evaluate("""() => { const p = window.__rb.estado.projeto.poses[0];
        return p.camadas.filter(c => c.nome.endsWith('trás')).map(c => [c.nome, p.camadas.find(x => x.id === c.paiId)?.nome ?? null, p.camadas.indexOf(c)]); }""")
    print('cópias do membro:', copias)
    assert len(copias) == 2 and any(pai == 'braço dir trás' for _, pai, _ in copias)
    # mover o membro: o filho vai junto
    antes = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.find(c => c.nome === 'antebraço dir trás').pivo.x")
    page.keyboard.press('Shift+ArrowLeft')
    depois_m = page.evaluate("() => window.__rb.estado.projeto.poses[0].camadas.find(c => c.nome === 'antebraço dir trás').pivo.x")
    print('pivô do antebraço de trás ao mover o braço:', antes, '->', depois_m)
    assert depois_m == antes - 10

    # ---------- alfinete ----------
    page.keyboard.press('k')
    page.mouse.click(*tela(page, 500, 150))
    page.wait_for_selector('.dialogo textarea')
    page.fill('.dialogo textarea', 'A franja balança quando ela pula.')
    page.click('.dialogo button.principal'); page.wait_for_timeout(200)
    foto(page, 'r06_alfinete')

    # ---------- animações com rabisco ----------
    page.click('.abas-direita button:has-text("Animações")')
    page.wait_for_selector('.janela-animacoes')
    page.fill('.editor-animacao textarea', 'Respira devagar, orelhas mexem um pouco, pisca de vez em quando.')
    page.click('.editor-animacao button:has-text("+ Rabisco")')
    tela_r = page.locator('.rabisco-tela').first.bounding_box()
    page.mouse.move(tela_r['x'] + 80, tela_r['y'] + 100); page.mouse.down()
    page.mouse.move(tela_r['x'] + 200, tela_r['y'] + 60, steps=10); page.mouse.up()
    page.fill('.cartao-rabisco input[type=text]', 'orelhas sobem')
    foto(page, 'r07_animacoes')
    page.click('.dialogo-botoes button.principal'); page.wait_for_timeout(200)

    # ---------- exportar para animação ----------
    page.keyboard.press('Shift+Control+E')
    page.wait_for_selector('.dialogo')
    foto(page, 'r08_exportar')
    with page.expect_download(timeout=60000) as dl:
        page.click('.dialogo button.principal')
    caminho = os.path.join(saida, 'capirella_animacao.zip'); dl.value.save_as(caminho)
    z = zipfile.ZipFile(caminho)
    nomes = z.namelist()
    print('pacote:', sorted(n for n in nomes if not n.startswith('rabiscos/')), '| rabiscos:', [n for n in nomes if n.startswith('rabiscos/')])
    pj = json.loads(z.read('personagem.json'))
    fr = pj['poses']['frente']
    print('atlas frente:', fr['atlas'], '| peças:', len(fr['pecas']), '| com expressão:', [x['nome'] for x in fr['pecas'] if 'expressao' in x])
    print('animações:', [(a['nome'], len(a['rabiscos'])) for a in pj['animacoes']], '| fala:', pj['fala'])
    assert 'web/atlas_frente.webp' in nomes and 'desktop/atlas_frente.png' in nomes and 'descricao.md' in nomes
    open(os.path.join(saida, 'descricao.md'), 'wb').write(z.read('descricao.md'))
    open(os.path.join(saida, 'atlas_frente.png'), 'wb').write(z.read('desktop/atlas_frente.png'))

    # ---------- salvar e reabrir: versões preservadas ----------
    with page.expect_download() as dl:
        page.keyboard.press('Control+s')
    cb = os.path.join(saida, 'rosto.brincolar'); dl.value.save_as(cb)
    with page.expect_file_chooser() as fc:
        page.keyboard.press('Control+o')
    fc.value.set_files(cb); page.wait_for_timeout(1500)
    reab = page.evaluate("""() => { const p = window.__rb.estado.projeto; return [p.poses[0].camadas.filter(c => c.expressao).length, p.poses[0].alfinetes.length, p.animacoes.length, p.animacoes[0].rabiscos.length]; }""")
    print('reaberto (expressões, alfinetes, animações, rabiscos da 1ª):', reab)
    assert reab[0] == 3 and reab[1] == 1 and reab[3] == 1
    nav.close()

print('erros de console:', erros)
assert not erros, erros
