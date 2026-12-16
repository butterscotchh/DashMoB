const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_INDEX = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getCanonicalMonth(rawMonth) {
  if (!rawMonth) return null;
  const idx = MONTH_INDEX[String(rawMonth).trim().toLowerCase()];
  return idx === undefined ? null : { idx, name: MONTH_NAMES[idx] };
}

function toIsoDate(periodStr) {
  const parts = String(periodStr || '').split('-');
  if (parts.length !== 3) return null;
  const m = getCanonicalMonth(parts[1]);
  if (!m) return null;
  return `${parts[2]}-${pad2(m.idx + 1)}-${pad2(parts[0])}`;
}

function normalizePeriodToken(token, fallbackYear) {
  const clean = String(token || '').trim().replace(/'/g, '-');
  if (!clean) return null;

  // DD-MMM-YYYY (e.g. 07-Jan-2026)
  let match = clean.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (match) {
    const m = getCanonicalMonth(match[2]);
    if (!m) return null;
    const day = pad2(parseInt(match[1], 10));
    const year = parseInt(match[3], 10);
    return `${day}-${m.name}-${year}`;
  }

  // DD-MMM-YY (e.g. 07-Jan-26)
  match = clean.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
  if (match) {
    const m = getCanonicalMonth(match[2]);
    if (!m) return null;
    const day = pad2(parseInt(match[1], 10));
    const year = 2000 + parseInt(match[3], 10);
    return `${day}-${m.name}-${year}`;
  }

  // MMM-YY (e.g. Dec-24, Oct-25, Dec-25) -> end of month
  match = clean.match(/^([A-Za-z]{3})-(\d{2})$/);
  if (match) {
    const m = getCanonicalMonth(match[1]);
    if (!m) return null;
    const year = 2000 + parseInt(match[2], 10);
    const lastDay = new Date(year, m.idx + 1, 0).getDate();
    return `${pad2(lastDay)}-${m.name}-${year}`;
  }

  // DD-MMM (e.g. 31-Dec without year) -> use fallbackYear
  match = clean.match(/^(\d{1,2})-([A-Za-z]{3})$/);
  if (match && fallbackYear) {
    const m = getCanonicalMonth(match[2]);
    if (!m) return null;
    const day = pad2(parseInt(match[1], 10));
    return `${day}-${m.name}-${fallbackYear}`;
  }

  return null;
}

function parsePdfNumericToken(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (s === '-') return 0;
  if (s.includes('%') || s.includes('#DIV') || s === '●' || /^[\u2190-\u2bff]$/.test(s)) return null;

  // Parenthesized negative e.g. (4,230)
  const parenMatch = s.match(/^\(([\d,.]+)\)$/);
  if (parenMatch) {
    const num = parseFloat(parenMatch[1].replace(/,/g, ''));
    return Number.isFinite(num) ? -Math.round(num * 100) / 100 : null;
  }

  // Standard number e.g. 400,410 or 1,215
  if (/^-?[\d,]+(\.\d+)?$/.test(s)) {
    const num = parseFloat(s.replace(/,/g, ''));
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
  }

  return null;
}

function buildRowsFromItems(items) {
  const rows = [];
  for (const item of items) {
    const str = (item.str || '').trim();
    if (!str) continue;
    const x = item.transform[4];
    const y = item.transform[5];
    const width = item.width || 0;
    const centerX = x + width / 2;

    let row = rows.find((r) => Math.abs(r.y - y) <= 3.5);
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, centerX, width, str });
  }
  rows.sort((a, b) => b.y - a.y);
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    row.text = row.items.map((i) => i.str).join(' ');
    row.label = row.items.filter((i) => i.x < 100).map((i) => i.str).join(' ').trim();
  }
  return rows;
}

function pickCellByColumn(rowItems, targetCol, minX, maxX) {
  if (!targetCol) return null;
  let best = null;
  let bestDist = Infinity;
  for (const item of rowItems) {
    if (item.x < 95) continue;
    if (minX !== undefined && item.centerX < minX) continue;
    if (maxX !== undefined && item.centerX > maxX) continue;
    const parsed = parsePdfNumericToken(item.str);
    if (parsed === null) continue;
    const dist = Math.abs(item.centerX - targetCol.centerX);
    if (dist < bestDist && dist <= 32) {
      bestDist = dist;
      best = parsed;
    }
  }
  return best;
}

function extractColumnsFromHeaderRow(headerRow, fallbackYear) {
  if (!headerRow) return null;
  const periodCols = [];
  let cairCol = null;
  let runOffCol = null;
  let targetGrowthCol = null;

  for (const item of headerRow.items) {
    const s = item.str.trim();
    if (item.x < 330) {
      const normalized = normalizePeriodToken(s, fallbackYear);
      if (normalized) {
        periodCols.push({ raw: s, period: normalized, centerX: item.centerX, x: item.x });
      }
      if (/^cair$/i.test(s) && item.x >= 245 && item.x <= 325) {
        cairCol = { centerX: item.centerX, x: item.x };
      }
      if (/^run\s*off$/i.test(s) && item.x >= 285 && item.x <= 355) {
        runOffCol = { centerX: item.centerX, x: item.x };
      }
    }
    if (/^growth$/i.test(s) && item.x >= 460) {
      targetGrowthCol = { centerX: item.centerX, x: item.x };
    }
  }

  // Deduplicate identical period labels (e.g., Dec-25 | Dec-25 in Jan-26 PDF -> keep rightmost Dec-25)
  const uniquePeriodsMap = new Map();
  for (const col of periodCols) {
    uniquePeriodsMap.set(col.period, col);
  }
  const uniquePeriodCols = Array.from(uniquePeriodsMap.values());

  return {
    periodCols: uniquePeriodCols,
    rawPeriodCols: periodCols,
    cairCol,
    runOffCol,
    targetGrowthCol,
  };
}

function inferFallbackYear(rows) {
  const years = [];
  for (const row of rows.slice(0, 15)) {
    for (const item of row.items) {
      const mShort = item.str.match(/^(?:[A-Za-z]{3})-(\d{2})$/);
      if (mShort) years.push(2000 + parseInt(mShort[1], 10));
      const mDateShort = item.str.match(/^\d{1,2}-[A-Za-z]{3}-(\d{2})$/);
      if (mDateShort) years.push(2000 + parseInt(mDateShort[1], 10));
      const mYearText = item.str.match(/Jan'(\d{2})|20(\d{2})/i);
      if (mYearText) {
        const yy = mYearText[1] || mYearText[2];
        years.push(2000 + parseInt(yy, 10));
      }
    }
  }
  if (years.length === 0) return new Date().getFullYear();
  return Math.max(...years);
}

function mapDpkRowKey(label) {
  const s = label.toLowerCase();
  if (s === 'dpk') return 'dpk';
  if (s === 'tabungan') return 'tabungan';
  if (s === 'giro') return 'giro';
  if (s === 'deposito') return 'deposito';
  if (s === 'casa') return 'casa';
  return null;
}

function mapCreditRowKey(label, section) {
  const s = label.replace(/^-\s*/, '').trim().toLowerCase();
  if (section === 'pby' && (s === 'pembiayaan' || s === 'pembiayaan retail')) return 'pby';
  if (section === 'kol2' && /^kol\.?\s*2(\s+retail)?$/i.test(s)) return 'kol2';
  if (section === 'npf' && /^npf(\s+retail)?$/i.test(s)) return 'npf';
  if (s === 'cfg') return 'cfg';
  if (s === 'pwg') return 'pwg';
  if (s === 'griya') return 'griya';
  if (s === 'oto') return 'oto';
  if (s === 'mitraguna') return 'mitraguna';
  if (s === 'pensiun') return 'pensiun';
  if (s === 'cicil emas') return 'cicil_emas';
  if (s === 'gadai emas') return 'gadai_emas';
  if (s === 'sme') return 'sme';
  if (s === 'mikro') return 'mikro';
  return null;
}

async function parseDashboardPdfBuffer(pdfBuffer) {
  if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 8) {
    throw Object.assign(new Error('File PDF tidak valid'), { statusCode: 400 });
  }
  if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('Format file harus berupa PDF yang valid'), { statusCode: 400 });
  }

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableWorker: true,
  });
  const doc = await loadingTask.promise;
  if (!doc || doc.numPages < 1) {
    throw Object.assign(new Error('Dokumen PDF kosong'), { statusCode: 400 });
  }

  const page = await doc.getPage(1);
  const tc = await page.getTextContent();
  const rows = buildRowsFromItems(tc.items || []);
  const fallbackYear = inferFallbackYear(rows);

  // Extract header metadata
  let area = 'AREA JAKARTA SAHARJO';
  let branchName = 'KCP JAKARTA TEMPO PAVILION 2';
  let dpkHeaderDate = null;
  let pbyHeaderDate = null;
  for (const row of rows.slice(0, 12)) {
    const t = row.text;
    if (/AREA\s+JAKARTA/i.test(t)) {
      const m = t.match(/AREA\s+[A-Z0-9 ]+/i);
      if (m) area = m[0].replace(/PILIH AREA.*$/i, '').trim();
    }
    if (/KCP\s+JAKARTA/i.test(t)) {
      const m = t.match(/KCP\s+[A-Z0-9 ]+/i);
      if (m) branchName = m[0].replace(/PILIH CABANG.*$/i, '').trim();
    }
    const dpkM = t.match(/DPK\s+Posisi\s+(\d{1,2})\s+([A-Za-z]{3})'?(\d{2,4})/i);
    if (dpkM) dpkHeaderDate = normalizePeriodToken(`${dpkM[1]}-${dpkM[2]}-${dpkM[3]}`, fallbackYear);
    const pbyM = t.match(/Pembiayaan\s+Posisi\s+(\d{1,2})\s+([A-Za-z]{3})'?(\d{2,4})/i);
    if (pbyM) pbyHeaderDate = normalizePeriodToken(`${pbyM[1]}-${pbyM[2]}-${pbyM[3]}`, fallbackYear);
  }

  // Locate section boundaries
  let dpkIdx = rows.findIndex((r) => /^dpk$/i.test(r.label));
  let pbyIdx = rows.findIndex((r) => /^pembiayaan(\s+retail)?$/i.test(r.label));
  let kol2Idx = rows.findIndex((r) => /^kol\.?\s*2(\s+retail)?$/i.test(r.label));
  let npfIdx = rows.findIndex((r) => /^npf(\s+retail)?$/i.test(r.label));

  if (dpkIdx === -1 && pbyIdx === -1 && kol2Idx === -1 && npfIdx === -1) {
    throw Object.assign(
      new Error('Struktur tabel Dashboard Performance tidak dikenali pada PDF ini'),
      { statusCode: 400 }
    );
  }

  // Global header row (in 31-Dec-2025 style PDF)
  const globalHeaderRow = rows.find((r) => {
    if (r.y < 590) return false;
    const periodTokens = r.items.filter((i) => i.x < 330 && normalizePeriodToken(i.str, fallbackYear));
    return periodTokens.length >= 2;
  });

  const findSectionHeader = (startIdx, defaultFallbackRow) => {
    if (startIdx === -1) return null;
    for (let i = startIdx - 1; i >= Math.max(0, startIdx - 4); i -= 1) {
      const r = rows[i];
      const periodTokens = r.items.filter((it) => it.x < 330 && normalizePeriodToken(it.str, fallbackYear));
      if (periodTokens.length >= 2) {
        // Also merge Growth header if Growth label sits 1-2 rows above/below
        const parsed = extractColumnsFromHeaderRow(r, fallbackYear);
        if (!parsed.targetGrowthCol) {
          for (let j = Math.max(0, i - 2); j <= Math.min(rows.length - 1, i + 2); j += 1) {
            const gItem = rows[j].items.find((it) => /^growth$/i.test(it.str.trim()) && it.x >= 460);
            if (gItem) {
              parsed.targetGrowthCol = { centerX: gItem.centerX, x: gItem.x };
              break;
            }
          }
        }
        return parsed;
      }
    }
    if (defaultFallbackRow) {
      const parsed = extractColumnsFromHeaderRow(defaultFallbackRow, fallbackYear);
      // In 31_DES_2025, `Growth` label sits on the subheader row right above DPK/Pembiayaan rows
      for (let j = Math.max(0, startIdx - 3); j < startIdx; j += 1) {
        const gItem = rows[j].items.find((it) => /^growth$/i.test(it.str.trim()) && it.x >= 460);
        if (gItem) {
          parsed.targetGrowthCol = { centerX: gItem.centerX, x: gItem.x };
          break;
        }
      }
      return parsed;
    }
    return null;
  };

  const extractSectionData = (startIdx, endIdx, sectionType, colSpec) => {
    if (startIdx === -1 || !colSpec || colSpec.periodCols.length === 0) return [];

    const periodCols = colSpec.periodCols;
    const rawCols = colSpec.rawPeriodCols;
    const bounds = periodCols.map((col, idx) => {
      // Find column index in rawCols matching this column's x
      const minX = idx === 0 ? 95 : (periodCols[idx - 1].centerX + col.centerX) / 2;
      const rightNeighbor = rawCols.find((rc) => rc.x > col.x + 8);
      const maxX = idx === periodCols.length - 1
        ? (rightNeighbor ? (col.centerX + rightNeighbor.centerX) / 2 : col.centerX + 34)
        : (col.centerX + periodCols[idx + 1].centerX) / 2;
      return { ...col, minX, maxX };
    });

    const dataByPeriod = {};
    for (const col of periodCols) {
      dataByPeriod[col.period] = { period: col.period, date: toIsoDate(col.period) };
    }
    const latestCol = periodCols[periodCols.length - 1];

    for (let i = startIdx; i < endIdx; i += 1) {
      const row = rows[i];
      if (!row.label) continue;
      if (/^%\s*(casa|kol|npf)/i.test(row.label)) break;

      const key = sectionType === 'dpk'
        ? mapDpkRowKey(row.label)
        : mapCreditRowKey(row.label, sectionType);
      if (!key) continue;

      for (const b of bounds) {
        const val = pickCellByColumn(row.items, b, b.minX, b.maxX);
        dataByPeriod[b.period][key] = val !== null ? val : 0;
      }

      // Extract Cair & Run Off for latest PBY period
      if (sectionType === 'pby') {
        if (colSpec.cairCol) {
          const cairMin = colSpec.cairCol.centerX - 22;
          const cairMax = colSpec.runOffCol
            ? (colSpec.cairCol.centerX + colSpec.runOffCol.centerX) / 2
            : colSpec.cairCol.centerX + 20;
          const cairVal = pickCellByColumn(row.items, colSpec.cairCol, cairMin, cairMax);
          dataByPeriod[latestCol.period][`${key}_cair`] = cairVal !== null ? cairVal : 0;
        }
        if (colSpec.runOffCol) {
          const runMin = colSpec.cairCol
            ? (colSpec.cairCol.centerX + colSpec.runOffCol.centerX) / 2
            : colSpec.runOffCol.centerX - 20;
          const runMax = colSpec.runOffCol.centerX + 25;
          const runVal = pickCellByColumn(row.items, colSpec.runOffCol, runMin, runMax);
          dataByPeriod[latestCol.period][`${key}_runoff`] = runVal !== null ? runVal : 0;
        }
      }

      // Extract Target Growth for latest period (DPK and PBY sections)
      if ((sectionType === 'dpk' || sectionType === 'pby') && colSpec.targetGrowthCol) {
        const tgVal = pickCellByColumn(
          row.items,
          colSpec.targetGrowthCol,
          colSpec.targetGrowthCol.centerX - 24,
          colSpec.targetGrowthCol.centerX + 22
        );
        if (tgVal !== null) {
          dataByPeriod[latestCol.period][`target_${key}`] = tgVal;
        }
      }
    }

    return periodCols.map((c) => dataByPeriod[c.period]);
  };

  const dpkEnd = pbyIdx !== -1 ? pbyIdx : rows.length;
  const pbyEnd = kol2Idx !== -1 ? kol2Idx : rows.length;
  const kol2End = npfIdx !== -1 ? npfIdx : rows.length;
  const npfEnd = rows.length;

  const dpkSpec = findSectionHeader(dpkIdx, globalHeaderRow);
  const pbySpec = findSectionHeader(pbyIdx, globalHeaderRow);
  const kol2Spec = findSectionHeader(kol2Idx, globalHeaderRow);
  const npfSpec = findSectionHeader(npfIdx, globalHeaderRow);

  const rawDpk = extractSectionData(dpkIdx, dpkEnd, 'dpk', dpkSpec);
  const rawPby = extractSectionData(pbyIdx, pbyEnd, 'pby', pbySpec);
  const rawKol2 = extractSectionData(kol2Idx, kol2End, 'kol2', kol2Spec);
  const rawNpf = extractSectionData(npfIdx, npfEnd, 'npf', npfSpec);

  const dpkRecords = rawDpk.map((item, idx) => {
    const isLatest = idx === rawDpk.length - 1;
    const tabungan = Number(item.tabungan || 0);
    const giro = Number(item.giro || 0);
    const deposito = Number(item.deposito || 0);
    const casa = Number(item.casa !== undefined ? item.casa : tabungan + giro);
    const dpk = Number(item.dpk !== undefined ? item.dpk : tabungan + giro + deposito);
    const casa_percentage = dpk > 0 ? Math.round(((casa / dpk) * 100) * 100) / 100 : 0;

    return {
      period: item.period,
      date: item.date,
      dpk,
      tabungan,
      giro,
      deposito,
      casa,
      casa_percentage,
      target_dpk: isLatest && item.target_dpk !== undefined ? item.target_dpk : null,
      target_tabungan: isLatest && item.target_tabungan !== undefined ? item.target_tabungan : null,
      target_giro: isLatest && item.target_giro !== undefined ? item.target_giro : null,
      target_deposito: isLatest && item.target_deposito !== undefined ? item.target_deposito : null,
      target_casa: isLatest && item.target_casa !== undefined ? item.target_casa : null,
      tabungan_haji: 0,
      tabungan_bisnis: 0,
      tabungan_emas: 0,
      notes: isLatest ? `Import PDF (${item.period})` : `Baseline PDF (${item.period})`,
    };
  });

  const pbyRecords = rawPby.map((item, idx) => {
    const isLatest = idx === rawPby.length - 1;
    const griya = Number(item.griya || 0);
    const oto = Number(item.oto || 0);
    const mitraguna = Number(item.mitraguna || 0);
    const pensiun = Number(item.pensiun || 0);
    const cicil_emas = Number(item.cicil_emas || 0);
    const cfg = Number(item.cfg !== undefined ? item.cfg : griya + oto + mitraguna + pensiun);
    const pwg = Number(item.pwg !== undefined ? item.pwg : cicil_emas);
    const pby = Number(item.pby !== undefined ? item.pby : cfg + pwg);

    return {
      period: item.period,
      date: item.date,
      griya,
      griya_cair: Number(item.griya_cair || 0),
      griya_runoff: Number(item.griya_runoff || 0),
      oto,
      oto_cair: Number(item.oto_cair || 0),
      oto_runoff: Number(item.oto_runoff || 0),
      mitraguna,
      mitraguna_cair: Number(item.mitraguna_cair || 0),
      mitraguna_runoff: Number(item.mitraguna_runoff || 0),
      pensiun,
      pensiun_cair: Number(item.pensiun_cair || 0),
      pensiun_runoff: Number(item.pensiun_runoff || 0),
      cicil_emas,
      cicil_emas_cair: Number(item.cicil_emas_cair || 0),
      cicil_emas_runoff: Number(item.cicil_emas_runoff || 0),
      cfg,
      cfg_cair: Number(item.cfg_cair || 0),
      cfg_runoff: Number(item.cfg_runoff || 0),
      pwg,
      pwg_cair: Number(item.pwg_cair || 0),
      pwg_runoff: Number(item.pwg_runoff || 0),
      pby,
      pby_cair: Number(item.pby_cair || 0),
      pby_runoff: Number(item.pby_runoff || 0),
      target_cfg: isLatest && item.target_cfg !== undefined ? item.target_cfg : null,
      target_pwg: isLatest && item.target_pwg !== undefined ? item.target_pwg : null,
      target_pby: isLatest && item.target_pby !== undefined ? item.target_pby : null,
      target_griya: isLatest && item.target_griya !== undefined ? item.target_griya : null,
      target_oto: isLatest && item.target_oto !== undefined ? item.target_oto : null,
      target_mitraguna: isLatest && item.target_mitraguna !== undefined ? item.target_mitraguna : null,
      target_pensiun: isLatest && item.target_pensiun !== undefined ? item.target_pensiun : null,
      target_cicil_emas: isLatest && item.target_cicil_emas !== undefined ? item.target_cicil_emas : null,
      notes: isLatest ? `Import PDF (${item.period})` : `Baseline PDF (${item.period})`,
    };
  });

  const kol2Records = rawKol2.map((item, idx) => {
    const isLatest = idx === rawKol2.length - 1;
    const griya = Number(item.griya || 0);
    const oto = Number(item.oto || 0);
    const mitraguna = Number(item.mitraguna || 0);
    const pensiun = Number(item.pensiun || 0);
    const cicil_emas = Number(item.cicil_emas || 0);
    const cfg = Number(item.cfg !== undefined ? item.cfg : griya + oto + mitraguna + pensiun);
    const pwg = Number(item.pwg !== undefined ? item.pwg : cicil_emas);
    const kol2 = Number(item.kol2 !== undefined ? item.kol2 : cfg + pwg);

    return {
      period: item.period,
      date: item.date,
      griya,
      oto,
      mitraguna,
      pensiun,
      cicil_emas,
      cfg,
      pwg,
      kol2,
      notes: isLatest ? `Import PDF (${item.period})` : `Baseline PDF (${item.period})`,
    };
  });

  const npfRecords = rawNpf.map((item, idx) => {
    const isLatest = idx === rawNpf.length - 1;
    const griya = Number(item.griya || 0);
    const oto = Number(item.oto || 0);
    const mitraguna = Number(item.mitraguna || 0);
    const pensiun = Number(item.pensiun || 0);
    const cicil_emas = Number(item.cicil_emas || 0);
    const cfg = Number(item.cfg !== undefined ? item.cfg : griya + oto + mitraguna + pensiun);
    const pwg = Number(item.pwg !== undefined ? item.pwg : cicil_emas);
    const npf = Number(item.npf !== undefined ? item.npf : cfg + pwg);

    return {
      period: item.period,
      date: item.date,
      griya,
      oto,
      mitraguna,
      pensiun,
      cicil_emas,
      cfg,
      pwg,
      npf,
      notes: isLatest ? `Import PDF (${item.period})` : `Baseline PDF (${item.period})`,
    };
  });

  return {
    metadata: {
      area,
      branchName,
      dpkPeriod: dpkHeaderDate || dpkRecords[dpkRecords.length - 1]?.period || null,
      pbyPeriod: pbyHeaderDate || pbyRecords[pbyRecords.length - 1]?.period || null,
      periodsCount: Math.max(dpkRecords.length, pbyRecords.length, kol2Records.length, npfRecords.length),
    },
    dpkRecords,
    pbyRecords,
    kol2Records,
    npfRecords,
  };
}

module.exports = {
  parseDashboardPdfBuffer,
  normalizePeriodToken,
  toIsoDate,
};
