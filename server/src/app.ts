import express from 'express';
import { moviesRouter } from './routes/movies.ts';

export const app = express();

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.use('/api/movies', moviesRouter);
