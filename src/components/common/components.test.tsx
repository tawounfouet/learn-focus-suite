import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { CourseCard } from "./CourseCard";
import { ProgressBar } from "./ProgressBar";
import { UserAvatar } from "./UserAvatar";
import { QuizRunner } from "@/pages/lesson/QuizRunner";
import type { CourseSummary } from "@/data/api";
import { buildSeed } from "@/data/seed";

const db = buildSeed(new Date());
const course = db.courses.find((c) => c.id === "ml-fondamentaux")!;
const summary: CourseSummary = {
  course,
  instructor: { id: "u-jean", firstName: "Jean", lastName: "Martin", role: "instructor", bio: "" },
  lessonCount: 12,
  durationMin: 305,
  learnerCount: 13,
};

describe("CourseCard", () => {
  it("affiche un cours payant avec un seul lien vers sa fiche", () => {
    render(
      <MemoryRouter>
        <CourseCard item={summary} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: course.title })).toHaveAttribute(
      "href",
      "/courses/ml-fondamentaux",
    );
    expect(screen.getByText(/79/)).toBeInTheDocument();
  });

  it("affiche « Gratuit » pour un prix nul, jamais « 0 »", () => {
    render(
      <MemoryRouter>
        <CourseCard item={{ ...summary, course: { ...course, priceEur: 0 } }} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Gratuit")).toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("propose de reprendre à la prochaine leçon en variante progression", () => {
    render(
      <MemoryRouter>
        <CourseCard
          variant="progress"
          item={{
            ...summary,
            progress: 25,
            completed: 3,
            nextLessonId: "ml-fondamentaux-m1-l4",
            enrollment: {
              id: "e",
              userId: "u",
              courseId: course.id,
              enrolledAt: "",
              completedLessonIds: [],
              lastActivityAt: "",
            },
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /Reprendre/ })).toHaveAttribute(
      "href",
      "/courses/ml-fondamentaux/learn/ml-fondamentaux-m1-l4",
    );
    expect(screen.getByRole("progressbar", { name: /Progression du cours/ })).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
  });

  it("affiche la variante compacte", () => {
    render(
      <MemoryRouter>
        <CourseCard variant="compact" item={summary} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: course.title })).toBeInTheDocument();
  });
});

describe("composants communs", () => {
  it("borne la barre de progression", () => {
    render(<ProgressBar value={140} label="Test" />);
    expect(screen.getByRole("progressbar", { name: "Test" })).toHaveAttribute("aria-valuenow", "100");
  });

  it("donne un nom à l'avatar non décoratif", () => {
    render(<UserAvatar user={{ firstName: "Marie", lastName: "Dupont" }} decorative={false} />);
    expect(screen.getByRole("img", { name: "Marie Dupont" })).toBeInTheDocument();
  });
});

describe("QuizRunner", () => {
  const questions = [
    { id: "q1", prompt: "1 + 1 ?", options: ["1", "2"], answerIndex: 1, explanation: "Deux." },
    { id: "q2", prompt: "2 + 2 ?", options: ["4", "5"], answerIndex: 0, explanation: "Quatre." },
  ];

  it("exige une réponse à chaque question puis valide au-delà de 70 %", async () => {
    const onPass = vi.fn();
    render(<QuizRunner questions={questions} onPass={onPass} alreadyPassed={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Valider mes réponses" }));
    expect(screen.getByText("2 questions sans réponse.")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("2"));
    await userEvent.click(screen.getByLabelText("4"));
    await userEvent.click(screen.getByRole("button", { name: "Valider mes réponses" }));
    expect(onPass).toHaveBeenCalledOnce();
    expect(screen.getByText("Bravo, la leçon est validée !")).toBeInTheDocument();
  });

  it("refuse un score insuffisant et permet de recommencer", async () => {
    const onPass = vi.fn();
    render(<QuizRunner questions={questions} onPass={onPass} alreadyPassed={false} />);
    await userEvent.click(screen.getByLabelText("1"));
    await userEvent.click(screen.getByLabelText("4"));
    await userEvent.click(screen.getByRole("button", { name: "Valider mes réponses" }));
    expect(onPass).not.toHaveBeenCalled();
    expect(screen.getByText(/Il faut au moins 70/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Recommencer" }));
    expect(screen.getByRole("button", { name: "Valider mes réponses" })).toBeInTheDocument();
  });

  it("affiche la correction renvoyée par le serveur (réponses inconnues du navigateur)", async () => {
    const onPass = vi.fn();
    const hidden = questions.map((q) => ({ ...q, answerIndex: -1, explanation: "" }));
    const grade = vi.fn().mockResolvedValue({
      score: 1,
      total: 2,
      results: [
        { questionId: "q1", correct: true, answerIndex: 1, explanation: "Deux." },
        { questionId: "q2", correct: false, answerIndex: 0, explanation: "Quatre." },
      ],
    });
    render(<QuizRunner questions={hidden} onPass={onPass} alreadyPassed={false} grade={grade} />);
    await userEvent.click(screen.getByLabelText("2"));
    await userEvent.click(screen.getByLabelText("5"));
    await userEvent.click(screen.getByRole("button", { name: "Valider mes réponses" }));
    expect(grade).toHaveBeenCalledWith([
      { questionId: "q1", optionIndex: 1 },
      { questionId: "q2", optionIndex: 1 },
    ]);
    expect(await screen.findByText("Quatre.")).toBeInTheDocument();
    expect(screen.getByLabelText("Votre réponse, incorrecte")).toBeInTheDocument();
    expect(onPass).not.toHaveBeenCalled();
  });

  it("signale une correction impossible sans perdre les réponses", async () => {
    const grade = vi.fn().mockRejectedValue(new Error("Réseau indisponible"));
    render(<QuizRunner questions={questions} onPass={vi.fn()} alreadyPassed={false} grade={grade} />);
    await userEvent.click(screen.getByLabelText("2"));
    await userEvent.click(screen.getByLabelText("4"));
    await userEvent.click(screen.getByRole("button", { name: "Valider mes réponses" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Réseau indisponible");
    expect(screen.getByLabelText("2")).toBeChecked();
  });
});
