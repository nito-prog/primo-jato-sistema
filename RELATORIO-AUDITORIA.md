# Auditoria técnica — Primo Jato

## Correções aplicadas

- Supabase/PostgreSQL habilitado no Prisma; removidos SQLite e `.env` do pacote.
- Pool limitado na URL de exemplo para evitar esgotar conexões do plano gratuito.
- Cache de 30 segundos no backend e no frontend, separado por sessão.
- Chamadas GET simultâneas idênticas são deduplicadas no navegador.
- Cache é invalidado automaticamente após POST, PUT, PATCH ou DELETE.
- Polling de 20/30 segundos removido do Kanban e Dashboard. Agora os dados atualizam ao abrir a tela, após uma alteração e quando a aba volta a ficar visível.
- Listagens mais pesadas limitadas a no máximo 200 itens; detalhes históricos também têm limites.
- Kanban não carrega para sempre todas as ordens entregues; exibe entregues do dia.
- Índices adicionados para status, datas, clientes, veículos e auditoria.
- Atualização repetida para o mesmo status não grava novo histórico, WhatsApp ou auditoria.
- Pagamentos usam `Idempotency-Key`, transação atômica e referência única, evitando cobrança/registros repetidos.
- Consulta da configuração fiscal não cria dados automaticamente.
- CORS limitado às origens configuradas; cabeçalhos de segurança e rate limit adicionados.
- JWT sem segredo padrão, algoritmo/emissor/audiência verificados e duração configurável.
- Token passou de `localStorage` para `sessionStorage`, reduzindo persistência no navegador.
- Corpo de requisições reduzido de 10 MB para 1 MB.
- Erros de validação e conflitos do Prisma retornam respostas seguras; detalhes internos não vazam em produção.
- Seed destrutivo bloqueado por padrão.
- Encerramento do servidor fecha corretamente o pool Prisma.

## Pontos críticos encontrados no original

1. O schema ainda declarava SQLite, apesar da intenção de usar Supabase.
2. O ZIP continha `.env`, segredo JWT previsível e um `dev.db` com dados.
3. Dashboard e Kanban faziam polling contínuo e consultas relacionais pesadas.
4. CORS aceitava qualquer origem.
5. Rotas de ordens, veículos e agendamentos não tinham limite efetivo.
6. Repetir uma mudança para `PRONTO` podia criar mensagens duplicadas.
7. Pagamento não tinha idempotência e sempre marcava a OS como paga, mesmo com valor parcial.
8. O seed apagava todas as tabelas sem proteção de ambiente.
9. A configuração fiscal era gravada durante uma simples consulta GET.

## Antes de usar

1. Copie `backend/.env.example` para `backend/.env`.
2. Preencha as URLs do Supabase e gere um JWT secreto novo.
3. No backend, execute `npm ci`, `npx prisma generate` e `npx prisma db push` somente no primeiro provisionamento de um banco vazio. Em banco já existente, crie e revise uma migration antes de aplicá-la.
4. Execute `npm run build` no backend e no frontend.
5. Nunca envie `.env`, dumps ou arquivos `.db` ao GitHub.

## Verificação do Supabase

- Projeto confirmado: `PrimoJato` (`vduboqwrjttpdpsebbad`).
- Região/pool confirmado: `aws-0-us-west-2.pooler.supabase.com`.
- Transaction pooler: porta `6543`, usado pela aplicação com pool limitado.
- Session pooler IPv4: porta `5432`, usado por migrations.
- O schema `public` estava sem tabelas em 1º de setembro de 2026.
- O pacote não contém a senha do banco. Ela deve ser preenchida localmente em `backend/.env`.

## Melhorias recomendadas para a próxima etapa

- Trocar JWT próprio pelo Supabase Auth com cookies `HttpOnly` e rotação de sessão.
- Adotar sequência PostgreSQL para códigos `CLI`, `CAR` e `OS`; `count + 1` ainda pode colidir em cadastros simultâneos.
- Migrar valores monetários de `Float` para `Decimal(12,2)` com migration revisada.
- Substituir relatórios em memória por agregações SQL e tabelas de resumo quando o volume crescer.
- Criar testes de integração para concorrência, fidelidade, descontos, pagamentos e permissões.
- Definir política de retenção para auditoria, eventos de placa, impressão e mensagens.
- Implementar RLS no Supabase se algum cliente passar a acessar o banco diretamente. Na arquitetura atual, mantenha a chave do banco apenas no backend.
