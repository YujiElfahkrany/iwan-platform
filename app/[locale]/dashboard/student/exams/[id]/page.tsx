import { ExamSheet } from "@/components/exam/ExamSheet";

export default async function StudentExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ExamSheet examId={id} />;
}
