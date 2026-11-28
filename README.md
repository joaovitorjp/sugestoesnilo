# Nilo Atacadista — Sugestões de Pedido

Aplicativo para cadastrar fornecedores e produtos, gerar links de preenchimento por filial e consolidar as quantidades sugeridas em caixas. O painel inclui histórico, cópia de rodadas, atualização em tempo real e downloads em PDF e Excel.

**Aplicativo Lovable:** https://sugestoesnilo.lovable.app

## Desenvolvimento local

Requisitos: Bun e Node.js compatíveis com as dependências do projeto.

```sh
bun install
bun run dev
```

Testes:

```sh
bun run test
```

## Publicação na Netlify

O projeto inclui o plugin oficial `@netlify/vite-plugin-tanstack-start` e o arquivo `netlify.toml`. Ao importar o repositório na Netlify, a configuração usa:

- comando de build: `bun run build`;
- diretório público: `dist/client`;
- SSR e funções do aplicativo publicados junto com os arquivos estáticos.

### Variáveis de ambiente

Cadastre estas variáveis em **Site configuration → Environment variables** antes do deploy. Use os mesmos valores públicos da conexão do aplicativo, sem colocar chaves no repositório:

```text
VITE_SUPABASE_URL=https://SEU-BACKEND-PUBLICO
VITE_SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICAVEL
VITE_SUPABASE_PROJECT_ID=SEU_ID_DO_PROJETO
SUPABASE_URL=https://SEU-BACKEND-PUBLICO
SUPABASE_PUBLISHABLE_KEY=SUA_CHAVE_PUBLICAVEL
SUPABASE_PROJECT_ID=SEU_ID_DO_PROJETO
VITE_APP_URL=https://SEU-SITE.netlify.app
```

`VITE_APP_URL` deve ser o endereço público final, sem barra no final. Ao conectar um domínio próprio, atualize essa variável e faça um novo deploy. Nenhuma chave privada é necessária para os formulários das filiais.

### Retornos de login

No editor Lovable, abra **More → Users → Auth settings → Advanced**:

1. Defina **Site URL** como `https://sugestaonilo.netlify.app`.
2. Em **Redirect URLs**, adicione exatamente `https://sugestaonilo.netlify.app/**`.
3. Se usar domínio próprio, adicione também `https://SEU-DOMINIO.com.br/**` e atualize a Site URL.

Esses retornos são usados pela confirmação de cadastro, pelo acesso social e pela recuperação de senha. O aplicativo calcula os caminhos `/auth/callback` e `/reset-password` a partir do domínio configurado.

O `netlify.toml` encaminha somente `/~oauth/*` para o intermediário gerenciado em `https://sugestoesnilo.lovable.app`. Esse encaminhamento evita o erro 404 na Netlify; depois da autorização, a sessão retorna para `/auth/callback` no domínio Netlify. Mantenha essa regra e a URL de retorno acima.

Depois de alterar variáveis ou regras de retorno, faça um novo deploy e teste: Google, criação de conta, confirmação por e-mail, entrada, saída e redefinição de senha.

## Continuar no Lovable

As alterações feitas no editor são sincronizadas com o repositório. A publicação no endereço Lovable e o deploy na Netlify são independentes; cada plataforma publica o commit escolhido em seu próprio processo.
