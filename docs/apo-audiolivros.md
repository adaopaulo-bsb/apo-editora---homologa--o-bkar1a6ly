# APO Audiolivros — integração editorial (revisão 2 — homologação isolada)

## Escopo e segurança

- Área pública: serviço sob consulta, sem preço ou prazo inventados.
- Editor > obra > APO Audiolivros: prepara um roteiro simulado, com original
  preservado (o texto digitado), direção por bloco, contexto vizinho e reserva
  conservadora. Salvar um roteiro usa **zero créditos**; não há síntese no portal.
- O editor pode importar um MP3 já produzido e revisado (até 25 MB), inclusive
  a crônica piloto original, sem precisar gerar novamente. A ação explícita
  "Enviar versão ao autor" torna essa versão visível apenas à equipe editorial
  e ao autor daquela obra. Não disponibiliza o áudio na página pública.
- Autor > Minha área > obra: escuta protegida, download, aprovação ou pedido de
  ajustes por versão. Cada resposta é única. Nova versão = novo registro.
- Roteiros internos nunca são listados para autores. A voz e a chave ficam
  no laboratório local, não em variáveis VITE\_, no código, no JSON exportado
  ou no GitHub. Não copiar arquivos privados para o repositório.
- O orçamento acumulado de 7.000 créditos continua sendo controlado pela
  SQLite do lab. A reserva no portal é por lote, a 1 por caractere de texto
  e contexto; não representa uma cobrança. O laboratório valida fator,
  saldo e teto antes de autorizar. Não alterar o banco ou o .env.
- Não é um serviço automático em servidor: o navegador não acessa localhost
  de um visitante. O laboratório é o motor local, e a ponte é Python.
- Backup do PocketBase antes de aplicar qualquer migração. A migração
  0035 cria somente duas coleções; não modifica registros ou campos das
  coleções existentes. Rollback destrutivo bloqueado; se necessário,
  reverter a interface e preservar as coleções. Não reexecutar migrações antigas
  em uma instância que já as tenha aplicado.
- O portal existente tem arquivo .env versionado; não foi lido ou alterado.
  Conferir localmente que não há segredos nele e usar o gerenciador de variáveis
  do ambiente para credenciais, nunca o GitHub.

## Fluxo GitHub → Skip (não publicar até aprovação)

1. Revisar a nova PR em branch isolada, mantendo a main e a versão publicada.
   A PR 57 anterior fica como referência, não mesclar ambas.
2. **Preview do Skip não é isolamento comprovado**: o relato da tentativa
   anterior mostrou a mesma instância PocketBase de produção. Não testar
   criação, upload ou migração nesse Preview. Não sincronizar enquanto a
   revisão não estiver aprovada.
3. A migração 0035 permanece intacta; a 0036 é aditiva e reforça verificação
   de e-mail de editores e chave de envio única por obra. Não executar
   history-sync, down ou excluir coleções em produção. Em instalação que
   já aplicou 0035, somente a 0036 deve ser aplicada; verificar o histórico
   e o schema real com backup antes de qualquer publicação.
4. A CI usa uma instância PocketBase própria, portas loopback, banco temporário,
   usuários fictícios e MP3 de silêncio para testar permissões. A versão
   0.26.6 é referência de API, não confirmação da versão instalada no Skip.
   A fixture NÃO é migração de produção. Não importar tests/fixtures ao Skip.
5. O novo aviso interno é emitido após persistir a entrega. O e-mail genérico
   só é permitido se APO_AUDIO_EMAIL_ENABLED=true e SMTP_HOST estiver
   configurado. Não configurar essas variáveis para homologação. Não contém
   título de obra, manuscrito, comentário ou áudio. O e-mail permanece
   desativado por padrão até configuração autorizada.
6. Verificar resultados de CI, build, permissões e a versão real do servidor
   antes de aprovar. Testes de fixture não equivalem ao schema completo do Skip.
   Após autorização explícita: backup verificável do PocketBase e de arquivos,
   revisar o diff final, mesclar, sincronizar e publicar manualmente no Skip.
   Não há deploy automático nesta PR.
7. A chave de envio impede repetir a mesma tentativa de upload no formulário.
   Não impede publicar intencionalmente uma versão nova do mesmo arquivo.
   Em erros incertos, confira o histórico antes de selecionar o arquivo de novo.

## Windows — ponte para o laboratório existente

1. Salvar os três arquivos da pasta tools/ juntos em uma nova pasta local,
   por exemplo C:\APO-Audiolivros-Lab\ponte. Não mover nem apagar o laboratório.
2. Iniciar o Laboratório 1.2.1 pelo INICIAR.bat habitual; manter a janela
   preta aberta. A ponte usa exclusivamente 127.0.0.1:8765 (sem proxy e
   sem redirecionamento) e não lê o .env.
3. Na ficha de obra, baixar o JSON de um roteiro. Use dois cliques em
   SIMULAR_ROTEIRO.bat e selecione o JSON. A ponte valida o original, parâmetros
   e reserva, executa o lote no modo simulado e registra o histórico local.
   Nenhum MP3 é produzido. Em caso de erro, confira a janela e histórico.
4. O modo real está disponível separadamente em PRODUZIR_ROTEIRO.bat,
   **não utilizar na homologação simulada**. Exige autorização de produção,
   conferência de histórico e saldo, exibe a voz validada pelo laboratório
   e pede AUTORIZO em maiúsculas. Bloqueia repetição do mesmo roteiro, lote
   ativo/incerto, alteração de custo ou discrepância de conteúdo. O laboratório
   também aplica seu teto. Não repete POST após falha. Um erro pode significar
   crédito consumido: conferir a ElevenLabs antes de qualquer nova tentativa.
5. A produção real salva blocos MP3 e rastreabilidade em uma pasta nova ao
   lado do JSON. Montagem e escuta crítica permanecem sob controle da equipe.
   Voltar à ficha da obra e enviar somente a versão montada e aprovada.
   **A crônica piloto já existente pode pular os passos 3 e 4.**
6. O JSON, MP3, rastreio, SQLite e .env ficam em local privado, fora do GitHub.
   O autor só recebe a versão selecionada no portal. Arquivos de obras longas
   devem ser divididos em capítulos para o limite de 25 MB por entrega.
   Os roteiros do portal são lotes de até 7.000 caracteres simples e 7.000
   créditos de reserva contextual, cada bloco até 3.000 caracteres. Colchetes
   literais no original exigem revisão manual antes de incluir tags.

## Testes

- node --test tests/apo_audio.test.cjs (modelo de migração, hooks simulados,
  controles e cálculo de reserva).
- python -m unittest discover -s tests -p test_ponte.py
- Para testar a ponte com o laboratório ORIGINAL em cópia isolada, definir
  APO_TEST_LAB com o caminho até lab.py da v1.2.1. O teste substitui a
  comunicação ElevenLabs por uma função proibitiva, usa uma SQLite
  temporária, roda o HTTP loopback, verifica 0 créditos e recusa repetição.
- Os testes mockados não substituem ensaio com PocketBase real e build Vite.
  A compatibilidade documental das APIs PocketBase e parâmetros TTS foi conferida
  na documentação oficial; seed não garante repetição determinística.
  Ver: https://pocketbase.io/docs/js-migrations/ ,
  https://pocketbase.io/docs/files-handling/ ,
  https://pocketbase.io/docs/js-routing/ ,
  https://elevenlabs.io/docs/api-reference/text-to-speech/convert .

- Para executar o ensaio PocketBase real isolado, instalar o binário oficial
  PocketBase 0.26.6, definir APO_POCKETBASE_BIN para o caminho absoluto
  do binário e rodar python tests/pocketbase_isolado.py. Sem secret, conta real
  ou rede ElevenLabs. A CI também tenta o build completo com pnpm.
- Não instalar dependências nem executar testes a partir de uma pasta com dados
  de produção. O script cria os diretórios em pasta temporária e copia apenas
  os hooks e migrações relevantes.

## Particularidades exclusivas da homologação Skip

- Repositório adaopaulo-bsb/apo-editora---homologa--o-bkar1a6ly, ambiente próprio. Não mesclar este commit em produção: nele o e-mail e a IA editorial externa foram desabilitados deliberadamente.
- .env, .skip.config.json e package.json da cópia são preservados. Duas migrações históricas 0035 de mesmo conteúdo passam a ignorar coleções já existentes; 0036 reconcilia índices e chave de envio, sem excluir registros. O teste PocketBase aplica primeiro as duas migrações históricas, depois a 0036.
- A integração usa apenas dados fictícios; não gerar voz nem utilizar o BAT real. Não cadastrar usuários reais, não enviar e-mails de verificação, não publicar. A PR 58 de produção permanece separada.

## Correção de compatibilidade do Skip (homologação)

- Em 15/12/2026, o POST de criação de roteiro retornou HTTP 400 com `Invalid module.`. A dependência do carregador de módulos foi removida: o planejador puro agora está inteiramente dentro da callback de criação, e o módulo auxiliar não é mais necessário nem implantado.
- Nenhuma alteração de migração, banco, fluxo financeiro, configuração ou interface. A lógica de planejamento permanece a mesma. Os testes executam a callback sem `require` ou `__hooks` e o ensaio PocketBase usa apenas o hook, incluindo criação de três blocos com tags e contexto, preservação do original e reserva.
- Após CI verde, sincronizar somente o projeto independente, sem publicação. Validar uma única criação fictícia e confirmar o registro em `apo_audio_roteiros`. CI verde não prova que o runtime hospedado carregou a versão atualizada.
