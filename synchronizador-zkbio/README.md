# Sincronizador ZKBio Time → Supabase

Serviço local para importar marcações do ZKBio Time para `public.rh_ponto_marcacoes`.
O ZKBio é consultado apenas em leitura. O sincronizador não altera nem elimina marcações no ZKBio.

## Requisitos

- Windows com Python 3.10 ou superior.
- A máquina tem de conseguir abrir `http://192.168.1.29:9091`.
- Credenciais de consulta da API ZKBio.
- Chave **service_role** do projeto Supabase, guardada apenas no ficheiro local `.env`. Nunca publicar nem partilhar essa chave.

## Preparação

1. Copiar a pasta `synchronizador-zkbio` para o computador ou servidor que tenha acesso à rede do ZKBio.
2. Copiar `.env.example` para um ficheiro chamado `.env`.
3. Preencher `ZK_USERNAME`, `ZK_PASSWORD` e `SUPABASE_SERVICE_ROLE_KEY`.
4. Abrir PowerShell nessa pasta.

## Primeiro teste — sem gravar dados

```powershell
python .\zkbio_sync.py
```

O teste autentica, consulta os últimos 3 meses na primeira execução e valida a associação dos colaboradores. Não grava no Supabase nem cria o estado incremental.

## Primeira importação

Depois de confirmar que o teste terminou sem erros:

```powershell
python .\zkbio_sync.py --apply
```

A importação é paginada. O identificador externo do ZKBio evita duplicações. No final de uma execução concluída com sucesso, é criado o ficheiro local `sync_state.json`.

## Sincronização incremental

- Primeira execução: consulta os últimos 3 meses.
- Execuções seguintes: consultam a partir do último sucesso, recuando 3 dias por segurança (`SYNC_OVERLAP_DAYS=3`).
- O upsert por identificador externo torna a repetição da janela segura e evita duplicações.
- O estado só avança depois de todas as páginas serem lidas e todos os lotes serem gravados. Se houver erro, a próxima execução repete a janela anterior.
- `sync_state.json` é local e está excluído do Git.

## Automatizar no Windows

Depois de a primeira importação com `--apply` terminar sem erros, criar uma tarefa no **Agendador de Tarefas do Windows**:

- Acionador principal: **Ao iniciar o computador**, repetir a tarefa a cada **5 minutos**, indefinidamente. Assim, a primeira execução acontece quando a máquina arranca e as seguintes recuperam qualquer intervalo em falta.
- Programa: caminho completo para `python.exe`.
- Argumentos: caminho completo para `zkbio_sync.py` seguido de `--apply`.
- Iniciar em: caminho completo da pasta `synchronizador-zkbio`.
- Ativar **Executar quer o utilizador tenha sessão iniciada ou não** (o Windows poderá pedir a palavra-passe da conta).
- Ativar **Executar com privilégios mais elevados**, se necessário para a rede local.
- Não permitir que duas instâncias da tarefa sejam executadas em simultâneo.
- Configurar para reiniciar após falha.

**A máquina que executa a tarefa tem de permanecer ligada, sem suspensão, e com acesso à rede local do ZKBio.** Pode ser o próprio servidor/computador onde o ZKBio está acessível; não precisa ser o computador de quem consulta o módulo RH.

## Segurança e limites

- Não colocar o ficheiro `.env` no GitHub.
- Não usar a chave anon/publishable do Supabase. O sincronizador precisa da chave service_role, mantida exclusivamente na máquina local.
- Não partilhar passwords, JWT ou chaves Supabase em mensagens.
- A sincronização é unidirecional: ZKBio → Supabase.
- O Realtime do Supabase continua a tratar da atualização da interface RH depois de as marcações chegarem à base de dados.
