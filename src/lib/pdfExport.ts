import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  LeaderboardEntry,
  ObjectiveTP,
  SchoolSettings,
  ScoreRecord,
  StudentPublic,
} from '../types.ts';
import { buildTpMastery, formatTanggalIndo } from './analytics.ts';
import { isSafeImageSrc } from './imageUtils.ts';

function getTodayIndo(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return formatTanggalIndo(`${y}-${m}-${d}`);
}

function cleanMathForPdf(text: string): string {
  return text
    .replace(/\$\$/g, '')
    .replace(/\$/g, '')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1/$2')
    .replace(/\\sqrt\[3\]\{([^}]+)\}/g, '∛($1)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\pi/g, 'π');
}

function getDataUrlImageFormat(src: string): 'JPEG' | 'PNG' | 'WEBP' {
  if (src.startsWith('data:image/png')) return 'PNG';
  if (src.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function drawSchoolLetterhead(doc: jsPDF, settings: SchoolSettings, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const logoSize = 20;
  const hasLogo = Boolean(settings.logoUrl && isSafeImageSrc(settings.logoUrl) && settings.logoUrl.startsWith('data:image/'));

  if (hasLogo && settings.logoUrl) {
    try {
      doc.addImage(settings.logoUrl, getDataUrlImageFormat(settings.logoUrl), 14, 10, logoSize, logoSize);
    } catch {
      // skip if image decode fails
    }
  }

  const centerX = hasLogo ? pageWidth / 2 + 6 : pageWidth / 2;
  doc.setTextColor(43, 36, 29);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(subtitle.toUpperCase(), centerX, 14.5, { align: 'center' });

  doc.setFontSize(13.5);
  doc.text((settings?.namaSekolah || 'SEKOLAH DASAR').toUpperCase(), centerX, 20.5, { align: 'center' });

  const addressParts = [
  settings?.alamatSekolah,
   settings?.kecamatan ? `Kec. ${settings?.kecamatan}` : '',
    settings?.kabupaten,
    settings?.provinsi,
    settings?.kodePos,
  ]
    .filter(Boolean)
    .join(', ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  if (addressParts) {
    doc.text(addressParts, centerX, 25.2, { align: 'center' });
  }
  const metaLine = [
    `NPSN: ${settings.npsn || '-'}`,
    settings.teleponSekolah ? `Telp: ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
    `T.A. ${settings.tahunAjaran} / ${settings.semester}`,
  ]
    .filter(Boolean)
    .join('  |  ');
  doc.text(metaLine, centerX, 29.2, { align: 'center' });

  doc.setDrawColor(43, 36, 29);
  doc.setLineWidth(0.75);
  doc.line(14, 32.5, pageWidth - 14, 32.5);
  doc.setLineWidth(0.25);
  doc.line(14, 33.8, pageWidth - 14, 33.8);
}

export function exportLegerPdf(
  settings: SchoolSettings,
  leaderboard: LeaderboardEntry[],
  students: StudentPublic[],
  objectives: ObjectiveTP[]
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const avgKkm =
    objectives.length > 0
      ? Math.round(objectives.reduce((a, o) => a + o.kkm, 0) / objectives.length)
      : 75;

  drawSchoolLetterhead(doc, settings, `Leger Nilai Latihan TKA SD — Kelas ${settings.kelasDefault || '-'}`);

  const studentById = new Map(students.map((s) => [s.id, s]));

  const rows = leaderboard.map((e, i) => {
    const std = studentById.get(e.studentId);
    const status =
      e.jumlahLatihan === 0
        ? 'Belum Latihan'
        : e.rataRata >= avgKkm
          ? 'Tercapai KKTP'
          : 'Perlu Bimbingan';
    return [
      String(i + 1),
      std?.nisn || '-',
      e.nama,
      e.kelas,
      e.nilaiMatematika !== null ? e.nilaiMatematika.toFixed(1) : '-',
      e.nilaiBahasa !== null ? e.nilaiBahasa.toFixed(1) : '-',
      e.jumlahLatihan > 0 ? e.rataRata.toFixed(1) : '-',
      String(e.jumlahLatihan),
      String(e.poin),
      `${e.streak} hr`,
      String(e.rank),
      status,
    ];
  });

  autoTable(doc, {
    startY: 38,
    head: [[
      'No',
      'NISN',
      'Nama Siswa',
      'Kelas',
      'Matematika',
      'B. Indonesia',
      'Rata-rata',
      'Latihan',
      'Poin',
      'Streak',
      'Rank',
      'Ketercapaian',
    ]],
    body: rows.length > 0 ? rows : [['-', '-', 'Belum ada data siswa terdaftar', '-', '-', '-', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [43, 36, 29], lineColor: [180, 170, 155] },
    headStyles: { fillColor: [29, 99, 184], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 24 },
      2: { cellWidth: 50 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'center', cellWidth: 22 },
      5: { halign: 'center', cellWidth: 22 },
      6: { halign: 'center', cellWidth: 20, fontStyle: 'bold' },
      7: { halign: 'center', cellWidth: 16 },
      8: { halign: 'center', cellWidth: 16 },
      9: { halign: 'center', cellWidth: 16 },
      10: { halign: 'center', cellWidth: 13 },
      11: { halign: 'center', cellWidth: 32 },
    },
  });

  const finalY = ((doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 12;
  const sigY = Math.min(finalY, 168);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'italic');
  doc.text(`Acuan rata-rata KKM kelas: ${avgKkm}. Dicetak otomatis dari Aplikasi Si Mul TKA.`, 14, sigY - 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Mengetahui,', 30, sigY + 4);
  doc.text('Kepala Sekolah', 30, sigY + 9);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaKepalaSekolah || '_____________________', 30, sigY + 26);
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${settings.nipKepalaSekolah || '-'}`, 30, sigY + 31);

  const rightX = pageWidth - 82;
  doc.text(`${settings.kotaCetak || 'Indonesia'}, ${getTodayIndo()}`, rightX, sigY + 4);
  doc.text(`Guru Kelas ${settings.kelasDefault || ''}`, rightX, sigY + 9);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaGuru || '_____________________', rightX, sigY + 26);
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${settings.nipGuru || '-'}`, rightX, sigY + 31);

  const fileSafe = (settings.kelasDefault || 'kelas').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Leger_TKA_SD_${fileSafe}.pdf`);
}

export function exportTranskripPdf(
  settings: SchoolSettings,
  student: StudentPublic,
  studentScores: ScoreRecord[],
  objectives: ObjectiveTP[],
  rankEntry?: LeaderboardEntry
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawSchoolLetterhead(doc, settings, 'Transkrip Nilai & Capaian TP/KKTP');

  // Student Photo & Complete Identity Panel
  const boxX = 14;
  const boxY = 38;
  const boxW = pageWidth - 28;
  const boxH = 44;

  doc.setFillColor(250, 246, 238);
  doc.setDrawColor(200, 185, 160);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2.5, 2.5, 'FD');

  const photoX = boxX + 4;
  const photoY = boxY + 4;
  const photoW = 28;
  const photoH = 36;
  doc.setFillColor(238, 230, 214);
  doc.setDrawColor(168, 152, 128);
  doc.rect(photoX, photoY, photoW, photoH, 'FD');

  let photoRendered = false;
  if (student.fotoUrl && isSafeImageSrc(student.fotoUrl) && student.fotoUrl.startsWith('data:image/')) {
    try {
      const fmt = getDataUrlImageFormat(student.fotoUrl);
      doc.addImage(student.fotoUrl, fmt, photoX + 0.6, photoY + 0.6, photoW - 1.2, photoH - 1.2);
      photoRendered = true;
    } catch {
      photoRendered = false;
    }
  }
  if (!photoRendered) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120, 108, 92);
    doc.text('PAS FOTO', photoX + photoW / 2, photoY + 16, { align: 'center' });
    doc.text('3 x 4', photoX + photoW / 2, photoY + 21, { align: 'center' });
    doc.setTextColor(43, 36, 29);
  }

  const primaryScores = studentScores.filter((s) => !s.mode.includes('('));
  const avgAll =
    primaryScores.length > 0
      ? (primaryScores.reduce((a, s) => a + s.skor, 0) / primaryScores.length).toFixed(1)
      : '-';

  const col1L = boxX + 37;
  const col1V = boxX + 67;
  const col2L = boxX + 114;
  const col2V = boxX + 146;

  doc.setTextColor(43, 36, 29);
  doc.setFontSize(8.5);

  const leftRows: [string, string][] = [
    ['Nama Lengkap', student.nama],
    ['NISN / Username', `${student.nisn || '-'} / ${student.username}`],
    ['Kelas', student.kelas || '-'],
    ['Jenis Kelamin', student.jenisKelamin || '-'],
    ['Tempat, Tgl Lahir', student.tempatTanggalLahir || '-'],
    ['Orang Tua / Wali', student.namaOrangTua || '-'],
  ];

  leftRows.forEach(([label, val], idx) => {
    const y = boxY + 8.5 + idx * 5.6;
    doc.setFont('helvetica', 'normal');
    doc.text(label, col1L, y);
    doc.setFont('helvetica', 'bold');
    const clipped = val.length > 26 ? `${val.slice(0, 25)}…` : val;
    doc.text(`: ${clipped}`, col1V, y);
  });

  const rightRows: [string, string][] = [
    ['Peringkat Kelas', rankEntry ? `#${rankEntry.rank}` : '-'],
    ['Total Poin', `${student.poin} poin`],
    ['Rata-rata Nilai', avgAll],
    ['Jumlah Latihan', `${primaryScores.length} sesi`],
    ['Streak Harian', `${student.streak} hari`],
    ['Status', primaryScores.length > 0 ? 'Aktif Berlatih' : 'Belum Latihan'],
  ];

  rightRows.forEach(([label, val], idx) => {
    const y = boxY + 8.5 + idx * 5.6;
    doc.setFont('helvetica', 'normal');
    doc.text(label, col2L, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`: ${val}`, col2V, y);
  });

  let nextY = boxY + boxH + 6;
  if (student.alamat) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(92, 82, 69);
    doc.text(`Alamat: ${student.alamat}`, boxX + 2, nextY);
    doc.setTextColor(43, 36, 29);
    nextY += 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('A. Capaian Tujuan Pembelajaran (TP) & KKTP', 14, nextY + 2);

  const tpMastery = buildTpMastery(studentScores, objectives);
  autoTable(doc, {
    startY: nextY + 5,
    head: [['Kode TP', 'Mata Pelajaran', 'Tujuan Pembelajaran', 'KKM', 'Nilai', 'Status']],
    body: tpMastery.map((item) => [
      item.kodeTP,
      item.mapel,
      cleanMathForPdf(item.tujuanPembelajaran),
      String(item.kkm),
      item.rataSkor !== null ? item.rataSkor.toFixed(1) : '-',
      item.status,
    ]),
    theme: 'grid',
    styles: { fontSize: 7.7, cellPadding: 2.1, textColor: [43, 36, 29], lineColor: [185, 175, 160] },
    headStyles: { fillColor: [33, 122, 79], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 28 },
      2: { cellWidth: 74 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 16, halign: 'center' },
      5: { cellWidth: 30, halign: 'center' },
    },
  });

  const afterTpY = ((doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 150) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('B. Riwayat Latihan Terbaru', 14, afterTpY);

  const recent = primaryScores.slice(0, 12);
  autoTable(doc, {
    startY: afterTpY + 3,
    head: [['Tanggal', 'Mode', 'Mata Pelajaran', 'Benar/Total', 'Nilai']],
    body:
      recent.length > 0
        ? recent.map((s) => [
            formatTanggalIndo(s.tanggal),
            s.mode,
            s.mapel,
            `${s.benar}/${s.totalSoal}`,
            String(s.skor),
          ])
        : [['-', 'Belum ada riwayat latihan', '-', '-', '-']],
    theme: 'grid',
    styles: { fontSize: 8.1, cellPadding: 2.2, textColor: [43, 36, 29], lineColor: [185, 175, 160] },
    headStyles: { fillColor: [29, 99, 184], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: {
      0: { cellWidth: 36 },
      1: { cellWidth: 40 },
      2: { cellWidth: 50 },
      3: { cellWidth: 28, halign: 'center' },
      4: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
    },
  });

  let sigY = ((doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 225) + 12;
  if (sigY > 250) {
    doc.addPage();
    sigY = 24;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.text('Mengetahui,', 20, sigY);
  doc.text('Orang Tua / Wali Siswa', 20, sigY + 5);
  doc.text(student.namaOrangTua ? student.namaOrangTua : '_______________________', 20, sigY + 23);

  doc.text(`${settings.kotaCetak || 'Indonesia'}, ${getTodayIndo()}`, 125, sigY);
  doc.text(`Guru Kelas ${settings.kelasDefault || ''}`, 125, sigY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.namaGuru || '_______________________', 125, sigY + 23);
  doc.setFont('helvetica', 'normal');
  doc.text(`NIP. ${settings.nipGuru || '-'}`, 125, sigY + 28);

  const fileSafe = student.nama.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Transkrip_TKA_${fileSafe}.pdf`);
}
