/**
 * Funções de acesso à planilha:
 * - abrir Spreadsheet
 * - ler usuário (USUARIOS)
 * - mapear SETOR -> AREA
 * - buscar itens disponíveis por área
 * - buscar itens em uso por usuário
 * - marcar retirada / devolução
 */

function getSpreadsheet_() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

function getAreaSheet_(area) {
  const ss = getSpreadsheet_();
  switch (area) {
    case AREA.PRODUTO:
      return ss.getSheetByName(CONFIG.SHEET_PRODUTO);
    case AREA.ELETRONICA:
      return ss.getSheetByName(CONFIG.SHEET_ELETRONICA);
    case AREA.MECANICA:
      return ss.getSheetByName(CONFIG.SHEET_MECANICA);
    default:
      throw new Error('Área desconhecida: ' + area);
  }
}

/**
 * Busca um usuário na aba USUARIOS pelo USER_ID do Slack.
 * Usa cache para melhorar performance (cache válido por 5 minutos).
 *
 * @param {string} userId
 * @returns {{userId: string, nome: string, setor: string} | null}
 */
function getUsuarioById_(userId) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'user_' + userId;
  
  // Tenta buscar no cache primeiro
  const cached = cache.get(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (e) {
      // Cache inválido, continua para buscar na planilha
    }
  }

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(CONFIG.SHEET_USUARIOS);
  if (!sheet) {
    return null;
  }

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return null;
  }

  const header = data.shift();

  const idxUserId = header.indexOf('USER_ID');
  const idxNome = header.indexOf('NOME');
  const idxSetor = header.indexOf('SETOR');

  if (idxUserId === -1 || idxNome === -1 || idxSetor === -1) {
    return null;
  }

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (row[idxUserId] === userId) {
      const usuario = {
        userId: row[idxUserId],
        nome: row[idxNome],
        setor: row[idxSetor],
      };
      
      // Salva no cache por 5 minutos (300 segundos)
      cache.put(cacheKey, JSON.stringify(usuario), 300);
      
      return usuario;
    }
  }

  return null;
}

/**
 * Mapeia o valor de SETOR (texto) para uma área (AREA.*).
 *
 * @param {string} setor
 * @returns {string}
 */
function mapSetorToArea_(setor) {
  if (!setor) return AREA.PRODUTO;

  const s = ('' + setor).toLowerCase();

  if (s.indexOf('prod') !== -1) return AREA.PRODUTO;
  if (s.indexOf('eletr') !== -1) return AREA.ELETRONICA;
  if (s.indexOf('mec') !== -1) return AREA.MECANICA;

  return AREA.PRODUTO; // fallback
}

/**
 * Retorna itens disponíveis (DISPONÍVEL = TRUE) em uma área.
 *
 * @param {string} area
 * @param {number} [maxItems] Número máximo de itens a retornar (opcional, default = todos)
 * @param {boolean} [onlyBasicInfo] Se true, retorna apenas ID, nome e linha (mais rápido)
 * @returns {Array<Object>} itens: { linha, nome, idRecurso, [descricao, local, ultimaCalibracao] }
 */
function getItensDisponiveisPorArea_(area, maxItems, onlyBasicInfo) {
  const sheet = getAreaSheet_(area);
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];

  const header = data.shift();

  const idxNome = header.indexOf('Nome do Recurso');
  const idxId = header.indexOf('ID do recurso');
  const idxDisponivel = header.indexOf('DISPONÍVEL');
  
  let idxDesc, idxLocal, idxUltCalib;
  if (!onlyBasicInfo) {
    idxDesc = header.indexOf('Descrição');
    idxLocal = header.indexOf('Localização de armazenamento atual');
    idxUltCalib = header.indexOf('Ultima troca/Calibração');
  }

  const itens = [];

  for (let i = 0; i < data.length; i++) {
    // Se atingiu o máximo, para
    if (maxItems && itens.length >= maxItems) break;

    const row = data[i];
    const disponivel = row[idxDisponivel];
    if (disponivel === true || disponivel === 'TRUE') {
      const item = {
        linha: i + 2, // +2 por causa do cabeçalho e base 1
        nome: row[idxNome],
        idRecurso: row[idxId],
      };
      
      if (!onlyBasicInfo) {
        item.descricao = row[idxDesc];
        item.local = row[idxLocal];
        item.ultimaCalibracao = row[idxUltCalib];
      }
      
      itens.push(item);
    }
  }

  return itens;
}

/**
 * Busca itens disponíveis por termo (ID ou nome) em uma área específica ou em todas.
 *
 * @param {string} searchTerm Termo de busca (ex: "ROP-001" ou "Multimetro")
 * @param {string|null} area Área específica ou null para buscar em todas
 * @param {number} [maxResults] Número máximo de resultados (default: 25)
 * @returns {Array<Object>} itens: { area, linha, nome, idRecurso }
 */
function buscarItensDisponiveis_(searchTerm, area, maxResults) {
  Logger.log('buscarItensDisponiveis_ - termo: "' + searchTerm + '", area: ' + area);
  
  if (!searchTerm || searchTerm.length < 2) {
    Logger.log('Termo muito curto ou vazio');
    return [];
  }
  
  const limit = maxResults || 25;
  const termLower = searchTerm.toLowerCase().trim();
  const itens = [];
  
  const areasParaBuscar = area ? [area] : [AREA.PRODUTO, AREA.ELETRONICA, AREA.MECANICA];
  Logger.log('Buscando em áreas: ' + areasParaBuscar.join(', '));
  
  for (let areaAtual of areasParaBuscar) {
    if (itens.length >= limit) break;
    
    const sheet = getAreaSheet_(areaAtual);
    const data = sheet.getDataRange().getValues();
    Logger.log('Area ' + areaAtual + ': ' + (data.length - 1) + ' linhas de dados');
    
    if (data.length < 2) continue;
    
    const header = data.shift();
    const idxNome = header.indexOf('Nome do Recurso');
    const idxId = header.indexOf('ID do recurso');
    const idxDisponivel = header.indexOf('DISPONÍVEL');
    
    Logger.log('Índices - Nome: ' + idxNome + ', ID: ' + idxId + ', Disponível: ' + idxDisponivel);
    
    let disponiveis = 0;
    let matches = 0;
    
    for (let i = 0; i < data.length && itens.length < limit; i++) {
      const row = data[i];
      const disponivel = row[idxDisponivel];
      
      if (disponivel === true || disponivel === 'TRUE') {
        disponiveis++;
        const idRecurso = String(row[idxId]).toLowerCase();
        const nome = String(row[idxNome]).toLowerCase();
        
        // Busca por ID ou nome
        if (idRecurso.indexOf(termLower) !== -1 || nome.indexOf(termLower) !== -1) {
          matches++;
          itens.push({
            area: areaAtual,
            linha: i + 2,
            nome: row[idxNome],
            idRecurso: row[idxId],
          });
        }
      }
    }
    
    Logger.log('Area ' + areaAtual + ': ' + disponiveis + ' disponíveis, ' + matches + ' matches');
  }
  
  Logger.log('Total de itens encontrados: ' + itens.length);
  return itens;
}

/**
 * FUNÇÃO DE TESTE - Testar busca de itens.
 * Execute esta função no Apps Script Editor para testar a busca.
 */
function testarBusca() {
  Logger.log('=== TESTE DE BUSCA ===');
  
  // Teste 1: Buscar por termo genérico
  const resultado1 = buscarItensDisponiveis_('ROP', null, 10);
  Logger.log('Teste 1 - Buscar "ROP": ' + resultado1.length + ' itens encontrados');
  if (resultado1.length > 0) {
    Logger.log('Primeiro item: ' + resultado1[0].idRecurso + ' | ' + resultado1[0].nome);
  }
  
  // Teste 2: Buscar por número
  const resultado2 = buscarItensDisponiveis_('001', null, 10);
  Logger.log('Teste 2 - Buscar "001": ' + resultado2.length + ' itens encontrados');
  
  // Teste 3: Buscar em área específica
  const resultado3 = buscarItensDisponiveis_('ROP', AREA.PRODUTO, 10);
  Logger.log('Teste 3 - Buscar "ROP" em PRODUTO: ' + resultado3.length + ' itens encontrados');
  
  Logger.log('=== FIM DO TESTE ===');
}

/**
 * FUNÇÃO DE DEBUG - Verificar estrutura das abas.
 * Execute esta função para ver os valores da coluna DISPONÍVEL.
 */
function debugAbasInventario() {
  Logger.log('=== DEBUG DAS ABAS ===');
  
  const areas = [AREA.PRODUTO, AREA.ELETRONICA, AREA.MECANICA];
  
  areas.forEach(area => {
    Logger.log('\n--- ' + area + ' ---');
    const sheet = getAreaSheet_(area);
    const data = sheet.getDataRange().getValues();
    
    if (data.length < 2) {
      Logger.log('Aba vazia ou sem dados');
      return;
    }
    
    const header = data.shift();
    Logger.log('Cabeçalhos: ' + header.join(', '));
    
    const idxNome = header.indexOf('Nome do Recurso');
    const idxId = header.indexOf('ID do recurso');
    const idxDisponivel = header.indexOf('DISPONÍVEL');
    
    Logger.log('Índices - Nome: ' + idxNome + ', ID: ' + idxId + ', Disponível: ' + idxDisponivel);
    
    // Mostra os primeiros 15 itens e seus status
    Logger.log('\nPrimeiros 15 itens:');
    for (let i = 0; i < Math.min(15, data.length); i++) {
      const row = data[i];
      const id = row[idxId];
      const nome = row[idxNome];
      const disponivel = row[idxDisponivel];
      const dispType = typeof disponivel;
      
      Logger.log(
        'Linha ' + (i + 2) + ': ' + 
        id + ' | ' + 
        (nome ? nome.substring(0, 30) : 'sem nome') + ' | ' +
        'DISPONÍVEL = "' + disponivel + '" (tipo: ' + dispType + ')'
      );
    }
  });
  
  Logger.log('\n=== FIM DO DEBUG ===');
}

/**
 * Retorna todos os itens disponíveis em TODAS as áreas.
 *
 * @param {number} [maxItems] Número máximo de itens a retornar (opcional, default = todos)
 * @returns {Array<Object>} itens: { area, linha, nome, idRecurso }
 */
function getItensDisponiveisTodasAreas_(maxItems) {
  const areas = [AREA.PRODUTO, AREA.ELETRONICA, AREA.MECANICA];
  const itens = [];

  for (let area of areas) {
    // Se já atingiu o máximo, para
    if (maxItems && itens.length >= maxItems) break;

    const remaining = maxItems ? maxItems - itens.length : undefined;
    // Passa true para onlyBasicInfo para acelerar
    const itensArea = getItensDisponiveisPorArea_(area, remaining, true);
    
    itensArea.forEach(it => {
      itens.push({
        area: area,
        linha: it.linha,
        nome: it.nome,
        idRecurso: it.idRecurso,
      });
    });
  }

  return itens;
}

function marcarRetiradaItem_(area, linha, userId, nome, observacao, solicitanteId) {
  const sheet = getAreaSheet_(area);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

  const idxDisponivel = header.indexOf('DISPONÍVEL') + 1;
  const idxUltimoUser = header.indexOf('ULTIMO_USER') + 1;
  const idxObs = header.indexOf('OBSERVAÇÃO') + 1;
  let idxLastUserId = header.indexOf('LAST_USER_ID') + 1;
  let idxSolicitanteId = header.indexOf('SOLICITANTE_ID') + 1;

  if (idxLastUserId === 0) {
    const lastCol = sheet.getLastColumn();
    sheet.getRange(1, lastCol + 1).setValue('LAST_USER_ID');
    idxLastUserId = lastCol + 1;
  }

  if (idxSolicitanteId === 0) {
    const lastCol = sheet.getLastColumn();
    sheet.getRange(1, lastCol + 1).setValue('SOLICITANTE_ID');
    idxSolicitanteId = lastCol + 1;
  }

  sheet.getRange(linha, idxDisponivel).setValue(false);
  sheet.getRange(linha, idxUltimoUser).setValue(nome);
  sheet.getRange(linha, idxObs).setValue(observacao || '');
  sheet.getRange(linha, idxLastUserId).setValue(userId);
  sheet.getRange(linha, idxSolicitanteId).setValue(solicitanteId || userId);
}

function getItensEmUsoPorUsuario_(userId) {
  const areas = [AREA.PRODUTO, AREA.ELETRONICA, AREA.MECANICA];
  const itens = [];

  areas.forEach(area => {
    const sheet = getAreaSheet_(area);
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) return;

    const header = data.shift();
    const idxId = header.indexOf('ID do recurso');
    const idxNome = header.indexOf('Nome do Recurso');
    const idxDisponivel = header.indexOf('DISPONÍVEL');
    const idxLastUserId = header.indexOf('LAST_USER_ID');
    const idxSolicitanteId = header.indexOf('SOLICITANTE_ID');

    data.forEach((row, i) => {
      const disponivel = row[idxDisponivel];
      if (disponivel === false || disponivel === 'FALSE') {
        const lastUserId = row[idxLastUserId];
        const solicitanteId = row[idxSolicitanteId];
        
        const podeDevolver = (lastUserId === userId) || (solicitanteId === userId);

        if (podeDevolver) {
          itens.push({
            area: area,
            linha: i + 2,
            idRecurso: row[idxId],
            nome: row[idxNome],
          });
        }
      }
    });
  });

  return itens;
}

/**
 * Marca um item como devolvido:
 * - DISPONÍVEL = TRUE
 * - Mantém ULTIMO_USER e LAST_USER_ID
 * - OBSERVAÇÃO pode ser atualizada (Ex: "Devolvido: ...")
 *
 * @param {string} area
 * @param {number} linha
 * @param {string} observacao
 */
function marcarDevolucaoItem_(area, linha, observacao) {
  const sheet = getAreaSheet_(area);
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

  const idxDisponivel = header.indexOf('DISPONÍVEL') + 1;
  const idxObs = header.indexOf('OBSERVAÇÃO') + 1;

  sheet.getRange(linha, idxDisponivel).setValue(true);

  if (observacao !== null && observacao !== undefined) {
    sheet.getRange(linha, idxObs).setValue(observacao);
  }
}
