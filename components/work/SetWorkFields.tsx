"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const FIELD = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

/**
 * The fields every piece of set work starts with: its class, title and
 * deadline. The class picker is left out when there is only one class to
 * choose, as at the end of a class session.
 */
export function SetWorkFields({
  idPrefix,
  classes,
  classId,
  onClassId,
  title,
  onTitle,
  deadline,
  onDeadline,
  labels,
}: {
  idPrefix: string;
  classes: { _id: string; title: string }[];
  classId: string;
  onClassId: (id: string) => void;
  title: string;
  onTitle: (title: string) => void;
  /** The teacher's own clock time, as a datetime-local field holds it. */
  deadline: string;
  onDeadline: (deadline: string) => void;
  labels: { class: string; title: string; deadline: string };
}) {
  const pickClass = classes.length > 1;
  return (
    <div className={`grid gap-3 ${pickClass ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {pickClass && (
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-class`}>{labels.class}</Label>
          <select id={`${idPrefix}-class`} className={FIELD} value={classId} onChange={(e) => onClassId(e.target.value)}>
            {classes.map((cls) => (
              <option key={cls._id} value={cls._id}>{cls.title}</option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-title`}>{labels.title}</Label>
        <Input id={`${idPrefix}-title`} required value={title} onChange={(e) => onTitle(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-deadline`}>{labels.deadline}</Label>
        <Input
          id={`${idPrefix}-deadline`}
          type="datetime-local"
          required
          value={deadline}
          onChange={(e) => onDeadline(e.target.value)}
        />
      </div>
    </div>
  );
}
