import type {
  AppUserPublic,
  ObjectiveTP,
  Question,
  SchoolSettings,
  ScoreRecord,
  StaffRole,
  StudentPublic,
} from '../src/types.ts';

export interface StoredStudent extends StudentPublic {
  passwordHash: string;
}

export interface StoredUser extends AppUserPublic {
  passwordHash: string;
}

export interface ClassroomData {
  users: StoredUser[];
  students: StoredStudent[];
  scores: ScoreRecord[];
  objectives: ObjectiveTP[];
  questions: Question[];
  settings: SchoolSettings;
}

const SHEET_TABS = {
  USERS: 'Users',
  SISWA: 'Siswa',
  NILAI: 'Nilai',
  MAPEL_TP: 'Mapel_TP_KKTP',
  BANK_SOAL: 'BankSoal',
  PENGATURAN: 'Pengaturan',
} as const;

const HEADERS = {
  USERS: [
    'id',
    'username',
    'passwordHash',
    'role',
    'nama',
    'nip',
    'jabatan',
    'mapel',
    'fotoUrl',
    'aktif',
    'dibuatPada',
  ],
  SISWA: [
    'id',
    'username',
    'passwordHash',
    'nama',
    'nisn',
    'kelas',
    'avatar',
    'poin',
    'streak',
    'terakhirLatihan',
    'aktif',
    'fotoUrl',
    'tempatTanggalLahir',
    'jenisKelamin',
    'namaOrangTua',
    'alamat',
  ],
  NILAI: [
    'id',
    'studentId',
    'namaSiswa',
    'kelas',
    'mode',
    'mapel',
    'tpKode',
    'skor',
    'benar',
    'salah',
    'totalSoal',
    'durasiDetik',
    'tanggal',
    'waktu',
  ],
  MAPEL_TP: ['id', 'mapel', 'kodeTP', 'elemen', 'tujuanPembelajaran', 'kktp', 'kkm'],
  BANK_SOAL: [
    'id',
    'mapel',
    'kodeTP',
    'tingkat',
    'pertanyaan',
    'opsiA',
    'opsiB',
    'opsiC',
    'opsiD',
    'jawabanBenar',
    'pembahasan',
    'stimulasiTeks',
    'gambarSoal',
    'gambarOpsiA',
    'gambarOpsiB',
    'gambarOpsiC',
    'gambarOpsiD',
  ],
  PENGATURAN: ['key', 'value'],
};

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export function isValidSpreadsheetId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{20,80}$/.test(id);
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,80})/);
  if (match?.[1]) return match[1];
  if (isValidSpreadsheetId(trimmed)) return trimmed;
  return null;
}

async function sheetsFetch(url: string, accessToken: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const status = res.status;
    let rawMessage = `Google Sheets API error (${status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) {
        rawMessage = String(parsed.error.message);
      }
    } catch {
      // keep default message
    }
    const lower = rawMessage.toLowerCase();
    let message = rawMessage;
    if (status === 401 || lower.includes('invalid authentication credentials')) {
      message = 'Sesi Google Sheets berakhir. Silakan klik Sign in with Google ulang.';
    } else if (status === 403 && lower.includes('insufficient')) {
      message = 'Izin akses Google Sheets belum dicentang. Klik Hubungkan Ulang Google dan centang izin Google Sheets.';
    } else if (status === 403 && (lower.includes('has not been used') || lower.includes('disabled'))) {
      message = 'Google Sheets API belum diaktifkan di Google Cloud Console proyek ini.';
    } else if (status === 403) {
      message = 'Akun Google ini tidak memiliki akses edit ke spreadsheet tersebut. Pastikan Anda login dengan akun pemilik atau editor.';
    } else if (status === 404) {
      message = 'Spreadsheet tidak ditemukan. Periksa kembali URL atau ID Google Sheets Anda.';
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = status;
    throw err;
  }
  return res.json();
}

export async function createDatabaseSpreadsheet(
  accessToken: string,
  title: string,
  initialData: ClassroomData
): Promise<{ spreadsheetId: string; spreadsheetTitle: string; spreadsheetUrl: string }> {
  const safeTitle = title.trim().slice(0, 120) || 'Database Si Mul TKA';
  const createBody = {
    properties: { title: safeTitle },
    sheets: [
      { properties: { title: SHEET_TABS.USERS, gridProperties: { rowCount: 200, columnCount: 14, frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.SISWA, gridProperties: { rowCount: 500, columnCount: 18, frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.NILAI, gridProperties: { rowCount: 2000, columnCount: 16, frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.MAPEL_TP, gridProperties: { rowCount: 200, columnCount: 10, frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.BANK_SOAL, gridProperties: { rowCount: 1000, columnCount: 20, frozenRowCount: 1 } } },
      { properties: { title: SHEET_TABS.PENGATURAN, gridProperties: { rowCount: 50, columnCount: 4, frozenRowCount: 1 } } },
    ],
  };

  const created = await sheetsFetch(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const spreadsheetId = String(created.spreadsheetId);
  const spreadsheetTitle = String(created.properties?.title || safeTitle);
  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  const sheetIds: number[] = (created.sheets || []).map((s: { properties?: { sheetId?: number } }) =>
    Number(s.properties?.sheetId ?? 0)
  );
  if (sheetIds.length > 0) {
    await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: sheetIds.map((sheetId) => ({
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.11, green: 0.39, blue: 0.72 },
                textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        })),
      }),
    }).catch(() => {});
  }

  await writeAllDataToSheet(accessToken, spreadsheetId, initialData);
  return { spreadsheetId, spreadsheetTitle, spreadsheetUrl };
}

async function ensureRequiredTabs(accessToken: string, spreadsheetId: string): Promise<string> {
  const meta = await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
    accessToken
  );
  const existingTitles = new Set<string>(
    (meta.sheets || []).map((s: { properties?: { title?: string } }) => String(s.properties?.title || ''))
  );

  const missing = Object.values(SHEET_TABS).filter((name) => !existingTitles.has(name));
  if (missing.length > 0) {
    await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
        })),
      }),
    });
  }
  return String(meta.properties?.title || 'Database Si Mul TKA');
}

function toUserRows(users: StoredUser[]): (string | number | boolean)[][] {
  return [
    HEADERS.USERS,
    ...users.map((u) => [
      u.id,
      u.username,
      u.passwordHash,
      u.role,
      u.nama,
      u.nip,
      u.jabatan,
      u.mapel,
      u.fotoUrl || '',
      u.aktif ? 'TRUE' : 'FALSE',
      u.dibuatPada,
    ]),
  ];
}

function toStudentRows(students: StoredStudent[]): (string | number | boolean)[][] {
  return [
    HEADERS.SISWA,
    ...students.map((s) => [
      s.id,
      s.username,
      s.passwordHash,
      s.nama,
      s.nisn,
      s.kelas,
      s.avatar,
      s.poin,
      s.streak,
      s.terakhirLatihan,
      s.aktif ? 'TRUE' : 'FALSE',
      s.fotoUrl || '',
      s.tempatTanggalLahir || '',
      s.jenisKelamin || '',
      s.namaOrangTua || '',
      s.alamat || '',
    ]),
  ];
}

function toScoreRows(scores: ScoreRecord[]): (string | number)[][] {
  return [
    HEADERS.NILAI,
    ...scores.map((r) => [
      r.id,
      r.studentId,
      r.namaSiswa,
      r.kelas,
      r.mode,
      r.mapel,
      r.tpKode,
      r.skor,
      r.benar,
      r.salah,
      r.totalSoal,
      r.durasiDetik,
      r.tanggal,
      r.waktu,
    ]),
  ];
}

function toObjectiveRows(objectives: ObjectiveTP[]): (string | number)[][] {
  return [
    HEADERS.MAPEL_TP,
    ...objectives.map((o) => [
      o.id,
      o.mapel,
      o.kodeTP,
      o.elemen,
      o.tujuanPembelajaran,
      o.kktp,
      o.kkm,
    ]),
  ];
}

function toQuestionRows(questions: Question[]): string[][] {
  return [
    HEADERS.BANK_SOAL,
    ...questions.map((q) => [
      q.id,
      q.mapel,
      q.kodeTP,
      q.tingkat,
      q.pertanyaan,
      q.opsiA,
      q.opsiB,
      q.opsiC,
      q.opsiD,
      q.jawabanBenar,
      q.pembahasan,
      q.stimulasiTeks,
      q.gambarSoal || '',
      q.gambarOpsiA || '',
      q.gambarOpsiB || '',
      q.gambarOpsiC || '',
      q.gambarOpsiD || '',
    ]),
  ];
}

function toSettingsRows(settings: SchoolSettings): string[][] {
  return [
    HEADERS.PENGATURAN,
    ['namaSekolah', settings.namaSekolah || ''],
    ['npsn', settings.npsn || ''],
    ['logoUrl', settings.logoUrl || ''],
    ['alamatSekolah', settings.alamatSekolah || ''],
    ['kecamatan', settings.kecamatan || ''],
    ['kabupaten', settings.kabupaten || ''],
    ['provinsi', settings.provinsi || ''],
    ['kodePos', settings.kodePos || ''],
    ['teleponSekolah', settings.teleponSekolah || ''],
    ['emailSekolah', settings.emailSekolah || ''],
    ['kelasDefault', settings.kelasDefault || ''],
    ['namaGuru', settings.namaGuru || ''],
    ['nipGuru', settings.nipGuru || ''],
    ['namaKepalaSekolah', settings.namaKepalaSekolah || ''],
    ['nipKepalaSekolah', settings.nipKepalaSekolah || ''],
    ['tahunAjaran', settings.tahunAjaran || ''],
    ['semester', settings.semester || ''],
    ['kotaCetak', settings.kotaCetak || ''],
  ];
}

async function replaceTabValues(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  values: (string | number | boolean)[][]
) {
  const safeRange = encodeURIComponent(`${tabName}!A1:T`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${safeRange}:clear`,
    accessToken,
    { method: 'POST', body: '{}' }
  );
  const writeRange = encodeURIComponent(`${tabName}!A1`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${writeRange}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

export async function writeAllDataToSheet(
  accessToken: string,
  spreadsheetId: string,
  data: ClassroomData
) {
  await Promise.all([
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.USERS, toUserRows(data.users)),
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.SISWA, toStudentRows(data.students)),
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.NILAI, toScoreRows(data.scores)),
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.MAPEL_TP, toObjectiveRows(data.objectives)),
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.BANK_SOAL, toQuestionRows(data.questions)),
    replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.PENGATURAN, toSettingsRows(data.settings)),
  ]);
}

export async function syncUsersTab(accessToken: string, spreadsheetId: string, users: StoredUser[]) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.USERS, toUserRows(users));
}

export async function syncStudentsTab(accessToken: string, spreadsheetId: string, students: StoredStudent[]) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.SISWA, toStudentRows(students));
}

export async function syncScoresTab(accessToken: string, spreadsheetId: string, scores: ScoreRecord[]) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.NILAI, toScoreRows(scores));
}

export async function syncObjectivesTab(accessToken: string, spreadsheetId: string, objectives: ObjectiveTP[]) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.MAPEL_TP, toObjectiveRows(objectives));
}

export async function syncQuestionsTab(accessToken: string, spreadsheetId: string, questions: Question[]) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.BANK_SOAL, toQuestionRows(questions));
}

export async function syncSettingsTab(accessToken: string, spreadsheetId: string, settings: SchoolSettings) {
  await replaceTabValues(accessToken, spreadsheetId, SHEET_TABS.PENGATURAN, toSettingsRows(settings));
}

export async function loadDatabaseFromSheet(
  accessToken: string,
  spreadsheetId: string,
  fallbackDefaults: { settings: SchoolSettings; objectives: ObjectiveTP[]; questions: Question[] }
): Promise<{ title: string; data: ClassroomData }> {
  const title = await ensureRequiredTabs(accessToken, spreadsheetId);
  const ranges = Object.values(SHEET_TABS)
    .map((t) => `ranges=${encodeURIComponent(`${t}!A1:T`)}`)
    .join('&');
  const result = await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${ranges}`,
    accessToken
  );

  const valueRanges: { values?: string[][] }[] = result.valueRanges || [];
  const [userRows = [], siswaRows = [], nilaiRows = [], tpRows = [], soalRows = [], pengRows = []] =
    valueRanges.map((vr) => vr.values || []);

  const users: StoredUser[] = userRows
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: String(r[0]),
      username: String(r[1]).trim().toLowerCase(),
      passwordHash: String(r[2] || ''),
      role: (String(r[3]) === 'admin' ? 'admin' : 'guru') as StaffRole,
      nama: String(r[4] || r[1]),
      nip: String(r[5] || ''),
      jabatan: String(r[6] || ''),
      mapel: String(r[7] || ''),
      fotoUrl: String(r[8] || ''),
      aktif: String(r[9] || 'TRUE').toUpperCase() !== 'FALSE',
      dibuatPada: String(r[10] || ''),
    }));

  const students: StoredStudent[] = siswaRows
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: String(r[0]),
      username: String(r[1]).trim().toLowerCase(),
      passwordHash: String(r[2] || ''),
      nama: String(r[3] || r[1]),
      nisn: String(r[4] || ''),
      kelas: String(r[5] || 'VI-A'),
      avatar: String(r[6] || 'star'),
      poin: Number(r[7] || 0),
      streak: Number(r[8] || 0),
      terakhirLatihan: String(r[9] || ''),
      aktif: String(r[10] || 'TRUE').toUpperCase() !== 'FALSE',
      fotoUrl: String(r[11] || ''),
      tempatTanggalLahir: String(r[12] || ''),
      jenisKelamin: String(r[13] || ''),
      namaOrangTua: String(r[14] || ''),
      alamat: String(r[15] || ''),
    }));

  const scores: ScoreRecord[] = nilaiRows
    .slice(1)
    .filter((r) => r[0] && r[1])
    .map((r) => ({
      id: String(r[0]),
      studentId: String(r[1]),
      namaSiswa: String(r[2] || ''),
      kelas: String(r[3] || ''),
      mode: String(r[4] || 'Harian'),
      mapel: String(r[5] || 'Campuran'),
      tpKode: String(r[6] || ''),
      skor: Number(r[7] || 0),
      benar: Number(r[8] || 0),
      salah: Number(r[9] || 0),
      totalSoal: Number(r[10] || 0),
      durasiDetik: Number(r[11] || 0),
      tanggal: String(r[12] || ''),
      waktu: String(r[13] || ''),
    }));

  const objectives: ObjectiveTP[] = tpRows
    .slice(1)
    .filter((r) => r[0] && r[2])
    .map((r) => ({
      id: String(r[0]),
      mapel: String(r[1] || 'Matematika'),
      kodeTP: String(r[2]),
      elemen: String(r[3] || ''),
      tujuanPembelajaran: String(r[4] || ''),
      kktp: String(r[5] || ''),
      kkm: Number(r[6] || 75),
    }));

  const questions: Question[] = soalRows
    .slice(1)
    .filter((r) => r[0] && r[4])
    .map((r) => ({
      id: String(r[0]),
      mapel: String(r[1] || 'Matematika'),
      kodeTP: String(r[2] || ''),
      tingkat: (['Mudah', 'Sedang', 'Sulit'].includes(String(r[3])) ? String(r[3]) : 'Sedang') as Question['tingkat'],
      pertanyaan: String(r[4] || ''),
      opsiA: String(r[5] || ''),
      opsiB: String(r[6] || ''),
      opsiC: String(r[7] || ''),
      opsiD: String(r[8] || ''),
      jawabanBenar: (['A', 'B', 'C', 'D'].includes(String(r[9]).toUpperCase())
        ? String(r[9]).toUpperCase()
        : 'A') as Question['jawabanBenar'],
      pembahasan: String(r[10] || ''),
      stimulasiTeks: String(r[11] || ''),
      gambarSoal: String(r[12] || ''),
      gambarOpsiA: String(r[13] || ''),
      gambarOpsiB: String(r[14] || ''),
      gambarOpsiC: String(r[15] || ''),
      gambarOpsiD: String(r[16] || ''),
    }));

  const settings: SchoolSettings = { ...fallbackDefaults.settings };
  for (const row of pengRows.slice(1)) {
    const key = String(row[0] || '') as keyof SchoolSettings;
    if (key in settings && row[1] !== undefined) {
      settings[key] = String(row[1]);
    }
  }

  return {
    title,
    data: {
      users,
      students,
      scores,
      objectives: objectives.length > 0 ? objectives : fallbackDefaults.objectives,
      questions: questions.length > 0 ? questions : fallbackDefaults.questions,
      settings,
    },
  };
}
