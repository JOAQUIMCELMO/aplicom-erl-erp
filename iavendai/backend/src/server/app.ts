import { criarHttpApp } from './http.js';
import './types.js';
import { installMiddlewares } from './middleware.js';
import { installErrorHandler, rotasIavendai } from './routes.js';

export const app = criarHttpApp({ bodyLimit: 1_048_576 });

installErrorHandler(app);
installMiddlewares(app);

await app.register(rotasIavendai);
