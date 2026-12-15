"use strict";

// One row per change of the displayed notice. Animation frames do not create rows.
const messageLog = (() => {
  let opening;
  function database() {
    if (!opening) opening = new Promise((resolve,reject) => {
      const req = indexedDB.open("baccarat-game-messages",1);
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore("messages",{keyPath:["source","sequence"]});
        store.createIndex("recording","recording");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { opening = null; reject(req.error); };
    });
    return opening;
  }
  async function write(row) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const tx = db.transaction("messages","readwrite");
      tx.objectStore("messages").put(row);
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  }
  async function read(query) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const req = query(db.transaction("messages").objectStore("messages"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return {write,get:(source,n)=>read(store=>store.get([source,n])),
    all:recording=>read(store=>store.index("recording").getAll(recording))};
})();
