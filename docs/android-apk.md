# Gerar o APK Android

O projeto usa [Capacitor](https://capacitorjs.com/docs), que põe o app compilado de `app/dist`
dentro de um aplicativo Android. Os dados de treino ficam no aparelho; não há servidor nem conta
obrigatória.

## Pré-requisitos

- Node.js 22 ou superior.
- Android Studio instalado com Android SDK e Platform Tools. O Android Studio instala o JDK
  necessário. O Capacitor 8 suporta Android 7 (API 24) ou mais recente.

## Primeira preparação

Na raiz do projeto, execute:

```powershell
npm ci
npm --prefix app ci
```

## Desenvolvimento e APK de teste

```powershell
npm run open:android
```

O comando compila o app, copia para `www/`, sincroniza com o projeto Android e abre o Android
Studio. Lá, selecione um celular ou emulador e use **Run**. Pela linha de comando, com a chave de
assinatura configurada:

```powershell
npm run build:apk
```

O arquivo sai em `android/app/build/outputs/apk/release/`, com o nome
`treino-personalizado-vX.Y.Z.apk`.

Para testar no celular sem mexer no app oficial, rode o workflow **APK de teste** no GitHub: ele gera
um APK com outro identificador, que instala ao lado do oficial, com dados separados.

## Lançar uma versão

Escreva as novidades no `CHANGELOG.md` e em `app/src/data/release-notes.ts`. O script sobe a versão
nos outros arquivos, roda os testes e publica:

```powershell
node scripts/release.mjs X.Y.Z --commit --title "resumo curto"
```

```powershell
node scripts/release.mjs X.Y.Z --publish
```

Para só conferir se a versão está igual em todos os lugares: `node scripts/release.mjs --check`.
O `versionCode` do Android sai da versão (3.43.0 vira 34300) e nunca pode diminuir.

## Ícone Android

O ativo-fonte está em `assets/icon-only.png`. Depois de trocá-lo, atualize os tamanhos nativos em
`android/app/src/main/res/` (no Android Studio, **New › Image Asset**) antes do build.

## Chave de assinatura

A chave de release fica em `android/keystore/` e a configuração local em
`android/keystore.properties`; ambos são ignorados pelo Git de propósito. Faça uma cópia
criptografada dos dois em um gerenciador de senhas ou cofre seguro. Para atualizar qualquer APK
já instalado, use sempre a mesma chave e o mesmo `applicationId`.

Se for publicar na Play Store, ative **Play App Signing** e guarde esta chave como a chave de
upload. Para distribuição direta por APK, ela também é a chave que garante que uma versão nova é
reconhecida como atualização da anterior.

## Antes de publicar

- Teste em um celular físico: abertura sem internet, cronômetro, vibração, backup e restauração.
- Gere e configure uma chave de assinatura para uma versão `release`; o APK de debug não deve ser
  publicado.
- Para a Play Store, gere preferencialmente um Android App Bundle (`.aab`) assinado.
- Após configurar a assinatura de release no Android Studio, use `npm run build:aab`. O resultado
  fica em `android/app/build/outputs/bundle/release/`.
- A cada alteração web, rode `npm run sync:android` antes de abrir/compilar o Android.

## Atualização dentro do app

O APK verifica, no máximo uma vez por dia e também pelo botão "Procurar atualização" em Perfil › Sobre,
a release mais recente de `carlosmozart/Treino-Personalizado` na API pública do GitHub. Se a tag
(`vX.Y.Z`) for maior que a versão instalada, o app oferece a atualização:

1. `AppUpdatePlugin` (Java) baixa o `.apk` só de `github.com/carlosmozart/Treino-Personalizado/releases/download/`.
2. O SHA-256 é obrigatório: vem do campo `digest` do asset ou da linha `SHA-256: <hex>` nas notas
   da release. Sem hash ou com hash diferente, nada é instalado.
3. O instalador do Android é aberto; na primeira vez ele pede a permissão "instalar apps desconhecidos".
   O Android também recusa um APK assinado com outra chave, então os dados do app são preservados.

Esta é a única chamada de rede do app, e só existe no APK (a versão web não consulta nada).

O workflow **Android release APK**, disparado pelo script de lançamento, cria a tag `vX.Y.Z`, anexa o
`.apk` e o `.apk.sha256` e usa a seção da versão do CHANGELOG como notas, com a linha `SHA-256:` no
fim. Se a release já existir, o workflow falha em vez de sobrescrever. Releases marcadas como
*pre-release* ou rascunho são ignoradas pelo app.
