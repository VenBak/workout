/* Recomp: address of the account server. Empty = no accounts, data stays in this browser.
   After deploying the server folder to Vercel, fill in its address, for example:
   window.R.API_URL = 'https://recomp-api.vercel.app/api';
   This address is public. The MongoDB connection string must never go in this file. */
window.R = window.R || {};
window.R.API_URL = 'https://workoutrecomp.vercel.app/api';
