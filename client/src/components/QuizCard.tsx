import { Banknote, BookOpen, Camera, Clapperboard, ListChecks, Users } from 'lucide-react';
import type { Quiz, QuizDifficulty } from '../types/quiz-generation';
import styles from './QuizCard.module.css';

const categoryIcons = new Map<string, typeof ListChecks>([
  ['Movie Facts', Clapperboard],
  ['Cast & Characters', Users],
  ['Behind the Scenes', Camera],
  ['Production & Box Office', Banknote],
  ['Story & Character Details', BookOpen],
]);

const difficultyLabels: Record<QuizDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export function QuizCard({ quiz }: { quiz: Quiz }) {
  const imageCount = quiz.questions.filter(question => question.type === 'image').length;
  const textCount = quiz.questions.length - imageCount;
  const difficulties = new Set(quiz.questions.map(question => difficultyLabels[question.difficulty]));
  const difficulty = [...difficulties].join(' / ');
  const Icon = categoryIcons.get(quiz.category) ?? ListChecks;
  const editNoteId = `edit-quiz-${quiz.id}`;

  return (
    <article className={styles.card}>
      <div className={styles.top}>
        <span className={styles.icon}><Icon size={19} aria-hidden="true" /></span>
        <span className={styles.status}>{quiz.status === 'draft' ? 'Draft' : 'Ready'}</span>
      </div>

      <div className={styles.content}>
        <h3>{quiz.title}</h3>
        {quiz.category !== quiz.title && <p className={styles.category}>{quiz.category}</p>}
        <p className={styles.description}>{quiz.description}</p>
      </div>

      <dl className={styles.stats}>
        <div><dt>Questions</dt><dd>{quiz.questions.length}</dd></div>
        <div><dt>Text</dt><dd>{textCount}</dd></div>
        <div><dt>Visual</dt><dd>{imageCount}</dd></div>
        <div><dt>Difficulty</dt><dd>{difficulty}</dd></div>
      </dl>

      <div className={styles.actions}>
        <button type="button" disabled aria-describedby={editNoteId}>Edit Quiz</button>
        <span id={editNoteId}>Editing is coming soon.</span>
      </div>
    </article>
  );
}
