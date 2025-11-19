/**
 * Fluxo de retirada:
 *
 * /retirar
 *   -> Modal 1: seleção de item (com radio button de escopo na mesma tela)
 *   -> Modal 2: confirmação com detalhes do item
 *
 * Observações:
 * - O setor do usuário é lido da aba USUARIOS (coluna SETOR).
 * - Se o usuário não tiver SETOR cadastrado, o escopo padrão será "Todos os setores".
 * - O radio button permite alternar entre "Meu setor" e "Todos os setores" dinamicamente.
 */

/**
 * Handler para o comando /retirar.
 *
 * Abre direto o modal de seleção. OTIMIZADO para responder em <1 segundo.
 *
 * @param {Object} params e.parameter do doPost
 */
function handleSlashRetirar_(params) {
  const triggerId = params.trigger_id;
  
  // OTIMIZAÇÃO: Sempre inicia com "todos" para abrir o modal mais rápido
  // O usuário pode mudar para "Meu setor" no radio button se quiser
  const escopoValue = 'todos';

  // Abre direto o modal (busca dinâmica - sem carregar dados)
  const view = buildRetiradaSelecaoView(escopoValue, '', null, null);
  slackOpenModal(triggerId, view);
}


/**
 * Handler para sugestões de busca (block_suggestion).
 * 
 * Processa buscas dinâmicas no external_select de itens.
 *
 * @param {Object} payload Payload do Slack (block_suggestion)
 */
function handleBlockSuggestion_(payload) {
  try {
    const actionId = payload.action_id;
    const blockId = payload.block_id;
    const value = payload.value || ''; // Termo digitado pelo usuário
    
    Logger.log('Block suggestion - actionId: ' + actionId + ', blockId: ' + blockId + ', value: ' + value);
    
    // Busca de itens para RETIRADA
    if (actionId === 'item_select' && blockId === 'item') {
      const userId = payload.user.id;
      
      // CORREÇÃO: Ler o escopo dos blocos do view, não do state.values
      // Durante block_suggestion, o Slack não envia o estado completo dos outros campos
      let escopoValue = 'todos'; // padrão
      let areaParaBuscar = null;
      
      // Procura o bloco de escopo nos blocos da view
      const viewBlocks = payload.view && payload.view.blocks;
      if (viewBlocks) {
        const escopoBlock = viewBlocks.find(b => b.block_id === 'escopo');
        if (escopoBlock && escopoBlock.element && escopoBlock.element.initial_option) {
          escopoValue = escopoBlock.element.initial_option.value;
        }
      }
      
      // Se não encontrou nos blocos, tenta no state (fallback)
      if (escopoValue === 'todos') {
        const viewValues = payload.view && payload.view.state && payload.view.state.values;
        if (viewValues && viewValues['escopo'] && viewValues['escopo']['escopo_radio']) {
          const selectedOption = viewValues['escopo']['escopo_radio'].selected_option;
          if (selectedOption) {
            escopoValue = selectedOption.value;
          }
        }
      }
      
      Logger.log('Escopo detectado: ' + escopoValue);
      
      // Define área baseado no escopo
      if (escopoValue === 'meu_setor') {
        const usuario = getUsuarioById_(userId);
        if (usuario && usuario.setor) {
          areaParaBuscar = mapSetorToArea_(usuario.setor);
        }
      }
      
      Logger.log('Buscando com escopo: ' + escopoValue + ', area: ' + areaParaBuscar);
      
      // Busca os itens
      const itens = buscarItensDisponiveis_(value, areaParaBuscar, 25);
      
      Logger.log('Itens encontrados: ' + itens.length);
      
      // Monta as opções para o Slack
      const options = itens.map(item => {
        const areaLabel = areaToLabel_(item.area);
        const prefix = escopoValue === 'todos' ? '[' + areaLabel + '] ' : '';
        
        return {
          text: {
            type: 'plain_text',
            text: prefix + item.idRecurso + ' | ' + item.nome,
          },
          value: JSON.stringify({
            area: item.area,
            linha: item.linha,
            idRecurso: item.idRecurso,
          }),
        };
      });
      
      const response = { options: options };
      
      return ContentService
        .createTextOutput(JSON.stringify(response))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    if (actionId === 'item_devolver_select' && blockId === 'item_devolver') {
      const userId = payload.user.id;
      
      Logger.log('Buscando itens em uso pelo usuário: ' + userId);
      
      const itensEmUso = getItensEmUsoPorUsuario_(userId);
      const termLower = value.toLowerCase().trim();
      
      const itensFiltrados = itensEmUso.filter(item => {
        const idLower = String(item.idRecurso).toLowerCase();
        const nomeLower = String(item.nome).toLowerCase();
        return idLower.indexOf(termLower) !== -1 || nomeLower.indexOf(termLower) !== -1;
      });
      
      Logger.log('Itens encontrados: ' + itensFiltrados.length);
      
      const options = itensFiltrados.map(item => {
        const areaLabel = areaToLabel_(item.area);
        return {
          text: {
            type: 'plain_text',
            text: '[' + areaLabel + '] ' + item.idRecurso + ' | ' + item.nome,
          },
          value: JSON.stringify({
            area: item.area,
            linha: item.linha,
            idRecurso: item.idRecurso,
          }),
        };
      });
      
      return ContentService
        .createTextOutput(JSON.stringify({ options: options }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    
    // Se não for uma ação reconhecida, retorna vazio
    Logger.log('Ação não reconhecida');
    return ContentService
      .createTextOutput(JSON.stringify({ options: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    Logger.log('Erro em handleBlockSuggestion_: ' + err.message);
    return ContentService
      .createTextOutput(JSON.stringify({ options: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Handler para ações de bloco (block_actions).
 *
 * Usado para atualizar dinamicamente o modal de seleção quando o usuário
 * muda o escopo (radio button).
 *
 * @param {Object} payload Payload do Slack (block_actions)
 */
function handleBlockActions_(payload) {
  const action = payload.actions && payload.actions[0];
  if (!action) {
    return ContentService
      .createTextOutput(JSON.stringify({}))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const actionId = action.action_id;
  const viewId = payload.view && payload.view.id;
  const viewHash = payload.view && payload.view.hash;
  const callbackId = payload.view && payload.view.callback_id;

  // Tratar mudança de escopo no modal de seleção
  if (callbackId === 'retirada_selecao' && actionId === 'escopo_radio') {
    const userId = payload.user.id;
    const novoEscopoValue = action.selected_option.value; // "meu_setor" ou "todos"

    // Preservar valores preenchidos (observação, responsável e item selecionado)
    const values = payload.view.state.values;
    const observacao = values['observacao']['observacao_input'].value || '';
    
    let responsavelId = null;
    const respBlock = values['responsavel']['responsavel_select'];
    if (respBlock && respBlock.selected_user) {
      responsavelId = respBlock.selected_user;
    }

    // Preservar item selecionado se houver
    let selectedItemValue = null;
    const itemBlock = values['item']['item_select'];
    if (itemBlock && itemBlock.selected_option) {
      selectedItemValue = itemBlock.selected_option.value;
    }

    // Reconstruir o modal com o novo escopo
    const view = buildRetiradaSelecaoView(novoEscopoValue, observacao, responsavelId, selectedItemValue);

    slackApiCall('views.update', {
      view_id: viewId,
      hash: viewHash,
      view: view,
    });

    return ContentService
      .createTextOutput(JSON.stringify({}))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Se não for uma ação reconhecida, apenas retorna vazio
  return ContentService
    .createTextOutput(JSON.stringify({}))
    .setMimeType(ContentService.MimeType.JSON);
}


/**
 * Trata o envio do Modal de seleção (retirada_selecao).
 *
 * Ao confirmar, abrimos o modal de confirmação com os detalhes do item.
 *
 * @param {Object} payload Payload do Slack (view_submission)
 */
function handleRetiradaSelecaoSubmit_(payload) {
  const values = payload.view.state.values;
  const userIdExecutor = payload.user.id;

  // Item escolhido
  const itemSelected = values['item']['item_select'].selected_option;
  const itemInfo = JSON.parse(itemSelected.value); // { area, linha, idRecurso }

  const area = itemInfo.area;
  const linha = itemInfo.linha;
  const idRecurso = itemInfo.idRecurso;

  const observacao = values['observacao']['observacao_input'].value || '';

  // Lê o escopo do radio button
  const escopoValue = values['escopo']['escopo_radio'].selected_option.value;
  let escopoLabel = escopoValue === 'meu_setor' ? 'Meu setor' : 'Todos os setores';

  // Responsável pode ser outro usuário
  let responsavelId = userIdExecutor;
  const respBlock = values['responsavel']['responsavel_select'];
  if (respBlock && respBlock.selected_user) {
    responsavelId = respBlock.selected_user;
  }

  const usuarioResp = getUsuarioById_(responsavelId);
  const nomeResponsavel = usuarioResp ? usuarioResp.nome : responsavelId;

  // Carrega detalhes do recurso na planilha
  const sheet = getAreaSheet_(area);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = sheet.getRange(linha, 1, 1, sheet.getLastColumn()).getValues()[0];

  const idxNome = header.indexOf('Nome do Recurso');
  const idxLocal = header.indexOf('Localização de armazenamento atual');
  const idxDesc = header.indexOf('Descrição');
  const idxUltCalib = header.indexOf('Ultima troca/Calibração');

  const recurso = {
    nome: row[idxNome],
    local: row[idxLocal],
    descricao: row[idxDesc],
    ultimaCalibracao: row[idxUltCalib],
  };

  // Metadados para o próximo submit
  const meta = {
    area: area,
    linha: linha,
    idRecurso: idRecurso,
    observacao: observacao,
    responsavelId: responsavelId,
    escopoValue: escopoValue,
  };

  // Monta o modal de confirmação (arquivo ViewsBuilder)
  const view = buildRetiradaConfirmacaoView(meta, recurso, nomeResponsavel);

  // Atualiza o modal atual com a tela de confirmação
  const response = {
    response_action: 'update',
    view: view,
  };

  return ContentService
    .createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Trata o envio do Modal de confirmação (retirada_confirmacao).
 *
 * Aqui efetivamente marcamos o item como retirado:
 *  - DISPONÍVEL = FALSE
 *  - ULTIMO_USER = nome do responsável
 *  - LAST_USER_ID = USER_ID do responsável
 *  - OBSERVAÇÃO = texto (IDs/motivo)
 *
 * E registramos log.
 *
 * @param {Object} payload Payload do Slack (view_submission)
 */
function handleRetiradaConfirmacaoSubmit_(payload) {
  const meta = JSON.parse(payload.view.private_metadata);

  const area = meta.area;
  const linha = meta.linha;
  const idRecurso = meta.idRecurso;
  const observacao = meta.observacao;
  const responsavelId = meta.responsavelId;

  const usuarioResp = getUsuarioById_(responsavelId);
  const nomeResponsavel = usuarioResp ? usuarioResp.nome : responsavelId;
  const solicitanteId = payload.user.id;

  const sheet = getAreaSheet_(area);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = sheet.getRange(linha, 1, 1, sheet.getLastColumn()).getValues()[0];

  const idxNome = header.indexOf('Nome do Recurso');
  const idxLocal = header.indexOf('Localização de armazenamento atual');
  const idxDesc = header.indexOf('Descrição');

  marcarRetiradaItem_(area, linha, responsavelId, nomeResponsavel, observacao, solicitanteId);

  const dados = {
    idRecurso: idRecurso,
    nome: row[idxNome] || '—',
    localizacao: row[idxLocal] || '—',
    descricao: row[idxDesc] || '—',
    userId: responsavelId,
    observacao: observacao,
  };

  if (responsavelId !== solicitanteId) {
    dados.solicitanteId = solicitanteId;
  }

  const textoLog = CONFIG.formatarMensagemRetirada(dados);
  slackLogRetirada(area, textoLog);

  // Fecha o modal
  const response = {
    response_action: 'clear',
  };

  return ContentService
    .createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}
