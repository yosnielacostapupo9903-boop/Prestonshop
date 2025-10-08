
/*
App.jsx - Marketplace Tokenizado (React single-file)

CONFIGURACIÓN:
1) Crea un proyecto en Firebase y habilita:
   - Authentication (Email/Password)
   - Firestore Database
   - (Opcional) Storage si quieres subir imágenes

2) Copia tu firebaseConfig y pégala en la constante `firebaseConfig` abajo.

3) Instalación:
   npm init -y
   npm install react react-dom firebase

4) Ejecuta con tu framework preferido (Vite, CRA). Pega este archivo como App.jsx
   y usa index.js para renderizarlo (por ejemplo, import App from './App.jsx').

NOTA: El sistema usa un flujo manual de tokens por Transfermóvil:
- Admin: admin@prestonshop.com
- Número Transfermóvil: 50514170
- Valor token: 1.1 CUP

Este archivo incluye:
- Registro/Login
- Solicitud de tokens (usuario envía comprobante o URL)
- Colección tokenRequests en Firestore
- Panel admin para aprobar/rechazar y acreditar tokens
- Publicación de artículos (requiere tokens)
*/

import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Firebase v9 modular
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  serverTimestamp,
  updateDoc,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore';

// --- REEMPLAZA con tus credenciales de Firebase ---
const firebaseConfig = {
  apiKey: 'REPLACE_API_KEY',
  authDomain: 'REPLACE_AUTH_DOMAIN',
  projectId: 'REPLACE_PROJECT_ID',
  storageBucket: 'REPLACE_STORAGE_BUCKET',
  messagingSenderId: 'REPLACE_SENDER_ID',
  appId: 'REPLACE_APP_ID',
};
// ------------------------------------------
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Config del negocio
const ADMIN_EMAIL = 'admin@prestonshop.com';
const TRANSFER_PHONE = '50514170';
const TOKEN_PRICE = 1.1; // CUP por token (informativo)

function useAuthUser() {
  const [user, setUser] = useState(null);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const ref = doc(db, 'users', u.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, { email: u.email, tokens: 0, createdAt: serverTimestamp(), isAdmin: u.email === ADMIN_EMAIL });
          setUser({ uid: u.uid, email: u.email, tokens: 0, isAdmin: u.email === ADMIN_EMAIL });
        } else {
          setUser({ uid: u.uid, ...snap.data() });
        }
      } else setUser(null);
    });
    return () => unsub();
  }, []);
  return [user, setUser];
}

function App() {
  const [user, setUser] = useAuthUser();
  const [globals, setGlobals] = useState({ tokenPrice: TOKEN_PRICE, tokenPerPublish: 1, transferPhone: TRANSFER_PHONE });

  useEffect(() => {
    const ref = doc(db, 'settings', 'globals');
    let unsub;
    (async () => {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, { tokenPrice: TOKEN_PRICE, tokenPerPublish: 1, transferPhone: TRANSFER_PHONE });
      }
      unsub = onSnapshot(ref, (s) => setGlobals(s.data()));
    })();
    return () => unsub && unsub();
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: '#f3f4f6', padding: 20, fontFamily: 'system-ui, Arial' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', background: '#fff', borderRadius: 8, padding: 20, boxShadow: '0 8px 24px rgba(0,0,0,0.08)' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h1 style={{ fontSize: 22, margin: 0 }}>Marketplace Tokenizado</h1>
          <div style={{ color: '#4b5563' }}>Precio token: <strong>{globals?.tokenPrice ?? TOKEN_PRICE} CUP</strong></div>
        </header>

        <main>
          {!user ? (
            <Auth />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 20 }}>
              <div>
                <UserPanel user={user} setUser={setUser} globals={globals} />
                {user.isAdmin && <AdminPanel globals={globals} />}
                <BuyTokensForm user={user} globals={globals} />
                <PublishForm user={user} globals={globals} setUser={setUser} />
              </div>
              <div>
                <SearchAndList user={user} />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function Auth() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e && e.preventDefault();
    setError('');
    try {
      if (mode === 'register') {
        await createUserWithEmailAndPassword(auth, email, pass);
        alert('Cuenta creada. Ya puedes iniciar sesión.');
        setMode('login');
      } else {
        await signInWithEmailAndPassword(auth, email, pass);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: '0 auto' }}>
      <form onSubmit={handleSubmit} style={{ background: '#fff', padding: 16, borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.04)' }}>
        <h2 style={{ marginTop: 0 }}>{mode === 'login' ? 'Entrar' : 'Registrarse'}</h2>
        {error && <div style={{ color: '#b91c1c', marginBottom: 8 }}>{error}</div>}
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" style={inputStyle} />
        <input value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Contraseña" type="password" style={inputStyle} />
        <button type="submit" style={buttonPrimary}>{mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
        <div style={{ marginTop: 10, fontSize: 13 }}>
          {mode === 'login' ? (
            <span>¿No tienes cuenta? <button type="button" onClick={() => setMode('register')} style={linkBtn}>Regístrate</button></span>
          ) : (
            <span>¿Ya tienes cuenta? <button type="button" onClick={() => setMode('login')} style={linkBtn}>Entrar</button></span>
          )}
        </div>
      </form>
    </div>
  );
}

function UserPanel({ user, setUser, globals }) {
  const [requests, setRequests] = useState([]);

  useEffect(() => {
    if (!user) return;
    const qRef = query(collection(db, 'tokenRequests'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(qRef, (snap) => setRequests(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, [user]);

  async function handleLogout() {
    await signOut(auth);
    setUser(null);
  }

  return (
    <div style={{ background: '#f9fafb', padding: 12, borderRadius: 8, marginBottom: 12 }}>
      <h3 style={{ marginTop: 0 }}>Cuenta</h3>
      <div style={{ fontSize: 14, color: '#374151' }}>Email: {user.email}</div>
      <div style={{ fontSize: 14, color: '#374151' }}>Tokens: <strong>{user.tokens || 0}</strong></div>
      <div style={{ fontSize: 13, color: '#6b7280' }}>Transfermóvil: <strong>{globals.transferPhone}</strong></div>
      <div style={{ marginTop: 12 }}>
        <button onClick={handleLogout} style={{ ...buttonSecondary, width: '100%' }}>Salir</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <h4 style={{ marginBottom: 8 }}>Solicitudes enviadas</h4>
        {requests.length === 0 ? <div style={{ fontSize: 13, color: '#6b7280' }}>No tienes solicitudes.</div> : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {requests.map(r => (
              <li key={r.id} style={{ background: '#fff', padding: 8, borderRadius: 6, marginBottom: 8, boxShadow: '0 4px 10px rgba(0,0,0,0.03)' }}>
                <div style={{ fontSize: 13 }}><strong>Tokens:</strong> {r.amount}</div>
                <div style={{ fontSize: 13 }}><strong>Estado:</strong> {r.status}</div>
                <div style={{ fontSize: 13 }}><strong>Comprobante:</strong> {r.proof || '—'}</div>
                {r.proofImage ? <img src={r.proofImage} alt="proof" style={{ width: '100%', height: 140, objectFit: 'cover', marginTop: 8, borderRadius: 6 }} /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function BuyTokensForm({ user, globals }) {
  const [amount, setAmount] = useState(1);
  const [proof, setProof] = useState('');
  const [proofImage, setProofImage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRequest(e) {
    e && e.preventDefault();
    if (!amount || amount <= 0) return alert('Cantidad inválida');
    if (!proof && !proofImage) return alert('Adjunta comprobante (texto o URL imagen)');
    setLoading(true);
    try {
      await addDoc(collection(db, 'tokenRequests'), {
        userId: user.uid,
        email: user.email,
        amount: Number(amount),
        proof: proof || '',
        proofImage: proofImage || '',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      setAmount(1); setProof(''); setProofImage('');
      alert('Solicitud enviada. El admin la revisará y aprobará si todo está correcto.');
    } catch (err) {
      console.error(err);
      alert('Error al enviar solicitud');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ background: '#fff', padding: 12, borderRadius: 8, marginTop: 12 }}>
      <h4 style={{ marginTop: 0 }}>Comprar tokens (Transfermóvil)</h4>
      <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 8 }}>
        Paga a: <strong>{globals.transferPhone}</strong> — Precio por token: <strong>{globals.tokenPrice} CUP</strong>
      </div>
      <form onSubmit={handleRequest}>
        <input type="number" min="1" value={amount} onChange={(e)=>setAmount(e.target.value)} style={inputStyle} />
        <textarea placeholder="Número o comprobante del pago" value={proof} onChange={(e)=>setProof(e.target.value)} style={{...inputStyle, height: 80}} />
        <input placeholder="URL imagen del comprobante (opcional)" value={proofImage} onChange={(e)=>setProofImage(e.target.value)} style={inputStyle} />
        <button type="submit" disabled={loading} style={buttonPrimary}>{loading ? 'Enviando...' : 'Enviar solicitud'}</button>
      </form>
    </div>
  );
}

function PublishForm({ user, globals, setUser }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(0);
  const [imageUrl, setImageUrl] = useState('');
  const [loading, setLoading] = useState(false);

  async function handlePublish(e) {
    e && e.preventDefault();
    if (!title || !quantity || !price) return alert('Título, cantidad y precio son obligatorios');
    if ((user.tokens || 0) < (globals.tokenPerPublish || 1)) return alert('Necesitas tokens para publicar. Compra tokens primero.');
    setLoading(true);
    try {
      await addDoc(collection(db, 'items'), {
        ownerId: user.uid,
        title,
        desc,
        quantity: Number(quantity),
        price: Number(price),
        imageUrl,
        createdAt: serverTimestamp(),
      });
      const ref = doc(db, 'users', user.uid);
      await updateDoc(ref, { tokens: (user.tokens || 0) - (globals.tokenPerPublish || 1) });
      const snap = await getDoc(ref);
      setUser({ uid: user.uid, ...snap.data() });
      setTitle(''); setDesc(''); setQuantity(1); setPrice(0); setImageUrl('');
      alert('Publicado correctamente');
    } catch (err) {
      console.error(err);
      alert('Error al publicar');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ background: '#fff', padding: 12, borderRadius: 8, marginTop: 12 }}>
      <h4 style={{ marginTop: 0 }}>Publicar artículo (consume {globals.tokenPerPublish || 1} token)</h4>
      <form onSubmit={handlePublish}>
        <input placeholder="Título" value={title} onChange={(e)=>setTitle(e.target.value)} style={inputStyle} />
        <textarea placeholder="Descripción" value={desc} onChange={(e)=>setDesc(e.target.value)} style={{...inputStyle, height: 80}} />
        <div style={{ display: 'flex', gap: 8 }}>
          <input type="number" min="1" placeholder="Cantidad" value={quantity} onChange={(e)=>setQuantity(e.target.value)} style={{...inputStyle, flex: 1}} />
          <input type="number" min="0" placeholder="Precio" value={price} onChange={(e)=>setPrice(e.target.value)} style={{...inputStyle, flex: 1}} />
        </div>
        <input placeholder="URL imagen (opcional)" value={imageUrl} onChange={(e)=>setImageUrl(e.target.value)} style={inputStyle} />
        <button type="submit" disabled={loading} style={buttonPrimary}>{loading ? 'Publicando...' : 'Publicar'}</button>
      </form>
    </div>
  );
}

function SearchAndList({ user }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    const qRef = query(collection(db, 'items'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(qRef, (snap) => setItems(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, []);

  const filtered = items.filter(it => it.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
        <input placeholder="Buscar artículos..." value={q} onChange={(e)=>setQ(e.target.value)} style={{...inputStyle, flex: 1}} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {filtered.map(it => (
          <div key={it.id} style={{ background: '#fff', padding: 12, borderRadius: 8, boxShadow: '0 6px 18px rgba(0,0,0,0.04)' }}>
            {it.imageUrl ? <img src={it.imageUrl} alt="img" style={{ width: '100%', height: 160, objectFit: 'cover', borderRadius: 6 }} /> : null}
            <h5 style={{ margin: '8px 0 4px 0' }}>{it.title}</h5>
            <p style={{ margin: 0, color: '#6b7280' }}>{it.desc}</p>
            <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: 13 }}>Qty: <strong>{it.quantity}</strong></div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>${it.price}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminPanel({ globals }) {
  const [requests, setRequests] = useState([]);
  const [tokenPrice, setTokenPrice] = useState(globals?.tokenPrice || TOKEN_PRICE);

  useEffect(() => {
    const qRef = query(collection(db, 'tokenRequests'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(qRef, (snap) => setRequests(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, []);

  useEffect(() => {
    setTokenPrice(globals?.tokenPrice || TOKEN_PRICE);
  }, [globals]);

  async function approveRequest(req) {
    if (!confirm(`Aprobar y acreditar ${req.amount} token(s) a ${req.email}?`)) return;
    const reqRef = doc(db, 'tokenRequests', req.id);
    try {
      // Usar transacción para incrementar tokens del usuario de forma segura
      await runTransaction(db, async (t) => {
        const userRef = doc(db, 'users', req.userId);
        const userSnap = await t.get(userRef);
        if (!userSnap.exists()) throw new Error('Usuario no encontrado');
        const newTokens = (userSnap.data().tokens || 0) + Number(req.amount);
        t.update(userRef, { tokens: newTokens });
        t.update(reqRef, { status: 'approved', reviewedAt: serverTimestamp() });
      });
      alert('Aprobado y tokens acreditados.');
    } catch (err) {
      console.error(err);
      alert('Error al aprobar: ' + err.message);
    }
  }

  async function rejectRequest(req) {
    if (!confirm(`Rechazar la solicitud de ${req.email}?`)) return;
    const reqRef = doc(db, 'tokenRequests', req.id);
    await updateDoc(reqRef, { status: 'rejected', reviewedAt: serverTimestamp() });
    alert('Solicitud rechazada.');
  }

  async function saveGlobals() {
    const ref = doc(db, 'settings', 'globals');
    await updateDoc(ref, { tokenPrice: Number(tokenPrice) });
    alert('Guardado');
  }

  return (
    <div style={{ background: '#fffbea', padding: 12, borderRadius: 8, marginBottom: 12 }}>
      <h4 style={{ marginTop: 0 }}>Panel Admin</h4>
      <div style={{ marginBottom: 8 }}>
        <label style={{ fontSize: 13 }}>Precio token (CUP): </label>
        <input value={tokenPrice} onChange={(e)=>setTokenPrice(e.target.value)} style={{ ...inputStyle, width: 120, display: 'inline-block', marginLeft: 8 }} />
        <button onClick={saveGlobals} style={{ marginLeft: 8, ...buttonPrimary }}>Actualizar</button>
      </div>

      <h5>Solicitudes</h5>
      {requests.length === 0 ? <div style={{ color: '#6b7280' }}>No hay solicitudes aún.</div> : (
        <div style={{ display: 'grid', gap: 8 }}>
          {requests.map(r => (
            <div key={r.id} style={{ background: '#fff', padding: 8, borderRadius: 6, boxShadow: '0 6px 18px rgba(0,0,0,0.03)' }}>
              <div style={{ fontSize: 13 }}><strong>{r.email}</strong> pidió <strong>{r.amount}</strong> token(s)</div>
              <div style={{ fontSize: 13 }}>Estado: <strong>{r.status}</strong></div>
              <div style={{ fontSize: 13 }}>Comprobante: {r.proof || '—'}</div>
              {r.proofImage ? <img src={r.proofImage} alt="proof" style={{ width: '100%', height: 140, objectFit: 'cover', marginTop: 8, borderRadius: 6 }} /> : null}
              <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
                {r.status === 'pending' && <button onClick={() => approveRequest(r)} style={buttonPrimary}>Aprobar</button>}
                {r.status === 'pending' && <button onClick={() => rejectRequest(r)} style={buttonSecondary}>Rechazar</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Estilos simples en JS ---
const inputStyle = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: 6,
  border: '1px solid #e5e7eb',
  marginBottom: 8,
  boxSizing: 'border-box',
};

const buttonPrimary = {
  background: '#4f46e5',
  color: '#fff',
  padding: '10px 12px',
  borderRadius: 6,
  border: 'none',
  cursor: 'pointer',
  marginTop: 6,
};

const buttonSecondary = {
  background: '#ef4444',
  color: '#fff',
  padding: '8px 10px',
  borderRadius: 6,
  border: 'none',
  cursor: 'pointer',
};

export default App;
