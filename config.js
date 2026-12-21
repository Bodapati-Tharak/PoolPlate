// PoolPlate frontend backend-API configuration.
//
// Leave empty ('') when:
//   - served directly by the Node/Express backend (e.g. `npm start` or Render/Railway/Fly), OR
//   - no external backend has been deployed yet (GitHub Pages falls back to local demo mode).
//
// Once your backend is deployed separately, set this to its public origin (no trailing slash):
//   window.POOLPLATE_API_BASE = 'https://your-poolplate-backend.onrender.com';
//
// You can also override per browser session with URL query params:
//   ?api=https://your-poolplate-backend.onrender.com   (connect to a live backend)
//   ?api=demo                                          (force local browser demo mode)
window.POOLPLATE_API_BASE = '';
