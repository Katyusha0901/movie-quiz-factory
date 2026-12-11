import { useEffect, useRef } from 'react';
import type { Quiz } from '../../types/quiz-generation';
import { QuizCard } from '../QuizCard';
import cardStyles from '../QuizCard.module.css';
import styles from './GeneratedQuizzes.module.css';

export function GeneratedQuizzes({ quizzes, generation }: { quizzes: Quiz[]; generation: number }) {
  const section = useRef<HTMLElement>(null);
  const questionCount = quizzes.reduce((total, quiz) => total + quiz.questions.length, 0);

  useEffect(() => {
    const element = section.current;
    if (element && generation > 0) {
      const { top } = element.getBoundingClientRect();
      if (top < 0 || top >= window.innerHeight) {
        element.scrollIntoView({ block: 'start' });
      }
    }
  }, [generation]);

  return (
    <section ref={section} className={styles.section} aria-labelledby="generated-quizzes-title">
      <div className={styles.heading}>
        <h2 id="generated-quizzes-title">Generated Quizzes</h2>
        <p role="status">
          {quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'} · {questionCount} {questionCount === 1 ? 'question' : 'questions'}
        </p>
      </div>
      <div className={cardStyles.grid}>
        {quizzes.map(quiz => <QuizCard key={quiz.id} quiz={quiz} />)}
      </div>
    </section>
  );
}
