# Arquitetura e manutenção

## Direção atual do Android

Desde a 3.0 o app ativo está em [app/](../app/), com React, TypeScript, Zustand e Capacitor.
O Android já usa Kotlin no Health Connect. O [plano de migração](dev/migracao-kotlin/README.md)
define a ordem de entrada de Room, domínio Kotlin e Compose, com testes e recuperação por etapa.
O [guia Android](android-apk.md) explica como preparar e conferir o pacote.

O app roda inteiro no aparelho: não há servidor nem coleta automática de dados. O Android é a versão
principal; a versão web sai do mesmo código e recebe o que vier de graça.

## Arquitetura histórica da versão 2.x

O projeto é uma aplicação web local, empacotada no Android com Capacitor. Não há servidor nem coleta automática de dados: o estado do usuário fica no armazenamento local do navegador/WebView e é transferido entre instalações por backup JSON.

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `app/` | O app: React 19, TypeScript, Tailwind 4 e Zustand, com dependências e lockfile próprios |
| `android/` | O projeto Android (Capacitor) e as partes nativas, em Kotlin e Java |
| `android/core/domain/` | Regras e contratos em Kotlin puro, sem Android nem Capacitor (KT10) |
| `android/core/data/` | O banco Room, com o esquema de cada versão em `schemas/` (KT11), e a cópia de ensaio (KT12). Não é a base do app ainda |
| `scripts/` | Lançamento (`release.mjs`), conferência de versão, a cópia do app para o Android e a conferência do APK pronto (`check-apk.mjs`) |
| `tests/release-readiness.mjs` | Contratos do lançamento: projeto Android, notificações e versões |
| `tests/check-apk.test.mjs` | Testes da conferência do APK |
| `site/convite/` | A página de divulgação, publicada junto com a versão web |
| `docs/` | Esta documentação; `docs/dev/` tem o modelo de dados e as regras de treino |

Dentro de `app/src`:

- `domain/`: as regras (progressão, estatísticas, backup, sincronização), puras e tipadas, sem React
  nem DOM. É a parte com mais testes.
- `data/`: conteúdo fixo, como a biblioteca de exercícios, os modelos de plano e as novidades.
- `storage/`: gravação no IndexedDB. `records.ts` e `room-repository.ts` são o caminho para o Room, ainda sem uso no app; `rehearsal.ts` ensaia a cópia no APK de teste.
- `store/`: o estado do app, com Zustand. As ações passam por `run`, que aplica uma regra e grava.
- `platform/`: o que depende do aparelho (arquivos, notificações, relógio, atualização). É a única
  camada que conversa com os plugins nativos. `native-core.ts` pergunta ao Android onde está a base
  antes de abrir os dados.
- `features/`: as telas, uma pasta por assunto. `ui/`: componentes usados em várias telas.

## Comandos

```powershell
npm --prefix app ci
npm --prefix app run dev        # http://localhost:5173
npm run verify                  # contratos do lançamento, tipos, build e testes de unidade
npm --prefix app run lint
npm --prefix app run test:e2e   # testes de tela sobre o build de produção
```

Os testes do Android rodam no computador, sem celular, dentro de `android/`:

```powershell
.\gradlew.bat :core:domain:test :core:data:testDebugUnitTest :app:testDebugUnitTest
```

Para o Android, ver [android-apk.md](android-apk.md). O CI (`.github/workflows/ci.yml`) roda tudo
isso a cada envio e compila o APK com o app de verdade dentro.

## Dados

- Tudo fica num documento só (`AppData`, em `domain/model.ts`), gravado no IndexedDB. As fotos de
  progresso ficam à parte, no mesmo banco. O formato está em
  [dev/modelo-de-dados.md](dev/modelo-de-dados.md).
- Se uma gravação falha, o app tenta de novo e avisa. Se os dados não abrem, aparece uma tela de
  recuperação em vez de um app vazio.
- Cada registro leva o carimbo da última mudança (`domain/sync.ts`), usado para juntar um backup aos
  dados atuais.
- Saídas possíveis dos dados: o backup manual, o backup automático em Downloads (só com
  senha; sem ela, a cópia fica dentro do app), a planilha CSV, os treinos gravados no Health Connect e a cópia do Android na conta
  Google. Esta última só acontece com o sim da pessoa (`SystemBackupAgent`).
- A única chamada de rede do app é a busca por atualização, e só no APK.

## O app 2.x

A versão 3 substituiu a 2.x em 04/10/2026. O código antigo saiu da raiz em 21/12/2026 e está na marca
`app-antigo-2.x` do Git (`git show app-antigo-2.x:index.html`).

O que continua valendo: a primeira abertura converte os dados da 2.x (`domain/legacy/`) e os backups
dela ainda podem ser restaurados. Os dois arquivos em `domain/legacy/app-antigo/` existem só para os
testes provarem isso.

## Nuvem

Não há conta nem sincronização. O código que chegou a ser preparado (Firebase, nunca ligado) saiu em
21/12/2026 e está na marca `nuvem-firebase` do Git. A junção de duas cópias (`domain/sync.ts`) ficou,
porque restaurar um backup também a usa.

## Regras para mudanças

1. Regra nova vai em `domain/`, com teste.
2. Mudou o que é gravado? Preserve a leitura dos backups já feitos e acrescente um teste.
3. Nada externo em tempo de execução: fontes, imagens e bibliotecas vão dentro do app.
4. Nunca inclua chaves, keystores ou `keystore.properties` no Git.
5. Partes nativas novas em Kotlin; as que estão em Java mudam quando forem mexidas.
6. O openGym é AGPL-3.0: serve de referência de ideias, nunca de código copiado.
7. Antes de lançar, siga o [roteiro no aparelho](testes-em-aparelho.md).
