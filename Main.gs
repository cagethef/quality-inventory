/**
 * Entrada principal do Apps Script para requisições vindas do Slack.
 */
function doPost(e) {
  const params = e && e.parameter ? e.parameter : {};

  // 1) SLASH COMMANDS (/retirar, /devolver)
  if (params.command) {
    const command = params.command;

    if (command === '/retirar') {
      try {
        handleSlashRetirar_(params);
        return ContentService
          .createTextOutput('Abrindo formulário de retirada...')
          .setMimeType(ContentService.MimeType.TEXT);
      } catch (err) {
        return ContentService
          .createTextOutput('Erro ao abrir formulário de retirada: ' + err.message)
          .setMimeType(ContentService.MimeType.TEXT);
      }
    }

    if (command === '/devolver') {
      try {
        handleSlashDevolver_(params);
        return ContentService
          .createTextOutput('Abrindo formulário de devolução...')
          .setMimeType(ContentService.MimeType.TEXT);
      } catch (err) {
        return ContentService
          .createTextOutput('Erro ao abrir formulário de devolução: ' + err.message)
          .setMimeType(ContentService.MimeType.TEXT);
      }
    }

    return ContentService
      .createTextOutput('Comando não suportado.')
      .setMimeType(ContentService.MimeType.TEXT);
  }

  // 2) INTERAÇÕES (modais)
  if (params.payload) {
    const payload = JSON.parse(params.payload);

    // Interações de ação de bloco (ex: mudar radio button)
    if (payload.type === 'block_actions') {
      try {
        return handleBlockActions_(payload);
      } catch (err) {
        Logger.log('Erro em block_actions: ' + err.message);
        return ContentService
          .createTextOutput(JSON.stringify({}))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // Busca dinâmica (external_select)
    if (payload.type === 'block_suggestion') {
      try {
        Logger.log('Payload block_suggestion recebido: ' + JSON.stringify(payload));
        return handleBlockSuggestion_(payload);
      } catch (err) {
        Logger.log('Erro em block_suggestion: ' + err.message);
        Logger.log('Stack: ' + err.stack);
        return ContentService
          .createTextOutput(JSON.stringify({ options: [] }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    if (payload.type === 'view_submission') {
      const cb = payload.view && payload.view.callback_id
        ? payload.view.callback_id
        : '';

      try {
        if (cb === 'retirada_selecao') {
          return handleRetiradaSelecaoSubmit_(payload);
        }

        if (cb === 'retirada_confirmacao') {
          return handleRetiradaConfirmacaoSubmit_(payload);
        }

        if (cb === 'devolucao_form') {
          return handleDevolucaoSubmit_(payload);
        }

        // Callback desconhecido: apenas fechamos modal
        const response = { response_action: 'clear' };
        return ContentService
          .createTextOutput(JSON.stringify(response))
          .setMimeType(ContentService.MimeType.JSON);
      } catch (err) {
        const response = { response_action: 'clear' };
        return ContentService
          .createTextOutput(JSON.stringify(response))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify({}))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService
    .createTextOutput('OK')
    .setMimeType(ContentService.MimeType.TEXT);
}
