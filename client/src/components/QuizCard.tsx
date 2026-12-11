import { Banknote, BookOpen, Camera, Clapperboard, ListChecks, Users } from 'lucide-react';
import { Link } from 'react-router';
import { getQuizDifficultyLabel, type Quiz } from '../types/quiz-generation';
import styles from './QuizCard.module.css';

const categoryIcons = new Map<string, typeof ListChecks>([
  ['Movie Facts', Clapperboard],
  ['Cast & Characters', Users],
  ['Behind the Scenes', Camera],
  ['Production & Box Office', Banknote],
  ['Story & Character Details', BookOpen],
]);

const updatedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function QuizCard({ quiz, onDelete }: { quiz: Quiz; onDelete?: (quiz: Quiz) => void }) {
  const imageCount = quiz.questions.filter(question => question.type === 'image').length;
  const textCount = quiz.questions.length - imageCount;
  const difficulty = getQuizDifficultyLabel(quiz.questions);
  const Icon = categoryIcons.get(quiz.category) ?? ListChecks;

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
        <Link className={styles.edit} to={`/quizzes/${encodeURIComponent(quiz.id)}/edit`}>Edit Quiz</Link>
        {onDelete && (
          <button type="button" className={styles.delete} onClick={() => onDelete(quiz)}>Delete Quiz</button>
        )}
      </div>
      <p className={styles.updated}>
        Last edited <time dateTime={quiz.updatedAt}>{updatedDate.format(new Date(quiz.updatedAt))}</time>
      </p>
    </article>
  );
}
