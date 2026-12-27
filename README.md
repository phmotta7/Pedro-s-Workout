# Pedro Treino

PWA pessoal do plano de treino do Pedro, feito para **substituir a planilha `acompanhamento-12-semanas.xlsx`** no celular (Android), com **funcionamento offline**, login pessoal e sincronização em segundo plano na nuvem.

- **Stack:** Next.js 16 (export estático) + React 19 + TypeScript, `motion` para animações, Dexie (IndexedDB) como fonte de dados no aparelho, Supabase (Auth + Postgres + Storage privado) apenas para sincronizar.
- **Visual:** tema escuro `#111111` / `#FFFFFF` com detalhe `#FF9000` e tipografia **Inter** (variável, hospedada no próprio app). Botões, chips e ícones ativos, o quadro de progresso, o calendário de constância e o mapa muscular usam **glassmorphism laranja** (vidro translúcido com brilho, borda clara e desfoque do fundo); seguro para `prefers-reduced-motion`, transparência e contraste.
- **Instalação:** funciona como app instalado no Android (Chrome → menu ⋮ → **Instalar app**) e também no iPhone (Safari → Compartilhar → **Adicionar à Tela de Início**).

---

## O que o app faz

- **Ciclo de 5 treinos, sem dia fixo:** 1º Empurrar, 2º Puxar, 3º Pernas, 4º Parte superior, 5º Parte inferior. Cada semana do plano = 5 treinos concluídos; a ordem vale mais que o dia da semana.
- **Encerrar semana antes dos 5 treinos:** se a academia fechar (feriado), a semana acabar ou não der para fazer os treinos restantes, a tela inicial tem a opção **Encerrar semana e avançar**. Os treinos já feitos continuam no histórico (a semana aparece como **Encerrada** no progresso) e o app passa direto para o 1º treino da semana seguinte, mantendo a progressão de carga e a fase do plano.
- **28 exercícios / 33 posições no plano**, com os 5 treinos completos, **Plano B** (30 min: menos séries e os exercícios principais) e todas as regras do plano na aba **Plano**. Na tela inicial, tocar em qualquer treino abre uma janela só de consulta com os exercícios daquele treino; para treinar, continua valendo **Começar treino**.
- **Treino em andamento:** registra carga e repetições série a série, com steppers, sugestão de alvo (progressão dupla), desfazer última série, pausa/retomada e rascunho salvo no aparelho.
- **Editar, duplicar ou apagar qualquer série:** cada série registrada vira um botão. Ao tocar, abre uma janela para ajustar carga e repetições, **salvar**, **duplicar** (cria uma cópia logo depois, mantendo a ordem e somando uma série ao exercício) ou **apagar** (com confirmação; as séries seguintes são renumeradas e o total do exercício nunca fica abaixo do previsto para a fase). Tudo vale para o volume, o histórico e a sincronização.
- **Máquina ocupada → trocar exercício:** troca o exercício daquele lugar do plano por outro (sugerido ou qualquer um dos 28), mantendo a progressão ligada ao lugar original e registrando o histórico no exercício trocado. Também oferece **usar o Plano B neste treino**.
- **Ficha de cada exercício:** foto da academia (ou imagem de referência), animação demonstrativa, passo a passo escrito, músculos trabalhados, dica de execução e botão para assistir ao vídeo no YouTube.
- **Fotos da minha academia:** cada exercício tem um botão para tirar/escolher uma foto da máquina da sua academia. A foto fica no aparelho (funciona offline) e é sincronizada para um bucket **privado** no Supabase; quando não há foto sua, o app mostra o quadro de referência do Open Exercises Dataset.
- **Encerrar treino:** sono (horas), energia (1–5), observações e tela de resumo com séries, volume, sono, energia e o próximo treino do ciclo.
- **Progresso:**
  - **Resumo:** percentual do plano, treinos concluídos, **calendário de constância** (últimas 52 semanas + a atual, com treinos por dia, dias ativos e melhor semana), **mapa muscular** de frente e de costas com as séries equivalentes feitas no ciclo atual (músculos auxiliares contam meio ponto), histórico das 12 semanas e gráficos de volume e carga.
  - **Corpo:** medidas semanais (peso e barriga), gráficos e projeções até a meta; IMC calculado com a altura correta (175 cm).
  - **Plano:** fase atual, treinos da semana, Plano B e regras do plano.
- **Ajustes:** editar nome e pesos (inicial e meta), **alterar senha**, **sair da conta** (limpa o aparelho para proteger a conta), gerenciar fotos personalizadas, instruções de instalação no celular e créditos/licenças.
- **Offline-first:** tudo grava primeiro no aparelho. Sem internet o app abre e funciona normalmente; as alterações entram numa fila (`outbox`) e são enviadas quando a conexão volta. O vídeo do YouTube é a única parte que precisa de conexão.

## Regras do plano implementadas

- **Progressão dupla** (mesma lógica da planilha): quando todas as séries do exercício chegam ao topo da faixa de repetições, a carga sugerida aumenta **2,5 kg** e as repetições voltam ao mínimo da faixa; enquanto não chega ao topo, mantém a maior carga e sobe a meta de repetições em 1.
- **Semana 7 (deload):** mantém a carga da melhor execução, sem aumentar peso, e usa metade das séries.
- **Séries por fase:** semanas 1–2 → até 2 séries por exercício; semana 7 → metade das séries (arredondada para cima); demais semanas → séries completas do plano.
- **RIR por fase:** 3–4 (semanas 1–2), 2 (semanas 3–6), 3 (semana 7), 1–2 (semanas 8–12 e depois).
- **Posição no plano:** `semana = min(12, floor((treinos concluídos + treinos pulados em semanas encerradas) / 5) + 1)` e `nº do treino = ((concluídos + pulados) % 5) + 1`, contando treinos completos e Plano B (que contam como o treino numerado do dia e avançam o ciclo). Uma semana encerrada antes do fim soma como crédito apenas os treinos que faltavam, sem inventar sessões nem volume. Depois de 60 créditos (12 semanas x 5), o app continua no ciclo de 5 em manutenção.
- **Primeira vez num exercício:** sem carga sugerida; o app orienta a começar leve e buscar a meta de repetições do plano.

## Correções em relação à planilha

O app foi conferido contra a planilha original e três pontos foram corrigidos de propósito:

1. **Projeção de peso:** a planilha somava a taxa de perda com o sinal invertido em um dos lados. No app a projeção usa a taxa real de perda e `semanas até a meta` trata corretamente os casos “meta atingida”, “ritmo estagnado” e “cálculo normal”.
2. **IMC:** a altura foi padronizada em **centímetros** (175) em todo o app; na planilha a conversão de cm para metros estava errada em um dos cálculos. Valores antigos em metros gravados no perfil são convertidos automaticamente. O IMC aparece como `peso / (altura em metros)²`.
3. **Semana 7 (deload):** a progressão continua mantendo a carga da semana anterior, sem somar 2,5 kg na semana leve, e as repetições são limitadas à faixa do exercício.

Essas regras estão cobertas por testes automatizados em `tests/progression.test.ts` (`npm test`).

## Rodando localmente

Pré-requisitos: Node 20+ (desenvolvido e testado com Node 26) e npm.

```bash
npm install
cp .env.example .env.local   # preencha com a URL e a publishable key do seu projeto Supabase
npm run dev                  # http://localhost:3000
```

Variáveis (somente as públicas do Supabase, usadas no navegador):

| Variável | Onde encontrar |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys (publishable) |

> Nunca use `service_role`/secret key no app. O `.env.local` está no `.gitignore`. A publishable key é pública e a segurança vem das políticas de RLS do banco e do bucket privado.

Scripts:

```bash
npm run dev        # servidor de desenvolvimento
npm run build      # gera o export estático em out/ e o service worker (scripts/build-sw.mjs)
npm start          # serve out/ localmente (npx serve out)
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm test           # testes das regras do plano (tsx --test)
```

## Backend (Supabase)

O projeto usa um único projeto Supabase:

1. Rode as migrações `supabase/migrations/20261219000001_init.sql` e `supabase/migrations/20261227000001_plan_closures.sql` no SQL Editor (ou `supabase db push`). Elas criam:
   - `public.profiles`, `public.workout_sessions`, `public.set_logs`, `public.measurements`, `public.exercise_photos` e `public.plan_closures` (semanas encerradas antes dos 5 treinos), com **RLS** (cada conta só enxerga e altera as próprias linhas);
   - o bucket **privado** `exercise-photos` e as políticas de Storage (cada usuário só acessa a própria pasta).
   - A migração inicial já define `profiles.height_cm` como `numeric(5,1) not null default 175` (altura em cm). Quem já tinha o banco criado só precisa rodar a migração nova de `plan_closures`.
2. Crie a conta única em **Authentication → Users** (o app não tem cadastro público) e defina uma senha forte.
3. Configure **Authentication → URL Configuration**:
   - `Site URL`: endereço publicado (ex.: `https://seu-app.vercel.app`);
   - `Redirect URLs`: inclua `https://seu-app.vercel.app/**` e, se quiser testar local, `http://localhost:3000/**`.
   - O fluxo de “Esqueci minha senha” usa link por e-mail com retorno para a raiz do app.
4. Em **Authentication → Providers / Email**, desative cadastro público se quiser garantir que só exista essa conta.

O app guarda no aparelho o usuário logado e o último e-mail usado; para trocar de senha é preciso estar online. O logout limpa o banco local e a fila de envio.

## Publicação (Vercel)

O repositório está pronto para a Vercel como site estático:

- `vercel.json` já define:
  - `buildCommand: npm run build`, `outputDirectory: out`, `framework: null`;
  - `sw.js` sem cache (para o service worker atualizar);
  - `manifest.webmanifest` com `Content-Type` correto;
  - `index.html` sem cache e cache longo para `exercises/` e `icons/`.
- Configure as duas variáveis de ambiente no projeto da Vercel (`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) para os ambientes Production/Preview/Development.
- Faça o deploy a partir da branch `main`. O `out/` não é versionado; a Vercel roda o build.

O build gera `out/sw.js` com pré-cache de todos os arquivos do app (HTML, JS, CSS, fontes, imagens dos 28 exercícios) e cache versionado (`pedro-treino-<hash>`), então o app instalado abre rápido e continua funcionando offline.

## Estrutura

```
src/
  app/            layout, página única (page.tsx) e globals.css
  components/     telas e componentes (Home, ActiveWorkout, Completion, Progress, Settings, BottomSheet, ExerciseMedia, Charts, SyncProvider, Toast, ServiceWorkerRegister…)
  lib/            catálogo do plano, progressão e projeções, IndexedDB (Dexie), Supabase, sincronização, PWA, formatadores, tipos e hooks
public/
  icons/          ícones do PWA (gerados por scripts/make_icons.py)
  fonts/          Inter variável (latin e latin-ext) + licença OFL
  exercises/      animações e quadros de referência em WebP (derivados do Open Exercises Dataset)
  manifest.webmanifest
scripts/
  build-sw.mjs    gera out/sw.js com pré-cache e versão por hash do build
  make_icons.py   gera os ícones do app
supabase/
  migrations/     schema + RLS + bucket privado
tests/
  progression.test.ts
```

## Funcionamento offline e sincronização

- **Banco local (IndexedDB `pedro-workout`):** perfis, sessões, séries, medidas, fotos, encerramentos de semana e a fila `outbox`. Cada gravação local e a entrada na fila acontecem na mesma transação, então o app pode ser fechado a qualquer momento sem perder nem “esquecer” de enviar uma alteração.
- **Sincronização:** ao abrir o app, quando a internet volta, ao voltar para o app e a cada 45 s, o app envia a fila para o Supabase e baixa o que houver de novo (última escrita ganha, com exclusão lógica via `deleted_at`). O status aparece no topo (“Sincronizado”, “Enviando…”, “Offline · N pendentes”).
- **Service worker:** pré-cacheia o app inteiro; navegação offline cai no `index.html` em cache. Ao sair uma versão nova, o sw é atualizado e o app recarrega uma única vez.
- **Fotos da academia:** ficam no IndexedDB do aparelho e são enviadas para `exercise-photos/<seu-uid>/<exercício>-<timestamp>.jpg`. São servidas por URLs assinadas geradas na hora (bucket privado).
- **Metadados não sincronizados:** o único dado que fica só no aparelho é o aviso de retorno da recuperação de senha e o último e-mail digitado no login.

## Privacidade e segurança

- Uma única conta pessoal, sem cadastro público; RLS em todas as tabelas e pastas do Storage.
- O repositório não contém `.env.local`, tokens, senhas ou os arquivos de `deploy.env`. O arquivo `.env.example` mostra apenas os nomes das variáveis.
- As fotos de progresso pessoais não fazem parte do app nem do repositório. As fotos personalizadas de máquinas ficam no bucket privado da conta.

## Créditos e licenças

- **Animações e quadros de referência dos exercícios:** [Open Exercises Dataset](https://github.com/laurentwu/open-exercises-dataset), de **Laurent Wu**, licenciado sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). As mídias foram adaptadas (recortadas e convertidas para WebP) e os quadros de referência não são fotos reais das máquinas da academia do Pedro. O crédito aparece no próprio app, nas fichas dos exercícios e na aba **Ajustes → Sobre**.
- **Ícones da interface:** [lucide](https://lucide.dev) (licença ISC).
- **Tipografia:** [Inter](https://rsms.me/inter/), de Rasmus Andersson, licenciada sob a [SIL Open Font License 1.1](https://openfontlicense.org) (arquivos em `public/fonts/`). A fonte e a ideia do vidro laranja foram inspiradas no visual do [BoardUI](https://www.boardui.com/pt-br); nenhum código ou ativo do BoardUI é usado no app.
- **Bibliotecas:** Next.js, React, motion, Dexie, Supabase JS (regras e licenças de cada projeto).
- **Design e animações:** princípios dos guias de design/engenharia da Apple e das skills públicas de Emil Kowalski usadas como referência de movimento e interação.

---

App pessoal de uso privado. Licença do código: uso pessoal do Pedro; os créditos e licenças de terceiros acima continuam valendo.
