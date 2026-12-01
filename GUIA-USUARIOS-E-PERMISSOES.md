# Usuários e permissões

Depois de atualizar o código, execute no backend:

```powershell
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Saia e entre novamente com o administrador para o novo token carregar todas as permissões.

No sistema, abra **Usuários e Equipe** e clique em **Novo usuário**. Informe nome completo, nome de usuário único, e-mail e senha inicial. Escolha:

- `ADMIN`: acesso completo, inclusive criação e edição de usuários.
- `ATENDENTE`: atendimento, clientes, O.S., agenda, Kanban, placas e fidelidade por padrão.
- `OPERADOR`: painel, Kanban e placas por padrão.

As funções podem ser marcadas ou desmarcadas individualmente. Somente um administrador pode criar outro administrador, alterar perfis, redefinir senhas ou desativar usuários. O administrador conectado não pode desativar nem rebaixar a si próprio.

Mudanças de perfil e permissões passam a valer no próximo login do usuário alterado.

## Minha conta e recuperação de senha

Cada usuário pode abrir **Minha conta** pelo cabeçalho para alterar nome, telefone,
nome de usuário, e-mail e senha. A senha atual é exigida para mudanças nos dados
de acesso.

Na tela de login, **Esqueci minha senha** cria um token aleatório, armazena apenas
seu hash, invalida solicitações anteriores e envia um link de uso único com
validade padrão de 15 minutos. Configure `RESEND_API_KEY`, `EMAIL_FROM` e
`FRONTEND_URL` no `.env` do backend. Em desenvolvimento, é possível usar
`PASSWORD_RESET_DEBUG=true`; nunca habilite essa opção em produção.
