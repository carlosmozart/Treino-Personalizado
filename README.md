# Treino Personalizado

App de treino de academia, em português, para registrar séries e cargas e ver a evolução. Funciona
offline, não tem anúncios nem cadastro, e os dados ficam no seu aparelho.

<p align="center">
  <img src="docs/screenshots/inicio.png" alt="Tela de Início: treino de hoje, semana e sequência" width="220">
  <img src="docs/screenshots/treino.png" alt="Treino em andamento com a carga sugerida e o porquê" width="220">
  <img src="docs/screenshots/plano-rotacao.png" alt="Plano em rotação A/B/C" width="220">
</p>

## O que o app faz

- **Plano de treino** por dia da semana ou em **rotação A/B/C**: na rotação, o próximo treino é o
  seguinte ao último feito, em qualquer dia. Modelos prontos (corpo inteiro, em casa, ABC,
  superior/inferior, Push/Pull/Legs, força 5×5), "Montar meu plano" em cinco perguntas ou com
  ajuda de uma IA. Compartilhe o plano por arquivo, sem levar nenhum dado pessoal.
- **Treino guiado:** séries com carga e repetições, descanso com alarme (inclusive com a tela
  bloqueada no Android), aquecimento, superset, série até a falha, troca que sugere o que combina
  com o treino do dia, ilustração de cada exercício e calculadora de anilhas. Dá para adicionar
  exercícios no meio do treino ou começar um treino livre.
- **Progressão automática de carga:** o treino abre com a carga sugerida pelo histórico e uma
  linha dizendo o porquê ("+2,5 kg: 12 reps nas 3 séries"). Dá para preferir a carga da última vez
  ou a do plano. Nos exercícios com o peso do corpo, quem sobe são as repetições.
- **Evolução:** recordes por 1RM estimado, gráfico por exercício, volume semanal, séries por
  grupo muscular e mapa de calor dos últimos meses.
- **Peso, medidas e saúde:** pesagens com meta, medidas do corpo (cintura, braço, % de gordura…) com
  gráfico, IMC, metabolismo basal, gasto diário e água.
- **Motivação:** sequência de treinos, níveis, XP e conquistas.
- **Seus dados:** backup em arquivo (com senha opcional), backup automático no Android, treino
  passado registrado depois e "Copiar como texto" para mandar o treino no WhatsApp.
- Tema claro e escuro com cor de destaque à escolha, exercícios favoritos e gestos para apagar ou
  copiar séries e exercícios.

<p align="center">
  <img src="docs/screenshots/progresso.png" alt="Progresso: estatísticas, mapa de calor e volume semanal" width="220">
  <img src="docs/screenshots/medidas.png" alt="Medidas do corpo com a variação e o gráfico da cintura" width="220">
  <img src="docs/screenshots/inicio-claro.png" alt="Tela de Início no tema claro" width="220">
</p>

## Como usar

- **Android:** baixe o APK da [última versão](https://github.com/carlosmozart/Treino-Personalizado/releases/latest)
  e instale. O app avisa quando sai uma versão nova e confere o arquivo antes de instalar.
- **Navegador, inclusive no iPhone:** <https://carlosmozart.github.io/Treino-Personalizado/>.
  No iPhone, use Compartilhar → "Adicionar à Tela de Início" para abrir como app. No iPhone o
  alarme do descanso não toca com a tela bloqueada.

Os dados ficam no aparelho; no Android, o app pergunta se você também quer uma cópia na sua conta
Google. Em **Perfil → Dados e backup**, faça um backup de vez em quando e
guarde o arquivo em um lugar seguro, principalmente antes de trocar de celular.

## Novidades

O que mudou em cada versão está no [CHANGELOG.md](CHANGELOG.md). Dentro do app, as novidades
aparecem uma vez depois de cada atualização e ficam em **Perfil → Sobre → Novidades**.

## Desenvolvimento

O plano de evolução para Android está na [fila de migração gradual para Kotlin](docs/dev/migracao-kotlin/README.md).
Ela relaciona os achados da [auditoria 3.43.0](docs/auditoria-3.43.0/README.md) às correções,
aos testes de aceitação e à transição para Room e Compose. O APK continua recebendo atualizações pelo GitHub.

O app fica na pasta [`app/`](app/): React 19, TypeScript, Tailwind 4 e Zustand, com Capacitor para
o Android. A auditoria validou Node.js 24.22.3 e JDK 21. O Node.js 22.11 ficou abaixo dos requisitos de dependências.

```bash
npm --prefix app ci
npm --prefix app run dev       # abre em http://localhost:5173
npm --prefix app run verify    # tipos, build e testes de unidade
```

Testes de navegador (sobre o build de produção) e capturas de tela deste README:

```bash
npm --prefix app run build
npm --prefix app run test:e2e
npm --prefix app run screenshots   # regrava docs/screenshots/ com dados fictícios
```

Documentação:

- [Arquitetura](docs/arquitetura.md) e [guia de interface](docs/guia-interface.md)
- [Modelo de dados](docs/dev/modelo-de-dados.md), [progressão de carga](docs/dev/progressao.md) e
  [rotação A/B/C](docs/dev/rotacao.md)
- [Build do Android](docs/android-apk.md) e [testes no aparelho](docs/testes-em-aparelho.md)
- Plano de trabalho: [TODO.txt](TODO.txt)

O app 2.x, substituído pela versão 3, está na marca `app-antigo-2.x` do Git.

## Créditos

As ilustrações dos exercícios são do [Everkinetic](https://github.com/everkinetic/data), de Greg
Priday, sob a licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br).
Detalhes em [docs/creditos.md](docs/creditos.md) e, no app, em **Perfil → Sobre → Créditos e
licenças**.
