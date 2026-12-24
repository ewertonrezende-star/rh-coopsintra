#!/usr/bin/env python3
# Sincronizador local ZKBio Time -> Supabase (somente leitura no ZKBio).
# Requer apenas Python 3.10+; utiliza a biblioteca standard.

import argparse
import calendar
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
ENV_FILE = ROOT / ".env"
STATE_FILE = ROOT / "sync_state.json"


def load_env():
    if not ENV_FILE.exists():
        raise RuntimeError(f"Falta o ficheiro {ENV_FILE}. Copie .env.example para .env e configure-o.")
    for raw in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def required(name):
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Variável obrigatória não definida: {name}")
    return value


def http_json(url, method="GET", headers=None, body=None, timeout=60):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urlopen(req, timeout=timeout) as response:
            raw = response.read().decode("utf-8-sig")
            return json.loads(raw) if raw else {}
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} em {url}: {detail[:1200]}") from exc
    except URLError as exc:
        raise RuntimeError(f"Não foi possível contactar {url}: {exc}") from exc


def zkbio_token(base_url, username, password):
    payload = http_json(
        urljoin(base_url.rstrip("/") + "/", "jwt-api-token-auth/"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        body={"username": username, "password": password},
    )
    token = payload.get("token")
    if not token:
        raise RuntimeError("A autenticação ZKBio não devolveu o campo 'token'.")
    return token


def make_initial_url(base_url, start_time, end_time, page_size):
    query = urlencode({
        "start_time": start_time,
        "end_time": end_time,
        "page": 1,
        "page_size": page_size,
    })
    return base_url.rstrip("/") + "/iclock/api/transactions/?" + query


def safe_next_url(current_url, next_value, base_url):
    target = urljoin(current_url, str(next_value))
    if urlparse(target).netloc != urlparse(base_url).netloc:
        raise RuntimeError("A paginação devolveu um domínio diferente do ZKBio; pedido interrompido por segurança.")
    return target


def fetch_all_transactions(base_url, token, start_time, end_time, page_size):
    url = make_initial_url(base_url, start_time, end_time, page_size)
    headers = {"Authorization": f"JWT {token}", "Accept": "application/json"}
    rows = []
    page = 0
    expected_count = None

    while url:
        page += 1
        payload = http_json(url, headers=headers)
        data = payload.get("data")
        if not isinstance(data, list):
            raise RuntimeError(f"Resposta inesperada do ZKBio na página {page}: não contém data[]")
        if expected_count is None:
            expected_count = payload.get("count")
        rows.extend(data)
        print(f"Página {page}: {len(data)} registos (acumulado: {len(rows)} / {expected_count if expected_count is not None else '?'})")
        next_value = payload.get("next")
        url = safe_next_url(url, next_value, base_url) if next_value else None
        if page > 10000:
            raise RuntimeError("Limite de segurança de paginação excedido.")
        time.sleep(0.05)

    return rows, expected_count


def parse_local_datetime(value):
    if not value:
        raise RuntimeError("A API devolveu uma marcação sem punch_time.")
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone().replace(tzinfo=None)
    return parsed


def filter_transactions_to_window(rows, start_time, end_time):
    start = datetime.strptime(start_time, "%Y-%m-%d %H:%M:%S")
    end = datetime.strptime(end_time, "%Y-%m-%d %H:%M:%S")
    kept = []
    dates = []
    for row in rows:
        punch = parse_local_datetime(row.get("punch_time"))
        dates.append(punch)
        if start <= punch <= end:
            kept.append(row)
    if dates:
        print(
            "Datas recebidas da API: "
            f"{min(dates):%Y-%m-%d %H:%M:%S} até {max(dates):%Y-%m-%d %H:%M:%S}"
        )
    print(f"Registos dentro do intervalo consultado: {len(kept)}; fora do intervalo excluídos: {len(rows) - len(kept)}")
    return kept

# Códigos de teste eliminados do ZKBio; nunca devem ser associados a colaboradores.
CODIGOS_TESTE_IGNORADOS = {"99999", "999999", "10000"}

# Lista oficial de colaboradores ativos confirmada pela Coopsintra.
# Normalizada sem zeros à esquerda para corresponder ao emp_code do ZKBio.
MATRICULAS_ATIVAS_ESPERADAS = {
    "09", "10", "135", "151", "158", "167", "174", "177", "179", "182",
    "185", "188", "190", "191", "192", "193", "195", "198", "199", "200",
    "3", "42", "43", "53", "55", "60", "68", "96",
}


def excluir_codigos_teste(rows):
    ignorados = [
        row for row in rows
        if str(row.get("emp_code", "")).strip().lstrip("0") in {
            codigo.lstrip("0") for codigo in CODIGOS_TESTE_IGNORADOS
        }
    ]
    if ignorados:
        codigos = sorted({str(row.get("emp_code", "")).strip() for row in ignorados})
        print(
            f"Marcações de códigos de teste ignoradas: {len(ignorados)} "
            f"(códigos: {', '.join(codigos)})."
        )
    return [
        row for row in rows
        if str(row.get("emp_code", "")).strip().lstrip("0") not in {
            codigo.lstrip("0") for codigo in CODIGOS_TESTE_IGNORADOS
        }
    ]


def to_supabase_local_timestamp(value):
    if not value:
        return None
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    # As colunas punch_time e upload_time no Supabase são timestamp without time zone.
    # Guardamos a hora local apresentada pelo ZKBio, sem acrescentar um offset.
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone().replace(tzinfo=None)
    return parsed.isoformat(sep=" ")


def normalize(row):
    external_id = row.get("id") or row.get("transaction_id") or row.get("punch_id")
    emp_code = row.get("emp_code")
    punch_time = row.get("punch_time")
    if external_id is None or emp_code is None or not punch_time:
        raise RuntimeError(
            "Uma marcação não contém os campos essenciais id, emp_code e punch_time. "
            f"Campos recebidos: {', '.join(sorted(row.keys()))}"
        )

    try:
        transaction_id = int(external_id)
    except (TypeError, ValueError) as exc:
        raise RuntimeError(f"Identificador de transação ZKBio inválido: {external_id!r}") from exc

    terminal_sn = row.get("terminal_sn")
    terminal_alias = row.get("terminal_alias") or row.get("terminal_name")
    terminal = terminal_alias or terminal_sn or row.get("terminal")
    verify_type = row.get("verify_type")
    try:
        verify_type = None if verify_type in (None, "") else int(verify_type)
    except (TypeError, ValueError):
        verify_type = None

    return {
        "zk_transaction_id": transaction_id,
        "origem": "zkbio",
        "registo_externo_id": str(transaction_id),
        "emp_code": str(emp_code),
        "punch_time": to_supabase_local_timestamp(punch_time),
        "punch_state": None if row.get("punch_state") is None else str(row.get("punch_state")),
        "punch_state_display": None if row.get("punch_state_display") is None else str(row.get("punch_state_display")),
        "verify_type": verify_type,
        "verify_type_display": None if row.get("verify_type_display") is None else str(row.get("verify_type_display")),
        "terminal_sn": None if terminal_sn is None else str(terminal_sn),
        "terminal_alias": None if terminal_alias is None else str(terminal_alias),
        "terminal": None if terminal is None else str(terminal),
        "upload_time": to_supabase_local_timestamp(row.get("upload_time")),
        "dados_originais": row,
    }


def chunks(items, size):
    for start in range(0, len(items), size):
        yield items[start:start + size]


def fetch_colaboradores(supabase_url, service_key):
    endpoint = (
        supabase_url.rstrip("/")
        + "/rest/v1/rh_colaboradores?select=id,matricula&ativo=eq.true"
    )
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Accept": "application/json",
    }
    result = http_json(endpoint, headers=headers)
    if not isinstance(result, list):
        raise RuntimeError("Resposta inesperada do Supabase ao consultar rh_colaboradores.")
    mapping = {}
    for colaborador in result:
        matricula = str(colaborador.get("matricula", "")).strip()
        colaborador_id = colaborador.get("id")
        if matricula and colaborador_id:
            mapping[matricula.lstrip("0") or "0"] = colaborador_id
    return mapping


def associar_colaboradores(rows, mapping):
    sem_correspondencia = sorted({
        row["emp_code"] for row in rows
        if (row["emp_code"].lstrip("0") or "0") not in mapping
    })
    if sem_correspondencia:
        exemplos = ", ".join(sem_correspondencia[:30])
        extra = " ..." if len(sem_correspondencia) > 30 else ""
        raise RuntimeError(
            "Existem matrículas do ZKBio sem colaborador ativo correspondente em "
            f"rh_colaboradores: {exemplos}{extra}. Nenhum registo foi enviado ao Supabase."
        )
    for row in rows:
        key = row["emp_code"].lstrip("0") or "0"
        row["colaborador_id"] = mapping[key]
    return rows


def upsert_supabase(rows, supabase_url, service_key, batch_size):
    endpoint = (
        supabase_url.rstrip("/")
        + "/rest/v1/rh_ponto_marcacoes?on_conflict=origem,registo_externo_id"
    )
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    total = 0
    for batch in chunks(rows, batch_size):
        http_json(endpoint, method="POST", headers=headers, body=batch)
        total += len(batch)
        print(f"Gravadas/atualizadas no Supabase: {total}/{len(rows)}")
    return total


def three_calendar_months_ago(reference):
    month_index = reference.year * 12 + reference.month - 1 - 3
    year, month_zero_based = divmod(month_index, 12)
    month = month_zero_based + 1
    day = min(reference.day, calendar.monthrange(year, month)[1])
    return reference.replace(year=year, month=month, day=day, microsecond=0)


def load_sync_state():
    if not STATE_FILE.exists():
        return None
    try:
        state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        value = state.get("last_successful_sync")
        if not value:
            raise ValueError("campo last_successful_sync em falta")
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone().replace(tzinfo=None)
        return parsed
    except Exception as exc:
        raise RuntimeError(
            f"Estado incremental inválido em {STATE_FILE}: {exc}. "
            "Não foi feita qualquer gravação. Corrija ou renomeie o ficheiro de estado."
        ) from exc


def save_sync_state(sync_time):
    payload = {
        "last_successful_sync": sync_time.isoformat(sep=" ", timespec="seconds"),
        "updated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
    }
    temporary = STATE_FILE.with_suffix(".tmp")
    temporary.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    temporary.replace(STATE_FILE)


def main():
    parser = argparse.ArgumentParser(description="Sincroniza marcações ZKBio Time para Supabase.")
    parser.add_argument("--apply", action="store_true", help="Grava efetivamente os registos no Supabase. Sem esta opção, executa apenas diagnóstico.")
    parser.add_argument("--reset-state", action="store_true", help="Ignora o estado incremental e volta a consultar os últimos 3 meses; só grava o novo estado com --apply.")
    args = parser.parse_args()

    load_env()
    base_url = os.getenv("ZK_BASE_URL", "http://192.168.1.29:9091").rstrip("/")
    username = required("ZK_USERNAME")
    password = required("ZK_PASSWORD")
    supabase_url = required("SUPABASE_URL")
    service_key = required("SUPABASE_SERVICE_ROLE_KEY")
    page_size = int(os.getenv("ZK_PAGE_SIZE", "100"))
    batch_size = int(os.getenv("SUPABASE_BATCH_SIZE", "500"))

    # Primeira execução: importar os últimos 3 meses.
    # Execuções seguintes: retomar do último sucesso com sobreposição configurável.
    end = datetime.now().replace(microsecond=0)
    last_success = None if args.reset_state else load_sync_state()
    overlap_days = max(1, int(os.getenv("SYNC_OVERLAP_DAYS", "3")))
    if last_success is None:
        start = three_calendar_months_ago(end)
        print("Primeira sincronização: janela inicial dos últimos 3 meses.")
    else:
        start = last_success - timedelta(days=overlap_days)
        print(
            "Sincronização incremental: desde "
            f"{last_success:%Y-%m-%d %H:%M:%S}, com {overlap_days} dias de sobreposição."
        )
    start_time = start.strftime("%Y-%m-%d %H:%M:%S")
    end_time = end.strftime("%Y-%m-%d %H:%M:%S")
    print(f"Intervalo ZKBio: {start_time} até {end_time}")
    print("A autenticar no ZKBio Time...")
    token = zkbio_token(base_url, username, password)
    print("Autenticação concluída.")

    rows, expected_count = fetch_all_transactions(base_url, token, start_time, end_time, page_size)
    rows = filter_transactions_to_window(rows, start_time, end_time)
    rows = excluir_codigos_teste(rows)
    normalized = [normalize(row) for row in rows]

    # Remove duplicados dentro da própria resposta, mantendo o registo mais recente.
    unique = {}
    for item in normalized:
        unique[(item["origem"], item["registo_externo_id"])] = item
    normalized = list(unique.values())

    print(f"Total indicado pela API: {expected_count}; recebidos da API: {len(rows)} após filtro; únicos: {len(normalized)}")

    # Validar sempre os colaboradores, também no modo de teste.
    # Assim, --apply só é necessário para gravar, não para descobrir erros de associação.
    if normalized:
        print("A consultar colaboradores ativos no Supabase...")
        colaboradores = fetch_colaboradores(supabase_url, service_key)
        print(f"Colaboradores ativos encontrados no Supabase: {len(colaboradores)}")

        esperadas = {matricula.lstrip("0") or "0" for matricula in MATRICULAS_ATIVAS_ESPERADAS}
        encontradas = set(colaboradores)
        em_falta = sorted(esperadas - encontradas)
        inesperadas = sorted(encontradas - esperadas)
        if em_falta or inesperadas or len(colaboradores) != 28:
            detalhes = []
            if em_falta:
                detalhes.append("em falta: " + ", ".join(em_falta))
            if inesperadas:
                detalhes.append("ativas não previstas: " + ", ".join(inesperadas))
            raise RuntimeError(
                "A lista de colaboradores ativos no Supabase não coincide com os 28 confirmados. "
                + "; ".join(detalhes)
                + ". Nenhuma marcação foi enviada."
            )

        normalized = associar_colaboradores(normalized, colaboradores)
        print(f"Marcações associadas com sucesso: {len(normalized)} / {len(normalized)}")
    else:
        print("Nenhuma marcação encontrada nos últimos 3 meses.")

    if not args.apply:
        print("MODO DE TESTE: validação concluída; nenhum dado foi escrito no Supabase.")
        return

    if normalized:
        upsert_supabase(normalized, supabase_url, service_key, batch_size)

    # Só avançar o ponto de controlo depois de todas as páginas e lotes concluídos.
    # Se uma execução falhar a meio, a próxima repete a janela e o upsert evita duplicados.
    save_sync_state(end)
    print(f"Estado incremental atualizado: {end_time}")
    print("Sincronização concluída com sucesso.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERRO: {exc}", file=sys.stderr)
        sys.exit(1)
