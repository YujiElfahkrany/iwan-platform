"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, Plus, Clock, Trash2, BookOpen, ChevronRight, ChevronLeft, Pencil, RefreshCw, ImageOff, Upload } from "lucide-react";
import { SessionNotes } from "@/components/class/SessionNotes";
import { ClassRosterDialog } from "@/components/class/ClassRosterDialog";
import { ShareClassButton } from "@/components/class/ShareClassButton";
import { classImagePath } from "@/lib/classArt";
import { MAX_UPLOAD_BYTES } from "@/lib/classImageLimits";
import { toast } from "sonner";
import { format } from "date-fns";
import { dayTimeFromInstants, dayTimeInstants, WEEKDAYS, type DayTime } from "@/lib/schedule";
import { teacherClassEarnings } from "@/lib/pricing";
import { LocalDate } from "@/components/LocalDate";
import { Price } from "@/components/money/ViewerCurrency";

interface ClassItem {
  _id: string;
  title: string;
  subject: string;
  startTime: string;
  endTime: string;
  price: number;
  maxStudents: number;
  enrolledStudents: string[];
  status: string;
  totalSessions: number;
  description?: string;
  curriculum: { sessionNumber: number; assignmentTitle: string; description?: string; maxMarks: number }[];
  daysOfWeek?: string[];
  dayTimes?: DayTime[];
  imageUpdatedAt?: string | null;
  isPrivate: boolean;
  /** Only on the teacher's own list: the secret part of the invite link. */
  inviteCode: string | null;
}

const DAYS_OF_WEEK = WEEKDAYS;

/** One weekday's start and end as typed in the form ("HH:mm", the teacher's
 *  own clock). An empty field means "same as the class's main time". */
interface DayTimeRow {
  start: string;
  end: string;
}

/** The weekday name of a "yyyy-MM-dd" date, in the teacher's own calendar. */
function weekdayOfDate(date: string): string {
  return new Date(`${date}T12:00`).toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
}

interface CurriculumRow {
  sessionNumber: number;
  assignmentTitle: string;
  description: string;
  maxMarks: number;
}

const defaultForm = {
  title: "",
  subject: "",
  description: "",
  date: "",
  startTime: "",
  endTime: "",
  price: 15,
  maxStudents: 10,
  daysOfWeek: [] as string[],
  dayTimes: {} as Record<string, DayTimeRow>,
  isPrivate: false,
};

export default function TeacherClassesPage() {
  const t = useTranslations("teacher");
  const ta = useTranslations("admin");
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(defaultForm);
  const [totalSessions, setTotalSessions] = useState(1);
  const [curriculum, setCurriculum] = useState<CurriculumRow[]>([]);
  const [isFree, setIsFree] = useState(false);
  const [subjectsList, setSubjectsList] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingImageAt, setEditingImageAt] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchClasses = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/classes?mine=true");
    setClasses(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { fetchClasses(); }, [fetchClasses]);
  useEffect(() => {
    let cancelled = false;
    async function loadSubjects() {
      try {
        const res = await fetch("/api/profile");
        if (res.ok) {
          const profile = await res.json();
          if (Array.isArray(profile?.subjects) && profile.subjects.length > 0) {
            if (!cancelled) setSubjectsList(profile.subjects);
            return;
          }
        }
      } catch {}
      try {
        const all = await fetch("/api/subjects").then((r) => r.json());
        if (!cancelled) setSubjectsList(all);
      } catch {}
    }
    loadSubjects();
    return () => { cancelled = true; };
  }, []);

  function update(k: string, v: string | number | string[] | boolean) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  /** A class for one student is a private lesson, so it starts private; the teacher can still untick it. */
  function updateMaxStudents(n: number) {
    setForm((f) => ({ ...f, maxStudents: n, isPrivate: n === 1 ? true : f.isPrivate }));
  }

  function toggleDay(day: string) {
    setForm((f) => {
      const dayTimes = { ...f.dayTimes };
      if (f.daysOfWeek.includes(day)) {
        delete dayTimes[day];
        return { ...f, daysOfWeek: f.daysOfWeek.filter((d) => d !== day), dayTimes };
      }
      // A newly picked day starts with the class's main time.
      dayTimes[day] = { start: f.startTime, end: f.endTime };
      return { ...f, daysOfWeek: [...f.daysOfWeek, day], dayTimes };
    });
  }

  function updateDayTime(day: string, field: keyof DayTimeRow, value: string) {
    setForm((f) => ({
      ...f,
      dayTimes: { ...f.dayTimes, [day]: { ...(f.dayTimes[day] ?? { start: "", end: "" }), [field]: value } },
    }));
  }

  function toggleFree(checked: boolean) {
    setIsFree(checked);
    if (checked) update("price", 0);
    else if (form.price === 0) update("price", 15);
  }

  function addAssignment() {
    setCurriculum((c) => [
      ...c,
      { sessionNumber: 1, assignmentTitle: "", description: "", maxMarks: 10 },
    ]);
  }

  function updateAssignment(idx: number, key: keyof CurriculumRow, value: string | number) {
    setCurriculum((c) => c.map((row, i) => i === idx ? { ...row, [key]: value } : row));
  }

  function removeAssignment(idx: number) {
    setCurriculum((c) => c.filter((_, i) => i !== idx));
  }

  function resetWizard() {
    setStep(1);
    setForm(defaultForm);
    setTotalSessions(1);
    setCurriculum([]);
    setIsFree(false);
    setEditingId(null);
    setEditingImageAt(null);
  }

  function openEdit(cls: ClassItem) {
    const start = new Date(cls.startTime);
    const end = new Date(cls.endTime);
    setForm({
      title: cls.title,
      subject: cls.subject,
      description: cls.description ?? "",
      date: format(start, "yyyy-MM-dd"),
      startTime: format(start, "HH:mm"),
      endTime: format(end, "HH:mm"),
      price: cls.price,
      maxStudents: cls.maxStudents,
      daysOfWeek: cls.daysOfWeek ?? [],
      isPrivate: cls.isPrivate,
      // Days without a time of their own show the class's main time.
      dayTimes: Object.fromEntries(
        (cls.daysOfWeek ?? []).map((day) => {
          const own = cls.dayTimes?.find((d) => d.day === day);
          const span = own ? dayTimeInstants(own, start) : { start, end };
          return [day, { start: format(span.start, "HH:mm"), end: format(span.end, "HH:mm") }];
        })
      ),
    });
    setTotalSessions(cls.totalSessions || 1);
    setCurriculum(
      (cls.curriculum ?? []).map((c) => ({
        sessionNumber: c.sessionNumber,
        assignmentTitle: c.assignmentTitle,
        description: c.description ?? "",
        maxMarks: c.maxMarks,
      }))
    );
    setIsFree(cls.price === 0);
    setEditingId(cls._id);
    setEditingImageAt(cls.imageUpdatedAt ?? null);
    setStep(1);
    setOpen(true);
  }

  function handleOpenChange(val: boolean) {
    setOpen(val);
    if (!val) resetWizard();
  }

  /** Asks the server for a fresh picture and swaps the preview for the new one. */
  async function regenerateImage() {
    if (!editingId) return;
    setRegenerating(true);
    try {
      const res = await fetch(`/api/classes/${editingId}/image`, { method: "POST" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setEditingImageAt(data.imageUpdatedAt);
      toast.success(t("image_done"));
      fetchClasses();
    } catch {
      toast.error(t("image_failed"));
    } finally {
      setRegenerating(false);
    }
  }

  /** Sends a picture the teacher made themselves, replacing the generated one. */
  async function uploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // The input is reset either way, so picking the same file twice still works.
    e.target.value = "";
    if (!file || !editingId) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(t("image_too_large"));
      return;
    }

    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/classes/${editingId}/image`, { method: "PUT", body });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setEditingImageAt(data.imageUpdatedAt);
      toast.success(t("image_uploaded"));
      fetchClasses();
    } catch {
      toast.error(t("image_rejected"));
    } finally {
      setUploading(false);
    }
  }

  async function saveClass(e: React.FormEvent) {
    e.preventDefault();
    // The times typed for a weekday, falling back to the main time for a field left empty.
    const spanOn = (day: string | null) => {
      const row = day ? form.dayTimes[day] : undefined;
      return {
        start: new Date(`${form.date}T${row?.start || form.startTime}`),
        end: new Date(`${form.date}T${row?.end || form.endTime}`),
      };
    };
    const dayTimes = form.daysOfWeek.map((day) => {
      const { start, end } = spanOn(day);
      return dayTimeFromInstants(day, start, end);
    });
    if (dayTimes.some((d) => d.durationMinutes <= 0)) {
      toast.error(t("day_time_invalid"));
      return;
    }
    setSaving(true);
    try {
      // The first session: on the start date, at that weekday's own time when
      // the class meets on it.
      const startWeekday = weekdayOfDate(form.date);
      const first = spanOn(form.daysOfWeek.includes(startWeekday) ? startWeekday : null);
      const startTime = first.start.toISOString();
      const endTime = first.end.toISOString();
      const res = await fetch(editingId ? `/api/classes/${editingId}` : "/api/classes", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          startTime,
          endTime,
          dayTimes,
          totalSessions,
          curriculum,
        }),
      });
      if (!res.ok) throw new Error();
      if (editingId) {
        const data = await res.json();
        toast.success(data.notified > 0 ? t("class_updated_notified", { n: data.notified }) : t("class_updated"));
      } else {
        toast.success(t("class_created"));
      }
      handleOpenChange(false);
      fetchClasses();
    } catch {
      toast.error(editingId ? t("failed_update") : t("failed_create"));
    } finally {
      setSaving(false);
    }
  }

  const statusLabel = (s: string) => {
    if (s === "open") return ta("status_open");
    if (s === "full") return ta("status_full");
    if (s === "completed") return ta("status_completed");
    return ta("status_cancelled");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("my_classes_title")}</h1>
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger render={<Button />}>
            <Plus className="h-4 w-4 me-2" />{t("new_class")}
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? t("edit_class_title") : t("create_class_title")}</DialogTitle>
              <div className="flex items-center gap-2 mt-2">
                {[1, 2].map((s) => (
                  <div key={s} className="flex items-center gap-2">
                    <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${step >= s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{s}</div>
                    {s < 2 && <div className={`h-0.5 w-8 ${step > s ? "bg-primary" : "bg-muted"}`} />}
                  </div>
                ))}
                <span className="text-xs text-muted-foreground ms-2">
                  {step === 1 ? t("wizard_step1_label") : t("wizard_step2_label")}
                </span>
              </div>
            </DialogHeader>

            {step === 1 && (
              <div className="space-y-4 mt-2">
                {editingId && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>{t("class_image")}</Label>
                      <div className="flex items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={uploadImage}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={uploading || regenerating}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {uploading
                            ? <Loader2 className="h-3.5 w-3.5 me-1.5 animate-spin" />
                            : <Upload className="h-3.5 w-3.5 me-1.5" />}
                          {t("upload_image")}
                        </Button>
                        <Button type="button" variant="outline" size="sm" disabled={regenerating || uploading} onClick={regenerateImage}>
                          {regenerating
                            ? <Loader2 className="h-3.5 w-3.5 me-1.5 animate-spin" />
                            : <RefreshCw className="h-3.5 w-3.5 me-1.5" />}
                          {regenerating ? t("generating_image") : t("regenerate_image")}
                        </Button>
                      </div>
                    </div>
                    {editingImageAt ? (
                      /* eslint-disable-next-line @next/next/no-img-element -- served from our own API route, already sized 1200x630 */
                      <img
                        src={classImagePath(editingId, editingImageAt) ?? ""}
                        alt={form.title}
                        width={1200}
                        height={630}
                        className="w-full aspect-[1200/630] object-cover rounded-lg border"
                      />
                    ) : (
                      <p className="flex items-center gap-2 text-xs text-muted-foreground border rounded-lg border-dashed p-3">
                        <ImageOff className="h-4 w-4 shrink-0" />{t("image_pending")}
                      </p>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2 space-y-1"><Label>{t("title_field")}</Label><Input required value={form.title} onChange={(e) => update("title", e.target.value)} /></div>
                  <div className="space-y-1">
                    <Label>{t("subject_field")}</Label>
                    <Select value={form.subject} onValueChange={(v) => update("subject", v ?? "")}>
                      <SelectTrigger className="w-full"><SelectValue placeholder={t("subject_field")} /></SelectTrigger>
                      <SelectContent>
                        {form.subject && !subjectsList.includes(form.subject) && (
                          <SelectItem value={form.subject}>{form.subject}</SelectItem>
                        )}
                        {subjectsList.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label>{t("price_usd")}</Label>
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Checkbox checked={isFree} onCheckedChange={(v) => toggleFree(v === true)} />
                        {t("mark_free")}
                      </label>
                    </div>
                    <Input type="number" min={0} disabled={isFree} value={isFree ? 0 : form.price} onChange={(e) => update("price", parseFloat(e.target.value))} />
                  </div>
                  <div className="space-y-1"><Label>{t("date")}</Label><Input type="date" required value={form.date} onChange={(e) => update("date", e.target.value)} min={new Date().toISOString().split("T")[0]} /></div>
                  <div className="space-y-1"><Label>{t("max_students")}</Label><Input type="number" min={1} max={50} value={form.maxStudents} onChange={(e) => updateMaxStudents(parseInt(e.target.value))} /></div>
                  <label className="col-span-2 flex items-start gap-2 text-sm">
                    <Checkbox className="mt-0.5" checked={form.isPrivate} onCheckedChange={(v) => update("isPrivate", v === true)} />
                    <span className="min-w-0">
                      <span className="font-medium">{t("private_class")}</span>
                      <span className="block text-xs text-muted-foreground">{t("private_class_hint")}</span>
                    </span>
                  </label>
                  <div className="space-y-1"><Label>{t("start_time")}</Label><Input type="time" required value={form.startTime} onChange={(e) => update("startTime", e.target.value)} /></div>
                  <div className="space-y-1"><Label>{t("end_time")}</Label><Input type="time" required value={form.endTime} onChange={(e) => update("endTime", e.target.value)} /></div>
                  <div className="col-span-2 space-y-1">
                    <Label>{t("session_days")}</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAYS_OF_WEEK.map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                            form.daysOfWeek.includes(day)
                              ? "bg-primary text-primary-foreground border-primary"
                              : "border-border hover:border-primary"
                          }`}
                        >
                          {t(`day_${day}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {form.daysOfWeek.length > 0 && (
                    <div className="col-span-2 space-y-1.5">
                      <Label>{t("day_times")}</Label>
                      {DAYS_OF_WEEK.filter((day) => form.daysOfWeek.includes(day)).map((day) => (
                        <div key={day} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                          <span className="text-sm">{t(`day_${day}`)}</span>
                          <Input
                            type="time"
                            aria-label={`${t(`day_${day}`)} — ${t("start_time")}`}
                            value={form.dayTimes[day]?.start ?? ""}
                            onChange={(e) => updateDayTime(day, "start", e.target.value)}
                            className="w-32"
                          />
                          <Input
                            type="time"
                            aria-label={`${t(`day_${day}`)} — ${t("end_time")}`}
                            value={form.dayTimes[day]?.end ?? ""}
                            onChange={(e) => updateDayTime(day, "end", e.target.value)}
                            className="w-32"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="col-span-2 space-y-1"><Label>{t("description")}</Label><Textarea value={form.description} onChange={(e) => update("description", e.target.value)} rows={3} /></div>
                </div>
                <Button
                  className="w-full"
                  onClick={() => {
                    if (!form.title || !form.subject || !form.date || !form.startTime || !form.endTime) {
                      toast.error(t("fill_required"));
                      return;
                    }
                    setStep(2);
                  }}
                >
                  {t("next_step")} <ChevronRight className="h-4 w-4 ms-2" />
                </Button>
              </div>
            )}

            {step === 2 && (
              <form onSubmit={saveClass} className="space-y-5 mt-2">
                <div className="space-y-1">
                  <Label>{t("total_sessions")}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={totalSessions}
                    onChange={(e) => setTotalSessions(parseInt(e.target.value) || 1)}
                    className="max-w-[140px]"
                  />
                  <p className="text-xs text-muted-foreground">{t("total_sessions_hint")}</p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>{t("assignments_label")}</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addAssignment}>
                      <Plus className="h-3.5 w-3.5 me-1.5" />{t("add_assignment")}
                    </Button>
                  </div>

                  {curriculum.length === 0 && (
                    <p className="text-sm text-muted-foreground py-4 text-center border rounded-lg border-dashed">
                      {t("no_assignments_hint")}
                    </p>
                  )}

                  {curriculum.map((row, idx) => (
                    <div key={idx} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">{t("assignment_num", { n: idx + 1 })}</span>
                        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeAssignment(idx)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">{t("after_session")}</Label>
                          <Input
                            type="number"
                            min={1}
                            max={totalSessions}
                            value={row.sessionNumber}
                            onChange={(e) => updateAssignment(idx, "sessionNumber", parseInt(e.target.value) || 1)}
                          />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <Label className="text-xs">{t("assignment_title")}</Label>
                          <Input
                            required
                            value={row.assignmentTitle}
                            onChange={(e) => updateAssignment(idx, "assignmentTitle", e.target.value)}
                            placeholder={t("assignment_title_placeholder")}
                          />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <Label className="text-xs">{t("assignment_desc")}</Label>
                          <Input
                            value={row.description}
                            onChange={(e) => updateAssignment(idx, "description", e.target.value)}
                            placeholder={t("assignment_desc_placeholder")}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">{t("max_marks")}</Label>
                          <Input
                            type="number"
                            min={1}
                            value={row.maxMarks}
                            onChange={(e) => updateAssignment(idx, "maxMarks", parseInt(e.target.value) || 1)}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-3">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>
                    <ChevronLeft className="h-4 w-4 me-1" />{t("back")}
                  </Button>
                  <Button type="submit" disabled={saving} className="flex-1">
                    {saving && <Loader2 className="h-4 w-4 animate-spin me-2" />}{editingId ? t("update_class_btn") : t("create_class_btn")}
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : classes.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">{t("no_classes")}</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((cls) => (
            <Card key={cls._id} className="hover:shadow-md transition-shadow overflow-hidden pt-0">
              {classImagePath(cls._id, cls.imageUpdatedAt) ? (
                /* eslint-disable-next-line @next/next/no-img-element -- served from our own API route, already sized 1200x630 */
                <img
                  src={classImagePath(cls._id, cls.imageUpdatedAt) ?? ""}
                  alt={cls.title}
                  width={1200}
                  height={630}
                  loading="lazy"
                  className="w-full aspect-[1200/630] object-cover"
                />
              ) : (
                <div className="h-1.5 bg-gradient-to-r from-primary to-[#a8863a]" />
              )}
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-base">{cls.title}</CardTitle>
                  <div className="flex items-center gap-1">
                    {cls.isPrivate && <Badge variant="outline">{t("private_badge")}</Badge>}
                    <Badge variant={cls.status === "open" ? "default" : "secondary"}>{statusLabel(cls.status)}</Badge>
                    {/* A private class is shared with its invite code: the plain page would not open. */}
                    <ShareClassButton classId={cls._id} title={cls.title} inviteCode={cls.isPrivate ? cls.inviteCode : null} />
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(cls)} aria-label={t("edit_class_title")}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <Badge variant="outline" className="w-fit">{cls.subject}</Badge>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p className="flex items-center gap-2"><Clock className="h-4 w-4" /><LocalDate iso={cls.startTime} end={cls.endTime} /></p>
                <p className="flex flex-wrap items-center gap-2">
                  <ClassRosterDialog
                    classId={cls._id}
                    classTitle={cls.title}
                    label={t("students_count", { enrolled: cls.enrolledStudents.length, max: cls.maxStudents })}
                    onChanged={fetchClasses}
                  />
                  ·{" "}
                  {cls.price === 0 ? (
                    <span className="font-semibold text-green-600 dark:text-green-500">{t("free_label")}</span>
                  ) : (
                    <><Price pounds={cls.price} />{t("per_student")} · {t("you_receive", { amount: teacherClassEarnings(cls.price) })}</>
                  )}
                </p>
                {cls.totalSessions > 0 && (
                  <p className="flex items-center gap-2"><BookOpen className="h-4 w-4" />{t("sessions_count", { n: cls.totalSessions })} · {cls.curriculum?.length ?? 0} {t("assignments_count")}</p>
                )}
                {!!cls.daysOfWeek?.length && (
                  <p className="flex flex-wrap items-center gap-1.5">
                    {cls.daysOfWeek.map((d) => {
                      const own = cls.dayTimes?.find((dt) => dt.day === d);
                      const span = own ? dayTimeInstants(own, new Date(cls.startTime)) : null;
                      return (
                        <Badge key={d} variant="outline" className="text-xs">
                          {t(`day_${d}`)}
                          {span && <>&nbsp;<LocalDate iso={span.start} end={span.end} variant="time" /></>}
                        </Badge>
                      );
                    })}
                  </p>
                )}
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${(cls.enrolledStudents.length / cls.maxStudents) * 100}%` }} />
                </div>
                <SessionNotes source={{ classId: cls._id }} canDeleteScreenshots />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
