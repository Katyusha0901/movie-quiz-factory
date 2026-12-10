import { app } from './app.ts';

const host = '127.0.0.1';
const port = 3000;

app.listen(port, host, () => {
  console.log(`API listening at http://${host}:${port}`);
});
