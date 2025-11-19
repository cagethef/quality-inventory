// funções genéricas pra falar com o Slack
/**
 * Chama a API do Slack.
 *
 * @param {string} method Nome do método (ex.: 'views.open', 'chat.postMessage').
 * @param {Object} payload Payload JSON para o método.
 * @returns {Object} Resposta JSON da API do Slack.
 */
function slackApiCall(method, payload) {
  const url = 'https://slack.com/api/' + method;

  const token = CONFIG.SLACK_BOT_TOKEN;
  if (!token) {
    // Se o token não estiver configurado, lançamos erro claro.
    throw new Error('SLACK_BOT_TOKEN não configurado em Script Properties.');
  }

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: {
      Authorization: 'Bearer ' + token,
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });

  const text = response.getContentText();
  let result;

  try {
    result = JSON.parse(text);
  } catch (e) {
    throw new Error('Resposta inválida da API Slack em ' + method + ': ' + text);
  }

  // Se quiser, ainda podemos logar, mas não é obrigatório para você ver o erro.
  // Logger.log('Slack API %s result: %s', method, JSON.stringify(result));

  if (!result.ok) {
    // Lança erro com a mensagem que vem do Slack (ex.: invalid_auth, missing_scope etc.)
    throw new Error('Slack API error in ' + method + ': ' + result.error);
  }

  return result;
}

/**
 * Abre um modal no Slack (views.open).
 *
 * @param {string} triggerId Trigger ID recebido no comando/interação.
 * @param {Object} view Objeto "view" do Block Kit.
 */
function slackOpenModal(triggerId, view) {
  try {
    slackApiCall('views.open', {
      trigger_id: triggerId,
      view: view,
    });
  } catch (err) {
    // Log do erro mas não propaga - evita timeout
    Logger.log('Erro ao abrir modal: ' + err.message);
    throw err; // Re-throw para que o handler possa tratar
  }
}

/**
 * Envia uma mensagem de log para o canal apropriado,
 * usando modo único ou por área.
 *
 * @param {string} area Uma das constantes AREA.PRODUTO / ELETRONICA / MECANICA.
 * @param {string} text Texto em formato Markdown do Slack.
 */
function slackLogRetirada(area, text) {
  let channelId;

  if (CONFIG.LOG_MODE === 'per_area') {
    switch (area) {
      case AREA.PRODUTO:
        channelId = CONFIG.LOG_PRODUTO_CHANNEL;
        break;
      case AREA.ELETRONICA:
        channelId = CONFIG.LOG_ELETRONICA_CHANNEL;
        break;
      case AREA.MECANICA:
        channelId = CONFIG.LOG_MECANICA_CHANNEL;
        break;
      default:
        channelId = CONFIG.LOG_UNICO_CHANNEL;
    }
  } else {
    channelId = CONFIG.LOG_UNICO_CHANNEL;
  }

  if (!channelId) {
    // Se não tiver canal configurado, apenas não envia log.
    return;
  }

  slackApiCall('chat.postMessage', {
    channel: channelId,
    text: text,
  });
}
