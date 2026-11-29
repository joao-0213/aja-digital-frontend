'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileUp,
  MessageSquare
} from 'lucide-react';
import { Badge, Card, Empty, Skeleton } from '@/components/ui';
import { countLabel, dateLabel, percent } from '@/lib/utils';
import { sortByDeadlineAsc } from '@/lib/academic-format';
import { dashboardDeadlineParts } from '../lib/dashboard-time';
import { useAssessmentsApi } from '@/features/assessments';
import { useMaterialsApi } from '@/features/materials';
import { SubjectCard } from '@/features/subjects';
import { EnrollmentStatus } from '@/features/students';
import { useHttpQuery } from '@/hooks/use-http-query';
import { useSession } from '@/providers/app-context';
import { isStudentDashboard } from '../api';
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

export function StudentDashboard() {
  const { user, sessionKey } = useSession();
  const api = useDashboardApi();
  const assessmentsApi = useAssessmentsApi();
  const materialsApi = useMaterialsApi();
  const isStudent = user?.role === 'student';
  const dashboard = useHttpQuery(
    { sessionKey, key: ['dashboard', 'student'] },
    useCallback((signal) => api.read(signal), [api]),
    isStudent
  );
  const attempts = useHttpQuery(
    { sessionKey, key: ['dashboard', 'attempts'] },
    useCallback(
      (signal) => assessmentsApi.allAttempts({}, signal, sessionKey),
      [assessmentsApi, sessionKey]
    ),
    isStudent
  );
  const submissions = useHttpQuery(
    { sessionKey, key: ['dashboard', 'submissions'] },
    useCallback(
      (signal) => assessmentsApi.allSubmissions({}, signal, sessionKey),
      [assessmentsApi, sessionKey]
    ),
    isStudent
  );
  const data = isStudentDashboard(dashboard.data) ? dashboard.data : undefined;
  const subjectIdsKey = (data?.subjects ?? []).map((item) => item.id).join(',');
  const subjectMaterials = useHttpQuery(
    { sessionKey, key: ['dashboard', 'subject-materials', subjectIdsKey] },
    useCallback(
      async (signal) => {
        const ids = subjectIdsKey ? subjectIdsKey.split(',') : [];
        const entries = await Promise.all(
          ids.map(async (subjectId) => {
            try {
              const items = await materialsApi.all({ subjectId }, signal);
              return [subjectId, items.map((item) => item.id)] as const;
            } catch {
              return [subjectId, [] as string[]] as const;
            }
          })
        );
        return Object.fromEntries(entries) as Record<string, string[]>;
      },
      [materialsApi, subjectIdsKey]
    ),
    isStudent && !!subjectIdsKey
  );

  const events = upcomingMeetings(data?.upcoming ?? []);
  const completedMaterialIds = new Set(
    (data?.progress ?? []).filter((item) => item.completed).map((item) => item.materialId)
  );
  const submittedQuizIds = new Set(
    (attempts.data ?? [])
      .filter((item) => item.userId === user?.id && item.submittedAt)
      .map((item) => item.assessmentId)
  );
  const inProgressQuizIds = new Set(
    (attempts.data ?? [])
      .filter((item) => item.userId === user?.id && !item.submittedAt)
      .map((item) => item.assessmentId)
  );
  const submittedWorkIds = new Set(
    (submissions.data ?? [])
      .filter((item) => item.userId === user?.id && item.submittedAt)
      .map((item) => item.assessmentId)
  );
  const inProgressWorkIds = new Set(
    (submissions.data ?? [])
      .filter((item) => item.userId === user?.id && !item.submittedAt)
      .map((item) => item.assessmentId)
  );
  const pendingAssessments = sortByDeadlineAsc(
    (data?.assessments ?? []).filter((item) =>
      item.kind === 'quiz' ? !submittedQuizIds.has(item.id) : !submittedWorkIds.has(item.id)
    )
  );
  const materialsPct = data ? percent(data.completedMaterials, data.totalMaterials) : 0;
  const totalAssessments = data?.assessments.length ?? 0;
  const assessmentCountsReady = !attempts.loading && !submissions.loading;
  const pendingCount = assessmentCountsReady
    ? pendingAssessments.length
    : (data?.pendingAssessmentCount ?? 0);
  const completedAssessments = Math.max(0, totalAssessments - pendingCount);
  const assessmentsPct = percent(completedAssessments, totalAssessments);
  const nextPendingDeadline = pendingAssessments.find((item) => item.deadline)?.deadline ?? null;
  const nextPendingParts = dashboardDeadlineParts(nextPendingDeadline);

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mb-0.5 text-sm text-slate-500">Olá, {user?.name.split(' ')[0]}!</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Meu painel
          </h1>
        </div>
      </header>
      <EnrollmentStatus />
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
            aria-label="Resumo dos estudos"
            className="mb-7 grid grid-cols-3 gap-2.5 sm:gap-4"
          >
            <Link
              href="/materiais"
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                  <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                    Materiais concluídos
                  </p>
                  <BookOpenCheck
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-1 tabular-nums">
                  <p className="text-lg font-semibold text-slate-900 sm:text-2xl">
                    {data.completedMaterials}
                    <span className="text-xs font-normal text-slate-500 sm:text-sm">
                      {' '}
                      de {data.totalMaterials}
                    </span>
                  </p>
                  <span className="text-[11px] font-semibold text-brand-700 sm:text-xs">
                    {materialsPct}%
                  </span>
                </div>
              </div>
              <div
                className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${materialsPct}%` }}
                />
              </div>
            </Link>

            <Link
              href="/questionarios"
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                  <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                    Atividades concluídas
                  </p>
                  <CheckCircle2
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-1 tabular-nums">
                  <p className="text-lg font-semibold text-slate-900 sm:text-2xl">
                    {completedAssessments}
                    {totalAssessments > 0 && (
                      <span className="text-xs font-normal text-slate-500 sm:text-sm">
                        {' '}
                        de {totalAssessments}
                      </span>
                    )}
                  </p>
                  {totalAssessments > 0 && (
                    <span className="text-[11px] font-semibold text-brand-700 sm:text-xs">
                      {assessmentsPct}%
                    </span>
                  )}
                </div>
              </div>
              <div
                className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${assessmentsPct}%` }}
                />
              </div>
            </Link>

            <Link
              href="/questionarios"
              className="group flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-1.5 sm:items-center sm:gap-2">
                  <p className="min-w-0 text-[11px] font-medium leading-tight text-slate-500 sm:text-xs">
                    {pendingCount === 1 ? 'Atividade pendente' : 'Atividades pendentes'}
                  </p>
                  <ClipboardList
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-brand-600 sm:size-4"
                  />
                </div>
                <p className="mt-2 text-lg font-semibold tabular-nums text-slate-900 sm:text-2xl">
                  {pendingCount}
                </p>
              </div>
              <p className="mt-2 truncate text-[11px] text-slate-500 sm:text-xs">
                {pendingCount === 0
                  ? 'Tudo em dia'
                  : nextPendingParts
                    ? `Próxima entrega: ${nextPendingParts.date}`
                    : 'Sem prazo definido'}
              </p>
            </Link>
          </section>

          {!data.subjects.length ? (
            <Empty
              title="Nenhuma disciplina disponível"
              description="Quando sua matrícula em uma turma estiver ativa, as disciplinas, atividades e avisos aparecerão aqui."
            />
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
              <div className="min-w-0 space-y-6">
                <section aria-labelledby="student-subjects">
                  <SectionHeader
                    id="student-subjects"
                    title="Minhas disciplinas"
                    href="/disciplinas"
                    linkLabel="Ver todas"
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    {data.subjects.map((subject) => {
                      const ids = subjectMaterials.data?.[subject.id];
                      const subjectProgress =
                        ids && ids.length > 0
                          ? {
                              completed: ids.filter((id) => completedMaterialIds.has(id)).length,
                              total: ids.length
                            }
                          : undefined;
                      return (
                        <SubjectCard
                          key={subject.id}
                          subject={subject}
                          progress={subjectProgress}
                        />
                      );
                    })}
                  </div>
                </section>

                <section aria-labelledby="student-deadlines">
                  <SectionHeader
                    id="student-deadlines"
                    title="Próximas entregas"
                    href="/questionarios"
                    linkLabel="Ver atividades"
                  />
                  {pendingAssessments.length ? (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {pendingAssessments.map((item) => {
                        const inProgress =
                          item.kind === 'quiz'
                            ? inProgressQuizIds.has(item.id)
                            : inProgressWorkIds.has(item.id);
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
                        const actionLabel = inProgress
                          ? 'Retomar'
                          : item.kind === 'work'
                            ? 'Entregar'
                            : 'Iniciar';

                        return (
                          <Link
                            key={item.id}
                            href={`/questionarios/responder?id=${encodeURIComponent(item.id)}`}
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
                                <KindIcon
                                  aria-hidden="true"
                                  className="size-4 shrink-0 text-slate-400"
                                />
                                <h3 className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                                  {item.title}
                                </h3>
                                <Badge tone={inProgress ? 'blue' : 'purple'}>
                                  {inProgress ? 'Em andamento' : 'Pendente'}
                                </Badge>
                              </div>
                              <p className="mt-1 text-xs text-slate-500">{meta}</p>
                            </div>

                            <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-700">
                              {actionLabel}
                              <ChevronRight aria-hidden="true" className="size-4" />
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  ) : (
                    <Card>
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2
                          aria-hidden="true"
                          className="size-5 shrink-0 text-emerald-600"
                        />
                        <p className="text-sm text-slate-600">
                          Nenhuma entrega pendente. Você está em dia com suas atividades.
                        </p>
                      </div>
                    </Card>
                  )}
                </section>

                <section aria-labelledby="student-forum">
                  <SectionHeader
                    id="student-forum"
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
              </div>

              <aside aria-label="Agenda e avisos" className="min-w-0 space-y-6">
                <section aria-labelledby="student-events" className="min-w-0">
                  <SectionHeader
                    id="student-events"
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
                            <p className="truncate text-sm font-medium text-slate-900">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.time ?? 'Dia inteiro'} ·{' '}
                              {item.source === 'announcement'
                                ? 'Acontecimento'
                                : 'Prazo de atividade'}
                            </p>
                          </div>
                          <ChevronRight
                            aria-hidden="true"
                            className="size-4 shrink-0 text-slate-400"
                          />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <Card>
                      <p className="text-sm text-slate-500">Nenhum encontro ou prazo futuro.</p>
                    </Card>
                  )}
                </section>

                <section aria-labelledby="student-notices" className="min-w-0">
                  <SectionHeader
                    id="student-notices"
                    title="Avisos recentes"
                    href="/avisos"
                    linkLabel="Ver todos"
                  />
                  {data.announcements.length ? (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {data.announcements.map((notice) => {
                        const origin =
                          data.subjects.find((subject) => subject.id === notice.subjectId)?.name ??
                          data.subjects.find((subject) => subject.classId === notice.classId)
                            ?.className;
                        return (
                          <Link
                            key={notice.id}
                            href={`/avisos#aviso-${notice.id}`}
                            className="block px-4 py-3.5 transition-colors hover:bg-slate-50/80"
                          >
                            <p className="text-xs text-slate-500">
                              {origin && (
                                <span className="font-medium text-brand-700">{origin}</span>
                              )}
                              {origin ? ' · ' : ''}
                              <time dateTime={notice.createdAt}>
                                {dateLabel(notice.createdAt)}
                              </time>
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
              </aside>
            </div>
          )}
        </>
      )}
    </>
  );
}
