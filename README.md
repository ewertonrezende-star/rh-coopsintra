# COOPSINTRA RH

Portal simples de autoatendimento dos colaboradores da Cooperativa.

## Estado atual
Esta primeira entrega é apenas a interface de apresentação (frontend). Não contém autenticação real, não guarda pedidos e não faz upload de documentos. Não utilizar com dados reais de colaboradores.

## Próxima etapa técnica
- Configurar projeto Supabase dedicado ao RH.
- Ativar autenticação individual por colaborador.
- Criar perfis e permissões (colaborador / RH).
- Criar tabelas com políticas RLS para que cada colaborador veja apenas os próprios pedidos.
- Criar bucket privado para atestados e documentos, com acesso restrito.
- Implementar aprovação de férias exclusivamente por RH.
- Configurar recuperação de palavra-passe e registo de auditoria.

Nunca colocar chaves secretas, passwords ou documentos pessoais neste repositório público.
