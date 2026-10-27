import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { syncAppearance } from './appearance';
import './index.css';

syncAppearance();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
