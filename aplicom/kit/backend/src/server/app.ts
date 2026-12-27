import { criarHttpApp } from './http.js';
import './types.js';
import { installMiddlewares } from './middleware.js';
import { installErrorHandler, rotasApp } from './routes.js';

/**
 * `http.ts` é o kernel HTTP único do ecossistema: copie a versão vigente de
 * `aplicom-core/src/server/http.ts` (mesmo SHA-256 nas 14 cópias conferidas
 * por `npm run verificar:kernel-http --prefix aplicom`). Não edite o kernel
 * dentro do app.
 */
export const app = criarHttpApp({ bodyLimit: 1_048_576 });

installErrorHandler(app);
installMiddlewares(app);

await app.register(rotasApp);
