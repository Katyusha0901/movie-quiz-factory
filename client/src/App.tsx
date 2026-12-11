import { createBrowserRouter, Navigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Layout } from './components/Layout';
import { DiscoverPage } from './pages/DiscoverPage';
import { MovieDetailsPage } from './pages/MovieDetailsPage';
import { MyQuizzesPage } from './pages/MyQuizzesPage';
import { NotFoundPage, PlayPage } from './pages/PlaceholderPages';
import { QuizEditorPage } from './pages/QuizEditorPage';
import { QuizLibraryProvider } from './storage/QuizLibraryContext';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/discover" replace /> },
      { path: 'discover', element: <DiscoverPage /> },
      { path: 'my-quizzes', element: <MyQuizzesPage /> },
      { path: 'play', element: <PlayPage /> },
      { path: 'movies/:id', element: <MovieDetailsPage /> },
      { path: 'quizzes/:quizId/edit', element: <QuizEditorPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <QuizLibraryProvider>
      <RouterProvider router={router} />
    </QuizLibraryProvider>
  );
}
