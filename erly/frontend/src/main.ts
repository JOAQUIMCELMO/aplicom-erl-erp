/** Toda aparência e layout vem do APLICOM Vision. Nenhum CSS local. */
import '@aplicom/vision/design/theme.css';
import '@aplicom/vision/layout/shell.css';
import { criarApp } from './ui/app.js';

const raiz = document.getElementById('app');
if (!raiz) throw new Error('Elemento #app não encontrado.');

criarApp(raiz).iniciar();
