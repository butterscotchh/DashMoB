const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const uuidv4 = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

const BRANCH_INFO = {
  id: 'KCP-TEMPO-001',
  name: 'KCP Jakarta Tempo Pavillion 2',
  area: 'AREA JAKARTA SAHARJO',
};

const monthOrder = (period = '') => {
  if (period === 'Dec-24') return 1;
  if (period === 'Oct-25') return 2;
  if (period === 'Nov-25') return 3;
  if (period === '31-Dec') return 4;
  const parts = String(period).split('-');
  if (parts.length === 3) {
    const months = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const y = parseInt(parts[2], 10) || 2025;
    const m = months[parts[1]] || 1;
    const d = parseInt(parts[0], 10) || 1;
    return y * 10000 + m * 100 + d;
  }
  return 99999999;
};

function createMockDb() {
  const envAdminPass = process.env.ADMIN_PASSWORD;
  const hasEnvAdminPass = Boolean(
    envAdminPass &&
      envAdminPass.trim() &&
      envAdminPass !== 'your_password' &&
      envAdminPass !== 'your_admin_password'
  );
  const adminPasswordHash = hasEnvAdminPass ? bcrypt.hashSync(envAdminPass, 10) : null;
  let adminClaimed = hasEnvAdminPass;

  const db = {
    users: [
      {
        id: 1,
        employee_id: 'BSI-KCP-001',
        username: 'admin',
        password: adminPasswordHash,
        full_name: 'Admin Tempo Pavillion 2',
        email: 'admin@bsi-tempo.local',
        branch_code: BRANCH_INFO.id,
        position: 'Branch Manager',
        role: 'admin',
        is_active: 1,
        last_login: new Date().toISOString(),
        created_at: new Date('2025-01-01T08:00:00Z').toISOString(),
        updated_at: new Date('2025-01-01T08:00:00Z').toISOString(),
      },
    ],
    activity_logs: [
      {
        id: uuidv4(),
        action: 'login',
        username: 'admin',
        user_name: 'Admin Tempo Pavillion 2',
        user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        device_type: 'Desktop',
        status: 'success',
        details: JSON.stringify({ description: 'Initial session login' }),
        created_at: new Date().toISOString(),
      },
    ],
    dpk_data: [
      {
        id: 1,
        period: '31-Dec-2024',
        date: '2024-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        dpk: 245000,
        tabungan: 105000,
        giro: 45000,
        deposito: 95000,
        casa: 150000,
        casa_percentage: 61.22,
        target_dpk: 35000,
        target_tabungan: 18000,
        target_giro: 8000,
        target_deposito: 9000,
        target_casa: 26000,
        tabungan_haji: 28500,
        tabungan_bisnis: 42000,
        tabungan_emas: 14500,
        notes: 'Posisi akhir tahun 2024',
        created_by: 'admin',
        updated_at: '2024-12-31T17:00:00Z',
      },
      {
        id: 2,
        period: '31-Oct-2025',
        date: '2025-10-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        dpk: 268500,
        tabungan: 116000,
        giro: 51500,
        deposito: 101000,
        casa: 167500,
        casa_percentage: 62.38,
        target_dpk: 35000,
        target_tabungan: 18000,
        target_giro: 8000,
        target_deposito: 9000,
        target_casa: 26000,
        tabungan_haji: 31200,
        tabungan_bisnis: 46500,
        tabungan_emas: 16800,
        notes: 'Pertumbuhan CASA positif',
        created_by: 'admin',
        updated_at: '2025-10-31T17:00:00Z',
      },
      {
        id: 3,
        period: '30-Nov-2025',
        date: '2025-11-30',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        dpk: 276200,
        tabungan: 120500,
        giro: 53200,
        deposito: 102500,
        casa: 173700,
        casa_percentage: 62.89,
        target_dpk: 35000,
        target_tabungan: 18000,
        target_giro: 8000,
        target_deposito: 9000,
        target_casa: 26000,
        tabungan_haji: 32900,
        tabungan_bisnis: 48200,
        tabungan_emas: 17900,
        notes: 'Realisasi November 2025',
        created_by: 'admin',
        updated_at: '2025-11-30T17:00:00Z',
      },
      {
        id: 4,
        period: '31-Dec-2025',
        date: '2025-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        dpk: 284800,
        tabungan: 125400,
        giro: 55400,
        deposito: 104000,
        casa: 180800,
        casa_percentage: 63.48,
        target_dpk: 35000,
        target_tabungan: 18000,
        target_giro: 8000,
        target_deposito: 9000,
        target_casa: 26000,
        tabungan_haji: 34500,
        tabungan_bisnis: 50100,
        tabungan_emas: 19200,
        notes: 'Closing akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
    ],
    tabungan_data: [
      {
        id: 1,
        period: '31-Dec-2024',
        date: '2024-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        tabungan_haji: 28500,
        tabungan_bisnis: 42000,
        tabungan_emas: 14500,
        notes: 'Posisi akhir tahun 2024',
        created_by: 'admin',
        updated_at: '2024-12-31T17:00:00Z',
      },
      {
        id: 2,
        period: '31-Oct-2025',
        date: '2025-10-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        tabungan_haji: 31200,
        tabungan_bisnis: 46500,
        tabungan_emas: 16800,
        notes: 'Update Oktober 2025',
        created_by: 'admin',
        updated_at: '2025-10-31T17:00:00Z',
      },
      {
        id: 3,
        period: '30-Nov-2025',
        date: '2025-11-30',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        tabungan_haji: 32900,
        tabungan_bisnis: 48200,
        tabungan_emas: 17900,
        notes: 'Update November 2025',
        created_by: 'admin',
        updated_at: '2025-11-30T17:00:00Z',
      },
      {
        id: 4,
        period: '31-Dec-2025',
        date: '2025-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        tabungan_haji: 34500,
        tabungan_bisnis: 50100,
        tabungan_emas: 19200,
        notes: 'Closing akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
    ],
    pby_data: [
      {
        id: 1,
        period: '31-Dec-2024',
        date: '2024-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 82000, griya_cair: 2100, griya_runoff: 1200,
        oto: 24500, oto_cair: 900, oto_runoff: 550,
        mitraguna: 48000, mitraguna_cair: 1500, mitraguna_runoff: 950,
        pensiun: 31000, pensiun_cair: 800, pensiun_runoff: 450,
        cicil_emas: 15500, cicil_emas_cair: 1100, cicil_emas_runoff: 400,
        cfg: 185500, pwg: 15500, pby: 201000,
        cfg_cair: 5300, cfg_runoff: 3150,
        pwg_cair: 1100, pwg_runoff: 400,
        pby_cair: 6400, pby_runoff: 3550,
        target_cfg: 24000, target_pwg: 5000, target_pby: 29000,
        target_griya: 10000, target_oto: 3500, target_mitraguna: 6500,
        target_pensiun: 4000, target_cicil_emas: 5000,
        notes: 'Posisi akhir tahun 2024',
        created_by: 'admin',
        updated_at: '2024-12-31T17:00:00Z',
      },
      {
        id: 2,
        period: '31-Oct-2025',
        date: '2025-10-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 88500, griya_cair: 2400, griya_runoff: 1100,
        oto: 26800, oto_cair: 1050, oto_runoff: 500,
        mitraguna: 52400, mitraguna_cair: 1700, mitraguna_runoff: 900,
        pensiun: 33200, pensiun_cair: 900, pensiun_runoff: 420,
        cicil_emas: 18600, cicil_emas_cair: 1350, cicil_emas_runoff: 420,
        cfg: 200900, pwg: 18600, pby: 219500,
        cfg_cair: 6050, cfg_runoff: 2920,
        pwg_cair: 1350, pwg_runoff: 420,
        pby_cair: 7400, pby_runoff: 3340,
        target_cfg: 24000, target_pwg: 5000, target_pby: 29000,
        target_griya: 10000, target_oto: 3500, target_mitraguna: 6500,
        target_pensiun: 4000, target_cicil_emas: 5000,
        notes: 'Realisasi Oktober 2025',
        created_by: 'admin',
        updated_at: '2025-10-31T17:00:00Z',
      },
      {
        id: 3,
        period: '30-Nov-2025',
        date: '2025-11-30',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 90800, griya_cair: 2600, griya_runoff: 1150,
        oto: 27600, oto_cair: 1100, oto_runoff: 510,
        mitraguna: 53900, mitraguna_cair: 1850, mitraguna_runoff: 920,
        pensiun: 34100, pensiun_cair: 950, pensiun_runoff: 430,
        cicil_emas: 19900, cicil_emas_cair: 1500, cicil_emas_runoff: 450,
        cfg: 206400, pwg: 19900, pby: 226300,
        cfg_cair: 6500, cfg_runoff: 3010,
        pwg_cair: 1500, pwg_runoff: 450,
        pby_cair: 8000, pby_runoff: 3460,
        target_cfg: 24000, target_pwg: 5000, target_pby: 29000,
        target_griya: 10000, target_oto: 3500, target_mitraguna: 6500,
        target_pensiun: 4000, target_cicil_emas: 5000,
        notes: 'Realisasi November 2025',
        created_by: 'admin',
        updated_at: '2025-11-30T17:00:00Z',
      },
      {
        id: 4,
        period: '31-Dec-2025',
        date: '2025-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 93200, griya_cair: 2900, griya_runoff: 1180,
        oto: 28400, oto_cair: 1200, oto_runoff: 520,
        mitraguna: 55600, mitraguna_cair: 2050, mitraguna_runoff: 940,
        pensiun: 35200, pensiun_cair: 1050, pensiun_runoff: 440,
        cicil_emas: 21200, cicil_emas_cair: 1650, cicil_emas_runoff: 460,
        cfg: 212400, pwg: 21200, pby: 233600,
        cfg_cair: 7200, cfg_runoff: 3080,
        pwg_cair: 1650, pwg_runoff: 460,
        pby_cair: 8850, pby_runoff: 3540,
        target_cfg: 24000, target_pwg: 5000, target_pby: 29000,
        target_griya: 10000, target_oto: 3500, target_mitraguna: 6500,
        target_pensiun: 4000, target_cicil_emas: 5000,
        notes: 'Closing akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
    ],
    kol2_data: [
      {
        id: 1,
        period: '31-Dec-2024',
        date: '2024-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 1850, oto: 620, mitraguna: 940, pensiun: 310, cicil_emas: 180,
        cfg: 3720, pwg: 180, kol2: 3900,
        notes: 'Kolektibilitas 2 akhir 2024',
        created_by: 'admin',
        updated_at: '2024-12-31T17:00:00Z',
      },
      {
        id: 2,
        period: '31-Oct-2025',
        date: '2025-10-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 1720, oto: 580, mitraguna: 890, pensiun: 290, cicil_emas: 160,
        cfg: 3480, pwg: 160, kol2: 3640,
        notes: 'Penurunan Kol.2 Oktober',
        created_by: 'admin',
        updated_at: '2025-10-31T17:00:00Z',
      },
      {
        id: 3,
        period: '30-Nov-2025',
        date: '2025-11-30',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 1650, oto: 540, mitraguna: 840, pensiun: 270, cicil_emas: 150,
        cfg: 3300, pwg: 150, kol2: 3450,
        notes: 'Penurunan Kol.2 November',
        created_by: 'admin',
        updated_at: '2025-11-30T17:00:00Z',
      },
      {
        id: 4,
        period: '31-Dec-2025',
        date: '2025-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 1540, oto: 510, mitraguna: 790, pensiun: 250, cicil_emas: 140,
        cfg: 3090, pwg: 140, kol2: 3230,
        notes: 'Closing Kol.2 akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
    ],
    npf_data: [
      {
        id: 1,
        period: '31-Dec-2024',
        date: '2024-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 920, oto: 340, mitraguna: 480, pensiun: 150, cicil_emas: 90,
        cfg: 1890, pwg: 90, npf: 1980,
        notes: 'NPF akhir 2024',
        created_by: 'admin',
        updated_at: '2024-12-31T17:00:00Z',
      },
      {
        id: 2,
        period: '31-Oct-2025',
        date: '2025-10-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 860, oto: 310, mitraguna: 450, pensiun: 140, cicil_emas: 85,
        cfg: 1760, pwg: 85, npf: 1845,
        notes: 'NPF Oktober 2025',
        created_by: 'admin',
        updated_at: '2025-10-31T17:00:00Z',
      },
      {
        id: 3,
        period: '30-Nov-2025',
        date: '2025-11-30',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 810, oto: 290, mitraguna: 420, pensiun: 130, cicil_emas: 75,
        cfg: 1650, pwg: 75, npf: 1725,
        notes: 'NPF November 2025',
        created_by: 'admin',
        updated_at: '2025-11-30T17:00:00Z',
      },
      {
        id: 4,
        period: '31-Dec-2025',
        date: '2025-12-31',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 760, oto: 270, mitraguna: 390, pensiun: 120, cicil_emas: 70,
        cfg: 1540, pwg: 70, npf: 1610,
        notes: 'Closing NPF akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
    ],
  };

  let nextId = 100;

  async function execute(rawSql, params = []) {
    const sql = rawSql.replace(/\s+/g, ' ').trim();
    const lower = sql.toLowerCase();

    if (lower.startsWith('select 1')) {
      return [[{ status: 1 }], []];
    }

    // ---- USERS ----
    if (lower.includes('from users')) {
      if (lower.includes("where username = ? and role = 'admin'")) {
        const rows = db.users.filter((u) => u.username === params[0] && u.role === 'admin');
        return [rows.map((u) => ({ ...u })), []];
      }
      if (lower.includes('where username = ? and id != ?')) {
        const rows = db.users.filter((u) => u.username === params[0] && u.id !== params[1]);
        return [rows.map((u) => ({ id: u.id })), []];
      }
      if (lower.includes('where id = ?')) {
        const rows = db.users.filter((u) => u.id === params[0]);
        return [rows.map((u) => ({ ...u })), []];
      }
      return [db.users.map((u) => ({ ...u })), []];
    }

    if (lower.startsWith('update users set')) {
      const id = params[params.length - 1];
      const user = db.users.find((u) => u.id === id);
      if (user) {
        if (lower.includes('last_login = now()')) {
          user.last_login = new Date().toISOString();
        } else if (lower.includes('full_name = ?, username = ?')) {
          user.full_name = params[0];
          user.username = params[1];
          user.updated_at = new Date().toISOString();
        } else if (lower.includes('password = ?')) {
          user.password = params[0];
          user.updated_at = new Date().toISOString();
        }
      }
      return [{ affectedRows: user ? 1 : 0 }, []];
    }

    // ---- ACTIVITY LOGS ----
    if (lower.startsWith('insert into activity_logs')) {
      const hasDetails = lower.includes('details');
      db.activity_logs.unshift({
        id: params[0],
        action: params[1],
        username: params[2],
        user_name: params[3],
        user_agent: params[4],
        device_type: params[5],
        status: params[6],
        details: hasDetails ? params[7] : null,
        created_at: new Date().toISOString(),
      });
      return [{ affectedRows: 1 }, []];
    }

    if (lower.includes('from activity_logs')) {
      let filtered = [...db.activity_logs];

      if (lower.includes('where username = ?')) {
        const uname = params[0];
        const limit = parseInt(params[1], 10) || 20;
        const offset = parseInt(params[2], 10) || 0;
        filtered = filtered.filter((l) => l.username === uname);
        return [filtered.slice(offset, offset + limit), []];
      }

      if (lower.includes('group by')) {
        const counts = new Map();
        for (const log of filtered) {
          let key = log.action;
          let obj = { action: log.action };
          if (lower.includes('group by username, user_name')) {
            key = `${log.username}|${log.user_name}`;
            obj = { username: log.username, user_name: log.user_name };
          } else if (lower.includes('group by status')) {
            key = log.status;
            obj = { status: log.status };
          }
          const cur = counts.get(key) || { ...obj, count: 0 };
          cur.count += 1;
          counts.set(key, cur);
        }
        return [Array.from(counts.values()).sort((a, b) => b.count - a.count), []];
      }

      if (lower.includes('count(distinct username)')) {
        const set = new Set(filtered.map((l) => l.username));
        return [[{ unique_users: set.size }], []];
      }

      if (lower.includes('count(*) as total')) {
        return [[{ total: filtered.length }], []];
      }

      // Paginated select
      const limit = parseInt(params[params.length - 2], 10) || 50;
      const offset = parseInt(params[params.length - 1], 10) || 0;
      return [filtered.slice(offset, offset + limit), []];
    }

    // ---- GENERIC TABLE HANDLERS ----
    const tables = ['dpk_data', 'pby_data', 'kol2_data', 'npf_data', 'tabungan_data'];
    for (const table of tables) {
      if (!lower.includes(table)) continue;

      if (lower.startsWith(`select id from ${table}`)) {
        const period = params[0];
        const branchId = params[1];
        const found = db[table].filter(
          (r) => r.period === period && (!branchId || r.branch_id === branchId)
        );
        return [found.map((r) => ({ id: r.id })), []];
      }

      if (lower.startsWith('select') && lower.includes(`from ${table}`)) {
        let rows = [...db[table]];
        if (lower.includes('where branch_id = ? and period = ?')) {
          rows = rows.filter((r) => r.branch_id === params[0] && r.period === params[1]);
        } else if (lower.includes('where period = ?')) {
          rows = rows.filter((r) => r.period === params[0]);
        } else if (lower.includes('where branch_id = ?')) {
          rows = rows.filter((r) => r.branch_id === params[0]);
        }
        rows.sort((a, b) => monthOrder(a.period) - monthOrder(b.period));
        return [rows.map((r) => ({ ...r })), []];
      }

      if (lower.startsWith(`delete from ${table}`)) {
        const before = db[table].length;
        if (lower.includes('where branch_id = ? and period = ?')) {
          db[table] = db[table].filter(
            (r) => !(r.branch_id === params[0] && r.period === params[1])
          );
        } else {
          db[table] = db[table].filter((r) => r.period !== params[0]);
        }
        return [{ affectedRows: before - db[table].length }, []];
      }

      if (lower.startsWith(`insert into ${table}`)) {
        const colMatch = sql.match(/\(([^)]+)\)\s*values/i);
        const cols = colMatch
          ? colMatch[1].split(',').map((c) => c.trim())
          : [];
        const record = { id: ++nextId, updated_at: new Date().toISOString() };
        cols.forEach((col, idx) => {
          record[col] = params[idx];
        });
        db[table].push(record);
        return [{ insertId: record.id, affectedRows: 1 }, []];
      }

      if (lower.startsWith(`update ${table} set`)) {
        const setMatch = sql.match(/set\s+([\s\S]+?)\s+where\s+/i);
        const setParts = setMatch ? setMatch[1].split(',').map((s) => s.trim()) : [];
        let paramIdx = 0;
        const updates = {};
        for (const part of setParts) {
          const [col, valExpr] = part.split('=').map((s) => s.trim());
          if (valExpr === '?') {
            updates[col] = params[paramIdx++];
          } else if (valExpr && (valExpr.toLowerCase().includes('now') || valExpr.toLowerCase().includes('current_timestamp'))) {
            updates[col] = new Date().toISOString();
          }
        }
        const period = params[paramIdx++];
        const branchId = params[paramIdx];
        let affected = 0;
        for (const row of db[table]) {
          if (row.period === period && (!branchId || row.branch_id === branchId)) {
            Object.assign(row, updates);
            affected += 1;
          }
        }
        return [{ affectedRows: affected }, []];
      }
    }

    return [[], []];
  }

  function isSetupRequired() {
    return !adminClaimed;
  }

  function claimAdmin({ username, full_name, password }) {
    if (adminClaimed) {
      throw new Error('Akun admin sudah diaktifkan');
    }
    const admin = db.users[0];
    const cleanUsername = String(username || '').trim();
    const cleanName = String(full_name || '').trim() || admin.full_name;
    if (!cleanUsername || !password || String(password).length < 6) {
      throw new Error('Username wajib diisi dan password minimal 6 karakter');
    }
    admin.username = cleanUsername;
    admin.full_name = cleanName;
    admin.password = bcrypt.hashSync(String(password), 10);
    admin.updated_at = new Date().toISOString();
    admin.last_login = new Date().toISOString();
    adminClaimed = true;

    const { password: _omitted, ...safeUser } = admin;
    return safeUser;
  }

  return {
    execute,
    query: execute,
    isSetupRequired,
    claimAdmin,
  };
}

module.exports = { createMockDb };
