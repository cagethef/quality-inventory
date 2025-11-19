function handleSlashDevolver_(params) {
  const triggerId = params.trigger_id;

  const view = {
    type: 'modal',
    callback_id: 'devolucao_form',
    title: { type: 'plain_text', text: 'Devolução de Item' },
    submit: { type: 'plain_text', text: 'Devolver' },
    close: { type: 'plain_text', text: 'Cancelar' },
    blocks: [
      {
        type: 'input',
        block_id: 'item_devolver',
        label: { type: 'plain_text', text: 'Buscar item para devolver' },
        element: {
          type: 'external_select',
          action_id: 'item_devolver_select',
          placeholder: { type: 'plain_text', text: 'Digite ID ou nome...' },
          min_query_length: 2,
        },
      },
      {
        type: 'input',
        block_id: 'obs_devolucao',
        optional: true,
        label: { type: 'plain_text', text: 'Observação (opcional)' },
        element: {
          type: 'plain_text_input',
          action_id: 'obs_devolucao_input',
          multiline: true,
          placeholder: { type: 'plain_text', text: 'Ex: Estado do item, motivo, etc.' },
        },
      },
    ],
  };

  slackOpenModal(triggerId, view);
}

function handleDevolucaoSubmit_(payload) {
  const values = payload.view.state.values;
  const userId = payload.user.id;

  const itemSelected = values['item_devolver']['item_devolver_select'].selected_option;
  const itemInfo = JSON.parse(itemSelected.value);
  const obs = values['obs_devolucao']['obs_devolucao_input'].value || '';

  const sheet = getAreaSheet_(itemInfo.area);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = sheet.getRange(itemInfo.linha, 1, 1, sheet.getLastColumn()).getValues()[0];

  const idxNome = header.indexOf('Nome do Recurso');
  const idxLocal = header.indexOf('Localização de armazenamento atual');
  const idxDesc = header.indexOf('Descrição');

  const observacaoDevolucao = obs ? 'Devolvido: ' + obs : 'Devolvido.';
  marcarDevolucaoItem_(itemInfo.area, itemInfo.linha, observacaoDevolucao);

  const textoLog = CONFIG.formatarMensagemDevolucao({
    idRecurso: itemInfo.idRecurso,
    nome: row[idxNome] || '—',
    localizacao: row[idxLocal] || '—',
    descricao: row[idxDesc] || '—',
    userId: userId,
    observacao: obs,
  });
  slackLogRetirada(itemInfo.area, textoLog);

  return ContentService
    .createTextOutput(JSON.stringify({ response_action: 'clear' }))
    .setMimeType(ContentService.MimeType.JSON);
}
