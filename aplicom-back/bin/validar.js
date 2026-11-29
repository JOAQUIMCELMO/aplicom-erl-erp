#!/usr/bin/env node
/** Validador do padrão universal de dados. Não conhece regras de nenhum app. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const padrao = JSON.parse(
  readFileSync(new URL('../padrao/padrao.json', import.meta.url), 'utf8'),
);

function coletarSql(diretorio) {
  if (!existsSync(diretorio)) return [];
  if (statSync(diretorio).isFile()) {
    return diretorio.toLowerCase().endsWith('.sql') ? [diretorio] : [];
  }

  const encontrados = [];
  for (const entrada of readdirSync(diretorio, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(entrada.name)) continue;
    const caminho = join(diretorio, entrada.name);
    if (entrada.isDirectory()) encontrados.push(...coletarSql(caminho));
    else if (entrada.isFile() && entrada.name.toLowerCase().endsWith('.sql')) {
      encontrados.push(caminho);
    }
  }
  return encontrados.sort();
}

function escapar(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function temColuna(corpo, regra) {
  const encontrada = new RegExp(`"?${escapar(regra.nome)}"?\\s+([^,\\n]+)`, 'i').exec(corpo);
  if (!encontrada) return false;

  const definicao = encontrada[1].toLowerCase();
  const tipos = regra.tiposTemporais ? padrao.verificacao.tiposTemporais : regra.tipos;
  if (!tipos.some((tipo) => definicao.includes(tipo.toLowerCase()))) return false;
  if (regra.notNull && !/\bnot\s+null\b/.test(definicao)) return false;
  return true;
}

/** Tabelas sob RLS são identificadas pelo array do bloco que cria a política. */
function extrairTabelasRls(sql) {
  const tabelas = new Set();
  const blocos = sql.matchAll(/DO\s*\$\$([\s\S]*?)\$\$/gi);
  for (const bloco of blocos) {
    const corpo = bloco[1];
    if (!/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(corpo)) continue;
    const array = /FOREACH\s+t\s+IN\s+ARRAY\s+ARRAY\[([\s\S]*?)\]/i.exec(corpo);
    if (!array) continue;
    for (const nome of array[1].matchAll(/'([^']+)'/g)) tabelas.add(nome[1]);
  }
  return tabelas;
}

/** Comentários e literais não são código executável e não geram proibição. */
function limparSql(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''");
}

export function validarDados(alvo) {
  const absoluto = resolve(alvo);
  const arquivos = coletarSql(absoluto);
  const naoVerificaveis = [];
  const violacoes = [];
  const recomendacoes = [];

  if (arquivos.length === 0) {
    naoVerificaveis.push('Nenhum arquivo .sql encontrado; nada foi aprovado.');
  }

  const textos = arquivos.map((caminho) => ({
    nome: relative(absoluto, caminho),
    texto: readFileSync(caminho, 'utf8'),
  }));
  const sql = textos.map((item) => item.texto).join('\n');
  const sqlExecutavel = limparSql(sql);
  const tabelasRls = extrairTabelasRls(sql);

  let tabelas = 0;
  const criarTabela = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"[\w.]+"|[\w.]+)\s*\(([\s\S]*?)\);/gi;

  for (const { nome, texto } of textos) {
    for (const correspondencia of texto.matchAll(criarTabela)) {
      tabelas += 1;
      const corpo = correspondencia[1];
      const correspondenciaNome = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:")?([\w.]+)/i.exec(
        correspondencia[0],
      );
      const nomeTabela = (correspondenciaNome?.[1] ?? `tabela-${tabelas}`).split('.').pop();

      // Tabelas globais do catálogo universal não têm tenant_id por definição.
      if (tabelasRls.has(nomeTabela)) {
        const nomeChave = padrao.verificacao.chaveTenantPorTabela[nomeTabela]
          ?? padrao.verificacao.colunaTenant.nome;
        const regraTenant = { ...padrao.verificacao.colunaTenant, nome: nomeChave };
        if (!temColuna(corpo, regraTenant)) {
          violacoes.push(`${nome}: ${regraTenant.mensagem} (${nomeTabela})`);
        }
      }

      for (const coluna of padrao.verificacao.colunasObrigatorias) {
        const alias = padrao.verificacao.aliasCreatedAtPorTabela[nomeTabela];
        const regra = alias && coluna.nome === 'created_at'
          ? { ...coluna, nome: alias }
          : coluna;
        if (!temColuna(corpo, regra)) {
          violacoes.push(`${nome}: ${regra.mensagem} (${nomeTabela})`);
        }
      }

      const recomendada = padrao.verificacao.colunaRecomendada;
      if (!temColuna(corpo, recomendada)) {
        recomendacoes.push(`${nome}: ${recomendada.mensagem} (${nomeTabela})`);
      }
    }
  }

  if (arquivos.length > 0 && tabelas === 0) {
    naoVerificaveis.push('Nenhum CREATE TABLE encontrado; nada foi aprovado.');
  }

  // O bloco de RLS pode estar em outra migração do mesmo diretório.
  if (tabelas > 0) {
    if (tabelasRls.size === 0) {
      violacoes.push('Nenhuma tabela foi listada na política RLS.');
    }
    for (const trecho of padrao.verificacao.rlsObrigatorio) {
      if (!sql.toLowerCase().includes(trecho.toLowerCase())) {
        violacoes.push(`RLS obrigatório ausente: ${trecho}`);
      }
    }
  }

  for (const proibido of padrao.verificacao.proibidos) {
    if (new RegExp(proibido.padrao, 'i').test(sqlExecutavel)) {
      violacoes.push(`Proibido (${proibido.id}): ${proibido.mensagem}`);
    }
  }

  return {
    codigo: padrao.codigo,
    versao: padrao.versao,
    alvo: absoluto,
    arquivos: arquivos.length,
    tabelas,
    conforme: violacoes.length === 0 && naoVerificaveis.length === 0,
    violacoes,
    recomendacoes,
    naoVerificaveis,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const relatorio = validarDados(process.argv[2] ?? 'padrao');
  console.log(`[back] padrão ${relatorio.codigo} v${relatorio.versao}`);
  console.log(`[back] alvo: ${relatorio.alvo}`);
  console.log(
    `[back] evidência: ${relatorio.arquivos} arquivo(s) · ${relatorio.tabelas} tabela(s) · ${relatorio.recomendacoes.length} recomendação(ões)`,
  );
  for (const item of relatorio.violacoes) console.error(`[back] violação: ${item}`);
  for (const item of relatorio.naoVerificaveis) console.log(`[back] não verificável: ${item}`);
  for (const item of relatorio.recomendacoes) console.log(`[back] recomendação: ${item}`);
  console.log(relatorio.conforme ? '[back] DENTRO DO PADRÃO.' : '[back] FORA DO PADRÃO.');
  process.exitCode = relatorio.violacoes.length > 0 ? 1 : 0;
}
