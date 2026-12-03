// The price a teacher sets for a class is the whole price: it is what every
// page shows and what a student is charged. The platform's fee comes out of it.
/** Part of a class price the platform keeps. */
export const PLATFORM_FEE_SHARE = 0.25;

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

function toMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** What a student pays for a class: the price the teacher set, fee included. */
export function studentClassPrice(classPrice: number): number {
  return toMoney(classPrice);
}

/** What the teacher keeps from one student's class price, after the platform fee. */
export function teacherClassEarnings(classPrice: number): number {
  return toMoney(classPrice * (1 - PLATFORM_FEE_SHARE));
}
