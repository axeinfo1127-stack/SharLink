import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { LanguageProvider } from './lib/i18n';
import { PreferencesProvider } from './lib/preferences';
import { ThemeProvider } from './lib/theme';
import './index.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <PreferencesProvider>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </PreferencesProvider>
  </ThemeProvider>
);
