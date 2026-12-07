"""Roda todos os testes em sequência (cada um liga e desliga o próprio servidor).
Uso: python3 testes/rodar_todos.py <pasta_com_poses> <PREFIXO> [pasta_saida]"""
import subprocess, sys, os
aqui = os.path.dirname(os.path.abspath(__file__))
pasta, prefixo = sys.argv[1], sys.argv[2]
saida = sys.argv[3] if len(sys.argv) > 3 else os.path.join(aqui, 'saida')
ok = True
for cmd in ([sys.executable, os.path.join(aqui, 'teste_ferramentas.py'), saida],
            [sys.executable, os.path.join(aqui, 'teste_fluxo.py'), pasta, prefixo, saida],
            [sys.executable, os.path.join(aqui, 'teste_rosto.py'), pasta, prefixo, saida]):
    print('>>', os.path.basename(cmd[1]))
    ok = subprocess.run(cmd).returncode == 0 and ok
print('TUDO CERTO' if ok else 'FALHOU')
sys.exit(0 if ok else 1)
