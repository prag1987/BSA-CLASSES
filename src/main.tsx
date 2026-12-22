import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { StoreProvider } from './store';
import './styles.css';
import { listenForInstall } from './install';
import { SnapPage } from './screens/PhoneSnap';

listenForInstall();

// Opened on a phone from the laptop's QR code: only the photo page, no sign-in needed.
const snap = location.hash.match(/^#\/snap\/([A-Za-z0-9]{20,40})\/([A-Za-z0-9]{20,40})/);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {snap ? <SnapPage uid={snap[1]} token={snap[2]} /> : (
      <StoreProvider>
        <App />
      </StoreProvider>
    )}
  </StrictMode>,
);
