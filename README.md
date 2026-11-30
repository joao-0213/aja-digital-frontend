# AJA Digital

Plataforma de apoio a um cursinho pré-vestibular presencial. Reúne materiais, avisos, atividades, questões para praticar e ferramentas de gestão para a equipe docente.

Construída com Next.js 16 App Router, React 19, TypeScript e Tailwind CSS 4. O frontend é exportado como site estático e usa o cliente HTTP em `src/lib/http-client.ts` para acessar a API sob `/api/v1`. Consulte o [contrato OpenAPI](docs/http/openapi.json).

## Desenvolvimento

Requer Node.js 22.6 ou superior e npm.

```sh
npm ci
npm run dev
```

Antes, inicie o ambiente integrado do backend (`docker compose --env-file env.integrated.example -f compose.integrated.yaml -p aja-integrated up --build --wait` no repositório `aja-digital-backend`). `npm run dev` abre o frontend em `http://127.0.0.1:3000` e usa por padrão o gateway em `http://127.0.0.1:3002/api/v1`. O comando `npm run dev:full` continua disponível como alias para `npm run dev`.

Para trabalhar isoladamente com o JSON Server local, use `npm run dev:mock` (ou `npm run api` apenas para o serviço); essa API inicia na porta `3102` e não ocupa a porta do gateway, com reset e caixa de saída locais em `npm run api:reset` e `npm run api:outbox`. A URL da API mock é sobreposta automaticamente em `npm run dev:mock`. No PowerShell, use `npm.cmd` se a política de execução bloquear `npm`.

## Build e prévia estática

```sh
npm run build
npm run preview
```

O build gera `out/`; a prévia serve o site em `http://127.0.0.1:3001`. A API deve estar ativa para entrar e consultar dados. Configure `NEXT_PUBLIC_API_URL` antes do build quando a API publicada usar outro endereço.

Se o build Turbopack falhar ao processar CSS ou iniciar processo, tente `npm run build -- --webpack` e registre os resultados separadamente.

## Verificações

```sh
npm test
npm run typecheck
npm run check:architecture
npm run build
npm run check:export
```

Os testes usam `node:test`. `typecheck` gera os tipos de rota do Next antes do TypeScript.

## Demonstração da API local

Ao iniciar `npm run dev:mock` ou `npm run api`, a API acrescenta o currículo ao banco local da versão anterior e preserva as contas, senhas e atividades existentes. Pinha e Pinhão têm 12 disciplinas. Sapé tem uma disciplina pronta para receber a primeira aula e Grimpa permite consultar o histórico.

A conta estudante da Pinha inclui presenças e faltas, redação corrigida, entrega com CSV e tópicos com JPG e WebP. O acervo do mock traz duas questões do Enem, uma delas ilustrada. O ambiente integrado carrega o lote completo.

Use `student@aja.local.test` para acessar as atividades da Pinha, `lia@aja.local.test` para retomar o simulado de Física na Pinhão e `helena@aja.local.test` para corrigir Redação. As senhas iniciais dessas contas são, respectivamente, `AjaLocal-student-2031!`, `AjaLocal-lia-2031!` e `AjaLocal-helena-2031!`.

## Estrutura

- `src/app/`: entradas de rota, metadados, layout e estados de carregamento/erro.
- `src/features/`: módulos por domínio com entradas públicas explícitas.
- `src/components/`: controles reutilizáveis, composições genéricas e shell.
- `src/providers/`: sessão HTTP em memória e contexto de notificações/interface.
- `src/models/`, `src/hooks/` e `src/lib/`: DTOs, hooks, regras e transporte HTTP do cliente.
- `server/`: mock local JSON Server (`3102`), seed, pasta privada de execução e fixtures de contrato.
- `tests/`: testes de domínio, contrato HTTP e fronteira de imports do frontend.
- `public/`: assets estáticos.
