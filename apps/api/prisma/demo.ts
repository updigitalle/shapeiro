/**
 * Enche uma academia VAZIA com dados fictícios de demonstração (alunos, planos, pagamentos, entradas, aulas, treinos).
 *
 *   Docker: docker compose exec api /app/node_modules/.bin/tsx apps/api/prisma/demo.ts <slug-da-academia>
 *
 * Recusa academia que já tenha aluno ou plano. Telefones (22) 90000-00xx e e-mails .example não pertencem a ninguém.
 *
 *   --atualizar  traz a demonstração até hoje (entradas, pagamentos, aulas e treinos dos dias que passaram). Só acrescenta
 *                e recebe, não apaga nada; rode de novo antes de cada apresentação.
 *   --melhorar   completa uma academia já criada por este script (contato, matrículas do mês e feriados), uma única vez.
 *
 * DEMO_AGORA (data ISO) simula outro dia nos testes.
 */
import { randomUUID } from 'node:crypto';
import { PrismaClient, type ExerciseCategory, type ModalityCategory, type PaymentMethod, type Prisma } from '@prisma/client';
import { DEFAULT_BUSINESS_RULES as RULES } from '@shapeiro/contracts';
import {
  addDays, addMonths, businessDateOf, businessDateToDateColumn as col, diffDays, expiryInstant, startOfBusinessDay, zonedInstant,
} from '../src/common/utils/business-time';
import { periodEndDate } from '../src/modules/subscriptions/subscription-rules';

const TZ = 'America/Sao_Paulo';
const now = process.env.DEMO_AGORA ? new Date(process.env.DEMO_AGORA) : new Date();
const today = businessDateOf(now, TZ);
let seed = 20261223;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;
const at = (date: string, hour: number, minute = int(0, 59)) => zonedInstant(date, hour * 3600 + minute * 60, TZ);
const weekday = (date: string) => col(date).getUTCDay();
const br = (date: string) => date.split('-').reverse().join('/');

const WOMEN = ['Ana Beatriz Moura', 'Camila Teixeira', 'Fernanda Lopes', 'Juliana Prado', 'Larissa Antunes', 'Mariana Falcão', 'Patrícia Gomes',
  'Renata Siqueira', 'Bianca Rangel', 'Carolina Meireles', 'Débora Pinheiro', 'Elaine Castro', 'Gabriela Nunes', 'Helena Barreto', 'Isabela Fontes',
  'Jéssica Amaral', 'Luana Ribeiro', 'Natália Duarte', 'Priscila Rocha', 'Sabrina Melo', 'Tatiane Correia', 'Vanessa Aguiar', 'Yasmin Couto',
  'Aline Macedo', 'Clara Vasconcelos', 'Daniela Freitas', 'Lívia Sampaio', 'Simone Azevedo', 'Raquel Bastos', 'Letícia Viana'];
const MEN = ['André Monteiro', 'Bruno Cardoso', 'Caio Mendonça', 'Diego Farias', 'Eduardo Pacheco', 'Felipe Andrade', 'Gustavo Leal', 'Henrique Sales',
  'Igor Batista', 'João Pedro Lima', 'Leonardo Queiroz', 'Marcelo Tavares', 'Nicolas Braga', 'Otávio Campos', 'Paulo Henrique Reis', 'Rafael Guimarães',
  'Rodrigo Peixoto', 'Samuel Brito', 'Thiago Neves', 'Vinícius Porto', 'Wesley Cunha', 'Alexandre Dias', 'Daniel Moraes', 'Fábio Serrano',
  'Hugo Valente', 'Lucas Figueiredo', 'Matheus Arruda', 'Renan Toledo'];

const MODALITIES: Array<[key: string, name: string, category: ModalityCategory, color: string, minutes: number, booking: boolean]> = [
  ['musc', 'Musculação', 'STRENGTH', '#7C8C2E', 60, false], ['jiu', 'Jiu-jitsu', 'MARTIAL_ARTS', '#2563EB', 60, true],
  ['muay', 'Muay Thai', 'MARTIAL_ARTS', '#DC2626', 60, true], ['pil', 'Pilates', 'PILATES', '#A855F7', 50, true],
  ['danca', 'Dança', 'DANCE', '#EC4899', 50, true],
];
const PLANS = [
  { key: 'musc', name: 'Musculação', cents: 11990, cycle: 'MONTHLY', renew: true, mods: ['musc'], weight: 26 },
  { key: 'luta', name: 'Lutas', cents: 13990, cycle: 'MONTHLY', renew: true, mods: ['jiu', 'muay'], weight: 11 },
  { key: 'pil', name: 'Pilates', cents: 18990, cycle: 'MONTHLY', renew: true, mods: ['pil'], weight: 8 },
  { key: 'full', name: 'Livre (todas as modalidades)', cents: 21990, cycle: 'MONTHLY', renew: true, mods: ['musc', 'jiu', 'muay', 'pil', 'danca'], weight: 7 },
  { key: 'tri', name: 'Musculação + Dança trimestral', cents: 38970, cycle: 'QUARTERLY', renew: false, mods: ['musc', 'danca'], weight: 6 },
] as const;
const TEAM: Array<[key: string, name: string, role: string, specialties: ModalityCategory[], cref: string | null]> = [
  ['rafa', 'Rafaela Couto', 'RECEPTIONIST', [], null], ['marcos', 'Marcos Vilela', 'INSTRUCTOR', ['STRENGTH', 'FUNCTIONAL'], '000001-G/RJ'],
  ['tiago', 'Tiago Sampaio', 'INSTRUCTOR', ['MARTIAL_ARTS'], '000002-G/RJ'], ['bia', 'Beatriz Nogueira', 'INSTRUCTOR', ['PILATES', 'DANCE'], '000003-G/RJ'],
];
/** [modalidade, professor, dias da semana, hora, vagas, sala] */
const CLASSES: Array<[string, string, number[], number, number, string]> = [
  ['jiu', 'tiago', [1, 3, 5], 19, 20, 'Tatame'], ['muay', 'tiago', [2, 4], 19, 20, 'Tatame'], ['muay', 'tiago', [1, 3, 5], 7, 16, 'Tatame'],
  ['pil', 'bia', [1, 2, 3, 4, 5], 8, 8, 'Estúdio'], ['pil', 'bia', [2, 4], 18, 8, 'Estúdio'], ['danca', 'bia', [1, 3, 5], 18, 25, 'Sala de dança'],
  ['danca', 'bia', [6], 9, 25, 'Sala de dança'],
];
type Item = [name: string, category: ExerciseCategory, sets: number, reps: string, kg: number];
const SHEETS: Array<{ name: string; goal: 'HYPERTROPHY' | 'WEIGHT_LOSS' | 'STRENGTH'; level: 'BEGINNER' | 'INTERMEDIATE'; days: Array<[string, string, Item[]]> }> = [
  { name: 'Hipertrofia ABC', goal: 'HYPERTROPHY', level: 'INTERMEDIATE', days: [
    ['A', 'Peito, ombro e tríceps', [['Supino reto com barra', 'CHEST', 4, '8-10', 40], ['Supino inclinado com halteres', 'CHEST', 3, '10', 16],
      ['Desenvolvimento com halteres', 'SHOULDERS', 3, '10', 12], ['Elevação lateral com halteres', 'SHOULDERS', 3, '12', 7], ['Tríceps corda', 'ARMS', 3, '12', 20]]],
    ['B', 'Costas e bíceps', [['Puxada alta (pulldown)', 'BACK', 4, '10', 45], ['Remada curvada com barra', 'BACK', 3, '10', 35],
      ['Remada sentada na polia', 'BACK', 3, '12', 40], ['Rosca direta com barra', 'ARMS', 3, '10', 20], ['Rosca martelo com halteres', 'ARMS', 3, '12', 10]]],
    ['C', 'Pernas', [['Agachamento livre com barra', 'LEGS', 4, '8-10', 50], ['Leg press 45°', 'LEGS', 4, '12', 120], ['Cadeira extensora', 'LEGS', 3, '12', 40],
      ['Mesa flexora', 'LEGS', 3, '12', 30], ['Panturrilha em pé', 'CALVES', 4, '15', 40]]]] },
  { name: 'Emagrecimento AB', goal: 'WEIGHT_LOSS', level: 'BEGINNER', days: [
    ['A', 'Superior e abdômen', [['Supino na máquina', 'CHEST', 3, '15', 20], ['Puxada alta (pulldown)', 'BACK', 3, '15', 30],
      ['Desenvolvimento na máquina', 'SHOULDERS', 3, '15', 15], ['Prancha', 'ABS', 3, '30', 0], ['Abdominal reto', 'ABS', 3, '20', 0]]],
    ['B', 'Inferior', [['Leg press 45°', 'LEGS', 3, '15', 70], ['Cadeira extensora', 'LEGS', 3, '15', 25], ['Cadeira abdutora', 'LEGS', 3, '20', 30],
      ['Elevação pélvica com barra', 'LEGS', 3, '12', 30], ['Panturrilha em pé', 'CALVES', 3, '20', 20]]]] },
];

async function build(tx: Prisma.TransactionClient, org: { id: string }): Promise<Record<string, number>> {
  const organizationId = org.id;
  const base = { organizationId };
  const unit = await tx.unit.findFirstOrThrow({ where: { organizationId, isDefault: true } });
  const owner = await tx.user.findFirstOrThrow({ where: { organizationId, role: { code: 'OWNER' } } });
  const roles = new Map((await tx.role.findMany({ where: base })).map((r) => [r.code as string, r.id]));

  const staff = new Map<string, string>([['dono', owner.id]]);
  for (const [key, fullName, role, specialties, crefNumber] of TEAM) {
    const roleId = roles.get(role);
    if (!roleId) throw new Error(`Perfil ${role} não existe (há: ${[...roles.keys()].join(', ')}).`);
    const email = `${key}.${randomUUID().slice(0, 6)}@demo.example`;
    const account = await tx.account.create({ data: { email } });
    const user = await tx.user.create({ data: { ...base, roleId, accountId: account.id, email, fullName, specialties, crefNumber, allUnitsAccess: true } });
    await tx.userUnitAccess.create({ data: { ...base, userId: user.id, unitId: unit.id, isDefault: true } });
    staff.set(key, user.id);
  }
  const desk = staff.get('rafa')!;
  const coach = staff.get('marcos')!;

  const modality = new Map<string, string>();
  for (const [i, [key, name, category, colorHex, defaultDurationMinutes, requiresBooking]] of MODALITIES.entries()) {
    modality.set(key, (await tx.modality.create({ data: { ...base, name, slug: `demo-${key}`, category, colorHex, defaultDurationMinutes, requiresBooking, sortOrder: i } })).id);
  }
  const plans = [];
  for (const [i, p] of PLANS.entries()) {
    const row = await tx.plan.create({ data: { ...base, name: p.name, slug: `demo-${p.key}`, billingCycle: p.cycle, priceCents: p.cents, autoRenew: p.renew,
      freezeMaxDays: 30, allUnitsAccess: true, sortOrder: i, planModalities: { create: p.mods.map((m) => ({ modalityId: modality.get(m)! })) } } });
    plans.push({ ...p, row });
  }

  // --- Alunos, vendas e mensalidades
  const people = [...WOMEN.map((name) => ({ name, sex: 'FEMALE' as const })), ...MEN.map((name) => ({ name, sex: 'MALE' as const }))]
    .map((p) => ({ ...p, order: rnd() })).sort((a, b) => a.order - b.order);
  const deck = plans.flatMap((p) => Array.from({ length: p.weight }, () => p)).map((p) => ({ p, order: rnd() })).sort((a, b) => a.order - b.order).map((x) => x.p);
  const members: Array<{ id: string; name: string; sex: 'FEMALE' | 'MALE'; plan: (typeof plans)[number]; start: string; live: boolean; overdue: boolean }> = [];
  const charges: Prisma.ChargeCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  let late = 0;
  for (const [i, person] of people.entries()) {
    const plan = deck[i % deck.length]!;
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const day = i < 3 ? Math.min(d, 28) : int(1, 28);
    const back = i < 7 ? 0 : i < 13 ? 1 : int(1, 7);
    let start = addMonths(`${y}-${String(m).padStart(2, '0')}-01`, -back).slice(0, 8) + String(day).padStart(2, '0');
    if (i < 3) start = addMonths(start, -int(2, 5));
    if (start > today) start = addMonths(start, -1);
    if (plan.key === 'tri') start = addDays(addMonths(today, -3), int(2, 60));
    const canceled = i >= people.length - 4 && plan.key !== 'tri';
    const birth = i === 10 || i === 25 ? `${int(1980, 2002)}${today.slice(4)}` : `${int(1968, 2006)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`;
    const member = await tx.member.create({ data: { ...base, primaryUnitId: unit.id, registrationCode: `D${String(i + 1).padStart(4, '0')}`, fullName: person.name,
      gender: person.sex, birthDate: col(birth), phone: `229000000${String(i).padStart(2, '0')}`, email: `aluno${i + 1}@demo.example`, city: 'Cidade Exemplo', state: 'RJ',
      status: canceled ? 'INACTIVE' : 'ACTIVE', lgpdConsentAt: at(start, 10), createdAt: at(start, 10) } });
    const billingDay = Number(start.slice(8, 10));
    const periods: Array<[string, string]> = [];
    for (let from = start; from <= today && (plan.renew || !periods.length);) { const end = periodEndDate(plan.row, from, billingDay, RULES); periods.push([from, end]); from = end; }
    const last = periods[periods.length - 1]!;
    const age = diffDays(last[0], today);
    const dueToday = age === 0 && periods.length > 1;
    const overdue = !canceled && !dueToday && periods.length > 1 && age >= 3 && age <= 24 && late < 7;
    if (overdue) late += 1;
    const unpaidLast = overdue || dueToday || canceled;
    const paidEnd = unpaidLast && periods.length > 1 ? last[0] : last[1];
    const canceledAt = canceled ? new Date(Math.min(now.getTime() - 3_600_000, at(addDays(today, -int(1, 14)), 15).getTime())) : null;
    const sub = await tx.subscription.create({ data: { ...base, unitId: unit.id, memberId: member.id, planId: plan.row.id, status: canceled ? 'CANCELED' : 'ACTIVE',
      priceCents: plan.cents, finalPriceCents: plan.cents, billingDay, startsAt: startOfBusinessDay(start, TZ), autoRenew: plan.renew,
      currentPeriodStart: startOfBusinessDay(paidEnd === last[0] ? periods[periods.length - 2]![0] : last[0], TZ),
      currentPeriodEnd: expiryInstant(paidEnd, TZ, RULES.expirySecondOfDay), endsAt: plan.renew ? null : expiryInstant(last[1], TZ, RULES.expirySecondOfDay),
      canceledAt, cancelReason: canceled ? 'Mudança de cidade' : null, createdAt: at(start, 10) } });
    for (const [k, [from, end]] of periods.entries()) {
      const open = unpaidLast && periods.length > 1 && k === periods.length - 1;
      const id = randomUUID();
      const receivedAt = new Date(Math.min(at(addDays(from, k === 0 ? 0 : int(-2, 2)), int(8, 20)).getTime(), now.getTime() - 60_000 * int(5, 200)));
      charges.push({ ...base, id, unitId: unit.id, memberId: member.id, subscriptionId: sub.id, kind: 'MEMBERSHIP', description: `Mensalidade ${plan.name} (${br(from)} a ${br(end)})`,
        amountCents: plan.cents, dueDate: col(from), periodStart: col(from), periodEnd: col(end), createdByUserId: desk,
        ...(open ? (canceled ? { status: 'CANCELED', canceledAt, cancelReason: 'Plano cancelado.' } : { status: 'OPEN' }) : { status: 'PAID', paidAt: receivedAt }) });
      if (!open) payments.push({ ...base, chargeId: id, memberId: member.id, method: pick<PaymentMethod>(['PIX', 'PIX', 'PIX', 'CARD', 'CARD']), amountCents: plan.cents, receivedAt, receivedByUserId: desk });
    }
    members.push({ id: member.id, name: person.name, sex: person.sex, plan, start, live: !canceled, overdue });
  }
  await tx.charge.createMany({ data: charges });
  await tx.payment.createMany({ data: payments });
  const live = members.filter((m) => m.live);

  // --- Entradas dos últimos 45 dias
  const absent = new Set(live.filter((m) => !m.overdue && m.start < addDays(today, -40)).slice(0, 5).map((m) => m.id));
  const entries: Prisma.AuditLogCreateManyInput[] = [];
  const entry = (memberId: string, createdAt: Date, action = 'access.check_in', status = 'ACTIVE', reasonCode = 'OK') =>
    entries.push({ ...base, unitId: unit.id, actorUserId: desk, action, resourceType: 'member', resourceId: memberId, createdAt, metadata: { status, reasonCode } });
  for (let back = 45; back >= 0; back -= 1) {
    const date = addDays(today, -back);
    const wd = weekday(date);
    const chance = wd === 0 ? 0 : wd === 6 ? 0.22 : [0, 0.58, 0.52, 0.55, 0.48, 0.42][wd]!;
    for (const m of live) {
      if (date < m.start || rnd() > chance || (absent.has(m.id) && back < 14) || (m.overdue && back < 3)) continue;
      const when = at(date, wd === 6 ? int(8, 11) : pick([6, 7, 7, 8, 9, 10, 12, 16, 17, 18, 18, 19, 19, 20]));
      if (when < now) entry(m.id, when);
    }
  }
  await tx.auditLog.createMany({ data: entries });

  // --- Agenda
  const bookings: Prisma.ClassBookingCreateManyInput[] = [];
  for (const [key, teacher, days, hour, capacity, room] of CLASSES) {
    const able = live.filter((m) => !m.overdue && (m.plan.mods as readonly string[]).includes(key));
    for (const wd of days) {
      const schedule = await tx.classSchedule.create({ data: { ...base, modalityId: modality.get(key)!, instructorUserId: staff.get(teacher)!, weekday: wd, startMinute: hour * 60,
        durationMinutes: MODALITIES.find((x) => x[0] === key)![4], capacity, room, validFrom: col(addDays(today, -90)), createdByUserId: owner.id } });
      for (let off = -14; off <= 6; off += 1) {
        const date = addDays(today, off);
        if (weekday(date) !== wd) continue;
        const over = at(date, hour, 0) < now;
        for (const m of able) if (m.start <= date && rnd() < 0.6 && bookings.filter((b) => b.scheduleId === schedule.id && (b.classDate as Date).getTime() === col(date).getTime()).length < capacity) {
          bookings.push({ ...base, scheduleId: schedule.id, memberId: m.id, classDate: col(date), createdByUserId: desk,
            status: over ? (rnd() < 0.88 ? 'ATTENDED' : 'NO_SHOW') : 'BOOKED', attendanceByUserId: over ? staff.get(teacher)! : null });
        }
      }
    }
  }
  await tx.classBooking.createMany({ data: bookings });

  // --- Fichas e treinos feitos
  const catalog = await tx.exercise.findMany({ where: { organizationId: null, deletedAt: null, name: { in: SHEETS.flatMap((s) => s.days.flatMap((d) => d[2].map((x) => x[0]))) } }, select: { id: true, name: true } });
  const exercise = new Map(catalog.map((e) => [e.name, e.id]));
  const sheet = async (s: (typeof SHEETS)[number], memberId: string | null, sourcePlanId: string | null, on: string) => {
    const plan = await tx.workoutPlan.create({ data: { ...base, memberId, sourcePlanId, name: s.name, goal: s.goal, level: s.level, createdByUserId: coach,
      startsOn: memberId ? col(on) : null, endsOn: memberId ? col(addDays(on, 60)) : null, createdAt: at(on, 9) } });
    const days = [];
    for (const [position, [label, name, items]] of s.days.entries()) {
      const day = await tx.workoutDay.create({ data: { ...base, planId: plan.id, label, name, position } });
      const rows = [];
      for (const [p, [exName, , sets, reps, kg]] of items.entries()) {
        const exerciseId = exercise.get(exName);
        if (!exerciseId) throw new Error(`Exercício fora do catálogo: ${exName}`);
        const item = await tx.workoutItem.create({ data: { ...base, dayId: day.id, exerciseId, position: p, sets, reps, loadGrams: kg ? kg * 1000 : null, restSeconds: 60 } });
        rows.push({ item, exName, sets, reps: Number(reps.split('-')[0]), kg });
      }
      days.push({ day, label, name, rows });
    }
    return { plan, days };
  };
  const templates = [];
  for (const s of SHEETS) templates.push({ s, plan: (await sheet(s, null, null, addDays(today, -90))).plan });
  const lifters = live.filter((m) => (m.plan.mods as readonly string[]).includes('musc'));
  let sessions = 0;
  for (const [i, m] of lifters.slice(0, 26).entries()) {
    const t = templates[i % templates.length]!;
    const wanted = addDays(today, -int(10, 45));
    const on = wanted < m.start ? m.start : wanted;
    const own = await sheet(t.s, m.id, t.plan.id, on);
    if (i >= 14 || absent.has(m.id)) continue;
    let k = 0;
    for (let date = on; date <= today; date = addDays(date, int(2, 3))) {
      const performedAt = at(date, int(7, 19));
      if (performedAt >= now || weekday(date) === 0) continue;
      const d = own.days[k % own.days.length]!;
      const growth = 1 + k * 0.012;
      await tx.workoutSession.create({ data: { ...base, memberId: m.id, planId: own.plan.id, dayId: d.day.id, planName: own.plan.name, dayLabel: d.label, dayName: d.name,
        performedAt, perceivedEffort: int(6, 9), selfRecorded: true, createdAt: performedAt,
        sets: { create: d.rows.flatMap((r) => Array.from({ length: r.sets }, (_, n) => ({ itemId: r.item.id, exerciseId: r.item.exerciseId,
          exerciseName: r.exName, setNumber: n + 1, reps: r.reps, loadGrams: r.kg ? Math.round(r.kg * growth) * 1000 : null }))) } } });
      k += 1; sessions += 1;
    }
  }

  // --- Avaliações com evolução e metas
  let assessments = 0;
  for (const m of lifters.filter((x) => x.start < addDays(today, -65)).slice(0, 14)) {
    const f = m.sex === 'FEMALE';
    const weight = f ? int(60, 80) : int(76, 100);
    const height = f ? int(157, 172) : int(168, 186);
    const waist = f ? int(72, 90) : int(84, 104);
    for (const [k, back] of [62, 32, int(1, 6)].entries()) {
      const cm = (v: number) => Math.round((v) * 10);
      const fold = (v: number) => Math.round((v - k * 1.8) * 10);
      const arm = (f ? 27 : 34) + k * 0.5;
      const thigh = (f ? 57 : 58) + k * 0.4;
      await tx.physicalAssessment.create({ data: { ...base, memberId: m.id, assessedOn: col(addDays(today, -back)), sex: m.sex, assessedByUserId: coach,
        weightGrams: Math.round((weight - k * 1.4) * 1000), heightMm: height * 10, restingHeartRate: 76 - k * 3, systolic: 122 - k * 2, diastolic: 80 - k, protocol: 'POLLOCK_3',
        skinfolds: f ? { TRICEPS: fold(24), SUPRAILIAC: fold(22), THIGH: fold(30) } : { CHEST: fold(17), ABDOMINAL: fold(27), THIGH: fold(20) },
        measurements: { NECK: cm(f ? 33 : 39), SHOULDERS: cm(f ? 101 : 116), CHEST: cm((f ? 89 : 102) + k * 0.4), WAIST: cm(waist - k * 1.6), ABDOMEN: cm(waist + 5 - k * 1.9),
          HIPS: cm((f ? 102 : 99) - k * 0.7), ARM_RELAXED_RIGHT: cm(arm), ARM_RELAXED_LEFT: cm(arm - 0.3), ARM_FLEXED_RIGHT: cm(arm + 2), ARM_FLEXED_LEFT: cm(arm + 1.7),
          FOREARM_RIGHT: cm(f ? 24 : 28.5), FOREARM_LEFT: cm(f ? 23.8 : 28.2), THIGH_RIGHT: cm(thigh), THIGH_LEFT: cm(thigh - 0.4), CALF_RIGHT: cm(f ? 36 : 38), CALF_LEFT: cm(f ? 35.8 : 37.7) },
        anamnesis: { goals: f ? 'Emagrecer e ganhar disposição' : 'Ganhar massa e reduzir a barriga', activityLevel: 'MODERATE', smoker: false } } });
      assessments += 1;
    }
    await tx.memberTrainingProfile.create({ data: { ...base, memberId: m.id, goal: f ? 'WEIGHT_LOSS' : 'HYPERTROPHY', weeklyTarget: 4 } });
    await tx.memberGoal.create({ data: { ...base, memberId: m.id, type: 'WEIGHT', direction: 'DOWN', startValue: weight * 1000, targetValue: (weight - 6) * 1000,
      deadline: col(addDays(today, 60)), createdByUserId: coach } });
  }

  // --- Interessados e recados
  const leads: Array<[string, 'WHATSAPP' | 'WALK_IN' | 'REFERRAL' | 'INSTAGRAM', 'NEW' | 'TALKING' | 'TRIAL' | 'VISITED' | 'WON' | 'LOST', string]> = [
    ['Marina Bittencourt', 'INSTAGRAM', 'NEW', 'Pilates de manhã'], ['Roberto Assis', 'WHATSAPP', 'NEW', 'Musculação'], ['Kelly Damasceno', 'INSTAGRAM', 'NEW', 'Dança'],
    ['Sérgio Paiva', 'WHATSAPP', 'TALKING', 'Jiu-jitsu para o filho'], ['Amanda Lacerda', 'REFERRAL', 'TALKING', 'Plano livre'], ['Jonas Medeiros', 'WALK_IN', 'TRIAL', 'Muay Thai'],
    ['Cíntia Rebelo', 'INSTAGRAM', 'TRIAL', 'Pilates'], ['Everton Luz', 'WALK_IN', 'VISITED', 'Musculação + dança'], ['Paula Seixas', 'REFERRAL', 'WON', 'Pilates'], ['Geraldo Matos', 'WHATSAPP', 'LOST', 'Musculação']];
  for (const [i, [name, source, stage, interest]] of leads.entries()) {
    const createdAt = at(addDays(today, -int(1, 12)), int(9, 18));
    await tx.lead.create({ data: { ...base, name, phone: `229000001${String(i).padStart(2, '0')}`, source, stage, interest, assignedUserId: desk, createdByUserId: desk, createdAt, stageChangedAt: createdAt,
      trialAt: stage === 'TRIAL' ? at(addDays(today, i - 3), 19, 0) : null, lostReason: stage === 'LOST' ? 'Achou longe de casa' : null } });
  }
  for (const [title, body] of [['Horários', 'Abrimos de segunda a sexta das 6h às 22h e sábado das 8h às 12h.'], ['Aula experimental', 'Sua primeira aula é por nossa conta! Qual modalidade quer conhecer?']] as const) {
    await tx.waQuickReply.create({ data: { ...base, title, body } });
  }
  for (const [who, body, hours] of [['marcos', 'Pessoal, o leg press voltou da manutenção.', 26], ['bia', 'Turma de pilates das 8h está quase cheia, avisem quem quiser vaga.', 5], ['rafa', 'Dois aniversariantes hoje, passem na recepção para dar parabéns!', 2]] as const) {
    await tx.teamMessage.create({ data: { ...base, authorUserId: staff.get(who)!, body, createdAt: new Date(now.getTime() - hours * 3_600_000) } });
  }
  const extra = await improve(tx, org);
  return { alunos: members.length, ativos: live.length, atrasados: late, cobrancas: charges.length, entradas: entries.length, reservas: bookings.length, treinos: sessions, avaliacoes: assessments, interessados: leads.length, ...extra };
}

const NEWCOMERS: Array<[name: string, sex: 'FEMALE' | 'MALE', plan: string]> = [
  ['Adriana Pires', 'FEMALE', 'pil'], ['Breno Magalhães', 'MALE', 'musc'], ['Cecília Rezende', 'FEMALE', 'full'], ['Douglas Nery', 'MALE', 'luta'],
  ['Emanuela Torres', 'FEMALE', 'pil'], ['Flávio Bernardes', 'MALE', 'full'], ['Giovana Amorim', 'FEMALE', 'musc'], ['Heitor Salgado', 'MALE', 'luta'],
  ['Ingrid Fagundes', 'FEMALE', 'pil'], ['Júlio Penha', 'MALE', 'musc'], ['Karina Lobato', 'FEMALE', 'full'], ['Leandro Vidal', 'MALE', 'luta'],
  ['Milena Barcelos', 'FEMALE', 'pil'], ['Norberto Pimenta', 'MALE', 'musc'], ['Olívia Tardin', 'FEMALE', 'full'], ['Pietro Gusmão', 'MALE', 'luta']];
const HOLIDAYS: Record<string, string> = { '12-25': 'Natal', '01-01': 'Ano Novo' };

/** Contato da academia, matrículas deste mês e aulas canceladas nos feriados próximos. */
async function improve(tx: Prisma.TransactionClient, org: { id: string }): Promise<Record<string, number>> {
  const organizationId = org.id;
  const base = { organizationId };
  const unit = await tx.unit.findFirstOrThrow({ where: { organizationId, isDefault: true } });
  const desk = (await tx.user.findFirstOrThrow({ where: { organizationId, role: { code: 'RECEPTIONIST' } } })).id;
  await tx.organization.update({ where: { id: organizationId }, data: { supportPhone: null, logoUrl: '/icon.svg', portalTagline: 'Musculação, lutas, pilates e dança num só lugar' } });
  await tx.unit.update({ where: { id: unit.id }, data: { phone: '22900000000', email: 'contato@demo.example', instagram: null,
    openingHours: 'Seg a sex, 6h às 22h · Sáb, 8h às 12h', addressLine1: 'Rua Exemplo, 100', neighborhood: 'Centro', city: 'Cidade Exemplo', state: 'RJ' } });

  const plans = new Map((await tx.plan.findMany({ where: { organizationId, slug: { startsWith: 'demo-' } } })).map((p) => [p.slug.slice(5), p]));
  const span = Number(today.slice(8)) - 1;
  let entries = 0;
  for (const [i, [name, sex, key]] of NEWCOMERS.entries()) {
    const plan = plans.get(key)!;
    const start = addDays(today, -Math.min(span, Math.round((i * span) / NEWCOMERS.length)));
    const sold = new Date(Math.min(at(start, int(8, 19)).getTime(), now.getTime() - 60_000 * int(5, 90)));
    const end = periodEndDate(plan, start, Number(start.slice(8)), RULES);
    const member = await tx.member.create({ data: { ...base, primaryUnitId: unit.id, registrationCode: `D${101 + i}`, fullName: name, gender: sex,
      birthDate: col(`${int(1975, 2005)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`), phone: `229000002${String(i).padStart(2, '0')}`,
      email: `aluno${101 + i}@demo.example`, city: 'Cidade Exemplo', state: 'RJ', status: 'ACTIVE', lgpdConsentAt: sold, createdAt: sold } });
    const sub = await tx.subscription.create({ data: { ...base, unitId: unit.id, memberId: member.id, planId: plan.id, status: 'ACTIVE', priceCents: plan.priceCents,
      finalPriceCents: plan.priceCents, billingDay: Number(start.slice(8)), startsAt: startOfBusinessDay(start, TZ), autoRenew: true,
      currentPeriodStart: startOfBusinessDay(start, TZ), currentPeriodEnd: expiryInstant(end, TZ, RULES.expirySecondOfDay), createdAt: sold } });
    const charge = await tx.charge.create({ data: { ...base, unitId: unit.id, memberId: member.id, subscriptionId: sub.id, kind: 'MEMBERSHIP',
      description: `Mensalidade ${plan.name} (${br(start)} a ${br(end)})`, amountCents: plan.priceCents, dueDate: col(start), periodStart: col(start), periodEnd: col(end),
      createdByUserId: desk, status: 'PAID', paidAt: sold } });
    await tx.payment.create({ data: { ...base, chargeId: charge.id, memberId: member.id, method: pick<PaymentMethod>(['PIX', 'PIX', 'CARD']), amountCents: plan.priceCents, receivedAt: sold, receivedByUserId: desk } });
    for (let date = start; date <= today; date = addDays(date, 1)) {
      const when = at(date, pick([7, 8, 9, 10, 12, 16, 17, 18, 19]));
      if (when < sold || when >= now || weekday(date) === 0 || rnd() > 0.6) continue;
      await tx.auditLog.create({ data: { ...base, unitId: unit.id, actorUserId: desk, action: 'access.check_in', resourceType: 'member', resourceId: member.id,
        createdAt: when, metadata: { status: 'ACTIVE', reasonCode: 'ACTIVE' } } });
      entries += 1;
    }
  }

  const schedules = await tx.classSchedule.findMany({ where: { organizationId } });
  let holidays = 0;
  for (let off = 0; off <= 14; off += 1) {
    const date = addDays(today, off);
    const reason = HOLIDAYS[date.slice(5)];
    if (!reason) continue;
    for (const s of schedules.filter((x) => x.weekday === weekday(date))) {
      await tx.classOccurrence.create({ data: { ...base, scheduleId: s.id, classDate: col(date), canceled: true, reason } });
      await tx.classBooking.updateMany({ where: { organizationId, scheduleId: s.id, classDate: col(date), status: 'BOOKED' }, data: { status: 'CANCELED', canceledAt: now, canceledByUserId: desk } });
      holidays += 1;
    }
  }
  // Aulas experimentais na próxima terça, em horário que existe na grade
  let tuesday = addDays(today, 1);
  while (weekday(tuesday) !== 2) tuesday = addDays(tuesday, 1);
  for (const lead of await tx.lead.findMany({ where: { organizationId, stage: 'TRIAL' } })) {
    await tx.lead.update({ where: { id: lead.id }, data: { trialAt: at(tuesday, lead.interest === 'Pilates' ? 18 : 19, 0) } });
  }
  return { matriculas_do_mes: NEWCOMERS.length, entradas_novas: entries, aulas_canceladas_feriado: holidays };
}

/** Traz a demonstração até hoje: o que aconteceria nos dias desde a última entrada registrada. Só acrescenta e recebe; não apaga. */
async function advance(tx: Prisma.TransactionClient, org: { id: string }): Promise<Record<string, number>> {
  const organizationId = org.id;
  const base = { organizationId };
  const last = (await tx.auditLog.findFirst({ where: { organizationId, action: 'access.check_in' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }))?.createdAt;
  if (!last || last >= now) return { dias: 0 };
  const from = businessDateOf(last, TZ);
  const dates: string[] = [];
  for (let date = from; date <= today; date = addDays(date, 1)) dates.push(date);
  seed = Number(today.replaceAll('-', ''));
  const unit = await tx.unit.findFirstOrThrow({ where: { organizationId, isDefault: true } });
  const desk = (await tx.user.findFirstOrThrow({ where: { organizationId, role: { code: 'RECEPTIONIST' } } })).id;
  const closed = (date: string) => Boolean(HOLIDAYS[date.slice(5)]);

  // Mensalidades seguintes dos planos recorrentes, como a API faz ao abrir a lista (índice único: não repete)
  const renewing = await tx.subscription.findMany({ where: { organizationId, status: { in: ['ACTIVE', 'PAST_DUE'] }, autoRenew: true, endsAt: null },
    include: { plan: true, charges: { where: { kind: 'MEMBERSHIP' }, orderBy: { periodStart: 'desc' }, take: 1 } } });
  const next: Prisma.ChargeCreateManyInput[] = [];
  for (const s of renewing) {
    const end = s.charges[0]?.periodEnd;
    for (let start = end ? end.toISOString().slice(0, 10) : '9999-12-31'; start <= today;) {
      const stop = periodEndDate(s.plan, start, s.billingDay ?? Number(start.slice(8)), RULES);
      next.push({ ...base, unitId: s.unitId, memberId: s.memberId, subscriptionId: s.id, kind: 'MEMBERSHIP', description: `Mensalidade ${s.plan.name} (${br(start)} a ${br(stop)})`,
        amountCents: s.finalPriceCents, dueDate: col(start), periodStart: col(start), periodEnd: col(stop), createdByUserId: desk });
      start = stop;
    }
  }
  await tx.charge.createMany({ data: next, skipDuplicates: true });

  // Mensalidades que venceram no intervalo: quase todas são pagas; quem devia há mais de 25 dias acerta.
  const open = await tx.charge.findMany({ where: { organizationId, kind: 'MEMBERSHIP', status: 'OPEN', dueDate: { lte: col(today) } }, orderBy: { dueDate: 'asc' } });
  let paid = 0;
  for (const c of open) {
    const due = c.dueDate.toISOString().slice(0, 10);
    const old = due < addDays(today, -25);
    if (!old && (due < from || rnd() < 0.12)) continue;
    const receivedAt = at(old ? today : due, int(8, 19));
    if (receivedAt <= last || receivedAt >= now) continue;
    await tx.payment.create({ data: { ...base, chargeId: c.id, memberId: c.memberId, method: pick<PaymentMethod>(['PIX', 'PIX', 'PIX', 'CARD', 'CARD']), amountCents: c.amountCents, receivedAt, receivedByUserId: desk } });
    await tx.charge.update({ where: { id: c.id }, data: { status: 'PAID', paidAt: receivedAt } });
    const older = await tx.charge.count({ where: { organizationId, subscriptionId: c.subscriptionId, kind: 'MEMBERSHIP', status: 'OPEN', dueDate: { lt: c.dueDate } } });
    if (c.subscriptionId && c.periodStart && c.periodEnd && !older) {
      await tx.subscription.updateMany({ where: { organizationId, id: c.subscriptionId, status: { in: ['ACTIVE', 'PAST_DUE'] } }, data: { status: 'ACTIVE',
        currentPeriodStart: startOfBusinessDay(c.periodStart.toISOString().slice(0, 10), TZ), currentPeriodEnd: expiryInstant(c.periodEnd.toISOString().slice(0, 10), TZ, RULES.expirySecondOfDay) } });
    }
    paid += 1;
  }

  // Entradas: quem está em dia e vinha treinando, no mesmo ritmo da montagem
  const late = new Set((await tx.charge.findMany({ where: { organizationId, status: 'OPEN', dueDate: { lt: col(addDays(today, -3)) } }, select: { memberId: true } })).map((c) => c.memberId));
  const recent = new Set((await tx.auditLog.findMany({ where: { organizationId, action: 'access.check_in', createdAt: { gte: at(addDays(from, -14), 0, 0) } }, select: { resourceId: true }, distinct: ['resourceId'] })).map((a) => a.resourceId));
  const active = (await tx.subscription.findMany({ where: { organizationId, status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, include: { plan: { include: { planModalities: true } } } })).filter((s) => !late.has(s.memberId));
  const entries: Prisma.AuditLogCreateManyInput[] = [];
  for (const date of dates) {
    const wd = weekday(date);
    const chance = closed(date) || wd === 0 ? 0 : wd === 6 ? 0.22 : [0, 0.58, 0.52, 0.55, 0.48, 0.42][wd]!;
    for (const s of active) {
      const when = at(date, wd === 6 ? int(8, 11) : pick([6, 7, 7, 8, 9, 10, 12, 16, 17, 18, 18, 19, 19, 20]));
      if (rnd() > chance || !recent.has(s.memberId) || when <= last || when >= now) continue;
      entries.push({ ...base, unitId: unit.id, actorUserId: desk, action: 'access.check_in', resourceType: 'member', resourceId: s.memberId, createdAt: when, metadata: { status: 'ACTIVE', reasonCode: 'OK' } });
    }
  }
  await tx.auditLog.createMany({ data: entries });

  // Agenda: aulas que já passaram ganham presença; as próximas recebem reservas; feriado fica cancelado
  const schedules = await tx.classSchedule.findMany({ where: { organizationId, isActive: true } });
  let attended = 0;
  let booked = 0;
  for (const s of schedules) {
    const start = (date: string) => at(date, Math.floor(s.startMinute / 60), s.startMinute % 60);
    for (const b of await tx.classBooking.findMany({ where: { organizationId, scheduleId: s.id, status: 'BOOKED', classDate: { lte: col(today) } } })) {
      if (start(b.classDate.toISOString().slice(0, 10)) >= now) continue;
      await tx.classBooking.update({ where: { id: b.id }, data: { status: rnd() < 0.88 ? 'ATTENDED' : 'NO_SHOW', attendanceByUserId: s.instructorUserId } });
      attended += 1;
    }
    const able = active.filter((x) => x.plan.planModalities.some((m) => m.modalityId === s.modalityId));
    for (let date = from; date <= addDays(today, 6); date = addDays(date, 1)) {
      if (weekday(date) !== s.weekday) continue;
      if (closed(date)) {
        const reason = HOLIDAYS[date.slice(5)]!;
        await tx.classOccurrence.upsert({ where: { organizationId_scheduleId_classDate: { organizationId, scheduleId: s.id, classDate: col(date) } }, update: {}, create: { ...base, scheduleId: s.id, classDate: col(date), canceled: true, reason } });
        continue;
      }
      if (await tx.classBooking.count({ where: { organizationId, scheduleId: s.id, classDate: col(date) } })) continue;
      const over = start(date) < now;
      const rows = able.filter(() => rnd() < 0.6).slice(0, s.capacity ?? 20).map((x) => ({ ...base, scheduleId: s.id, memberId: x.memberId, classDate: col(date), createdByUserId: desk,
        status: over ? (rnd() < 0.88 ? 'ATTENDED' as const : 'NO_SHOW' as const) : 'BOOKED' as const, attendanceByUserId: over ? s.instructorUserId : null }));
      booked += (await tx.classBooking.createMany({ data: rows, skipDuplicates: true })).count;
    }
  }

  // Treinos: quem registrava segue a própria ficha, um dia depois do outro
  let sessions = 0;
  for (const s of active) {
    const previous = await tx.workoutSession.findFirst({ where: { organizationId, memberId: s.memberId }, orderBy: { performedAt: 'desc' } });
    if (!previous?.planId || !recent.has(s.memberId)) continue;
    const days = await tx.workoutDay.findMany({ where: { organizationId, planId: previous.planId }, orderBy: { position: 'asc' } });
    let k = days.findIndex((d) => d.id === previous.dayId);
    if (k < 0) continue;
    for (let date = addDays(businessDateOf(previous.performedAt, TZ), int(2, 3)); date <= today; date = addDays(date, int(2, 3))) {
      const performedAt = at(date, int(7, 19));
      if (performedAt >= now || weekday(date) === 0 || closed(date)) continue;
      k = (k + 1) % days.length;
      const model = await tx.workoutSession.findFirst({ where: { organizationId, memberId: s.memberId, dayId: days[k]!.id }, orderBy: { performedAt: 'desc' }, include: { sets: true } });
      if (!model) continue;
      await tx.workoutSession.create({ data: { ...base, memberId: s.memberId, planId: model.planId, dayId: model.dayId, planName: model.planName, dayLabel: model.dayLabel, dayName: model.dayName,
        performedAt, perceivedEffort: int(6, 9), selfRecorded: true, createdAt: performedAt,
        sets: { create: model.sets.map((x) => ({ itemId: x.itemId, exerciseId: x.exerciseId, exerciseName: x.exerciseName, setNumber: x.setNumber, reps: x.reps, loadGrams: x.loadGrams })) } } });
      sessions += 1;
    }
  }

  // Aula experimental que já passou vai para a próxima terça
  let tuesday = addDays(today, 1);
  while (weekday(tuesday) !== 2) tuesday = addDays(tuesday, 1);
  for (const lead of await tx.lead.findMany({ where: { organizationId, stage: 'TRIAL', trialAt: { lt: now } } })) {
    await tx.lead.update({ where: { id: lead.id }, data: { trialAt: at(tuesday, lead.interest === 'Pilates' ? 18 : 19, 0) } });
  }
  return { dias: dates.length - 1, pagamentos: paid, entradas: entries.length, presencas: attended, reservas: booked, treinos: sessions };
}

async function main(): Promise<void> {
  const slug = process.argv[2];
  if (!slug) throw new Error('Uso: tsx prisma/demo.ts <slug-da-academia>');
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findUnique({ where: { slug } });
    if (!org) throw new Error(`Academia "${slug}" não encontrada.`);
    const where = { organizationId: org.id };
    if (process.argv[3] === '--atualizar') {
      const [demo, others] = await Promise.all([
        prisma.member.count({ where: { ...where, email: { endsWith: '@demo.example' } } }),
        prisma.member.count({ where: { ...where, OR: [{ email: null }, { NOT: { email: { endsWith: '@demo.example' } } }] } })]);
      if (!demo || others) throw new Error('Só atualiza academia que tenha apenas alunos de demonstração. Nada foi alterado.');
      console.log(await prisma.$transaction((tx) => advance(tx, org), { timeout: 120_000, maxWait: 10_000 }));
      return;
    }
    if (process.argv[3] === '--melhorar') {
      const [demo, others, done] = await Promise.all([
        prisma.member.count({ where: { ...where, email: { endsWith: '@demo.example' } } }),
        prisma.member.count({ where: { ...where, OR: [{ email: null }, { NOT: { email: { endsWith: '@demo.example' } } }] } }),
        prisma.member.count({ where: { ...where, registrationCode: 'D101' } })]);
      if (!demo || others || done) throw new Error('Só melhora academia que tenha apenas alunos de demonstração, e uma única vez. Nada foi alterado.');
      console.log(await prisma.$transaction((tx) => improve(tx, org), { timeout: 60_000, maxWait: 10_000 }));
      return;
    }
    if (await prisma.member.count({ where }) || await prisma.plan.count({ where })) throw new Error('Esta academia já tem alunos ou planos. Nada foi alterado.');
    console.log(await prisma.$transaction((tx) => build(tx, org), { timeout: 180_000, maxWait: 10_000 }));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
