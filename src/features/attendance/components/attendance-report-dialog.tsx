'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button, Dialog, Input, Select, Tabs } from '@/components/ui';
import { useHttpQuery } from '@/hooks/use-http-query';
import { toErrorMessage } from '@/lib/errors';
import { useApp, useSession } from '@/providers/app-context';
import type { AttendanceHistoryEntry, AttendanceSubject } from '../api';
import { useAttendanceApi } from '../hooks/use-attendance';
import {
  downloadPeriodAttendancePdf,
  downloadStudentAttendancePdf
} from '../lib/attendance-pdf';

type ReportTab = 'period' | 'student';

function todayIsoBrazil() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function monthStartIsoBrazil() {
  return `${todayIsoBrazil().slice(0, 7)}-01`;
}

export function AttendanceReportDialog({
  open,
  onClose,
  subjects,
  defaultSubjectId
}: {
  open: boolean;
  onClose: () => void;
  subjects: readonly AttendanceSubject[];
  defaultSubjectId: string;
}) {
  const { user, sessionKey } = useSession();
  const { notify } = useApp();
  const api = useAttendanceApi();

  const classes = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const subject of subjects) {
      if (!map.has(subject.classId)) {
        map.set(subject.classId, { id: subject.classId, name: subject.className });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [subjects]);

  const defaultSubject = subjects.find((item) => item.id === defaultSubjectId) ?? subjects[0];
  const defaultClassId = defaultSubject?.classId ?? classes[0]?.id ?? '';

  const [tab, setTab] = useState<ReportTab>('period');
  const [periodSubjectId, setPeriodSubjectId] = useState(defaultSubjectId || 'all');
  const [periodFrom, setPeriodFrom] = useState(monthStartIsoBrazil);
  const [periodTo, setPeriodTo] = useState(todayIsoBrazil);

  const [studentClassId, setStudentClassId] = useState(defaultClassId);
  const [studentId, setStudentId] = useState('');
  const [studentSubjectId, setStudentSubjectId] = useState('all');
  const [studentFrom, setStudentFrom] = useState('');
  const [studentTo, setStudentTo] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (defaultSubjectId) setPeriodSubjectId(defaultSubjectId);
    if (defaultClassId) setStudentClassId(defaultClassId);
  }, [open, defaultSubjectId, defaultClassId]);

  const classStudentsQuery = useHttpQuery(
    { sessionKey, key: ['attendance', 'report-students', studentClassId] },
    useCallback((signal) => api.classStudents(studentClassId, signal), [api, studentClassId]),
    open && tab === 'student' && !!studentClassId
  );

  const classStudents = useMemo(
    () =>
      [...(classStudentsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [classStudentsQuery.data]
  );

  useEffect(() => {
    if (!classStudents.length) {
      setStudentId('');
      return;
    }
    if (!classStudents.some((item) => item.id === studentId)) {
      setStudentId(classStudents[0].id);
    }
  }, [classStudents, studentId]);

  const classSubjects = useMemo(
    () => subjects.filter((subject) => subject.classId === studentClassId),
    [studentClassId, subjects]
  );

  const subjectNames = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject.name])),
    [subjects]
  );

  const generatePeriodReport = async () => {
    if (busy) return;
    setError('');
    if (!periodFrom || !periodTo) {
      setError('Informe a data inicial e a data final do período.');
      return;
    }
    if (periodFrom > periodTo) {
      setError('A data inicial não pode ser posterior à data final.');
      return;
    }

    const targetSubjects =
      periodSubjectId === 'all'
        ? subjects
        : subjects.filter((subject) => subject.id === periodSubjectId);
    if (!targetSubjects.length) {
      setError('Selecione uma disciplina válida.');
      return;
    }

    setBusy(true);
    try {
      const targetClassIds = Array.from(new Set(targetSubjects.map((item) => item.classId)));
      const [lessonGroups, studentGroups] = await Promise.all([
        Promise.all(
          targetSubjects.map((subject) =>
            api.subjectLessonsRange(subject.id, periodFrom, periodTo)
          )
        ),
        Promise.all(targetClassIds.map((classId) => api.classStudents(classId)))
      ]);

      const lessons = lessonGroups.flat();
      if (!lessons.length) {
        setError('Nenhuma chamada registrada no período selecionado.');
        return;
      }

      const studentNames = new Map<string, string>();
      for (const group of studentGroups) {
        for (const student of group) studentNames.set(student.id, student.name);
      }

      const scopeLabel =
        periodSubjectId === 'all'
          ? 'Todas as disciplinas'
          : `${targetSubjects[0].name} · ${targetSubjects[0].className}`;

      await downloadPeriodAttendancePdf({
        scopeLabel,
        from: periodFrom,
        to: periodTo,
        issuedBy: user?.name ?? 'Equipe docente',
        lessons,
        subjectNames,
        studentNames
      });
      notify('Relatório de frequência por período gerado em PDF.');
    } catch (cause: unknown) {
      setError(toErrorMessage(cause, 'Não foi possível gerar o relatório em PDF.'));
    } finally {
      setBusy(false);
    }
  };

  const generateStudentReport = async () => {
    if (busy) return;
    setError('');
    const chosenStudent = classStudents.find((item) => item.id === studentId);
    if (!chosenStudent) {
      setError('Selecione um aluno para gerar o relatório.');
      return;
    }
    if (studentFrom && studentTo && studentFrom > studentTo) {
      setError('A data inicial não pode ser posterior à data final.');
      return;
    }

    setBusy(true);
    try {
      const rawEntries = await api.studentRange(
        chosenStudent.id,
        studentFrom || undefined,
        studentTo || undefined
      );
      const entries =
        studentSubjectId === 'all'
          ? rawEntries
          : rawEntries.filter((entry) => entry.subjectId === studentSubjectId);

      if (!entries.length) {
        setError('Nenhuma chamada registrada para este aluno com os filtros selecionados.');
        return;
      }

      const chosenClass = classes.find((item) => item.id === studentClassId);
      const chosenSubject = classSubjects.find((item) => item.id === studentSubjectId);
      const resolveSubjectName = (entry: AttendanceHistoryEntry) =>
        subjectNames.get(entry.subjectId) ||
        (entry.subjectName && entry.subjectName !== entry.subjectId
          ? entry.subjectName
          : 'Disciplina');

      await downloadStudentAttendancePdf({
        studentName: chosenStudent.name,
        studentEmail: chosenStudent.email,
        className: chosenClass?.name ?? 'Turma',
        subjectFilterLabel: chosenSubject ? chosenSubject.name : 'Todas as disciplinas',
        from: studentFrom,
        to: studentTo,
        issuedBy: user?.name ?? 'Equipe docente',
        entries,
        resolveSubjectName
      });
      notify('Relatório individual de frequência gerado em PDF.');
    } catch (cause: unknown) {
      setError(toErrorMessage(cause, 'Não foi possível gerar o relatório em PDF.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title="Relatórios de frequência em PDF"
    >
      <div className="mb-5 border-b border-slate-200">
        <Tabs
          ariaLabel="Tipo de relatório de frequência"
          tabs={
            [
              { value: 'period', label: 'Por período' },
              { value: 'student', label: 'Por aluno' }
            ] as const
          }
          value={tab}
          onChange={(next) => {
            setError('');
            setTab(next);
          }}
        />
      </div>

      {tab === 'period' ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void generatePeriodReport();
          }}
        >
          <p className="text-sm leading-6 text-slate-600">
            Gera um PDF com a frequência média, o resumo por aluno e todas as chamadas registradas
            no intervalo escolhido.
          </p>
          <Select
            label="Disciplina / turma"
            value={periodSubjectId}
            onChange={(event) => setPeriodSubjectId(event.target.value)}
            disabled={busy}
          >
            {subjects.length > 1 && <option value="all">Todas as disciplinas</option>}
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name} · {subject.className}
              </option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Data inicial"
              type="date"
              value={periodFrom}
              onChange={(event) => setPeriodFrom(event.target.value)}
              disabled={busy}
              required
            />
            <Input
              label="Data final"
              type="date"
              value={periodTo}
              onChange={(event) => setPeriodTo(event.target.value)}
              disabled={busy}
              required
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" loading={busy}>
              <FileDown aria-hidden="true" className="size-4" />
              Gerar PDF
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void generateStudentReport();
          }}
        >
          <p className="text-sm leading-6 text-slate-600">
            Gera um PDF individual com a taxa de frequência, o resumo por disciplina e o histórico
            de presenças e faltas do aluno.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Turma"
              value={studentClassId}
              onChange={(event) => {
                setStudentClassId(event.target.value);
                setStudentSubjectId('all');
                setStudentId('');
              }}
              disabled={busy}
            >
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Disciplina"
              value={studentSubjectId}
              onChange={(event) => setStudentSubjectId(event.target.value)}
              disabled={busy}
            >
              <option value="all">Todas as disciplinas</option>
              {classSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </Select>
          </div>

          <Select
            label="Aluno"
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            disabled={busy || classStudentsQuery.loading || !classStudents.length}
          >
            {classStudentsQuery.loading ? (
              <option value="">Carregando alunos…</option>
            ) : !classStudents.length ? (
              <option value="">Nenhum aluno nesta turma</option>
            ) : (
              classStudents.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))
            )}
          </Select>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Data inicial (opcional)"
              type="date"
              value={studentFrom}
              onChange={(event) => setStudentFrom(event.target.value)}
              disabled={busy}
            />
            <Input
              label="Data final (opcional)"
              type="date"
              value={studentTo}
              onChange={(event) => setStudentTo(event.target.value)}
              disabled={busy}
            />
          </div>
          <p className="text-xs text-slate-500">
            Deixe as datas em branco para incluir todo o histórico de chamadas do aluno.
          </p>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" loading={busy} disabled={!studentId || classStudentsQuery.loading}>
              <FileDown aria-hidden="true" className="size-4" />
              Gerar PDF
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
