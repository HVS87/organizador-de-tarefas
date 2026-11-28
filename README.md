# Organizador de Tarefas

Organizador de tarefas diárias, semanais e mensais para a casa e a família: calendário, listas "to-do", fichas de tarefa com instruções, presets ativáveis e folhas A4 prontas a imprimir para a prancheta ou para a porta do frigorífico.

Funciona inteiramente no navegador, sem conta nem servidor. Os dados ficam guardados no próprio dispositivo.

## Funcionalidades

**Tarefas**

- Pontuais ou recorrentes: todos os dias, de N em N dias, em dias da semana escolhidos, mensais em dia certo (incluindo o último dia) ou em posição relativa (por exemplo, 1.ª segunda-feira do mês), anuais, com data de fim opcional.
- Três formas de integração: num **dia específico** (com ou sem hora marcada), na **lista da semana** ou na **lista do mês**, para fazer quando for mais conveniente. As listas aceitam intervalos (quinzenal, trimestral, semestral, anual).
- **Subtarefas**, que acompanham a tarefa principal ou têm periodicidade própria. Exemplo: a manutenção da máquina de café junta o esvaziar diário das borras, a limpeza semanal do depósito e a descalcificação de dois em dois meses.
- **Tarefas conexas**, que aparecem sozinhas sempre que a tarefa acontece. Exemplo: nos dias de treino de natação, a tarefa "preparar a mochila" dessa manhã passa a incluir o equipamento de natação. Podem juntar-se a outra tarefa ou ser independentes, no próprio dia, antes ou depois.

**Fichas de tarefa**

Cada tarefa tem uma ficha com categoria, descrição e instruções, materiais necessários, subtarefas, tarefas conexas, vídeos instrucionais, links, documentos anexos (manuais, guias) e notas.

**Calendário e listas**

- Vistas de dia, semana e mês, com grelha horária, tarefas sem hora e faixas para as tarefas da semana e do mês.
- Listas de tarefas do dia, da semana e do mês, com registo de conclusão e progresso.
- Exportação das listas em Markdown, texto simples e CSV, ou cópia direta para a área de transferência.

**Ativar e desativar sem eliminar**

Tarefas, subtarefas e tarefas conexas podem ser desativadas:

- só naquele dia, semana ou mês;
- durante um período, até uma data;
- até serem reativadas manualmente.

**Presets**

- Conjuntos de tarefas que se ativam e desativam de uma só vez; podem estar vários ativos em simultâneo.
- Importação e exportação em ficheiro JSON (incluindo anexos).
- Quatro templates incluídos:
  - **Semana da criança**: mochila, refeições, escola, treinos, banho, deitar.
  - **Limpeza da casa**: rotinas diárias, semanais e mensais, e limpezas profundas trimestrais e semestrais.
  - **Manutenção de eletrodomésticos**: máquinas de lavar roupa, lavar loiça e secar roupa, grelhador a gás, ar condicionado, máquina de café, micro-ondas, forno, frigorífico, congelador, exaustor e aspirador.
  - **Pais recentes: rotinas do bebé**: mamadas ou biberões e fraldas de 3 em 3 horas, banho de 3 em 3 dias, extração de leite, consultas e vacinas, e introdução alimentar (desativada até ser altura de começar).

**Impressão**

- Folhas do dia, da semana e do mês em A4, na vertical ou na horizontal, em formato de checklist ou de calendário.
- Modo a cores (as categorias distinguem-se pela cor) ou a preto e branco (as categorias distinguem-se por símbolos).
- Escolha dos presets a incluir em cada folha, mesmo que estejam desativados no calendário.
- Rotinas diárias agrupadas numa tabela com uma caixa por dia.
- Ficha de tarefa imprimível, com subtarefas, instruções e registo de execução, e **dossier** completo de um preset (capa, índice e uma ficha por tarefa).

## Utilização

A aplicação é um conjunto de ficheiros estáticos. Para a usar localmente:

```bash
npm start
```

e abrir <http://localhost:5173>. É necessário o [Node.js](https://nodejs.org) 20 ou superior, apenas para servir os ficheiros; qualquer outro servidor de ficheiros estáticos serve igualmente.

### Primeiros passos

1. Em **Presets e templates**, adicione um template ou crie um preset vazio.
2. Use **Criar** (ou clique no calendário) para adicionar tarefas.
3. Clique numa tarefa para abrir a ficha: concluir, desativar, editar ou imprimir.
4. Use o botão de impressão para gerar a folha do dia, da semana ou do mês.

### Atalhos de teclado

| Tecla | Ação |
| --- | --- |
| `d` `s` `m` `l` | Vista de dia, semana, mês, lista |
| `t` | Ir para hoje |
| `c` | Criar tarefa |
| `/` | Pesquisar |

### Dados e cópias de segurança

As tarefas ficam no armazenamento local do navegador e os documentos anexos no IndexedDB. Em **Definições** pode exportar uma cópia de segurança completa e importá-la noutro dispositivo.

## Desenvolvimento

Sem passo de compilação: HTML, CSS e módulos JavaScript nativos, sem dependências de execução.

```
index.html
css/            estilos da aplicação e das folhas impressas
js/dates.js     utilitários de datas
js/engine.js    motor de recorrência, desativações e tarefas conexas
js/store.js     estado, persistência, importação e exportação
js/checklist.js listas de tarefas e exportadores
js/templates.js templates de presets
js/ui/          vistas, fichas, editor e impressão
tests/          testes unitários e de navegador
```

### Testes

```bash
npm install
npm test            # tudo
npm run test:unit   # motor, armazenamento, exportadores, templates
npm run test:e2e    # interface, num navegador real
```

Os testes de navegador usam o Microsoft Edge ou o Chrome instalados. Para usar o Chromium do Playwright: `npx playwright-core install chromium` e `E2E_CHANNEL=bundled npm run test:e2e`.

## Licença

[MIT](LICENSE)
