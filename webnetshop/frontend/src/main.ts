/** Toda aparência e layout vem do APLICOM Vision. Nenhum CSS local. */
import '@aplicom/vision/design/theme.css';
import '@aplicom/vision/design/color-studio.css';
import '@aplicom/vision/layout/shell.css';
import { criarApp } from './ui/app.js';

const root = document.getElementById('app');
if (!root) throw new Error('Elemento #app não encontrado.');

criarApp(root).iniciar();
