// Shows fortnite.html only to accounts with access; anyone else is sent back to the catalogue.
import firebaseConfig from './firebase-config.js?v=2';

const leave = () => location.replace('./');

try {
  const [{ initializeApp }, { getAuth, onAuthStateChanged }, { getFirestore, doc, onSnapshot }] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js'),
  ]);
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  let stop;

  onAuthStateChanged(getAuth(app), user => {
    stop?.();
    if (!user) return leave();
    const admin = user.emailVerified && user.email.toLowerCase() === 'drakevaiper23@gmail.com';
    stop = onSnapshot(doc(db, 'users', user.uid), snapshot => {
      const record = snapshot.data();
      const allowed = admin || Boolean(record && !record.blocked && record.apps?.includes('fortnite')
        && record.devices?.[localStorage.getItem('fv-device')]);
      if (allowed) document.querySelector('#fv-lock')?.remove();
      else leave();
    }, leave);
  }, leave);
} catch (error) {
  console.error('Access check failed:', error.code || error.message);
  leave();
}
