// Students pay the teacher's rate plus a 25% platform commission
export const CLASS_COMMISSION = 0.25;

export interface PriceViewer {
  id: string;
  role?: string;
}

/**
 * True when the visitor is a teacher looking at another teacher. What a
 * colleague charges (hourly rate, lesson slots, class prices) is not theirs to
 * know, on any page or API.
 */
export function isOtherTeacher(viewer: PriceViewer | null | undefined, teacherId: string): boolean {
  return viewer?.role === "teacher" && viewer.id !== teacherId;
}

/**
 * Whether a visitor may be shown a teacher's class prices: signed-out visitors
 * never, a teacher only their own, students and admins everybody's.
 */
export function canSeeTeacherPrices(viewer: PriceViewer | null | undefined, teacherId: string): boolean {
  return Boolean(viewer) && !isOtherTeacher(viewer, teacherId);
}

export function studentClassPrice(teacherRate: number): number {
  return Math.round(teacherRate * (1 + CLASS_COMMISSION) * 100) / 100;
}
