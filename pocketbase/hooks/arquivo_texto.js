//
// pocketbase/hooks/arquivo_texto.js — leitura de arquivos Word na tela do editor.
//
// GET /backend/v1/texto/{colecao}/{id}?campo=<campo>
//   Devolve o TEXTO do arquivo (convertido no servidor com $documents.toMarkdown, o
//   mesmo recurso que o Raio-X já usa) para a janela "Ver" da área do editor.
//   - exige login e papel editor ou admin (não abre para autores nem visitantes);
//   - só aceita as coleções/campos da lista abaixo (nada além de arquivos da obra);
//   - NÃO grava o texto em lugar nenhum e NÃO registra conteúdo em log;
//   - corta em 400 mil caracteres (resposta traz "truncado": true).
//
// IMPORTANTE (Skip Cloud): toda função auxiliar fica DENTRO do callback.
//
routerAdd(
  'GET',
  '/backend/v1/texto/{colecao}/{id}',
  function (e) {
    var PERMITIDOS = { arquivos: ['arquivo'], entregas: ['arquivo', 'anexo_autor'] }
    var LIMITE = 400000

    function erro(status, codigo, mensagem) {
      return e.json(status, { erro: { codigo: codigo, mensagem: mensagem, status: status } })
    }

    var role = ''
    try {
      role = e.auth ? e.auth.getString('role') || '' : ''
    } catch (_) {}
    if (role !== 'editor' && role !== 'admin') {
      return erro(403, 'acesso_negado', 'Você não tem permissão para ler este arquivo.')
    }

    var colecao = e.request.pathValue('colecao')
    var id = e.request.pathValue('id')
    var campo = ''
    try {
      campo = e.request.url.query().get('campo') || 'arquivo'
    } catch (_) {
      campo = 'arquivo'
    }
    var campos = PERMITIDOS[colecao]
    if (!campos || campos.indexOf(campo) === -1) {
      return erro(400, 'pedido_invalido', 'Arquivo não permitido para leitura.')
    }

    var registro = null
    try {
      registro = e.app.findRecordById(colecao, id)
    } catch (_) {
      return erro(404, 'nao_encontrado', 'Arquivo não encontrado.')
    }
    if (!registro.getString(campo)) {
      return erro(404, 'nao_encontrado', 'Este registro não tem arquivo.')
    }

    try {
      var conv = $documents.toMarkdown({ record: registro, field: campo })
      var texto = String(conv && conv.markdown ? conv.markdown : '')
      var truncado = texto.length > LIMITE
      return e.json(200, { texto: truncado ? texto.slice(0, LIMITE) : texto, truncado: truncado })
    } catch (err) {
      console.log(
        'APO_TEXTO falha colecao=' +
          colecao +
          ' motivo=' +
          String(err && err.message ? err.message : err).slice(0, 200),
      )
      return erro(500, 'conversao_falhou', 'Não foi possível ler este formato. Baixe o arquivo.')
    }
  },
  $apis.requireAuth(),
)
