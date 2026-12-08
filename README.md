# UniPath

Aplicação local de planejamento acadêmico, com React/Vite, Express, Sequelize e PostgreSQL. A matriz de Ciência da Computação e as contas iniciais são fictícias.

## Executar

No terminal da pasta deste projeto, com Node.js 24 e npm:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Abra **http://127.0.0.1:3000**. Na máquina em que o projeto já foi preparado, basta executar `npm.cmd start` quando o servidor estiver parado. Encerre com Ctrl+C. Para desenvolver a interface, mantenha o backend em execução e rode `npm.cmd run dev` em outro terminal. O Vite encaminha as chamadas de /api ao Express.

O pacote embedded-postgres inicia um servidor PostgreSQL real na porta local 55432. O Sequelize usa o driver pg para acessá-lo. Tabelas, vínculos e dados de demonstração são criados na primeira execução. O banco e os segredos locais ficam em .local/. Use a mesma pasta para conservar os registros entre execuções. Se usar uma instância PostgreSQL já instalada, defina DATABASE_URL apontando para um banco local exclusivo do projeto antes de iniciar. PORT e PG_LOCAL_PORT permitem alterar as portas. As sessões do Express ficam na memória e um reinício exige novo login.

## Contas de demonstração

| Perfil | E-mail |
|---|---|
| Estudante com histórico e plano | ana@unipath.local |
| Segundo estudante | pedro@unipath.local |
| Administradora | admin@unipath.local |

Senha inicial das três contas: **UniPath2026!**. Os botões da tela de login preenchem os campos da Ana ou da administradora.

## Demonstração em sala

1. Entre como Ana. Em **Minha graduação**, consulte as duas aprovações e o pré-requisito de Estruturas de Dados. **Registrar resultado** altera o histórico real. Use **Ver histórico** para editar ou excluir um resultado.
2. Em **Planejamento**, selecione 2026/2. Programação I já está no plano. Tente incluir Arquitetura de Computadores e observe o conflito. Tente incluir uma disciplina bloqueada e confira o motivo indicado.
3. Em **Simulador**, mantenha duas disciplinas por semestre. Compare a previsão inicial com a obtida após simular reprovação em Programação I em 2026/2. Estruturas de Dados tem oferta apenas no primeiro semestre de cada ano da demonstração. Volte ao histórico para mostrar que a simulação é independente.
4. Entre como Pedro para mostrar o isolamento. Entre como administradora, crie uma disciplina temporária, consulte, edite e exclua. Uma disciplina com histórico ou oferta vinculada tem sua exclusão protegida pelo PostgreSQL.
5. Para explicar a persistência, mostre um registro salvo, reinicie o servidor, entre novamente e consulte-o. Reserve parte dos 20–25 minutos para apresentar o fluxo de código e deixe os 5 minutos adicionais para perguntas.

## Percurso pelo código

- src/main.jsx coordena a sessão e a navegação. Login, Dashboard, Planner, Admin e Catalog ficam em componentes próprios dentro de src/. src/shared.jsx reúne os formulários, formatação e o cliente HTTP. Os campos usam estado do React e as alterações passam pela API.
- server/index.js recebe JSON, identifica a conta pela sessão, filtra os dados por titularidade e valida as alterações dentro de transações.
- server/db.js define as tabelas do domínio com chaves estrangeiras e carrega a matriz inicial. Uma disciplina pertence a uma matriz, uma oferta pertence a uma disciplina e um item de planejamento liga um estudante a uma oferta. Cada oferta representa uma turma e reúne seus encontros semanais. Qualquer sobreposição entre as turmas impede a inclusão no plano.
- domain/academic.js calcula a projeção por semestre. Prioriza o plano salvo e depois a ordem de cadastro. Considera aprovações anteriores, ofertas, limite de disciplinas e sobreposições. A projeção é uma estimativa com as ofertas cadastradas. Resultados simulados vivem apenas na tela do simulador.
- domain/graduation.js reutiliza as regras acadêmicas para estimar os semestres futuros quando faltam ofertas publicadas. server/validation.js verifica a consistência dos registros e dos planos antes de confirmar a transação.
- A interface representa o semestre como ano/etapa. Internamente, ano × 2 + etapa − 1 permite avançar de 2026/2 para 2027/1 somando 1. Horários são minutos desde a meia-noite e dias vão de 1 (segunda) a 7 (domingo).
- Execute `npm.cmd test` para verificar regras de simulação e horários.


## Revisão do plano e publicação dos horários

O plano preserva as escolhas do estudante e recalcula os avisos quando seu histórico ou os requisitos mudam. A elegibilidade para matrícula considera aprovações anteriores ao semestre selecionado. Um registro “Em curso” pode ter aprovação ou reprovação simulada sem mudar o histórico.
Em Administração → Publicação dos horários, o administrador informa se o quadro de um curso em um semestre é parcial ou completo. Sem declaração explícita, um semestre com ofertas é parcial e um semestre sem ofertas aparece como sem dados. A estimativa de formatura identifica individualmente as disciplinas projetadas e as turmas cadastradas. Apenas estas últimas podem ser adicionadas ao plano.

## Currículos da UFU em Monte Carmelo

Em **Matrizes da UFU**, o administrador consulta as edições pesquisadas dos cinco cursos. Em **Minha matriz**, cada estudante consulta os componentes de sua própria graduação por período, disciplina ou código. Cada componente mostra os pré-requisitos diretos, as disciplinas que dependem dele e as condições adicionais identificadas. A consulta usa o catálogo documental em data/ufu.json, com um link para a fonte de cada edição. A compilação usa a grade do ICIAG para os períodos de Engenharia Florestal e identifica divergências com as fichas na tela.

Na primeira inicialização após a atualização, server/catalog.js importa cada edição uma vez, em transação, para as tabelas de cursos, matrizes, disciplinas e pré-requisitos. Na tela de login, **Criar conta de estudante** permite escolher o curso e o semestre de ingresso. O servidor seleciona a edição vigente para o ingresso e abre a sessão do estudante. A administração também pode criar contas. Em Administração → Matrizes, defina o início de vigência para disponibilizar uma edição nos novos cadastros do curso. Um fim de vigência é opcional. O vínculo das contas existentes é preservado. Contas com histórico de outra matriz preservam seus vínculos. Ajustes administrativos modificam o cadastro operacional, enquanto o catálogo de consulta conserva a referência publicada. Componentes administrativos sem carga horária e vagas genéricas de optativas ficam apenas na referência documental. Para SI, a instalação importa as 45 ofertas do quadro da FACOM de 2026/2 uma vez. O TCC I aparece como FACOM31703 na oferta e FACOM33701 na matriz. O administrador pode cadastrar ofertas verificadas para liberar o planejamento por semestre.
