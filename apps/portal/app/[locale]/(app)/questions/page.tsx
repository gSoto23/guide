import { setRequestLocale } from "next-intl/server";
import { QuestionsScreen } from "@/components/questions/questions-screen";

/** «Preguntas» (spec 032a US4; screen H9): what the chat could not answer. */
export default async function QuestionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="page-wide">
      <QuestionsScreen locale={locale} />
    </main>
  );
}
