"""Aplica um arquivo .sql do projeto no Supabase.

Uso:
    1. Crie um arquivo .env na raiz do projeto com:
           SUPABASE_ACCESS_TOKEN=sbp_...
           SUPABASE_PROJECT_REF=rrsllofnjiaozpuifsuz
    2. Rode:
           python supabase/aplicar-seguranca.py                     (padrão)
           python supabase/aplicar-seguranca.py album-publico.sql   (site público)
           python supabase/aplicar-seguranca.py album-privado.sql   (site privado)

O token é um "Personal Access Token" do Supabase
(https://supabase.com/dashboard/account/tokens).
Ele NÃO fica no site: só é lido deste arquivo local, que o Git ignora.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SQL_FILE = Path(__file__).resolve().parent / (
    sys.argv[1] if len(sys.argv) > 1 else "seguranca-edicao.sql"
)
DEFAULT_REF = "rrsllofnjiaozpuifsuz"


def read_env(path: Path) -> dict:
    values = {}
    if not path.exists():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def main() -> int:
    env = read_env(ROOT / ".env")
    token = os.environ.get("SUPABASE_ACCESS_TOKEN") or env.get("SUPABASE_ACCESS_TOKEN", "")
    ref = os.environ.get("SUPABASE_PROJECT_REF") or env.get("SUPABASE_PROJECT_REF", DEFAULT_REF)

    if not token:
        print("Falta a chave. Crie o arquivo .env na raiz com:")
        print("  SUPABASE_ACCESS_TOKEN=sbp_...")
        print("Pegue o token em https://supabase.com/dashboard/account/tokens")
        return 1

    if not SQL_FILE.exists():
        print(f"Arquivo não encontrado: {SQL_FILE}")
        return 1

    sql = SQL_FILE.read_text(encoding="utf-8")
    url = f"https://api.supabase.com/v1/projects/{ref}/database/query"
    body = json.dumps({"query": sql}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )

    print(f"Aplicando {SQL_FILE.name} no projeto {ref} ...")
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            raw = resp.read().decode("utf-8", "replace")
            status = resp.status
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        print(f"Falhou (HTTP {e.code}):")
        print(raw[:2000])
        return 1
    except urllib.error.URLError as e:
        print(f"Sem conexão com a API do Supabase: {e.reason}")
        return 1

    print(f"OK (HTTP {status})")
    if raw.strip():
        try:
            data = json.loads(raw)
            print(json.dumps(data, indent=2, ensure_ascii=False)[:4000])
        except json.JSONDecodeError:
            print(raw[:2000])
    print(f"\nPronto. {SQL_FILE.name} aplicado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
