import fs from 'node:fs';
import { scryptSync, createHash } from 'node:crypto';

const settings = JSON.parse(fs.readFileSync(new URL('./seed.json', import.meta.url), 'utf8'));
const enem = JSON.parse(fs.readFileSync(new URL('./fixtures/enem.json', import.meta.url), 'utf8'));
const fixtureSize = name => fs.statSync(new URL(`./fixtures/${name}`, import.meta.url)).size;

/** Server-only scenarios. This module is never imported by the static frontend. */
export function generateSeed({ baseDate, previous } = {}) {
  baseDate ??= new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate) || !Number.isFinite(Date.parse(`${baseDate}T12:00:00Z`)) || new Date(`${baseDate}T12:00:00Z`).toISOString().slice(0, 10) !== baseDate) throw new Error('Data-base inválida. Use AAAA-MM-DD.');
  const day = offset => new Date(Date.parse(`${baseDate}T12:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
  const instant = (offset, time = '12:00:00') => `${day(offset)}T${time}-03:00`;
  const row = data => {
    const feedback = data.feedbackDraft ?? data.feedbackPublished;
    const events = [data.createdAt, data.publishedAt, data.startedAt, data.submittedAt, data.enrolledAt, data.endedAt, data.lastAccess, data.visitedAt, data.emailConfirmedAt, feedback?.createdAt].filter(Boolean);
    const updatedAt = events.sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ?? instant(-30);
    return { revision: 1, updatedAt, updatedBy: feedback?.authorId ?? data.authorId ?? data.userId ?? 'admin', ...data };
  };
  const account = (id, name, role, extra = {}) => row({ id, name, email: `${id}@aja.local.test`, role, active: true, emailConfirmedAt: instant(-30), ...extra });
  const users = [
    account('admin', 'Adriana Gestão', 'admin'),
    account('teacher-a', 'Daniela Estudos', 'teacher'),
    account('teacher-b', 'Bruno Ensino', 'teacher'),
    account('teacher-unassigned', 'Celina Docência', 'teacher'),
    account('student', 'Alex Aprendiz', 'student', { emailConfirmedAt: instant(-91) }),
    account('student-two', 'Bia Aprendiz', 'student'),
    account('student-empty', 'Caio Sem Turma', 'student'),
    account('student-pending', 'Dora Pendente', 'student', { emailConfirmedAt: null }),
    account('student-inactive', 'Eva Inativa', 'student', { active: false })
  ];
  const newUsers = [
    account('rafael', 'Rafael Nunes', 'teacher'),
    account('mauro', 'Mauro Lima', 'teacher'),
    account('helena', 'Helena Prado', 'teacher'),
    account('lia', 'Lia Martins', 'student'),
    account('tomas', 'Tomás Reis', 'student')
  ];
  const question = (id, origin, statement, correct = 0) => row({ id, origin, subject: 'Matemática', topic: 'Proporção', difficulty: 'easy', institution: 'Acervo AJA', year: Number(baseDate.slice(0, 4)), statement, options: ['2', '4', '8', '16'], correct, explanation: 'Compare as quantidades e aplique a razão indicada.' });
  const bank = enem.map(({ enemId, ...entry }) => row({ ...entry, origin: 'bank' }));
  const authored = question('qa1', 'author', 'Uma tabela registra quatro percursos de 2 km. Qual é a distância total percorrida, em quilômetros?', 2);
  const quiz = (id, status, deadline, title, extra = {}) => row({ id, kind: 'quiz', moduleId: 'm1', title, description: 'Leia as questões e registre seu raciocínio.', questionIds: ['q1', 'qa1'], questions: structuredClone([bank[0], authored]), deadline, required: true, allowLate: false, status, authorId: 'teacher-a', ...(status === 'published' ? { publishedAt: instant(-7) } : {}), ...extra });
  const work = (id, moduleId, title, description, authorId, deadline, extra = {}) => row({
    id, kind: 'work', moduleId, title, description, questionIds: [], questions: [], deadline, required: true,
    maxGrade: 10, allowLate: false, status: 'published', authorId, publishedAt: instant(-7), ...extra
  });
  const assessments = [
    quiz('quiz-open', 'published', instant(7, '23:59:59'), 'Simulado de razões e proporções'),
    quiz('quiz-closed', 'published', instant(-1, '23:59:59'), 'Diagnóstico de Matemática'),
    quiz('quiz-no-deadline', 'published', '', 'Treino livre de proporcionalidade', { required: false }),
    quiz('quiz-draft', 'draft', '', 'Revisão de grandezas proporcionais'),
    work('work1', 'm1', 'Portfólio de proporções', 'Selecione uma referência em PDF ou vídeo para discutir as unidades usadas em uma proporção.', 'teacher-a', instant(14, '23:59:59'))
  ];
  const physicsQuiz = quiz('quiz-cinematica', 'published', instant(5, '23:59:59'), 'Simulado de cinemática', {
    moduleId: 'm-pinhao-fisica', authorId: 'rafael', questionIds: ['qa-velocidade', 'qa-distancia'],
    questions: [
      row({ id: 'qa-velocidade', origin: 'author', subject: 'Física', topic: 'Cinemática', difficulty: 'easy',
        institution: 'Cursinho Araucária', year: Number(baseDate.slice(0, 4)), statement: 'Um ônibus percorre 18 km em 30 min. Qual é sua velocidade média?',
        options: ['9 km/h', '18 km/h', '36 km/h', '60 km/h'], correct: 2, explanation: 'Divida 18 km por 0,5 h.' }),
      row({ id: 'qa-distancia', origin: 'author', subject: 'Física', topic: 'Cinemática', difficulty: 'easy',
        institution: 'Cursinho Araucária', year: Number(baseDate.slice(0, 4)), statement: 'Uma ciclista mantém 5 m/s por dois minutos. Qual distância percorre?',
        options: ['10 m', '60 m', '150 m', '600 m'], correct: 3, explanation: 'Multiplique 5 m/s por 120 segundos.' })
    ]
  });
  const newAssessments = [
    physicsQuiz,
    work('work-redacao', 'm-pinha-redacao', 'Redação da semana', 'Defenda uma tese sobre o acesso à cultura. Apresente dois argumentos e uma proposta de intervenção.', 'helena', instant(7, '23:59:59')),
    work('work-reescrita', 'm-pinhao-redacao', 'Oficina de reescrita', 'Defenda uma tese sobre o acesso à cultura. Entregue a segunda versão e destaque uma mudança na argumentação.', 'helena', instant(-1, '23:59:59'), { allowLate: true }),
    work('work-fontes', 'm-pinhao-historia', 'Laboratório de fontes históricas', 'Prepare um fichamento sobre os critérios de cidadania na Primeira República.', 'mauro', '', { status: 'draft', publishedAt: undefined })
  ];
  const feedback = { comment: 'Bom exemplo. Explique a unidade da razão na próxima versão.', grade: 8, authorId: 'teacher-b', createdAt: instant(-1) };
  const pdfSize = fixtureSize('proporcoes.pdf');
  const imageSize = fixtureSize('grupos.png');
  const file = (id, fixture, mime, authorId, purpose, parentType, parentId) => row({ id, fixture, mime, size: fixtureSize(fixture), name: fixture, authorId, purpose, parentType, parentId, status: 'attached', downloadUrl: `/api/v1/files/${id}/content`, createdAt: instant(-7) });
  const enrollment = (id, studentId, classId, status = 'active') => row({ id, studentId, email: `${studentId}@aja.local.test`, classId, status, createdAt: instant(-30), createdBy: 'admin', ...(status === 'pending' ? {} : { enrolledAt: instant(-28) }), ...(status === 'ended' ? { endedAt: instant(-14) } : {}), unassignedAssessmentIds: [] });
  const courseRows = { subjects: [], modules: [], materials: [] };
  const teachers = { exatas: 'rafael', natureza: 'rafael', humanas: 'mauro', linguagens: 'helena' };
  for (const [classId, cohort] of [['c1', 'pinha'], ['c-pinhao', 'pinhao']]) {
    for (const course of settings.curriculum) {
      if (classId === 'c1' && course.id === 'matematica') continue;
      const key = `${cohort}-${course.id}`;
      const teacher = teachers[course.area];
      courseRows.subjects.push(row({ id: `s-${key}`, classId, name: course.name, description: course.module,
        teacherIds: [teacher], color: course.color, icon: course.icon, createdAt: instant(-25) }));
      courseRows.modules.push(row({ id: `m-${key}`, subjectId: `s-${key}`, title: course.module,
        description: course.lesson, order: 1, updatedBy: teacher, createdAt: instant(-24) }));
      courseRows.materials.push(row({ id: `aula-${key}`, moduleId: `m-${key}`, title: course.lesson,
        kind: 'lesson', content: course.content, duration: 12, order: 1, authorId: teacher, createdAt: instant(-23) }));
    }
  }
  const schoolClass = (id, name, code, shift, studentIds, active = true) => row({
    id, name, code, year: Number(day(active ? 0 : -365).slice(0, 4)), shift, active, studentIds
  });
  const credential = u => {
    const salt = createHash('sha256').update(`aja-local-fixture:${u.id}`).digest('hex');
    return { id: `credential-${u.id}`, userId: u.id, algorithm: 'scrypt', salt, hash: scryptSync(`AjaLocal-${u.id}-2031!`, salt, 64).toString('hex') };
  };
  const state = previous ?? {
    meta: { ...settings.meta, baseDate, timeZone: 'America/Sao_Paulo', initializedAt: instant(0, '00:00:00') },
    users,
    credentials: users.map(credential),
    sessions: [], tokens: [], outbox: [], idempotency: [],
    classes: [
      schoolClass('c1', 'Turma Pinha', 'PINHA-N', 'Noite', ['student', 'student-two']),
      schoolClass('c-empty', 'Turma Sapé', 'SAPE-T', 'Tarde', []),
      schoolClass('c-closed', 'Turma Grimpa', 'GRIMPA-N', 'Noite', [], false)
    ],
    enrollments: [
      enrollment('e1', 'student', 'c1'), enrollment('e2', 'student-two', 'c1'),
      enrollment('e-pending', 'student-pending', 'c1', 'pending'),
      row({ ...enrollment('e-ended', 'student', 'c-closed', 'ended'), createdAt: instant(-90),
        enrolledAt: instant(-60), endedAt: instant(-40), updatedAt: instant(-40) })
    ],
    subjects: [row({ id: 's1', classId: 'c1', name: 'Matemática', teacherIds: ['teacher-a', 'teacher-b'], color: 'blue', icon: 'calculator', description: 'Razões e proporções.' }), row({ id: 's-empty', classId: 'c-empty', name: 'Língua Portuguesa', teacherIds: ['teacher-a'], color: 'green', icon: 'book', description: 'Acolhimento e diagnóstico de leitura.' }), row({ id: 's-closed', classId: 'c-closed', name: 'Matemática', teacherIds: ['teacher-a'], color: 'amber', icon: 'book', description: 'Revisão de questões da turma anterior.' })],
    modules: [row({ id: 'm1', subjectId: 's1', title: 'Razões no cotidiano', description: 'Estude, pratique e discuta exemplos.', order: 1 }), row({ id: 'm-closed', subjectId: 's-closed', title: 'Histórico', description: 'Conteúdo da turma encerrada.', order: 1 })],
    materials: [row({ id: 'material-text', moduleId: 'm1', title: 'O que é proporção?', kind: 'lesson', content: 'Uma proporção expressa a igualdade entre duas razões. Compare 4/2 e 8/4: ambas são iguais a 2.', duration: 5, order: 1, authorId: 'teacher-a', createdAt: instant(-7) }), row({ id: 'material-pdf', moduleId: 'm1', title: 'Guia de proporções', kind: 'pdf', content: '', duration: 8, fileName: 'proporcoes.pdf', fileId: 'file-material', localFileId: 'file-material', fileSize: pdfSize, order: 2, authorId: 'teacher-a', createdAt: instant(-7) }), row({ id: 'material-video', moduleId: 'm1', title: 'Escalas cartográficas no Enem', kind: 'video', content: 'Compare a distância medida no mapa com o percurso real.', videoUrl: 'https://www.youtube.com/watch?v=le36vtIZW-w', duration: 10, order: 3, authorId: 'teacher-b', createdAt: instant(-6) })],
    progress: [row({ id: 'progress-student-text', userId: 'student', materialId: 'material-text', completed: true, lastAccess: instant(-2) }), row({ id: 'progress-student-pdf', userId: 'student', materialId: 'material-pdf', completed: false, lastAccess: instant(-1) })],
    questions: bank,
    assessments,
    attempts: [row({ id: 'attempt-draft', assessmentId: 'quiz-open', userId: 'student', startedAt: instant(-1), answers: { q1: 0 }, questionOrder: ['q1', 'qa1'], questions: structuredClone(assessments[0].questions) }), row({ id: 'attempt-sent', assessmentId: 'quiz-closed', userId: 'student', startedAt: instant(-3), submittedAt: instant(-2), answers: { q1: 0, qa1: 2 }, questionOrder: ['q1', 'qa1'], questions: structuredClone(assessments[1].questions), receipt: 'receipt-quiz-student' })],
    submissions: [row({ id: 'submission-waiting', assessmentId: 'work1', userId: 'student', submittedAt: instant(-2), receipt: 'receipt-work-student', attachments: [{ id: 'file-work', kind: 'file', name: 'proporcoes.pdf', size: pdfSize, mime: 'application/pdf' }], feedbackDraft: { ...feedback, grade: 7, comment: 'O guia apresenta a razão corretamente. Inclua a conversão de unidades na explicação.' }, feedbackHistory: [] }), row({ id: 'submission-feedback', assessmentId: 'work1', userId: 'student-two', submittedAt: instant(-3), receipt: 'receipt-work-student-two', attachments: [{ id: 'link-two', kind: 'link', name: 'Escalas cartográficas no Enem', url: 'https://www.youtube.com/watch?v=le36vtIZW-w' }], feedbackPublished: feedback, feedbackHistory: [{ ...feedback }] })],
    files: [file('file-material', 'proporcoes.pdf', 'application/pdf', 'teacher-a', 'material', 'material', 'material-pdf'), file('file-work', 'proporcoes.pdf', 'application/pdf', 'student', 'work', 'submission', 'submission-waiting'), file('file-forum', 'grupos.png', 'image/png', 'student', 'forum', 'topic', 'topic1')],
    topics: [row({ id: 'topic1', classId: 'c1', subjectId: 's1', authorId: 'student', title: 'Como comparar dois grupos?', body: 'No material, por que as razões são iguais?', tags: ['proporção'], createdAt: instant(-3), target: { type: 'material', id: 'material-text' }, attachment: { id: 'file-forum', name: 'grupos.png', mime: 'image/png', size: imageSize }, replies: [row({ id: 'reply1', authorId: 'teacher-a', body: 'Divida cada quantidade pelo mesmo fator e compare as unidades.', createdAt: instant(-2), votes: { student: 1 }, accepted: true })], readBy: ['student', 'teacher-a'] }), row({ id: 'topic-question', classId: 'c1', subjectId: 's1', authorId: 'student-two', title: 'Dúvida na questão do acervo', body: 'Como comparar dois pontos do gráfico quando o tempo de exercício dobra?', tags: [], createdAt: instant(-1), target: { type: 'question', id: 'q2' }, replies: [], readBy: ['student-two'] }), row({ id: 'topic-closed', classId: 'c-closed', subjectId: 's-closed', authorId: 'teacher-a', title: 'Registro da turma anterior', body: 'Material de consulta histórica para a equipe.', tags: [], createdAt: instant(-20), replies: [], readBy: ['teacher-a'] })],
    announcements: [row({ id: 'notice1', classId: 'c1', subjectId: 's1', authorId: 'teacher-a', title: 'Encontro de revisão', body: 'Traga suas dúvidas sobre proporções.', createdAt: instant(-2), notify: true, occurrence: { date: day(3), time: '19:00', allDay: false } }), row({ id: 'notice-all-day', classId: 'c1', authorId: 'admin', title: 'Simulado de primeira fase', body: 'Traga caneta preta, água e documento. Reserve o dia para a prova e a correção comentada.', createdAt: instant(-1), notify: false, occurrence: { date: day(5), allDay: true } })],
    events: [],
    attendance: [row({ id: 'lesson1', subjectId: 's1', date: day(-2), time: '19:00', updatedBy: 'teacher-a', createdAt: instant(-2, '19:55:00'), records: { student: true, 'student-two': false } })],
    visits: [row({ id: 'visit-student-s1', userId: 'student', subjectId: 's1', visitedAt: instant(-4), seenPublicationIds: ['material:material-text'] })],
    audit: [{ id: 'audit-seed', actorId: 'admin', action: 'create', collection: 'classes', targetId: 'c1', createdAt: instant(-30) }]
  };
  const additions = {
    users: newUsers, credentials: newUsers.map(credential), assessments: newAssessments, ...courseRows,
    visits: [
      ...['admin', 'teacher-a', 'teacher-b', 'student', 'student-two']
        .filter(userId => !state.visits.some(visit => visit.userId === userId))
        .map(userId => row({ id: `visit-${userId}-s1`, userId, subjectId: 's1', visitedAt: instant(-1) })),
      ...['lia', 'tomas', 'rafael'].map(userId => row({
        id: `visit-${userId}-pinhao-matematica`, userId, subjectId: 's-pinhao-matematica', visitedAt: instant(-1)
      }))
    ],
    attempts: [row({ id: 'attempt-lia', assessmentId: 'quiz-cinematica', userId: 'lia', startedAt: instant(-1),
      answers: { 'qa-velocidade': 2 }, questionOrder: [...physicsQuiz.questionIds], questions: structuredClone(physicsQuiz.questions) })],
    classes: [schoolClass('c-pinhao', 'Turma Pinhão', 'PINHAO-M', 'Manhã', ['lia', 'tomas'])],
    enrollments: [enrollment('e-lia', 'lia', 'c-pinhao'), enrollment('e-tomas', 'tomas', 'c-pinhao'),
      row({ id: 'e-cancelled', classId: 'c-pinhao', email: 'lista-espera@aja.local.test', status: 'cancelled',
        createdBy: 'admin', createdAt: instant(-12), updatedAt: instant(-9), unassignedAssessmentIds: [] })],
    progress: [row({ id: 'progress-lia-fisica', userId: 'lia', materialId: 'aula-pinhao-fisica', completed: false, lastAccess: instant(-1) })],
    submissions: [
      row({ id: 'submission-reescrita', assessmentId: 'work-reescrita', userId: 'lia', createdAt: instant(-2), attachments: [], feedbackHistory: [] }),
      row({ id: 'submission-tomas', assessmentId: 'work-reescrita', userId: 'tomas', submittedAt: instant(0, '00:00:00'),
        receipt: 'receipt-reescrita-tomas', feedbackHistory: [], attachments: [
          { kind: 'file', fileId: 'file-reescrita', name: 'reescrita.txt' },
          { kind: 'link', name: 'Biblioteca Pública do Paraná', url: 'https://www.bpp.pr.gov.br/' }
        ] })
    ],
    files: [file('file-reescrita', 'reescrita.txt', 'text/plain', 'tomas', 'work', 'submission', 'submission-tomas')],
    topics: [row({ id: 'topic-narrador', classId: 'c-pinhao', subjectId: 's-pinhao-literatura', authorId: 'tomas', title: 'O narrador sabe o que todos pensam?',
        body: 'Um texto em terceira pessoa sempre revela o pensamento de todas as personagens?', tags: ['narrador'], createdAt: instant(-2),
        target: { type: 'material', id: 'aula-pinhao-literatura' }, replies: [], readBy: ['tomas'] })],
    announcements: [row({ id: 'notice-reescrita', classId: 'c-pinhao', subjectId: 's-pinhao-redacao', authorId: 'helena', title: 'Plantão de reescrita',
        body: 'Traga a introdução da sua redação para uma leitura em dupla.', createdAt: instant(-2), notify: false, occurrence: { date: day(2), time: '10:30', allDay: false } }),
      row({ id: 'notice-leitura', classId: 'c-pinhao', subjectId: 's-pinhao-historia', authorId: 'mauro', title: 'Leitura para o próximo encontro',
        body: 'Anote quem a Constituição de 1891 excluía do alistamento eleitoral.', createdAt: instant(-1), notify: false })],
    attendance: [row({ id: 'lesson-pinhao', subjectId: 's-pinhao-fisica', date: day(-4), time: '09:00', updatedBy: 'rafael', createdAt: instant(-4), records: { lia: true, tomas: false } })]
  };
  if (previous?.meta.seedVersion === 'aja-local-1') {
    for (const user of newUsers) {
      if (state.users.some(u => u.email.trim().toLowerCase() === user.email)) {
        throw new Error(`O e-mail de demonstração ${user.email} já está em uso.`);
      }
    }
    const revise = (collection, id, original, changes) => {
      const item = state[collection].find(r => r.id === id && r.revision === 1 && !r.deletedAt);
      if (item && Object.entries(original).every(([field, value]) => item[field] === value)) {
        Object.assign(item, changes, { revision: 2, updatedAt: instant(0, '00:00:00'), updatedBy: 'admin' });
      }
    };
    revise('classes', 'c1', { name: 'Turma Horizonte', code: 'HOR-N' }, { name: 'Turma Pinha', code: 'PINHA-N' });
    revise('classes', 'c-empty', { name: 'Turma Vazia', code: 'VAZ-N' }, { name: 'Turma Sapé', code: 'SAPE-T', shift: 'Tarde' });
    revise('classes', 'c-closed', { name: 'Turma Encerrada', code: 'ENC-N' }, { name: 'Turma Grimpa', code: 'GRIMPA-N' });
    revise('subjects', 's-empty', { name: 'Matemática — nova turma' }, { name: 'Língua Portuguesa', description: 'Acolhimento e diagnóstico de leitura.' });
    revise('subjects', 's-closed', { name: 'Matemática — histórico' }, { name: 'Matemática' });
    revise('materials', 'material-video', { videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' }, {
      title: 'Escalas cartográficas no Enem', content: 'Compare a distância medida no mapa com o percurso real.', videoUrl: 'https://www.youtube.com/watch?v=le36vtIZW-w'
    });
    for (const quiz of assessments.filter(a => a.kind === 'quiz')) {
      revise('assessments', quiz.id, { title: `Proporções — ${quiz.id}` }, { title: quiz.title });
    }
  }
  const append = collections => {
    for (const [collection, rows] of Object.entries(collections)) {
      for (const item of rows) {
        if (state[collection].some(r => r.id === item.id)) throw new Error(`Conflito no seed em ${collection}/${item.id}.`);
      }
      state[collection].push(...rows);
    }
  };
  if (!previous || previous.meta.seedVersion === 'aja-local-1') append(additions);
  if (previous) {
    for (const question of bank) {
      const index = state.questions.findIndex(item => item.id === question.id);
      if (index < 0) state.questions.push(question);
      else if (state.questions[index].institution === 'Acervo AJA') state.questions[index] = question;
    }
    const oldTopic = state.topics.find(item => item.id === 'topic-question' && item.revision === 1 && item.body === 'Como identificar o dobro?');
    if (oldTopic) oldTopic.body = 'Como comparar dois pontos do gráfico quando o tempo de exercício dobra?';
  }
  const physics = 's-pinha-fisica';
  const writing = 's-pinha-redacao';
  const history = 's-pinha-historia';
  const physicsReport = 'work-pinha-relatorio';
  const correctedEssay = 'work-pinha-diagnostica';
  const physicsTopic = 'topic-pinha-cinematica';
  const writingTopic = 'topic-pinha-repertorio';
  const physicsImage = file('file-pinha-jpg', 'trajeto-onibus.jpg', 'image/jpeg', 'student', 'forum', 'topic', physicsTopic);
  const writingImage = file('file-pinha-webp', 'plano-redacao.webp', 'image/webp', 'student-two', 'forum', 'topic', writingTopic);
  const report = file('file-pinha-csv', 'trajeto-onibus.csv', 'text/csv', 'student', 'work', 'submission', 'submission-pinha-relatorio');
  const essay = file('file-pinha-texto', 'redacao-alex.txt', 'text/plain', 'student', 'work', 'submission', 'submission-pinha-corrigida');
  const attachment = asset => ({ id: asset.id, name: asset.name, mime: asset.mime, size: asset.size });
  const essayFeedback = [
    { comment: 'Boa tese. Detalhe como a prefeitura acompanharia a circulação dos livros.', grade: 800, authorId: 'helena', createdAt: instant(-3) },
    { comment: 'A proposta tem agente, ação e acompanhamento claros. Desenvolva um segundo argumento no próximo texto.', grade: 880, authorId: 'helena', createdAt: instant(-2) }
  ];
  const studentVisits = state.visits.filter(visit => visit.userId === 'student');
  const firstVisit = Math.min(Date.parse(instant(-25)),
    ...studentVisits.map(visit => Date.parse(visit.seenAt ?? visit.visitedAt)).filter(Number.isFinite));
  const pinha = {
    assessments: [
      work(physicsReport, 'm-pinha-fisica', 'Relatório: o trajeto do ônibus', 'Entregue a tabela do percurso em CSV e explique como calculou a velocidade média.', 'rafael', instant(-6, '23:59:59'), { allowLate: true }),
      work(correctedEssay, 'm-pinha-redacao', 'Redação diagnóstica: acesso à cultura', 'Defenda uma tese e proponha uma intervenção para ampliar o acesso às bibliotecas.', 'helena', instant(-3, '23:59:59'), { maxGrade: 1000, required: false })
    ],
    materials: [
      row({ id: 'aula-pinha-fisica-revisao', moduleId: 'm-pinha-fisica', title: 'Da tabela ao gráfico de posição', kind: 'lesson', content: 'O ônibus sai do terminal no tempo zero. Aos 15 minutos está no quilômetro 9, e aos 30 minutos no quilômetro 18. Monte a tabela e explique por que a inclinação é constante.', duration: 10, order: 2, authorId: 'rafael', createdAt: instant(-8) }),
      row({ id: 'aula-pinha-redacao-revisao', moduleId: 'm-pinha-redacao', title: 'Checklist de reescrita', kind: 'lesson', content: 'Sublinhe a tese e verifique se cada parágrafo traz uma afirmação e uma evidência. Termine com agente, ação, meio e finalidade da proposta.', duration: 8, order: 2, authorId: 'helena', createdAt: instant(-8) })
    ],
    progress: [
      row({ id: 'progress-pinha-redacao', userId: 'student', materialId: 'aula-pinha-redacao', completed: true, lastAccess: instant(-3) }),
      row({ id: 'progress-pinha-fisica', userId: 'student', materialId: 'aula-pinha-fisica', completed: true, lastAccess: instant(-2) })
    ],
    submissions: [
      row({ id: 'submission-pinha-rascunho', assessmentId: 'work-redacao', userId: 'student', createdAt: instant(-3),
        attachments: [{ kind: 'link', name: 'Biblioteca Pública do Paraná', url: 'https://www.bpp.pr.gov.br/' }], feedbackHistory: [] }),
      row({ id: 'submission-pinha-relatorio', assessmentId: physicsReport, userId: 'student', submittedAt: instant(-4), receipt: 'receipt-pinha-fisica',
        attachments: [{ kind: 'file', fileId: report.id, name: report.name }],
        feedbackDraft: { grade: 8, comment: 'A tabela está certa. Explique por que 30 minutos correspondem a meia hora.', authorId: 'rafael', createdAt: instant(-2) }, feedbackHistory: [] }),
      row({ id: 'submission-pinha-corrigida', assessmentId: correctedEssay, userId: 'student', submittedAt: instant(-5), receipt: 'receipt-pinha-redacao',
        attachments: [{ kind: 'file', fileId: essay.id, name: essay.name }], feedbackPublished: essayFeedback[1], feedbackHistory: essayFeedback })
    ],
    files: [file('file-enem-pratica', 'enem-2019-54448.png', 'image/png', 'admin', 'question', 'question', 'q2'), physicsImage, writingImage, report, essay],
    topics: [
      row({ id: physicsTopic, classId: 'c1', subjectId: physics, authorId: 'student', title: 'O que indica a inclinação da reta?',
        body: 'Anexei um gráfico com 9 km aos 15 minutos e 18 km aos 30 minutos. Como encontrar a velocidade em km/h?', tags: ['cinemática', 'gráficos'],
        createdAt: instant(-4), updatedAt: instant(-1), target: { type: 'material', id: 'aula-pinha-fisica-revisao' },
        attachment: attachment(physicsImage), readBy: ['student'],
        replies: [row({ id: 'reply-pinha-velocidade', authorId: 'rafael', body: 'Divida 18 km por 0,5 h. O resultado de 36 km/h coincide com o cálculo no primeiro trecho.', createdAt: instant(-2),
          accepted: true, votes: { student: 1 } })] }),
      row({ id: writingTopic, classId: 'c1', subjectId: writing, authorId: 'student-two', title: 'Como medir o acesso às bibliotecas?',
        body: 'O esquema liga o preço do ônibus à proposta de empréstimo nos terminais. Qual indicador você usaria?', tags: ['redação', 'intervenção'],
        createdAt: instant(-1), target: { type: 'material', id: 'aula-pinha-redacao-revisao' }, attachment: attachment(writingImage), readBy: ['student-two'], replies: [] })
    ],
    announcements: [
      row({ id: 'notice-pinha-plantao', classId: 'c1', subjectId: writing, authorId: 'helena', title: 'Plantão de redação',
        body: 'Traga a introdução e pelo menos um argumento. Vamos trabalhar a reescrita em duplas.', notify: false, createdAt: instant(-1), occurrence: { date: day(2), time: '19:00', allDay: false } }),
      row({ id: 'notice-pinha-historia', classId: 'c1', subjectId: history, authorId: 'mauro', title: 'Leitura para a aula de História',
        body: 'Anote uma diferença entre ter direito ao voto e conseguir exercê-lo na Primeira República.', notify: false, createdAt: instant(-3) })
    ],
    attendance: [
      row({ id: 'lesson-pinha-fisica', subjectId: physics, date: day(-7), time: '19:00', updatedBy: 'rafael', createdAt: instant(-7, '20:00:00'), records: { student: true, 'student-two': false } }),
      row({ id: 'lesson-pinha-redacao', subjectId: writing, date: day(-6), time: '19:00', updatedBy: 'helena', createdAt: instant(-6, '20:00:00'), records: { student: false, 'student-two': true } }),
      row({ id: 'lesson-pinha-historia', subjectId: history, date: day(-4), time: '19:00', updatedBy: 'mauro', createdAt: instant(-4, '20:00:00'), records: { student: true, 'student-two': true } })
    ],
    visits: [physics, writing, history].filter(subjectId => !studentVisits.some(visit => visit.subjectId === subjectId))
      .map((subjectId, index) => row({ id: `visit-student-${subjectId}`, subjectId, userId: 'student',
        visitedAt: new Date(firstVisit - (index + 1) * 3600000).toISOString(), seenPublicationIds: [] }))
  };
  append(pinha);
  const codes = state.classes.filter(c => !c.deletedAt).map(c => c.code.trim().toUpperCase());
  if (new Set(codes).size !== codes.length) throw new Error('Código de turma em uso ao carregar o cursinho.');
  state.meta.seedVersion = settings.meta.seedVersion;
  return state;
}
