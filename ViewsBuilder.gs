/**
 * Construtores de views (interfaces) do Slack.
 *
 * Aqui ficam apenas os JSON dos modais, separados da lógica.
 */

/**
 * Modal de seleção de item para retirada, com escopo na mesma janela.
 *
 * Campos:
 *  - Escopo: Meu setor / Todos os setores (radio)
 *  - ID (busca dinâmica - external_select)
 *  - Observação
 *  - Responsável (opcional)
 *
 * @param {string} escopoValue "meu_setor" ou "todos"
 * @param {string} [observacao] Texto atual da observação (para reusar em updates)
 * @param {string} [responsavelId] USER_ID selecionado (para reusar em updates)
 * @param {string} [selectedItemValue] value JSON do item selecionado (para manter seleção em updates)
 * @returns {Object} Objeto "view" para views.open / views.update
 */
function buildRetiradaSelecaoView(escopoValue, observacao, responsavelId, selectedItemValue) {
  const escopoLabel = escopoValue === 'meu_setor' ? 'Meu setor' : 'Todos os setores';

  // Radio buttons de escopo
  const optionsEscopo = [
    {
      text: { type: 'plain_text', text: 'Meu setor' },
      value: 'meu_setor',
    },
    {
      text: { type: 'plain_text', text: 'Todos os setores' },
      value: 'todos',
    },
  ];
  const initialEscopoOption =
    optionsEscopo.find(o => o.value === escopoValue) || optionsEscopo[1];

  // Item selecionado (para preservar ao mudar escopo)
  const hasInitialItem = !!selectedItemValue;

  // Observação / IDs
  const obsInicial = observacao || '';

  // Responsável
  const hasResponsavel = !!responsavelId;

  const view = {
    type: 'modal',
    callback_id: 'retirada_selecao',
    title: {
      type: 'plain_text',
      text: 'Retirada de Item',
    },
    submit: {
      type: 'plain_text',
      text: 'Continuar',
    },
    close: {
      type: 'plain_text',
      text: 'Cancelar',
    },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Escopo atual:* ' + escopoLabel,
        },
      },
      {
        type: 'input',
        block_id: 'escopo',
        label: {
          type: 'plain_text',
          text: 'Quais itens você quer ver?',
        },
        element: {
          type: 'radio_buttons',
          action_id: 'escopo_radio',
          options: optionsEscopo,
          initial_option: initialEscopoOption,
        },
      },
      {
        type: 'input',
        block_id: 'item',
        label: {
          type: 'plain_text',
          text: 'Buscar item',
        },
        element: {
          type: 'external_select',
          action_id: 'item_select',
          placeholder: {
            type: 'plain_text',
            text: 'Digite ID ou nome (ex: ROP-001)',
          },
          min_query_length: 2,
          ...(hasInitialItem ? { initial_option: JSON.parse(selectedItemValue) } : {}),
        },
      },
      {
        type: 'input',
        block_id: 'observacao',
        optional: true,
        label: {
          type: 'plain_text',
          text: 'Observações / IDs (para ROP-000/ROE-000/ROM-000)',
        },
        element: {
          type: 'plain_text_input',
          action_id: 'observacao_input',
          multiline: true,
          initial_value: obsInicial,
          placeholder: {
            type: 'plain_text',
            text: 'Ex: Motivo da Retirada, Observações, ID\'s, etc.',
          },
        },
      },
      {
        type: 'input',
        block_id: 'responsavel',
        optional: true,
        label: {
          type: 'plain_text',
          text: 'Para quem é essa retirada?',
        },
        element: {
          type: 'users_select',
          action_id: 'responsavel_select',
          placeholder: {
            type: 'plain_text',
            text: 'Selecione ou deixe em branco para você mesmo',
          },
          ...(hasResponsavel ? { initial_user: responsavelId } : {}),
        },
      },
    ],
  };

  return view;
}

/**
 * Modal de confirmação da retirada.
 *
 * @param {Object} meta {
 *   area, linha, idRecurso, observacao, responsavelId, escopoValue
 * }
 * @param {Object} recurso { nome, descricao, local, ultimaCalibracao }
 * @param {string} nomeResponsavel Nome da pessoa responsável
 * @returns {Object} Objeto "view" para views.update
 */
function buildRetiradaConfirmacaoView(meta, recurso, nomeResponsavel) {
  const area = meta.area;
  const idRecurso = meta.idRecurso;
  const observacao = meta.observacao || '';
  const escopoValue = meta.escopoValue || 'todos';

  const escopoLabel = escopoValue === 'meu_setor' ? 'Meu setor' : 'Todos os setores';
  const nomeArea = areaToLabel_(area);

  const nomeRecurso = recurso.nome;
  const descricao = recurso.descricao || '—';
  const local = recurso.local || '—';
  const ultimaCalibracao = recurso.ultimaCalibracao || '—';

  return {
    type: 'modal',
    callback_id: 'retirada_confirmacao',
    private_metadata: JSON.stringify(meta),
    title: {
      type: 'plain_text',
      text: 'Confirmar retirada',
    },
    submit: {
      type: 'plain_text',
      text: 'Confirmar',
    },
    close: {
      type: 'plain_text',
      text: 'Cancelar',
    },
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            '*Escopo:* ' + escopoLabel + '\n' +
            '*Área do item:* ' + nomeArea,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text:
            '*ID | Nome:*\n' +
            '`' + idRecurso + '` | ' + nomeRecurso + '\n\n' +
            '*Descrição:*\n' + descricao + '\n\n' +
            '*Localização atual:*\n' + local + '\n\n' +
            '*Última troca/Calibração:*\n' + ultimaCalibracao + '\n\n' +
            '*Responsável:*\n' + nomeResponsavel,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Observações / IDs:*\n' + (observacao || '—'),
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '*Tem certeza que deseja retirar esse item?*',
        },
      },
    ],
  };
}

/**
 * Utilitário para converter AREA.* em nome amigável.
 *
 * @param {string} area
 * @returns {string} Label da área (Produto/Eletrônica/Mecânica)
 */
function areaToLabel_(area) {
  if (area === AREA.ELETRONICA) return 'Eletrônica';
  if (area === AREA.MECANICA) return 'Mecânica';
  return 'Produto';
}
