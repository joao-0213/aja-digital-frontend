import { percent } from '@/lib/utils';
import type { AttendanceHistoryEntry, AttendanceLesson } from '../api';

const BRAND_RGB: [number, number, number] = [124, 34, 212];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_600: [number, number, number] = [71, 85, 105];
const SLATE_400: [number, number, number] = [148, 163, 184];
const BORDER_RGB: [number, number, number] = [226, 232, 240];
const SURFACE_RGB: [number, number, number] = [248, 250, 252];
const EMERALD_700: [number, number, number] = [4, 120, 87];
const ROSE_700: [number, number, number] = [190, 18, 60];

function formatDateBr(isoDate: string) {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatIssuedAt(date = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(date);
}

function formatPeriod(from: string, to: string) {
  if (from && to) return `${formatDateBr(from)} a ${formatDateBr(to)}`;
  if (from) return `A partir de ${formatDateBr(from)}`;
  if (to) return `Até ${formatDateBr(to)}`;
  return 'Todo o histórico';
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

interface PdfSummaryCard {
  label: string;
  value: string;
  accent?: [number, number, number];
}

async function createBaseDocument(options: {
  title: string;
  subtitle: string;
  metadata: readonly [string, string][];
  kpis: readonly PdfSummaryCard[];
}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Institutional header bar
  doc.setFillColor(...BRAND_RGB);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('AJA Digital', margin, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(options.title, margin, 18);
  doc.setFontSize(8.5);
  doc.text(`Emitido em ${formatIssuedAt()} (Brasília)`, pageWidth - margin, 18, { align: 'right' });

  // Subtitle
  let y = 32;
  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(options.subtitle, margin, y);
  y += 5;

  // Metadata box
  const metaRows = Math.ceil(options.metadata.length / 2);
  const metaHeight = metaRows * 6 + 6;
  doc.setFillColor(...SURFACE_RGB);
  doc.setDrawColor(...BORDER_RGB);
  doc.roundedRect(margin, y, contentWidth, metaHeight, 2, 2, 'FD');

  const colWidth = contentWidth / 2;
  options.metadata.forEach(([label, value], index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = margin + 4 + col * colWidth;
    const rowY = y + 6.5 + row * 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_600);
    doc.text(`${label}:`, x, rowY);
    const labelWidth = doc.getTextWidth(`${label}: `);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_900);
    const maxValWidth = colWidth - labelWidth - 6;
    const truncated = doc.splitTextToSize(value, Math.max(20, maxValWidth))[0] ?? value;
    doc.text(truncated, x + labelWidth, rowY);
  });

  y += metaHeight + 5;

  // KPI strip
  const gap = 3;
  const kpiWidth = (contentWidth - gap * (options.kpis.length - 1)) / options.kpis.length;
  const kpiHeight = 17;
  options.kpis.forEach((kpi, index) => {
    const x = margin + index * (kpiWidth + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_RGB);
    doc.roundedRect(x, y, kpiWidth, kpiHeight, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_600);
    doc.text(kpi.label, x + 3.5, y + 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...(kpi.accent ?? SLATE_900));
    doc.text(kpi.value, x + 3.5, y + 13.2);
  });

  y += kpiHeight + 7;

  const drawSectionTitle = (label: string, startY: number) => {
    let nextY = startY;
    if (nextY > doc.internal.pageSize.getHeight() - 32) {
      doc.addPage();
      nextY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...SLATE_900);
    doc.text(label, margin, nextY);
    return nextY + 3.5;
  };

  const addFooters = () => {
    const totalPages = doc.getNumberOfPages();
    const pageHeight = doc.internal.pageSize.getHeight();
    for (let page = 1; page <= totalPages; page++) {
      doc.setPage(page);
      doc.setDrawColor(...BORDER_RGB);
      doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_400);
      doc.text('AJA Digital · Relatório de frequência', margin, pageHeight - 8);
      doc.text(`Página ${page} de ${totalPages}`, pageWidth - margin, pageHeight - 8, {
        align: 'right'
      });
    }
  };

  const getLastTableY = () =>
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;

  return { doc, autoTable, margin, startY: y, drawSectionTitle, addFooters, getLastTableY };
}

export async function downloadStudentAttendancePdf(input: {
  studentName: string;
  studentEmail?: string;
  className: string;
  subjectFilterLabel: string;
  from: string;
  to: string;
  issuedBy: string;
  entries: readonly AttendanceHistoryEntry[];
  resolveSubjectName: (entry: AttendanceHistoryEntry) => string;
}) {
  const sorted = [...input.entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
  );
  const totalLessons = sorted.length;
  const presentCount = sorted.filter((item) => item.present).length;
  const absentCount = totalLessons - presentCount;
  const rate = percent(presentCount, totalLessons);

  const bySubject = new Map<string, { name: string; present: number; total: number }>();
  for (const entry of sorted) {
    const name = input.resolveSubjectName(entry);
    const current = bySubject.get(entry.subjectId) ?? { name, present: 0, total: 0 };
    current.total += 1;
    if (entry.present) current.present += 1;
    bySubject.set(entry.subjectId, current);
  }
  const subjectRows = Array.from(bySubject.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((item) => [
      item.name,
      String(item.total),
      String(item.present),
      String(item.total - item.present),
      `${percent(item.present, item.total)}%`
    ]);

  const { doc, autoTable, margin, startY, drawSectionTitle, addFooters, getLastTableY } =
    await createBaseDocument({
      title: 'Relatório de Frequência Individual',
      subtitle: input.studentName,
      metadata: [
        ['Turma', input.className],
        ['Disciplina', input.subjectFilterLabel],
        ['Período', formatPeriod(input.from, input.to)],
        ['Emitido por', input.issuedBy],
        ...(input.studentEmail ? ([['E-mail', input.studentEmail]] as [string, string][]) : [])
      ],
      kpis: [
        {
          label: 'Frequência geral',
          value: `${rate}%`,
          accent: rate >= 75 ? EMERALD_700 : ROSE_700
        },
        { label: 'Presenças', value: String(presentCount), accent: EMERALD_700 },
        { label: 'Faltas', value: String(absentCount), accent: absentCount > 0 ? ROSE_700 : SLATE_900 },
        { label: 'Aulas registradas', value: String(totalLessons) }
      ]
    });

  let nextY = drawSectionTitle('Resumo por disciplina', startY);
  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin },
    head: [['Disciplina', 'Aulas', 'Presenças', 'Faltas', 'Frequência']],
    body: subjectRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: SLATE_900, lineColor: BORDER_RGB },
    headStyles: { fillColor: BRAND_RGB, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_RGB },
    columnStyles: {
      1: { halign: 'center', cellWidth: 20 },
      2: { halign: 'center', cellWidth: 24 },
      3: { halign: 'center', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 26, fontStyle: 'bold' }
    }
  });

  nextY = drawSectionTitle('Histórico detalhado de chamadas', getLastTableY());
  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin },
    head: [['Data', 'Horário', 'Disciplina', 'Situação']],
    body: sorted.map((entry) => [
      formatDateBr(entry.date),
      entry.time,
      input.resolveSubjectName(entry),
      entry.present ? 'Presente' : 'Falta'
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: SLATE_900, lineColor: BORDER_RGB },
    headStyles: { fillColor: BRAND_RGB, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_RGB },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 20 },
      3: { cellWidth: 28, halign: 'center', fontStyle: 'bold' }
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 3) {
        hookData.cell.styles.textColor =
          hookData.cell.raw === 'Presente' ? EMERALD_700 : ROSE_700;
      }
    }
  });

  addFooters();
  const suffix = input.from && input.to ? `-${input.from}-a-${input.to}` : '';
  doc.save(`frequencia-aluno-${slugify(input.studentName) || 'aluno'}${suffix}.pdf`);
}

export async function downloadPeriodAttendancePdf(input: {
  scopeLabel: string;
  from: string;
  to: string;
  issuedBy: string;
  lessons: readonly AttendanceLesson[];
  subjectNames: ReadonlyMap<string, string>;
  studentNames: ReadonlyMap<string, string>;
}) {
  const sortedLessons = [...input.lessons].sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
  );

  let totalMarks = 0;
  let totalPresent = 0;
  const studentTotals = new Map<string, { name: string; present: number; total: number }>();

  for (const lesson of sortedLessons) {
    for (const [studentId, present] of Object.entries(lesson.records)) {
      totalMarks += 1;
      if (present) totalPresent += 1;
      const current = studentTotals.get(studentId) ?? {
        name: input.studentNames.get(studentId) ?? studentId,
        present: 0,
        total: 0
      };
      current.total += 1;
      if (present) current.present += 1;
      studentTotals.set(studentId, current);
    }
  }

  const totalAbsent = totalMarks - totalPresent;
  const averageRate = percent(totalPresent, totalMarks);

  const studentRows = Array.from(studentTotals.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((item) => {
      const rate = percent(item.present, item.total);
      return [
        item.name,
        String(item.present),
        String(item.total - item.present),
        String(item.total),
        `${rate}%`
      ];
    });

  const lessonRows = sortedLessons.map((lesson) => {
    const marks = Object.values(lesson.records);
    const present = marks.filter(Boolean).length;
    const absent = marks.length - present;
    return [
      formatDateBr(lesson.date),
      lesson.time,
      input.subjectNames.get(lesson.subjectId) ?? 'Disciplina',
      String(present),
      String(absent),
      `${percent(present, marks.length)}%`
    ];
  });

  const { doc, autoTable, margin, startY, drawSectionTitle, addFooters, getLastTableY } =
    await createBaseDocument({
      title: 'Relatório de Frequência por Período',
      subtitle: input.scopeLabel,
      metadata: [
        ['Período', formatPeriod(input.from, input.to)],
        ['Emitido por', input.issuedBy],
        ['Alunos avaliados', String(studentTotals.size)],
        ['Chamadas no período', String(sortedLessons.length)]
      ],
      kpis: [
        {
          label: 'Frequência média',
          value: `${averageRate}%`,
          accent: averageRate >= 75 ? EMERALD_700 : ROSE_700
        },
        { label: 'Chamadas', value: String(sortedLessons.length) },
        { label: 'Presenças', value: String(totalPresent), accent: EMERALD_700 },
        { label: 'Faltas', value: String(totalAbsent), accent: totalAbsent > 0 ? ROSE_700 : SLATE_900 }
      ]
    });

  let nextY = drawSectionTitle('Resumo por aluno', startY);
  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin },
    head: [['Aluno', 'Presenças', 'Faltas', 'Total', 'Frequência']],
    body: studentRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: SLATE_900, lineColor: BORDER_RGB },
    headStyles: { fillColor: BRAND_RGB, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_RGB },
    columnStyles: {
      1: { halign: 'center', cellWidth: 24 },
      2: { halign: 'center', cellWidth: 20 },
      3: { halign: 'center', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 26, fontStyle: 'bold' }
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 4) {
        const numeric = Number.parseInt(String(hookData.cell.raw ?? '0'), 10);
        hookData.cell.styles.textColor = numeric >= 75 ? EMERALD_700 : ROSE_700;
      }
    }
  });

  nextY = drawSectionTitle('Chamadas registradas no período', getLastTableY());
  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin },
    head: [['Data', 'Horário', 'Disciplina', 'Presentes', 'Ausentes', 'Frequência']],
    body: lessonRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: SLATE_900, lineColor: BORDER_RGB },
    headStyles: { fillColor: BRAND_RGB, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: SURFACE_RGB },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 18 },
      3: { halign: 'center', cellWidth: 22 },
      4: { halign: 'center', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 24, fontStyle: 'bold' }
    }
  });

  addFooters();
  doc.save(`frequencia-periodo-${input.from}-a-${input.to}.pdf`);
}
