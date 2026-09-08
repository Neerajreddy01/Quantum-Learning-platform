import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';
import './auth/account.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('The application root element #root was not found.');
}

createRoot(root).render(
  <StrictMode>
    <AuthProvider><App /></AuthProvider>
  </StrictMode>,
);
