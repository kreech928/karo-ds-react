import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { studentSummarySelect } from './student-profile';

export class StudentListQuery {
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
  @Type(() => Number) @IsIn([25, 50, 100]) pageSize = 25;
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsIn(['FULL', 'SUPPLEMENTARY']) course?: string;
  @IsOptional() @IsIn(['true', 'false']) active?: string;
  @IsOptional() @IsIn(['true', 'false']) booking?: string;
  @IsIn(['true', 'false']) archived = 'false';
  @IsOptional() @IsIn(['COMPLETED', 'WITHDRAWN', 'NON_PAYMENT', 'OTHER']) archiveReason?: string;
  @IsOptional() @IsIn(['true', 'false', 'na']) internalTheoryPassed?: string;
  @IsOptional() @IsIn(['true', 'false', 'na']) internalPracticePassed?: string;
  @IsOptional() @IsIn(['true', 'false', 'na']) stateTheoryPassed?: string;
  @IsOptional() @IsIn(['true', 'false', 'na']) statePracticePassed?: string;
  @IsIn(['name', 'email', 'phone', 'course', 'active', 'booking', 'internalTheoryPassed', 'internalPracticePassed', 'stateTheoryPassed', 'statePracticePassed', 'archivedAt', 'archiveReason', 'refundAmountCents']) sort = 'name';
  @IsIn(['asc', 'desc']) direction = 'asc';
}

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
const fold = (sql: Prisma.Sql) => Prisma.sql`translate(lower(${sql}), 'ąćęłńóśźż', 'acelnoszz')`;
const examColumns = {
  internalTheoryPassed: Prisma.sql`s."internalTheoryPassed"`, internalPracticePassed: Prisma.sql`s."internalPracticePassed"`,
  stateTheoryPassed: Prisma.sql`s."stateTheoryPassed"`, statePracticePassed: Prisma.sql`s."statePracticePassed"`,
};

export function studentListSql(query: StudentListQuery) {
  const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];
  conditions.push(query.archived === 'true' ? Prisma.sql`s."archivedAt" IS NOT NULL` : Prisma.sql`s."archivedAt" IS NULL`);
  if (query.archiveReason) conditions.push(Prisma.sql`s."archiveReason" = ${query.archiveReason}`);
  if (query.course) conditions.push(Prisma.sql`s."courseType" = ${query.course}`);
  if (query.active) conditions.push(Prisma.sql`u."active" = ${query.active === 'true'}`);
  if (query.booking) conditions.push(Prisma.sql`s."bookingActive" = ${query.booking === 'true'}`);
  for (const [field, column] of Object.entries(examColumns)) {
    const value = query[field as keyof typeof examColumns];
    if (value === 'na') conditions.push(Prisma.sql`s."courseType" <> 'FULL'`);
    else if (value) conditions.push(Prisma.sql`s."courseType" = 'FULL' AND ${column} = ${value === 'true'}`);
  }
  const searchable = fold(Prisma.sql`concat_ws(' ', u."name", u."email", s."phone", regexp_replace(coalesce(s."phone", ''), '[^0-9]', '', 'g'))`);
  for (const term of normalize(query.search || '').trim().split(/\s+/).filter(Boolean)) {
    const pattern = '%' + term.replace(/[\\%_]/g, '\\$&') + '%';
    conditions.push(Prisma.sql`${searchable} LIKE ${pattern}`);
  }
  const orders: Record<string, Prisma.Sql> = {
    name: fold(Prisma.sql`u."name"`), email: fold(Prisma.sql`u."email"`),
    phone: Prisma.sql`nullif(regexp_replace(s."phone", '[^0-9]', '', 'g'), '')`,
    course: Prisma.sql`CASE WHEN s."courseType" = 'FULL' THEN 1 ELSE 0 END`,
    active: Prisma.sql`u."active"`, booking: Prisma.sql`CASE WHEN s."bookingActive" THEN 0 ELSE 1 END`,
    archivedAt: Prisma.sql`s."archivedAt"`, archiveReason: Prisma.sql`s."archiveReason"`, refundAmountCents: Prisma.sql`s."refundAmountCents"`,
    ...Object.fromEntries(Object.entries(examColumns).map(([field, column]) => [field, Prisma.sql`CASE WHEN s."courseType" = 'FULL' THEN ${column} ELSE NULL END`])),
  };
  return {
    where: Prisma.join(conditions, ' AND '),
    order: Prisma.sql`${orders[query.sort]} ${query.direction === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`} NULLS LAST, ${fold(Prisma.sql`u."name"`)} ASC, s."id" ASC`,
  };
}

export async function listStudents(tx: Prisma.TransactionClient, query: StudentListQuery) {
  const { where, order } = studentListSql(query);
  const schoolTotal = await tx.student.count({ where: { archivedAt: query.archived === 'true' ? { not: null } : null } });
  const counts = await tx.$queryRaw<{ count: number }[]>(Prisma.sql`SELECT count(*)::int AS count FROM "Student" s JOIN "User" u ON u."id" = s."userId" WHERE ${where}`);
  const total = counts[0].count, pages = Math.max(1, Math.ceil(total / query.pageSize)), page = Math.min(query.page, pages);
  const ids = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT s."id" FROM "Student" s JOIN "User" u ON u."id" = s."userId" WHERE ${where} ORDER BY ${order} LIMIT ${query.pageSize} OFFSET ${(page - 1) * query.pageSize}`);
  const records = await tx.student.findMany({ where: { id: { in: ids.map(row => row.id) } }, select: { ...studentSummarySelect, user: { select: { id: true, name: true, email: true, active: true } } } });
  const byId = new Map(records.map(record => [record.id, record]));
  return { items: ids.map(row => byId.get(row.id)!), total, schoolTotal, page, pageSize: query.pageSize, pages };
}
