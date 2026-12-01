# Primo Jato – Estética Automotiva

Sistema de gestão completo para estética automotiva de alto padrão, desenvolvido com máxima fidelidade às telas do **Google Stitch** (Projeto ID `11355244948537205338`).

---

## 🎨 Identidade Visual & Design System

* **Nome Oficial:** Primo Jato – Estética Automotiva
* **Paleta de Cores:**
  * Preto Profundo: `#050505` / `#131313`
  * Preto Grafite: `#151515` / `#201F1F`
  * Dourado Principal: `#D99A00`
  * Dourado Luminoso: `#F2B705`
  * Dourado Escuro: `#8C6200`
  * Branco / Off-White: `#F5F5F5`
  * Cinza Claro: `#BFC0C2`
  * Verde Sucesso: `#22A06B` | Vermelho Erro: `#D64545` | Amarelo Alerta: `#E39A20`
* **Tipografia:** `Hanken Grotesk` (Títulos técnicos e Headings) & `Inter` (Corpo e tabelas).
* **Ícones:** `Material Symbols Outlined`.

---

## 🚀 Arquitetura & Tecnologias

* **Frontend:** React 18 / 19, TypeScript, Vite, Tailwind CSS com tokens do Stitch, React Router, Recharts, PWA ready.
* **Backend:** Node.js, Express, TypeScript, Prisma ORM, JWT, RBAC (Admin, Gerente, Atendente, Operador).
* **Banco de Dados:** PostgreSQL no Supabase via Prisma ORM, com pool de conexões limitado.
* **Infraestrutura:** Docker e Docker Compose configurados.

---

## 📦 Como Executar

### 1. Pré-requisitos
* Node.js v18+ e npm.

### 2. Inicialização Rápida

Na raiz do projeto:

```bash
# 1. Crie backend/.env a partir de backend/.env.example e preencha o Supabase
# 2. Instale e valide
cd backend && npm ci && npx prisma generate
cd ../frontend && npm ci

# 2. Executar Backend e Frontend simultaneamente (na raiz)
cd ..
npm run dev:backend # Roda na porta 3001
npm run dev:frontend # Roda na porta 5173
```

O sistema estará acessível em: **`http://localhost:5173`**

### 3. Conectar ao Supabase PrimoJato

O arquivo `backend/.env.example` já contém o host, região, portas, usuário e
identificador corretos do projeto `vduboqwrjttpdpsebbad`. Copie-o para
`backend/.env` e substitua somente `YOUR_PERCENT_ENCODED_PASSWORD` pela senha
do banco. O projeto estava sem tabelas na verificação de 1º de setembro de 2026.

Para implantar o schema pela primeira vez em um banco vazio:

```bash
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
```

Depois confirme a conexão sem alterar dados:

```bash
npx prisma migrate status
```

Não coloque a URL pública ou a publishable key do Supabase no backend: esta
aplicação acessa o PostgreSQL exclusivamente pelo Prisma e mantém a senha apenas
no servidor.

---

## 🔑 Dados de demonstração (somente desenvolvimento)

O seed apaga os dados existentes e está bloqueado por padrão. Nunca o execute no Supabase de produção. Para um banco descartável, defina explicitamente `ALLOW_DESTRUCTIVE_SEED=true`.

| Papel | E-mail | Senha |
| :--- | :--- | :--- |
| **Administrador** | `admin@primojato.com.br` | `primo123` |
| **Gerente** | `gerente@primojato.com.br` | `primo123` |
| **Atendente** | `atendimento@primojato.com.br` | `primo123` |
| **Operador** | `detalhamento@primojato.com.br` | `primo123` |

---

## 📱 Funcionalidades & Telas Implementadas

1. **Painel de Controle (Dashboard):** 6 Boxes em tempo real, fluxo financeiro semanal, KPIs e últimas O.S.
2. **Nova Ordem de Serviço:** Checklist, seleção de serviços por categoria, alteração auditada de preço com justificativa obrigatória e alocação de box.
3. **Fila de Atendimento (Kanban):** Colunas (Aguardando, Avaliação, Lavagem, Detalhamento, Pronto, Entregue) com avanço rápido.
4. **Clientes & Veículos:** Cadastro com termo LGPD, normalização de placas Mercosul/antigas e histórico de visitas.
5. **Programa de Fidelidade:** Regra oficial de 10 lavagens elegíveis em 60 dias = 1 simples grátis, rastreador visual e resgate de recompensas.
6. **WhatsApp Integrado:** Template oficial automatizado quando o veículo fica pronto, com link de disparo direto em 1 clique.
7. **Impressão Térmica 80mm:** Layout fiel pronto para bobinas de 80mm com dados da O.S., itens, pagamento, progresso de fidelidade e QR Code.
8. **Leitura de Placas (ANPR / OCR):** Simulação de câmera ao vivo, busca instantânea e atalho direto para abertura de O.S.
9. **Relatórios & BI:** Faturamento bruto, descontos, receita líquida, ticket médio, gráficos de volume e distribuição de formas de pagamento.
10. **Gestão de Equipe:** Produtividade individual de lavadores/detalhadores e cálculo de comissões.
11. **Configurações Fiscais:** Emissor de NFS-e / NFC-e, regime tributário, alíquota de ISS e logs fiscais.
12. **Usuários e Permissões:** criação de administradores, atendentes e operadores, senha criptografada, ativação/desativação e funções individuais com proteção no frontend e backend.
13. **Conta e recuperação de acesso:** login por usuário ou e-mail, edição do próprio perfil, troca de senha com confirmação da senha atual e recuperação por link temporário de uso único enviado por e-mail.
14. **Categorias de serviços:** criação e edição de categorias diretamente no catálogo, proteção contra nomes repetidos e exclusão permitida somente quando não existem serviços vinculados.

### Correção do seletor de categorias

Não execute o seed para preencher categorias em um banco de produção, pois o
seed de demonstração é destrutivo. No catálogo, use **Nova Categoria** para
criar a primeira categoria e depois cadastre os serviços. As opções do seletor
possuem cores explícitas para permanecerem legíveis no menu nativo do Windows.

## Atualização de usuários e permissões

Em instalações que já aplicaram a migration inicial, atualize com:

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
```

Depois reinicie backend e frontend e faça logout/login para renovar as permissões da sessão.
