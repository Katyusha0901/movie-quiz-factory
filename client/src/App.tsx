import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { DiscoverPage } from './pages/DiscoverPage';
import { MovieDetailsPage } from './pages/MovieDetailsPage';
import { MyQuizzesPage, NotFoundPage, PlayPage } from './pages/PlaceholderPages';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/discover" replace />} />
          <Route path="discover" element={<DiscoverPage />} />
          <Route path="my-quizzes" element={<MyQuizzesPage />} />
          <Route path="play" element={<PlayPage />} />
          <Route path="movies/:id" element={<MovieDetailsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
