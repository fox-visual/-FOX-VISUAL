// Device limit, app access and the administrator panel. firestore.rules enforces the permissions.
const ADMIN_EMAIL = 'drakevaiper23@gmail.com';
const APPS = [
  { id: 'fortnite', name: 'Fortnite', subtitle: 'Lobby, item shop and gifting — the fake way' },
  { id: 'ps5', name: 'PS5 Console Menu', subtitle: 'Just LARP It — Console edition' },
  { id: 'phantom', name: 'Phantom', subtitle: 'Just LARP It — crypto edition' },
];

const isAdminEmail = email => email?.toLowerCase() === ADMIN_EMAIL;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatDate(value) {
  const date = value?.toDate?.();
  return date
    ? date.toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '—';
}

function deviceId() {
  let id = localStorage.getItem('fv-device');
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    id = `dev_${[...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
    localStorage.setItem('fv-device', id);
  }
  return id;
}

function deviceName() {
  const agent = navigator.userAgent;
  const browser = /Edg/.test(agent) ? 'Edge' : /OPR/.test(agent) ? 'Opera'
    : /Firefox|FxiOS/.test(agent) ? 'Firefox' : /Chrome|CriOS/.test(agent) ? 'Chrome'
      : /Safari/.test(agent) ? 'Safari' : 'Navegador';
  const system = /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS'
    : /Windows/.test(agent) ? 'Windows' : /Mac/.test(agent) ? 'macOS'
      : /Linux/.test(agent) ? 'Linux' : 'Otro';
  return `${browser} · ${system}`;
}

export function createAccessControl(firestore, db, onSignOut) {
  const { collection, doc, onSnapshot, runTransaction, serverTimestamp, updateDoc, arrayUnion, arrayRemove } = firestore;
  const requestButtons = [...document.querySelectorAll('.request')];
  const status = document.querySelector('#auth-status');
  const panel = document.querySelector('#admin-panel');
  const blockedScreen = document.querySelector('#blocked-screen');
  const list = panel.querySelector('.admin-list');
  const detail = panel.querySelector('.admin-detail');
  const search = panel.querySelector('#admin-search');
  const message = panel.querySelector('.admin-message');

  let user = null;
  let record = null;
  let records = [];
  let selected = null;
  let filter = 'all';
  let generation = 0;
  let stopRecord = null;
  let stopRecords = null;

  const isAdmin = () => Boolean(user?.emailVerified && isAdminEmail(user.email));

  const hasAccess = id => Boolean(user && (isAdmin() || record?.apps?.includes(id)));

  function renderButtons() {
    requestButtons.forEach((button, index) => {
      button.textContent = hasAccess(APPS[index].id) ? 'Open' : 'Subscribe';
    });
  }

  function notify(text) {
    status.textContent = text;
    document.querySelector('#access-dialog').showModal();
  }

  function setBlocked(blocked) {
    if (blocked && !blockedScreen.open) {
      document.querySelector('#access-dialog').close();
      blockedScreen.showModal();
    } else if (!blocked && blockedScreen.open) {
      blockedScreen.close();
    }
  }

  async function register(current) {
    const reference = doc(db, 'users', current.uid);
    const id = deviceId();
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      const data = snapshot.data();
      const devices = { ...data?.devices, [id]: deviceName() };
      const fields = { name: current.displayName || '', lastLogin: serverTimestamp(), devices };
      if (!snapshot.exists()) {
        transaction.set(reference, {
          ...fields, email: current.email, createdAt: serverTimestamp(), blocked: false, apps: [], requests: [],
        });
        return;
      }
      const admin = current.emailVerified && isAdminEmail(current.email);
      transaction.update(reference, {
        ...fields, blocked: !admin && (data.blocked || Object.keys(devices).length > 1),
      });
    });
  }

  async function setUser(current) {
    const mine = ++generation;
    stopRecord?.();
    stopRecords?.();
    stopRecord = stopRecords = null;
    user = current;
    record = null;
    records = [];
    selected = null;
    panel.close();
    list.replaceChildren();
    detail.replaceChildren();
    setBlocked(false);
    renderButtons();
    if (!current) return;

    const fail = error => {
      console.error('Account record error:', error.code || error.message);
      status.textContent = 'Your account record could not be saved. Check the Firestore setup.';
    };
    try {
      await register(current);
    } catch (error) {
      if (mine === generation) fail(error);
    }
    if (mine !== generation) return;
    stopRecord = onSnapshot(doc(db, 'users', current.uid), snapshot => {
      record = snapshot.data() || null;
      renderButtons();
      setBlocked(!isAdmin() && Boolean(record?.blocked));
    }, fail);
  }

  function stateOf(item) {
    if (isAdminEmail(item.email)) return 'admin';
    return item.blocked ? 'blocked' : 'active';
  }

  const grantedApps = item => isAdminEmail(item.email)
    ? APPS.map(app => app.id)
    : APPS.map(app => app.id).filter(id => item.apps?.includes(id));

  const pendingApps = item => (item.requests || []).filter(id => !grantedApps(item).includes(id));

  async function change(id, values) {
    message.textContent = '';
    try {
      await updateDoc(doc(db, 'users', id), values);
    } catch (error) {
      console.error('Admin change failed:', error.code || error.message);
      message.textContent = 'No se pudo guardar el cambio. Revisa las reglas de Firestore.';
    }
  }

  function actionButton(text, className, run) {
    const button = element('button', className, text);
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  }

  function renderDetail() {
    const item = records.find(entry => entry.id === selected);
    if (!item) {
      detail.replaceChildren(element('p', 'admin-muted', 'No hay correos para mostrar.'));
      return;
    }
    const admin = isAdminEmail(item.email);
    const devices = Object.entries(item.devices || {});
    const granted = grantedApps(item);

    const header = element('section', 'admin-box admin-user');
    const info = element('div');
    const email = element('h3', '', item.email);
    if (item.id === user.uid) email.append(element('span', 'admin-tag session', 'Tu sesión'));
    info.append(
      email,
      element('p', 'admin-muted', `Nombre: ${item.name || '—'}    Registrado: ${formatDate(item.createdAt)}`),
      element('p', 'admin-muted', `Último ingreso: ${formatDate(item.lastLogin)}`),
    );
    const actions = element('div', 'admin-actions');
    if (!admin) {
      actions.append(
        actionButton('Dar acceso a todas', 'primary', () => change(item.id, { apps: APPS.map(app => app.id), requests: [] })),
        actionButton('Quitar todos', '', () => change(item.id, { apps: [], requests: [] })),
        item.blocked
          ? actionButton('Desbloquear', 'unblock', () => change(item.id, { blocked: false, devices: {} }))
          : actionButton('Bloquear', 'block', () => change(item.id, { blocked: true })),
      );
    }
    header.append(info, actions);

    const deviceBox = element('section', 'admin-box');
    deviceBox.append(
      element('h4', '', 'Control de dispositivos (Máximo 1 permitido)'),
      element('p', 'admin-muted', admin
        ? 'La cuenta administradora nunca se bloquea por cambio de dispositivo.'
        : item.blocked
          ? 'Cuenta bloqueada. «Desbloquear» borra sus dispositivos.'
          : 'Si entra desde un segundo dispositivo, la cuenta se bloquea.'),
    );
    const chips = element('div', 'admin-devices');
    devices.forEach(([id, name], index) => {
      const chip = element('span', '', `#${index + 1}  ${name} `);
      chip.append(element('small', '', `(${id.slice(0, 10)})`));
      chips.append(chip);
    });
    deviceBox.append(chips);

    const heading = element('div', 'admin-apps-head');
    heading.append(
      element('span', '', 'ACCESOS POR APLICACIÓN · DAR O QUITAR ACCESO'),
      element('span', '', `${granted.length} de ${APPS.length} activas`),
    );
    const cards = element('div', 'admin-apps');
    for (const app of APPS) {
      const on = granted.includes(app.id);
      const card = actionButton('', on ? 'on' : '', () => change(item.id, {
        apps: on ? arrayRemove(app.id) : arrayUnion(app.id), requests: arrayRemove(app.id),
      }));
      card.disabled = admin;
      card.setAttribute('aria-pressed', String(on));
      card.append(
        element('strong', '', app.name),
        element('span', '', app.subtitle),
        element('em', '', on
          ? (admin ? 'ACCESO PERMITIDO' : 'ACCESO PERMITIDO · CLIC PARA QUITAR')
          : pendingApps(item).includes(app.id) ? 'SOLICITADO · CLIC PARA DAR' : 'SIN ACCESO · CLIC PARA DAR'),
        element('b', '', on ? '✓' : '+'),
      );
      cards.append(card);
    }
    detail.replaceChildren(header, deviceBox, heading, cards);
  }

  function renderPanel() {
    const groups = {
      all: records,
      requests: records.filter(item => pendingApps(item).length),
      active: records.filter(item => !item.blocked || isAdminEmail(item.email)),
      blocked: records.filter(item => stateOf(item) === 'blocked'),
    };
    panel.querySelector('.admin-total').textContent = records.length;
    panel.querySelector('.admin-active').textContent = groups.active.length;
    panel.querySelector('.admin-blocked').textContent = groups.blocked.length;
    for (const button of panel.querySelectorAll('[data-admin-filter]')) {
      const key = button.dataset.adminFilter;
      button.querySelector('span').textContent = groups[key].length;
      button.setAttribute('aria-pressed', String(key === filter));
    }

    const query = search.value.trim().toLowerCase();
    const visible = groups[filter].filter(item => `${item.email} ${item.name}`.toLowerCase().includes(query));
    if (!visible.some(item => item.id === selected)) selected = visible[0]?.id || null;
    list.replaceChildren(...visible.map(item => {
      const state = stateOf(item);
      const granted = grantedApps(item).length;
      const label = { admin: 'Admin', blocked: 'Bloqueado', active: `Activo (${granted})` }[state];
      const row = actionButton('', 'admin-row', () => {
        selected = item.id;
        renderPanel();
      });
      row.setAttribute('aria-current', String(item.id === selected));
      row.append(
        element('strong', '', item.email),
        element('span', `admin-tag ${state}`, label),
        element('span', 'admin-muted', item.name || '—'),
        element('small', '', `Apps: ${granted}/${APPS.length}`),
        element('small', '', `Disp: ${Object.keys(item.devices || {}).length}/1`),
      );
      return row;
    }));
    renderDetail();
  }

  function openPanel() {
    selected ||= user.uid;
    message.textContent = 'Cargando…';
    panel.showModal();
    stopRecords ||= onSnapshot(collection(db, 'users'), snapshot => {
      message.textContent = '';
      records = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }));
      renderPanel();
    }, error => {
      stopRecords = null;
      console.error('Admin list failed:', error.code || error.message);
      message.textContent = 'No se pudieron leer los correos. Activa Firestore y publica las reglas.';
    });
    if (records.length) {
      message.textContent = '';
      renderPanel();
    }
  }

  document.addEventListener('keydown', event => {
    if (event.key.toLowerCase() !== 'j' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable]') || !isAdmin()) return;
    event.preventDefault();
    if (panel.open) panel.close();
    else openPanel();
  });

  requestButtons.forEach((button, index) => {
    button.addEventListener('click', async event => {
      if (!user) return;
      event.stopImmediatePropagation();
      const { id, name } = APPS[index];
      if (hasAccess(id)) {
        if (id === 'fortnite') location.assign('fortnite.html?v=202612291738');
        else notify(`${name} is not available to open yet.`);
        return;
      }
      button.disabled = true;
      try {
        await updateDoc(doc(db, 'users', user.uid), { requests: arrayUnion(id) });
        notify('Request sent. The administrator must approve your access.');
      } catch (error) {
        console.error('Access request failed:', error.code || error.message);
        notify('The request could not be sent. Please try again later.');
      }
      button.disabled = false;
    }, { capture: true });
  });

  search.addEventListener('input', renderPanel);
  for (const button of panel.querySelectorAll('[data-admin-filter]')) {
    button.addEventListener('click', () => {
      filter = button.dataset.adminFilter;
      renderPanel();
    });
  }
  panel.querySelector('.admin-close').addEventListener('click', () => panel.close());
  blockedScreen.addEventListener('cancel', event => event.preventDefault());
  blockedScreen.addEventListener('close', () => {
    // Browsers can force-close a dialog on a repeated Escape.
    if (user && !isAdmin() && record?.blocked) blockedScreen.showModal();
  });
  blockedScreen.querySelector('button').addEventListener('click', onSignOut);

  return { setUser };
}
