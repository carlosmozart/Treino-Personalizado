# Contrato dos arquivos

Os mesmos pedidos respondidos pelo TypeScript e pelo Kotlin: arquivo de plano, plano, textos e revisão da IA, Strong e Hevy, planilha, backup, busca, treino digitado, relógio, sono e protocolo. Todos os dados são inventados.

| Arquivo | O que traz |
|---|---|
| `casos.json` | Pedido (`ask`) e resposta (`expected`); `timeZone` quando não é São Paulo |
| `estragados.json` | `bases` são um backup e um plano com todos os campos; cada caso muda um lugar (`edit.at`) para `edit.to`, ou apaga o campo |
| `antigos.json` | O backup do app 2.x (`bases.antigo` em `estragados.json`) com uma mudança por caso; `expected` traz só os valores que ficaram diferentes da resposta do arquivo bom, ou só o relatório quando um assunto inteiro foi recusado |
| `com-senha.json` | Um arquivo protegido, com sal e iv fixos só para o teste |

As respostas vêm do TypeScript, e o Android as repete em `ExchangeTest.kt`. Para mudar uma regra, mude nos dois lados, refaça os casos e confira a diferença antes do commit:

```
cd app
npx vitest run domain/exchange domain/engine-compare -u
```

Os pedidos estão em `testing-exchange.ts` e `testing-tools.ts`, em `app/src/domain`. O comportamento esperado de cada regra é conferido à mão nos testes de `app/src/domain` (`plan-share`, `ai-plan`, `import-apps`, `backup-validate` e `sync`).
