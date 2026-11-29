'use client';

import { useId, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { Avatar, Badge } from '@/components/ui';
import { cn, countLabel, textMatch } from '@/lib/utils';

export interface StudentPickerOption {
  id: string;
  name: string;
  email: string;
  alreadyEnrolled: boolean;
  emailConfirmed: boolean;
}

export function StudentEnrollmentPicker({
  options,
  selectedEmails,
  loading,
  disabled,
  onToggle
}: {
  options: readonly StudentPickerOption[];
  selectedEmails: ReadonlySet<string>;
  loading?: boolean;
  disabled?: boolean;
  onToggle: (email: string, checked: boolean) => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState('');

  const selectedOptions = useMemo(
    () =>
      options.filter(
        (option) => !option.alreadyEnrolled && selectedEmails.has(option.email.toLowerCase())
      ),
    [options, selectedEmails]
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim();
    const list = trimmed
      ? options.filter(
          (option) => textMatch(option.name, trimmed) || textMatch(option.email, trimmed)
        )
      : options;
    return [...list].sort(
      (a, b) =>
        Number(a.alreadyEnrolled) - Number(b.alreadyEnrolled) ||
        a.name.localeCompare(b.name, 'pt-BR')
    );
  }, [options, query]);

  return (
    <fieldset disabled={disabled} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-medium text-slate-700">Alunos cadastrados</legend>
        <span className="text-xs font-medium text-slate-500">
          {selectedOptions.length
            ? countLabel(selectedOptions.length, 'aluno selecionado', 'alunos selecionados')
            : 'Nenhum selecionado'}
        </span>
      </div>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Alunos selecionados">
          {selectedOptions.map((option) => (
            <span
              key={option.id}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-brand-200 bg-brand-50 py-1 pl-1.5 pr-2 text-xs font-medium text-brand-900"
            >
              <Avatar name={option.name} size="sm" />
              <span className="truncate">{option.name}</span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remover ${option.name} da seleção`}
                onClick={() => onToggle(option.email, false)}
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-brand-700 transition-colors hover:bg-brand-200/70 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-50"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}

      {loading ? (
        <p className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-500">
          Carregando alunos cadastrados…
        </p>
      ) : options.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="relative border-b border-slate-100 bg-slate-50/70 px-3 py-2">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              id={searchId}
              type="text"
              role="searchbox"
              aria-label="Buscar aluno cadastrado por nome ou e-mail"
              placeholder="Buscar aluno por nome ou e-mail…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            {query && (
              <button
                type="button"
                aria-label="Limpar busca de aluno"
                onClick={() => setQuery('')}
                className="absolute right-5 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>

          {filtered.length > 0 ? (
            <ul role="list" className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
              {filtered.map((option) => {
                const checked = selectedEmails.has(option.email.toLowerCase());
                const rowDisabled = disabled || option.alreadyEnrolled;
                return (
                  <li key={option.id}>
                    <label
                      className={cn(
                        'flex items-center gap-3 px-3.5 py-2.5 transition-colors',
                        rowDisabled
                          ? 'cursor-not-allowed bg-slate-50/60 opacity-75'
                          : checked
                            ? 'cursor-pointer bg-brand-50/60 hover:bg-brand-50'
                            : 'cursor-pointer hover:bg-slate-50'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={rowDisabled}
                        onChange={(event) => onToggle(option.email, event.target.checked)}
                        className="peer sr-only"
                      />
                      <Avatar name={option.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-900">
                            {option.name}
                          </span>
                          {!option.emailConfirmed && !option.alreadyEnrolled && (
                            <Badge tone="amber">Não confirmado</Badge>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {option.email}
                        </span>
                      </span>
                      {option.alreadyEnrolled ? (
                        <Badge tone="green">Na turma</Badge>
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600',
                            checked
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-slate-300 bg-white text-transparent'
                          )}
                        >
                          <Check className="size-3.5" strokeWidth={2.5} />
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-slate-500">
              <span>Nenhum aluno encontrado para “{query.trim()}”.</span>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900"
              >
                Limpar busca
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-500">
          Nenhum aluno cadastrado encontrado. Você pode convidar por e-mail abaixo.
        </p>
      )}
    </fieldset>
  );
}
