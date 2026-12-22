# Gerar o APK Android

## Versão 3.x e migração gradual

**Na 3.43.0, os atalhos de build da raiz ainda copiam o app 2.x.** Até concluir
[KT02](dev/migracao-kotlin/android.md#kt02--um-build-da-versão-certa), usar estes fluxos em GitHub Actions.

- Para instalar em paralelo, o workflow [APK de teste do app novo](../.github/workflows/android-app-novo-apk.yml)
  gera um artefato com sufixo `.novo` e dados separados. Não valida atualização sobre a instalação principal.
- Para o mesmo pacote, escolher **app = novo** em [Android release APK](../.github/workflows/android-release-apk.yml).
  A opção padrão `atual` seleciona o legado. Em um ensaio, desmarcar **Publicar como Release**.
  A publicação efetiva continua usando o GitHub e o atualizador do APK.
- Preservar `com.treinopersonalizado.app`, assinatura compatível e um código de versão crescente.
  O projeto `android/` já existe. A [transição para a Play Store](dev/migracao-kotlin/android.md#kt21--passagem-do-github-para-a-play-store)
  tem critérios próprios e ocorre apenas quando esse canal for adotado.

O projeto usa [Capacitor](https://capacitorjs.com/docs), que põe o app compilado de `app/dist`
dentro de um aplicativo Android. Os dados de treino ficam no aparelho; não há servidor nem conta
obrigatória.

## Referência histórica da versão 2.x

Os procedimentos a seguir, até a seção de atualização pelo GitHub, descrevem o empacotamento antigo.
Não os executar para gerar a versão 3.x.

O projeto usa [Capacitor](https://capacitorjs.com/docs), que empacota os mesmos arquivos HTML,
CSS e JavaScript do PWA dentro de um aplicativo Android. Os dados de treino continuam locais no
aparelho; não há servidor nem conta obrigatória.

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

Na 3.43.0, o APK consulta a última release do GitHub ao abrir e ao voltar para a tela,
com [intervalo automático de dois minutos](../app/src/domain/app-update.ts). Também é possível
usar **Perfil → Sobre → Procurar atualização**. Quando a versão publicada é mais recente
que `__APP_VERSION__`, o aplicativo oferece a atualização.

1. `AppUpdatePlugin` (Java) baixa o APK da release do repositório. Se o link falhar, o app pode tentar o mesmo arquivo pela API do GitHub.
2. O SHA-256 é obrigatório: vem do campo `digest` do asset ou da linha `SHA-256: <hex>` nas notas
   da release. Sem hash ou com hash diferente, nada é instalado.
3. O instalador do Android é aberto; na primeira vez ele pede a permissão "instalar apps desconhecidos".
   O Android também recusa um APK assinado com outra chave, então os dados do app são preservados.

A versão web não consulta o GitHub em busca de atualizações do APK.

Para publicar uma atualização da 3.x, suba a versão (e a entrada do CHANGELOG) e rode o workflow
**Android release APK** com **app = novo** e "Publicar como Release" marcado. Ele cria a tag `vX.Y.Z`, anexa o
`.apk` e o `.apk.sha256` e usa a seção da versão do CHANGELOG como notas, com a linha `SHA-256:`
no fim. Se a release já existir, o workflow falha em vez de sobrescrever. Releases marcadas como
*pre-release* ou rascunho são ignoradas pelo app.
