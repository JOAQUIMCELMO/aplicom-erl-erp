import { criarHttpApp } from './http.js';
import './types.js';
import { instalarMiddlewares } from './middleware.js';
import { instalarTratamentoErros, rotasErly } from './routes.js';

export const app = criarHttpApp({ bodyLimit: 1_048_576 });

instalarTratamentoErros(app);
instalarMiddlewares(app);

await app.register(rotasErly);
