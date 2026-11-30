'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  FileUp,
  GraduationCap,
  ListChecks,
  MessageSquare,
  Upload,
  UserCog,
  UserPlus,
  Users
} from 'lucide-react';
import { Card, Skeleton } from '@/components/ui';
import { countLabel, dateLabel } from '@/lib/utils';
import { sortByDeadlineAsc } from '@/lib/academic-format';
import { dashboardDeadlineParts } from '../lib/dashboard-time';
import { SubjectCard } from '@/features/subjects';
import { useHttpQuery } from '@/hooks/use-http-query';
import { useSession } from '@/providers/app-context';
import { isStaffDashboard } from '../api';
import { useDashboardApi } from '../hooks/use-dashboard';
import { upcomingMeetings } from '../lib/upcoming-meetings';

function SectionHeader({
  id,
  title,
  href,
  linkLabel
}: {
  id: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={id} className="text-base font-semibold tracking-tight text-slate-900">
        {title}
      </h2>
      {href && linkLabel && (
        <Link
          href={href}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-700 transition-colors hover:text-brand-900"
        >
          {linkLabel}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

export function StaffDashboard() {
  const { user, sessionKey } = useSession();
  const api = useDashboardApi();
  const dashboard = useHttpQuery(
    { sessionKey, key: ['dashboard', user?.role ?? 'staff'] },
    useCallback((signal) => api.read(signal), [api]),
    user?.role !== 'student'
  );
  const data = isStaffDashboard(dashboard.data) ? dashboard.data : undefined;
  const events = upcomingMeetings(data?.upcoming ?? []);
  const activeClassIds = new Set(
    (data?.classes ?? []).filter((item) => item.active).map((item) => item.id)
  );
  const activeSubjects = (data?.subjects ?? []).filter((subject) =>
    activeClassIds.has(subject.classId)
  );
  const visibleSubjects = activeSubjects.length ? activeSubjects : (data?.subjects ?? []);
  const upcomingAssessments = sortByDeadlineAsc(data?.assessments ?? []).slice(0, 3);
  const isAdmin = user?.role === 'admin';
  const quickActions = isAdmin
    ? [
        { href: '/turmas', label: 'Gerenciar turmas', icon: GraduationCap },
        { href: '/usuarios', label: 'Usuários e docentes', icon: UserCog },
        { href: '/alunos', label: 'Matrículas e alunos', icon: Users }
      ]
    : [
        { href: '/disciplinas', label: 'Publicar materiais', icon: Upload },
        { href: '/questionarios/criar', label: 'Preparar atividade', icon: ClipboardCheck },
        { href: '/frequencia', label: 'Registrar frequência', icon: ListChecks }
      ];

  const subjectsSection = data && (
    <section aria-labelledby="subjects-title" className="min-w-0">
      <SectionHeader
        id="subjects-title"
        title="Disciplinas"
        href="/disciplinas"
        linkLabel="Ver todas"
      />
      {visibleSubjects.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleSubjects.slice(0, 4).map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              archived={!activeClassIds.has(subject.classId)}
            />
          ))}
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">
            {isAdmin
              ? 'Nenhuma disciplina cadastrada ainda.'
              : 'Nenhuma disciplina disponível para sua conta.'}
          </p>
        </Card>
      )}
    </section>
  );

  const deadlinesSection = data && (
    <section aria-labelledby="staff-deadlines" className="min-w-0">
      <SectionHeader
        id="staff-deadlines"
        title="Prazos das atividades"
        href="/questionarios"
        linkLabel="Ver atividades"
      />
      {upcomingAssessments.length ? (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {upcomingAssessments.map((item) => {
            const parts = dashboardDeadlineParts(item.deadline);
            const KindIcon = item.kind === 'work' ? FileUp : ClipboardCheck;
            const meta = [
              item.subjectName,
              item.kind === 'work'
                ? 'Entrega de trabalho'
                : countLabel(item.questionCount, 'questão', 'questões')
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <Link
                key={item.id}
                href={`/questionarios?id=${encodeURIComponent(item.id)}`}
                className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80 sm:flex-row sm:items-center sm:gap-4"
              >
                {parts ? (
                  <div className="inline-flex w-fit shrink-0 items-baseline gap-1.5 rounded-lg border border-brand-100 bg-brand-50/70 px-2.5 py-1.5 sm:block sm:w-20 sm:text-center">
                    <span className="text-xs font-semibold tabular-nums text-brand-700 sm:block">
                      {parts.date}
                    </span>
                    <span className="text-[11px] tabular-nums text-brand-600/80 sm:block">
                      {parts.time}
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex w-fit shrink-0 items-center rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 sm:w-20 sm:justify-center">
                    Sem prazo
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindIcon aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{meta}</p>
                </div>

                <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-700">
                  Abrir
                  <ChevronRight aria-hidden="true" className="size-4" />
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">Nenhuma atividade publicada.</p>
        </Card>
      )}
    </section>
  );

  const forumSection = data && (
    <section aria-labelledby="forum-title" className="min-w-0">
      <SectionHeader
        id="forum-title"
        title="Dúvidas da turma"
        href="/forum"
        linkLabel="Abrir fórum"
      />
      {data.topics.length ? (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {data.topics.map((topic) => (
            <Link
              key={topic.id}
              href={topic.href}
              className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <MessageSquare
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-slate-400"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 [overflow-wrap:anywhere]">
                    {topic.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{topic.subjectName}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                  {countLabel(topic.replyCount, 'resposta', 'respostas')}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 text-slate-400" />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">Nenhuma dúvida publicada.</p>
        </Card>
      )}
    </section>
  );

  const eventsSection = data && (
    <section aria-labelledby="events-title" className="min-w-0">
      <SectionHeader
        id="events-title"
        title="Próximos encontros e prazos"
        href="/calendario"
        linkLabel="Ver calendário"
      />
      {events.length ? (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {events.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80"
            >
              <div className="w-11 shrink-0 rounded-lg border border-slate-200/80 bg-slate-50 py-1 text-center">
                <span className="block text-sm font-semibold leading-tight tabular-nums text-slate-900">
                  {item.date.slice(-2)}
                </span>
                <span className="block text-[11px] leading-tight text-slate-500">
                  {dateLabel(item.date, { month: 'short' }).replace(/\.$/, '')}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {item.time ?? 'Dia inteiro'} ·{' '}
                  {item.source === 'announcement' ? 'Acontecimento' : 'Prazo de atividade'}
                </p>
              </div>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">Nenhum encontro ou prazo futuro.</p>
        </Card>
      )}
    </section>
  );

  const noticesSection = data && (
    <section aria-labelledby="notice-title" className="min-w-0">
      <SectionHeader
        id="notice-title"
        title="Avisos recentes"
        href="/avisos"
        linkLabel="Ver todos"
      />
      {data.announcements.length ? (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {data.announcements.slice(0, 3).map((notice) => {
            const origin =
              data.subjects.find((subject) => subject.id === notice.subjectId)?.name ??
              data.subjects.find((subject) => subject.classId === notice.classId)?.className;
            return (
              <Link
                key={notice.id}
                href={`/avisos#aviso-${notice.id}`}
                className="block px-4 py-3.5 transition-colors hover:bg-slate-50/80"
              >
                <p className="text-xs text-slate-500">
                  {origin && <span className="font-medium text-brand-700">{origin}</span>}
                  {origin ? ' · ' : ''}
                  <time dateTime={notice.createdAt}>{dateLabel(notice.createdAt)}</time>
                </p>
                <h3 className="mt-1 text-sm font-semibold leading-5 text-slate-900 [overflow-wrap:anywhere]">
                  {notice.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600 [overflow-wrap:anywhere]">
                  {notice.body}
                </p>
              </Link>
            );
          })}
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">Nenhum aviso publicado.</p>
        </Card>
      )}
    </section>
  );

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-0.5 text-sm text-slate-500">Olá, {user?.name.split(' ')[0]}!</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {isAdmin ? 'Painel da administração' : 'Sala dos professores'}
          </h1>
        </div>
      </header>
      {dashboard.loading && <Skeleton />}
      {dashboard.error && (
        <p role="alert" className="mb-6 text-sm text-red-700">
          {dashboard.error.message}{' '}
          <button
            type="button"
            className="font-bold underline underline-offset-4"
            onClick={() => void dashboard.retry()}
          >
            Tentar novamente
          </button>
        </p>
      )}
      {data && (
        <>
          <section
            aria-label="Indicadores"
            className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4"
          >
            <Link
              href="/alunos"
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                  <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                    {isAdmin ? 'Alunos ativos' : 'Meus alunos'}
                  </p>
                  <Users
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                  />
                </div>
                <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900 sm:text-2xl">
                  {data.studentCount}
                </p>
              </div>
              <p className="mt-2 truncate text-[11px] text-slate-500 sm:text-xs">
                {activeClassIds.size > 0
                  ? countLabel(activeClassIds.size, 'turma ativa', 'turmas ativas')
                  : 'Nenhuma turma ativa'}
              </p>
            </Link>

            <Link
              href="/questionarios"
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                  <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                    Devolutivas pendentes
                  </p>
                  <ClipboardCheck
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                  />
                </div>
                <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900 sm:text-2xl">
                  {data.pendingFeedbackCount}
                </p>
              </div>
              <p className="mt-2 truncate text-[11px] text-slate-500 sm:text-xs">
                {data.pendingFeedbackCount > 0 ? 'Aguardando correção' : 'Tudo corrigido'}
              </p>
            </Link>

            {isAdmin ? (
              <Link
                href="/alunos"
                className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                    <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                      Matrículas pendentes
                    </p>
                    <UserPlus
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                    />
                  </div>
                  <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900 sm:text-2xl">
                    {data.pendingEnrollmentCount}
                  </p>
                </div>
                <p className="mt-2 truncate text-[11px] text-slate-500 sm:text-xs">
                  {data.pendingEnrollmentCount > 0
                    ? 'Aguardando confirmação'
                    : 'Nenhuma pendência'}
                </p>
              </Link>
            ) : (
              <Link
                href="/disciplinas"
                className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                    <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                      Disciplinas ativas
                    </p>
                    <BookOpen
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                    />
                  </div>
                  <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900 sm:text-2xl">
                    {activeSubjects.length}
                  </p>
                </div>
                <p className="mt-2 truncate text-[11px] text-slate-500 sm:text-xs">
                  Em turmas ativas
                </p>
              </Link>
            )}
          </section>

          <nav aria-label="Acessos rápidos" className="mb-7 grid gap-3 sm:grid-cols-3">
            {quickActions.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 transition-colors hover:border-brand-200 hover:bg-brand-50/40"
              >
                <item.icon aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
                <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900">
                  {item.label}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </Link>
            ))}
          </nav>

          {isAdmin ? (
            <div className="space-y-6">
              <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
                {subjectsSection}
                {eventsSection}
              </div>
              <div className="grid items-start gap-6 lg:grid-cols-2">
                {noticesSection}
                {forumSection}
              </div>
            </div>
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
              <div className="min-w-0 space-y-6">
                {subjectsSection}
                {deadlinesSection}
                {forumSection}
              </div>
              <aside aria-label="Agenda e avisos" className="min-w-0 space-y-6">
                {eventsSection}
                {noticesSection}
              </aside>
            </div>
          )}
        </>
      )}
    </>
  );
}
