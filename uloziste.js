// Sdílené odkazy, které ještě neodešly: { id, text, kdy, zkuseno? }. Píše sem i sw.js, proto IndexedDB a ne localStorage.
const TABULKA = 'sdilene';

const otevri = () => new Promise((hotovo, chyba) => {
  const zadost = indexedDB.open('oddt', 1);
  zadost.onupgradeneeded = () => zadost.result.createObjectStore(TABULKA, { keyPath: 'id', autoIncrement: true });
  zadost.onsuccess = () => hotovo(zadost.result);
  zadost.onerror = () => chyba(zadost.error);
});

async function proved(rezim, co) {
  const db = await otevri().catch(() => { throw new Error('Úložiště v prohlížeči nefunguje, odkaz nejde uložit.'); });
  try {
    return await new Promise((hotovo, chyba) => {
      const t = db.transaction(TABULKA, rezim);
      const zadost = co(t.objectStore(TABULKA));
      t.oncomplete = () => hotovo(zadost.result);
      t.onabort = () => chyba(t.error);
    });
  } finally {
    db.close();
  }
}

export const pridej = (text) => proved('readwrite', (t) => t.add({ text, kdy: Date.now() }));
export const prepis = (zaznam) => proved('readwrite', (t) => t.put(zaznam));
export const vsechny = () => proved('readonly', (t) => t.getAll());
export const smaz = (id) => proved('readwrite', (t) => t.delete(id));
