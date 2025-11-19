// parâmetros e constantes

/**
 * Configurações globais do sistema de inventário.
 * 
 * Centralizamos aqui para ficar fácil alterar:
 * - IDs de planilha
 * - nomes de abas
 * - canais de log no Slack
 * - modo de log (único x por área)
 */

const CONFIG = {
  // --- Google Sheets ---
  SPREADSHEET_ID: '1Q3cBAMt_jBhf9vnQ1cM44UZSfcjkUNwuPoUnFEBziVQ',

  SHEET_PRODUTO: 'Produto',
  SHEET_ELETRONICA: 'Eletrônica',
  SHEET_MECANICA: 'Mecânica',
  SHEET_USUARIOS: 'Usuarios',

  // Prefixos dos IDs por área (apenas informativo, se quiser validar)
  PREFIXO_PRODUTO: 'ROP-',
  PREFIXO_ELETRONICA: 'ROE-',
  PREFIXO_MECANICA: 'ROM-',

  // --- Slack ---
  // Recomendo guardar o token em Script Properties (e não hard-coded)
  get SLACK_BOT_TOKEN() {
    return PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');
  },

  // ID de canal único (modo log único)
  LOG_UNICO_CHANNEL: 'C09DV1KQS4C', // ex: C06ABC123

  // IDs de canais por área (modo log por área)
  LOG_PRODUTO_CHANNEL: 'CXXXXXXXX',     // canal para Produto
  LOG_ELETRONICA_CHANNEL: 'CYYYYYYYY',  // canal para Eletrônica
  LOG_MECANICA_CHANNEL: 'CZZZZZZZZ',    // canal para Mecânica

  /**
   * Modo de log:
   * - 'single' => usa LOG_UNICO_CHANNEL para todas as áreas
   * - 'per_area' => usa canais separados por área
   */
  LOG_MODE: 'single', // ou 'per_area'

  formatarMensagemRetirada: function(dados) {
    let msg = '📤 *Retirada de Material*\n\n';
    msg += `*Item:* \`${dados.idRecurso}\` | ${dados.nome}\n`;
    msg += `*Localização:* ${dados.localizacao || '—'}\n`;
    msg += `*Descrição:* ${dados.descricao || '—'}\n`;
    msg += `*Retirado por:* <@${dados.userId}>\n`;
    
    if (dados.solicitanteId && dados.solicitanteId !== dados.userId) {
      msg += `*Solicitação feita por:* <@${dados.solicitanteId}>\n`;
    }
    
    if (dados.observacao) {
      msg += `*Observação:* ${dados.observacao}\n`;
    }
    return msg;
  },

  formatarMensagemDevolucao: function(dados) {
    let msg = '📥 *Devolução de Material*\n\n';
    msg += `*Item:* \`${dados.idRecurso}\` | ${dados.nome}\n`;
    msg += `*Localização:* ${dados.localizacao || '—'}\n`;
    msg += `*Descrição:* ${dados.descricao || '—'}\n`;
    msg += `*Devolvido por:* <@${dados.userId}>\n`;
    if (dados.observacao) {
      msg += `*Observação:* ${dados.observacao}\n`;
    }
    return msg;
  },
};

/**
 * Enum simples para identificar áreas no código.
 */
const AREA = {
  PRODUTO: 'PRODUTO',
  ELETRONICA: 'ELETRONICA',
  MECANICA: 'MECANICA',
};
