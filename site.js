(() => {
  const DB_NAME = "midnight-keepsake";
  const STORE_NAME = "moments";
  const SETTINGS_KEY = "midnight-keepsake-settings";
  const page = document.body.dataset.page;
  const pageLines = {
    home: ["Psst... you're each other's favorite plot twist.", "A whole year of you two? My favorite story!", "I saved the best seat right next to you."],
    memories: ["Save the blurry ones too. Those are usually the best.", "This one is going in the tiny-treasure pile!", "Your camera roll is basically a love story."],
    letter: ["A little honesty makes the best love letter.", "Tell them about the tiny thing you still remember.", "Okay, this part made my heart do a flip."],
    midnight: ["I wished for one more year of you!", "Three... two... I forgot the one because I got excited.", "My wish is simple: more us." ]
  };
  let settings = readSettings();
  let moments = [];
  let database;
  let galleryUrls = [];
  let coverUrl = "";

  function readSettings() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); }
    catch { return {}; }
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
    catch { /* The keepsake still works if local storage is unavailable. */ }
  }

  function mountMascots(root = document) {
    const markup = `<div class="mascot-pair" aria-label="Pip and Mallow, your keepsake pals">
      <button class="mascot mascot--pip" type="button" aria-label="Pip has a message for you"><span class="mascot__tuft"></span><span class="mascot__body"><span class="mascot__face"><i class="mascot__eye"></i><i class="mascot__eye"></i></span><i class="mascot__blush"></i><i class="mascot__smile"></i></span></button>
      <button class="mascot mascot--mallow" type="button" aria-label="Mallow has a message for you"><span class="mascot__tuft"></span><span class="mascot__body"><span class="mascot__face"><i class="mascot__eye"></i><i class="mascot__eye"></i></span><i class="mascot__blush"></i><i class="mascot__smile"></i></span></button>
    </div><p class="mascot-bubble" role="status">Tap one of us for a tiny note.</p><p class="character-name">Pip &amp; Mallow, your tiny cheer squad</p>`;
    root.querySelectorAll("[data-mascots]").forEach(slot => {
      slot.classList.add("mascot-note");
      slot.innerHTML = markup;
      const bubble = slot.querySelector(".mascot-bubble");
      let lineIndex = 0;
      slot.querySelectorAll(".mascot").forEach((mascot, mascotIndex) => {
        mascot.addEventListener("click", () => {
          const lines = pageLines[page] || pageLines.home;
          bubble.textContent = lines[(lineIndex + mascotIndex) % lines.length];
          lineIndex += 1;
          mascot.classList.remove("is-bopping");
          void mascot.offsetWidth;
          mascot.classList.add("is-bopping");
        });
      });
    });
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function readMoments() {
    return new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result.sort((a, b) => a.addedAt - b.addedAt));
      request.onerror = () => reject(request.error);
    });
  }

  function transactMoment(mode, momentId, moment) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      if (moment) store.put(moment);
      else store.delete(momentId);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
  }

  function previewFor(moment, forCover = false) {
    const url = URL.createObjectURL(moment.blob);
    if (forCover) coverUrl = url;
    else galleryUrls.push(url);
    const media = document.createElement(moment.type.startsWith("video/") ? "video" : "img");
    media.src = url;
    if (media.tagName === "VIDEO") {
      media.playsInline = true;
      media.preload = "metadata";
      media.controls = !forCover;
      if (forCover) {
        media.muted = true;
        media.autoplay = true;
        media.loop = true;
      }
    } else {
      media.alt = moment.name;
      media.loading = "lazy";
    }
    return media;
  }

  function renderCover() {
    const cover = document.getElementById("homeCover");
    if (!cover) return;
    if (coverUrl) URL.revokeObjectURL(coverUrl);
    coverUrl = "";
    const moment = moments.find(item => item.id === settings.coverId) || moments[0];
    if (!moment) return;
    cover.replaceChildren(previewFor(moment, true));
  }

  function renderGallery() {
    const count = document.getElementById("mediaCount");
    if (count) count.textContent = `${moments.length} ${moments.length === 1 ? "tiny treasure" : "tiny treasures"}`;
    const gallery = document.getElementById("galleryGrid");
    if (!gallery) return;
    galleryUrls.forEach(url => URL.revokeObjectURL(url));
    galleryUrls = [];
    gallery.replaceChildren();
    const emptyState = document.getElementById("galleryEmpty");
    if (emptyState) emptyState.hidden = moments.length > 0;
    moments.forEach(moment => {
      const tile = document.createElement("article");
      tile.className = "memory-tile";
      tile.append(previewFor(moment));
      const tools = document.createElement("div");
      tools.className = "tile-tools";
      const coverButton = document.createElement("button");
      coverButton.type = "button";
      coverButton.className = "tile-button";
      coverButton.textContent = settings.coverId === moment.id ? "Cover" : "Make cover";
      coverButton.setAttribute("aria-label", `Make ${moment.name} the cover`);
      coverButton.addEventListener("click", () => {
        settings.coverId = moment.id;
        saveSettings();
        renderGallery();
      });
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "tile-button";
      removeButton.textContent = "Remove";
      removeButton.setAttribute("aria-label", `Remove ${moment.name}`);
      removeButton.addEventListener("click", async () => {
        await transactMoment("readwrite", moment.id);
        moments = await readMoments();
        if (!moments.some(item => item.id === settings.coverId)) settings.coverId = moments[0]?.id || "";
        saveSettings();
        renderGallery();
        renderCover();
        showMediaStatus(`${moments.length} ${moments.length === 1 ? "memory" : "memories"} saved on this device.`);
      });
      tools.append(coverButton, removeButton);
      tile.append(tools);
      gallery.append(tile);
    });
    renderCover();
  }

  function showMediaStatus(message, isError = false) {
    const status = document.getElementById("mediaStatus");
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", isError);
  }

  async function addFiles(files) {
    const accepted = Array.from(files).filter(file => file.type.startsWith("image/") || file.type.startsWith("video/"));
    if (!accepted.length) {
      showMediaStatus("Choose image or video files to add.", true);
      return;
    }
    try {
      const isFirst = moments.length === 0;
      for (const [index, file] of accepted.entries()) {
        const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${index}-${Math.random()}`;
        const moment = { id, name: file.name, type: file.type, blob: file, addedAt: Date.now() + index };
        await transactMoment("readwrite", "", moment);
        moments.push(moment);
      }
      if (isFirst) settings.coverId = moments[0].id;
      saveSettings();
      renderGallery();
      showMediaStatus(`${accepted.length} ${accepted.length === 1 ? "memory" : "memories"} added. Saved on this device.`);
    } catch {
      showMediaStatus("This browser couldn't save those files. Try a smaller selection.", true);
    }
    const picker = document.getElementById("filePicker");
    if (picker) picker.value = "";
  }

  function setupGallery() {
    const picker = document.getElementById("filePicker");
    if (!picker) return;
    document.querySelectorAll("[data-open-picker]").forEach(button => button.addEventListener("click", () => picker.click()));
    picker.addEventListener("change", event => addFiles(event.target.files));
    const clearButton = document.getElementById("clearMediaButton");
    if (clearButton) clearButton.addEventListener("click", async () => {
      if (!database) {
        showMediaStatus("Photo storage is still opening. Try again in a moment.", true);
        return;
      }
      if (!window.confirm("Remove all saved photos and videos from this browser?")) return;
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, "readwrite");
        transaction.objectStore(STORE_NAME).clear();
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      moments = [];
      settings.coverId = "";
      saveSettings();
      renderGallery();
      renderCover();
      showMediaStatus("All saved media has been removed.");
    });
    const dropZone = document.getElementById("galleryDrop");
    if (!dropZone) return;
    dropZone.addEventListener("dragover", event => {
      event.preventDefault();
      dropZone.classList.add("drag-over");
    });
    dropZone.addEventListener("dragleave", event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("drag-over");
    });
    dropZone.addEventListener("drop", event => {
      event.preventDefault();
      dropZone.classList.remove("drag-over");
      addFiles(event.dataTransfer.files);
    });
  }

  function setupLetter() {
    const fields = {
      recipientName: document.getElementById("recipientName"),
      senderName: document.getElementById("senderName"),
      letterText: document.getElementById("letterText")
    };
    Object.entries(fields).forEach(([key, field]) => {
      if (!field) return;
      if (typeof settings[key] === "string") field.value = settings[key];
      field.addEventListener("input", () => {
        settings[key] = field.value;
        saveSettings();
        const status = document.getElementById("letterStatus");
        if (status) status.textContent = "Saved just now.";
      });
    });
    document.querySelectorAll("[data-prompt]").forEach(button => button.addEventListener("click", () => {
      const letter = fields.letterText;
      if (!letter) return;
      const prompt = button.dataset.prompt;
      letter.value = `${letter.value.trimEnd()}\n\n${prompt} `;
      letter.focus();
      letter.setSelectionRange(letter.value.length, letter.value.length);
      letter.dispatchEvent(new Event("input", { bubbles: true }));
    }));
  }

  function setupCountdown() {
    const input = document.getElementById("momentTime");
    if (!input) return;
    const defaultDate = new Date(new Date().getFullYear() + 1, 0, 1, 0, 0);
    const localValue = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    input.value = settings.momentTime || localValue(defaultDate);
    const timezone = document.getElementById("timezoneLabel");
    if (timezone) timezone.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || "Your local time";
    input.addEventListener("change", () => {
      settings.momentTime = input.value;
      saveSettings();
      updateCountdown();
    });
    function updateCountdown() {
      const target = new Date(input.value).getTime();
      const title = document.getElementById("countdownTitle");
      const caption = document.getElementById("countdownCaption");
      if (!Number.isFinite(target)) {
        ["days", "hours", "minutes", "seconds"].forEach(id => {
          const value = document.getElementById(id);
          if (value) value.textContent = "--";
        });
        if (title) title.textContent = "Pick our moment";
        if (caption) caption.textContent = "Choose a date and time for our countdown.";
        return;
      }
      const remaining = Math.max(0, target - Date.now());
      const values = {
        days: String(Math.floor(remaining / 86400000)).padStart(3, "0"),
        hours: String(Math.floor((remaining % 86400000) / 3600000)).padStart(2, "0"),
        minutes: String(Math.floor((remaining % 3600000) / 60000)).padStart(2, "0"),
        seconds: String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")
      };
      Object.entries(values).forEach(([id, text]) => {
        const value = document.getElementById(id);
        if (value) value.textContent = text;
      });
      if (target <= Date.now()) {
        if (title) title.textContent = "A new year, with you";
        if (caption) caption.textContent = "The moment is here. Make a wish together.";
      }
    }
    updateCountdown();
    window.setInterval(updateCountdown, 1000);
  }

  function setupWish() {
    const button = document.getElementById("wishButton");
    if (!button) return;
    button.addEventListener("click", () => {
      const colors = ["#ff7a83", "#e9d88f", "#f8f0e8", "#a6c7b7"];
      const rect = button.getBoundingClientRect();
      for (let index = 0; index < 26; index += 1) {
        const spark = document.createElement("span");
        spark.className = "wish-spark";
        spark.style.left = `${rect.left + rect.width / 2}px`;
        spark.style.top = `${rect.top + rect.height / 2}px`;
        spark.style.background = colors[index % colors.length];
        spark.style.setProperty("--dx", `${Math.random() * 250 - 125}px`);
        spark.style.setProperty("--dy", `${Math.random() * -210 - 30}px`);
        document.body.append(spark);
        window.setTimeout(() => spark.remove(), 1000);
      }
      button.textContent = "Here's to us. Happy New Year!";
    });
  }

  function loadMedia() {
    openDatabase().then(async opened => {
      database = opened;
      moments = await readMoments();
      if (!moments.some(item => item.id === settings.coverId)) settings.coverId = moments[0]?.id || "";
      renderGallery();
      renderCover();
      if (moments.length) showMediaStatus(`${moments.length} ${moments.length === 1 ? "memory" : "memories"} saved on this device.`);
    }).catch(() => showMediaStatus("Local photo storage is unavailable in this browser. Try Chrome or Edge.", true));
  }

  function initializePage() {
    mountMascots();
    setupGallery();
    setupLetter();
    setupCountdown();
    setupWish();
    if (document.getElementById("galleryGrid") || document.getElementById("homeCover") || document.getElementById("mediaCount")) loadMedia();
  }

  function getUnlockTime() {
    if (settings.momentTime) return new Date(settings.momentTime).getTime();
    return new Date(new Date().getFullYear() + 1, 0, 1, 0, 0).getTime();
  }

  function showLockedScreen() {
    const screen = document.createElement("section");
    screen.className = "unlock-screen";
    screen.setAttribute("aria-labelledby", "lockTitle");
    screen.innerHTML = `<a class="brand lock-brand" href="home.html"><span class="brand-heart" aria-hidden="true">&hearts;</span><span>our little universe</span></a>
      <div class="lock-content">
        <p class="section-kicker">A little surprise is waiting</p>
        <h1 id="lockTitle">Not quite yet,<br><em>my love.</em></h1>
        <p class="lock-copy">This little world opens when the new year begins. I'll be right here with you.</p>
        <div class="lock-countdown" aria-label="Time until the surprise opens">
          <span><b id="lockDays">000</b><small>days</small></span><i>:</i>
          <span><b id="lockHours">00</b><small>hours</small></span><i>:</i>
          <span><b id="lockMinutes">00</b><small>minutes</small></span><i>:</i>
          <span><b id="lockSeconds">00</b><small>seconds</small></span>
        </div>
        <p class="lock-zone" id="lockZone"></p>
        <div class="lock-friends" data-mascots></div>
      </div>`;
    document.body.append(screen);
    mountMascots(screen);
    const zone = document.getElementById("lockZone");
    zone.textContent = `Opens at ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(getUnlockTime())} · ${Intl.DateTimeFormat().resolvedOptions().timeZone || "your local time"}`;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, getUnlockTime() - Date.now());
      const values = {
        lockDays: String(Math.floor(remaining / 86400000)).padStart(3, "0"),
        lockHours: String(Math.floor((remaining % 86400000) / 3600000)).padStart(2, "0"),
        lockMinutes: String(Math.floor((remaining % 3600000) / 60000)).padStart(2, "0"),
        lockSeconds: String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")
      };
      Object.entries(values).forEach(([id, value]) => { document.getElementById(id).textContent = value; });
      if (remaining === 0) {
        window.clearInterval(timer);
        screen.remove();
        document.documentElement.classList.remove("pre-midnight");
        initializePage();
      }
    }, 1000);
  }

  if (page !== "prepare" && Date.now() < getUnlockTime()) {
    document.documentElement.classList.add("pre-midnight");
    showLockedScreen();
  } else {
    document.documentElement.classList.remove("pre-midnight");
    initializePage();
  }
})();