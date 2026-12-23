# Sincronizador ZKBio Time → Supabase

Serviço local para importar marcações do ZKBio Time para `public.rh_ponto_marcacoes`.
O ZKBio é consultado apenas em leitura. O sincronizador não altera nem elimina marcações no ZKBio.

## Requisitos

- Windows com Python 3.10 ou superior.
- A máquina tem de conseguir abrir `http://192.168.1.29:9091`.
- Credenciais de consulta da API ZKBio.
- Chave **service_role** do projeto Supabase (guardar apenas no ficheiro local `.env`; nunca publicar nem partilhar).

## Preparação

1. Copiar a pasta `synchronizador-zkbio` para o computador que tem acesso à rede do ZKBio.
2. Copiar `.env.example` para um ficheiro chamado `.env`.
3. Preencher `ZK_USERNAME`, `ZK_PASSWORD` e `SUPABASE_SERVICE_ROLE_KEY`.
4. Abrir PowerShell nessa pasta.

## Primeiro teste — sem gravar dados

```powershell
python .\zkbio_sync.py
```

O teste autentica e consulta automaticamente os últimos 3 meses de calendário, calculados pela data do computador. Não grava no Supabase.

## Importação inicial

Depois de confirmar que o teste terminou sem erros:

```powershell
python .\zkbio_sync.py --apply
```

A importação é paginada. O identificador externo do ZKBio é usado para evitar duplicações. O estado local só é atualizado depois de uma sincronização concluída.

## Atualizações seguintes

**Comportamento da versão atual:** cada execução volta a consultar os últimos 3 meses (não utiliza estado incremental local). O upsert pelo identificador externo evita duplicações, mas executar a cada 5 minutos volta a descarregar e verificar todo esse período.

Para automatizar, configurar o Agendador de Tarefas do Windows com uma frequência adequada à operação. **Não configurar de 5 em 5 minutos nesta versão**, porque cada execução consulta novamente os últimos 3 meses. A sincronização incremental deverá ser implementada e validada antes de uma frequência tão curta. Quando essa versão estiver pronta, os parâmetros do Agendador serão:

- Programa: caminho completo para `python.exe`
- Argumentos: caminho completo para `zkbio_sync.py` seguido de `--apply`
- Iniciar em: caminho completo da pasta `synchronizador-zkbio`

A máquina tem de permanecer ligada e com acesso à rede do ZKBio.

## Segurança

- Não colocar o ficheiro `.env` no GitHub.
- Não usar a chave anon/publishable do Supabase para esta tarefa. O sincronizador precisa de uma chave service_role, mantida exclusivamente na máquina local.
- Não partilhar passwords, JWT ou chaves Supabase em mensagens.
- A sincronização é unidirecional: ZKBio → Supabase.
