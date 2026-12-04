import '@fontsource-variable/familjen-grotesk';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { installProbe } from './app/testProbe';
import './styles/hardware.css';
import './styles/pages.css';

installProbe();

const root = document.getElementById('root');
const mount = () => {
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
};

// Sleeves are drawn on a canvas, which cannot wait for a web font on its own.
void Promise.all([
  document.fonts.load('600 44px "Familjen Grotesk Variable"'),
  document.fonts.load('500 22px "Familjen Grotesk Variable"'),
]).finally(mount);
