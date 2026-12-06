import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App.jsx';
window.__run = async () => { const root = createRoot(document.getElementById('root')); root.render(<App />); await new Promise(r => setTimeout(r, 50)); };
