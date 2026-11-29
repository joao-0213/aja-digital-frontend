'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Minus,
  Plus,
  X
} from 'lucide-react';
import { Badge, Button, Card, Dialog, LinkButton, PageHeading } from '@/components/ui';
import { useHttpQuery } from '@/hooks/use-http-query';
import { useSession } from '@/providers/app-context';
import { cn, countLabel, dateLabel, percent } from '@/lib/utils';
import { AnnouncementComposer } from '@/features/announcements';
import { useAttendanceApi, type AttendanceHistoryEntry } from '@/features/attendance';
import type { CalendarDto } from '../api';
import { useCalendarApi } from '../hooks/use-calendar';

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const MAX_VISIBLE_EVENTS_PER_DAY = 2;
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

type CalendarFilter = 'all' | 'exam' | 'event' | 'attendance';
type DayAttendanceStatus = 'all_present' | 'partial' | 'all_absent';

interface DayAttendanceSummary {
  date: string;
  entries: AttendanceHistoryEntry[];
  presentCount: number;
  totalCount: number;
  status: DayAttendanceStatus;
}

const ATTENDANCE_PILL_STYLES: Record<DayAttendanceStatus, string> = {
  all_present: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 hover:bg-emerald-100',
  partial: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 hover:bg-amber-100',
  all_absent: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 hover:bg-rose-100'
};

const ATTENDANCE_TILE_STYLES: Record<DayAttendanceStatus, string> = {
  all_present: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  partial: 'bg-amber-50 text-amber-800 border-amber-100',
  all_absent: 'bg-rose-50 text-rose-700 border-rose-100'
};

const ATTENDANCE_DOT_STYLES: Record<DayAttendanceStatus, string> = {
  all_present: 'bg-emerald-500',
  partial: 'bg-amber-500',
  all_absent: 'bg-rose-500'
};

function AttendanceStatusIcon({ status }: { status: DayAttendanceStatus }) {
  if (status === 'all_present') return <Check aria-hidden="true" className="size-3 shrink-0" />;
  if (status === 'all_absent') return <X aria-hidden="true" className="size-3 shrink-0" />;
  return <Minus aria-hidden="true" className="size-3 shrink-0" />;
}

export function CalendarPage() {
  const { sessionKey, user } = useSession();
  const isStudent = user?.role === 'student';
  const api = useCalendarApi();
  const attendanceApi = useAttendanceApi();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const [selectedId, setSelected] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [attendanceModalDate, setAttendanceModalDate] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const from = dayKey(month);
  const to = dayKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));

  const query = useHttpQuery(
    { sessionKey, key: ['calendar', from, to] },
    useCallback((signal) => api.range(from, to, signal), [api, from, to]),
    { keepPreviousData: true }
  );

  const studentId = isStudent ? user.id : '';
  const attendanceQuery = useHttpQuery(
    { sessionKey, key: ['calendar', 'attendance', studentId, from, to] },
    useCallback(
      (signal) => attendanceApi.studentRange(studentId, from, to, signal),
      [attendanceApi, from, studentId, to]
    ),
    { enabled: isStudent && !!studentId, keepPreviousData: true }
  );

  const subjectsQuery = useHttpQuery(
    { sessionKey, key: ['calendar', 'subjects'] },
    useCallback((signal) => attendanceApi.subjects(signal), [attendanceApi]),
    { enabled: isStudent }
  );

  const subjectNames = useMemo(
    () => new Map((subjectsQuery.data ?? []).map((subject) => [subject.id, subject.name])),
    [subjectsQuery.data]
  );

  const resolveSubjectName = useCallback(
    (entry: AttendanceHistoryEntry) =>
      subjectNames.get(entry.subjectId) ||
      (entry.subjectName && entry.subjectName !== entry.subjectId ? entry.subjectName : 'Disciplina'),
    [subjectNames]
  );

  const entries = query.data ?? [];
  const selected = entries.find((item) => item.id === selectedId);
  const showEvents = filter !== 'attendance';
  const showAttendance = isStudent && (filter === 'all' || filter === 'attendance');

  const visible = useMemo(
    () =>
      showEvents
        ? entries.filter(
            (item) =>
              filter === 'all' ||
              (filter === 'exam' && item.source === 'assessment') ||
              (filter === 'event' && item.source === 'announcement')
          )
        : [],
    [entries, filter, showEvents]
  );

  const itemsByDate = useMemo(() => {
    const grouped = new Map<string, CalendarDto[]>();
    for (const item of visible) {
      const list = grouped.get(item.date);
      if (list) list.push(item);
      else grouped.set(item.date, [item]);
    }
    return grouped;
  }, [visible]);

  const attendanceByDate = useMemo(() => {
    const raw = new Map<string, AttendanceHistoryEntry[]>();
    for (const entry of attendanceQuery.data ?? []) {
      const list = raw.get(entry.date);
      if (list) list.push(entry);
      else raw.set(entry.date, [entry]);
    }
    const grouped = new Map<string, DayAttendanceSummary>();
    for (const [date, list] of raw.entries()) {
      const sorted = [...list].sort((a, b) => a.time.localeCompare(b.time));
      const presentCount = sorted.filter((item) => item.present).length;
      const totalCount = sorted.length;
      const status: DayAttendanceStatus =
        presentCount === totalCount
          ? 'all_present'
          : presentCount === 0
            ? 'all_absent'
            : 'partial';
      grouped.set(date, { date, entries: sorted, presentCount, totalCount, status });
    }
    return grouped;
  }, [attendanceQuery.data]);

  const attendanceDays = useMemo(
    () => Array.from(attendanceByDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    [attendanceByDate]
  );

  const monthPresentCount = attendanceDays.reduce((sum, day) => sum + day.presentCount, 0);
  const monthTotalLessons = attendanceDays.reduce((sum, day) => sum + day.totalCount, 0);
  const monthAttendancePct = percent(monthPresentCount, monthTotalLessons);

  const expandedItems = expandedDate ? (itemsByDate.get(expandedDate) ?? []) : [];
  const attendanceModalDay = attendanceModalDate
    ? (attendanceByDate.get(attendanceModalDate) ?? null)
    : null;

  const start = month.getDay();
  const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((start + total) / 7) * 7;

  const change = (delta: number) => {
    setSelectedDate(null);
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };
  const goToToday = () => {
    const now = new Date();
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(null);
  };

  const today = dayKey(new Date());
  const monthPrefix = from.slice(0, 7);
  const activeDayFilter =
    selectedDate && selectedDate.startsWith(monthPrefix) ? selectedDate : null;
  const sidebarItems = activeDayFilter ? (itemsByDate.get(activeDayFilter) ?? []) : visible;
  const activeDayAttendance = activeDayFilter
    ? (attendanceByDate.get(activeDayFilter) ?? null)
    : null;
  const visibleAttendanceDays = activeDayFilter
    ? activeDayAttendance
      ? [activeDayAttendance]
      : []
    : attendanceDays;

  const itemColor = (item: CalendarDto) =>
    item.source === 'assessment'
      ? 'bg-amber-50 text-amber-800 border-amber-100'
      : 'bg-brand-50 text-brand-700 border-brand-100';
  const dotColor = (item: CalendarDto) =>
    item.source === 'assessment' ? 'bg-amber-500' : 'bg-brand-600';
  const timeLabel = (item: CalendarDto) =>
    item.allDay ? 'Dia inteiro' : (item.time ?? 'Horário não informado');
  const rawMonthLabel = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const monthLabel = rawMonthLabel
    ? `${rawMonthLabel[0].toUpperCase()}${rawMonthLabel.slice(1)}`
    : rawMonthLabel;

  const filterOptions: readonly [CalendarFilter, string][] = isStudent
    ? [
        ['all', 'Tudo'],
        ['exam', 'Prazos de atividades'],
        ['event', 'Acontecimentos'],
        ['attendance', 'Presenças']
      ]
    : [
        ['all', 'Tudo'],
        ['exam', 'Prazos de atividades'],
        ['event', 'Acontecimentos']
      ];

  return (
    <>
      <LinkButton secondary href="/" className="mb-5">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Voltar ao painel
      </LinkButton>
      <PageHeading
        title="Calendário"
        action={
          user?.role !== 'student' && (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Novo evento
            </Button>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button variant="secondary" aria-label="Mês anterior" onClick={() => change(-1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </Button>
          <h2 className="min-w-0 flex-1 text-center text-base font-semibold text-slate-900 sm:min-w-44 sm:flex-none sm:text-lg">
            {monthLabel}
          </h2>
          <Button variant="secondary" aria-label="Próximo mês" onClick={() => change(1)}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </Button>
          <Button variant="ghost" onClick={goToToday}>
            Hoje
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {filterOptions.map(([id, label]) => (
            <Button
              key={id}
              variant={filter === id ? 'primary' : 'secondary'}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {query.loading && (
        <p role="status" className="mb-4 text-sm text-slate-500">
          Carregando calendário…
        </p>
      )}
      {query.error && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {query.error.message}{' '}
          <button
            type="button"
            className="font-bold underline underline-offset-4"
            onClick={query.retry}
          >
            Tentar novamente
          </button>
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section
          aria-label="Calendário mensal"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white"
        >
          {/* Compact month grid on mobile */}
          <div className="p-3 sm:hidden">
            <div className="mb-2 grid grid-cols-7">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="py-1 text-center text-[11px] font-semibold text-slate-400"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1">
              {Array.from({ length: cells }, (_, index) => {
                const day = index - start + 1;
                const date = `${monthPrefix}-${String(day).padStart(2, '0')}`;
                const inMonth = day >= 1 && day <= total;
                if (!inMonth) {
                  return <div key={index} className="min-h-11" aria-hidden="true" />;
                }
                const dayItems = itemsByDate.get(date) ?? [];
                const dayAttendance = showAttendance ? attendanceByDate.get(date) : undefined;
                const isToday = date === today;
                const isSelected = date === activeDayFilter;
                const hasActivity = dayItems.length > 0 || !!dayAttendance;
                const eventDots = dayItems.slice(0, dayAttendance ? 2 : 3);
                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={`${day} de ${monthLabel}${dayItems.length ? `, ${dayItems.length} ${dayItems.length === 1 ? 'compromisso' : 'compromissos'}` : ''}${dayAttendance ? `, ${dayAttendance.presentCount} de ${dayAttendance.totalCount} presenças` : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDate(isSelected ? null : date)}
                    className="flex min-h-11 flex-col items-center justify-center rounded-lg py-1 transition-colors hover:bg-slate-50"
                  >
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-full text-xs tabular-nums transition-colors',
                        isSelected
                          ? 'bg-brand-600 font-semibold text-white'
                          : isToday
                            ? 'bg-brand-50 font-semibold text-brand-700 ring-1 ring-brand-200'
                            : hasActivity
                              ? 'font-semibold text-slate-900'
                              : 'font-normal text-slate-500'
                      )}
                    >
                      {day}
                    </span>
                    <span className="mt-1 flex h-1.5 items-center justify-center gap-0.5">
                      {dayAttendance && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'size-1.5 rounded-full',
                            ATTENDANCE_DOT_STYLES[dayAttendance.status]
                          )}
                        />
                      )}
                      {eventDots.map((item) => (
                        <span
                          key={item.id}
                          aria-hidden="true"
                          className={cn('size-1.5 rounded-full', dotColor(item))}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Full month grid on desktop */}
          <div className="hidden sm:block">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
              {WEEKDAYS.map((day) => (
                <div className="py-3 text-center text-xs font-semibold text-slate-400" key={day}>
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: cells }, (_, index) => {
                const day = index - start + 1,
                  date = `${monthPrefix}-${String(day).padStart(2, '0')}`,
                  inMonth = day >= 1 && day <= total;
                const dayItems = inMonth ? (itemsByDate.get(date) ?? []) : [];
                const dayAttendance =
                  inMonth && showAttendance ? attendanceByDate.get(date) : undefined;
                const shownItems = dayItems.slice(0, MAX_VISIBLE_EVENTS_PER_DAY);
                const hiddenCount = dayItems.length - shownItems.length;
                return (
                  <div
                    key={index}
                    className={cn(
                      'min-h-28 min-w-0 border-b border-r border-slate-100 p-2',
                      !inMonth && 'bg-slate-50/60'
                    )}
                  >
                    {inMonth && (
                      <>
                        <div className="mb-2 flex items-center justify-between gap-1">
                          <span
                            className={cn(
                              'inline-flex size-7 items-center justify-center rounded-full text-xs font-medium',
                              date === today ? 'bg-brand-600 text-white' : 'text-slate-500'
                            )}
                          >
                            {day}
                          </span>
                          {dayAttendance && (
                            <button
                              type="button"
                              onClick={() => setAttendanceModalDate(date)}
                              aria-label={`Ver presenças de ${dateLabel(date)}: ${dayAttendance.presentCount} de ${dayAttendance.totalCount}`}
                              title={`${dayAttendance.presentCount} de ${dayAttendance.totalCount} ${dayAttendance.totalCount === 1 ? 'presença' : 'presenças'} — clique para ver detalhes`}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors',
                                ATTENDANCE_PILL_STYLES[dayAttendance.status]
                              )}
                            >
                              <AttendanceStatusIcon status={dayAttendance.status} />
                              <span>
                                {dayAttendance.presentCount}/{dayAttendance.totalCount}
                              </span>
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          {shownItems.map((item) => (
                            <button
                              type="button"
                              key={item.id}
                              onClick={() => setSelected(item.id)}
                              className={cn(
                                'block w-full rounded border p-1.5 text-left text-xs leading-4',
                                itemColor(item)
                              )}
                            >
                              <span className="block font-semibold">{timeLabel(item)}</span>
                              <span className="line-clamp-2 [overflow-wrap:anywhere]">
                                {item.title}
                              </span>
                            </button>
                          ))}
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedDate(date)}
                              className="block w-full rounded px-1.5 py-1 text-left text-xs font-bold text-brand-700 underline underline-offset-2 hover:bg-brand-50"
                            >
                              +{hiddenCount} mais
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Shared color legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500" />
                Prazos de atividades
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2.5 rounded-full bg-brand-600" />
                Acontecimentos
              </span>
              {isStudent && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-500" />
                    Presença
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-full bg-rose-500" />
                    Falta
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] text-slate-400 sm:hidden">
              Toque em um dia para filtrar
            </span>
          </div>
        </section>

        <aside>
          <Card>
            <div className="mb-5 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                {activeDayFilter
                  ? dateLabel(activeDayFilter, { day: 'numeric', month: 'long' })
                  : filter === 'attendance'
                    ? 'Presenças no mês'
                    : 'Neste mês'}
              </h2>
              {activeDayFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-xs font-semibold text-brand-700 hover:text-brand-900"
                >
                  Ver mês
                </button>
              )}
            </div>

            {filter === 'attendance' && isStudent ? (
              <div className="space-y-4">
                {!activeDayFilter && monthTotalLessons > 0 && (
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">Frequência no mês</span>
                      <span className="text-sm font-semibold tabular-nums text-emerald-700">
                        {monthAttendancePct}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {monthPresentCount} de {countLabel(monthTotalLessons, 'aula', 'aulas')} com
                      presença
                    </p>
                    <div
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${monthAttendancePct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="max-h-[36rem] space-y-3 overflow-y-auto pr-1">
                  {visibleAttendanceDays.map((day) => {
                    const subjectsPreview = Array.from(
                      new Set(day.entries.map(resolveSubjectName))
                    ).join(', ');
                    return (
                      <button
                        type="button"
                        key={day.date}
                        onClick={() => setAttendanceModalDate(day.date)}
                        className="flex w-full items-start gap-3 rounded-xl p-2 text-left hover:bg-slate-50"
                      >
                        <span
                          className={cn(
                            'flex size-11 shrink-0 items-center justify-center rounded-lg border text-lg font-bold',
                            ATTENDANCE_TILE_STYLES[day.status]
                          )}
                        >
                          {day.date.slice(-2)}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium leading-5 text-slate-900">
                            {day.presentCount} de{' '}
                            {countLabel(day.totalCount, 'presença', 'presenças')}
                          </span>
                          <span className="mt-1 block truncate text-xs text-slate-500">
                            {subjectsPreview}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  {!attendanceQuery.loading && !visibleAttendanceDays.length && (
                    <p className="py-8 text-sm leading-6 text-slate-400">
                      {activeDayFilter
                        ? 'Nenhuma chamada registrada neste dia.'
                        : 'Nenhuma chamada registrada neste mês.'}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="max-h-[36rem] space-y-3 overflow-y-auto pr-1">
                {activeDayFilter && showAttendance && activeDayAttendance && (
                  <button
                    type="button"
                    onClick={() => setAttendanceModalDate(activeDayAttendance.date)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition-colors hover:bg-slate-100/70"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-slate-500">
                        Frequência do dia
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold text-slate-900">
                        {activeDayAttendance.presentCount} de{' '}
                        {countLabel(activeDayAttendance.totalCount, 'presença', 'presenças')}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
                        ATTENDANCE_PILL_STYLES[activeDayAttendance.status]
                      )}
                    >
                      <AttendanceStatusIcon status={activeDayAttendance.status} />
                      {activeDayAttendance.presentCount}/{activeDayAttendance.totalCount}
                    </span>
                  </button>
                )}

                {sidebarItems.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setSelected(item.id)}
                    className="flex w-full items-start gap-3 rounded-xl p-2 text-left hover:bg-slate-50"
                  >
                    <span
                      className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-lg text-lg font-bold',
                        itemColor(item)
                      )}
                    >
                      {item.date.slice(-2)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium leading-5 [overflow-wrap:anywhere]">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-xs text-slate-400">
                        {dateLabel(item.date)} · {timeLabel(item)}
                      </span>
                    </span>
                  </button>
                ))}
                {!query.loading &&
                  !query.error &&
                  !sidebarItems.length &&
                  !(activeDayFilter && showAttendance && activeDayAttendance) && (
                    <p className="py-8 text-sm leading-6 text-slate-400">
                      {activeDayFilter
                        ? 'Nenhum compromisso neste dia.'
                        : 'Nenhum compromisso neste mês com o filtro selecionado.'}
                    </p>
                  )}
              </div>
            )}
          </Card>
        </aside>
      </div>

      <Dialog
        open={!!attendanceModalDay}
        onClose={() => setAttendanceModalDate(null)}
        title={
          attendanceModalDay
            ? `Presenças de ${dateLabel(attendanceModalDay.date, { day: 'numeric', month: 'long', year: 'numeric' })}`
            : 'Presenças do dia'
        }
      >
        {attendanceModalDay && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  attendanceModalDay.status === 'all_present'
                    ? 'green'
                    : attendanceModalDay.status === 'all_absent'
                      ? 'red'
                      : 'amber'
                }
              >
                {attendanceModalDay.presentCount} de{' '}
                {countLabel(attendanceModalDay.totalCount, 'presença', 'presenças')}
              </Badge>
            </div>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {attendanceModalDay.entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/disciplinas/detalhes?id=${encodeURIComponent(entry.subjectId)}`}
                      className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] hover:text-brand-700"
                    >
                      {resolveSubjectName(entry)}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock3 aria-hidden="true" className="size-3.5 text-slate-400" />
                      {entry.time}
                    </p>
                  </div>
                  <Badge tone={entry.present ? 'green' : 'red'}>
                    {entry.present ? 'Presente' : 'Falta'}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!expandedDate}
        onClose={() => setExpandedDate(null)}
        title={
          expandedDate
            ? `Compromissos de ${dateLabel(expandedDate, { day: 'numeric', month: 'long', year: 'numeric' })}`
            : 'Compromissos do dia'
        }
      >
        <div className="space-y-2">
          {expandedItems.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                setExpandedDate(null);
                setSelected(item.id);
              }}
              className={cn(
                'block w-full rounded-lg border p-3 text-left text-sm',
                itemColor(item)
              )}
            >
              <span className="block text-xs font-semibold">{timeLabel(item)}</span>
              <span className="mt-1 block font-medium [overflow-wrap:anywhere]">{item.title}</span>
            </button>
          ))}
        </div>
      </Dialog>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? 'Compromisso'}
      >
        {selected && (
          <>
            <Badge tone={selected.source === 'assessment' ? 'amber' : 'purple'}>
              {selected.source === 'assessment' ? 'Atividade' : 'Acontecimento'}
            </Badge>
            <p className="my-5 flex items-center gap-2 text-sm text-slate-500">
              <CalendarDays aria-hidden="true" className="size-4" />
              {dateLabel(selected.date, { day: 'numeric', month: 'long', year: 'numeric' })} ·{' '}
              {timeLabel(selected)}
            </p>
            <p className="mb-6 whitespace-pre-wrap break-words leading-7 text-slate-600">
              {selected.description}
            </p>
            <LinkButton href={selected.href}>
              {selected.source === 'announcement' ? 'Ler aviso de origem' : 'Abrir atividade'}
            </LinkButton>
          </>
        )}
      </Dialog>

      {creating && (
        <AnnouncementComposer
          defaultCalendar
          onClose={() => {
            setCreating(false);
            void query.invalidate();
          }}
        />
      )}
    </>
  );
}
