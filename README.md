# COOPSINTRA RH — Portal de Recursos Humanos

Aplicação de Recursos Humanos e autoatendimento dos colaboradores da Cooperativa Agrícola de Sintra. Reúne pedidos, informação de férias e funcionalidades relacionadas com assiduidade, com áreas distintas para colaborador e equipa de RH.

- **Aplicação:** https://ewertonrezende-star.github.io/rh-coopsintra/
- **Repositório:** https://github.com/ewertonrezende-star/rh-coopsintra
- **Branch:** `main`

## Objetivo

Digitalizar processos correntes de RH, permitindo que os colaboradores submetam pedidos e acompanhem o seu estado, enquanto os utilizadores autorizados de RH gerem pedidos, férias e configurações do módulo.

## Área do colaborador

A interface disponibiliza, de acordo com o perfil e as permissões:

- Acesso individual e ativação de conta.
- Página inicial e consulta de pedidos recentes.
- Ponto Digital e consulta das marcações disponíveis.
- Pedido de acerto de ponto.
- Justificação de falta.
- Justificação de atraso.
- Registo de afastamento.
- Envio de comprovativos/documentos quando permitido.
- Pedido de férias.
- Calendário de férias.
- Consulta do histórico e estado dos próprios pedidos.

## Área de RH

As ferramentas de gestão incluem, conforme as permissões atribuídas:

- Consulta e tratamento de pedidos recebidos.
- Aprovação e gestão de pedidos de férias.
- Calendário e gestão de períodos de férias.
- Gestão de saldos e histórico de acréscimos.
- Gestão de acessos e perfis dos colaboradores.
- Configurações relacionadas com horários e assiduidade.

## Integração e arquitetura

- Frontend em HTML, CSS e JavaScript.
- Ficheiros principais: `index.html`, `app.js`, `style.css` e `supabase.js`.
- Supabase dedicado ao módulo RH para autenticação, dados e armazenamento de documentos.
- Pasta `supabase/` para recursos e configuração da base de dados.
- Pasta `synchronizador-zkbio/` para ferramentas de integração/sincronização relacionadas com ZKBio.
- `ativacao.js` contém lógica associada à ativação de contas.

O módulo RH é independente dos restantes módulos da cooperativa. Alterações à sua base de dados devem ser planeadas sem reutilizar ou modificar tabelas do Inventário, Portal Coop ou mapas de stock.

## Ponto Digital e ZKBio

O Ponto Digital da aplicação disponibiliza registos e pedidos de acerto conforme a integração configurada. Um registo submetido na aplicação não deve ser descrito como alteração automática do relógio ou dos dados oficiais do ZKBio, salvo quando essa integração específica estiver implementada e validada.

O sincronizador ZKBio deve ser mantido e documentado separadamente, com especial cuidado para não expor credenciais, endereços internos ou dados pessoais.

## Dados pessoais e segurança

Este repositório é público. Nunca incluir aqui:

- Passwords, códigos de ativação ou tokens.
- Chaves privadas ou credenciais de serviço.
- Documentos, atestados ou dados pessoais de colaboradores.
- Exportações de assiduidade ou ficheiros reais de RH.

A segurança dos dados depende da configuração correta de autenticação, permissões e políticas RLS no Supabase, bem como das regras de acesso ao armazenamento privado.

## Desenvolvimento e publicação

A aplicação é estática e publicada no GitHub Pages a partir da branch `main`. Para testar localmente, servir a pasta por HTTP:

```bash
python3 -m http.server 8080
```

Abrir `http://localhost:8080`.

## Regras de manutenção

- Preservar a privacidade e o acesso por perfil.
- Testar separadamente os fluxos de colaborador e RH.
- Validar pedidos, calendário, saldos e anexos após alterações.
- Não alterar a lista de colaboradores ou regras laborais sem instrução explícita.
- Não assumir que um pedido submetido está aprovado.
- Não modificar integrações ZKBio sem testar a sincronização e o tratamento de erros.
