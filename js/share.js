"use strict";
/* share.js - draws a story-size card (1080x1920) on the device.
   Nothing is uploaded, and the child's name never appears on it. */

const Share = {
  frozenRig(pose, bloom, scale) {
    const box = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    box.innerHTML = tofiMarkup("tofi", "s", bloom);
    const el = box.querySelector("[data-rig]");
    new Rig(el, scale).pose(1, 0, pose);
    return el.outerHTML;
  },
  toImage(svg) {
    return new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = no;
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  },
  wrap(c, text, max) {
    const lines = [];
    let line = "";
    // a very long word ("נוווווו") is cut so it stays inside the card
    const words = text.split(" ").flatMap((w) => { const out = []; while (c.measureText(w).width > max && w.length > 4) { let n = w.length; while (n > 4 && c.measureText(w.slice(0, n)).width > max) n--; out.push(w.slice(0, n)); w = w.slice(n); } return out.concat(w); });
    words.forEach((w) => {
      const t = line ? line + " " + w : w;
      if (c.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t;
    });
    lines.push(line);
    return lines;
  },
  /* o: {theme, sun, kicker, title, text, icon, bloom} */
  async card(o) {
    if (document.fonts) await Promise.all(["900 90px Rubik", "600 40px Rubik"].map((f) => document.fonts.load(f, "אבג").catch(() => 0)));
    const W = 1080, H = 1920, cv = document.createElement("canvas"), c = cv.getContext("2d");
    cv.width = W; cv.height = H;
    const land = landscape(o.theme, 540, 960, { sun: o.sun || 0.3, horizon: 560, flowers: 12, id: "share", sunX: 0.22 })
      .replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `)
      .replace("</defs>", skinDefs() + "</defs>");
    const pose = { x: 270, ground: 818, y: 34, lh: [-42, -94], rh: [42, -94], lf: [-20, -8], rf: [20, -8], open: 1, smile: 1, sq: -0.05 };
    c.drawImage(await this.toImage(land.replace(/<\/svg>\s*$/, this.frozenRig(pose, o.bloom, 2.5) + "</svg>")), 0, 0, W, H);
    c.direction = "rtl"; c.textAlign = "center";
    const T = THEMES[o.theme];
    c.save(); c.shadowColor = "rgba(60,35,20,.28)"; c.shadowBlur = 60; c.shadowOffsetY = 22; c.fillStyle = "#fffaf0";
    c.beginPath(); c.roundRect(90, 250, 900, 720, 70); c.fill(); c.restore();
    c.font = "150px sans-serif"; c.fillText(o.icon, W / 2, 330);
    c.fillStyle = T.deep; c.font = "700 44px Rubik, sans-serif"; c.fillText(o.kicker, W / 2, 448);
    c.fillStyle = "#4a3f35";
    let size = 106, lines;
    do { size -= 6; c.font = `900 ${size}px Rubik, sans-serif`; lines = this.wrap(c, o.title, 780); } while (lines.length > 2 && size > 50);
    let y = 560;
    lines.forEach((l) => { c.fillText(l, W / 2, y); y += size * 1.12; });
    c.font = "500 44px Rubik, sans-serif"; c.fillStyle = "#6d5f50"; y += 14;
    this.wrap(c, o.text, 760).slice(0, 5).forEach((l) => { c.fillText(l, W / 2, y); y += 58; });
    c.fillStyle = "#fff"; c.font = "900 84px Rubik"; c.shadowColor = "rgba(50,30,20,.45)"; c.shadowBlur = 18;
    c.direction = "ltr"; c.fillText("Afternoon", W / 2, 1772);
    c.direction = "rtl"; c.font = "600 38px Rubik, sans-serif"; c.fillText("עשר דקות של משחק אמיתי אחרי הגן", W / 2, 1832);
    return cv;
  },
  link(hash) {
    return /^https?:/.test(location.protocol) && !/claude/.test(location.hostname) ? location.origin + location.pathname + (hash || "") : "";
  },
  async open(o) {
    const sheet = openSheet(`<h2 class="sheet-title">מוכן לשיתוף</h2><div class="share-prev"><div class="share-wait">מציירים את הכרטיס…</div></div>
      <div class="share-acts"><button class="btn btn-primary" data-x="share">שיתוף</button><button class="btn btn-soft" data-x="copy">העתקת טקסט להזמנה</button></div>
      <p class="fine">הכרטיס נוצר בטלפון שלכם ולא נשלח לשום מקום. ${o.note || "השם של הילד או הילדה לא מופיע בו."} אפשר גם ללחוץ לחיצה ארוכה על התמונה ולשמור.</p>`, "share");
    const invite = (o.invite + " " + this.link(o.hash)).trim();
    const prev = sheet.querySelector(".share-prev"), copyBtn = sheet.querySelector("[data-x=copy]"), shareBtn = sheet.querySelector("[data-x=share]");
    copyBtn.onclick = async () => {
      try { await navigator.clipboard.writeText(invite); copyBtn.textContent = "הועתק!"; }
      catch (e) { copyBtn.outerHTML = `<textarea class="copy-area" readonly rows="3">${esc(invite)}</textarea>`; }
    };
    let cv;
    try {
      cv = await this.card(o);
      const img = new Image();
      img.src = cv.toDataURL("image/jpeg", 0.9);
      img.alt = `${o.kicker}: ${o.title}`;
      prev.replaceChildren(img);
      Sound.good();
    } catch (e) { prev.textContent = "לא הצלחנו לצייר את הכרטיס. אפשר לשתף את הטקסט."; }
    shareBtn.onclick = async () => {
      const blob = cv && (await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92)));
      const file = blob && new File([blob], "afternoon.jpg", { type: "image/jpeg" });
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: invite });
        if (navigator.share) return await navigator.share({ text: invite });
      } catch (e) { if (e.name === "AbortError") return; }
      shareBtn.textContent = "לחצו לחיצה ארוכה על התמונה";
    };
  },
};
