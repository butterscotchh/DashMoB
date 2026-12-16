const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const uuidv4 = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

const BRANCH_INFO = {
  id: 'KCP-TEMPO-001',
  name: 'KCP Jakarta Tempo Pavillion 2',
  area: 'AREA JAKARTA SAHARJO',
};

const monthOrder = (period = '') => {
  if (period === 'Dec-24') return 20241231;
  if (period === 'Oct-25') return 20251031;
  if (period === 'Nov-25') return 20251130;
  if (period === '31-Dec') return 20251231;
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
        dpk: 389125,
        tabungan: 168107,
        giro: 107073,
        deposito: 113945,
        casa: 275180,
        casa_percentage: 70.72,
        target_dpk: null,
        target_tabungan: null,
        target_giro: null,
        target_deposito: null,
        target_casa: null,
        tabungan_haji: 42500,
        tabungan_bisnis: 58200,
        tabungan_emas: 18400,
        notes: 'Posisi akhir tahun 2024 (PDF 31 Des 2025)',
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
        dpk: 294597,
        tabungan: 151349,
        giro: 27033,
        deposito: 116215,
        casa: 178382,
        casa_percentage: 60.55,
        target_dpk: 44409,
        target_tabungan: 20272,
        target_giro: 24137,
        target_deposito: 0,
        target_casa: 44409,
        tabungan_haji: 39800,
        tabungan_bisnis: 51400,
        tabungan_emas: 19600,
        notes: 'Realisasi Oktober 2025 (PDF 31 Des 2025)',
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
        dpk: 341457,
        tabungan: 154425,
        giro: 36874,
        deposito: 150157,
        casa: 191299,
        casa_percentage: 56.02,
        target_dpk: 44409,
        target_tabungan: 20272,
        target_giro: 24137,
        target_deposito: 0,
        target_casa: 44409,
        tabungan_haji: 40900,
        tabungan_bisnis: 53100,
        tabungan_emas: 20400,
        notes: 'Realisasi November 2025 (PDF 31 Des 2025)',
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
        dpk: 400410,
        tabungan: 171066,
        giro: 80966,
        deposito: 148378,
        casa: 252032,
        casa_percentage: 62.94,
        target_dpk: 44409,
        target_tabungan: 20272,
        target_giro: 24137,
        target_deposito: 0,
        target_casa: 44409,
        tabungan_haji: 44200,
        tabungan_bisnis: 59800,
        tabungan_emas: 22100,
        notes: 'Closing akhir tahun 2025 (PDF 31 Des 2025)',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
      {
        id: 5,
        period: '07-Jan-2026',
        date: '2026-01-07',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        dpk: 424431,
        tabungan: 166836,
        giro: 108347,
        deposito: 149249,
        casa: 275183,
        casa_percentage: 64.84,
        target_dpk: 8200,
        target_tabungan: 3000,
        target_giro: 2700,
        target_deposito: 2500,
        target_casa: 5700,
        tabungan_haji: 43800,
        tabungan_bisnis: 58500,
        tabungan_emas: 22600,
        notes: 'Posisi 07 Jan 2026 (PDF 07-08 Jan 2026)',
        created_by: 'admin',
        updated_at: '2026-01-07T17:00:00Z',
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
        tabungan_haji: 42500,
        tabungan_bisnis: 58200,
        tabungan_emas: 18400,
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
        tabungan_haji: 39800,
        tabungan_bisnis: 51400,
        tabungan_emas: 19600,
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
        tabungan_haji: 40900,
        tabungan_bisnis: 53100,
        tabungan_emas: 20400,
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
        tabungan_haji: 44200,
        tabungan_bisnis: 59800,
        tabungan_emas: 22100,
        notes: 'Closing akhir tahun 2025',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
      {
        id: 5,
        period: '07-Jan-2026',
        date: '2026-01-07',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        tabungan_haji: 43800,
        tabungan_bisnis: 58500,
        tabungan_emas: 22600,
        notes: 'Posisi 07 Jan 2026',
        created_by: 'admin',
        updated_at: '2026-01-07T17:00:00Z',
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
        griya: 84480, griya_cair: 0, griya_runoff: 0,
        oto: 9481, oto_cair: 0, oto_runoff: 0,
        mitraguna: 15140, mitraguna_cair: 0, mitraguna_runoff: 0,
        pensiun: 160, pensiun_cair: 0, pensiun_runoff: 0,
        cicil_emas: 1517, cicil_emas_cair: 0, cicil_emas_runoff: 0,
        cfg: 109262, pwg: 1517, pby: 110779,
        cfg_cair: 0, cfg_runoff: 0,
        pwg_cair: 0, pwg_runoff: 0,
        pby_cair: 0, pby_runoff: 0,
        target_cfg: null, target_pwg: null, target_pby: null,
        target_griya: null, target_oto: null, target_mitraguna: null,
        target_pensiun: null, target_cicil_emas: null,
        notes: 'Posisi akhir tahun 2024 (PDF 31 Des 2025)',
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
        griya: 101285, griya_cair: 0, griya_runoff: 0,
        oto: 10592, oto_cair: 0, oto_runoff: 0,
        mitraguna: 16051, mitraguna_cair: 0, mitraguna_runoff: 0,
        pensiun: 139, pensiun_cair: 0, pensiun_runoff: 0,
        cicil_emas: 4781, cicil_emas_cair: 0, cicil_emas_runoff: 0,
        cfg: 128067, pwg: 4781, pby: 132848,
        cfg_cair: 0, cfg_runoff: 0,
        pwg_cair: 0, pwg_runoff: 0,
        pby_cair: 0, pby_runoff: 0,
        target_cfg: 29895, target_pwg: 13353, target_pby: 43248,
        target_griya: 20255, target_oto: 2989, target_mitraguna: 6153,
        target_pensiun: 499, target_cicil_emas: 13353,
        notes: 'Realisasi Oktober 2025 (PDF 31 Des 2025)',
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
        griya: 101806, griya_cair: 0, griya_runoff: 0,
        oto: 10544, oto_cair: 0, oto_runoff: 0,
        mitraguna: 16443, mitraguna_cair: 0, mitraguna_runoff: 0,
        pensiun: 137, pensiun_cair: 0, pensiun_runoff: 0,
        cicil_emas: 5153, cicil_emas_cair: 0, cicil_emas_runoff: 0,
        cfg: 128929, pwg: 5153, pby: 134082,
        cfg_cair: 0, cfg_runoff: 0,
        pwg_cair: 0, pwg_runoff: 0,
        pby_cair: 0, pby_runoff: 0,
        target_cfg: 29895, target_pwg: 13353, target_pby: 43248,
        target_griya: 20255, target_oto: 2989, target_mitraguna: 6153,
        target_pensiun: 499, target_cicil_emas: 13353,
        notes: 'Realisasi November 2025 (PDF 31 Des 2025)',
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
        griya: 100838, griya_cair: 0, griya_runoff: 967,
        oto: 10281, oto_cair: 0, oto_runoff: 263,
        mitraguna: 16738, mitraguna_cair: 430, mitraguna_runoff: 135,
        pensiun: 135, pensiun_cair: 0, pensiun_runoff: 2,
        cicil_emas: 5663, cicil_emas_cair: 785, cicil_emas_runoff: 275,
        cfg: 127992, pwg: 5663, pby: 133656,
        cfg_cair: 430, cfg_runoff: 1367,
        pwg_cair: 785, pwg_runoff: 275,
        pby_cair: 1215, pby_runoff: 1642,
        target_cfg: 29895, target_pwg: 13353, target_pby: 43248,
        target_griya: 20255, target_oto: 2989, target_mitraguna: 6153,
        target_pensiun: 499, target_cicil_emas: 13353,
        notes: 'Closing akhir tahun 2025 (PDF 31 Des 2025)',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
      {
        id: 5,
        period: '08-Jan-2026',
        date: '2026-01-08',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 100842, griya_cair: 0, griya_runoff: 6,
        oto: 10168, oto_cair: 0, oto_runoff: 113,
        mitraguna: 16588, mitraguna_cair: 0, mitraguna_runoff: 153,
        pensiun: 133, pensiun_cair: 0, pensiun_runoff: 2,
        cicil_emas: 6028, cicil_emas_cair: 462, cicil_emas_runoff: 99,
        cfg: 127731, pwg: 6028, pby: 133759,
        cfg_cair: 0, cfg_runoff: 273,
        pwg_cair: 462, pwg_runoff: 99,
        pby_cair: 462, pby_runoff: 373,
        target_cfg: 5205, target_pwg: 1500, target_pby: 6705,
        target_griya: 2326, target_oto: 713, target_mitraguna: 1787,
        target_pensiun: 379, target_cicil_emas: 1500,
        notes: 'Posisi 08 Jan 2026 (PDF 07-08 Jan 2026)',
        created_by: 'admin',
        updated_at: '2026-01-08T17:00:00Z',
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
        griya: 218, oto: 0, mitraguna: 22, pensiun: 0, cicil_emas: 0,
        cfg: 240, pwg: 0, kol2: 240,
        notes: 'Kolektibilitas 2 akhir 2024 (PDF 31 Des 2025)',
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
        griya: 0, oto: 50, mitraguna: 0, pensiun: 0, cicil_emas: 0,
        cfg: 50, pwg: 0, kol2: 50,
        notes: 'Kol.2 Oktober 2025 (PDF 31 Des 2025)',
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
        griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 0,
        cfg: 0, pwg: 0, kol2: 0,
        notes: 'Kol.2 November 2025 (PDF 31 Des 2025)',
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
        griya: 0, oto: 0, mitraguna: 0, pensiun: 0, cicil_emas: 37,
        cfg: 0, pwg: 37, kol2: 37,
        notes: 'Closing Kol.2 akhir tahun 2025 (PDF 31 Des 2025)',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
      {
        id: 5,
        period: '08-Jan-2026',
        date: '2026-01-08',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 1401, oto: 869, mitraguna: 0, pensiun: 0, cicil_emas: 98,
        cfg: 2270, pwg: 98, kol2: 2368,
        notes: 'Kol.2 posisi 08 Jan 2026 (PDF 07-08 Jan 2026)',
        created_by: 'admin',
        updated_at: '2026-01-08T17:00:00Z',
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
        griya: 0, oto: 0, mitraguna: 17, pensiun: 0, cicil_emas: 0,
        cfg: 17, pwg: 0, npf: 17,
        notes: 'NPF akhir 2024 (PDF 31 Des 2025)',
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
        griya: 2191, oto: 0, mitraguna: 23, pensiun: 0, cicil_emas: 0,
        cfg: 2213, pwg: 0, npf: 2213,
        notes: 'NPF Oktober 2025 (PDF 31 Des 2025)',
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
        griya: 2190, oto: 0, mitraguna: 23, pensiun: 0, cicil_emas: 0,
        cfg: 2213, pwg: 0, npf: 2213,
        notes: 'NPF November 2025 (PDF 31 Des 2025)',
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
        griya: 2185, oto: 0, mitraguna: 23, pensiun: 0, cicil_emas: 0,
        cfg: 2208, pwg: 0, npf: 2208,
        notes: 'Closing NPF akhir tahun 2025 (PDF 31 Des 2025)',
        created_by: 'admin',
        updated_at: '2025-12-31T17:00:00Z',
      },
      {
        id: 5,
        period: '08-Jan-2026',
        date: '2026-01-08',
        branch_id: BRANCH_INFO.id,
        branch_name: BRANCH_INFO.name,
        area: BRANCH_INFO.area,
        griya: 2185, oto: 0, mitraguna: 23, pensiun: 0, cicil_emas: 0,
        cfg: 2207, pwg: 0, npf: 2207,
        notes: 'NPF posisi 08 Jan 2026 (PDF 07-08 Jan 2026)',
        created_by: 'admin',
        updated_at: '2026-01-08T17:00:00Z',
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
        } else if (lower.includes('where branch_id = ?')) {
          db[table] = db[table].filter((r) => r.branch_id !== params[0]);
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
